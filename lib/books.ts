// The books this LMS knows how to import. One entry per course.
// A bundle repository (several books in one clone) is fine: each entry
// names its own collection file inside the shared repo.
import path from "node:path";
import { kjvCourse } from "./kjv";

export const CONTENT_DIR = "/data/openstax-lms/content";

export type Book = {
  repo: string; // folder under CONTENT_DIR holding the cloned source
  collection: string; // file under <repo>/collections
  blurb: string; // one line shown on the course catalog
  subject: Subject; // the filter the course appears under in the Course Library
  icon: string; // one character shown on the course card
};

export const SUBJECTS = [
  "Science",
  "Nursing",
  "Physics",
  "Mathematics",
  "Computer Science",
  "Economics",
  "Business",
  "Social Sciences",
  "History",
  "Philosophy",
  "Bible",
] as const;
export type Subject = (typeof SUBJECTS)[number];

export const BOOKS: Record<string, Book> = {
  "astronomy-2e": {
    repo: "osbooks-astronomy",
    collection: "astronomy-2e.collection.xml",
    blurb: "The sky, the solar system, stars, galaxies, and the cosmos.",
    subject: "Science",
    icon: "✦",
  },
  "calculus-volume-1": {
    repo: "osbooks-calculus-bundle",
    collection: "calculus-volume-1.collection.xml",
    blurb: "Functions, limits, derivatives, and integration.",
    subject: "Mathematics",
    icon: "∫",
  },
  "prealgebra-2e": {
    repo: "osbooks-prealgebra-bundle",
    collection: "prealgebra-2e.collection.xml",
    blurb: "Whole numbers, fractions, decimals, percents, and first steps in algebra.",
    subject: "Mathematics",
    icon: "÷",
  },
  "college-algebra-2e": {
    repo: "osbooks-college-algebra-bundle",
    collection: "college-algebra-2e.collection.xml",
    blurb: "Equations, functions, polynomials, logarithms, systems, and sequences.",
    subject: "Mathematics",
    icon: "x",
  },
  "precalculus-2e": {
    repo: "osbooks-college-algebra-bundle",
    collection: "precalculus-2e.collection.xml",
    blurb: "Functions, trigonometry, analytic geometry, and a first look at calculus.",
    subject: "Mathematics",
    icon: "θ",
  },
  "introductory-statistics-2e": {
    repo: "osbooks-introductory-statistics-bundle",
    collection: "introductory-statistics-2e.collection.xml",
    blurb: "Data, probability, distributions, confidence intervals, and hypothesis tests.",
    subject: "Mathematics",
    icon: "σ",
  },
  "principles-economics-3e": {
    repo: "osbooks-principles-economics-bundle",
    collection: "principles-economics-3e.collection.xml",
    blurb: "Microeconomics and macroeconomics in one course, from scarcity to global trade.",
    subject: "Economics",
    icon: "$",
  },
  "university-physics-volume-1": {
    repo: "osbooks-university-physics-bundle",
    collection: "university-physics-volume-1.collection.xml",
    blurb: "Calculus-based mechanics, gravitation, fluids, oscillations, waves, and sound.",
    subject: "Physics",
    icon: "F",
  },
  "university-physics-volume-2": {
    repo: "osbooks-university-physics-bundle",
    collection: "university-physics-volume-2.collection.xml",
    blurb: "Calculus-based thermodynamics, electricity, magnetism, and electromagnetic waves.",
    subject: "Physics",
    icon: "B",
  },
  "university-physics-volume-3": {
    repo: "osbooks-university-physics-bundle",
    collection: "university-physics-volume-3.collection.xml",
    blurb: "Calculus-based optics, relativity, quantum mechanics, and nuclear and particle physics.",
    subject: "Physics",
    icon: "λ",
  },
  "college-physics-2e": {
    repo: "osbooks-college-physics-bundle",
    collection: "college-physics-2e.collection.xml",
    blurb: "Algebra-based physics from kinematics to particle physics, with everyday applications.",
    subject: "Physics",
    icon: "Δ",
  },
  "college-physics-ap-courses-2e": {
    repo: "osbooks-college-physics-bundle",
    collection: "college-physics-ap-courses-2e.collection.xml",
    blurb: "College Physics 2e arranged for AP Physics 1 and 2, with AP practice material.",
    subject: "Physics",
    icon: "Σ",
  },
  physics: {
    repo: "osbooks-physics",
    collection: "physics.collection.xml",
    blurb: "A first course in physics: motion, energy, waves, electricity, and the atom.",
    subject: "Physics",
    icon: "ν",
  },
  "introduction-business-2e": {
    repo: "osbooks-introduction-business",
    collection: "introduction-business-2e.collection.xml",
    blurb: "How businesses work: economics, ownership, management, marketing, finance, and careers.",
    subject: "Business",
    icon: "B",
  },
  "business-ethics": {
    repo: "osbooks-business-ethics",
    collection: "business-ethics.collection.xml",
    blurb: "Ethical reasoning for the workplace, from stakeholders and leadership to global practice.",
    subject: "Business",
    icon: "E",
  },
  "business-law-i-essentials-2e": {
    repo: "osbooks-business-law",
    collection: "business-law-i-essentials-2e.collection.xml",
    blurb: "The legal environment of business: contracts, torts, employment, antitrust, and more.",
    subject: "Business",
    icon: "§",
  },
  "principles-management": {
    repo: "osbooks-principles-of-management",
    collection: "principles-management.collection.xml",
    blurb: "Planning, organizing, leading, and controlling, with strategy and entrepreneurship.",
    subject: "Business",
    icon: "M",
  },
  "organizational-behavior": {
    repo: "osbooks-principles-of-management",
    collection: "organizational-behavior.collection.xml",
    blurb: "How people and groups behave at work: motivation, teams, leadership, and change.",
    subject: "Business",
    icon: "O",
  },
  "entrepreneurship": {
    repo: "osbooks-entrepreneurship",
    collection: "entrepreneurship.collection.xml",
    blurb: "From spotting an opportunity to launching, funding, and growing a venture.",
    subject: "Business",
    icon: "↗",
  },
  "principles-marketing": {
    repo: "osbooks-principles-marketing",
    collection: "principles-marketing.collection.xml",
    blurb: "Understanding customers and markets, then product, price, place, and promotion.",
    subject: "Business",
    icon: "%",
  },
  "principles-finance-2e": {
    repo: "osbooks-principles-finance",
    collection: "principles-finance-2e.collection.xml",
    blurb: "Financial statements, time value of money, bonds, stocks, risk, and capital budgeting.",
    subject: "Business",
    icon: "¢",
  },
  "principles-financial-accounting": {
    repo: "osbooks-principles-accounting-bundle",
    collection: "principles-financial-accounting.collection.xml",
    blurb: "Financial accounting: the accounting cycle, statements, assets, liabilities, and equity.",
    subject: "Business",
    icon: "Σ",
  },
  "principles-managerial-accounting": {
    repo: "osbooks-principles-accounting-bundle",
    collection: "principles-managerial-accounting.collection.xml",
    blurb: "Managerial accounting: costing, budgeting, variance analysis, and decision making.",
    subject: "Business",
    icon: "≡",
  },
  "introduction-intellectual-property": {
    repo: "osbooks-introduction-intellectual-property",
    collection: "introduction-intellectual-property.collection.xml",
    blurb: "Patents, trademarks, copyrights, and trade secrets, and how each is protected.",
    subject: "Business",
    icon: "©",
  },
  "foundations-information-systems": {
    repo: "osbooks-foundations-information-systems",
    collection: "foundations-information-systems.collection.xml",
    blurb: "How organizations use data, networks, security, and systems to run and compete.",
    subject: "Business",
    icon: "i",
  },
  "workplace-software-skills": {
    repo: "osbooks-workplace-software-skills",
    collection: "workplace-software-skills.collection.xml",
    blurb: "Hands-on documents, spreadsheets, presentations, and collaboration tools for work.",
    subject: "Business",
    icon: "⌘",
  },
  "introduction-philosophy-2e": {
    repo: "osbooks-introduction-philosophy",
    collection: "introduction-philosophy-2e.collection.xml",
    blurb: "The big questions: knowledge, reality, value, ethics, and political thought across traditions.",
    subject: "Philosophy",
    icon: "φ",
  },
  "introduction-python-programming": {
    repo: "osbooks-introduction-python-programming",
    collection: "introduction-python-programming.collection.xml",
    blurb: "Programming from first statements to functions, files, classes, and data, in Python.",
    subject: "Computer Science",
    icon: ">",
  },
  "principles-data-science": {
    repo: "osbooks-principles-data-science",
    collection: "principles-data-science.collection.xml",
    blurb: "Collecting, analyzing, modeling, and visualizing data, with Python throughout.",
    subject: "Computer Science",
    icon: "#",
  },
  "us-history": {
    repo: "osbooks-us-history",
    collection: "us-history.collection.xml",
    blurb: "The United States from the first Americans to the twenty-first century.",
    subject: "History",
    icon: "U",
  },
  "world-history-volume-1": {
    repo: "osbooks-world-history",
    collection: "world-history-volume-1.collection.xml",
    blurb: "World history from early human societies to 1500.",
    subject: "History",
    icon: "I",
  },
  "world-history-volume-2": {
    repo: "osbooks-world-history",
    collection: "world-history-volume-2.collection.xml",
    blurb: "World history from 1400 to the present.",
    subject: "History",
    icon: "II",
  },
  "life-liberty-and-pursuit-happiness": {
    repo: "osbooks-life-liberty-and-pursuit-happiness",
    collection: "life-liberty-and-pursuit-happiness.collection.xml",
    blurb: "U.S. history told through narratives, decision points, debates, and primary sources.",
    subject: "History",
    icon: "L",
  },
  "psychology-2e": {
    repo: "osbooks-psychology",
    collection: "psychology-2e.collection.xml",
    blurb: "The science of mind and behavior: biology, learning, memory, development, and disorders.",
    subject: "Social Sciences",
    icon: "ψ",
  },
  "introduction-sociology-3e": {
    repo: "osbooks-introduction-sociology",
    collection: "introduction-sociology-3e.collection.xml",
    blurb: "Society, culture, inequality, institutions, and social change.",
    subject: "Social Sciences",
    icon: "S",
  },
  "american-government-4e": {
    repo: "osbooks-american-government",
    collection: "american-government-4e.collection.xml",
    blurb: "The Constitution, civil liberties, political behavior, and the institutions of U.S. government.",
    subject: "Social Sciences",
    icon: "★",
  },
  "introduction-political-science": {
    repo: "osbooks-introduction-political-science",
    collection: "introduction-political-science.collection.xml",
    blurb: "Political ideas, behavior, institutions, and international relations around the world.",
    subject: "Social Sciences",
    icon: "P",
  },
  "introduction-anthropology": {
    repo: "osbooks-introduction-anthropology",
    collection: "introduction-anthropology.collection.xml",
    blurb: "Human origins, language, culture, kinship, religion, and the diversity of human life.",
    subject: "Social Sciences",
    icon: "A",
  },
  "lifespan-development": {
    repo: "osbooks-lifespan-development",
    collection: "lifespan-development.collection.xml",
    blurb: "Human growth from conception to the end of life: physical, cognitive, and social.",
    subject: "Social Sciences",
    icon: "∞",
  },
  "introduction-behavioral-neuroscience": {
    repo: "osbooks-neuroscience",
    collection: "introduction-behavioral-neuroscience.collection.xml",
    blurb: "How the nervous system produces sensation, movement, emotion, learning, and behavior.",
    subject: "Social Sciences",
    icon: "N",
  },
  "biology-2e": {
    repo: "osbooks-biology-bundle",
    collection: "biology-2e.collection.xml",
    blurb: "The chemistry of life, cells, genetics, evolution, diversity, plants, animals, and ecology.",
    subject: "Science",
    icon: "❋",
  },
  "microbiology": {
    repo: "osbooks-microbiology",
    collection: "microbiology.collection.xml",
    blurb: "Bacteria, viruses, fungi, and parasites; immunity, infection, and disease.",
    subject: "Science",
    icon: "µ",
  },
  "anatomy-and-physiology-2e": {
    repo: "osbooks-anatomy-physiology",
    collection: "anatomy-and-physiology-2e.collection.xml",
    blurb: "The structure and function of the human body, system by system.",
    subject: "Science",
    icon: "♥",
  },
  "chemistry-2e": {
    repo: "osbooks-chemistry-bundle",
    collection: "chemistry-2e.collection.xml",
    blurb: "Atoms, bonding, reactions, thermodynamics, equilibrium, and electrochemistry.",
    subject: "Science",
    icon: "⚗",
  },
  "organic-chemistry": {
    repo: "osbooks-organic-chemistry",
    collection: "organic-chemistry.collection.xml",
    blurb: "Structure, reactions, and mechanisms of carbon compounds, through biomolecules.",
    subject: "Science",
    icon: "⬡",
  },
  "nutrition": {
    repo: "osbooks-nursing-external-bundle",
    collection: "nutrition.collection.xml",
    blurb: "Nutrition science and its application to nursing care across body systems.",
    subject: "Nursing",
    icon: "N",
  },
  "pharmacology": {
    repo: "osbooks-nursing-external-bundle",
    collection: "pharmacology.collection.xml",
    blurb: "Drug classes, actions, and nursing considerations across body systems.",
    subject: "Nursing",
    icon: "℞",
  },
  "population-health": {
    repo: "osbooks-nursing-external-bundle",
    collection: "population-health.collection.xml",
    blurb: "Community and public health nursing: populations, equity, and care planning.",
    subject: "Nursing",
    icon: "P",
  },
};

// What the Course Library shows for a course: its line of description, the
// subject it is filed under and its icon. OpenStax books are listed above; the
// books of the King James Bible are in lib/kjv.ts.
export function catalogEntry(slug: string): { blurb: string; subject: Subject; icon: string } | undefined {
  const book = BOOKS[slug];
  if (book) return book;
  const kjv = kjvCourse(slug);
  return kjv ? { blurb: kjv.blurb, subject: "Bible", icon: "✝" } : undefined;
}

export const bookDir = (slug: string) => path.join(CONTENT_DIR, BOOKS[slug].repo);

export const collectionFile = (slug: string) =>
  path.join(bookDir(slug), "collections", BOOKS[slug].collection);

// Every media folder, one per repository (bundles are listed once).
// Two repositories can hold different images under the same file name,
// so the folder of the book that asked for the image is searched first.
export function mediaDirs(prefer?: string | null): string[] {
  const first = prefer && BOOKS[prefer] ? [BOOKS[prefer].repo] : [];
  const repos = new Set([...first, ...Object.values(BOOKS).map((b) => b.repo)]);
  return [...repos].map((repo) => path.join(CONTENT_DIR, repo, "media"));
}

// For the import scripts: reads the book slug from the command line,
// e.g.  npx tsx scripts/import-toc.ts calculus-volume-1
export function bookFromArgs(): string {
  const slug = process.argv[2];
  if (!slug || !BOOKS[slug]) {
    const script = path.basename(process.argv[1] ?? "script.ts");
    console.error(`Usage: npx tsx scripts/${script} <book>`);
    console.error(`Books: ${Object.keys(BOOKS).join(", ")}`);
    process.exit(1);
  }
  return slug;
}
