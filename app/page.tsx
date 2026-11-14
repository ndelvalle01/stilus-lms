import { Suspense } from "react";
import { prisma } from "@/lib/db";

async function Outline() {
  const course = await prisma.course.findFirst({
    include: {
      modules: {
        orderBy: { position: "asc" },
        include: {
          lessons: { orderBy: { position: "asc" } },
          assessments: { where: { kind: "EXAM" } },
        },
      },
    },
  });
  if (!course) return <p>No course imported yet.</p>;

  return (
    <>
      <h1 className="text-3xl font-bold">{course.title}</h1>
      <ol className="mt-6 space-y-3">
        {course.modules.map((m) => (
          <li key={m.id}>
            <details>
              <summary className="cursor-pointer font-semibold">
                Chapter {m.position}: {m.title}
              </summary>
              <ul className="ml-6 mt-2 list-disc text-sm">
                {m.lessons.map((l) => (
                  <li key={l.id}>
                    <a className="underline" href={`/lessons/${l.id}`}>{l.title}</a>
                  </li>
                ))}
                {m.assessments.map((a) => (
                  <li key={`exam-${a.id}`} className="font-semibold">
                    <a className="underline" href={`/exams/${a.id}`}>{a.title}</a>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
      <footer className="mt-10 border-t pt-4 text-xs">
        Content from {course.sourceBook} by OpenStax, licensed under{" "}
        {course.license}. Access for free at{" "}
        <a className="underline" href={course.attributionUrl}>
          {course.attributionUrl}
        </a>
      </footer>
    </>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <Suspense fallback={<p>Loading course…</p>}>
        <Outline />
      </Suspense>
    </main>
  );
}
