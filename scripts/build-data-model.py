#!/usr/bin/env python3
"""Draws the data model documents from prisma/schema.prisma.

    python3 scripts/build-data-model.py

Writes docs/DATA-MODEL.md, the diagrams in docs/data-model/*.svg and the
browsable docs/data-model/index.html. Run it from the application folder
after any change to the schema. The wording that cannot be read from the
schema (subject areas, definitions, relationship names, findings) is kept in
this file: a table added to the schema must be given a place below, and the
script stops with a message until it is.
"""
import html
import os
import re
import sys

OWNER = "Stilus Technologies LLC"
YEAR = 2026
RIGHTS = f"© {YEAR} {OWNER}. Data model design. Distributed with Stilus LMS under the GNU AGPL 3.0."
BASELINE = "non_commercial_courses migration, 5 Dec 2026"

SCALARS = {"Int": "integer", "String": "text", "Boolean": "boolean", "DateTime": "timestamp(3)", "Float": "double precision", "Json": "jsonb", "BigInt": "bigint"}

def parse(path):
    src = open(path, encoding="utf-8").read()
    enums = {m.group(1): [l.split("//")[0].strip() for l in m.group(2).strip().split("\n") if l.split("//")[0].strip()]
             for m in re.finditer(r"^enum (\w+) \{\n(.*?)^\}", src, re.S | re.M)}
    blocks = [(m.group(1), m.group(2)) for m in re.finditer(r"^model (\w+) \{\n(.*?)^\}", src, re.S | re.M)]
    names = {n for n, _ in blocks}
    models = {}
    for name, body in blocks:
        cols, rels, uniques, indexes, pk = [], [], [], [], None
        for raw in body.split("\n"):
            line = raw.strip()
            if not line or line.startswith("//"):
                continue
            code, _, note = line.partition("//")
            code, note = code.strip(), note.strip()
            if code.startswith("@@"):
                fields = re.search(r"\[([^\]]*)\]", code)
                fl = [f.strip() for f in fields.group(1).split(",")] if fields else []
                if code.startswith("@@unique"): uniques.append(fl)
                elif code.startswith("@@index"): indexes.append(fl)
                elif code.startswith("@@id"): pk = fl
                continue
            m = re.match(r"(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$", code)
            if not m:
                continue
            fname, ftype, is_list, opt, attrs = m.groups()
            if ftype in names:
                if is_list:
                    continue
                r = re.search(r"@relation\((.*)\)", attrs)
                if not r or "fields:" not in r.group(1):
                    continue  # the other side of a one-to-one
                inner = r.group(1)
                fk = re.search(r"fields:\s*\[([^\]]*)\]", inner).group(1).strip()
                ref = re.search(r"references:\s*\[([^\]]*)\]", inner).group(1).strip()
                od = re.search(r"onDelete:\s*(\w+)", inner)
                rels.append({"name": fname, "parent": ftype, "fk": fk, "ref": ref, "optional": bool(opt),
                             "onDelete": {"Cascade": "CASCADE", "SetNull": "SET NULL", "Restrict": "RESTRICT", "NoAction": "NO ACTION"}[od.group(1)] if od else ("SET NULL" if opt else "RESTRICT")})
                continue
            default = None
            d = re.search(r"@default\(((?:[^()]|\([^()]*\))*)\)", attrs)
            auto = False
            if d:
                v = d.group(1)
                if v == "autoincrement()": auto = True
                elif v == "now()": default = "CURRENT_TIMESTAMP"
                elif v.startswith('"'): default = "'" + v.strip('"') + "'"
                else: default = v
            sqltype = "date" if "@db.Date" in attrs else ("serial" if auto else SCALARS.get(ftype, f'"{ftype}"'))
            if ftype in enums and default: default = f"'{default}'"
            cols.append({"name": fname, "type": sqltype, "null": bool(opt), "default": default, "note": note,
                         "id": "@id" in attrs, "unique": "@unique" in attrs, "enum": ftype if ftype in enums else None,
                         "updatedAt": "@updatedAt" in attrs})
        if pk is None:
            pk = [c["name"] for c in cols if c["id"]]
        for c in cols:
            if c["unique"]: uniques.insert(0, [c["name"]])
        models[name] = {"name": name, "cols": cols, "rels": rels, "uniques": uniques, "indexes": indexes, "pk": pk}
    return models, enums


# ---------------------------------------------------------------------------
# Wording
# ---------------------------------------------------------------------------

AREAS = [
    ("content", "Course content", "The textbook, broken into chapters and lessons, plus the material teachers add around it.",
     ["Course", "LessonPlan", "Module", "Lesson", "LessonReference"]),
    ("assessment", "Assessment", "Exercises and exams, their questions, and every answer a learner gives.",
     ["Assessment", "Question", "Choice", "Attempt", "Response", "ExerciseResult"]),
    ("accounts", "Accounts and access", "The organizations on the site, who can sign in, what role they hold, and which courses they may open.",
     ["Organization", "Learner", "Session", "Enrollment", "Entitlement", "SignInAttempt"]),
    ("study", "Study activity", "What each learner does inside a lesson: progress, place, highlights, bookmarks and notes.",
     ["LessonProgress", "LessonVisit", "Highlight", "Bookmark", "PageNote"]),
    ("classroom", "Classroom", "One run of one course: roster, gradebook weights, assignments and their rubrics, syllabus, announcements and forum.",
     ["Classroom", "ClassroomStudent", "ClassroomExamWeight", "Assignment", "AssignmentWork", "RubricCriterion", "RubricLevel", "RubricScore", "Syllabus", "Announcement", "ForumThread", "ForumPost", "ForumVisit"]),
    ("campus", "Campus", "Each organization's roll-up above a course: department, college, university.",
     ["University", "College", "Department", "DepartmentCourse"]),
]

DEFS = {
    "Course": "A textbook offered as a course, with its credit line, pass mark and whether its licence forbids commercial use.",
    "LessonPlan": "A leader's plan for one study session, covering a run of chapters.",
    "Module": "A chapter, or study unit, of a course.",
    "Lesson": "One section of a chapter: the reading itself.",
    "LessonReference": "A further-reading item a teacher adds to a lesson, seen by that teacher's organization.",
    "Assessment": "A lesson exercise or a chapter exam, with its review status. Supplied with a book, or written by one organization.",
    "Question": "A multiple-choice question in an assessment.",
    "Choice": "One answer option for a question.",
    "Attempt": "One sitting of an exam by a learner. Every attempt is kept.",
    "Response": "The choice a learner picked for one question in an attempt.",
    "ExerciseResult": "A learner's latest and best score on an exercise.",
    "Organization": "A church, school or other body using the site. It owns its people, classrooms and results; one is marked as home and runs the site.",
    "Learner": "Any account: student, teacher, admin, chair, dean or president. Belongs to one organization.",
    "Session": "A signed-in browser session.",
    "Enrollment": "A course assigned to a learner.",
    "Entitlement": "The create, read, update, delete and assign permissions of a role on a resource.",
    "SignInAttempt": "A failed sign-in, kept briefly for rate limiting.",
    "LessonProgress": "A lesson a learner has completed.",
    "LessonVisit": "The page a learner last had open in a lesson.",
    "Highlight": "A passage a learner marked, with an optional note.",
    "Bookmark": "A page a learner bookmarked.",
    "PageNote": "A learner's note on one page of a lesson.",
    "Classroom": "One run of one course: teacher, roster, dates and final results.",
    "ClassroomStudent": "A student's seat in a classroom, with final results once it closes.",
    "ClassroomExamWeight": "How much one exam counts toward the grade in one classroom.",
    "Assignment": "Written work a teacher sets from a lesson, with open and due dates.",
    "AssignmentWork": "One student's answer to an assignment, with grade and feedback.",
    "RubricCriterion": "One thing an assignment's rubric judges, in order.",
    "RubricLevel": "One scoring level of a rubric criterion, with its points.",
    "RubricScore": "The level a teacher gave one criterion when grading one student's work.",
    "Syllabus": "The teacher-written parts of a classroom's syllabus.",
    "Announcement": "A notice a teacher posts to a classroom.",
    "ForumThread": "A topic in a classroom's forum, which may be tagged to a chapter.",
    "ForumPost": "A message in a forum thread.",
    "ForumVisit": "When a person last opened a classroom's forum.",
    "Department": "Groups courses within one organization. Led by a chair.",
    "DepartmentCourse": "A course's place in one of an organization's departments. Each organization files a course at most once.",
    "College": "Groups departments. Led by a dean.",
    "University": "Groups colleges. Top of the roll-up; holds the statements every syllabus carries.",
}

# How a parent relates to a child, read "Parent <verb> Child". Keyed by the
# child table and the name of its relation in the schema.
VERBS = {
    "DepartmentCourse.department": "files", "DepartmentCourse.course": "is filed in", "DepartmentCourse.organization": "owns",
    "LessonPlan.course": "is taught with", "Module.course": "is divided into", "Lesson.module": "contains",
    "LessonReference.lesson": "lists", "LessonReference.createdBy": "adds", "LessonReference.organization": "owns",
    "Assessment.module": "is tested by", "Assessment.lesson": "is practised in", "Assessment.author": "authors",
    "Assessment.verifiedBy": "verifies", "Assessment.organization": "owns",
    "Question.assessment": "asks", "Question.sourceLesson": "is source of", "Question.verifiedBy": "verifies",
    "Choice.question": "offers", "Learner.createdBy": "creates", "Learner.organization": "has",
    "Enrollment.learner": "holds", "Enrollment.course": "is assigned by",
    "Attempt.learner": "makes", "Attempt.assessment": "is sat in",
    "Response.attempt": "records", "Response.question": "is answered by", "Response.choice": "is picked in",
    "Session.learner": "opens", "LessonProgress.learner": "completes", "LessonProgress.lesson": "is completed in",
    "ExerciseResult.learner": "earns", "ExerciseResult.assessment": "yields",
    "LessonVisit.learner": "resumes", "LessonVisit.lesson": "is resumed in",
    "Highlight.learner": "marks", "Highlight.lesson": "is marked in",
    "Bookmark.learner": "saves", "Bookmark.lesson": "is saved in",
    "PageNote.learner": "writes", "PageNote.lesson": "is noted in",
    "Classroom.course": "runs as", "Classroom.teacher": "teaches", "Classroom.closedBy": "closes", "Classroom.organization": "owns",
    "ClassroomStudent.classroom": "seats", "ClassroomStudent.learner": "sits in",
    "ForumThread.classroom": "hosts", "ForumThread.module": "is topic of", "ForumThread.author": "starts",
    "ForumPost.thread": "contains", "ForumPost.author": "writes",
    "ForumVisit.classroom": "tracks", "ForumVisit.learner": "makes",
    "Announcement.classroom": "posts", "Announcement.author": "writes",
    "Syllabus.classroom": "publishes", "Syllabus.updatedBy": "edits",
    "ClassroomExamWeight.classroom": "weights", "ClassroomExamWeight.assessment": "is weighted by",
    "Assignment.classroom": "sets", "Assignment.lesson": "is basis of", "Assignment.createdBy": "creates",
    "AssignmentWork.assignment": "collects", "AssignmentWork.learner": "hands in", "AssignmentWork.gradedBy": "grades",
    "RubricCriterion.assignment": "is graded by", "RubricLevel.criterion": "is scored in",
    "RubricScore.work": "is scored by", "RubricScore.criterion": "is given for", "RubricScore.level": "is picked in",
    "Department.head": "chairs", "Department.college": "groups", "Department.organization": "owns",
    "College.dean": "is dean of", "College.university": "groups", "College.organization": "owns",
    "University.president": "presides over", "University.organization": "owns",
}

# Entities that nearly every table points at. Outside their own subject area
# they are listed inside the box instead of being drawn, to keep diagrams readable.
HUBS = {"Learner", "Organization"}

FINDINGS = [
    "**Organizations are kept apart by the application, not by the database.** Seven tables carry `organizationId` and the rest reach it through a parent. "
    "The filter in `lib/db.ts` adds the organization to every query; PostgreSQL row-level security is not used, so a query written outside that filter is not narrowed.",
    "**An email address is unique across the whole site** (`Learner_email_key`), not within an organization, so one address cannot hold accounts in two organizations.",
    "**Assessment.organizationId allows NULL on purpose.** An empty value marks an exam or exercise supplied with a book, which every organization sees.",
    "**ForumThread.moduleId allows NULL.** The Forum form requires a chapter, but the database still accepts a thread without one.",
    "**A classroom reaches its department through DepartmentCourse.** There is no Classroom to Department key: department, college and university roll-ups join through the course, "
    "using the row that files the course for the classroom's own organization.",
    "**Deleting a Question or Choice is blocked once any Response uses it** (on delete RESTRICT), which protects exam history. Deleting a Course cascades to its classrooms and their results. "
    "Deleting an Organization is blocked while it has accounts (Learner.organizationId is RESTRICT).",
    "**Course.nonCommercial and Organization.nonCommercialUse work as a pair.** A marked course is hidden from an organization whose switch is off; this too is enforced in `lib/db.ts`.",
]


def words(name):
    return re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name)


def attr_label(name):
    w = words(name).lower()
    return w[0].upper() + w[1:]


def role(rel):
    return words(rel).lower()


# ---------------------------------------------------------------------------
# Model facts
# ---------------------------------------------------------------------------

def load(schema_path):
    models, enums = parse(schema_path)
    placed = [m for _, _, _, ms in AREAS for m in ms]
    missing = [m for m in models if m not in placed]
    extra = [m for m in placed if m not in models]
    if missing or extra or len(placed) != len(set(placed)):
        sys.exit(f"build-data-model.py: give every table one subject area in AREAS. Not placed: {missing}. Not in the schema: {extra}.")
    for name, m in models.items():
        if name not in DEFS:
            sys.exit(f"build-data-model.py: add a definition for {name} to DEFS.")
        for r in m["rels"]:
            if f"{name}.{r['name']}" not in VERBS:
                sys.exit(f"build-data-model.py: add a relationship name for {name}.{r['name']} to VERBS.")
        m["area"] = next(key for key, _, _, ms in AREAS if name in ms)
        m["fks"] = {r["fk"]: r for r in m["rels"]}
        uniq_cols = {c for u in m["uniques"] for c in u}
        m["uniq_cols"] = uniq_cols
        # one-to-one: the foreign key is unique by itself
        for r in m["rels"]:
            r["one"] = [r["fk"]] in m["uniques"] or m["pk"] == [r["fk"]]
    return models, enums


def index_lines(m):
    name = m["name"]
    out = [f"`{name}_pkey` primary key ({', '.join(m['pk'])})"]
    out += [f"`{name}_{'_'.join(u)}_key` unique ({', '.join(u)})" for u in m["uniques"]]
    out += [f"`{name}_{'_'.join(i)}_idx` index ({', '.join(i)})" for i in m["indexes"]]
    return out


def unindexed_fks(models):
    bad = []
    for m in models.values():
        leads = {m["pk"][0]} | {u[0] for u in m["uniques"]} | {i[0] for i in m["indexes"]}
        bad += [f"{m['name']}.{fk}" for fk in m["fks"] if fk not in leads]
    return bad


def cardinality(r):
    parent = "zero or one" if r["optional"] else "one"
    return f"{parent} to {'zero or one' if r['one'] else 'zero or many'}"


# ---------------------------------------------------------------------------
# Drawing
# ---------------------------------------------------------------------------

STYLE = ('.bx{fill:#fff;stroke:#1b2230;stroke-width:1.1}.bh{fill:#e3e9f6}.gh{fill:none;stroke:#5c6779;stroke-width:1.1;stroke-dasharray:5 4}'
         '.ln{fill:none;stroke:#1b2230;stroke-width:1.1}.ln.opt{stroke-dasharray:6 4}.dot{fill:#fff;stroke:#1b2230;stroke-width:1.1}.ahp{fill:#1b2230}'
         '.sep{stroke:#c8cfdb}text{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;fill:#1b2230}.th{font-size:13px;font-weight:600}'
         '.ta{font-size:12px}.tg{font-size:11px;fill:#5c6779}.tc,.tt,.tm,.tn{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px}'
         '.tt{fill:#5c6779}.tm{font-size:9.5px;fill:#2b4c9b;font-weight:500}.tn{fill:#5c6779;font-size:10.5px}.nul{font-style:italic}'
         '.tl{font-size:11px;fill:#2b4c9b;paint-order:stroke;stroke:#fff;stroke-width:4px;stroke-linejoin:round}.cr{font-size:10.5px;fill:#5c6779}')
MARGIN, GAP, VGAP, ROW, HEAD, FOOT = 24, 190, 30, 17, 28, 30
esc = html.escape
NULL_MARK = ' <tspan class="nul">null</tspan>'


def svg_open(label, w, h, extra=""):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="{esc(label)}" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">'
            f'<title>{esc(label)}</title><desc>{esc(RIGHTS)}</desc>'
            f'<metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:dc="http://purl.org/dc/elements/1.1/"><rdf:Description>'
            f'<dc:title>{esc(label)}</dc:title><dc:creator>{esc(OWNER)}</dc:creator><dc:rights>{esc(RIGHTS)}</dc:rights>'
            f'<dc:license>https://www.gnu.org/licenses/agpl-3.0.html</dc:license></rdf:Description></rdf:RDF></metadata>'
            f'<style>{STYLE}</style><rect width="100%" height="100%" fill="#fff"/>{extra}')


def svg_close(w, h):
    return f'<text class="cr" x="{MARGIN}" y="{h - 11:.0f}">{esc(RIGHTS)}</text></svg>'


def box_rows(m, models, physical, drawn):
    """The lines inside one entity's box: (tag, name, type) rows and footnotes."""
    rows, notes = [], []
    for c in m["cols"]:
        fk = c["name"] in m["fks"]
        if physical:
            tag = "PK" if c["name"] in m["pk"] else "FK" if fk else "UK" if c["name"] in m["uniq_cols"] else ""
            rows.append((tag, c["name"], c["type"], c["null"]))
        elif not fk:
            tag = "ID" if c["name"] in m["pk"] else "AK" if c["name"] in m["uniq_cols"] else ""
            rows.append((tag, attr_label(c["name"]), "", False))
    by_parent = {}
    for r in m["rels"]:
        if (m["name"], r["name"]) not in drawn:
            by_parent.setdefault(r["parent"], []).append(r["fk"] if physical else role(r["name"]))
    for parent, items in by_parent.items():
        notes.append(f"→ {words(parent) if not physical else parent}: {', '.join(items)}")
    return rows, notes


def draw_area(key, title, members, models, physical):
    W = 304 if physical else 212
    inside = set(members)
    # Which relationships are drawn as lines, and which other entities appear as dashed boxes.
    edges, ghosts = [], []
    for name in members:
        for r in models[name]["rels"]:
            p = r["parent"]
            if p == name or (p not in inside and p in HUBS):
                continue
            if p not in inside and p not in ghosts:
                ghosts.append(p)
            edges.append((p, name, r))
    nodes = ghosts + list(members)
    drawn = {(c, r["name"]) for _, c, r in edges}

    # Columns: an entity sits one column right of its right-most parent.
    layer = {}
    def depth(n, seen=()):
        if n in layer:
            return layer[n]
        ps = [p for p, c, _ in edges if c == n and p not in seen]
        layer[n] = 1 + max((depth(p, seen + (n,)) for p in ps), default=-1)
        return layer[n]
    for n in nodes:
        depth(n)
    # A dashed box sits just left of its first child.
    for g in ghosts:
        layer[g] = max(0, min(layer[c] for p, c, _ in edges if p == g) - 1)
    ncols = max(layer.values()) + 1
    cols = [[n for n in nodes if layer[n] == i] for i in range(ncols)]

    size = {}
    content = {}
    for n in nodes:
        if n in ghosts:
            size[n] = 46
        else:
            rows, notes = box_rows(models[n], models, physical, drawn)
            content[n] = (rows, notes)
            size[n] = HEAD + ROW * len(rows) + (4 + 16 + 15 * (len(notes) - 1) + 11 if notes else 10)

    # A box is at least tall enough for the lines that enter it to stay apart.
    for n in members:
        size[n] = max(size[n], HEAD + 20 * sum(1 for _, c, _ in edges if c == n) + 8)

    # Order each column by where its neighbours sit, a few passes each way.
    order = {n: i for col in cols for i, n in enumerate(col)}
    for _ in range(6):
        for direction in (1, -1):
            for col in (cols if direction == 1 else cols[::-1]):
                def bary(n):
                    near = [order[p] for p, c, _ in edges if c == n and layer[p] < layer[n]] if direction == 1 else \
                           [order[c] for p, c, _ in edges if p == n and layer[c] > layer[n]]
                    return sum(near) / len(near) if near else order[n]
                col.sort(key=lambda n: (bary(n), order[n]))
                for i, n in enumerate(col):
                    order[n] = i

    skips = [e for e in edges if layer[e[1]] - layer[e[0]] > 1]
    top = MARGIN + 9 * len(skips) + (6 if skips else 0)
    heights = [sum(size[n] for n in col) + VGAP * (len(col) - 1) for col in cols]
    tall = max(heights)
    pos = {}
    for i, col in enumerate(cols):
        y = top + (tall - heights[i]) / 2
        for n in col:
            pos[n] = (MARGIN + i * (W + GAP), y)
            y += size[n] + VGAP
    width = MARGIN * 2 + ncols * W + (ncols - 1) * GAP
    height = top + tall + MARGIN + FOOT

    # Ports: lines leave a parent's right side and enter a child's left side, spread out.
    outs, ins = {}, {}
    for e in edges:
        outs.setdefault(e[0], []).append(e)
        ins.setdefault(e[1], []).append(e)
    port_out, port_in = {}, {}
    for n, es in outs.items():
        es.sort(key=lambda e: pos[e[1]][1] + size[e[1]] / 2)
        for i, e in enumerate(es):
            port_out[id(e)] = pos[n][1] + size[n] * (i + 1) / (len(es) + 1)
    for n, es in ins.items():
        es.sort(key=lambda e: port_out[id(e)])
        lo, hi = pos[n][1] + 16, pos[n][1] + size[n] - 6
        for i, e in enumerate(es):
            port_in[id(e)] = lo + (hi - lo) * (i + 0.5) / len(es) if len(es) > 1 else pos[n][1] + size[n] / 2

    lane_used = {}
    def channel(col_index, near_child):
        k = lane_used.get((col_index, near_child), 0)
        lane_used[(col_index, near_child)] = k + 1
        gap_start = MARGIN + col_index * (W + GAP) + W
        return gap_start + 22 + 8 * k if not near_child else gap_start + 22 + 8 * (k + 5)

    out = []
    skip_n = 0
    for e in sorted(edges, key=lambda e: (layer[e[0]], port_out[id(e)])):
        p, c, r = e
        px, py = pos[p][0] + W, port_out[id(e)]
        cx, cy = pos[c][0], port_in[id(e)]
        cls = "ln opt" if r["optional"] else "ln"
        if layer[c] - layer[p] == 1:
            x1 = channel(layer[p], False)
            d = f"M{px:.1f} {py:.1f} H{x1:.1f} V{cy:.1f} H{cx:.1f}"
        else:  # passes over the columns in between, above every box
            lane = MARGIN + 9 * skip_n
            skip_n += 1
            x1, x2 = channel(layer[p], False), channel(layer[c] - 1, True)
            d = f"M{px:.1f} {py:.1f} H{x1:.1f} V{lane:.1f} H{x2:.1f} V{cy:.1f} H{cx:.1f}"
        out.append(f'<path class="{cls}" d="{d}"/>')
        # parent end: one bar, plus a second bar (exactly one) or a circle (optional)
        out.append(f'<line class="ln" x1="{px + 7:.1f}" y1="{py - 6:.1f}" x2="{px + 7:.1f}" y2="{py + 6:.1f}"/>')
        out.append(f'<circle class="dot" cx="{px + 15:.1f}" cy="{py:.1f}" r="3.6"/>' if r["optional"] else
                   f'<line class="ln" x1="{px + 12:.1f}" y1="{py - 6:.1f}" x2="{px + 12:.1f}" y2="{py + 6:.1f}"/>')
        # child end: crow's foot (many) or bar (one), with a circle for "zero or"
        if r["one"]:
            out.append(f'<line class="ln" x1="{cx - 7:.1f}" y1="{cy - 6:.1f}" x2="{cx - 7:.1f}" y2="{cy + 6:.1f}"/>')
        else:
            out.append(f'<line class="ln" x1="{cx - 12:.1f}" y1="{cy:.1f}" x2="{cx:.1f}" y2="{cy - 6:.1f}"/><line class="ln" x1="{cx - 12:.1f}" y1="{cy:.1f}" x2="{cx:.1f}" y2="{cy + 6:.1f}"/>')
        out.append(f'<circle class="dot" cx="{cx - 17:.1f}" cy="{cy:.1f}" r="3.6"/>')
        label = r["fk"] if physical else VERBS[f"{c}.{r['name']}"]
        out.append(f'<text class="tl" text-anchor="end" x="{cx - 25:.1f}" y="{cy - 5:.1f}">{esc(label)}</text>')

    for n in nodes:
        x, y = pos[n]
        if n in ghosts:
            out.append(f'<rect class="gh" x="{x:.1f}" y="{y:.1f}" width="{W}" height="46.0" rx="4"/>'
                       f'<text class="th" x="{x + 10:.1f}" y="{y + 21:.1f}">{esc(n if physical else words(n))}</text>'
                       f'<text class="tg" x="{x + 10:.1f}" y="{y + 36:.1f}">in {esc(next(t for k, t, _, ms in AREAS if n in ms))}</text>')
            continue
        rows, notes = content[n]
        h = size[n]
        out.append(f'<rect class="bx" x="{x:.1f}" y="{y:.1f}" width="{W}" height="{h:.1f}" rx="4"/>'
                   f'<path class="bh" d="M{x:.1f} {y + HEAD:.1f} v-24 a4 4 0 0 1 4 -4 h{W - 8} a4 4 0 0 1 4 4 v24 z"/>'
                   f'<text class="th" x="{x + 10:.1f}" y="{y + 19:.1f}">{esc(n if physical else words(n))}</text>')
        for i, (tag, name, typ, null) in enumerate(rows):
            ty = y + 42 + ROW * i
            if tag:
                out.append(f'<text class="tm" x="{x + 8:.1f}" y="{ty:.1f}">{tag}</text>')
            if physical:
                out.append(f'<text class="tc" x="{x + 48:.1f}" y="{ty:.1f}">{esc(name)}</text>'
                           f'<text class="tt" text-anchor="end" x="{x + W - 8:.1f}" y="{ty:.1f}">{esc(typ)}{NULL_MARK if null else ""}</text>')
            else:
                out.append(f'<text class="ta" x="{x + 34:.1f}" y="{ty:.1f}">{esc(name)}</text>')
        if notes:
            sy = y + HEAD + ROW * len(rows) + 4
            out.append(f'<line class="sep" x1="{x:.1f}" y1="{sy:.1f}" x2="{x + W:.1f}" y2="{sy:.1f}"/>')
            for i, note in enumerate(notes):
                out.append(f'<text class="tn" x="{x + 10:.1f}" y="{sy + 16 + 15 * i:.1f}">{esc(note)}</text>')
    kind = "physical" if physical else "logical"
    label = f"{title} {kind} diagram: {len(members)} {'tables' if physical else 'entities'} and the relationships their foreign keys define"
    return svg_open(label, width, height) + "".join(out) + svg_close(width, height)


def draw_overview(models):
    """The six subject areas and how many foreign keys cross from one to another."""
    area_of = {m: key for key, _, _, ms in AREAS for m in ms}
    title = {key: t for key, t, _, _ in AREAS}
    members = {key: ms for key, _, _, ms in AREAS}
    cross = {}
    for m in models.values():
        for r in m["rels"]:
            a, b = area_of[m["name"]], area_of[r["parent"]]
            if a != b:
                cross[(a, b)] = cross.get((a, b), 0) + 1
    middle = ["campus", "study", "assessment", "classroom"]
    bw, gap, side = 232, 44, 104
    inner = len(middle) * bw + (len(middle) - 1) * gap
    width = MARGIN * 2 + side * 2 + inner
    x0 = MARGIN + side
    mid_h = 62 + 17 * max(len(members[k]) for k in middle)
    top_y, mid_y = MARGIN, MARGIN + 78 + 96
    bot_y = mid_y + mid_h + 96
    height = bot_y + 78 + MARGIN + FOOT
    rect = {"accounts": (x0, top_y, inner, 78), "content": (x0, bot_y, inner, 78)}
    for i, k in enumerate(middle):
        rect[k] = (x0 + i * (bw + gap), mid_y, bw, mid_h)
    out = ['<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ahp" d="M0 0L10 5L0 10z"/></marker></defs>']
    for k, (x, y, w, h) in rect.items():
        names = [words(m) for m in members[k]]
        out.append(f'<rect class="bx" x="{x}" y="{y}" width="{w}" height="{h}" rx="6"/><text class="th" x="{x + 14}" y="{y + 24}">{esc(title[k])}</text>'
                   f'<text class="tg" x="{x + 14}" y="{y + 40}">{len(names)} entities</text>')
        if k in middle:
            out += [f'<text class="ta" x="{x + 14}" y="{y + 62 + 17 * i}">{esc(n)}</text>' for i, n in enumerate(names)]
        else:
            out.append(f'<text class="ta" x="{x + 14}" y="{y + 62}">{esc(" · ".join(names))}</text>')

    def arrow(d, label, lx, ly, anchor="middle"):
        out.append(f'<path class="ln" d="{d}" marker-end="url(#ah)"/><text class="tl" text-anchor="{anchor}" x="{lx}" y="{ly}">{label}</text>')
    def n_keys(n):
        return f"{n} key{'s' if n != 1 else ''}"
    for (a, b), n in sorted(cross.items()):
        ax, ay, aw, ah = rect[a]
        bx, by, bw2, bh = rect[b]
        if a in middle and b == "accounts":
            x = ax + aw * 0.34
            arrow(f"M{x} {ay} V{by + bh}", n_keys(n), x + 6, ay - 44, "start")
        elif a in middle and b == "content":
            x = ax + aw * 0.34
            arrow(f"M{x} {ay + ah} V{by}", n_keys(n), x + 6, ay + ah + 52, "start")
        elif a == "accounts" and b in middle:
            x = bx + bw2 * 0.72
            arrow(f"M{x} {ay + ah} V{by}", n_keys(n), x + 6, by - 44, "start")
        elif a == "content" and b in middle:
            x = bx + bw2 * 0.72
            arrow(f"M{x} {ay} V{by + bh}", n_keys(n), x + 6, by + bh + 52, "start")
        elif a == "accounts" and b == "content":
            x = x0 + inner + side / 2
            arrow(f"M{ax + aw} {ay + ah / 2} H{x} V{by + bh / 2} H{bx + bw2}", n_keys(n), x + 6, (ay + by + bh) / 2, "start")
        elif a == "content" and b == "accounts":
            x = x0 - side / 2
            arrow(f"M{ax} {ay + ah / 2} H{x} V{by + bh / 2} H{bx}", n_keys(n), x - 6, (ay + by + bh) / 2, "end")
        elif a in middle and b in middle and abs(middle.index(a) - middle.index(b)) == 1:
            y = ay + ah * (0.4 if middle.index(a) > middle.index(b) else 0.6)
            if middle.index(a) > middle.index(b):
                arrow(f"M{ax} {y} H{bx + bw2}", n_keys(n), (ax + bx + bw2) / 2, y - 6)
            else:
                arrow(f"M{ax + aw} {y} H{bx}", n_keys(n), (ax + aw + bx) / 2, y - 6)
        else:
            sys.exit(f"build-data-model.py: the overview has no route drawn from {a} to {b}; reorder `middle` in draw_overview.")
    label = "Six subject areas of the Stilus data model and the foreign keys that cross between them"
    return svg_open(label, width, height) + "".join(out) + svg_close(width, height), cross


# ---------------------------------------------------------------------------
# Documents
# ---------------------------------------------------------------------------

def facts(models, enums, migrations):
    return [("Baseline", BASELINE), ("Migrations", str(migrations)), ("Tables", str(len(models))),
            ("Columns", str(sum(len(m["cols"]) for m in models.values()))),
            ("Foreign keys", str(sum(len(m["rels"]) for m in models.values()))),
            ("Enum types", str(len(enums))), ("Engine", "PostgreSQL via Prisma 7")]


def conventions(models):
    odd = [m["name"] for m in models.values() if m["pk"] != ["id"]]
    text_id = [m["name"] for m in models.values() if m["pk"] == ["id"] and next(c for c in m["cols"] if c["name"] == "id")["type"] != "serial"]
    parts = ["Every table has a surrogate `id` primary key (serial)"]
    notes = []
    if text_id:
        notes.append(f"{', '.join(text_id)}, whose id is a text token")
    if odd:
        notes.append(f"{', '.join(odd)}, whose key is its pair of foreign keys")
    if notes:
        parts.append(", except " + " and ".join(notes))
    return "".join(parts) + ". Timestamps are stored as `timestamp(3)`. Every foreign key updates on cascade."


def findings(models):
    bad = unindexed_fks(models)
    first = ("**Every foreign key column is indexed.** Each one leads a unique index, is the first column of the primary key, or has an index of its own."
             if not bad else f"**{len(bad)} foreign key columns have no index of their own:** {', '.join(bad)}.")
    return [first] + FINDINGS


def relationship_rows(models):
    rows = []
    for _, title, _, members in AREAS:
        for name in members:
            for r in models[name]["rels"]:
                rows.append((words(r["parent"]), VERBS[f"{name}.{r['name']}"], words(name), cardinality(r), title))
    return rows


def column_rows(m):
    rows = []
    for c in m["cols"]:
        keys = []
        if c["name"] in m["pk"]:
            keys.append("PK")
        if c["name"] in m["fks"]:
            r = m["fks"][c["name"]]
            keys.append(f"FK → {r['parent']}.{r['ref']}, on delete {r['onDelete']}")
        note = c["note"] or ("set on every update" if c["updatedAt"] else "")
        rows.append((c["name"], c["type"], "yes" if c["null"] else "no", c["default"] or "", "; ".join(keys), note))
    return rows


def enum_rows(models, enums):
    return [(name, ", ".join(values), ", ".join(sorted(f"{m['name']}.{c['name']}" for m in models.values() for c in m["cols"] if c["enum"] == name)))
            for name, values in enums.items()]


LOGICAL_NOTATION = ("`ID` identifier. `AK` alternate key, unique on its own or within its parent or organization. Crow's foot: many. Double bar: exactly one. "
                    "Circle: optional. Dashed line: the child may exist without the parent. Dashed box: an entity from another subject area. "
                    "`→ Entity: role`: a relationship listed in the box, not drawn; relationships to Learner and Organization are listed this way wherever those sit in another area.")
PHYSICAL_NOTATION = ("`PK` primary key. `FK` foreign key. `UK` in a unique index. *null*: the column allows NULL; all others are NOT NULL. "
                     "`serial`: auto-incrementing integer. Dashed line: nullable foreign key. `→ Table: columns`: foreign keys listed in the box, not drawn.")


def build_md(models, enums, migrations):
    f = facts(models, enums, migrations)
    o = ["# Stilus LMS data model", "",
         "Logical and physical models of the Stilus LMS database. Both are generated from `prisma/schema.prisma` by `scripts/build-data-model.py`, "
         "so every entity, column, key and relationship here is one that exists in the build.", "",
         "| " + " | ".join(k for k, _ in f) + " |", "|" + "---|" * len(f), "| " + " | ".join(v for _, v in f) + " |", "",
         f"{RIGHTS} Each diagram carries the same notice.", "",
         "A browsable copy of both models on one page is in [`data-model/index.html`](data-model/index.html). Download it and open it in a browser.", "",
         "## Contents", "", "- [Logical data model](#logical-data-model)", "- [Physical data model](#physical-data-model)", "- [Enum types](#enum-types)", "- [Findings](#findings)", "",
         "## Logical data model", "",
         f"The logical model names the things Stilus keeps track of and how they relate, without database detail. The {len(models)} entities fall into six subject areas.", "",
         "![Six subject areas and the foreign keys that cross between them](data-model/subject-areas.svg)", "",
         "Arrows point from the area that holds the foreign key to the area it refers to.", "",
         f"**Notation.** {LOGICAL_NOTATION}", "", "Read each line from parent to child: a Course *is divided into* many Modules.", ""]
    for key, title, blurb, members in AREAS:
        o += [f"### {title}", "", blurb, "", f"![{title} logical diagram](data-model/logical-{key}.svg)", "", "| Entity | Definition |", "|---|---|"]
        o += [f"| {words(m)} | {DEFS[m]} |" for m in members] + [""]
    o += ["### All relationships", "", "| Parent | Relationship | Child | Cardinality | Child area |", "|---|---|---|---|---|"]
    o += ["| " + " | ".join(r) + " |" for r in relationship_rows(models)] + [""]
    o += ["## Physical data model", "",
          "The physical model is the PostgreSQL schema that the Prisma migrations create. Table and column names keep Prisma's casing, so they are quoted identifiers in SQL: `SELECT \"passMark\" FROM \"Course\"`.", "",
          f"**Notation.** {PHYSICAL_NOTATION}", "", f"**Conventions.** {conventions(models)}", ""]
    for key, title, _, members in AREAS:
        o += [f"### {title} tables", "", f"![{title} physical diagram](data-model/physical-{key}.svg)", ""]
        for name in members:
            m = models[name]
            o += [f"#### {name}", "", DEFS[name], "", "| Column | Type | Null | Default | Key | Note |", "|---|---|---|---|---|---|"]
            o += [f"| `{c}` | `{t}` | {n} | {'`' + d + '`' if d else ''} | {k} | {note} |" for c, t, n, d, k, note in column_rows(m)]
            o += ["", "Indexes:", ""] + [f"- {line}" for line in index_lines(m)] + [""]
    o += ["## Enum types", "", "| Type | Values | Used by |", "|---|---|---|"]
    o += [f'| `"{n}"` | {v} | {u} |' for n, v, u in enum_rows(models, enums)] + [""]
    o += ["## Findings", ""] + [f"{i}. {t}" for i, t in enumerate(findings(models), 1)] + [""]
    return "\n".join(o)


def md_inline(text):
    text = esc(text)
    text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"\*(.+?)\*", r"<em>\1</em>", text)
    return re.sub(r"`(.+?)`", r'<span class="mono">\1</span>', text)


PAGE_CSS = """
:root{--bg:#f5f6f9;--surface:#ffffff;--ink:#1b2230;--muted:#5c6779;--line:#c8cfdb;--accent:#2b4c9b;--tint:#e3e9f6;
--sans:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,Consolas,monospace}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#11141a;--surface:#191e27;--ink:#e5e8ee;--muted:#9aa5b6;--line:#3a4354;--accent:#93b2ff;--tint:#232f49}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.55 var(--sans)}
main{max-width:1240px;margin:0 auto;padding:28px 20px 72px;display:flex;flex-direction:column;gap:26px}
h1,h2,h3,h4{text-wrap:balance;margin:0;font-weight:600;line-height:1.2}
h1{font-size:30px;letter-spacing:-.01em}h2{font-size:23px;padding-top:18px;border-top:1px solid var(--line)}h3{font-size:18px}h4{font-size:15px;font-family:var(--mono)}
p{margin:0;max-width:78ch}a{color:var(--accent)}
.mono{font-family:var(--mono);font-size:.9em}.muted{color:var(--muted)}
.facts{display:flex;flex-wrap:wrap;gap:8px 28px;margin:0;padding:14px 0;border-block:1px solid var(--line)}
.facts div{display:flex;gap:8px;align-items:baseline}.facts dt{color:var(--muted);font-size:13px}.facts dd{margin:0;font-weight:600;font-variant-numeric:tabular-nums}
nav{display:flex;flex-wrap:wrap;gap:6px 18px;position:sticky;top:0;background:var(--bg);padding:10px 0;border-bottom:1px solid var(--line);z-index:2}
nav a{text-decoration:none;font-weight:500}
section{display:flex;flex-direction:column;gap:14px}
.card{background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:16px;display:flex;flex-direction:column;gap:12px}
.scroll{overflow-x:auto}.scroll svg{display:block;border-radius:6px}
table{border-collapse:collapse;width:100%;font-size:13.5px}
th,td{text-align:left;padding:6px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--muted);font-weight:500;font-size:12.5px}
ul,ol{margin:0;padding-left:22px}li{margin:3px 0}
footer{color:var(--muted);font-size:13px;border-top:1px solid var(--line);padding-top:14px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
"""


def table(head, rows, mono=()):
    cell = lambda i, v: f'<td class="mono">{esc(v)}</td>' if i in mono else f"<td>{md_inline(v)}</td>"
    return ('<div class="scroll"><table><thead><tr>' + "".join(f"<th scope=\"col\">{esc(h)}</th>" for h in head) + "</tr></thead><tbody>"
            + "".join("<tr>" + "".join(cell(i, v) for i, v in enumerate(r)) + "</tr>" for r in rows) + "</tbody></table></div>")


def build_html(models, enums, migrations, svgs):
    f = facts(models, enums, migrations)
    o = ['<!DOCTYPE html>', '<html lang="en">', '<head>', '<meta charset="utf-8">', '<meta name="viewport" content="width=device-width, initial-scale=1">',
         '<title>Stilus LMS Data Model</title>', f'<meta name="author" content="{esc(OWNER)}">', f'<meta name="copyright" content="{esc(RIGHTS)}">',
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap">',
         f"<style>{PAGE_CSS}</style>", "</head>", "<body>", "<main>", "<header style=\"display:flex;flex-direction:column;gap:14px\">", "<h1>Stilus LMS data model</h1>",
         '<p class="muted">Logical and physical models of the database as it stands in the repository. Both are generated from <span class="mono">prisma/schema.prisma</span>, '
         "so every entity, column, key and relationship below is one that exists in the build.</p>",
         '<dl class="facts">' + "".join(f"<div><dt>{esc(k)}</dt><dd>{esc(v)}</dd></div>" for k, v in f) + "</dl>", "</header>",
         '<nav aria-label="Sections"><a href="#logical">Logical model</a><a href="#physical">Physical model</a><a href="#enums">Enum types</a><a href="#findings">Findings</a></nav>',
         '<section id="logical">', "<h2>Logical data model</h2>",
         f"<p>The logical model names the things Stilus keeps track of and how they relate, without database detail. The {len(models)} entities fall into six subject areas.</p>",
         f'<div class="card"><div class="scroll">{svgs["subject-areas"]}</div><p class="muted">Arrows point from the area that holds the foreign key to the area it refers to.</p></div>',
         f"<p><strong>Notation.</strong> {md_inline(LOGICAL_NOTATION)}</p>", "<p>Read each line from parent to child: a Course <em>is divided into</em> many Modules.</p>"]
    for key, title, blurb, members in AREAS:
        o += [f'<div class="card" id="logical-{key}"><h3>{esc(title)}</h3><p>{esc(blurb)}</p><div class="scroll">{svgs["logical-" + key]}</div>',
              table(["Entity", "Definition"], [(words(m), DEFS[m]) for m in members]), "</div>"]
    o += ['<div class="card"><h3>All relationships</h3>', table(["Parent", "Relationship", "Child", "Cardinality", "Child area"], relationship_rows(models)), "</div>", "</section>",
          '<section id="physical">', "<h2>Physical data model</h2>",
          '<p>The physical model is the PostgreSQL schema that the Prisma migrations create. Table and column names keep Prisma\'s casing, so they are quoted identifiers in SQL: '
          '<span class="mono">SELECT "passMark" FROM "Course"</span>.</p>',
          f"<p><strong>Notation.</strong> {md_inline(PHYSICAL_NOTATION)}</p>", f"<p><strong>Conventions.</strong> {md_inline(conventions(models))}</p>"]
    for key, title, _, members in AREAS:
        o += [f'<div class="card" id="physical-{key}"><h3>{esc(title)} tables</h3><div class="scroll">{svgs["physical-" + key]}</div>']
        for name in members:
            m = models[name]
            o += [f"<h4>{name}</h4>", f"<p>{esc(DEFS[name])}</p>", table(["Column", "Type", "Null", "Default", "Key", "Note"], column_rows(m), mono=(0, 1, 3)),
                  "<ul>" + "".join(f"<li>{md_inline(line)}</li>" for line in index_lines(m)) + "</ul>"]
        o.append("</div>")
    o += ["</section>", '<section id="enums">', "<h2>Enum types</h2>", '<div class="card">',
          table(["Type", "Values", "Used by"], [(f'"{n}"', v, u) for n, v, u in enum_rows(models, enums)], mono=(0,)), "</div>", "</section>",
          '<section id="findings">', "<h2>Findings</h2>", '<div class="card"><ol>' + "".join(f"<li>{md_inline(t)}</li>" for t in findings(models)) + "</ol></div>", "</section>",
          f"<footer>{esc(RIGHTS)}</footer>", "</main>", "</body>", "</html>", ""]
    return "\n".join(o)


def main():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    models, enums = load(os.path.join(root, "prisma", "schema.prisma"))
    migrations = sum(1 for d in os.scandir(os.path.join(root, "prisma", "migrations")) if d.is_dir())
    out = os.path.join(root, "docs", "data-model")
    os.makedirs(out, exist_ok=True)
    svgs = {}
    svgs["subject-areas"], _ = draw_overview(models)
    for key, title, _, members in AREAS:
        svgs[f"logical-{key}"] = draw_area(key, title, members, models, physical=False)
        svgs[f"physical-{key}"] = draw_area(key, title, members, models, physical=True)
    for name, svg in svgs.items():
        open(os.path.join(out, f"{name}.svg"), "w", encoding="utf-8").write(svg + "\n")
    open(os.path.join(root, "docs", "DATA-MODEL.md"), "w", encoding="utf-8").write(build_md(models, enums, migrations))
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(build_html(models, enums, migrations, svgs))
    f = dict(facts(models, enums, migrations))
    print(f"Drew {len(svgs)} diagrams for {f['Tables']} tables, {f['Columns']} columns and {f['Foreign keys']} foreign keys; wrote docs/DATA-MODEL.md and docs/data-model/index.html.")


if __name__ == "__main__":
    main()
