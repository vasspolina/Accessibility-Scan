import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";
import { answerStudioChat, studioChatBodySchema } from "../services/studioChat/studioChat.js";

/**
 * POST /api/studio-chat  the studio site's chat, outside claude.ai
 * (see services/studioChat/studioChat.ts).
 *
 * 503 not_configured without ANTHROPIC_API_KEY, so the page can say the chat
 * is not set up instead of showing a failure.
 */
export async function studioChatRoutes(app: FastifyInstance) {
  app.post(
    "/api/studio-chat",
    // One model call a message, as the report's chat.
    { config: { rateLimit: { max: env.CHAT_RATE_LIMIT_MAX, timeWindow: env.RATE_LIMIT_WINDOW_MS } } },
    async (request, reply) => {
      const parsed = studioChatBodySchema.safeParse(request.body);
      if (!parsed.success) return reply.status(400).send({ error: "invalid_request" });
      const result = await answerStudioChat(parsed.data.messages);
      if (result.ok) return reply.send({ text: result.text });
      if (result.reason === "not_configured") return reply.status(503).send({ error: "not_configured" });
      return reply.status(502).send({ error: "failed" });
    }
  );
}
