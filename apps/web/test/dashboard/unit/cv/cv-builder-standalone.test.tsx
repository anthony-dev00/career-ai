// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

const mockSaveBuilderHistory = vi.fn();
const mockCVBuilderWorkspace = vi.fn(
  (props: { initialCvData: { contact_information?: { full_name?: string | null } } }) => (
    <div data-testid="cv-builder-workspace">
      {props.initialCvData.contact_information?.full_name}
    </div>
  ),
);

vi.mock("@/lib/cv/builderHistory", () => ({
  saveBuilderHistory: (...args: Parameters<typeof mockSaveBuilderHistory>) =>
    mockSaveBuilderHistory(...args),
}));

vi.mock("@/components/cv/builder/CVBuilderWorkspace", () => ({
  CVBuilderWorkspace: (props: Parameters<typeof mockCVBuilderWorkspace>[0]) =>
    mockCVBuilderWorkspace(props),
}));

describe("ClientCVBuilderStandalone", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal("crypto", {
      randomUUID: () => "sample-session-id",
    });
    mockSaveBuilderHistory.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("prefills the standalone builder with sample resume data", async () => {
    const { ClientCVBuilderStandalone } = await import(
      "@/app/(dashboard)/cv-builder/new/ClientCVBuilderStandalone"
    );

    render(<ClientCVBuilderStandalone />);

    expect(await screen.findByTestId("cv-builder-workspace")).toHaveTextContent(
      "Example Name",
    );

    await waitFor(() => {
      expect(mockCVBuilderWorkspace).toHaveBeenCalledWith(
        expect.objectContaining({
          sessionId: "sample-session-id",
          initialCvData: expect.objectContaining({
            contact_information: expect.objectContaining({
              full_name: "Example Name",
            }),
          }),
          analysisData: null,
          fileName: "My Resume",
        }),
      );
    });
  });
});
