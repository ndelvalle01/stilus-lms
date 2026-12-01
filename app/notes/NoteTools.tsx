"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteBookmark, deleteHighlight, deletePageNote, updateHighlightNote } from "./actions";
import { toast } from "@/app/Toaster";

// The note under a highlight on the Student Notes page: read it, edit it, or remove the highlight.
export function NoteEditor({ id, note }: { id: number; note: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note ?? "");

  async function save() {
    const done = await updateHighlightNote(id, draft);
    if (!done.ok) return toast("The note could not be saved");
    setEditing(false);
    toast("Note saved");
    router.refresh();
  }
  async function remove() {
    const done = await deleteHighlight(id);
    if (!done.ok) return toast("The highlight could not be removed");
    toast("Highlight removed");
    router.refresh();
  }

  if (editing) {
    return (
      <div className="mt-2">
        <textarea
          className="ui-input"
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label="Note"
          autoFocus
        />
        <div className="mt-2 flex gap-2">
          <button type="button" className="ui-btn text-sm" onClick={save}>
            Save note
          </button>
          <button type="button" className="ui-tool" onClick={() => setEditing(false)}>
            Cancel
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      {note && <p className="mt-2 whitespace-pre-wrap text-sm">{note}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" className="ui-tool" onClick={() => setEditing(true)}>
          {note ? "Edit note" : "Add note"}
        </button>
        <button type="button" className="ui-tool" onClick={remove}>
          Remove
        </button>
      </div>
    </>
  );
}

export function RemovePageNote({ id }: { id: number }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="ui-tool"
      onClick={async () => {
        const done = await deletePageNote(id);
        if (!done.ok) return toast("The note could not be removed");
        toast("Page note removed");
        router.refresh();
      }}
    >
      Remove
    </button>
  );
}

export function RemoveBookmark({ id }: { id: number }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="ui-tool"
      onClick={async () => {
        const done = await deleteBookmark(id);
        if (!done.ok) return toast("The bookmark could not be removed");
        toast("Bookmark removed");
        router.refresh();
      }}
    >
      Remove
    </button>
  );
}
