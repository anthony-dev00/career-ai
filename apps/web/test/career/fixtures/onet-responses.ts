export const MOCK_MNM_SEARCH_RESPONSE = {
  start: 1,
  end: 2,
  total: 2,
  career: [
    {
      href: "/mnm/careers/15-1252.00",
      code: "15-1252.00",
      title: "Software Developers",
      tags: { bright_outlook: true },
    },
    {
      href: "/mnm/careers/15-1253.00",
      code: "15-1253.00",
      title: "Software Quality Assurance Analysts and Testers",
      tags: {},
    },
  ],
};

export const MOCK_OCCUPATION_DETAIL_RESPONSE = {
  code: "15-1252.00",
  title: "Software Developers",
  tags: { bright_outlook: true },
  description:
    "Research, design, and develop computer and network software or specialized utility programs.",
  sample_of_reported_titles: ["Software Developer", "Software Engineer"],
  bright_outlook: [{ code: "1", title: "Rapid Growth" }],
  summary_contents: [
    { href: "/online/occupations/15-1252.00/summary/skills", title: "Skills" },
  ],
  details_contents: [
    { href: "/online/occupations/15-1252.00/details/skills", title: "Skills" },
  ],
  custom_contents: [],
};

export const MOCK_SKILLS_RESPONSE = {
  start: 1,
  end: 3,
  total: 3,
  element: [
    {
      id: "2.A.1.f",
      related: "/online/occupations/15-1252.00/related/skills/2.A.1.f",
      name: "Programming",
      description: "Writing computer programs for various purposes.",
      importance: 88,
    },
    {
      id: "2.A.1.a",
      related: "/online/occupations/15-1252.00/related/skills/2.A.1.a",
      name: "Reading Comprehension",
      description:
        "Understanding written sentences and paragraphs in work-related documents.",
      importance: 75,
    },
    {
      id: "2.A.1.b",
      related: "/online/occupations/15-1252.00/related/skills/2.A.1.b",
      name: "Critical Thinking",
      description:
        "Using logic and reasoning to identify the strengths and weaknesses of alternative solutions.",
      importance: 72,
    },
  ],
};

export const MOCK_KNOWLEDGE_RESPONSE = {
  start: 1,
  end: 2,
  total: 2,
  element: [
    {
      id: "2.C.3.a",
      related: "/online/occupations/15-1252.00/related/knowledge/2.C.3.a",
      name: "Computers and Electronics",
      description:
        "Knowledge of circuit boards, processors, chips, electronic equipment, and computer hardware and software.",
      importance: 92,
    },
    {
      id: "2.C.4.a",
      related: "/online/occupations/15-1252.00/related/knowledge/2.C.4.a",
      name: "Mathematics",
      description:
        "Knowledge of arithmetic, algebra, geometry, calculus, statistics, and their applications.",
      importance: 70,
    },
  ],
};

export const MOCK_ABILITIES_RESPONSE = {
  start: 1,
  end: 2,
  total: 2,
  element: [
    {
      id: "1.A.1.b.3",
      related: "/online/occupations/15-1252.00/related/abilities/1.A.1.b.3",
      name: "Deductive Reasoning",
      description:
        "The ability to apply general rules to specific problems to produce answers that make sense.",
      importance: 75,
    },
    {
      id: "1.A.1.b.2",
      related: "/online/occupations/15-1252.00/related/abilities/1.A.1.b.2",
      name: "Inductive Reasoning",
      description:
        "The ability to combine pieces of information to form general rules or conclusions.",
      importance: 72,
    },
  ],
};

export const MOCK_EDUCATION_RESPONSE = {
  response: [
    { code: 7, title: "Bachelor's degree", percentage_of_respondents: 65 },
    { code: 8, title: "Master's degree", percentage_of_respondents: 20 },
    {
      code: 6,
      title: "Associate's degree",
      percentage_of_respondents: 10,
    },
  ],
};

export const MOCK_CAREER_CLUSTERS_RESPONSE = [
  {
    href: "/online/career_clusters/11",
    code: "11",
    title: "Information Technology",
  },
  {
    href: "/online/career_clusters/15",
    code: "15",
    title: "Science, Technology, Engineering & Mathematics",
  },
];
