import type { Theme } from "@/lib/units";

// The colour of each unit (tab) on a course page. The colours themselves are
// set in app/globals.css (.unit-amber and so on) so each site theme can tune them.
const unit = (name: Theme) => ({
  active: `unit-${name} unit-active`,
  bar: `unit-${name} unit-bar`,
  badge: `unit-${name} unit-badge`,
  exam: `unit-${name} unit-btn`,
});

export const THEMES: Record<Theme, { active: string; bar: string; badge: string; exam: string }> = {
  amber: unit("amber"),
  emerald: unit("emerald"),
  rose: unit("rose"),
  violet: unit("violet"),
};
