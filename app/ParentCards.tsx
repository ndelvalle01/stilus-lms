// The cards on a parent page (Teaching, Administration): one per page beneath it.
export default function ParentCards(props: {
  links: { id: string; href: string; label: string; note: string }[];
  counts: Record<string, string>;
}) {
  return (
    <ul className="grid gap-5 sm:grid-cols-2">
      {props.links.map((link) => (
        <li key={link.id}>
          <a href={link.href} className="ui-card ui-campus-card block h-full p-6">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <span className="text-xl font-bold">{link.label}</span>
              <span className="text-sm tabular-nums text-muted">{props.counts[link.id]}</span>
            </span>
            <span className="mt-2 block text-sm text-muted">{link.note}</span>
            <span className="ui-link mt-4 inline-block text-sm font-semibold">Open {link.label} →</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
