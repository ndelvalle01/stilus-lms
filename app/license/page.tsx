import { readFile } from "node:fs/promises";
import path from "node:path";
import Banner from "@/app/Banner";
import { PLATFORM_OWNER, PLATFORM_YEAR, SOURCE_URL } from "@/lib/site";

export const metadata = { title: "License · Stilus LMS" };

// The License page: how Stilus LMS is licensed, followed by the full text of
// the GNU Affero General Public License from the LICENSE file. Open to everyone,
// signed in or not.
// The LICENSE file never changes while the site runs, so it is read once and
// cached; that also lets a production build prepare this page ahead of time.
async function licenseText() {
  "use cache";
  return readFile(path.join(process.cwd(), "LICENSE"), "utf8").catch(() => null);
}

export default async function LicensePage() {
  const text = await licenseText();
  return (
    <>
      <Banner
        crumbs={[{ label: "Stilus LMS", href: "/" }]}
        title="License"
        subtitle="Stilus LMS is distributed under the GNU Affero General Public License, version 3 (AGPL 3.0)."
        tabs={[{ label: "⌂ Course Library", href: "/" }]}
        bar="ui-accent-bar"
      />
      <main className="ui-rise mx-auto w-full max-w-4xl space-y-6 px-6 py-8">
        <section aria-labelledby="notice-heading" className="ui-card p-6 sm:p-8">
          <h2 id="notice-heading" className="text-xl font-bold">Stilus LMS is distributed under AGPL 3.0</h2>
          <p className="mt-3">
            Copyright © {PLATFORM_YEAR} {PLATFORM_OWNER}.
          </p>
          <p className="mt-3">
            Stilus LMS is free software: you can redistribute it and/or modify it under the terms of the GNU
            Affero General Public License, version 3, as published by the Free Software Foundation.
          </p>
          <p className="mt-3">
            Stilus LMS is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without
            even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
            Affero General Public License below for more details.
          </p>
          <p className="mt-3">
            {SOURCE_URL ? (
              <>
                Source code:{" "}
                <a className="ui-link" href={SOURCE_URL}>
                  {SOURCE_URL}
                </a>
              </>
            ) : (
              <>The source code is available from {PLATFORM_OWNER} on request.</>
            )}
          </p>
          <h3 className="mt-6 font-semibold">What this license does not cover</h3>
          <p className="mt-2 text-sm text-muted">
            The AGPL covers the Stilus LMS software. Course text, figures and questions come from OpenStax
            (Rice University) and keep their own Creative Commons licenses, which are credited at the foot of
            every lesson. Questions from OpenStax Exercises are credited to OpenStax Exercises and Rice
            University. Bible courses use the text of the King James Version, which is in the public domain in
            the United States; in the United Kingdom its printing is governed by Crown letters patent.
          </p>
        </section>

        <section aria-labelledby="text-heading" className="ui-card p-6 sm:p-8">
          <h2 id="text-heading" className="text-xl font-bold">GNU Affero General Public License, version 3</h2>
          <p className="mt-1 text-sm text-muted">The complete text, as distributed with the software in its LICENSE file.</p>
          {text ? (
            <pre className="ui-license mt-4" tabIndex={0} aria-label="Full text of the GNU Affero General Public License, version 3">
              {text}
            </pre>
          ) : (
            <p className="mt-4">
              The LICENSE file is missing from this installation. The license text is published at{" "}
              <a className="ui-link" href="https://www.gnu.org/licenses/agpl-3.0.html">
                gnu.org/licenses/agpl-3.0.html
              </a>
              .
            </p>
          )}
        </section>
      </main>
    </>
  );
}
