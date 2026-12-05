# Stilus LMS

Stilus LMS turns OpenStax textbooks into self-paced courses. It reads a book's source repository, converts each section to a web lesson, and adds exams, practice questions, classrooms and progress tracking around it.

It is a personal, non-commercial project by Nelson Del Valle (Stilus Technologies LLC). It is not affiliated with or endorsed by OpenStax or Rice University.

## What it does

- **Course Library**: one card per assigned course, with progress, search and subject filters.
- **Lessons**: book sections converted to paged web lessons, with formulas, figures, tables and cross-links.
- **Study tools**: highlights, notes, bookmarks, chapter review, lesson references and Markdown export.
- **Exams and practice**: multiple-choice chapter exams graded on the server, practice sets with instant feedback, and an Exam Builder with a second-teacher review step.
- **Classrooms**: roster, syllabus, announcements, forum, written assignments and a weighted gradebook.
- **Campus**: results roll up from classrooms through departments and colleges to universities.
- **Accounts and roles**: no public registration; the Admin and Teachers create accounts and assign courses.

The installation guide has the full feature list.

## Documentation

| Document | What it covers |
| --- | --- |
| [Installation guide](docs/INSTALLATION.md) | Taking an empty Linux machine to a running copy with courses and exams loaded, plus review notes. |
| [Data model](docs/DATA-MODEL.md) | The logical and physical models of the database: diagrams, entity definitions, every relationship, and a data dictionary of all 34 tables. |

## Built with

- [Next.js](https://nextjs.org) 16 and React 19
- [Prisma](https://www.prisma.io) 7
- PostgreSQL

## Running it

Follow the [installation guide](docs/INSTALLATION.md). Once it is installed, the short version for development is:

```bash
npm install
npx prisma migrate deploy
npx prisma generate
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

## License

The Stilus LMS software is distributed under the [GNU Affero General Public License v3.0](LICENSE).

The textbooks it presents are not part of this software. Each one remains under the license its publisher gave it, and every course in Stilus carries its own license and attribution.
