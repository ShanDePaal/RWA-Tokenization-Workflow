// The complete RWA tokenization agent pipeline.
// This is the single source of truth the dashboard renders.

export type AgentStatus =
  | "pending"
  | "running"
  | "blocked"
  | "looping"
  | "overdue"
  | "complete"
  | "failed";

export type Stage = {
  id: string;
  label: string;
  role: string;
  summary: string;
  // expected / flag-at minutes, used by the Master Manager view
  expectedMin: number;
  flagAtMin: number;
  // teams have an internal coder/auditor loop
  team?: { manager: string; members: string[] };
  // does this stage require the human operator's approval to proceed
  humanGate?: boolean;
  // ponytail minimalism mode applied to coding teams
  ponytail?: "off" | "lite" | "full" | "ultra";
};

export const PIPELINE: Stage[] = [
  {
    id: "agent-0",
    label: "Master Operations Manager",
    role: "Oversight",
    summary:
      "Watches every agent in real time. Flags overdue stages, deep loops, API outages, and cross-team stalls. Reports to the operator with intervention options.",
    expectedMin: 0,
    flagAtMin: 0,
    team: { manager: "Operations Manager", members: ["Pipeline Monitor", "API Health Watcher"] },
  },
  {
    id: "agent-1",
    label: "Property Investment Analyst",
    role: "Analysis",
    summary:
      "Takes raw property data and outputs a tokenization recommendation: fractional, full, or do-not-tokenize, with risk flags.",
    expectedMin: 5,
    flagAtMin: 10,
  },
  {
    id: "agent-1-5",
    label: "Tokenization Specialist",
    role: "Strategy / Advisory",
    summary:
      "Deep domain expert across legal, technical, financial, and DeFi. Presents customizable strategy options across 5 dimensions and advises the operator. Nothing proceeds until you approve.",
    expectedMin: 15,
    flagAtMin: 30,
    humanGate: true,
  },
  {
    id: "agent-2",
    label: "Legal Compliance Agent",
    role: "Legal",
    summary:
      "Determines jurisdiction, securities exemption, SPV requirement, KYC/AML obligations, and transfer restrictions. Collaborates with Business Dev.",
    expectedMin: 30,
    flagAtMin: 60,
  },
  {
    id: "agent-3",
    label: "Business Development Agent",
    role: "Legal / Structuring",
    summary:
      "Drafts the SPV formation documents, operating agreement, PPM, subscription and token purchase agreements — in collaboration with Legal.",
    expectedMin: 30,
    flagAtMin: 60,
  },
  {
    id: "agent-3-5",
    label: "Tokenomics Agent",
    role: "Financial Validation",
    summary:
      "Double-checks all token math, models yield and dilution, runs the 12-point red-flag check, and confirms or returns revisions to Business Dev. Loops until confirmed.",
    expectedMin: 20,
    flagAtMin: 40,
  },
  {
    id: "team-sc",
    label: "Smart Contract Team",
    role: "Engineering",
    summary:
      "Solidity + Hardhat + Foundry. Coder writes, Auditor runs Slither/Aderyn/fuzz tests. Internal loop until zero Critical/High findings.",
    expectedMin: 20,
    flagAtMin: 45,
    team: { manager: "SC Manager", members: ["Coder", "Auditor"] },
    ponytail: "ultra",
  },
  {
    id: "team-fe",
    label: "Frontend Team",
    role: "Engineering",
    summary:
      "React + Next.js. Investor dashboard, wallet connect, KYC UI, document viewer. Coder/Auditor loop until clean.",
    expectedMin: 20,
    flagAtMin: 45,
    team: { manager: "FE Manager", members: ["Coder", "Auditor"] },
    ponytail: "ultra",
  },
  {
    id: "team-be",
    label: "Backend Team",
    role: "Engineering",
    summary:
      "Node.js. REST/GraphQL API, KYC/AML layer, oracle feeds, on-chain event listeners, document storage. Coder/Auditor loop until clean.",
    expectedMin: 20,
    flagAtMin: 45,
    team: { manager: "BE Manager", members: ["Coder", "Auditor"] },
    ponytail: "ultra",
  },
  {
    id: "team-test",
    label: "Test Team",
    role: "QA",
    summary:
      "Manager + Tester + Reviewer. Runs a localized mock of the full system. Any flag routes back to the responsible team and re-runs until clean.",
    expectedMin: 30,
    flagAtMin: 60,
    team: { manager: "Test Manager", members: ["Tester", "Reviewer"] },
  },
  {
    id: "agent-7-5",
    label: "Independent SC Auditor — Gate",
    role: "Security Gate",
    summary:
      "One-pass independent security audit after the Test Team. Any security issue routes back to the SC Team; everything else holds. Aware Ponytail Ultra is active.",
    expectedMin: 15,
    flagAtMin: 30,
  },
  {
    id: "agent-8",
    label: "Deployment Agent",
    role: "Deployment",
    summary:
      "Testnet (Sepolia) → verify → mainnet. Etherscan verification, multisig ownership transfer, oracle go-live, frontend/backend production deploy.",
    expectedMin: 20,
    flagAtMin: 40,
  },
  {
    id: "agent-9",
    label: "Final Validation Agent",
    role: "Final Gate",
    summary:
      "Pipeline Auditor (end-to-end consistency) + Investor Sanity Analyst + Testnet Team (Executor & Observer run a real mock transaction on Sepolia). Approves or routes back.",
    expectedMin: 30,
    flagAtMin: 60,
    team: { manager: "Validation Manager", members: ["Pipeline Auditor", "Investor Analyst", "Executor", "Observer"] },
  },
];

export const STATUS_META: Record<AgentStatus, { label: string; color: string; dot: string }> = {
  pending: { label: "Pending", color: "text-muted", dot: "bg-muted" },
  running: { label: "Running", color: "text-accent", dot: "bg-accent" },
  blocked: { label: "Blocked", color: "text-warning", dot: "bg-warning" },
  looping: { label: "Looping", color: "text-info", dot: "bg-info" },
  overdue: { label: "Overdue", color: "text-danger", dot: "bg-danger" },
  complete: { label: "Complete", color: "text-success", dot: "bg-success" },
  failed: { label: "Failed", color: "text-danger", dot: "bg-danger" },
};
