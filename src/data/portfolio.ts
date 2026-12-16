/**
 * portfolio.ts — the single source of truth for everything on this site.
 *
 * The UI, the terminal, and (later) the AI assistant all read from here.
 * If you change a fact about Lakshya, change it here and every surface
 * picks it up. See `assistant.ts` for how this feeds the future chatbot.
 */

export interface Project {
  id: string;
  name: string;
  label: string;
  status: 'AI SYSTEM' | 'SHIPPED' | 'EXPERIMENT';
  accent: 'phosphor' | 'signal' | 'violet';
  description: string;
  problem: string;
  approach: string;
  highlights: string[];
  stack: string[];
  role: string;
  year: string;
  github: string;
  image: string;
  /** Alternate screen — revealed at the cursor when hovering the row. */
  hoverImage: string;
}

export interface SkillArea {
  name: string;
  icon: 'code' | 'sparkles' | 'server' | 'zap' | 'database' | 'layout';
  description: string;
  tools: string[];
}

export interface JourneyEntry {
  period: string;
  title: string;
  detail: string;
  current?: boolean;
}

export const profile = {
  name: 'Lakshya Dharkar',
  initials: 'LD',
  role: 'Python Developer · AI Engineer',
  tagline: 'Building useful intelligence for the web.',
  intro:
    'I’m Lakshya — a Python Developer and AI Engineer focused on turning complex ideas into precise, human-centered software.',
  availability: 'Available for selected opportunities',
  location: 'India · open to remote',
  email: 'lakshyadharkar@gmail.com',
  github: 'https://github.com/Httpslakshya',
  linkedin: 'https://www.linkedin.com/in/lakshya-dharkar-571004294/',
  chess: 'https://www.chess.com/member/theycallmelakshya',
  spotify: 'https://open.spotify.com/user/31ncwlzw3g43nivume7zievwupim?si=fb0024ae543e46be',
  resume: '/resume.pdf',
  portrait: '/lakshya-portrait.webp',
  heroSignals: ['PYTHON', 'AI / ML', 'BACKEND', 'AUTOMATION'],
  /** Flavor lines for the hero “system log” card — cycled with a scramble effect. */
  systemLog: [
    'kiln-forge → consensus verified (95%)',
    'agent-prahari · 0 threat vectors detected',
    'qdrant · cited pdf knowledge base indexed',
    'cosmo · 4-agent dag active (latency: 212ms)',
    'carousel-forge · 1080px export ready',
    'failover gateway: groq · gemini · openrouter',
  ],
} as const;

export const projects: Project[] = [
  {
    id: 'prahari',
    name: 'AgentPrahari',
    label: 'AI AGENT SECURITY & GUARDRAILS',
    status: 'AI SYSTEM',
    accent: 'phosphor',
    description:
      'A deterministic, fail-closed guardrail engine defending LLM agents against prompt injection, destructive commands, and credential leakage in under 1ms.',
    problem:
      'LLM agents are susceptible to indirect prompt injection, jailbreaks, data poisoning, and unauthorized system tool execution, risking sensitive infrastructure.',
    approach:
      'A multi-layered local security engine combining bounded input canonicalization, AST & regex heuristics, and fail-closed policies that intercept threats in-memory before tools run.',
    highlights: [
      'Sub-millisecond execution (<1ms) running 100% locally in-memory with zero network latency',
      'Deterministic defense against prompt injection, destructive shell commands, SQL injection, and credential/JWT leakage',
      'Validated across a 442-case adversarial security benchmark with a 79% pass rate',
      'Shipped as an official pip-installable PyPI package backed by 52 passing unit tests',
      '1-line drop-in client wrapper compatible with FastAPI, Flask, LangChain, and CrewAI',
      'Interactive live threat interceptor dashboard deployed on Vercel',
    ],
    stack: ['Python', 'FastAPI', 'Regex/AST Heuristics', 'PyPI Packaging', 'Pytest', 'Vercel'],
    role: 'Architecture, security research, open-source author',
    year: '2026',
    github: 'https://github.com/Httpslakshya/AgentPrahari',
    image: '/projects/prahari-home.webp',
    hoverImage: '/projects/prahari-alt.webp',
  },
  {
    id: 'kiln',
    name: 'KILN Studio',
    label: 'AI INTELLIGENCE & CREATOR FORGE',
    status: 'AI SYSTEM',
    accent: 'signal',
    description:
      'An autonomous 4-agent content & intelligence forge that transforms raw web data and documents into publication-ready assets with real-time fact-checking and safety guardrails.',
    problem:
      'AI content generation suffers from hallucinations, ungrounded claims, and prompt injection vulnerabilities, while manual research-to-publish workflows across formats are fragmented and tedious.',
    approach:
      'A Supervisor-governed 4-agent consensus loop (Researcher → Verifier → Writer → Editor) cross-verifies claims across 2+ independent domains, auto-triggers revisions below 85% groundedness, and couples a Qdrant-backed cited PDF knowledge base with live fact-checking and AgentPrahari guardrails.',
    highlights: [
      'Autonomous 4-Agent consensus pipeline (Researcher, Verifier, Writer, EditorCritic) with closed-loop supervisor, reaching 95% groundedness and 92/100 editor score',
      'Cited PDF knowledge base backed by Qdrant vector database for semantic retrieval and source-grounded answers',
      'Real-time live fact-check radar with cross-source corroboration across multiple independent web domains',
      'Carousel Forge slide template exporter with 11 curated design themes and 1080px fixed-canvas export',
      'Anthropic MCP server (forge_content, live_fact_check, check_guardrails) for direct usage in Claude Desktop and Cursor',
      'AgentPrahari security guardrail integration providing in-memory defense against prompt injection and PII leakage',
    ],
    stack: ['Python', 'FastAPI', 'Qdrant', 'Groq API', 'Gemini API', 'Vite', 'Anthropic MCP'],
    role: 'Architecture, agent design, full-stack engineering',
    year: '2026',
    github: 'https://github.com/Httpslakshya/KILN-Studio',
    image: '/projects/kiln-home.webp',
    hoverImage: '/projects/kiln-carousel.webp',
  },
  {
    id: 'cosmo',
    name: 'COSMO AI',
    label: 'PERSONAL AUTOMATION',
    status: 'AI SYSTEM',
    accent: 'violet',
    description:
      'A voice-controlled desktop assistant powered by a multi-agent AI system that plans, executes, and verifies its own actions.',
    problem:
      'Voice assistants either follow rigid rules or hand everything to a single LLM call — neither can reliably handle multi-step tasks or remember anything beyond the current session.',
    approach:
      'A supervisor-worker multi-agent architecture where a Planner breaks goals into steps, an Executor carries them out, and a Critic verifies each step before moving on — backed by persistent memory and a failover-proof LLM layer.',
    highlights: [
      'Multi-agent task execution — Planner, Executor, and Critic/Verifier agents (via LangGraph) handle complex, multi-step voice commands with built-in retry logic',
      'Persistent long-term memory — hybrid dense+sparse retrieval (Chroma Cloud) recalls user preferences, notes, and past tasks',
      'Resilient LLM routing — automatic failover across multiple providers (Groq, OpenRouter, Gemini) so no single rate limit or outage breaks the assistant',
      'Lightweight footprint — runs in under 1GB RAM during active sessions',
    ],
    stack: ['Python', 'LangGraph', 'Chroma', 'Groq API', 'Pydantic', 'Speech Recognition'],
    role: 'Design, engineering, end-to-end build',
    year: '2025–2026',
    github: 'https://github.com/Httpslakshya/COSMO-AI',
    image: '/projects/cosmo-home.webp',
    hoverImage: '/projects/cosmo-alt.webp',
  },
  {
    id: 'reflekt',
    name: 'reflekt-ai',
    label: 'PROMPT INTELLIGENCE',
    status: 'AI SYSTEM',
    accent: 'signal',
    description:
      'Transforms messy, multilingual thoughts into structured AI prompts with customizable depth and style.',
    problem: 'Good AI outcomes often get lost between intent and an unstructured prompt.',
    approach:
      'A guided prompt-transformation flow preserves context while producing clearer instructions for any model.',
    highlights: [
      'Multilingual input → structured prompt output',
      'Adjustable depth and style controls',
      'Built around real prompt-engineering habits',
    ],
    stack: ['TypeScript', 'LLM APIs', 'Prompt engineering', 'UX'],
    role: 'Design, engineering, end-to-end build',
    year: '2025',
    github: 'https://github.com/Httpslakshya/reflekt-ai',
    image: '/projects/reflekt-home.webp',
    hoverImage: '/projects/reflekt-alt.webp',
  },
  {
    id: 'malwa',
    name: 'Malwa Express',
    label: 'INTERACTIVE WEB EXPERIENCE',
    status: 'EXPERIMENT',
    accent: 'violet',
    description:
      'An atmospheric 90s Bollywood night-bus journey across Central India, built around sound, memory, and motion.',
    problem: 'Most web experiences lose their identity by treating the interface as only a container.',
    approach:
      'A cinematic, story-led journey uses interaction and atmosphere to make the web feel transportive.',
    highlights: [
      'Scene-based scroll journey with ambient audio',
      'Motion and typography carry the narrative',
      'A proof that engineering can also be atmosphere',
    ],
    stack: ['HTML', 'Web Audio', 'Motion', 'Storytelling'],
    role: 'Concept, design, engineering',
    year: '2025',
    github: 'https://github.com/Httpslakshya/MalwaExpress',
    image: '/projects/malwa-home.webp',
    hoverImage: '/projects/malwa-inside.webp',
  },
];

export const skillAreas: SkillArea[] = [
  {
    name: 'AI / ML',
    icon: 'sparkles',
    description: 'Applied intelligence — multi-agent systems, RAG pipelines, and reliable LLM architectures.',
    tools: ['LangGraph', 'Multi-Agent', 'RAG', 'Qdrant / Chroma', 'Function Calling'],
  },
  {
    name: 'Python',
    icon: 'code',
    description: 'The core language — for AI workflows, APIs, automation, and PyPI-packaged libraries.',
    tools: ['FastAPI', 'Pydantic', 'asyncio', 'PyPI Packaging', 'pytest'],
  },
  {
    name: 'Backend',
    icon: 'server',
    description: 'Service architecture, MCP servers, and APIs that stay fast, typed, and resilient.',
    tools: ['FastAPI', 'Flask', 'REST APIs', 'MCP Servers', 'PostgreSQL'],
  },
  {
    name: 'Automation',
    icon: 'zap',
    description: 'Turning complex multi-step workflows into autonomous loops with deterministic guardrails.',
    tools: ['LangGraph DAGs', 'AgentPrahari', 'OS tooling', 'workflows'],
  },
  {
    name: 'Data',
    icon: 'database',
    description: 'Retrieval, hybrid dense+sparse vector search, and grounded context pipelines.',
    tools: ['Qdrant', 'Chroma', 'RRF fusion', 'SQL', 'pipelines'],
  },
  {
    name: 'Interfaces',
    icon: 'layout',
    description: 'Product-minded frontends for technical systems — clear, quick, and tactile.',
    tools: ['React', 'TypeScript', 'Vite', 'Tailwind', 'GSAP'],
  },
];

/** What Lakshya is actively exploring — shown in the “now exploring” strip. */
export const exploring = [
  'Multi-agent consensus',
  'Anthropic MCP servers',
  'Agent guardrails & security',
  'LangGraph execution DAGs',
  'Qdrant vector search',
  'RRF hybrid retrieval',
  'Failover LLM gateways',
];

export const journey: JourneyEntry[] = [
  {
    period: 'NOW',
    title: 'Python Developer · AI Engineer',
    detail:
      'Building multi-agent systems, creator tools, automation workflows, and guardrail engines where AI adds reliable value.',
    current: true,
  },
  {
    period: '2024 — NOW',
    title: 'Freelance Web Developer',
    detail:
      'Shipping responsive, mobile-first client applications with REST APIs, payment integrations, and end-to-end delivery.',
  },
  {
    period: '2023 — 2027',
    title: 'B.Tech, Computer Science Engineering',
    detail: 'Swami Vivekanand College of Engineering — core systems foundation, data structures, and Generative AI research.',
  },
];

export const education = {
  period: '2023 — 2027',
  degree: 'B.Tech, Computer Science Engineering',
  school: 'Swami Vivekanand College of Engineering',
};

export const telemetry = [
  { value: 3, suffix: '+', label: 'YEARS BUILDING' },
  { value: 5, suffix: '', label: 'SYSTEMS SHIPPED' },
  { value: 4, suffix: '', label: 'AI-POWERED' },
];

export const sections = [
  { id: 'work', label: 'Work' },
  { id: 'capabilities', label: 'Capabilities' },
  { id: 'journey', label: 'Journey' },
  { id: 'contact', label: 'Contact' },
] as const;

export interface PlaylistItem {
  src: string;
  name: string;
  artist: string;
  songTitle?: string;
  audio?: string;
}

export const playlist: PlaylistItem[] = [
  { src: '/playlist/bayaan.jpeg', name: 'Bayaan', artist: 'Seedhe Maut', songTitle: 'Pankh', audio: '/playlist/bayaan.mp3' },
  { src: '/playlist/yours-truly.jpeg', name: 'Yours Truly', artist: 'KR$NA', songTitle: 'Knock Knock', audio: '/playlist/yours-truly.mp3' },
  { src: '/playlist/gnx.jpeg', name: 'GNX', artist: 'Kendrick Lamar' },
  { src: '/playlist/lunch-break.jpeg', name: 'Lunch Break', artist: 'Seedhe Maut', songTitle: 'Pushpak Vimaan', audio: '/playlist/lunch-break.mp3' },
  { src: '/playlist/karan-aujla.jpeg', name: 'Making Memories', artist: 'Karan Aujla' },
  { src: '/playlist/naam-sujal.jpeg', name: 'Naam Sujal', artist: 'Naam Sujal' },
  { src: '/playlist/mamafication.jpeg', name: 'Mamafication', artist: 'Naam Sujal' },
  { src: '/playlist/monopoly-moves.jpeg', name: 'Monopoly Moves', artist: 'Seedhe Maut' },
  { src: '/playlist/chaar-diwaari.jpeg', name: 'Chaar Diwaari', artist: 'Chaar Diwaari' },
  { src: '/playlist/kshama.jpeg', name: 'Kshama', artist: 'Seedhe Maut' },
];

/**
 * London System — the tabiya after 1.d4 d5 2.Bf4 Nf6 3.e3.
 * (The f4 bishop is the c1 bishop — c1 is empty, not f1.)
 * Stored as a FEN so the playable board and chess.js always agree.
 */
export const londonFen = 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/4P3/PPP2PPP/RN1QKBNR w KQkq - 0 1';
