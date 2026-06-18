// Per-agent knowledge base. Every agent is kept current on its own domain.
//
// `seed` holds real, dated intel (last hand-refreshed below). `topics` are the
// queries a live refresh runs. `refreshAgentKnowledge` calls a search provider
// when NEWS_API_URL/NEWS_API_KEY are configured, and otherwise returns the seed
// so the dashboard always has something real to show.

export const KNOWLEDGE_AS_OF = "2026-06-16";

export type NewsItem = {
  title: string;
  source: string;
  url: string;
  date: string; // ISO
  summary: string;
};

export type Domain =
  | "oversight"
  | "valuation"
  | "strategy"
  | "legal"
  | "tokenomics"
  | "smartcontract"
  | "frontend"
  | "backend"
  | "qa"
  | "deployment"
  | "validation";

// which agent draws from which knowledge domain
export const AGENT_DOMAIN: Record<string, Domain> = {
  "agent-0": "oversight",
  "agent-1": "valuation",
  "agent-1-5": "strategy",
  "agent-2": "legal",
  "agent-3": "legal",
  "agent-3-5": "tokenomics",
  "team-sc": "smartcontract",
  "team-fe": "frontend",
  "team-be": "backend",
  "team-test": "qa",
  "agent-7-5": "smartcontract",
  "agent-8": "deployment",
  "agent-9": "validation",
};

export const DOMAINS: Record<
  Domain,
  { label: string; topics: string[]; seed: NewsItem[] }
> = {
  oversight: {
    label: "Orchestration & market signals",
    topics: ["RWA tokenization market size 2026", "agentic orchestration best practices"],
    seed: [
      {
        title: "RWA tokenization surpasses $27B in distributed asset value",
        source: "Crypto Daily",
        url: "https://cryptodaily.co.uk/2026/05/chainlink-data-moat-tokenized-finance-oracles",
        date: "2026-05-20",
        summary:
          "Tokenized RWA value crossed $27B in 2026, with oracle infrastructure underpinning a large share of equities, fund and bond issuance.",
      },
    ],
  },
  valuation: {
    label: "Property valuation & analysis",
    topics: ["real estate tokenization institutional adoption 2026", "commercial property cap rate trends"],
    seed: [
      {
        title: "Institutions to allocate 5.6% of portfolios to tokenized assets",
        source: "Gamma Assets",
        url: "https://blog.gammaassets.com/adoption-of-real-estate-tokenization/",
        date: "2026-04-30",
        summary:
          "By 2026 institutional investors expect to allocate 5.6% (HNWIs 8.6%) of portfolios to tokenized assets — tokenized real estate now treated as a legitimate structural evolution, not a novelty.",
      },
      {
        title: "Goldman Sachs GS DAP issues a real estate fund's units on-chain",
        source: "Cointrust",
        url: "https://www.cointrust.com/market-news/goldman-sachs-backed-fund-advances-real-estate-tokenization",
        date: "2026-05-12",
        summary:
          "A real estate fund issues units directly on Goldman Sachs' GS DAP platform, combining on-chain issuance with a fully regulated institutional structure.",
      },
    ],
  },
  strategy: {
    label: "Tokenization strategy & DeFi",
    topics: ["ERC-3643 adoption 2026", "RWA DeFi composability strategy"],
    seed: [
      {
        title: "ERC-3643 (T-REX) now powers ~$32B of tokenized RWA across 180+ jurisdictions",
        source: "The Paypers",
        url: "https://thepaypers.com/crypto-web3-and-cbdc/news/erc-3643-leads-rise-in-compliant-tokenized-asset-standards",
        date: "2026-05-08",
        summary:
          "ERC-3643 embeds compliance in the token itself — non-compliant transfers are architecturally impossible. Adopters include DTCC, Apex, Invesco, Franklin Templeton. Now the default for regulated institutional tokenization.",
      },
    ],
  },
  legal: {
    label: "Securities law & compliance",
    topics: ["SEC tokenization innovation exemption 2026", "RWA securities exemption Reg D Reg S"],
    seed: [
      {
        title: "SEC declares Securitize S-4 effective (June 5, 2026)",
        source: "PYMNTS",
        url: "https://www.pymnts.com/blockchain/2026/tokenization-firm-securitize-gets-sec-approval-public-debut/",
        date: "2026-06-05",
        summary:
          "Tokenization firm Securitize moved toward a public listing via a Form S-4 the SEC declared effective on June 5, 2026 — a signal of maturing regulatory acceptance.",
      },
      {
        title: "SEC confirms 2026 rollout of a tokenization 'innovation exemption'",
        source: "Banking Exchange",
        url: "https://www.bankingexchange.com/news-feed/item/10490-sec-confirms-2026-rollout-of-tokenization-innovation-exemption",
        date: "2026-03-18",
        summary:
          "Part of 'Project Crypto', the SEC is rolling out an innovation exemption clarifying how tokens are classified, issued and traded. The GENIUS Act (July 2025) already set a federal stablecoin framework.",
      },
    ],
  },
  tokenomics: {
    label: "Token economics & yield",
    topics: [
      "RWA tokenomics real yield 2026",
      "tokenized real estate yield benchmarks",
      "tokenized real estate platform fee benchmarks 2026",
      "RWA tokenization platform fee structures",
    ],
    seed: [
      {
        title: "Cross-chain pricing gaps of 1–3% on identical tokenized assets",
        source: "RWA.io — State of RWA 2026",
        url: "https://www.rwa.io/post/token-economics-rwa-guide-for-2026",
        date: "2026-02-15",
        summary:
          "The 2026 report documents 1–3% pricing gaps for identical assets across chains and 2–5% friction moving capital cross-chain — model liquidity and chain choice accordingly.",
      },
    ],
  },
  smartcontract: {
    label: "Solidity security & standards",
    topics: ["OWASP smart contract top 10 2026", "Solidity vulnerability trends 2026", "ERC-3643 implementation"],
    seed: [
      {
        title: "2026 OWASP Smart Contract Top 10 published",
        source: "OWASP Foundation",
        url: "https://owasp.org/www-project-smart-contract-top-10/",
        date: "2026-01-10",
        summary:
          "Updated Top 10 from 2025 breach data. Unchecked return values climbed to #6 — still routinely exploited. Audit for it explicitly alongside reentrancy and access control.",
      },
      {
        title: "ERC-3643 adds agent-controlled freeze/recovery + ONCHAINID",
        source: "QuillAudits",
        url: "https://www.quillaudits.com/blog/rwa/erc-3643-explained",
        date: "2026-04-02",
        summary:
          "T-REX extends ERC-20 with on-chain identity (ONCHAINID), programmable transfer compliance, and agent freeze/recovery — the recommended base for this RWA token.",
      },
    ],
  },
  frontend: {
    label: "Web3 frontend & wallets",
    topics: ["wagmi viem react 2026", "tokenized securities investor UX 2026"],
    seed: [
      {
        title: "ERC-3643 wallets require on-chain identity gating in the UI",
        source: "Tokeny",
        url: "https://tokeny.com/erc3643/",
        date: "2026-03-25",
        summary:
          "Because transfers are permissioned at the token level, the investor UI must surface ONCHAINID verification state and clearly explain why a transfer may be blocked.",
      },
    ],
  },
  backend: {
    label: "Oracles, APIs & data",
    topics: ["Chainlink proof of reserve NAVLink 2026", "RWA oracle compliance engine"],
    seed: [
      {
        title: "Chainlink ships ACE, NAVLink & Proof of Reserve for RWA",
        source: "Hedera / Chainlink",
        url: "https://hedera.com/blog/hedera-adopts-the-chainlink-data-standard-to-accelerate-defi-and-tokenized-rwa-adoption/",
        date: "2026-05-15",
        summary:
          "Three RWA services: Proof of Reserve (verifies off-chain backing), NAVLink (publishes NAV), and ACE — the Automated Compliance Engine that enforces jurisdiction-specific transfer rules. Now on AWS Marketplace.",
      },
    ],
  },
  qa: {
    label: "Testing & QA",
    topics: ["Foundry invariant fuzz testing 2026", "agentic QA mainnet fork testing"],
    seed: [
      {
        title: "Mainnet-fork testing is the pre-deploy standard",
        source: "Coinmonks",
        url: "https://medium.com/coinmonks/from-hardhat-to-mainnet-building-a-bulletproof-ci-cd-pipeline-for-smart-contracts-ffaabcce9b48",
        date: "2026-01-22",
        summary:
          "Fork mainnet locally to test against real Chainlink/liquidity before deploying. Foundry remains the dominant fuzz/invariant framework; every High/Critical finding needs an executable PoC.",
      },
    ],
  },
  deployment: {
    label: "Deployment & verification",
    topics: ["Sepolia testnet 2026", "hardhat deploy mainnet multisig 2026"],
    seed: [
      {
        title: "Sepolia remains the recommended Ethereum testnet",
        source: "Traders Union",
        url: "https://tradersunion.com/interesting-articles/testnet/best-testnets-and-airdrops/sepolia/",
        date: "2026-02-01",
        summary:
          "Sepolia mirrors mainnet (~12s blocks, 0.5–3 gwei) and is the stable target for pre-mainnet deploys. Verify on Etherscan and transfer ownership to a Gnosis Safe multisig at go-live.",
      },
    ],
  },
  validation: {
    label: "Investor readiness & validation",
    topics: ["RWA investor readiness checklist 2026", "tokenized asset due diligence proof of reserve"],
    seed: [
      {
        title: "Custody & audit must be tested end-to-end before any token is issued",
        source: "Antier / RWA.io",
        url: "https://www.rwa.io/post/tokenized-asset-compliance-checklist",
        date: "2026-03-05",
        summary:
          "Institutional due diligence now expects an independent audit plus end-to-end custody testing in staging before issuance. Legal, technical and operational readiness are interdependent.",
      },
    ],
  },
};

export type AgentKnowledge = {
  domain: Domain;
  label: string;
  asOf: string;
  items: NewsItem[];
  live: boolean; // true if fetched live via Claude, false if seed snapshot
};

// Cache live results per domain so each dashboard expand doesn't trigger a new
// (billed) web search. Refreshes after TTL.
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const cache = new Map<Domain, { at: number; items: NewsItem[] }>();

export async function refreshAgentKnowledge(agentId: string): Promise<AgentKnowledge> {
  const domain = AGENT_DOMAIN[agentId];
  const d = DOMAINS[domain];

  const cached = cache.get(domain);
  if (cached && Date.now() - cached.at < TTL_MS) {
    return { domain, label: d.label, asOf: new Date(cached.at).toISOString().slice(0, 10), items: cached.items, live: true };
  }

  // Lazy import avoids loading the SDK when no key is configured.
  const { hasClaude, fetchNewsViaClaude } = await import("./claude");
  if (hasClaude()) {
    const live = await fetchNewsViaClaude(d.label, d.topics);
    if (live && live.length) {
      cache.set(domain, { at: Date.now(), items: live });
      return { domain, label: d.label, asOf: new Date().toISOString().slice(0, 10), items: live, live: true };
    }
  }

  // Fall back to the seeded snapshot.
  return { domain, label: d.label, asOf: KNOWLEDGE_AS_OF, items: d.seed, live: false };
}
