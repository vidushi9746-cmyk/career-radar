import type { InsertOpportunity } from "../../drizzle/schema.js";

interface CuratedRoleBlueprint {
  slug: string;
  title: string;
  company: string;
  companyDomain: string;
  roleType: "internship" | "full_time" | "part_time" | "contract";
  category: string;
  workMode: "remote" | "hybrid" | "onsite";
  experienceLevel: "student" | "entry" | "mid" | "senior";
  location: string;
  compensationText: string;
  stipendMonthlyMin: number;
  stipendMonthlyMax: number;
  skills: string[];
  summary: string;
  description: string;
  applyUrl: string;
  daysAgoPosted: number;
  daysUntilDeadline: number | null;
  isFeatured?: boolean;
}

const CURATED_BLUEPRINTS: CuratedRoleBlueprint[] = [
  {
    slug: "stripe-swe-intern",
    title: "Software Engineering Intern — Payments Core",
    company: "Stripe",
    companyDomain: "stripe.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "San Francisco, CA / Seattle, WA",
    compensationText: "$58/hr + housing",
    stipendMonthlyMin: 9200,
    stipendMonthlyMax: 9800,
    skills: ["TypeScript", "React", "Node.js", "PostgreSQL", "REST APIs", "Git"],
    summary:
      "Build high-reliability API surfaces and developer dashboards powering global merchant checkout flows.",
    description: `### About the Role
Join Stripe's Payments Core engineering group for a 12-week internship shipping production features used by millions of internet businesses worldwide. You will partner closely with a dedicated mentor and product team from scoping through rollout.

### What You'll Work On
- Design and implement low-latency TypeScript and Node.js services for payment orchestration
- Build accessible React components for real-time transaction observability dashboards
- Write comprehensive integration tests and participate in production design reviews

### Qualifications
- Currently pursuing a Bachelor's or Master's in Computer Science or related field
- Solid fundamentals in data structures, algorithms, and web backend/frontend engineering
- Comfortable collaborating in Git-based workflows with clear technical communication`,
    applyUrl: "https://stripe.com/jobs/university",
    daysAgoPosted: 1,
    daysUntilDeadline: 6,
    isFeatured: true,
  },
  {
    slug: "vercel-frontend-intern",
    title: "Frontend Infrastructure Intern (Next.js & DX)",
    company: "Vercel",
    companyDomain: "vercel.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "student",
    location: "Remote (Global)",
    compensationText: "$50/hr",
    stipendMonthlyMin: 8000,
    stipendMonthlyMax: 8400,
    skills: ["TypeScript", "React", "Next.js", "Tailwind CSS", "Node.js", "CI/CD"],
    summary:
      "Work on developer tooling, instant preview deployments, and ultra-fast UI primitives for the Vercel platform.",
    description: `### About the Role
Help shape the modern web developer experience at Vercel. As a Frontend Infrastructure Intern, you will collaborate directly with DX engineers building dashboard analytics, build-log streaming views, and open-source Next.js integrations.

### What You'll Work On
- Optimize React rendering pipelines and bundle performance across dashboard routes
- Build responsive, keyboard-first workflows with TypeScript and Tailwind CSS
- Contribute reproducible test suites and clean documentation for new platform capabilities

### Qualifications
- Strong experience building modern web applications with React and TypeScript
- Genuine curiosity about web performance, design systems, and developer tools
- Portfolio or GitHub projects demonstrating full-stack or UI craftsmanship`,
    applyUrl: "https://vercel.com/careers",
    daysAgoPosted: 0,
    daysUntilDeadline: 11,
    isFeatured: true,
  },
  {
    slug: "google-step-swe-intern",
    title: "Software Engineering Intern — Cloud Developer Tools",
    company: "Google",
    companyDomain: "google.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "Bengaluru, India / Mountain View, CA",
    compensationText: "$52/hr / ₹1,15,000/mo",
    stipendMonthlyMin: 7800,
    stipendMonthlyMax: 8600,
    skills: ["Python", "Java", "C++", "Go", "System Design", "Linux", "Git"],
    summary:
      "Develop distributed build diagnostics and cloud developer workflows serving enterprise engineering teams.",
    description: `### About the Role
Google Cloud Developer Tools interns tackle real-world distributed systems and tooling problems at global scale. You will design, test, and deploy production code alongside senior engineers.

### What You'll Work On
- Implement scalable telemetry and debugging features for Cloud Build pipelines
- Profile and reduce latency across multi-region microservice endpoints
- Author clear design docs and participate in code reviews

### Qualifications
- Enrolled in an undergraduate or graduate Computer Science program
- Proficiency in one or more general-purpose languages (Python, Go, Java, or C++)
- Strong analytical problem-solving and CS foundations`,
    applyUrl: "https://www.google.com/about/careers/applications/students/",
    daysAgoPosted: 2,
    daysUntilDeadline: 5,
    isFeatured: true,
  },
  {
    slug: "openai-applied-ai-intern",
    title: "Applied AI & Evaluation Engineering Intern",
    company: "OpenAI",
    companyDomain: "openai.com",
    roleType: "internship",
    category: "Data & AI",
    workMode: "onsite",
    experienceLevel: "student",
    location: "San Francisco, CA",
    compensationText: "$65/hr",
    stipendMonthlyMin: 10400,
    stipendMonthlyMax: 11200,
    skills: ["Python", "PyTorch", "LLMs", "Machine Learning", "SQL", "REST APIs"],
    summary:
      "Design automated evaluation benchmarks and tool-use reliability harnesses for frontier language models.",
    description: `### About the Role
Join the Applied AI Engineering team to build rigorous evaluation pipelines and developer-facing model tooling that measure real-world coding, reasoning, and agentic performance.

### What You'll Work On
- Build automated evaluation harnesses in Python to score multi-step LLM tasks
- Analyze failure modes and craft diagnostic visualizations for researchers
- Collaborate with product engineers to translate research improvements into API features

### Qualifications
- Strong Python engineering skills and hands-on experience with ML/LLM workflows
- Comfort designing statistically sound experiments and clean data pipelines
- Track record of shipping creative side projects or open-source ML tools`,
    applyUrl: "https://openai.com/careers/",
    daysAgoPosted: 1,
    daysUntilDeadline: 9,
    isFeatured: true,
  },
  {
    slug: "linear-product-engineer-newgrad",
    title: "Product Engineer (Early Career / New Grad)",
    company: "Linear",
    companyDomain: "linear.app",
    roleType: "full_time",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "entry",
    location: "Remote (US & Europe)",
    compensationText: "$135k–$160k/yr",
    stipendMonthlyMin: 11250,
    stipendMonthlyMax: 13300,
    skills: ["TypeScript", "React", "Node.js", "GraphQL", "PostgreSQL", "UI/UX"],
    summary:
      "Own end-to-end product features with obsessive speed, local-first sync ergonomics, and pixel-level craft.",
    description: `### About the Role
Linear is looking for an early-career Product Engineer who cares deeply about both software architecture and tactile interaction quality. You will own features end-to-end from schema design to smooth 60fps UI polish.

### What You'll Work On
- Ship high-craft collaborative planning tools built on TypeScript, React, and GraphQL
- Maintain instant client responsiveness with optimistic updates and sync queues
- Talk directly with customers and iterate rapidly on product quality

### Qualifications
- 0–2 years of experience or standout full-stack portfolio projects
- Deep comfort with TypeScript, modern React state management, and relational databases
- Strong design sensibility and pride in shipping clean, maintainable code`,
    applyUrl: "https://linear.app/careers",
    daysAgoPosted: 3,
    daysUntilDeadline: 18,
    isFeatured: true,
  },
  {
    slug: "microsoft-swe-newgrad",
    title: "Software Engineer — University Graduate (Azure AI)",
    company: "Microsoft",
    companyDomain: "microsoft.com",
    roleType: "full_time",
    category: "Software Engineering",
    workMode: "hybrid",
    experienceLevel: "entry",
    location: "Redmond, WA / Hyderabad, India",
    compensationText: "$128k–$152k/yr",
    stipendMonthlyMin: 10600,
    stipendMonthlyMax: 12600,
    skills: ["TypeScript", "Python", "Azure", "Docker", "Kubernetes", "System Design"],
    summary:
      "Build scalable cloud orchestration and observability services for next-generation Azure AI workloads.",
    description: `### About the Role
Start your full-time engineering career on Azure AI Platform. You will build distributed control-plane APIs, developer SDKs, and diagnostic portals relied on by global enterprise customers.

### What You'll Work On
- Develop resilient cloud APIs and containerized microservices on Kubernetes
- Improve telemetry, latency, and reliability across multi-tenant deployments
- Collaborate across engineering, PM, and security teams on quarterly milestones

### Qualifications
- Graduating with a BS/MS in Computer Science, Software Engineering, or equivalent
- Experience with Python, TypeScript, C#, or Go and cloud fundamentals
- Familiarity with Docker, CI/CD pipelines, and automated testing`,
    applyUrl: "https://careers.microsoft.com/v2/global/en/students",
    daysAgoPosted: 2,
    daysUntilDeadline: 14,
  },
  {
    slug: "figma-product-design-intern",
    title: "Product Design Intern — Design Systems",
    company: "Figma",
    companyDomain: "figma.com",
    roleType: "internship",
    category: "Design",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "San Francisco, CA / New York, NY",
    compensationText: "$50/hr",
    stipendMonthlyMin: 8000,
    stipendMonthlyMax: 8400,
    skills: ["Figma", "UI/UX", "Design Systems", "HTML/CSS", "Tailwind CSS"],
    summary:
      "Craft intuitive component workflows, token tooling, and collaborative canvas interactions for millions of designers.",
    description: `### About the Role
Figma's Product Design internship immerses you in real product squads shaping how teams design and build software together.

### What You'll Work On
- Prototype interactive component properties and responsive layout behaviors
- Conduct user research sessions with design-system maintainers and engineers
- Partner with engineers to refine micro-interactions and accessibility states

### Qualifications
- Portfolio showcasing strong interaction design, typography, and systems thinking
- Deep fluency with Figma prototyping and component architecture
- Bonus: comfort reading or prototyping in HTML/CSS/React`,
    applyUrl: "https://www.figma.com/careers/",
    daysAgoPosted: 4,
    daysUntilDeadline: 8,
  },
  {
    slug: "notion-fullstack-intern",
    title: "Full-Stack Software Engineering Intern",
    company: "Notion",
    companyDomain: "notion.so",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "San Francisco, CA / New York, NY",
    compensationText: "$56/hr",
    stipendMonthlyMin: 8900,
    stipendMonthlyMax: 9400,
    skills: ["TypeScript", "React", "Node.js", "PostgreSQL", "Redis", "HTML/CSS"],
    summary:
      "Build flexible block-based workspace capabilities, real-time collaboration views, and mobile web ergonomics.",
    description: `### About the Role
Help expand Notion's connected workspace for teams and students. You will ship features touching both the interactive React editor and Node.js backend services.

### What You'll Work On
- Implement new database view filters, keyboard shortcuts, and mobile sheet workflows
- Optimize PostgreSQL and Redis caching paths for workspace search
- Pair closely with designers and senior engineers on launch readiness

### Qualifications
- Currently enrolled in a CS or equivalent degree program
- Experience with TypeScript, React, and relational databases
- Passion for clean, thoughtful productivity software`,
    applyUrl: "https://www.notion.so/careers",
    daysAgoPosted: 1,
    daysUntilDeadline: 12,
  },
  {
    slug: "datadog-devops-cloud-intern",
    title: "Cloud Infrastructure & Site Reliability Intern",
    company: "Datadog",
    companyDomain: "datadoghq.com",
    roleType: "internship",
    category: "DevOps & Cloud",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "New York, NY / Paris, France",
    compensationText: "$51/hr",
    stipendMonthlyMin: 8100,
    stipendMonthlyMax: 8600,
    skills: ["Go", "Docker", "Kubernetes", "AWS", "Linux", "CI/CD", "Networking"],
    summary:
      "Automate high-throughput observability pipelines and Kubernetes cluster tooling processing trillions of daily data points.",
    description: `### About the Role
Datadog's Infrastructure teams operate one of the world's largest cloud monitoring platforms. Interns work directly on cluster reliability, autoscaling, and container tooling.

### What You'll Work On
- Build Go or Python automation services for Kubernetes workload scheduling
- Instrument metrics and alerting dashboards to catch regressions early
- Improve CI/CD deployment velocity and zero-downtime rollout safety

### Qualifications
- Strong Linux fundamentals and comfort with Docker, AWS/GCP, or Kubernetes
- Proficiency in Go, Python, or Rust
- Enthusiasm for systems reliability and infrastructure automation`,
    applyUrl: "https://careers.datadoghq.com/students/",
    daysAgoPosted: 3,
    daysUntilDeadline: 15,
  },
  {
    slug: "atlassian-backend-intern",
    title: "Backend Engineering Intern — Ecosystem APIs",
    company: "Atlassian",
    companyDomain: "atlassian.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "student",
    location: "Remote (India / Australia / US)",
    compensationText: "$46/hr / ₹1,30,000/mo",
    stipendMonthlyMin: 7200,
    stipendMonthlyMax: 7800,
    skills: ["Java", "Kotlin", "Node.js", "REST APIs", "AWS", "SQL", "Git"],
    summary:
      "Build scalable Forge platform APIs and webhook delivery systems powering thousands of Jira & Confluence apps.",
    description: `### About the Role
Work distributed-first with Atlassian's Ecosystem engineering team to design dependable APIs and developer workflows for third-party app builders.

### What You'll Work On
- Build REST and GraphQL backend endpoints with robust rate-limiting and observability
- Write unit and integration tests using automated CI pipelines
- Collaborate asynchronously across global engineering hubs

### Qualifications
- Final or penultimate year university student in CS/IT
- Hands-on experience with Java, Kotlin, TypeScript, or Node.js
- Solid understanding of HTTP APIs and relational database modeling`,
    applyUrl: "https://www.atlassian.com/company/careers/students",
    daysAgoPosted: 2,
    daysUntilDeadline: 10,
  },
  {
    slug: "snowflake-data-science-intern",
    title: "Data Science & Analytics Intern",
    company: "Snowflake",
    companyDomain: "snowflake.com",
    roleType: "internship",
    category: "Data & AI",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "Bellevue, WA / San Mateo, CA",
    compensationText: "$54/hr",
    stipendMonthlyMin: 8600,
    stipendMonthlyMax: 9100,
    skills: ["Python", "SQL", "Pandas", "Data Analysis", "A/B Testing", "Tableau"],
    summary:
      "Turn large-scale product telemetry into actionable growth insights, cohort funnels, and experimentation models.",
    description: `### About the Role
Join Snowflake's Product Analytics & Data Science group to analyze developer adoption patterns and build self-serve decision dashboards for product leadership.

### What You'll Work On
- Write clean SQL and Python pipelines analyzing multi-million-row usage datasets
- Design A/B tests and causal impact analyses for new onboarding experiences
- Present concise executive recommendations backed by interactive visual dashboards

### Qualifications
- Studying Data Science, Statistics, Computer Science, or Economics
- Strong SQL and Python (Pandas, scikit-learn) proficiency
- Ability to communicate statistical findings clearly to non-technical stakeholders`,
    applyUrl: "https://careers.snowflake.com/us/en/university",
    daysAgoPosted: 5,
    daysUntilDeadline: 19,
  },
  {
    slug: "cloudflare-security-intern",
    title: "Security Engineering Intern — Zero Trust & Edge",
    company: "Cloudflare",
    companyDomain: "cloudflare.com",
    roleType: "internship",
    category: "Cybersecurity",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "Austin, TX / London, UK / Remote",
    compensationText: "$48/hr",
    stipendMonthlyMin: 7600,
    stipendMonthlyMax: 8200,
    skills: ["Cybersecurity", "Networking", "Go", "Rust", "Python", "Linux"],
    summary:
      "Defend edge infrastructure by building automated threat detection rules, vulnerability scanners, and TLS telemetry tools.",
    description: `### About the Role
Help build a better, safer internet on Cloudflare's Security Engineering team. Interns build defensive tooling and investigate real-world edge security challenges.

### What You'll Work On
- Develop automated security checks and anomaly detection scripts in Go or Python
- Audit web authentication flows, HTTP headers, and API abuse patterns
- Partner with incident response engineers to harden internal services

### Qualifications
- Coursework or CTF/project experience in application security, networking, or cryptography
- Proficiency in Python, Go, or Rust and Linux command-line tools
- Curiosity about web protocols (HTTP/3, TLS, DNS, OAuth)`,
    applyUrl: "https://www.cloudflare.com/careers/students/",
    daysAgoPosted: 3,
    daysUntilDeadline: 7,
  },
  {
    slug: "razorpay-fullstack-newgrad",
    title: "Software Development Engineer I (Full-Stack)",
    company: "Razorpay",
    companyDomain: "razorpay.com",
    roleType: "full_time",
    category: "Software Engineering",
    workMode: "hybrid",
    experienceLevel: "entry",
    location: "Bengaluru, India",
    compensationText: "₹18–24 LPA",
    stipendMonthlyMin: 2100,
    stipendMonthlyMax: 2700,
    skills: ["TypeScript", "React", "Node.js", "Go", "MySQL", "Redis", "REST APIs"],
    summary:
      "Build merchant payout dashboards and high-availability fintech APIs serving millions of businesses across India.",
    description: `### About the Role
Join Razorpay's Banking & Checkout Engineering team as an SDE-1. You will build fast, resilient web interfaces and distributed backend APIs handling high transaction throughput.

### What You'll Work On
- Develop responsive React + TypeScript merchant portals and mobile-friendly checkout components
- Build idempotent Node.js / Go microservices backed by MySQL and Redis
- Participate in on-call reliability practices and performance tuning

### Qualifications
- 0–2 years of software development experience (2025/2026 graduates welcome)
- Strong grasp of JavaScript/TypeScript, React, REST API design, and SQL databases
- Demonstrated ability to ship full-stack web projects cleanly`,
    applyUrl: "https://razorpay.com/jobs/",
    daysAgoPosted: 1,
    daysUntilDeadline: 21,
    isFeatured: true,
  },
  {
    slug: "airbnb-apm-intern",
    title: "Associate Product Manager (APM) Intern",
    company: "Airbnb",
    companyDomain: "airbnb.com",
    roleType: "internship",
    category: "Product",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "San Francisco, CA",
    compensationText: "$52/hr",
    stipendMonthlyMin: 8300,
    stipendMonthlyMax: 8800,
    skills: ["Product Strategy", "A/B Testing", "SQL", "Data Analysis", "UI/UX", "Agile"],
    summary:
      "Lead discovery, specs, and cross-functional launches for guest search and mobile booking experiences.",
    description: `### About the Role
Airbnb's APM Internship gives aspiring product leaders hands-on ownership of a high-visibility product initiative alongside world-class designers and engineers.

### What You'll Work On
- Conduct user interviews and funnel analysis to identify booking friction points
- Write crisp product requirement specs and define experiment success metrics
- Coordinate design critiques, engineering milestones, and launch communications

### Qualifications
- Undergraduate or graduate student passionate about consumer products
- Analytical mindset with comfort in SQL or product analytics tools
- Strong user empathy and experience shipping a team or campus product`,
    applyUrl: "https://careers.airbnb.com/university/",
    daysAgoPosted: 4,
    daysUntilDeadline: 4,
  },
  {
    slug: "nvidia-ml-engineer-newgrad",
    title: "Deep Learning Software Engineer — New Grad",
    company: "NVIDIA",
    companyDomain: "nvidia.com",
    roleType: "full_time",
    category: "Data & AI",
    workMode: "onsite",
    experienceLevel: "entry",
    location: "Santa Clara, CA / Pune, India",
    compensationText: "$145k–$175k/yr",
    stipendMonthlyMin: 12000,
    stipendMonthlyMax: 14500,
    skills: ["Python", "C++", "PyTorch", "Machine Learning", "LLMs", "Linux"],
    summary:
      "Optimize inference kernels, model quantization pipelines, and developer SDKs for modern AI workloads.",
    description: `### About the Role
Join NVIDIA's Deep Learning Software team to accelerate training and inference performance across foundational models and enterprise AI pipelines.

### What You'll Work On
- Profile and optimize PyTorch and TensorRT inference workflows
- Implement Python and C++ benchmarking suites for multimodal models
- Collaborate with architecture teams on next-generation developer libraries

### Qualifications
- BS/MS in Computer Science, Electrical Engineering, or Machine Learning
- Strong programming skills in Python and C++
- Hands-on familiarity with PyTorch, neural network training, or GPU profiling`,
    applyUrl: "https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/",
    daysAgoPosted: 2,
    daysUntilDeadline: 25,
  },
  {
    slug: "postman-mobile-react-native-intern",
    title: "Mobile & Cross-Platform Engineering Intern",
    company: "Postman",
    companyDomain: "postman.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "student",
    location: "Remote (India / US)",
    compensationText: "₹90,000/mo / $42/hr",
    stipendMonthlyMin: 3500,
    stipendMonthlyMax: 6700,
    skills: ["TypeScript", "React", "React Native", "REST APIs", "Tailwind CSS", "Git"],
    summary:
      "Build responsive mobile-first API inspection views and offline-friendly notification flows for developers on the go.",
    description: `### About the Role
Postman is building seamless cross-device experiences so developers can review API monitors, alerts, and workspace comments directly from mobile devices.

### What You'll Work On
- Build responsive React and React Native screens with fluid touch ergonomics
- Integrate real-time REST/GraphQL workspace feeds with clean caching
- Collaborate on component accessibility and mobile performance profiling

### Qualifications
- Experience building mobile-responsive web apps or React Native apps in TypeScript
- Familiarity with REST APIs, state management, and modern CSS layouts
- Strong attention to user experience on small viewports`,
    applyUrl: "https://www.postman.com/company/careers/",
    daysAgoPosted: 1,
    daysUntilDeadline: 16,
  },
  {
    slug: "shopify-backend-intern",
    title: "Developer Intern — Commerce Platform",
    company: "Shopify",
    companyDomain: "shopify.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "student",
    location: "Remote (North America / Europe)",
    compensationText: "$45/hr",
    stipendMonthlyMin: 7200,
    stipendMonthlyMax: 7600,
    skills: ["TypeScript", "React", "GraphQL", "MySQL", "Redis", "Docker"],
    summary:
      "Ship high-impact storefront and merchant admin features deployed continuously to millions of global shops.",
    description: `### About the Role
Shopify's remote-first engineering internship pairs you with experienced mentors to build scalable commerce tools with real production traffic from week one.

### What You'll Work On
- Build GraphQL APIs and React UI workflows for merchant inventory & order tracking
- Optimize SQL queries and caching strategies for high-traffic flash sales
- Demo shipped work directly to engineering leadership

### Qualifications
- Passionate builder with hands-on web development experience (projects, hackathons, or coursework)
- Comfortable picking up new codebases quickly and writing automated tests
- Collaborative, self-directed remote communication style`,
    applyUrl: "https://www.shopify.com/careers/interns",
    daysAgoPosted: 3,
    daysUntilDeadline: 13,
  },
  {
    slug: "canva-growth-marketing-intern",
    title: "Product Marketing & Growth Analytics Intern",
    company: "Canva",
    companyDomain: "canva.com",
    roleType: "internship",
    category: "Marketing & Growth",
    workMode: "hybrid",
    experienceLevel: "student",
    location: "Sydney, Australia / Remote APAC",
    compensationText: "$34/hr",
    stipendMonthlyMin: 5400,
    stipendMonthlyMax: 5900,
    skills: ["Data Analysis", "A/B Testing", "SQL", "Excel", "Product Strategy", "Figma"],
    summary:
      "Design student acquisition campaigns, onboarding activation experiments, and retention dashboards for Canva Education.",
    description: `### About the Role
Help empower students and educators globally by joining Canva's Growth & Lifecycle Marketing team. You will combine creative storytelling with rigorous funnel analytics.

### What You'll Work On
- Analyze user onboarding drop-offs and propose targeted lifecycle experiments
- Build campaign performance reports in SQL and spreadsheets
- Partner with designers to launch seasonal student campaigns

### Qualifications
- Pursuing a degree in Marketing, Business, Analytics, or Communications
- Strong analytical thinking with comfort in spreadsheets, funnels, and A/B testing
- Creative communicator with an eye for clear brand messaging`,
    applyUrl: "https://www.lifeatcanva.com/en/jobs/",
    daysAgoPosted: 6,
    daysUntilDeadline: 20,
  },
  {
    slug: "goldman-fintech-analyst-intern",
    title: "Engineering & Quant Operations Summer Analyst",
    company: "Goldman Sachs",
    companyDomain: "goldmansachs.com",
    roleType: "internship",
    category: "Finance & Ops",
    workMode: "onsite",
    experienceLevel: "student",
    location: "New York, NY / Bengaluru, India / London, UK",
    compensationText: "$50/hr / ₹1,00,000/mo",
    stipendMonthlyMin: 7500,
    stipendMonthlyMax: 8400,
    skills: ["Python", "SQL", "Java", "Data Analysis", "Excel", "System Design"],
    summary:
      "Build risk analytics dashboards, automated reconciliation tools, and low-latency market data feeds.",
    description: `### About the Role
Goldman Sachs Engineering & Operations analysts solve complex financial modeling and automation challenges across global markets.

### What You'll Work On
- Develop Python and Java tools automating daily portfolio risk reporting
- Query and validate structured financial datasets using SQL
- Collaborate with trading desks and operations leads to streamline workflows

### Qualifications
- Penultimate-year student in Computer Science, Mathematics, Engineering, or Finance
- Strong programming fundamentals in Python or Java and solid SQL skills
- Detail-oriented problem solver thriving in fast-paced environments`,
    applyUrl: "https://www.goldmansachs.com/careers/students/",
    daysAgoPosted: 5,
    daysUntilDeadline: 3,
  },
  {
    slug: "supabase-dx-engineer",
    title: "Junior Full-Stack & Developer Relations Engineer",
    company: "Supabase",
    companyDomain: "supabase.com",
    roleType: "full_time",
    category: "Software Engineering",
    workMode: "remote",
    experienceLevel: "entry",
    location: "Remote (Worldwide)",
    compensationText: "$105k–$130k/yr",
    stipendMonthlyMin: 8750,
    stipendMonthlyMax: 10800,
    skills: ["TypeScript", "PostgreSQL", "Next.js", "React", "Docker", "REST APIs"],
    summary:
      "Build open-source starter templates, Postgres developer tooling, and technical guides for the global developer community.",
    description: `### About the Role
Supabase is an open-source Postgres development platform. As a Junior Full-Stack & DX Engineer, you will build reference applications, improve Studio UX, and help developers succeed with Postgres.

### What You'll Work On
- Maintain TypeScript SDK examples, Next.js starters, and Studio UI improvements
- Triage community GitHub issues and ship clear, reproducible fixes
- Publish concise engineering tutorials and architecture walkthroughs

### Qualifications
- Strong TypeScript, React/Next.js, and SQL/PostgreSQL portfolio projects
- Clear written communication and genuine enjoyment of open-source software
- Comfortable working autonomously in an async, globally distributed team`,
    applyUrl: "https://supabase.com/careers",
    daysAgoPosted: 2,
    daysUntilDeadline: 28,
  },
  {
    slug: "spotify-data-engineer-newgrad",
    title: "Associate Data Engineer — Personalization",
    company: "Spotify",
    companyDomain: "spotify.com",
    roleType: "full_time",
    category: "Data & AI",
    workMode: "hybrid",
    experienceLevel: "entry",
    location: "Stockholm, Sweden / New York, NY",
    compensationText: "$118k–$138k/yr",
    stipendMonthlyMin: 9800,
    stipendMonthlyMax: 11500,
    skills: ["Python", "SQL", "Spark", "GCP", "Data Analysis", "CI/CD"],
    summary:
      "Build resilient batch and streaming data pipelines feeding music discovery models and listener insights.",
    description: `### About the Role
Join Spotify's Personalization Data Engineering squad to design dependable, well-tested data pipelines operating at hundreds of millions of active listeners.

### What You'll Work On
- Build scalable Apache Spark and Python ETL workflows on Google Cloud Platform
- Enforce data quality monitoring, schema contracts, and cost efficiency
- Partner with ML researchers to serve clean training features

### Qualifications
- 0–2 years of experience or strong academic/internship work in data engineering
- Proficiency in Python, SQL, and distributed processing concepts
- Interest in data quality, observability, and collaborative engineering`,
    applyUrl: "https://www.lifeatspotify.com/students",
    daysAgoPosted: 4,
    daysUntilDeadline: 22,
  },
  {
    slug: "zerodha-systems-intern",
    title: "Backend & Systems Engineering Intern",
    company: "Zerodha",
    companyDomain: "zerodha.com",
    roleType: "internship",
    category: "Software Engineering",
    workMode: "onsite",
    experienceLevel: "student",
    location: "Bengaluru, India",
    compensationText: "₹65,000/mo",
    stipendMonthlyMin: 800,
    stipendMonthlyMax: 950,
    skills: ["Go", "Python", "PostgreSQL", "Redis", "Linux", "Docker"],
    summary:
      "Work on lean, high-throughput brokerage infrastructure and open-source developer tools in a zero-bloat engineering culture.",
    description: `### About the Role
Zerodha's technology team builds some of India's highest-throughput retail trading systems with a remarkably lean, high-autonomy engineering team.

### What You'll Work On
- Build fast Go and Python backend utilities for market data and reporting
- Optimize PostgreSQL schemas and Redis pipelines for predictable latency
- Contribute to internal open-source tooling and documentation

### Qualifications
- Strong fundamentals in Linux, networking, SQL, and Go or Python
- Self-driven builder with public GitHub projects or systems coursework
- Preference for simple, durable engineering over unnecessary complexity`,
    applyUrl: "https://zerodha.tech/",
    daysAgoPosted: 3,
    daysUntilDeadline: 17,
  },
  {
    slug: "hashicorp-cloud-devops-newgrad",
    title: "Junior Cloud & DevOps Engineer",
    company: "HashiCorp",
    companyDomain: "hashicorp.com",
    roleType: "full_time",
    category: "DevOps & Cloud",
    workMode: "remote",
    experienceLevel: "entry",
    location: "Remote (US / EMEA)",
    compensationText: "$112k–$132k/yr",
    stipendMonthlyMin: 9300,
    stipendMonthlyMax: 11000,
    skills: ["Go", "AWS", "Docker", "Kubernetes", "CI/CD", "Linux", "Networking"],
    summary:
      "Automate multi-cloud provisioning pipelines and developer platform workflows for enterprise infrastructure teams.",
    description: `### About the Role
Work remotely with HashiCorp's Cloud Platform team to build reproducible infrastructure modules, CI workflows, and secure deployment automation.

### What You'll Work On
- Author infrastructure-as-code templates and Go CLI helpers
- Maintain Kubernetes test clusters and automated security scanning pipelines
- Troubleshoot cloud networking and container runtime edge cases

### Qualifications
- Hands-on experience with AWS/GCP/Azure, Docker, and GitHub Actions or CI/CD
- Familiarity with Go or Python scripting and Linux administration
- Clear documentation habits and collaborative remote mindset`,
    applyUrl: "https://www.hashicorp.com/careers",
    daysAgoPosted: 5,
    daysUntilDeadline: 26,
  },
  {
    slug: "duolingo-ux-design-newgrad",
    title: "Associate Product Designer — Mobile Learning",
    company: "Duolingo",
    companyDomain: "duolingo.com",
    roleType: "full_time",
    category: "Design",
    workMode: "hybrid",
    experienceLevel: "entry",
    location: "Pittsburgh, PA / New York, NY",
    compensationText: "$115k–$135k/yr",
    stipendMonthlyMin: 9500,
    stipendMonthlyMax: 11200,
    skills: ["Figma", "UI/UX", "Design Systems", "A/B Testing", "Product Strategy"],
    summary:
      "Design playful, habit-forming mobile interfaces backed by rapid experimentation for tens of millions of learners.",
    description: `### About the Role
Join Duolingo's Design team to create joyful, accessible mobile learning experiences. You will pair expressive craft with data-informed iteration.

### What You'll Work On
- Design mobile-first interaction flows, streak feedback loops, and micro-copy
- Collaborate with engineers and PMs to run high-velocity A/B experiments
- Contribute accessible mobile components to Duolingo's design system

### Qualifications
- Portfolio showing mobile UI/UX craft and clear design rationale
- Fluency in Figma and interactive prototyping
- Empathy for diverse global learners and iterative testing`,
    applyUrl: "https://careers.duolingo.com/",
    daysAgoPosted: 4,
    daysUntilDeadline: 19,
  },
];

export function buildCuratedSeedOpportunities(now = new Date()): InsertOpportunity[] {
  const dayMs = 24 * 60 * 60 * 1000;
  return CURATED_BLUEPRINTS.map(item => {
    const postedAt = new Date(now.getTime() - item.daysAgoPosted * dayMs);
    const deadlineAt =
      item.daysUntilDeadline !== null
        ? new Date(now.getTime() + item.daysUntilDeadline * dayMs)
        : null;

    return {
      externalKey: `curated:${item.slug}`,
      title: item.title,
      company: item.company,
      companyLogo: null,
      companyDomain: item.companyDomain,
      roleType: item.roleType,
      category: item.category,
      workMode: item.workMode,
      experienceLevel: item.experienceLevel,
      location: item.location,
      compensationText: item.compensationText,
      stipendMonthlyMin: item.stipendMonthlyMin,
      stipendMonthlyMax: item.stipendMonthlyMax,
      skillsJson: JSON.stringify(item.skills),
      summary: item.summary,
      description: item.description,
      applyUrl: item.applyUrl,
      source: "curated",
      postedAt,
      deadlineAt,
      isFeatured: Boolean(item.isFeatured),
    };
  });
}
