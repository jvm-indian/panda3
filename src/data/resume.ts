export interface EducationItem {
  institution: string;
  degree: string;
  location: string;
  period: string;
  score: string;
  coursework?: string;
}

export interface SkillGroup {
  id: string;
  index: string;
  category: string;
  shortLabel: string;
  items: string[];
}

export interface ProjectItem {
  id: string;
  index: string;
  title: string;
  tagline: string;
  githubUrl: string;
  highlights: string[];
}

export interface AchievementItem {
  title: string;
  detail: string;
}

export interface CertificationItem {
  title: string;
  issuer: string;
}

export const RESUME_URL = "/assets/aistudio/Updated_Resume_abe8d599.pdf";

export const PROFILE = {
  fullName: "Pravallika M",
  firstName: "Pravallika",
  lastInitial: "M",
  phone: "+91 9739895755",
  email: "pravallikam31@gmail.com",
  linkedin: "https://www.linkedin.com/in/pravallika-m-833396279",
  github: "https://github.com/pravallikam31-spec",
  degree: "B.E. in Information Science & Engineering",
  institution: "SJB Institute of Technology (SJBIT)",
  location: "Bengaluru, Karnataka",
  period: "2023 – 2027",
  scoreSummary: "CGPA 8.61/10 · 6th Sem SGPA 9.26",
};

export const INTRO_PROMPTS = [
  "Health Drift AI — Early lifestyle-based disease risk prediction platform.",
  "CivicQ — End-to-end civic issue reporting and infrastructure tracking app.",
  "Temple to Ayurveda — Converting temple floral waste into sustainable products.",
  "Nayantara — AI-based solution designed for neurodivergent children.",
];

export const INTRO_FOCUS_ROWS = [
  "JAVA · PYTHON · C · JS",
  "REACT.JS · TAILWIND CSS",
  "FIREBASE · MYSQL · FIRESTORE",
  "REST APIS · GIT · AGILE",
];

export const SKILL_GROUPS: SkillGroup[] = [
  {
    id: "languages",
    index: "01",
    category: "Programming Languages",
    shortLabel: "Programming Languages",
    items: ["Java", "Python", "C", "JavaScript"],
  },
  {
    id: "cs",
    index: "02",
    category: "Computer Science",
    shortLabel: "Computer Science",
    items: [
      "Data Structures & Algorithms",
      "Object-Oriented Programming",
      "Operating Systems",
      "Computer Networks",
      "DBMS",
      "Software Engineering",
    ],
  },
  {
    id: "web",
    index: "03",
    category: "Web Technologies",
    shortLabel: "Web Technologies",
    items: ["HTML", "CSS", "React.js", "Tailwind CSS"],
  },
  {
    id: "backend",
    index: "04",
    category: "Backend & Database",
    shortLabel: "Backend & Database",
    items: ["Firebase", "MySQL", "Firebase Firestore"],
  },
  {
    id: "tools",
    index: "05",
    category: "Developer Tools",
    shortLabel: "Developer Tools",
    items: ["Git", "GitHub", "VS Code", "IntelliJ"],
  },
  {
    id: "concepts",
    index: "06",
    category: "Concepts",
    shortLabel: "Concepts",
    items: ["REST APIs", "SDLC", "Agile Development", "Debugging", "Problem Solving"],
  },
  {
    id: "practices",
    index: "07",
    category: "Development Practices",
    shortLabel: "Development Practices",
    items: [
      "Object-Oriented Design",
      "REST APIs",
      "Git Version Control",
      "Debugging",
      "SDLC",
      "Agile Methodologies",
    ],
  },
];

export const EDUCATION: EducationItem[] = [
  {
    institution: "SJB Institute of Technology (SJBIT)",
    degree: "Bachelor of Engineering in Information Science & Engineering",
    location: "Bengaluru, Karnataka",
    period: "2023 – 2027",
    score: "CGPA: 8.61/10 · 6th Semester SGPA: 9.26",
    coursework:
      "Data Structures & Algorithms, Object-Oriented Programming, Operating Systems, Computer Networks, DBMS, Software Engineering",
  },
  {
    institution: "Kumarans PU College",
    degree: "Pre-University (Science)",
    location: "Bengaluru, Karnataka",
    period: "2021 – 2023",
    score: "Percentage: 87.5%",
  },
  {
    institution: "Auden Public School",
    degree: "SSLC",
    location: "Bengaluru, Karnataka",
    period: "2021",
    score: "Percentage: 91.36%",
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    id: "health-drift-ai",
    index: "01",
    title: "Health Drift AI",
    tagline: "AI-powered health monitoring & disease risk prediction",
    githubUrl: "https://github.com/pravallikam31-spec",
    highlights: [
      "Developed an AI-powered health monitoring platform for early lifestyle-based disease risk prediction using a modular frontend and backend architecture.",
      "Built the frontend and backend modules for food tracking, medication reminders, sleep monitoring, and wellness insights.",
    ],
  },
  {
    id: "civicq",
    index: "02",
    title: "CivicQ",
    tagline: "Civic issue reporting & infrastructure tracking",
    githubUrl: "https://github.com/pravallikam31-spec",
    highlights: [
      "Developed a civic issue reporting platform to enable users to report and track public infrastructure issues.",
      "Independently designed, developed, tested, and deployed the complete application.",
    ],
  },
  {
    id: "temple-to-ayurveda",
    index: "03",
    title: "Temple to Ayurveda",
    tagline: "Sustainable floral waste to Ayurvedic products",
    githubUrl: "https://github.com/pravallikam31-spec",
    highlights: [
      "Developed a platform that converts temple floral waste into value-added Ayurvedic products through sustainable waste management and resource optimization.",
      "Designed the frontend, collaborated on solution development, and presented the project during hackathon evaluations.",
    ],
  },
  {
    id: "nayantara",
    index: "04",
    title: "Nayantara",
    tagline: "AI-based solution for neurodivergent children",
    githubUrl: "https://github.com/pravallikam31-spec",
    highlights: [
      "Contributed to the planning and presentation of an AI-based solution for neurodivergent children.",
      "Assisted in documentation, feature planning, and project demonstrations.",
    ],
  },
];

export const ACHIEVEMENTS: AchievementItem[] = [
  {
    title: "Google Developer Groups (GDG) Hackathon 2026",
    detail: "Secured 3rd Place.",
  },
  {
    title: "Smart India Hackathon (SIH) 2025",
    detail:
      "Selected among the Top 5 teams from 500+ submitted ideas during the institutional evaluation.",
  },
  {
    title: "Technex 2026 – IIT (BHU), Varanasi",
    detail:
      "Finalist in both Eco Hackathon and Eureka after qualifying through two competitive online rounds.",
  },
  {
    title: "Tata Elxsi Hackathon",
    detail: "Participated in solving industry-oriented software engineering challenges.",
  },
];

export const CERTIFICATIONS: CertificationItem[] = [
  {
    title: "AWS Cloud Technical Essentials",
    issuer: "Coursera",
  },
  {
    title: "Patent Law for Engineers and Scientists",
    issuer: "NPTEL",
  },
  {
    title: "Social Networks",
    issuer: "NPTEL",
  },
];
