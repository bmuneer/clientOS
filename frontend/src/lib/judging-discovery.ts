import "server-only";
import type { Prospect } from "./judging-scenarios";

const boards = [
  { id: "figma", company: "Figma" },
  { id: "affirm", company: "Affirm" },
  { id: "samsara", company: "Samsara" },
];

type Posting = { id: number; title: string; location: { name: string }; absolute_url: string };

export async function discoverProspects() {
  const results = await Promise.allSettled(boards.map(async (board): Promise<Prospect | undefined> => {
    const response = await fetch(`https://boards-api.greenhouse.io/v1/boards/${board.id}/jobs`, {
      next: { revalidate: 900 }, signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error("Hiring source unavailable");
    const jobs: Posting[] = (await response.json()).jobs;
    const posting = jobs.find((job) =>
      /machine learning|data engineer|AI engineer/i.test(job.title) &&
      /\b(?:United States|US|USA|New York, NY|San Francisco, CA|Seattle|Austin|Chicago)\b/i.test(job.location.name) &&
      job.absolute_url.startsWith("https://")
    );
    if (!posting) return;
    return {
      id: `${board.id}-${posting.id}`, company: board.company, region: "US",
      location: posting.location.name, signal: posting.title, source: posting.absolute_url,
      evidence: `${board.company} lists “${posting.title}” in ${posting.location.name} on its public hiring board. The listing establishes hiring activity. External procurement, budget and decision maker are unconfirmed. Source: ${posting.absolute_url}`,
    };
  }));
  const prospects: Prospect[] = [];
  const unavailable: string[] = [];
  results.forEach((result, i) => {
    if (result.status === "rejected") unavailable.push(boards[i].company);
    else if (result.value) prospects.push(result.value);
  });
  return { prospects, unavailable };
}
