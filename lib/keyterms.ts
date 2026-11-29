export type KeyTerm = { term: string; meaning: string }; // both are small pieces of lesson HTML

// The book's own glossary for a lesson, read from the "Key Terms" section
// the importer puts at the end of the lesson text.
export function keyTerms(content: string): KeyTerm[] {
  const start = content.indexOf('<section class="glossary">');
  if (start < 0) return [];
  const end = content.indexOf("</section>", start);
  const glossary = content.slice(start, end < 0 ? undefined : end);
  const found: KeyTerm[] = [];
  for (const m of glossary.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)) {
    const term = m[1].trim();
    const meaning = m[2].trim();
    if (term && meaning) found.push({ term, meaning });
  }
  return found;
}
