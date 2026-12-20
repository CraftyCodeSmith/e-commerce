const APP_NAME = process.env.APP_NAME ?? "Ecommerce App";
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL ?? "support@example.com";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function baseHtml(title: string, body: string, actionUrl?: string): string {
  const action = actionUrl
    ? `<p style="margin:24px 0"><a href="${escapeHtml(actionUrl)}" style="background:#2563eb;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:6px;font-weight:600">Complete action</a></p>
<p style="color:#64748b;font-size:14px">If the button does not work, copy and paste this link into your browser:</p>
<p style="word-break:break-all;color:#64748b;font-size:14px">${escapeHtml(actionUrl ?? "")}</p>`
    : "";
  return `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b">
<table role="presentation" width="100%" style="max-width:480px;margin:0 auto;padding:24px">
<tr>
<td style="font-size:20px;font-weight:700">${escapeHtml(APP_NAME)}</td>
</tr>
<tr>
<td style="padding-top:24px">
<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(title)}</h1>
${body}
${action}
<p style="margin-top:24px;color:#64748b;font-size:14px">
If you did not request this, you can safely ignore this email. For help, contact ${escapeHtml(SUPPORT_EMAIL)}.
</p>
</td>
</tr>
</table>
</body>
</html>`;
}

function baseText(title: string, body: string, actionUrl?: string): string {
  return [
    `${APP_NAME}`,
    "",
    title,
    "",
    body,
    actionUrl ? `Link: ${actionUrl}` : "",
    "",
    `If you did not request this, you can safely ignore this email. For help, contact ${SUPPORT_EMAIL}.`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function renderVerifyEmail(params: {
  name?: string;
  url: string;
}) {
  const name = params.name ? escapeHtml(params.name) : "there";
  const subject = `Verify your email address for ${APP_NAME}`;
  const body = `Hi ${name},<br><br>Welcome to ${escapeHtml(APP_NAME)}. Please verify your email address to unlock checkout and other account features. This link expires in 1 hour.`;
  return {
    subject,
    html: baseHtml("Verify your email address", body, params.url),
    text: baseText("Verify your email address", `Hi ${name.replace(/<[^>]*>/g, "")},\n\nWelcome to ${APP_NAME}. Please verify your email address to unlock checkout and other account features. This link expires in 1 hour.`, params.url),
  };
}

export function renderPasswordReset(params: { name?: string; url: string }) {
  const name = params.name ? escapeHtml(params.name) : "there";
  const subject = `Reset your ${APP_NAME} password`;
  const body = `Hi ${name},<br><br>Someone requested a password reset for your ${escapeHtml(APP_NAME)} account. Use the link below to set a new password. This link expires in 1 hour.`;
  return {
    subject,
    html: baseHtml("Reset your password", body, params.url),
    text: baseText("Reset your password", `Hi ${name.replace(/<[^>]*>/g, "")},\n\nSomeone requested a password reset for your ${APP_NAME} account. Use the link below to set a new password. This link expires in 1 hour.`, params.url),
  };
}

export function renderPasswordChanged(params: { name?: string }) {
  const name = params.name ? escapeHtml(params.name) : "there";
  const subject = `Your ${APP_NAME} password was changed`;
  const body = `Hi ${name},<br><br>Your password was successfully changed. If you did not make this change, contact ${escapeHtml(SUPPORT_EMAIL)} immediately.`;
  return {
    subject,
    html: baseHtml("Your password was changed", body),
    text: baseText("Your password was changed", `Hi ${name.replace(/<[^>]*>/g, "")},\n\nYour password was successfully changed. If you did not make this change, contact ${SUPPORT_EMAIL} immediately.`),
  };
}
