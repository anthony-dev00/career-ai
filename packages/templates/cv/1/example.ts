import type { CvDocumentInput } from "@thorneai/types/cv";

export const example: CvDocumentInput = {
  contact_information: {
    full_name: "Example Name",
    email: "example@gmail.com",
    phone: "+1 (689) 290-3809",
    city: "Houston",
    state: "TX",
    linkedin_url: "https://linkedin.com/in/example",
    github_url: "https://github.com/example",
    other_urls: ["https://example.dev"],
  },
  professional_summary: {
    summary_text:
      "Full-stack AI engineer shipping production web products with measurable impact across platform reliability, performance, and growth.",
    key_highlights: [
      "Built AI SaaS infrastructure powering 25+ enterprise clients and 150k+ monthly API calls.",
      "Delivered 99.97% uptime systems with Redis caching, CI/CD, and real-time monitoring.",
      "Launched product experiences across Next.js, React, Stripe, and PostgreSQL stacks.",
    ],
  },
  work_experience: [
    {
      title: "Lead Software Developer",
      company: "Acme Consulting",
      location: "Houston, TX",
      start_date: "XXXX XXXX",
      end_date: "Present",
      responsibilities: [
        "Designed and developed a corporate website for Acme Consulting, which includes a blog, services page, and contact form.",
        "Implemented a content management system for the website, allowing the client to easily update the content.",
        "Integrated the website with Acme Consulting's CRM system to streamline lead management.",
      ],
      technologies: [
        "Next.js",
        "Tailwind CSS",
        "Shadcn UI",
        "Stripe",
        "PostgreSQL",
      ],
    },
    {
      title: "Software Developer",
      company: "Acme Developers",
      location: "Austin, TX",
      start_date: "Mar 2025",
      end_date: "Present",
      responsibilities: [
        "Architected enterprise SaaS with 100+ REST APIs and 200+ React components.",
        "Built infrastructure supporting 99.97% uptime with Redis caching and CI/CD.",
      ],
      technologies: ["React", "Redis", "S3", "Sharp", "Stripe"],
    },
  ],
  education: [
    {
      institution: "Example University",
      degree: "B.S. in Computer Science",
      end_date: "May 2028",
      location: "Houston, TX",
    },
  ],
  technical_skills: {
    programming_languages: ["Python", "JavaScript", "TypeScript", "Go", "SQL"],
    frameworks: ["Next.js", "React", "FastAPI", "Express"],
    databases: ["PostgreSQL", "MySQL", "SQLite"],
    tools: ["Git", "Docker", "Stripe", "Lighthouse"],
    cloud_platforms: ["AWS", "DigitalOcean", "S3"],
    operating_systems: ["Linux", "macOS"],
    other_technical: ["RAG search", "REST APIs", "Redis caching"],
  },
  soft_skills: {
    leadership: ["Leadership"],
    communication: ["Communication"],
    problem_solving: ["Problem solving"],
    teamwork: ["Teamwork"],
    other_soft_skills: [],
  },
  projects: [
    {
      name: "Exercise Tracker App",
      role: "Sole developer",
      technologies: ["Python", "FastAPI", "PostgreSQL", "Docker", "MediaPipe"],
      url: "https://github.com/example/tracker-app",
      features: [
        "Implemented exercise classifier with 95%+ accuracy.",
        "Optimized Lighthouse performance score to 100.",
      ],
    },
  ],
  certifications: [
    {
      name: "AWS Certified Developer",
      issuer: "Amazon Web Services",
      issue_date: "2025",
      expiry_date: "2028",
      credential_id: "AWS-DEV-EXAMPLE",
      verification_url: "https://aws.amazon.com/certification",
    },
  ],
  languages: [
    {
      language: "English",
      proficiency: "Professional",
      certification: null,
    },
    {
      language: "Nepali",
      proficiency: "Native",
      certification: null,
    },
  ],
  achievements: [
    {
      title: "Hackathon Winner",
      issuer: "Houston Dev Week",
      date: "2024",
      description:
        "Won first place by building an AI-powered productivity assistant in 24 hours.",
    },
  ],
  publications: [
    {
      title: "Improving Latency in Modern SaaS Platforms",
      authors: ["Example Name", "Teammate Name"],
      publication: "Engineering Weekly",
      date: "2025",
      url: "https://example.dev/publication",
      doi: null,
    },
  ],
  volunteer_experience: [
    {
      organization: "Code For Youth",
      role: "Volunteer Mentor",
      location: "Houston, TX",
      start_date: "2024",
      end_date: "Present",
      description: [
        "Mentored high-school students on web development fundamentals.",
        "Ran monthly workshops on APIs, Git workflows, and deployment basics.",
      ],
    },
  ],
  references: [
    {
      name: "Jane Smith",
      title: "Engineering Director",
      company: "Acme Consulting",
      email: "jane@acme.com",
      phone: "+1 555 0123",
      relationship: "Manager",
    },
  ],
  additional_sections: [
    {
      section_name: "Community",
      content:
        "Active mentor in early-career engineering communities focused on practical full-stack training.",
      structured_items: [
        {
          name: "Mentorship",
          summary: "Guided 30+ students through portfolio projects and interview prep.",
        },
      ],
    },
  ],
};
