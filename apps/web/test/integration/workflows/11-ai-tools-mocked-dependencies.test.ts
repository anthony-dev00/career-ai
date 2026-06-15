/**
 * Workflow #11 — AI tools with external dependencies mocked.
 *
 * Functional harness for the core AI surfaces. We do not call OpenAI,
 * Mastra, ElevenLabs, Deepgram, LiveKit, Inngest, or R2 here. The point is
 * to prove our route contracts and persistence still work when those
 * boundaries are represented by deterministic fakes.
 */
process.env.ELEVENLABS_API_KEY = "test-elevenlabs-key";
process.env.ELEVENLABS_AGENT_ID = "agent-test";
process.env.AI_SERVICE_URL = "http://ai.test.local";
process.env.DEEPGRAM_API_KEY = "test-deepgram-key";

import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  getUser: vi.fn(),
  getMembershipForUser: vi.fn(),
  consumeCredits: vi.fn(),
  getSubscriptionToken: vi.fn(),
  getSignedUrl: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: mocks.getServerSession,
}));

vi.mock("@/utils/auth", () => ({
  getUser: mocks.getUser,
}));

vi.mock("@/lib/server/organizations", () => ({
  getMembershipForUser: mocks.getMembershipForUser,
}));

vi.mock("@/lib/server/credits", () => ({
  consumeCredits: mocks.consumeCredits,
}));

vi.mock("@inngest/realtime", () => ({
  getSubscriptionToken: mocks.getSubscriptionToken,
}));

vi.mock("@/lib/inngest/client", () => ({
  inngestClient: {},
}));

vi.mock("@elevenlabs/elevenlabs-js", () => ({
  ElevenLabsClient: vi.fn().mockImplementation(() => ({
    conversationalAi: {
      conversations: {
        getSignedUrl: mocks.getSignedUrl,
      },
    },
  })),
}));

vi.mock("@deepgram/sdk", () => ({
  createClient: vi.fn(() => ({
    auth: {
      grantToken: vi.fn().mockResolvedValue({
        result: { access_token: "deepgram-token" },
        error: null,
      }),
    },
  })),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { prisma } from "@/lib/prisma";
import { resetTestDb } from "./_helpers/seed";
import { recordSimulationWorkflowRunAccess } from "@/lib/simulation/workflow-access";

async function seedAiUser() {
  const tag = randomUUID().slice(0, 8);
  const org = await prisma.organization.create({
    data: {
      name: `AI Org ${tag}`,
      slug: `ai-org-${tag}`,
      loginSlug: `ai-login-${tag}`,
      tokenStartDate: new Date(),
    },
  });
  const user = await prisma.user.create({
    data: {
      email: `ai-user-${tag}@workflow.test.example`,
      name: "AI Workflow User",
      activeOrganizationId: org.id,
      emailVerified: true,
    },
  });
  await prisma.organizationMember.create({
    data: {
      organizationId: org.id,
      userId: user.id,
      role: "STUDENT",
      status: "ACTIVE",
      joinedAt: new Date(),
    },
  });
  return { org, user };
}

function authAs(user: { id: string; email: string }, organizationId: string) {
  mocks.getServerSession.mockResolvedValue({
    user: { id: user.id, email: user.email, organizationId },
    jwt: "test-jwt",
  });
  mocks.getUser.mockResolvedValue({
    userId: user.id,
    email: user.email,
    session: {
      user: {
        id: user.id,
        email: user.email,
        organizationId,
        organizationRole: "STUDENT",
      },
    },
  });
  mocks.getMembershipForUser.mockResolvedValue({
    userId: user.id,
    organizationId,
    role: "STUDENT",
    status: "ACTIVE",
  });
}

function jsonRequest(url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("Workflow 11 — AI tools external dependency harness", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
    mocks.consumeCredits.mockResolvedValue(undefined);
    mocks.getSubscriptionToken.mockResolvedValue({ token: "inngest-token" });
    mocks.getSignedUrl.mockResolvedValue({
      signedUrl: "wss://api.elevenlabs.io/mock-signed-url",
    });
  });

  it("runs CV, Speech, Interview, and Work Simulation route boundaries using mocks", async () => {
    const { user, org } = await seedAiUser();
    authAs(user, org.id);

    const realFetch = globalThis.fetch;
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/speech/sessions/") && url.endsWith("/token")) {
        return new Response(
          JSON.stringify({
            token: "deepgram-token",
            expires_at: new Date(Date.now() + 60_000).toISOString(),
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url.includes("/api/workflows/") && url.endsWith("/start-async")) {
        return new Response(JSON.stringify({ workflowRunId: "mastra-run" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      throw new Error(`unexpected external fetch: ${url}`);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    try {
      const cvSession = await prisma.cVAnalysisSession.create({
        data: {
          userId: user.id,
          organizationId: org.id,
          status: "blank",
          fileName: "resume.pdf",
          fileUrl: "cv-uploads/test/resume.pdf",
        },
      });
      const { POST: startCv } = await import(
        "@/app/api/cv/sessions/[sessionId]/start/route"
      );
      const cvRes = await startCv(
        jsonRequest(
          `http://localhost/api/cv/sessions/${cvSession.id}/start`,
          { target_role: "Nurse" },
        ),
        { params: Promise.resolve({ sessionId: cvSession.id }) },
      );
      expect(cvRes.status).toBe(200);
      await expect(
        prisma.cVAnalysisSession.findUnique({
          where: { id: cvSession.id },
          select: { status: true },
        }),
      ).resolves.toMatchObject({ status: "processing" });

      const { POST: createSpeechSession } = await import(
        "@/app/api/speech/sessions/route"
      );
      const speechRes = await createSpeechSession(
        jsonRequest("http://localhost/api/speech/sessions", {
          cluster: "Health Science",
          job_role: "Nurse",
          script: "Introduce yourself.",
        }),
      );
      expect(speechRes.status).toBe(201);
      const speechBody = await speechRes.json();
      expect(speechBody.token).toBe("deepgram-token");
      await expect(
        prisma.speechCoachSession.count({
          where: { userId: user.id, organizationId: org.id },
        }),
      ).resolves.toBe(1);

      const { POST: createInterviewSignature } = await import(
        "@/app/api/interview/elevenlabs/signature/route"
      );
      const signatureRes = await createInterviewSignature(
        jsonRequest("http://localhost/api/interview/elevenlabs/signature", {
          agentId: "agent-test",
        }),
      );
      expect(signatureRes.status).toBe(200);
      const signatureBody = await signatureRes.json();
      expect(signatureBody.signedUrl).toContain("mock-signed-url");
      expect(mocks.getSignedUrl).toHaveBeenCalledWith(
        { agentId: "agent-test", includeConversationId: true },
        { timeoutInSeconds: 15 },
      );

      const sessionId = `sim-session-${randomUUID()}`;
      const run = await recordSimulationWorkflowRunAccess({
        workflowId: "workflow-sim",
        runId: "run-sim",
        workflowName: "ready-made-work-simulation",
        resourceType: "SESSION",
        resourceId: sessionId,
        userId: user.id,
        organizationId: org.id,
        ownershipScope: "TENANT",
        visibilityScope: "INDIVIDUAL",
      });
      const { POST: createRealtimeToken } = await import(
        "@/app/api/simulations/realtime/route"
      );
      const realtimeRes = await createRealtimeToken(
        jsonRequest("http://localhost/api/simulations/realtime", {
          sessionId,
          workflowId: run.workflowId,
          runId: run.runId,
        }),
      );
      expect(realtimeRes.status).toBe(200);
      const realtimeBody = await realtimeRes.json();
      expect(realtimeBody.token).toEqual({ token: "inngest-token" });
      expect(mocks.getSubscriptionToken).toHaveBeenCalledWith(
        {},
        { channel: "workflow:workflow-sim:run-sim", topics: ["watch"] },
      );
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});
