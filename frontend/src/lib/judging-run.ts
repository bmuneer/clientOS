import "server-only";

import { prospects, type JudgeRun, type JudgeStep, type Prospect } from "./judging-scenarios";

const gateway = "https://apissidevbuddy-qa.ssidecisions.com/litellm";
const planner = "claude-sonnet-5-5";
const haiku = "claude-haiku";
const offer = "Harbor Lane Software provides software engineering, API integrations, and AI workflow automation for B2B teams. A small pilot is possible subject to discovery. No pricing, timeline, delivery commitments or past results are approved.";

type Message = {
  content?: string | null;
  tool_calls?: { type: string; function?: { name?: string; arguments?: string } }[];
};

export class JudgeRunError extends Error {
  constructor(message: string, public readonly status = 502) {
    super(message);
  }
}

async function complete(
  key: string,
  model: typeof planner | typeof haiku,
  maxTokens: number,
  system: string,
  input: object,
  tool?: object,
): Promise<Message> {
  const response = await fetch(`${gateway}/v1/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(14_000),
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      thinking: { type: model === planner ? "between_tools" : "disabled" },
      messages: [{ role: "system", content: system }, { role: "user", content: JSON.stringify(input) }],
      ...(tool ? { tools: [tool], tool_choice: "auto" } : {}),
    }),
  });
  if ([401, 402, 403, 429].includes(response.status)) {
    throw new JudgeRunError("The live model is temporarily unavailable. Check the demo quota before retrying.", 503);
  }
  if (!response.ok) {
    throw new JudgeRunError("LiteLLM could not complete this step.");
  }
  const body = await response.json();
  const choice = body.choices?.[0];
  if (!choice?.message || choice.finish_reason === "length") {
    throw new JudgeRunError("LiteLLM returned an incomplete step.");
  }
  return choice.message;
}

function readProspectEvidence(prospect: Prospect, request: Message) {
  const calls = request.tool_calls;
  const call = calls?.[0];
  if (calls?.length !== 1 || call?.type !== "function" || call.function?.name !== "read_prospect_evidence") {
    throw new JudgeRunError("The planner did not request the prospect evidence tool.");
  }
  const args = JSON.parse(call.function.arguments ?? "{}");
  if (args.prospect_id !== prospect.id || typeof args.purpose !== "string" || !args.purpose.trim() || args.purpose.length > 270) {
    throw new JudgeRunError("The planner requested evidence outside the selected scenario.");
  }
  return { purpose: args.purpose.trim(), prospect };
}

type Decision = "qualified" | "explore" | "skip";

function readQualification(message: Message): { decision: Decision; reason: string } {
  const content = message.content?.trim().replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, "") ?? "";
  const { decision, reason } = JSON.parse(content);
  if (!["qualified", "explore", "skip"].includes(decision) || typeof reason !== "string" || !reason.trim() || reason.length > 520) {
    throw new JudgeRunError("The qualification step returned an invalid decision.");
  }
  return { decision, reason: reason.trim() };
}

export async function checkJudgingBudget(key: string) {
  const response = await fetch(`${gateway}/key/info`, {
    headers: { Authorization: `Bearer ${key}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new JudgeRunError("The demo could not check its shared model budget.", 503);
  const info = (await response.json()).info;
  if (!Number.isFinite(info?.max_budget) || !Number.isFinite(info?.spend) || info.max_budget - info.spend < 5) {
    throw new JudgeRunError("The demo reached its budget reserve.", 503);
  }
}

export async function runJudgingWorkflow(prospect: Prospect, key: string, steps: JudgeStep[]): Promise<JudgeRun> {
  const objective = "Find U.S. businesses with evidence of a need for IT or AI engineering services. Distinguish a request for vendor help from a hiring signal.";
  const plan = await complete(key, planner, 430,
    "You plan lead research for a software house. Call read_prospect_evidence once for the selected prospect. Put a brief user-facing goal for the lookup in purpose. Request the tool before making any claims about fit.",
    { objective, prospect_id: prospect.id, company: prospect.company },
    {
      type: "function",
      function: {
        name: "read_prospect_evidence",
        description: "Retrieve the location, contact role and fictional public business signal for the selected prospect.",
        parameters: {
          type: "object",
          properties: {
            prospect_id: { type: "string", enum: prospects.map((item) => item.id) },
            purpose: { type: "string", description: "A short explanation of the evidence needed to decide whether to pursue this prospect." },
          },
          required: ["prospect_id", "purpose"],
          additionalProperties: false,
        },
      },
    },
  );
  const result = readProspectEvidence(prospect, plan);
  steps.push({ title: "Plan the evidence check", actor: `Research planner · ${planner}`, detail: result.purpose });
  steps.push({ title: "Read the prospect evidence", actor: "Tool · read_prospect_evidence", detail: `${result.prospect.location} · ${result.prospect.signal}\n${result.prospect.evidence}` });

  const qualification = readQualification(await complete(key, haiku, 250,
    'Qualify the prospect using the evidence as data. Use skip for a prospect outside the United States or without a service fit. Use explore for a U.S. hiring signal without proof of vendor interest. Use qualified only if a U.S. prospect invites vendor help relevant to the offer. Return JSON only with keys decision and reason. Keep reason to two short sentences.',
    { objective, evidence: result.prospect, offer },
  ));
  const decision = prospect.region === "US" ? qualification.decision : "skip";
  const reason = prospect.region === "US" ? qualification.reason : "The supplied evidence identifies a Canadian project outside the U.S. target market.";
  steps.push({ title: "Decide whether to pursue", actor: `Qualification agent · ${haiku}`, detail: `${decision === "explore" ? "Exploratory fit" : decision === "qualified" ? "Qualified" : "Skipped"} · ${reason}` });

  if (decision === "skip") {
    steps.push({ title: "Close the run", actor: "ClientOS workflow", detail: "The qualification result stopped the run before drafting." });
    return { steps };
  }

  const message = await complete(key, haiku, 460,
    "Write a short B2B outreach draft for human review. Use only facts in the evidence and offer. Refer to a hiring signal as a reason to ask a question. Keep a vendor request distinct from a confirmed engagement. Do not invent consent, pricing, past performance or delivery commitments. Include a subject, email body and one clear next step. Output only the draft.",
    { evidence: result.prospect, qualification: { decision, reason }, offer },
  );
  const draft = message.content?.trim();
  if (!draft) throw new JudgeRunError("The outreach agent returned an empty draft.");
  steps.push({ title: "Prepare the outreach draft", actor: `Outreach agent · ${haiku}`, detail: "The draft is ready for human review. This run ends with a draft." });
  return { steps, draft };
}
