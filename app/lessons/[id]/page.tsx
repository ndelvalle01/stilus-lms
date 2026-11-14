import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import Exercise from "./Exercise";

type Props = { params: Promise<{ id: string }> };

async function LessonView({ params }: Props) {
  const { id } = await params;
  const lessonId = Number(id);
  if (!Number.isInteger(lessonId)) notFound();

  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      module: { include: { course: true } },
      assessments: {
        where: { kind: "EXERCISE" },
        include: {
          questions: {
            orderBy: { position: "asc" },
            include: { choices: { orderBy: { position: "asc" } } },
          },
        },
      },
    },
  });
  if (!lesson) notFound();
  const course = lesson.module.course;

  return (
    <>
      <a className="text-sm underline" href="/">← {course.title}</a>
      <p className="mt-6 text-sm">
        Chapter {lesson.module.position}: {lesson.module.title}
      </p>
      <h1 className="text-3xl font-bold">{lesson.title}</h1>
      <article className="lesson" dangerouslySetInnerHTML={{ __html: lesson.content }} />

      {lesson.assessments.map((a) => (
        <Exercise
          key={a.id}
          title={a.title}
          questions={a.questions.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            explanation: q.explanation,
            choices: q.choices.map((c) => ({ id: c.id, text: c.text, isCorrect: c.isCorrect })),
          }))}
        />
      ))}

      <footer className="mt-10 border-t pt-4 text-xs">
        Adapted from {course.sourceBook} by OpenStax, licensed under{" "}
        {course.license}. Converted to HTML for this site. Access for free at{" "}
        <a className="underline" href={course.attributionUrl}>{course.attributionUrl}</a>
      </footer>
    </>
  );
}

export default function Page({ params }: Props) {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <Suspense fallback={<p>Loading lesson…</p>}>
        <LessonView params={params} />
      </Suspense>
    </main>
  );
}
