import { Resend } from "resend";

import WorkSimulationReadyEmail from "../emails/WorkSimulationReadyEmail";

const resendApiKey = process.env.RESEND_API_KEY;
const resend = resendApiKey ? new Resend(resendApiKey) : null;

export async function sendWorkSimulationReadyEmail(options: {
  to: string;
  name: string;
  sessionName: string;
  cluster: string | null;
  role: string | null;
  overviewUrl: string;
  firstSceneUrl: string | null;
}) {
  if (!resend) {
    throw new Error("RESEND_API_KEY is not configured");
  }

  const from = process.env.RESEND_FROM ?? "thorneai@thorneconsultingco.com";

  return resend.emails.send({
    from,
    to: options.to,
    subject: "Your MyThorneAI work simulation is ready",
    react: WorkSimulationReadyEmail({
      name: options.name,
      sessionName: options.sessionName,
      cluster: options.cluster,
      role: options.role,
      overviewUrl: options.overviewUrl,
      firstSceneUrl: options.firstSceneUrl,
    }),
  });
}
