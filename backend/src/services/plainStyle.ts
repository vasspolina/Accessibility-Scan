/** The writing rules every model prompt shares that writes words a person
 *  reads (user's instruction, 29 Nov 2026, "check other ai replies for
 *  slop"): the patterns that made an answer read as machine-written, taken
 *  from a humanizer pass over a chat reply. The report chat (chatPrompt.ts)
 *  and the AI review's house style (aiReview/buildPrompt.ts) state the same
 *  rules in their own lists. One bullet a line, so a prompt can drop it into
 *  its own "- " list. */
export const PLAIN_STYLE_RULES = `- No "not X but Y" and no "it's not X, it's Y". Say the thing. Keep a contrast only when it corrects something the person said.
- No figures of speech, no closing line that repeats the point, no row of verbless fragments, no run-up such as "Here's the thing".
- No padding words: just, simply, exactly, at all, really, actually, crucial, essential, seamless. Say people, a keyboard user or a screen reader user, never someone.
- Every sentence adds a fact. Cut a sentence that restates the one before it.`;

/** The same rules as one paragraph, for prompts written as prose. */
export const PLAIN_STYLE_PROSE = PLAIN_STYLE_RULES.split("\n")
  .map((line) => line.replace(/^- /, ""))
  .join(" ");
