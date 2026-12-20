import { emailQueue } from "./queue";

export type EmailTemplate = "verify-email" | "password-reset" | "password-changed";

export interface EmailJobPayload {
  template: EmailTemplate;
  to: string;
  name?: string;
  url?: string;
}

export async function enqueueEmailJob(payload: EmailJobPayload) {
  const job = await emailQueue.add("send", payload);
  return job;
}
