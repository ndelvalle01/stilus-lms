#!/usr/bin/env python3
"""Builds chapter exams and lesson exercise sets for books whose review
questions live in the OpenStax Exercises question bank instead of in the
book's source files.

It reads which questions each lesson refers to, downloads them from
exercises.openstax.org, and writes the same Markdown files the hand-written
exams use. Load them afterwards with
    npx tsx scripts/import-assessments.ts <book>

Usage:  python3 scripts/fetch-bank-questions.py <book> [<book> ...] [--dry-run]

Only multiple-choice questions whose correct answer the bank makes public are
used. Downloads are kept in <content>/bank-cache/, so running it again is
quick and an interrupted run carries on where it stopped.
"""
import html
import importlib.util
import json
import os
import re
import sys
import textwrap
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
_spec = importlib.util.spec_from_file_location("harvest", os.path.join(HERE, "harvest-questions.py"))
harvest = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(harvest)

API = os.environ.get("STAXLIB_BANK_API", "https://exercises.openstax.org/api/exercises")
AGENT = "StaxLibLMS/1.0 (personal study use)"
PAUSE = float(os.environ.get("STAXLIB_BANK_PAUSE", "0.5"))  # seconds between requests
PER_PAGE = 100
CREDIT = "<!-- Questions from OpenStax Exercises (exercises.openstax.org), © Rice University. -->"
BLOCKED_TAGS = {"img", "math", "table", "iframe", "svg", "video", "audio"}
WHY_LIMIT = 500
LINK = re.compile(r"#(ost/api/ex|exercise)/(.+)$")

SUP, SUB = harvest.SUP, harvest.SUB


class Text(HTMLParser):
    """Turns a snippet of HTML into plain text. Inline code is wrapped in
    backticks and a <pre> block is kept, line breaks and all, between ```
    lines. Anything plain text cannot show (pictures, formulas, tables) is noted."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []  # ("text", str) and ("code", str) pieces, in order
        self.parts, self.stack, self.blocked, self.pre = [], [], False, 0

    def flush(self, kind):
        piece = "".join(self.parts)
        self.parts = []
        if kind == "text":
            piece = re.sub(r"\s+", " ", piece)
        else:
            rows = [row.rstrip() for row in textwrap.dedent(piece.replace("\t", "    ")).split("\n")]
            while rows and not rows[0]:
                rows.pop(0)
            while rows and not rows[-1]:
                rows.pop()
            piece = "\n".join(rows)
            if "```" in piece:
                self.blocked = True
        if piece.strip():
            self.out.append((kind, piece))

    def handle_starttag(self, tag, attrs):
        if tag in BLOCKED_TAGS or any(name == "data-math" for name, _ in attrs):
            self.blocked = True
        if tag == "pre":
            if not self.pre:
                self.flush("text")
            self.pre += 1
        elif self.pre:
            if tag == "br":
                self.parts.append("\n")
        elif tag == "code":
            self.parts.append("`")
        elif tag in ("sup", "sub"):
            self.stack.append((tag, len(self.parts)))
        elif tag in ("br", "p", "div", "li"):
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag == "pre" and self.pre:
            self.pre -= 1
            if not self.pre:
                self.flush("code")
        elif self.pre:
            return
        elif tag == "code":
            self.parts.append("`")
        elif tag in ("sup", "sub") and self.stack and self.stack[-1][0] == tag:
            _, start = self.stack.pop()
            inner = "".join(self.parts[start:])
            allowed = "0123456789+-=()n" if tag == "sup" else "0123456789+-=()"
            fits = inner and all(ch in allowed for ch in inner)
            mark = "^" if tag == "sup" else "_"
            self.parts[start:] = [inner.translate(SUP if tag == "sup" else SUB) if fits else mark + inner]
        elif tag in ("p", "div", "li"):
            self.parts.append(" ")

    def handle_data(self, data):
        self.parts.append(data)


def to_text(markup):
    """(text, usable?) for a piece of the bank's HTML. Code blocks stay in the
    text as  ```  fenced blocks, the way the exam files and the site store them."""
    markup = markup or ""
    parser = Text()
    parser.feed(markup)
    parser.close()
    parser.flush("code" if parser.pre else "text")
    text = ""
    for kind, piece in parser.out:
        text += f"\n```\n{piece}\n```\n" if kind == "code" else piece
    text = re.sub(r"``+", "`", text) if "```" not in text else text
    formula = "\\(" in markup or "\\[" in markup or "$$" in markup
    return text.strip(), not (parser.blocked or formula)


def references(module_file):
    """The bank questions a lesson refers to, in order: [(kind, key)]."""
    try:
        root = harvest.strip_namespaces(ET.parse(module_file).getroot())
    except (OSError, ET.ParseError):
        return []
    found = []
    for link in root.iter("link"):
        match = LINK.search(link.get("url") or "")
        if match and (match.group(1), match.group(2)) not in found:
            found.append((match.group(1), match.group(2)))
    return found


class Stopped(Exception):
    pass


def get(query, page=1, per_page=1):
    """One request to the bank, retried politely when the bank is busy."""
    url = f"{API}?{urllib.parse.urlencode({'q': query, 'per_page': per_page, 'page': page})}"
    for attempt in range(1, 6):
        time.sleep(PAUSE)
        wait, problem = 10 * attempt, ""
        try:
            request = urllib.request.Request(url, headers={"User-Agent": AGENT, "Accept": "application/json"})
            with urllib.request.urlopen(request, timeout=60) as response:
                return json.load(response)
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 502, 503, 504):
                raise Stopped(f"the bank answered HTTP {error.code} for {url}")
            wait = int(error.headers.get("Retry-After") or 0) or wait
            problem = f"the bank is busy (HTTP {error.code})"
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as error:
            problem = f"connection problem ({error})"
        print(f"  {problem}; trying again in {wait}s")
        time.sleep(wait)
    raise Stopped("the bank kept refusing requests")


def slim(item):
    """Keeps only the parts of a bank exercise that are needed."""
    return {
        "nickname": item.get("nickname"),
        "tags": item.get("tags") or [],
        "public": bool(item.get("solutions_are_public")),
        "stimulus": item.get("stimulus_html") or "",
        "questions": [
            {
                "stimulus": q.get("stimulus_html") or "",
                "stem": q.get("stem_html") or "",
                "formats": q.get("formats") or [],
                "answers": [
                    {"text": a.get("content_html") or "", "correctness": a.get("correctness")}
                    for a in q.get("answers") or []
                ],
                "solution": next(
                    (s.get("content_html") or "" for s in q.get("collaborator_solutions") or []), ""
                ),
            }
            for q in item.get("questions") or []
        ],
    }


def download(slug, wanted, dry_run):
    """Fills the cache with every wanted (kind, key). Returns the cache."""
    cache_file = os.path.join(harvest.CONTENT, "bank-cache", f"{slug}.json")
    cache = {}
    if os.path.exists(cache_file):
        cache = json.load(open(cache_file, encoding="utf8"))

    def save():
        os.makedirs(os.path.dirname(cache_file), exist_ok=True)
        with open(cache_file + ".tmp", "w", encoding="utf8") as f:
            json.dump(cache, f)
        os.replace(cache_file + ".tmp", cache_file)

    missing = [ref for ref in wanted if f"{ref[0]}/{ref[1]}" not in cache]
    if not missing:
        return cache
    print(f"  {len(missing)} of {len(wanted)} questions still to download")

    try:
        # First try to get the whole book in a few large pages.
        want_keys = {key: kind for kind, key in missing}
        page, seen = 1, 0
        while want_keys and page <= 200:
            data = get(f'tag:"book-slug:{slug}"', page=page, per_page=PER_PAGE)
            items = data.get("items") or []
            if not items:
                break
            for item in items:
                names = [item.get("nickname")] + [t[5:] for t in item.get("tags") or [] if t.startswith("exid:")]
                for name in names:
                    if name in want_keys:
                        cache[f"{want_keys.pop(name)}/{name}"] = slim(item)
            seen += len(items)
            print(f"  book page {page}: {seen} of {data.get('total_count', '?')} bank questions read")
            save()
            if seen >= int(data.get("total_count") or 0):
                break
            page += 1

        # Then ask for whatever is left, one question at a time.
        left = [ref for ref in missing if f"{ref[0]}/{ref[1]}" not in cache]
        for n, (kind, key) in enumerate(left, start=1):
            query = f'nickname:"{key}"' if kind == "exercise" else f'tag:"{key}"'
            items = get(query).get("items") or []
            cache[f"{kind}/{key}"] = slim(items[0]) if items else None
            if n % 25 == 0 or n == len(left):
                print(f"  {n} of {len(left)} single questions downloaded")
                save()
    except Stopped as stop:
        save()
        sys.exit(f"Stopped: {stop}.\nWhat was downloaded is saved. Run the same command again later to carry on.")
    save()
    return cache


def usable(entry, lesson, skipped):
    """The plain-text multiple-choice questions in one bank exercise."""

    def skip(reason):
        skipped[reason] = skipped.get(reason, 0) + 1

    if entry is None:
        skip("not found in the bank")
        return []
    out = []
    for q in entry["questions"]:
        answers = q["answers"]
        if "multiple-choice" not in q["formats"] or not 3 <= len(answers) <= 6:
            skip("not multiple choice")
            continue
        scores = []
        for a in answers:
            try:
                scores.append(float(a["correctness"]))
            except (TypeError, ValueError):
                scores.append(None)
        if any(s is None for s in scores):
            skip("the bank does not publish the answer")
            continue
        if sum(1 for s in scores if s >= 1.0) != 1:
            skip("more than one correct answer")
            continue

        pieces = [to_text(entry["stimulus"]), to_text(q["stimulus"]), to_text(q["stem"])]
        choices = [to_text(a["text"]) for a in answers]
        if not all(ok for _, ok in pieces + choices):
            skip("has a formula, picture or table")
            continue
        prompt = "\n".join(text for text, _ in pieces if text)
        if "```" not in prompt:
            prompt = prompt.replace("\n", " ")
        texts = [text for text, _ in choices]
        if not prompt or any(not t for t in texts) or len(set(texts)) < len(texts):
            skip("choices or question text unusable")
            continue

        reason, ok = to_text(q["solution"])
        if not ok:
            reason = ""
        if len(reason) > WHY_LIMIT and "```" not in reason:
            cut = reason[:WHY_LIMIT]
            reason = cut[: cut.rfind(". ") + 1] if ". " in cut else cut.rstrip() + "…"
        out.append({"prompt": prompt, "choices": texts, "answer": scores.index(max(scores)), "reason": reason, "lesson": lesson})
    return out


def build(slug, dry_run):
    repo, collection = harvest.BOOKS[slug]
    book_dir = os.path.join(harvest.CONTENT, repo)
    book = harvest.chapters(os.path.join(book_dir, "collections", collection))
    module_file = lambda module: os.path.join(book_dir, "modules", module, "index.cnxml")

    refs = {module: references(module_file(module)) for _, modules in book for module in modules}
    wanted = list(dict.fromkeys(ref for found in refs.values() for ref in found))
    print(f"{slug}: {len(wanted)} bank questions referred to by the book")
    if not wanted:
        return
    cache = download(slug, wanted, dry_run)

    skipped, counts, seen = {}, harvest.new_counts(), set()
    for number, (chapter_title, modules) in enumerate(book, start=1):
        groups = []
        for module in modules:
            lesson = harvest.lesson_title(module_file(module))
            found = []
            for ref in refs[module]:
                if ref in seen:
                    continue  # a question two lessons share is used once
                seen.add(ref)
                found += usable(cache.get(f"{ref[0]}/{ref[1]}"), lesson, skipped)
            groups.append((module, found))
        harvest.write_chapter(slug, number, chapter_title, groups, dry_run, counts, credit=CREDIT)
    harvest.report(slug, len(book), counts, skipped)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry_run = "--dry-run" in sys.argv
    unknown = [a for a in args if a not in harvest.BOOKS]
    if not args or unknown:
        sys.exit(f"Usage: fetch-bank-questions.py <book> [<book> ...] [--dry-run]\nUnknown: {unknown}")
    for slug in args:
        build(slug, dry_run)
    if dry_run:
        print("Dry run: downloads were kept, but no exam files were written.")


if __name__ == "__main__":
    main()
