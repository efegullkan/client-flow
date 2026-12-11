import "server-only";
import { Resend } from "resend";
import { getServerEnv } from "@/lib/env";
import { logError, logInfo } from "@/server/logger";

export type EmailResult =
  | { status: "sent"; id: string | null }
  | { status: "skipped"; reason: string }
  | { status: "failed"; reason: string };

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}

/**
 * Sends a transactional email through Resend.
 *  - No RESEND_API_KEY            -> skipped (reported to the caller so the UI can say so)
 *  - EMAIL_DEV_MODE=log           -> logged to the server console, never sent
 *  - Delivery errors              -> returned as "failed", never thrown
 */
export async function sendEmail(email: OutgoingEmail): Promise<EmailResult> {
  let env;
  try {
    env = getServerEnv();
  } catch (e) {
    logError("email.config", e);
    return { status: "skipped", reason: "Email configuration is invalid." };
  }
  if (env.EMAIL_DEV_MODE === "log") {
    logInfo("email.dev", `Would send "${email.subject}" to ${email.to}`);
    return { status: "skipped", reason: "Email dev mode is on (EMAIL_DEV_MODE=log); message was logged instead." };
  }
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return { status: "skipped", reason: "Email is not configured (set RESEND_API_KEY and EMAIL_FROM)." };
  }
  try {
    const resend = new Resend(env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: email.to,
      subject: email.subject,
      html: email.html,
      replyTo: email.replyTo,
    });
    if (error) {
      logError("email.send", new Error(error.message), { name: error.name });
      return { status: "failed", reason: "The email provider rejected the message." };
    }
    return { status: "sent", id: data?.id ?? null };
  } catch (e) {
    logError("email.send", e);
    return { status: "failed", reason: "Could not reach the email provider." };
  }
}
