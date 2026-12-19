import "server-only"; 

export interface EmailRecipient {
  email: string;
  name?: string;
}

export interface SendEmailOptions {
  to: EmailRecipient | EmailRecipient[];
  subject?: string; 
  htmlContent?: string;
  textContent?: string;
  templateId?: number;
  params?: Record<string, unknown>;
  replyTo?: EmailRecipient;
  cc?: EmailRecipient[];
  bcc?: EmailRecipient[];
  tags?: string[];
}

export interface BrevoResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

export async function sendBrevoEmail(
  options: SendEmailOptions
): Promise<BrevoResponse> {
  const apiKey = process.env.BREVO_API_KEY;
  const defaultSenderEmail = process.env.BREVO_SENDER_EMAIL;
  const defaultSenderName = process.env.BREVO_SENDER_NAME || "App Notification";

  if (!apiKey || !defaultSenderEmail) {
    throw new Error("Missing BREVO_API_KEY or BREVO_SENDER_EMAIL in environment.");
  }

  const recipients = Array.isArray(options.to) ? options.to : [options.to];

  const payload = {
    sender: {
      email: defaultSenderEmail,
      name: defaultSenderName,
    },
    to: recipients,
    ...(options.subject && { subject: options.subject }),
    ...(options.htmlContent && { htmlContent: options.htmlContent }),
    ...(options.textContent && { textContent: options.textContent }),
    ...(options.templateId && { templateId: options.templateId }),
    ...(options.params && { params: options.params }),
    ...(options.replyTo && { replyTo: options.replyTo }),
    ...(options.cc && { cc: options.cc }),
    ...(options.bcc && { bcc: options.bcc }),
    ...(options.tags && { tags: options.tags }),
  };

  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        success: false,
        error: data?.message || `Brevo API error (${response.status})`,
      };
    }

    return {
      success: true,
      messageId: data.messageId,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Unknown error sending email",
    };
  }
}
