export type Prospect = {
  id: string;
  company: string;
  location: string;
  region: string;
  signal: string;
  evidence: string;
  source: string;
};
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
