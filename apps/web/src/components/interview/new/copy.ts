export const CANVAS_STEP_COPY = {
  steps: [
    {
      kicker: "Step 1 of 4",
      title: "Set up your camera",
      description:
        "Enable video so Jamil, your AI interviewer, can see you.",
    },
    {
      kicker: "Step 2 of 4",
      title: "Test your microphone",
      description:
        "We'll listen briefly while you speak at your normal volume.",
    },
    {
      kicker: "Step 3 of 4",
      title: "Pick your role",
      description:
        "We'll tailor questions and scenarios to your goal.",
    },
    {
      kicker: "Step 4 of 4",
      title: "You're ready to start",
      description:
        "Take a breath. Jamil starts the conversation when you're ready.",
    },
  ],
  coachTips: [
    "Look directly at the camera, not the screen. It feels strange at first but creates the impression of strong eye contact.",
    "Speak at your normal interview volume — a little louder than casual conversation. Stay 6–12 inches from your microphone.",
    null,
    "Take a calm breath before you start speaking. It helps your words come out more clearly.",
  ] as const,
  step3HelperText:
    "Your AI interviewer uses this to choose realistic, role-specific questions.",
  stepListLabels: [
    { label: "Camera Setup", description: "Allow camera access" },
    { label: "Microphone Check", description: "Check audio input" },
    { label: "Role Context", description: "Pick cluster & role" },
    { label: "Ready to Start", description: "Begin your session" },
  ],
  sideCards: {
    step1: {
      whatYoullNeed: {
        title: "What you'll need",
        items: [
          "A working camera and microphone",
          "About 25 minutes of quiet time",
          "Your target role and a quiet, well-lit space",
        ],
      },
      privacy: {
        title: "Privacy",
        body:
          "Recordings are private to you and your coach. They are encrypted and deleted after 30 days unless you save them.",
      },
    },
    step2: {
      troubleshooting: {
        title: "Audio troubleshooting",
        items: [
          "Close any other apps using your microphone",
          "Check browser permissions if you see no input",
          "Move away from fans or open windows",
        ],
      },
    },
    step3: {
      currentlySet: { title: "Currently set" },
    },
    step4: {
      whatHappensNext: {
        title: "What happens next",
        items: [
          "Jamil greets you and asks a warm-up question.",
          "You answer at your own pace.",
          "After the session, you'll get a personalized feedback report.",
        ],
      },
    },
  },
  ready: {
    hero: {
      name: "Jamil",
      heading: "is ready to meet you",
      subtitle:
        "Your AI interviewer has reviewed your role and focus areas. The session starts as soon as you press the button below.",
      beginLabel: "Begin Interview Now",
      privacy:
        "Private & secure — recordings stay between you and your coach",
    },
    preflightTitle: "Final pre-flight check",
    recap: {
      cameraEnabled: "Camera enabled",
      cameraSkipped: "Continuing without camera",
      micReady: "Microphone tested and ready",
      editLabel: "Edit",
    },
  },
  nav: {
    continue: "Continue",
    begin: "Begin Interview Now",
  },
} as const;

export type CanvasStepCopy = typeof CANVAS_STEP_COPY;
