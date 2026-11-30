import type { Metadata } from "next";
import { JudgingDemo } from "./judging-demo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "ClientOS · Agent-A-Thon demo",
  description: "Watch ClientOS qualify a sample U.S. prospect and prepare an outreach draft for review.",
};

export default function JudgingPage() {
  return <JudgingDemo />;
}
