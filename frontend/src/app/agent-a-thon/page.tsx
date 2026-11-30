import { discoverProspects } from "../../lib/judging-discovery";
import type { Metadata } from "next";
import { JudgingDemo } from "./judging-demo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ClientOS · Agent-A-Thon demo",
  description: "Watch ClientOS qualify a U.S. hiring signal for SSI and prepare an outreach draft for review.",
};

export default async function JudgingPage() {
  const result = await discoverProspects();
  return <JudgingDemo workspaceDemo={process.env.CLIENTOS_JUDGING_ONLY !== "true"} {...result} />;
}
