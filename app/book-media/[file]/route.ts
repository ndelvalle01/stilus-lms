import { readFile } from "node:fs/promises";
import path from "node:path";
import { mediaDirs } from "@/lib/books";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

// Serves a book image by file name. Every imported book's media folder is
// searched in turn, so lesson pages do not need to know which book they belong to.
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const name = path.basename(file); // never look outside a media folder
  const type = TYPES[path.extname(name).toLowerCase()];

  if (type) {
    for (const dir of mediaDirs()) {
      try {
        const data = await readFile(path.join(dir, name));
        return new Response(new Uint8Array(data), {
          headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400" },
        });
      } catch {
        // not in this book's folder; try the next
      }
    }
  }
  return new Response("Not found", { status: 404 });
}
