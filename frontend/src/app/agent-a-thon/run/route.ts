import { checkJudgingBudget, JudgeRunError, runJudgingWorkflow } from "../../../lib/judging-run";
import { discoverProspects } from "../../../lib/judging-discovery";
import { type JudgeStep } from "../../../lib/judging-scenarios";

export const runtime = "nodejs";
export const maxDuration = 60;

const hour = 60 * 60 * 1000;
let windowStart = 0;
let totalRuns = 0;
let activeRuns = 0;
const visitorRuns = new Map<string, number>();

function canStart(visitor: string, now: number) {
  const currentWindow = Math.floor(now / hour);
  if (currentWindow !== windowStart) {
    windowStart = currentWindow;
    totalRuns = 0;
    visitorRuns.clear();
  }
  const visitorTotal = visitorRuns.get(visitor) ?? 0;
  if (totalRuns >= 16 || visitorTotal >= 6 || activeRuns >= 2) return false;
  totalRuns++;
  visitorRuns.set(visitor, visitorTotal + 1);
  return true;
}

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== request.headers.get("host")) {
    return reply({ error: "Open the demo on the same site and try again." }, 403);
  }
  if (Number(request.headers.get("content-length")) > 512) {
    return reply({ error: "Select one available prospect." }, 413);
  }

  let prospectId: unknown;
  try {
    const body = await request.text();
    if (body.length > 512) return reply({ error: "Select one available prospect." }, 413);
    prospectId = JSON.parse(body)?.prospectId;
  } catch {
    return reply({ error: "Select one available prospect." }, 400);
  }
  if (typeof prospectId !== "string" || !/^(figma|affirm|samsara)-[0-9]+$/.test(prospectId)) return reply({ error: "Select one available prospect." }, 400);
  const { prospects, unavailable } = await discoverProspects();
  const prospect = prospects.find((item) => item.id === prospectId);
  if (!prospect) return reply({ error: unavailable.length ? "A hiring source is unavailable. Refresh and try again." : "This posting changed. Refresh the prospect list." }, 409);

  const key = process.env.LITELLM_API_KEY;
  if (!key) return reply({ error: "The demo requires a server-side LiteLLM key." }, 503);
  const visitor = request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-real-ip") ?? "local";
  if (!canStart(visitor, Date.now())) {
    return reply({ error: "The demo is at its run limit. Try again after the current run or in the next hour." }, 429);
  }

  const steps: JudgeStep[] = [];
  activeRuns++;
  try {
    await checkJudgingBudget(key);
    return reply(await runJudgingWorkflow(prospect, key, steps));
  } catch (error) {
    const known = error instanceof JudgeRunError;
    return reply({ steps, error: known ? error.message : "The live run ended before completion." }, known ? error.status : 502);
  } finally {
    activeRuns--;
  }
}
