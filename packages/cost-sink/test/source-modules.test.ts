import { describe, it, expect } from "vitest";

import { SOURCE_MODULES } from "../src/source-modules";

/**
 * SOURCE_MODULES tests — the slug taxonomy is consumed by every cost
 * write-site (Node + Python) and is referenced in dashboards by literal
 * string. Tests assert the slug *values* (not just keys) so a typo at
 * rename time is caught before it reaches users.
 */
describe("SOURCE_MODULES", () => {
  it("uses lowercase dot-separated slugs (no spaces / camelCase)", () => {
    for (const slug of Object.values(SOURCE_MODULES)) {
      expect(slug, slug).toMatch(/^[a-z][a-z0-9_.]*$/);
    }
  });

  it("declares unique slug values", () => {
    const values = Object.values(SOURCE_MODULES);
    expect(new Set(values).size).toBe(values.length);
  });

  it("does not declare retired self-advocacy source modules", () => {
    expect(Object.keys(SOURCE_MODULES)).not.toContain("SELF_ADVOCACY_BLUEPRINT");
    expect(Object.values(SOURCE_MODULES)).not.toContain("self_advocacy.blueprint");
  });

  it("preserves canonical slugs that downstream Python + analytics depend on", () => {
    // Python mirror in apps/service/lib/common/source_modules.py reads
    // these literals — drift would break the Postgres ledger join.
    expect(SOURCE_MODULES.INTERVIEW_VOICE_ELEVENLABS_AGENT).toBe(
      "interview.voice.elevenlabs_agent",
    );
    expect(SOURCE_MODULES.INTERVIEW_SCORING).toBe("interview.scoring");
    expect(SOURCE_MODULES.WORK_SIM_VOICE_LIVEKIT_WEBRTC).toBe(
      "work_sim.voice.livekit_webrtc",
    );
    expect(SOURCE_MODULES.SPEECH_COACH).toBe("speech.coach");
    expect(SOURCE_MODULES.CURRICULUM_LESSON).toBe("curriculum.lesson");
  });
});
