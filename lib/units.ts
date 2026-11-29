// How chapters are grouped into tabs on the landing page.
// Presentation only: OpenStax's source has no units above the chapter level.
export type Theme = "amber" | "emerald" | "rose" | "violet";

export type Unit = {
  key: string;
  label: string;
  blurb: string;
  from: number; // first chapter number
  to: number; // last chapter number
  theme: Theme;
};

export const UNITS: Record<string, Unit[]> = {
  "astronomy-2e": [
    { key: "foundations", label: "Foundations", from: 1, to: 6, theme: "amber",
      blurb: "How science works, the sky above, gravity, light, and telescopes." },
    { key: "solar-system", label: "Solar System", from: 7, to: 14, theme: "emerald",
      blurb: "Planets, moons, rings, comets, and how the solar system formed." },
    { key: "stars", label: "Sun & Stars", from: 15, to: 24, theme: "rose",
      blurb: "The Sun, starlight, the lives and deaths of stars, and black holes." },
    { key: "cosmos", label: "Galaxies & Cosmos", from: 25, to: 30, theme: "violet",
      blurb: "The Milky Way, other galaxies, the Big Bang, and life in the universe." },
  ],
  "calculus-volume-1": [
    { key: "foundations", label: "Functions & Limits", from: 1, to: 2, theme: "amber",
      blurb: "The functions calculus is built on, and the idea of a limit." },
    { key: "differential", label: "Derivatives", from: 3, to: 4, theme: "emerald",
      blurb: "Rates of change, the rules of differentiation, and what they are used for." },
    { key: "integral", label: "Integration", from: 5, to: 6, theme: "violet",
      blurb: "Area under a curve, the Fundamental Theorem, and applications." },
  ],
  "prealgebra-2e": [
    { key: "numbers", label: "Numbers & Expressions", from: 1, to: 3, theme: "amber",
      blurb: "Whole numbers, the language of algebra, and integers." },
    { key: "parts", label: "Fractions, Decimals & Percents", from: 4, to: 6, theme: "emerald",
      blurb: "Working with parts of a whole in all three forms." },
    { key: "equations", label: "Equations", from: 7, to: 8, theme: "rose",
      blurb: "The properties of real numbers and solving linear equations." },
    { key: "applications", label: "Geometry, Polynomials & Graphs", from: 9, to: 11, theme: "violet",
      blurb: "Math models and geometry, polynomials, and graphing." },
  ],
  "college-algebra-2e": [
    { key: "foundations", label: "Foundations", from: 1, to: 2, theme: "amber",
      blurb: "Prerequisite skills, equations, and inequalities." },
    { key: "functions", label: "Functions", from: 3, to: 4, theme: "emerald",
      blurb: "What a function is, and linear functions in depth." },
    { key: "families", label: "Polynomial, Exponential & Log", from: 5, to: 6, theme: "rose",
      blurb: "Polynomial, rational, exponential, and logarithmic functions." },
    { key: "systems", label: "Systems, Conics & Sequences", from: 7, to: 9, theme: "violet",
      blurb: "Systems of equations, analytic geometry, sequences, and probability." },
  ],
  "precalculus-2e": [
    { key: "functions", label: "Functions", from: 1, to: 4, theme: "amber",
      blurb: "Functions in general, then linear, polynomial, rational, exponential, and logarithmic." },
    { key: "trigonometry", label: "Trigonometry", from: 5, to: 8, theme: "emerald",
      blurb: "Trigonometric and periodic functions, identities, equations, and applications." },
    { key: "systems", label: "Systems & Analytic Geometry", from: 9, to: 10, theme: "rose",
      blurb: "Systems of equations and inequalities, and the conic sections." },
    { key: "beyond", label: "Sequences & Intro to Calculus", from: 11, to: 12, theme: "violet",
      blurb: "Sequences, probability, counting, and a first look at limits and derivatives." },
  ],
  "introductory-statistics-2e": [
    { key: "data", label: "Data & Probability", from: 1, to: 3, theme: "amber",
      blurb: "Sampling, describing data, and the rules of probability." },
    { key: "distributions", label: "Distributions", from: 4, to: 7, theme: "emerald",
      blurb: "Discrete and continuous random variables, the normal curve, and the Central Limit Theorem." },
    { key: "inference", label: "Inference", from: 8, to: 10, theme: "rose",
      blurb: "Confidence intervals and hypothesis tests with one and two samples." },
    { key: "models", label: "Chi-Square, Regression & ANOVA", from: 11, to: 13, theme: "violet",
      blurb: "The chi-square distribution, linear regression and correlation, and one-way ANOVA." },
  ],
  "principles-economics-3e": [
    { key: "foundations", label: "Foundations", from: 1, to: 5, theme: "amber",
      blurb: "Scarcity and choice, demand and supply, labor and financial markets, and elasticity." },
    { key: "micro", label: "Microeconomics", from: 6, to: 18, theme: "emerald",
      blurb: "Consumers, firms, market structures, externalities, labor, inequality, and the public economy." },
    { key: "macro", label: "Macroeconomics", from: 19, to: 32, theme: "rose",
      blurb: "Growth, unemployment, inflation, aggregate demand and supply, money, and fiscal policy." },
    { key: "trade", label: "International Trade", from: 33, to: 34, theme: "violet",
      blurb: "Why countries trade, and the debate over globalization and protectionism." },
  ],
};

// Finds the tab a chapter belongs to, e.g. chapter 9 of astronomy-2e -> Solar System.
export function unitFor(slug: string, chapter: number): Unit | undefined {
  return UNITS[slug]?.find((u) => chapter >= u.from && chapter <= u.to);
}
