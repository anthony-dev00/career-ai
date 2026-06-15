export function deriveVerdict(args: {
  score: number | null;
  delta: number | null;
  runs: number;
  module: "cv" | "interview" | "speech" | "simulations";
}): { verdict: string; helper: string } {
  const { score, delta, runs, module } = args;
  const moduleNoun = {
    cv: "CV revision",
    interview: "interview run",
    speech: "speech run",
    simulations: "simulation",
  }[module];
  if (score === null || runs === 0) {
    return {
      verdict: "Ready when you are.",
      helper: `Your first ${moduleNoun} sets the baseline.`,
    };
  }
  if (runs === 1) {
    return {
      verdict: "Baseline set.",
      helper: `One ${moduleNoun} so far — patterns appear after two or three.`,
    };
  }
  const trend = delta === null ? 0 : delta > 2 ? 1 : delta < -2 ? -1 : 0;
  if (score >= 80) {
    if (trend >= 0)
      return {
        verdict: "On track.",
        helper: `Strong score; keep the rhythm to lock it in.`,
      };
    return {
      verdict: "Slipping from a strong base.",
      helper: `Last few runs trended down — review the focus list.`,
    };
  }
  if (score >= 60) {
    if (trend > 0)
      return {
        verdict: "Improving steadily.",
        helper: `Score moved up since your last few ${moduleNoun}s.`,
      };
    if (trend < 0)
      return {
        verdict: "Lost a little ground.",
        helper: `Recent runs dipped — drill the weakest dimension.`,
      };
    return {
      verdict: "Holding steady.",
      helper: `Push the weakest dimension up to break the plateau.`,
    };
  }
  if (trend > 0)
    return {
      verdict: "Climbing back.",
      helper: `You're recovering — keep stacking reps.`,
    };
  return {
    verdict: "Needs attention.",
    helper: `Pick the lowest dimension below and run a focused practice.`,
  };
}
