#!/usr/bin/env python3
"""Builds chapter exams and lesson exercise sets from the multiple-choice
review questions that an OpenStax book already contains.

It reads the book's source files and writes the same Markdown files the
hand-written exams use, into <content>/exams/<book>/ and
<content>/exercises/<book>/. Load them afterwards with
    npx tsx scripts/import-assessments.ts <book>

Usage:  python3 scripts/harvest-questions.py <book> [<book> ...] [--dry-run]

A question is used only when it is plain text, has 3 to 6 choices, and the
book gives exactly one answer letter for it. Questions with formulas, pictures,
tables or references to a figure are left out and counted in the report.
Files written by hand are never overwritten.
"""
import os
import re
import sys
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
REGISTRY = open(os.path.join(HERE, "..", "lib", "books.ts"), encoding="utf8").read()
CONTENT = re.search(r'CONTENT_DIR = "([^"]+)"', REGISTRY).group(1)
BOOKS = {
    slug: (repo, collection)
    for slug, repo, collection in re.findall(
        r'^  "?([a-z0-9-]+)"?: \{\s*repo: "([^"]+)",\s*collection: "([^"]+)"', REGISTRY, re.M
    )
}

MARKER = "<!-- Harvested from the book's own review questions. Safe to edit; delete this line to stop it being regenerated. -->"
EXAM_MIN, EXAM_MAX = 5, 20  # questions in a chapter exam
SET_MIN, SET_MAX = 1, 6  # questions in a lesson's practice set
SET_CHOICES = 4  # a practice question may have at most this many choices
PRACTICE_TWO_FROM = 5  # lessons with this many questions keep two for practice, smaller ones keep one
BLOCKERS = ("math", "media", "image", "figure", "table", "code", "iframe")

SUP = str.maketrans("0123456789+-=()n", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿ")
SUB = str.maketrans("0123456789+-=()", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎")


def strip_namespaces(root):
    for el in root.iter():
        if isinstance(el.tag, str) and "}" in el.tag:
            el.tag = el.tag.split("}", 1)[1]
    return root


def plain(el, skip=None):
    """The text of an element as one line. H<sub>2</sub>O becomes H₂O."""
    parts = []

    def walk(node):
        if node is skip:
            return
        inner_start = len(parts)
        if node.text:
            parts.append(node.text)
        for child in node:
            walk(child)
            if child.tail:
                parts.append(child.tail)
        if node.tag in ("sup", "sub"):
            inner = "".join(parts[inner_start:])
            table = SUP if node.tag == "sup" else SUB
            mark = "^" if node.tag == "sup" else "_"
            allowed = "0123456789+-=()n" if node.tag == "sup" else "0123456789+-=()"
            fits = inner and all(ch in allowed for ch in inner)
            parts[inner_start:] = [inner.translate(table) if fits else mark + inner]
        elif node.tag == "newline":
            parts.append(" ")

    walk(el)
    return re.sub(r"\s+", " ", "".join(parts)).strip()


def chapters(collection_file):
    """[(chapter title, [module ids])] in book order; units are flattened."""
    root = strip_namespaces(ET.parse(collection_file).getroot())
    found = []

    def walk(content):
        for sub in content:
            if sub.tag != "subcollection":
                continue
            inner = sub.find("content")
            if any(child.tag == "subcollection" for child in inner):
                walk(inner)  # a unit: its chapters are inside
            else:
                modules = [m.get("document") for m in inner if m.tag == "module"]
                found.append((plain(sub.find("title")), modules))

    walk(root.find("content"))
    return found


ONE_LETTER = re.compile(r"^\(?([A-Fa-f])\)?\.?$")
LETTER_THEN_REASON = re.compile(r"^([A-F])[.:]\s+(\S.*)$")


def questions_in(module_file, skipped):
    """(lesson title, [question]) for one lesson's source file."""
    try:
        root = strip_namespaces(ET.parse(module_file).getroot())
    except (OSError, ET.ParseError):
        return "", []
    title_el = root.find("title")
    lesson = plain(title_el) if title_el is not None else ""
    out = []

    def skip(reason):
        skipped[reason] = skipped.get(reason, 0) + 1

    for exercise in root.iter("exercise"):
        problem, solution = exercise.find("problem"), exercise.find("solution")
        if problem is None:
            continue
        lists = list(problem.iter("list"))
        choice_list = lists[-1] if lists else None
        items = choice_list.findall("item") if choice_list is not None else []
        if not 3 <= len(items) <= 6:
            continue  # not a multiple-choice question
        if solution is None or not plain(solution):
            skip("no answer in the book")
            continue
        if len(lists) > 1:
            skip("has more than one list")
            continue
        if any(True for tag in BLOCKERS for _ in problem.iter(tag)):
            skip("has a formula, picture or table")
            continue
        # A "lo-reference" link only names the learning objective and shows no text.
        links = [l for l in problem.iter("link") if l.get("class") != "lo-reference"]
        if any(link.get("target-id") or link.get("document") for link in links):
            skip("refers to a figure or another page")
            continue

        answer = plain(solution)
        one, reasoned = ONE_LETTER.match(answer), LETTER_THEN_REASON.match(answer)
        if not (one or reasoned):
            skip("answer is not a single letter")
            continue
        index = ord((one or reasoned).group(1).upper()) - ord("A")
        choices = [plain(item) for item in items]
        prompt = plain(problem, skip=choice_list)
        prompt = re.sub(r"^\d+\s*[.)]\s+", "", prompt)
        if index >= len(choices) or not prompt or any(not c for c in choices) or len(set(choices)) < len(choices):
            skip("choices or question text unusable")
            continue
        reason = reasoned.group(2) if reasoned else ""
        if reason.rstrip(".").lower() == choices[index].rstrip(".").lower():
            reason = ""
        out.append({"prompt": prompt, "choices": choices, "answer": index, "reason": reason, "lesson": lesson})
    return lesson, out


def spread(groups, limit):
    """Picks up to `limit` questions, taking turns between lessons so every
    lesson of the chapter is represented. Returns the picked (group, index) pairs."""
    picked, depth = [], 0
    while len(picked) < limit and any(depth < len(g) for g in groups):
        for gi, group in enumerate(groups):
            if depth < len(group) and len(picked) < limit:
                picked.append((gi, depth))
        depth += 1
    return sorted(picked)


FENCED = re.compile(r"\n?```\n([\s\S]*?)```\n?")


def item_lines(prefix, value):
    """One question, choice or explanation as lines of the exam file.
    Code blocks go between ``` lines; text after a block goes on a + line."""
    parts = FENCED.split(value)
    lines = [f"{prefix} {parts[0].strip()}".rstrip()]
    for i in range(1, len(parts), 2):
        lines += ["```"] + parts[i].rstrip("\n").split("\n") + ["```"]
        if parts[i + 1].strip():
            lines.append(f"+ {parts[i + 1].strip()}")
    return lines


def markdown(title, questions):
    lines = [MARKER, f"# {title}", ""]
    for q in questions:
        correct = q["choices"][q["answer"]]
        if q["reason"]:
            why = q["reason"]
        elif "\n" in correct:
            why = "The correct choice is the one marked above."
        else:
            why = f"The book's answer key gives “{correct.rstrip('.')}”."
        if q["lesson"]:
            why += f" Review: {q['lesson']}."
        lines += item_lines("Q:", q["prompt"])
        for i, c in enumerate(q["choices"]):
            lines += item_lines("*" if i == q["answer"] else "-", c)
        lines += item_lines("Why:", why) + [""]
    return "\n".join(lines)


def write(path, text, dry_run, counts):
    if os.path.exists(path) and MARKER not in open(path, encoding="utf8").read():
        counts["kept"] += 1  # written by hand: leave it alone
        return False
    if not dry_run:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf8") as f:
            f.write(text)
    return True


def lesson_title(module_file):
    try:
        title = strip_namespaces(ET.parse(module_file).getroot()).find("title")
    except (OSError, ET.ParseError):
        return ""
    return plain(title) if title is not None else ""


def reserve(found):
    """Which of a lesson's questions are held back for its practice set:
    two when the lesson has five or more, one when it has two to four."""
    want = 2 if len(found) >= PRACTICE_TWO_FROM else 1 if len(found) >= 2 else 0
    fits = [qi for qi, q in enumerate(found) if len(q["choices"]) <= SET_CHOICES]
    return fits[:want]


def write_chapter(slug, number, chapter_title, groups, dry_run, counts, credit=""):
    """Writes one chapter's exam and its lessons' practice sets.
    groups: [(module id, [question])] for the chapter's lessons, in reading order.

    Each lesson first keeps one or two questions for practice. The exam then
    takes up to EXAM_MAX of the rest, spread across the lessons, and anything
    still left over joins the practice sets."""
    head = f"{credit}\n" if credit else ""
    held = [reserve(found) for _, found in groups]

    def pool():
        return [[qi for qi in range(len(found)) if qi not in held[gi]] for gi, (_, found) in enumerate(groups)]

    # An exam needs EXAM_MIN questions. If holding questions back leaves too
    # few, give them back, one at a time from the lesson holding the most.
    while sum(len(p) for p in pool()) < EXAM_MIN and any(held):
        held[max(range(len(held)), key=lambda gi: len(held[gi]))].pop()

    available = pool()
    exam_picks = set()
    if sum(len(p) for p in available) >= EXAM_MIN:
        picked = spread(available, EXAM_MAX)
        exam_picks = {(gi, available[gi][depth]) for gi, depth in picked}
        exam = [groups[gi][1][qi] for gi, qi in sorted(exam_picks)]
        path = os.path.join(CONTENT, "exams", slug, f"chapter-{number:02d}.md")
        if write(path, head + markdown(f"Chapter {number} exam: {chapter_title}", exam), dry_run, counts):
            counts["exams"] += 1
            counts["exam_q"] += len(exam)

    # Everything the exam did not take is practice on its own lesson.
    for gi, (module, found) in enumerate(groups):
        rest = [q for qi, q in enumerate(found) if (gi, qi) not in exam_picks and len(q["choices"]) <= SET_CHOICES]
        rest = rest[:SET_MAX]
        if len(rest) < SET_MIN:
            continue
        path = os.path.join(CONTENT, "exercises", slug, f"{module}.md")
        practice = [dict(q, lesson="") for q in rest]
        if write(path, head + markdown(f"Exercises: {rest[0]['lesson']}", practice), dry_run, counts):
            counts["sets"] += 1
            counts["set_q"] += len(rest)


def new_counts():
    return {"exams": 0, "exam_q": 0, "sets": 0, "set_q": 0, "kept": 0}


def report(slug, chapter_count, counts, skipped):
    print(f"{slug}: {chapter_count} chapters")
    print(f"  {counts['exams']} chapter exams ({counts['exam_q']} questions)")
    print(f"  {counts['sets']} lesson practice sets ({counts['set_q']} questions)")
    if counts["kept"]:
        print(f"  {counts['kept']} hand-written file(s) left untouched")
    for reason, n in sorted(skipped.items(), key=lambda kv: -kv[1]):
        print(f"  left out, {reason}: {n}")


def harvest(slug, dry_run):
    repo, collection = BOOKS[slug]
    book_dir = os.path.join(CONTENT, repo)
    skipped, counts = {}, new_counts()
    book = chapters(os.path.join(book_dir, "collections", collection))
    for number, (chapter_title, modules) in enumerate(book, start=1):
        groups = []  # one list of questions per lesson, in reading order
        for module in modules:
            _, found = questions_in(os.path.join(book_dir, "modules", module, "index.cnxml"), skipped)
            groups.append((module, found))
        write_chapter(slug, number, chapter_title, groups, dry_run, counts)
    report(slug, len(book), counts, skipped)
    return counts


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    dry_run = "--dry-run" in sys.argv
    unknown = [a for a in args if a not in BOOKS]
    if not args or unknown:
        sys.exit(f"Usage: harvest-questions.py <book> [<book> ...] [--dry-run]\nUnknown: {unknown}\nBooks: {', '.join(BOOKS)}")
    for slug in args:
        harvest(slug, dry_run)
    if dry_run:
        print("Dry run: no files were written.")


if __name__ == "__main__":
    main()
