// Fictional examples authored for the judging demo.
export const prospects = [
  {
    id: "ridgeline",
    company: "Ridgeline Support",
    location: "Austin, United States",
    region: "US",
    contact: "Maya, VP of Engineering",
    industry: "Customer support software",
    signal: "AI engineering job listing",
    evidence: "The company is hiring an AI Integration Engineer to work on ticket classification and support API integrations. The job listing does not mention vendors, external budgets or a purchase request.",
  },
  {
    id: "cedarline",
    company: "Cedarline Logistics",
    location: "Columbus, United States",
    region: "US",
    contact: "Leo, Director of Operations",
    industry: "Logistics software",
    signal: "Request for an implementation partner",
    evidence: "A fictional partner brief invites small software firms to discuss a pilot for matching shipment exceptions with support tickets. It requests API integration experience. Budget and timing are open.",
  },
  {
    id: "spruce",
    company: "Spruce Systems",
    location: "Toronto, Canada",
    region: "CA",
    contact: "Sam, Head of IT",
    industry: "IT services",
    signal: "Infrastructure modernization brief",
    evidence: "A fictional company brief seeks help modernizing internal IT infrastructure for its Canadian operations. It gives no U.S. office, U.S. project or AI requirement.",
  },
] as const;

export type Prospect = (typeof prospects)[number];

export type JudgeStep = {
  title: string;
  actor: string;
  detail: string;
};

export type JudgeRun = {
  steps: JudgeStep[];
  draft?: string;
  error?: string;
};
