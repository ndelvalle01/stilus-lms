import type { Theme } from "@/lib/units";

// Full class names are written out so Tailwind can find them when it scans this file.
export const THEMES: Record<Theme, { active: string; bar: string; badge: string; exam: string }> = {
  amber: {
    active: "border-amber-400 bg-amber-400 text-black",
    bar: "bg-amber-400",
    badge: "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200",
    exam: "bg-amber-400 text-black hover:bg-amber-300",
  },
  emerald: {
    active: "border-emerald-500 bg-emerald-500 text-black",
    bar: "bg-emerald-500",
    badge: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
    exam: "bg-emerald-500 text-black hover:bg-emerald-400",
  },
  rose: {
    active: "border-rose-600 bg-rose-600 text-white",
    bar: "bg-rose-600",
    badge: "bg-rose-100 text-rose-900 dark:bg-rose-500/20 dark:text-rose-200",
    exam: "bg-rose-600 text-white hover:bg-rose-500",
  },
  violet: {
    active: "border-violet-600 bg-violet-600 text-white",
    bar: "bg-violet-600",
    badge: "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200",
    exam: "bg-violet-600 text-white hover:bg-violet-500",
  },
};
