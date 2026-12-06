# Semester at a Glance: Phase 5 dashboard

AMS 1910: Introduction to Data Science (Fall 2026), Group 2.
A student academic performance dashboard for five math courses, built in TypeScript (Vite, no UI framework, no chart library). It works for all 300 students in the dataset, and it has view-only Instructor and Faculty pages.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173
npm run verify         # checks the numbers against the dataset (18 checks)
npm run build          # static site in dist/
npm run build:single   # one self-contained file in dist-single/index.html (data included)
```

To open a specific student, use the picker in the top-right corner (press `/`), or a link such as `#/overview/S0120` or `#/courses/S0120/MATH1140`.

## Sign in

The app opens on a demo sign-in page. Enter a student ID (`S0014`, `14` and `s14` all work), pick a sample student, or open the Instructor or Faculty view. No password is asked for or stored; the last ID is remembered on this device only. You can sign out from the menu in the top-right corner.

## Info icons

Every page and card title has a circled **i**. Explanations, legends and formulas live in its tooltip, which opens on hover, on keyboard focus (Tab) and on tap, and closes with Esc, scrolling or a tap elsewhere. Titles, key numbers and short findings stay visible.

## Pages

| Page | Answers | What's on it |
|---|---|---|
| Overview | Q1, Q2, Q6 | Graded %, **class rank**, items due in 7 days and the need-attention count; the standing arcs with median ticks, per-course percentiles and attention notes; **What stands out** (momentum in class percentile since A1, actual vs the Phase 3 model per course, your cheapest gain, and how you rank among students who came in with a similar admission score); and the next 7/14 days |
| My Courses | Q3, Q4, Q7 | Standing, coverage, work still to come and **rank in the course**; the finish projection (same, +5, −5); the score-needed calculator with the **floor/ceiling range** (already secured or not reachable); **your percentile on each item**; an **assessment drill-down** (class histogram, your rank, median, top score, your best and weakest item); score by type of work; and context (attendance, study hours, model estimate) |
| Grades | Lookup | A sortable summary table with the class average row, and every assessment, filterable by course and type |
| Schedule | Q6 | Weight due per week with the 75-point crunch line, and the 7/14-day deadline list |
| Compare | Q5 | Q1–Q3 band, median and student dot, with rank, percentile and quartile, for the whole class or your own section. Hidden for groups under 10 |
| Instructor | Section totals | KPIs, average score per assessment against the course, the standing distribution, engagement and what's coming up, plus the **section roster** (weakest first, flagged) with **View as student**, which opens that student's pages read-only with a banner and a Back button (`#/overview/S0249/from/MATH1140/2`) |
| Faculty | Program totals | KPIs, a program filter, mean standing by program and by course, the distribution, and an **assessment balance** heat table |

## Data and rules

- `data/*.csv` are the Phase 2 cleaned tables. `data/assessment_schedule.csv` is the Phase 3/4 schedule: it has the per-course due dates and the 30% Final Exam that replaced the Final Project. `data/raw/` is the answer key `verify` uses.
- **Standing** = Σ(score% × weight) / Σ(graded weight) × 100. Missing scores are left out, never counted as zero.
- **Overall** = the credit-weighted mean of the course standings.
- **Score needed** = (target − points earned) / (weight left / 100). It shows "Not reachable" above 100.
- **Need attention** means below the course median. The **attention flag** means more than 5 points under the median *and* attendance under 80%; it covers 277 rows (18.5%), matching Phase 3.
- **Small groups**: any class or section figure (median, band, item average, histogram, heat cell) is hidden when fewer than 10 students are graded on it.
- **Crunch line**: 75 points in one Monday–Sunday week. The snapshot date is 2 Nov 2026.

## Code layout

```
src/types.ts     data model
src/csv.ts       CSV parser
src/data.ts      builds the model from the CSVs (joins Phase 2 tables with the schedule)
src/metrics.ts   every formula (standing, projections, score needed, flags, schedule, stats)
src/insights.ts  ranks, percentiles, peers and the What stands out findings
src/charts.ts    SVG/HTML charts
src/state.ts     state and hash routing
src/ui.ts        header, student/role picker, KPI strip, cards
src/views/*.ts   one file per page (including login.ts)
scripts/verify.ts  number checks against the dataset and the Phase 3/4 figures
```
