import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";
import type { SendResult } from "../mail/sendReport.js";
import { failureSentences, type ScanFailedAlert } from "./webhook.js";

/**
 * The email that says a schedule keeps failing.
 *
 * Apart from sendReport.ts because that one renders a report, score first,
 * and here there is no report. The rule it is built on holds here too: the
 * body is written on the server, and the only words in it that are not ours
 * are the address of the page and the reason the scan stopped.
 */
export function failureEmailText(alert: ScanFailedAlert): string {
  return [
    ...failureSentences(alert),
    "",
    `This address was entered in the accessibility scanner to receive alerts for ${alert.url}.`,
  ].join("\n");
}

export async function sendFailureEmail(to: string, alert: ScanFailedAlert, fetcher: typeof fetch = fetch): Promise<SendResult> {
  if (!env.MAIL_API_KEY || !env.MAIL_FROM) return { ok: false, reason: "not_configured" };
  try {
    const res = await fetcher("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.MAIL_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: env.MAIL_FROM,
        to: [to],
        subject: `Scheduled scan: ${alert.url} could not be scanned`,
        text: failureEmailText(alert),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    // Logged without the recipient, as in sendReport.ts.
    logger.warn({ status: res.status }, "Mail provider rejected the failed-schedule email");
    return { ok: false, reason: res.status >= 400 && res.status < 500 ? "rejected" : "failed" };
  } catch (err) {
    logger.warn({ err: (err as Error).message }, "Mail provider request failed");
    return { ok: false, reason: "failed" };
  }
}
