import { formatText } from "@/lib/formatting";

// Text typed with the formatting toolbar, shown formatted.
export default function Formatted({ text, className = "" }: { text: string; className?: string }) {
  return <div className={`formatted ${className}`} dangerouslySetInnerHTML={{ __html: formatText(text) }} />;
}
