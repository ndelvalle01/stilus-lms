import { Suspense } from "react";
import { prisma } from "@/lib/db";
import { BOOKS } from "@/lib/books";

async function Catalog() {
  const courses = await prisma.course.findMany({
    orderBy: { title: "asc" },
    include: {
      modules: {
        select: {
          _count: { select: { lessons: true, assessments: { where: { kind: "EXAM" } } } },
        },
      },
    },
  });
  if (courses.length === 0) return <p className="p-8">No course imported yet.</p>;

  return (
    <ul className="grid gap-6 sm:grid-cols-2">
      {courses.map((course) => {
        const lessons = course.modules.reduce((n, m) => n + m._count.lessons, 0);
        const exams = course.modules.reduce((n, m) => n + m._count.assessments, 0);
        return (
          <li key={course.id}>
            <a
              href={`/courses/${course.slug}`}
              className="block h-full rounded-2xl border p-6 shadow-sm transition hover:border-purple-500 hover:shadow-md"
            >
              <p className="text-xs font-semibold uppercase tracking-widest text-purple-700">
                OpenStax course
              </p>
              <h2 className="mt-1 text-2xl font-bold">{course.title}</h2>
              <p className="mt-2 text-sm opacity-80">{BOOKS[course.slug]?.blurb}</p>
              <p className="mt-4 text-sm">
                {course.modules.length} chapters · {lessons} lessons · {exams}{" "}
                {exams === 1 ? "exam" : "exams"}
              </p>
              <p className="mt-4 font-semibold text-purple-700">Open course →</p>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

export default function Home() {
  return (
    <>
      <header
        className="text-white"
        style={{ backgroundImage: "linear-gradient(135deg, #312e81, #7e22ce 55%, #c026d3)" }}
      >
        <div className="mx-auto max-w-6xl px-6 py-14">
          <p className="text-sm font-semibold uppercase tracking-widest opacity-80">OpenStax LMS</p>
          <h1 className="mt-2 text-4xl font-bold sm:text-5xl">Course Library</h1>
          <p className="mt-3 max-w-2xl text-lg opacity-90">Pick a course to read, practice, and test yourself.</p>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <Suspense fallback={<p>Loading courses…</p>}>
          <Catalog />
        </Suspense>
      </main>
    </>
  );
}
