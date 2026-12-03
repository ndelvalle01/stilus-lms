"use client";

// Buttons above a long list of course tick boxes: tick every course, every book
// of the Bible, or none. They only tick boxes; nothing is saved until the form is.
export default function TickCourses({ bible }: { bible: boolean }) {
  function set(e: React.MouseEvent<HTMLButtonElement>, which: "all" | "bible" | "none") {
    const boxes = e.currentTarget.closest("fieldset")?.querySelectorAll<HTMLInputElement>('input[name="course"]') ?? [];
    for (const box of boxes) {
      if (which === "bible") {
        if (box.dataset.bible) box.checked = true;
      } else box.checked = which === "all";
    }
  }
  return (
    <span className="ml-2 inline-flex flex-wrap gap-2 align-middle normal-case tracking-normal">
      <button type="button" className="ui-tool" onClick={(e) => set(e, "all")}>Tick all</button>
      {bible && <button type="button" className="ui-tool" onClick={(e) => set(e, "bible")}>Tick all Bible books</button>}
      <button type="button" className="ui-tool" onClick={(e) => set(e, "none")}>Clear all</button>
    </span>
  );
}
