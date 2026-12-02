"use client";

// Opens the browser's print dialog, where the syllabus can also be saved as a PDF.
export default function PrintButton() {
  return (
    <button type="button" className="ui-btn-ghost no-print" onClick={() => window.print()}>
      Print or save as PDF
    </button>
  );
}
