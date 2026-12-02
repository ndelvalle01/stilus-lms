import Formatted from "@/app/Formatted";
import type { ReactNode } from "react";
import { momentText } from "@/lib/assignments";
import { isEdited } from "@/lib/announcements";

export type Shown = { id: number; title: string; body: string; pinned: boolean; createdAt: Date; updatedAt: Date; author: { name: string } | null };

// A classroom's announcements as cards, the same for the teacher and the students.
// isNew marks the ones a student has not seen; tools adds the teacher's buttons.
export default function AnnouncementList(props: { items: Shown[]; isNew?: (a: Shown) => boolean; tools?: (a: Shown) => ReactNode }) {
  const { items, isNew, tools } = props;
  return (
    <ul className="space-y-4">
      {items.map((a) => (
        <li key={a.id} id={`announcement-${a.id}`} className="ui-card scroll-mt-6 p-6">
          <div className="flex flex-wrap items-center gap-2">
            {a.pinned && <span className="ui-chip text-xs">Pinned</span>}
            {isNew?.(a) && <span className="ui-flag">New</span>}
            <h2 className="text-lg font-bold">{a.title}</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            {a.author ? `${a.author.name} · ` : ""}
            {momentText(a.createdAt)}
            {isEdited(a) && ` · edited ${momentText(a.updatedAt)}`}
          </p>
          <Formatted text={a.body} className="mt-3" />
          {tools?.(a)}
        </li>
      ))}
    </ul>
  );
}
