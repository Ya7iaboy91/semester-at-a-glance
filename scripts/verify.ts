// Checks the dashboard's numbers against the dataset (Phase 1 §1: "the numbers have to match the dataset").
// Run with: npm run verify
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../src/csv';
import { buildModel } from '../src/data';
import {
  attentionFor,
  gradedShare,
  overallStanding,
  scoreNeeded,
  studentResults,
  upcoming,
  weeklyLoad,
} from '../src/metrics';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const read = (f: string) => readFileSync(join(root, f), 'utf8');

const model = buildModel({
  students: read('Students.csv'),
  courses: read('Courses.csv'),
  enrollment: read('Enrollment.csv'),
  assessments: read('Assessments.csv'),
  grades: read('Grades.csv'),
  schedule: read('assessment_schedule.csv'),
});

let failures = 0;
function check(name: string, ok: boolean, detail: string) {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}: ${detail}`);
  if (!ok) failures++;
}
const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

// 1. Counts
check('Counts', model.students.length === 300 && model.allResults.length === 1500 && model.assessments.length === 45,
  `${model.students.length} students, ${model.allResults.length} enrollments, ${model.assessments.length} assessments`);

// 2. Weights sum to 100 per course
const sums = model.courses.map((c) => (model.assessmentsByCourse.get(c.id) ?? []).reduce((a, b) => a + b.weightPct, 0));
check('Weights = 100%', sums.every((s) => s === 100), sums.join(', '));

// 3. Standing matches the raw answer key for all 1,500 rows
const raw = parseCsv(read('raw/student_course_snapshot.csv'));
let maxDiff = 0;
let gwMatch = 0;
for (const row of raw) {
  const r = model.results.get(row.student_id)?.get(row.course_id);
  if (!r || r.standing === null) continue;
  maxDiff = Math.max(maxDiff, Math.abs(r.standing - Number(row.current_standing_pct)));
  if (r.gradedWeight === Number(row.graded_weight_pct)) gwMatch++;
}
check('Standing vs answer key', maxDiff <= 0.006 && gwMatch === 1500, `graded weight matches ${gwMatch}/1500, max diff ${maxDiff.toFixed(4)}`);

// 4. Class stats match the Phase 3 report (mean, median per course)
const phase3: Record<string, [number, number]> = {
  MATH1101: [66.8, 67.4], MATH1120: [71.0, 71.2], MATH1130: [71.2, 72.4], MATH1140: [69.0, 69.2], MATH1150: [73.6, 74.4],
};
for (const [cid, [m, med]] of Object.entries(phase3)) {
  const s = model.courseStats.get(cid)!.standing;
  check(`Phase 3 stats ${cid}`, r1(s.mean) === m && r1(s.median) === med, `mean ${s.mean.toFixed(2)}, median ${s.median.toFixed(2)}`);
}

// 5. Sample student S0014 matches the Phase 4 mockups / Phase 5 screenshots
const s14 = studentResults(model, 'S0014');
const expected = { MATH1101: 59.3, MATH1120: 73.6, MATH1130: 76.2, MATH1140: 62.2, MATH1150: 79.1 } as Record<string, number>;
check('S0014 standings', s14.every((r) => r1(r.standing) === expected[r.course.id]), s14.map((r) => r1(r.standing)).join(', '));
check('S0014 overall 69.4', r1(overallStanding(s14)) === 69.4, String(r1(overallStanding(s14))));
check('S0014 graded 45%', Math.round(gradedShare(s14)) === 45, String(gradedShare(s14)));
const calc = s14.find((r) => r.course.id === 'MATH1101')!;
check('S0014 Calculus I needs 79% for 70', Math.round(scoreNeeded(calc, 70)!) === 79, `${scoreNeeded(calc, 70)!.toFixed(2)} (earned ${calc.earned.toFixed(2)})`);
const att = s14.map((r) => attentionFor(r, model.courseStats.get(r.course.id)!));
check('S0014 need attention = 2', att.filter((a) => a.belowMedian).length === 2, att.map((a) => a.gap?.toFixed(1)).join(', '));

// 6. Deadlines from the snapshot: 2 items (10 pts) in 7 days, 7 items in 14 days
const cids = model.courses.map((c) => c.id);
const d7 = upcoming(model, cids, 7);
const d14 = upcoming(model, cids, 14);
check('Due in 7 days', d7.length === 2 && d7.reduce((a, b) => a + b.assessment.weightPct, 0) === 10, `${d7.length} items`);
check('Due in 14 days', d14.length === 7, `${d14.length} items`);

// 7. Weekly load matches Phase 3 (5, 30, 50, 40, 30, 120)
const wk = weeklyLoad(model, cids).map((w) => w.points);
check('Weekly load', wk.join(',') === '5,30,50,40,30,120', wk.join(', '));

// 8. Attention flag share across all rows (Phase 3: 277 rows, 18.5%)
const flagged = model.allResults.filter((r) => attentionFor(r, model.courseStats.get(r.course.id)!).flagged).length;
check('Attention flags = 277', flagged === 277, `${flagged} rows`);

// 9. Missing never counted as zero
const missing = model.allResults.flatMap((r) => r.items).filter((i) => i.status === 'Missing');
check('Missing scores = 65, none scored', missing.length === 65 && missing.every((i) => i.pct === null), `${missing.length}`);

console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
