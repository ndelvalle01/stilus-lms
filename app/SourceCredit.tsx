import { creditLine, fromOpenStax } from "@/lib/source";

type Props = { course: { sourceBook: string; license: string; attributionUrl: string; publisher: string }; verb?: string; converted?: boolean };

// The credit for a course's text, with the link to the original where there is one.
export default function SourceCredit({ course, verb, converted }: Props) {
  return (
    <>
      {creditLine(course, verb)}
      {converted && fromOpenStax(course) && " Converted to HTML for this site."}
      {course.attributionUrl && (
        <>
          {" "}
          {fromOpenStax(course) ? "Access for free at" : "Source:"}{" "}
          <a className="underline" href={course.attributionUrl}>{course.attributionUrl}</a>
        </>
      )}
    </>
  );
}
