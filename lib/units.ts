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
};

// Finds the tab a chapter belongs to, e.g. chapter 9 of astronomy-2e -> Solar System.
export function unitFor(slug: string, chapter: number): Unit | undefined {
  return UNITS[slug]?.find((u) => chapter >= u.from && chapter <= u.to);
}
