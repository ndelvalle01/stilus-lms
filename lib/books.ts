// The books this LMS knows how to import. One entry per course.
// A bundle repository (several books in one clone) is fine: each entry
// names its own collection file inside the shared repo.
import path from "node:path";

export const CONTENT_DIR = "/data/openstax-lms/content";

export type Book = {
  repo: string; // folder under CONTENT_DIR holding the cloned source
  collection: string; // file under <repo>/collections
  blurb: string; // one line shown on the course catalog
  subject: Subject; // the filter the course appears under in the Course Library
  icon: string; // one character shown on the course card
};

export const SUBJECTS = ["Science", "Mathematics", "Economics"] as const;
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
};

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
