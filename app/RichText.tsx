import { Fragment } from "react";

// Question, choice and explanation text. Plain text is shown as it is;
// `backticks` become inline code, and a block fenced by ``` lines becomes
// a code block with its line breaks and indentation kept.
export default function RichText({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  const blocks = text.split(/```\n?([\s\S]*?)\n?```/);
  return (
    <>
      {blocks.map((part, i) =>
        i % 2 === 1 ? (
          <code key={i} className="ui-code-block">
            {part}
          </code>
        ) : (
          <Fragment key={i}>
            {part
              .trim()
              .split(/`([^`\n]+)`/)
              .map((piece, j) =>
                j % 2 === 1 ? (
                  <code key={j} className="ui-code-inline">
                    {piece}
                  </code>
                ) : (
                  piece
                )
              )}
          </Fragment>
        )
      )}
    </>
  );
}
