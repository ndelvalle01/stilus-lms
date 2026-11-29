// The site's themes. Their colours and fonts live in app/globals.css,
// under [data-theme="<id>"].
export const THEMES_LIST = [
  { id: "clean", label: "Clean" },
  { id: "mint", label: "Mint" },
  { id: "vibrant", label: "Vibrant" },
  { id: "dark", label: "Dark" },
  { id: "crimson", label: "Crimson" },
  { id: "editorial", label: "Editorial" },
  { id: "azure", label: "Azure" },
] as const;

export const THEME_IDS = THEMES_LIST.map((t) => t.id);
export const THEME_KEY = "staxlib-theme"; // where the browser remembers the choice
