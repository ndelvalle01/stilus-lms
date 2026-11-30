"use client";

import { useActionState } from "react";
import { importRoster, type ImportResult } from "@/app/classrooms/actions";

// A CSV cell for the password list the teacher downloads.
function cell(text: string) {
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

// Registers a whole roster from a CSV file. Starting passwords for new accounts
// come back once, are shown here, and are gone when the page is left.
export default function ImportRoster({ classroomId, mayCreate }: { classroomId: number; mayCreate: boolean }) {
  const [result, action, pending] = useActionState<ImportResult, FormData>(importRoster, {});
  const created = result.created ?? [];
  const registered = result.registered ?? [];
  const skipped = result.skipped ?? [];
  const finished = result.created !== undefined;

  function download() {
    const lines = [["Name", "Email", "Starting password"], ...created.map((c) => [c.name, c.email, c.password])];
    const csv = lines.map((l) => l.map(cell).join(",")).join("\r\n") + "\r\n";
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `stilus-starting-passwords-classroom-${classroomId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section aria-labelledby="import-heading" className="ui-card p-6">
      <h2 id="import-heading" className="text-xl font-bold">Import a roster</h2>
      <p className="mt-1 text-sm text-muted">
        Register a whole class from a CSV file with one student per line: a name and an email address. A first
        line naming the columns (name, email) is optional.{" "}
        {mayCreate
          ? "Students without an account get one, with a random starting password shown here once."
          : "Your role cannot create accounts, so only students who already have one are registered."}
      </p>
      <form action={action} className="mt-4 space-y-3">
        <input type="hidden" name="classroomId" value={classroomId} />
        <label className="block text-sm">
          <span className="ui-label">CSV file</span>
          <input name="file" type="file" accept=".csv,.txt,text/csv,text/plain" className="ui-input mt-1" />
        </label>
        <label className="block text-sm">
          <span className="ui-label">Or paste the roster</span>
          <textarea
            name="pasted"
            rows={4}
            className="ui-input mt-1 font-mono text-xs"
            placeholder={"name,email\nAda Lovelace,ada@example.org\nAlan Turing,alan@example.org"}
          />
        </label>
        <button className="ui-btn" disabled={pending}>{pending ? "Importing…" : "Import roster"}</button>
      </form>

      <div aria-live="polite">
        {result.error && <p className="ui-flash ui-flash-error mt-4" role="alert">{result.error}</p>}

        {finished && (
          <p className="ui-flash ui-flash-ok mt-4" role="status">
            Created {created.length} new {created.length === 1 ? "account" : "accounts"} and registered{" "}
            {registered.length} existing {registered.length === 1 ? "student" : "students"}.
            {skipped.length > 0 ? ` ${skipped.length} ${skipped.length === 1 ? "line was" : "lines were"} skipped.` : ""}
          </p>
        )}

        {created.length > 0 && (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold">Starting passwords</h3>
              <button type="button" className="ui-btn-ghost text-sm" onClick={download}>Download as CSV</button>
            </div>
            <p className="mt-1 text-sm text-muted">
              This list is shown only now and is not stored. Download it or copy it before leaving this page.
              Each student is asked to choose their own password at first sign-in.
            </p>
            <div className="mt-3 max-h-80 overflow-auto">
              <table className="ui-table ui-matrix w-full text-sm">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Email</th>
                    <th scope="col">Starting password</th>
                  </tr>
                </thead>
                <tbody>
                  {created.map((c) => (
                    <tr key={c.email}>
                      <th scope="row">{c.name}</th>
                      <td>{c.email}</td>
                      <td className="font-mono">{c.password}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {skipped.length > 0 && (
          <div className="mt-4">
            <h3 className="font-bold">Skipped lines</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {skipped.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
