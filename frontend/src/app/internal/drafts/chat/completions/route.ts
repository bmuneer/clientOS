import { timingSafeEqual, createHash } from "node:crypto";
import { checkJudgingBudget, JudgeRunError } from "@/lib/judging-run";

export const maxDuration = 50;
const limits = new Map([["claude-haiku", 500], ["claude-sonnet-5-5", 1100]]);
const hash = (value: string) => createHash("sha256").update(value).digest();

export async function POST(request: Request) {
  const secret = process.env.CLIENTOS_RELAY_SECRET;
  const key = process.env.LITELLM_API_KEY;
  if (!secret || !timingSafeEqual(hash(request.headers.get("authorization") || ""), hash(`Bearer ${secret}`))) {
    return new Response(null, { status: 403 });
  }
  if (!key) return new Response(null, { status: 503 });
  const body = await request.json();
  const maxTokens = limits.get(body.model);
  if (!maxTokens || !Array.isArray(body.messages) || body.messages.length !== 2 ||
      JSON.stringify(body.messages).length > 40000) return new Response(null, { status: 400 });
  try {
    await checkJudgingBudget(key);
    const result = await fetch("https://apissidevbuddy-qa.ssidecisions.com/litellm/v1/chat/completions", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(38000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: body.model, messages: body.messages, max_tokens: maxTokens,
        thinking: { type: body.model === "claude-haiku" ? "disabled" : "between_tools" } }),
    });
    if (!result.ok) return new Response(null, { status: result.status });
    return Response.json(await result.json(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(null, { status: error instanceof JudgeRunError ? error.status : 502 });
  }
}
