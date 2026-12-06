// Ranks, percentiles and the "didn't know I needed this" insights.
// Everything is computed from the Phase 2 data and the Phase 3 model; nothing is stored.
import {
  mean,
  modelEstimate,
  overallStanding,
  PHASE3_MODEL,
  studentResults,
} from './metrics';
import type { AssessmentCode, CourseId, CourseResult, Model, StudentId } from './types';

export interface Position {
  /** 1 = best. Ties share the better rank. */
  rank: number;
  n: number;
  /** Share of the group scoring below (ties count half), 0–100. */
  percentile: number;
  /** 1 = top quarter … 4 = bottom quarter. */
  quartile: 1 | 2 | 3 | 4;
}

/** Position of `value` in an ascending array. */
export function positionIn(sortedAsc: number[], value: number): Position {
  let below = 0;
  let equal = 0;
  for (const v of sortedAsc) {
    if (v < value - 1e-9) below++;
    else if (Math.abs(v - value) <= 1e-9) equal++;
  }
  const n = sortedAsc.length;
  const above = n - below - equal;
  const percentile = n ? ((below + equal / 2) / n) * 100 : 0;
  const quartile = (percentile >= 75 ? 1 : percentile >= 50 ? 2 : percentile >= 25 ? 3 : 4) as Position['quartile'];
  return { rank: above + 1, n, percentile, quartile };
}

interface Cache {
  overall: Map<StudentId, number>;
  overallSorted: number[];
  courseSorted: Map<CourseId, number[]>;
  itemSorted: Map<string, number[]>; // `${courseId}-${code}`
}

const caches = new WeakMap<Model, Cache>();

function cache(model: Model): Cache {
  let c = caches.get(model);
  if (c) return c;
  const overall = new Map<StudentId, number>();
  for (const s of model.students) {
    const o = overallStanding(studentResults(model, s.id));
    if (o !== null) overall.set(s.id, o);
  }
  const courseSorted = new Map<CourseId, number[]>();
  const itemSorted = new Map<string, number[]>();
  for (const r of model.allResults) {
    if (r.standing !== null) {
      const list = courseSorted.get(r.course.id) ?? [];
      list.push(r.standing);
      courseSorted.set(r.course.id, list);
    }
    for (const it of r.items) {
      if (it.pct === null) continue;
      const key = `${r.course.id}-${it.assessment.code}`;
      const list = itemSorted.get(key) ?? [];
      list.push(it.pct);
      itemSorted.set(key, list);
    }
  }
  for (const l of courseSorted.values()) l.sort((a, b) => a - b);
  for (const l of itemSorted.values()) l.sort((a, b) => a - b);
  c = { overall, overallSorted: [...overall.values()].sort((a, b) => a - b), courseSorted, itemSorted };
  caches.set(model, c);
  return c;
}

export function overallPosition(model: Model, id: StudentId): Position | null {
  const c = cache(model);
  const v = c.overall.get(id);
  return v === undefined ? null : positionIn(c.overallSorted, v);
}

export function coursePosition(model: Model, r: CourseResult): Position | null {
  if (r.standing === null) return null;
  return positionIn(cache(model).courseSorted.get(r.course.id) ?? [], r.standing);
}

export function itemScores(model: Model, courseId: CourseId, code: AssessmentCode): number[] {
  return cache(model).itemSorted.get(`${courseId}-${code}`) ?? [];
}

export function itemPosition(model: Model, courseId: CourseId, code: AssessmentCode, pct: number): Position {
  return positionIn(itemScores(model, courseId, code), pct);
}

/** Ordinal suffix: 1st, 2nd, 3rd, 4th … */
export function ordinal(n: number): string {
  const v = Math.round(n);
  const s = v % 100 >= 11 && v % 100 <= 13 ? 'th' : v % 10 === 1 ? 'st' : v % 10 === 2 ? 'nd' : v % 10 === 3 ? 'rd' : 'th';
  return `${v}${s}`;
}

export function quartileLabel(q: Position['quartile']): string {
  return q === 1 ? 'Top quarter' : q === 2 ? 'Second quarter' : q === 3 ? 'Third quarter' : 'Bottom quarter';
}

// ---------------------------------------------------------------- insights

export interface Insight {
  id: string;
  /** The finding, written as a sentence. */
  title: string;
  /** Big figure shown with the finding. */
  figure: string;
  figureLabel: string;
  detail: string;
  tone: 'good' | 'bad' | 'neutral';
  /** Optional sparkline values (0–100). */
  spark?: { label: string; value: number }[];
  /** Optional diverging bars (points above or below zero). */
  bars?: { label: string; value: number }[];
}

const TIMELINE: { code: AssessmentCode; label: string }[] = [
  { code: 'A1', label: 'A1' },
  { code: 'Q1', label: 'Q1' },
  { code: 'A2', label: 'A2' },
  { code: 'MID', label: 'Mid' },
];

/** Average percentile across courses for each graded item, in the order they were due. */
export function trajectory(model: Model, id: StudentId): { label: string; value: number }[] {
  const rs = studentResults(model, id);
  const out: { label: string; value: number }[] = [];
  for (const t of TIMELINE) {
    const ps: number[] = [];
    for (const r of rs) {
      const it = r.items.find((x) => x.assessment.code === t.code);
      if (it?.pct == null) continue;
      ps.push(itemPosition(model, r.course.id, t.code, it.pct).percentile);
    }
    if (ps.length) out.push({ label: t.label, value: mean(ps) });
  }
  return out;
}

/** Students whose admission score is within ±2.5 points of this student's. */
export function peers(model: Model, id: StudentId): StudentId[] {
  const me = model.studentById.get(id);
  if (!me) return [];
  return model.students.filter((s) => s.id !== id && Math.abs(s.admissionPct - me.admissionPct) <= 2.5).map((s) => s.id);
}

export function studentInsights(model: Model, id: StudentId): Insight[] {
  const rs = studentResults(model, id);
  const me = model.studentById.get(id)!;
  const overall = overallStanding(rs);
  const out: Insight[] = [];

  // 1. Momentum: where you sat on each graded item, as a class percentile.
  const traj = trajectory(model, id);
  if (traj.length >= 3 && overall !== null) {
    const first = traj[0].value;
    const last = traj[traj.length - 1].value;
    const delta = last - first;
    out.push({
      id: 'momentum',
      title:
        Math.abs(delta) < 5
          ? `You have held your place in the class since the first assignment.`
          : delta > 0
            ? `You have climbed ${Math.round(delta)} percentile points since the first assignment.`
            : `You have dropped ${Math.round(-delta)} percentile points since the first assignment.`,
      figure: `${ordinal(first)} → ${ordinal(last)}`,
      figureLabel: 'percentile, A1 to Midterm',
      detail: 'Your average position across five courses on each graded item, in the order they were due.',
      tone: Math.abs(delta) < 5 ? 'neutral' : delta > 0 ? 'good' : 'bad',
      spark: traj,
    });
  }

  // 2. Against expectation: actual vs the Phase 3 regression.
  const gaps = rs
    .filter((r) => r.standing !== null)
    .map((r) => ({ r, est: modelEstimate(r.enrollment, me.admissionPct), gap: r.standing! - modelEstimate(r.enrollment, me.admissionPct) }));
  if (gaps.length) {
    const avgGap = mean(gaps.map((g) => g.gap));
    const worst = [...gaps].sort((a, b) => a.gap - b.gap)[0];
    const best = [...gaps].sort((a, b) => b.gap - a.gap)[0];
    out.push({
      id: 'expectation',
      title:
        Math.abs(avgGap) < 2
          ? 'You are scoring about where your habits and background predict.'
          : avgGap > 0
            ? `You are beating what your habits and background predict by ${avgGap.toFixed(1)} points.`
            : `You are ${(-avgGap).toFixed(1)} points under what your habits and background predict.`,
      figure: `${avgGap >= 0 ? '+' : '−'}${Math.abs(avgGap).toFixed(1)}`,
      figureLabel: 'points vs model, average of 5 courses',
      detail:
        avgGap < 0
          ? `Biggest shortfall: ${worst.r.course.short} (${worst.r.standing!.toFixed(1)} against ${worst.est.toFixed(1)} expected). The model uses attendance, study hours, admission score and course (Phase 3, typical error ±${PHASE3_MODEL.rmse}).`
          : `Strongest: ${best.r.course.short} (${best.r.standing!.toFixed(1)} against ${best.est.toFixed(1)} expected). The model uses attendance, study hours, admission score and course (Phase 3, typical error ±${PHASE3_MODEL.rmse}).`,
      tone: Math.abs(avgGap) < 2 ? 'neutral' : avgGap > 0 ? 'good' : 'bad',
      bars: gaps.map((g) => ({ label: g.r.course.short, value: g.gap })),
    });
  }

  // 3. Cheapest gain: the habit with the biggest modelled payoff.
  const attGaps = rs
    .map((r) => ({ r, short: model.courseStats.get(r.course.id)!.attendanceMean - r.enrollment.attendancePct }))
    .sort((a, b) => b.short - a.short);
  const topAtt = attGaps[0];
  const hours = mean(rs.map((r) => r.enrollment.studyHours));
  const classHours = mean(model.enrollments.map((e) => e.studyHours));
  const attPayoff = topAtt && topAtt.short > 0 ? topAtt.short * PHASE3_MODEL.attendance_pct : 0;
  const hourPayoff = PHASE3_MODEL.weekly_study_hours * 2;
  if (attPayoff >= hourPayoff && topAtt) {
    out.push({
      id: 'lever',
      title: `Your cheapest gain is turning up to ${topAtt.r.course.short}.`,
      figure: `+${attPayoff.toFixed(1)}`,
      figureLabel: `points if attendance matches the class`,
      detail: `Attendance there is ${topAtt.r.enrollment.attendancePct.toFixed(0)}% against a class average of ${(topAtt.r.enrollment.attendancePct + topAtt.short).toFixed(0)}%. Each attendance point is worth about +${PHASE3_MODEL.attendance_pct} in the Phase 3 model.`,
      tone: 'neutral',
    });
  } else {
    out.push({
      id: 'lever',
      title: `Your cheapest gain is two more study hours a week.`,
      figure: `+${hourPayoff.toFixed(1)}`,
      figureLabel: 'points per course, modelled',
      detail: `You log ${hours.toFixed(1)} hours a week per course (class ${classHours.toFixed(1)}). Each extra weekly hour is worth about +${PHASE3_MODEL.weekly_study_hours} in the Phase 3 model, more than any other habit we record.`,
      tone: 'neutral',
    });
  }

  // 4. Peers: students who came in with a similar admission score.
  const ps = peers(model, id);
  if (ps.length >= 10 && overall !== null) {
    const vals = ps.map((p) => overallStanding(studentResults(model, p))).filter((v): v is number => v !== null).sort((a, b) => a - b);
    const pos = positionIn(vals, overall);
    out.push({
      id: 'peers',
      title:
        pos.percentile >= 50
          ? `Among students who started where you did, you are ahead of ${Math.round(pos.percentile)}%.`
          : `Among students who started where you did, ${Math.round(100 - pos.percentile)}% are ahead of you.`,
      figure: `${ordinal(pos.percentile)}`,
      figureLabel: `percentile of ${vals.length} peers`,
      detail: `Peers are the ${vals.length} students whose admission score is within 2.5 points of your ${me.admissionPct.toFixed(1)}. Their median overall standing is ${vals[Math.floor(vals.length / 2)].toFixed(1)}.`,
      tone: pos.percentile >= 50 ? 'good' : 'bad',
    });
  }

  return out;
}
