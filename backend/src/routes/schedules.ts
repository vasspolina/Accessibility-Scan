import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireAccount } from "./account.js";
import { storedRouteLimit } from "./storedRouteLimit.js";
import { assertSafeUrl, UnsafeUrlError } from "../middleware/ssrfGuard.js";
import {
  createSchedule,
  deleteSchedule,
  getSchedule,
  listSchedules,
  requestRun,
  scheduleSecrets,
  setScheduleEnabled,
  updateSchedule,
  MAX_EVERY_HOURS,
  MIN_EVERY_HOURS,
  type Schedule,
} from "../storage/schedules.js";
import { schedulerStatus } from "../services/scheduler.js";
import { sendWebhook, webhookShapeError } from "../services/notify/webhook.js";

const everyHours = z.number().int().min(MIN_EVERY_HOURS).max(MAX_EVERY_HOURS);
const notifyEmail = z.string().email();
// Slack, Teams (Workflows), Discord or any https endpoint. See
// services/notify/webhook.ts for the shapes each one is sent.
const notifyWebhook = z.string().max(2000);

/** Why a webhook address can't be used, or null. */
async function webhookError(address: string): Promise<string | null> {
  const shape = webhookShapeError(address);
  if (shape) return shape;
  try {
    await assertSafeUrl(address);
    return null;
  } catch (err) {
    if (err instanceof UnsafeUrlError) return "That webhook address can't be used.";
    throw err;
  }
}

/** What the answer to a create or an update says besides the schedule. */
function savedAnswer(schedule: Schedule, webhookSecret: string | undefined) {
  const status = schedulerStatus();
  const warnings = [
    ...(status.enabled ? [] : ["The scheduler is off on this server (SCHEDULER_ENABLED), so this will not run until it is on."]),
    ...(schedule.notifyEmail && !status.mail ? ["Mail is not configured on this server, so no email will be sent."] : []),
  ];
  return {
    schedule,
    scheduler: status,
    // Shown this once: each alert carries x-a11y-signature, the HMAC-SHA256
    // of its body under this secret, so a receiver can check the sender.
    ...(webhookSecret ? { webhookSecret } : {}),
    ...(warnings.length ? { warnings } : {}),
  };
}

/**
 * Scheduled scans. The URL goes through the same private-address guard as
 * a scan request: a schedule is a scan a stranger asked the SERVER to make,
 * later and repeatedly, and the confused-deputy argument applies with
 * interest.
 */
export async function scheduleRoutes(app: FastifyInstance) {
  app.get("/api/schedules", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    return { schedules: listSchedules(account.id), scheduler: schedulerStatus() };
  });

  app.post("/api/schedules", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const body = z
      .object({
        url: z.string().min(1),
        everyHours,
        notifyEmail: notifyEmail.optional(),
        notifyWebhook: notifyWebhook.optional(),
      })
      .safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: "Something in that request wasn't right. Reload the page and try again.", details: body.error.flatten() });
    let url: URL;
    try {
      url = await assertSafeUrl(body.data.url);
    } catch (err) {
      if (err instanceof UnsafeUrlError) return reply.status(400).send({ error: err.message });
      throw err;
    }
    if (body.data.notifyWebhook) {
      const refused = await webhookError(body.data.notifyWebhook);
      if (refused) return reply.status(400).send({ error: refused });
    }
    const { schedule, webhookSecret, error } = createSchedule(account.id, { ...body.data, url: url.toString() });
    if (error || !schedule) return reply.status(400).send({ error });
    return savedAnswer(schedule, webhookSecret);
  });

  // Changes the interval, the email or the webhook, any one of them alone:
  // what is left out stays, and null takes an email or a webhook away.
  // Strict, so a field this route does not change (the address, or a
  // misspelt one) is refused instead of answered 200 and dropped.
  app.post("/api/schedules/:id", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const { id } = request.params as { id: string };
    if (!getSchedule(account.id, id)) return reply.status(404).send({ error: "No such schedule." });
    const body = z
      .object({
        everyHours: everyHours.optional(),
        notifyEmail: notifyEmail.nullable().optional(),
        notifyWebhook: notifyWebhook.nullable().optional(),
      })
      .strict()
      .refine((b) => Object.keys(b).length > 0, "Send everyHours, notifyEmail or notifyWebhook.")
      .safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: "Something in that request wasn't right. Reload the page and try again.", details: body.error.flatten() });
    if (body.data.notifyWebhook) {
      const refused = await webhookError(body.data.notifyWebhook);
      if (refused) return reply.status(400).send({ error: refused });
    }
    const { schedule, webhookSecret, error } = updateSchedule(account.id, id, body.data);
    if (error) return reply.status(400).send({ error });
    // Deleted while the webhook's address was being looked up.
    if (!schedule) return reply.status(404).send({ error: "No such schedule." });
    return savedAnswer(schedule, webhookSecret);
  });

  // Sends a test alert now, so a person setting up a webhook sees it arrive
  // instead of waiting for the site to get worse (a first run never alerts:
  // there is nothing to be worse than).
  app.post("/api/schedules/:id/test-webhook", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const { id } = request.params as { id: string };
    const current = getSchedule(account.id, id);
    const secrets = scheduleSecrets(account.id, id);
    if (!current || !secrets) return reply.status(404).send({ error: "No such schedule." });
    if (!secrets.webhookUrl) return reply.status(409).send({ error: "This schedule has no webhook." });
    const result = await sendWebhook(
      secrets.webhookUrl,
      { event: "test", url: current.url, score: current.lastScore ?? 0, previousScore: null, newFindings: 0, findings: [] },
      secrets.webhookSecret
    );
    return result.ok ? { sent: true } : reply.status(502).send({ sent: false, error: result.error });
  });

  app.post("/api/schedules/:id/run", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const { id } = request.params as { id: string };
    const current = getSchedule(account.id, id);
    if (!current) return reply.status(404).send({ error: "No such schedule." });
    // Making a paused schedule due did nothing — the scheduler only picks
    // enabled rows — and answered 200. A "run it now" that silently does
    // not is the failure this codebase keeps finding in itself.
    if (!current.enabled) {
      return reply.status(409).send({ error: "This schedule is paused. Enable it first, then run it." });
    }
    requestRun(account.id, id);
    const status = schedulerStatus();
    return {
      schedule: getSchedule(account.id, id),
      scheduler: status,
      ...(status.enabled ? {} : { warning: "The scheduler is off on this server, so nothing will run it." }),
    };
  });

  app.post("/api/schedules/:id/enabled", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const { id } = request.params as { id: string };
    const body = z.object({ enabled: z.boolean() }).safeParse(request.body);
    if (!body.success) return reply.status(400).send({ error: "enabled must be true or false" });
    if (!setScheduleEnabled(account.id, id, body.data.enabled)) return reply.status(404).send({ error: "No such schedule." });
    return { schedule: getSchedule(account.id, id) };
  });

  app.delete("/api/schedules/:id", { config: storedRouteLimit }, async (request, reply) => {
    const account = await requireAccount(request, reply);
    if (!account) return;
    const { id } = request.params as { id: string };
    if (!deleteSchedule(account.id, id)) return reply.status(404).send({ error: "No such schedule." });
    return { deleted: id };
  });
}
