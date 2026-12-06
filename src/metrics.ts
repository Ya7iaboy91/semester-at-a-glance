// Core measures from the Phase 1 proposal, Phase 2 grade logic and Phase 3 analysis.
import type {
  Assessment,
  AssessmentCode,
  Category,
  CourseId,
  CourseResult,
  CourseStats,
  Distribution,
  Enrollment,
  Model,
  StudentId,
} from './types';

/** Snapshot date of the dataset (Phase 1 §3). */
export const SNAPSHOT = '2026-11-02';
/** Weekly crunch line in points across five courses (Phase 3 temporal analysis). */
export const CRUNCH_LINE = 75;
/** Benchmarks are hidden for any group smaller than this (Phase 1 §1). */
export const MIN_GROUP = 10;
/** Default target grade for the score-needed calculator (Phase 2 §6). */
export const DEFAULT_TARGET = 70;
/** Attention flag: more than this many points under the course median ... */
export const ATTENTION_GAP = 5;
/** ... and attendance under this percentage (Phase 3 derived measures). */
export const ATTENTION_ATTENDANCE = 80;

/** Phase 3 multiple linear regression (trained on 240 students, test R² 0.60, RMSE 7.56). */
export const PHASE3_MODEL = {
  const: -73.44,
  attendance_pct: 0.23,
  weekly_study_hours: 0.97,
  admission_score_pct: 1.39,
  course: { MATH1101: 0, MATH1120: 3.69, MATH1130: 4.01, MATH1140: 1.95, MATH1150: 6.86 } as Record<string, number>,
  rmse: 7.56,
};

// ---------------------------------------------------------------- statistics

/** Quantile with linear interpolation (same as pandas' default). */
export function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function mean(values: number[]): number {
  if (values.length === 0) return NaN;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

export function distribution(values: number[]): Distribution {
  const s = [...values].sort((a, b) => a - b);
  const m = mean(s);
  const sd = s.length > 1 ? Math.sqrt(s.reduce((acc, v) => acc + (v - m) ** 2, 0) / (s.length - 1)) : 0;
  return {
    n: s.length,
    mean: m,
    median: quantile(s, 0.5),
    q1: quantile(s, 0.25),
    q3: quantile(s, 0.75),
    min: s[0] ?? NaN,
    max: s[s.length - 1] ?? NaN,
    sd,
  };
}

// ---------------------------------------------------------------- per course

/**
 * Current standing = Σ(score% × weight) / Σ(weight of graded work) × 100.
 * Missing scores are excluded from both sums (never counted as zero).
 */
export function standingOf(r: Pick<CourseResult, 'earned' | 'gradedWeight'>): number | null {
  return r.gradedWeight > 0 ? (r.earned / r.gradedWeight) * 100 : null;
}

/**
 * Projected final if the student averages `assumedPct` on the work still to come.
 * Missing work is treated as excused, so the course total is gradedWeight + weightLeft
 * (100 whenever nothing is missing, which gives earned + left × assumed / 100).
 */
export function projectedFinal(r: CourseResult, assumedPct: number): number {
  const total = r.gradedWeight + r.weightLeft;
  if (total <= 0) return 0;
  return ((r.earned + (r.weightLeft * assumedPct) / 100) / total) * 100;
}

/**
 * Score needed on the remaining work to finish on `target`:
 * (target − points earned) / (weight left / 100). Returns null when nothing is left.
 */
export function scoreNeeded(r: CourseResult, target: number): number | null {
  if (r.weightLeft <= 0) return null;
  const total = r.gradedWeight + r.weightLeft;
  const targetPoints = (target * total) / 100;
  return (targetPoints - r.earned) / (r.weightLeft / 100);
}

/** Phase 3 regression estimate of standing for one enrollment (a labelled estimate). */
export function modelEstimate(e: Enrollment, admissionPct: number): number {
  const m = PHASE3_MODEL;
  const v =
    m.const +
    m.attendance_pct * e.attendancePct +
    m.weekly_study_hours * e.studyHours +
    m.admission_score_pct * admissionPct +
    (m.course[e.courseId] ?? 0);
  return Math.max(0, Math.min(100, v));
}

export interface Attention {
  belowMedian: boolean;
  /** Phase 3 attention flag: > 5 under the median and attendance < 80%. */
  flagged: boolean;
  gap: number | null;
  /** Score needed to finish on the default target. */
  needed: number | null;
  /** Show the score-needed hint: the jump needed is large (15+ points over standing) or unreachable. */
  showNeeded: boolean;
}

export function attentionFor(r: CourseResult, stats: CourseStats, target = DEFAULT_TARGET): Attention {
  const gap = r.standing === null ? null : r.standing - stats.standing.median;
  const belowMedian = gap !== null && gap < 0;
  const flagged = gap !== null && gap < -ATTENTION_GAP && r.enrollment.attendancePct < ATTENTION_ATTENDANCE;
  const needed = scoreNeeded(r, target);
  const showNeeded =
    flagged && needed !== null && r.standing !== null && (needed > 100 || needed - r.standing >= 15);
  return { belowMedian, flagged, gap, needed, showNeeded };
}

// ---------------------------------------------------------------- per student

export function studentResults(model: Model, id: StudentId): CourseResult[] {
  const byCourse = model.results.get(id);
  if (!byCourse) return [];
  return model.courses.map((c) => byCourse.get(c.id)).filter((r): r is CourseResult => !!r);
}

/** Overall standing, weighted by course credits (Phase 4 overview card). */
export function overallStanding(results: CourseResult[]): number | null {
  let w = 0;
  let s = 0;
  for (const r of results) {
    if (r.standing === null) continue;
    w += r.course.credits;
    s += r.standing * r.course.credits;
  }
  return w > 0 ? s / w : null;
}

/** Share of the syllabus graded so far, weighted by credits. */
export function gradedShare(results: CourseResult[]): number {
  let w = 0;
  let s = 0;
  for (const r of results) {
    w += r.course.credits;
    s += r.gradedWeight * r.course.credits;
  }
  return w > 0 ? s / w : 0;
}

// ---------------------------------------------------------------- schedule

export function addDays(iso: string, days: number): string {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week (Monday to Sunday) containing the date. */
export function weekStart(iso: string): string {
  const d = new Date(iso + 'T00:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

export interface DueItem {
  assessment: Assessment;
  courseId: CourseId;
  due: string;
}

/** Pending, dated items for the given courses, due from the snapshot up to `days` days later (inclusive). */
export function upcoming(model: Model, courseIds: CourseId[], days: number, from = SNAPSHOT): DueItem[] {
  const until = addDays(from, days);
  const out: DueItem[] = [];
  for (const cid of courseIds) {
    for (const a of model.assessmentsByCourse.get(cid) ?? []) {
      if (a.snapshotStatus !== 'pending' || !a.dueDate) continue;
      if (a.dueDate >= from && a.dueDate <= until) out.push({ assessment: a, courseId: cid, due: a.dueDate });
    }
  }
  return out.sort((x, y) => x.due.localeCompare(y.due) || x.courseId.localeCompare(y.courseId));
}

export interface WeekLoad {
  week: string;
  points: number;
  items: DueItem[];
}

/** Weight due per week (Monday to Sunday) for pending work from the snapshot week on. */
export function weeklyLoad(model: Model, courseIds: CourseId[], from = SNAPSHOT): WeekLoad[] {
  const first = weekStart(from);
  const map = new Map<string, WeekLoad>();
  for (const cid of courseIds) {
    for (const a of model.assessmentsByCourse.get(cid) ?? []) {
      if (a.snapshotStatus !== 'pending' || !a.dueDate) continue;
      const wk = weekStart(a.dueDate);
      if (wk < first) continue;
      const entry = map.get(wk) ?? { week: wk, points: 0, items: [] };
      entry.points += a.weightPct;
      entry.items.push({ assessment: a, courseId: cid, due: a.dueDate });
      map.set(wk, entry);
    }
  }
  return [...map.values()].sort((a, b) => a.week.localeCompare(b.week));
}

// ---------------------------------------------------------------- class stats

export function categoryOf(code: AssessmentCode): Category {
  switch (code) {
    case 'A1':
    case 'A2':
    case 'A3':
      return 'Assignment';
    case 'Q1':
    case 'Q2':
    case 'Q3':
      return 'Quiz';
    case 'MID':
      return 'Midterm';
    case 'FIN':
      return 'Final';
    case 'PART':
      return 'Participation';
  }
}

/** Average percentage per category for one result (graded items only). */
export function categoryAverages(r: CourseResult): Partial<Record<Category, number>> {
  const acc: Partial<Record<Category, number[]>> = {};
  for (const it of r.items) {
    if (it.pct === null) continue;
    (acc[it.assessment.category] ??= []).push(it.pct);
  }
  const out: Partial<Record<Category, number>> = {};
  for (const [k, v] of Object.entries(acc) as [Category, number[]][]) out[k] = mean(v);
  return out;
}

export function buildCourseStats(results: CourseResult[], courseId: CourseId): CourseStats {
  const rs = results.filter((r) => r.course.id === courseId);
  const standings = rs.map((r) => r.standing).filter((v): v is number => v !== null);
  const itemAcc: Partial<Record<AssessmentCode, number[]>> = {};
  const catAcc: Partial<Record<Category, number[]>> = {};
  for (const r of rs) {
    for (const it of r.items) {
      if (it.pct === null) continue;
      (itemAcc[it.assessment.code] ??= []).push(it.pct);
      (catAcc[it.assessment.category] ??= []).push(it.pct);
    }
  }
  const itemMean: Partial<Record<AssessmentCode, number>> = {};
  // Small-group rule: a class figure is shown only when at least MIN_GROUP students are graded on it.
  for (const [k, v] of Object.entries(itemAcc) as [AssessmentCode, number[]][]) if (v.length >= MIN_GROUP) itemMean[k] = mean(v);
  const categoryMean: Partial<Record<Category, number>> = {};
  for (const [k, v] of Object.entries(catAcc) as [Category, number[]][]) if (v.length >= MIN_GROUP) categoryMean[k] = mean(v);
  return {
    courseId,
    standing: distribution(standings.length >= MIN_GROUP ? standings : []),
    itemMean,
    categoryMean,
    attendanceMean: mean(rs.map((r) => r.enrollment.attendancePct)),
  };
}
