import { readFile } from "node:fs/promises";
import path from "node:path";
import { mediaDirs } from "@/lib/books";
import { getCurrentLearner } from "@/lib/auth";

const TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

// Serves a book image by file name: /book-media/<file>?b=<book>.
// The named book's media folder is searched first, then every other book's,
// so older lesson pages that do not name a book keep working.
export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  // Book images are part of the lessons, so they need a sign-in like every other page.
  if (!(await getCurrentLearner())) return new Response("Sign in to view this file.", { status: 401 });
  const { file } = await params;
  const book = new URL(request.url).searchParams.get("b");
  const name = path.basename(file); // never look outside a media folder
  const type = TYPES[path.extname(name).toLowerCase()];

  if (type) {
    for (const dir of mediaDirs(book)) {
      try {
        const data = await readFile(path.join(dir, name));
        return new Response(new Uint8Array(data), {
          headers: {
            "Content-Type": type,
            "Cache-Control": "private, max-age=86400",
            "X-Content-Type-Options": "nosniff",
            // An SVG opened on its own must not be able to run scripts as this site.
            "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          },
        });
      } catch {
        // not in this book's folder; try the next
      }
    }
  }
  return new Response("Not found", { status: 404 });
}
