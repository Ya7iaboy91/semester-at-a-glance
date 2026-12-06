// My Courses: answers Q3 (trend), Q4 (strengths and gaps) and Q7 (what to do next) for one course.
import { finishChart, hbars, outcomeRange, percentileChart, scoreHistogram, type TimePoint } from '../charts';
import { coursePosition, itemPosition, itemScores, ordinal, quartileLabel } from '../insights';
import { esc, f0, f1, plural, shortDate } from '../format';
import {
  categoryAverages,
  MIN_GROUP,
  modelEstimate,
  PHASE3_MODEL,
  projectedFinal,
  scoreNeeded,
  studentResults,
} from '../metrics';
import type { Scenario, State } from '../state';
import type { Category, CourseResult, Model } from '../types';
import { card, chips, kpiStrip, pageHead } from '../ui';

const SCENARIOS: { id: Scenario; label: string; delta: number }[] = [
  { id: 'same', label: 'Same as now', delta: 0 },
  { id: 'better', label: '5 points better', delta: 5 },
  { id: 'worse', label: '−5 points worse', delta: -5 },
];

const CATEGORY_ORDER: Category[] = ['Assignment', 'Quiz', 'Midterm', 'Participation'];
const CATEGORY_LABEL: Record<Category, string> = {
  Assignment: 'Assignments',
  Quiz: 'Quizzes',
  Midterm: 'Midterm',
  Final: 'Final',
  Participation: 'Participation',
};

/** Cumulative points (scaled to a 100-point course) in due-date order. */
function finishSeries(r: CourseResult, assumed: number, snapshot: string): { earned: TimePoint[]; projection: TimePoint[] } {
  const total = r.gradedWeight + r.weightLeft || 100;
  const scale = 100 / total;
  const dated = r.items.filter((it) => it.assessment.dueDate).sort((a, b) => a.assessment.dueDate!.localeCompare(b.assessment.dueDate!));
  const firstDate = dated[0]?.assessment.dueDate ?? snapshot;
  const start = new Date(firstDate + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - 7);
  const earned: TimePoint[] = [{ date: start.toISOString().slice(0, 10), value: 0 }];
  let acc = 0;
  for (const it of dated) {
    if (it.status !== 'Graded' || it.pct === null) continue;
    acc += ((it.pct * it.assessment.weightPct) / 100) * scale;
    earned.push({ date: it.assessment.dueDate!, value: acc, label: it.assessment.code === 'MID' ? 'Mid' : it.assessment.code });
  }
  // Participation (no due date) is earned continuously: add it at the snapshot.
  for (const it of r.items) {
    if (it.assessment.dueDate || it.status !== 'Graded' || it.pct === null) continue;
    acc += ((it.pct * it.assessment.weightPct) / 100) * scale;
  }
  earned.push({ date: snapshot, value: acc });
  const projection: TimePoint[] = [];
  let p = acc;
  for (const it of dated) {
    if (it.status !== 'Pending') continue;
    p += ((assumed * it.assessment.weightPct) / 100) * scale;
    projection.push({ date: it.assessment.dueDate!, value: p, label: it.assessment.code });
  }
  if (projection.length === 0) projection.push({ date: snapshot, value: acc });
  return { earned, projection };
}

export function courses(model: Model, s: State): string {
  const rs = studentResults(model, s.studentId);
  const r = rs.find((x) => x.course.id === s.courseId) ?? rs[0];
  const stats = model.courseStats.get(r.course.id)!;
  const student = model.studentById.get(s.studentId)!;
  const standing = r.standing ?? 0;
  const below = r.standing !== null && r.standing < stats.standing.median;

  const tabs = chips(
    rs.map((x) => ({ label: x.course.short, attr: `data-course="${x.course.id}"`, active: x.course.id === r.course.id })),
    'chips-lg',
  );

  const total = r.gradedWeight + r.weightLeft;
  const cpos = coursePosition(model, r);
  const kpis = kpiStrip([
    {
      value: f1(r.standing),
      unit: '%',
      label: 'Current standing',
      note: `class median ${f1(stats.standing.median)}`,
      tone: below ? 'neg' : 'plain',
    },
    {
      value: f0(r.gradedWeight),
      unit: '%',
      label: 'Graded coverage',
      note: `${r.gradedCount} of ${r.items.length} assessments${r.missingWeight > 0 ? `, ${f0(r.missingWeight)}% missing (excluded)` : ''}`,
    },
    {
      value: f0(r.weightLeft),
      unit: '%',
      label: 'Still to come',
      note: `${plural(r.pendingCount, 'pending assessment')}`,
    },
    {
      value: cpos ? `#${cpos.rank}` : '—',
      label: 'Rank in course',
      note: cpos ? `of ${cpos.n} · ${quartileLabel(cpos.quartile).toLowerCase()}` : 'not ranked yet',
      tone: cpos && cpos.quartile === 4 ? 'neg' : 'plain',
    },
  ]);

  // Where you could finish
  const scen = SCENARIOS.find((x) => x.id === s.scenario) ?? SCENARIOS[0];
  const assumed = Math.max(0, Math.min(100, standing + scen.delta));
  const finish = projectedFinal(r, assumed);
  const series = finishSeries(r, assumed, model.snapshot);
  const finishCard = card(
    'Where you could finish',
    `<div class="chart-wrap">${finishChart({
      earnedPath: series.earned,
      projection: series.projection,
      goal: s.target,
      finish,
      snapshot: model.snapshot,
    })}</div>`,
    {
      sub: `The solid line is the points you have earned so far, out of 100. The dashed line shows where you end up if you score about ${f0(assumed)}% on everything left. It is a guess, not your real grade.`,
      right: `<div class="scen"><span class="scen-label">On the rest I score:</span>${chips(
        SCENARIOS.map((x) => ({ label: x.label, attr: `data-set="scenario:${x.id}"`, active: x.id === scen.id })),
      )}</div>`,
      cls: 'finish-card',
    },
  );

  // Q4: score by type of work vs class average
  const mine = categoryAverages(r);
  const typeBars = hbars(
    CATEGORY_ORDER.filter((c) => mine[c] !== undefined || stats.categoryMean[c] !== undefined).map((c) => ({
      label: CATEGORY_LABEL[c],
      value: mine[c] ?? null,
      tick: stats.categoryMean[c] ?? null,
    })),
    { tickName: 'class' },
  );
  const weakest = CATEGORY_ORDER.filter((c) => mine[c] !== undefined && stats.categoryMean[c] !== undefined)
    .map((c) => ({ c, gap: mine[c]! - stats.categoryMean[c]! }))
    .sort((a, b) => a.gap - b.gap)[0];
  const typeCard = card('Score by type of work', typeBars, {
    note: weakest
      ? `Biggest gap: ${CATEGORY_LABEL[weakest.c].toLowerCase()}, ${weakest.gap >= 0 ? '+' : '−'}${Math.abs(weakest.gap).toFixed(1)} points`
      : '',
    sub: 'Your average score on each type of work in this course (bar), next to the class average (white tick). Assignments and quizzes are averaged across the graded ones. Red values are below the class.',
  });

  // Q3: trend, as your position in the class on each graded item
  const graded = r.items.filter((it) => it.pct !== null && it.assessment.dueDate);
  const pts = graded.map((it) => ({
    label: it.assessment.code === 'MID' ? 'Midterm' : it.assessment.code,
    value: itemPosition(model, r.course.id, it.assessment.code, it.pct!).percentile,
    score: it.pct!,
  }));
  const historyBody =
    pts.length >= 3
      ? percentileChart(pts)
      : `<p class="empty">The trend appears once 3 assessments are graded (${pts.length} so far).</p>`;
  const move = pts.length >= 2 ? pts[pts.length - 1].value - pts[0].value : 0;
  const historyCard = card('Your place in the class, item by item', historyBody, {
    note:
      pts.length >= 2
        ? `${ordinal(pts[0].value)} → ${ordinal(pts[pts.length - 1].value)} percentile: ${Math.abs(move) < 5 ? 'steady' : move > 0 ? 'climbing' : 'slipping'}`
        : '',
    sub: 'Your percentile on each graded assessment, in the order they were due: the share of the class that scored below you. 50 is the middle of the class; the shaded strips are the top and bottom quarters. Hover a dot for your score.',
  });

  // Drill-down: one assessment against the whole class
  const gradedAll = r.items.filter((it) => it.pct !== null);
  const drill = gradedAll.find((it) => it.assessment.code === s.drillItem) ?? gradedAll.find((it) => it.assessment.code === 'MID') ?? gradedAll[gradedAll.length - 1];
  let drillCard = '';
  if (drill) {
    const scores = itemScores(model, r.course.id, drill.assessment.code);
    const p = itemPosition(model, r.course.id, drill.assessment.code, drill.pct!);
    const ranked = gradedAll
      .map((it) => ({ it, p: itemPosition(model, r.course.id, it.assessment.code, it.pct!).percentile }))
      .sort((a, b) => b.p - a.p);
    const best = ranked[0];
    const weak = ranked[ranked.length - 1];
    const med = scores.length ? scores[Math.floor(scores.length / 2)] : null;
    drillCard = card(
      `${esc(drill.assessment.title)}: #${p.rank} of ${p.n}`,
      `${chips(
        gradedAll.map((it) => ({ label: it.assessment.title.replace(' Exam', ''), attr: `data-set="drillItem:${it.assessment.code}"`, active: it === drill })),
        'chips-sm',
      )}
      <div class="drill">
        <div class="drill-chart">${scores.length >= MIN_GROUP ? scoreHistogram(scores, drill.pct!) : `<p class="empty">The class chart appears when ${MIN_GROUP} or more students have a grade (${scores.length} so far).</p>`}</div>
        <dl class="facts facts-col">
          <div><dt>Your score</dt><dd class="${p.percentile < 50 ? 'neg' : ''}">${f1(drill.pct)}</dd><small>${ordinal(p.percentile)} percentile</small></div>
          <div><dt>Class median</dt><dd>${f1(med)}</dd><small>mean ${f1(stats.itemMean[drill.assessment.code])}</small></div>
          <div><dt>Top score</dt><dd>${f1(scores[scores.length - 1])}</dd><small>${scores.filter((v) => v >= 99.95).length} scored 100</small></div>
        </dl>
      </div>
      <p class="card-note">Best relative result: <b>${esc(best.it.assessment.title)}</b> (${ordinal(best.p)} percentile). Weakest: <b>${esc(weak.it.assessment.title)}</b> (${ordinal(weak.p)}).</p>`,
      { sub: `How all ${p.n} graded scores on this assessment spread out, in 10-point bins. Your bin is bright red. Rank #1 is the top score; percentile is the share of the class below you. Pick another assessment with the chips.` },
    );
  }

  // Q7: score-needed calculator
  const need = scoreNeeded(r, s.target);
  let needText: string;
  let needTone = '';
  if (need === null) needText = 'No work left to grade';
  else if (need > 100) {
    needText = 'Not reachable';
    needTone = 'neg';
  } else if (need <= 0) needText = 'Already there';
  else {
    needText = `${f0(need)}%`;
    needTone = need > standing ? 'neg' : '';
  }
  const formula =
    need === null
      ? ''
      : total === 100
        ? `(${s.target} − ${f1(r.earned)}) / ${(r.weightLeft / 100).toFixed(2)} = ${f1(need)}`
        : `(${s.target} × ${f0(total)}/100 − ${f1(r.earned)}) / ${(r.weightLeft / 100).toFixed(2)} = ${f1(need)} (missing work excluded)`;
  const calcCard = card(
    'Score needed',
    `<div class="calc">
      <label class="calc-target"><span>Target grade</span><b data-out="target">${s.target}</b></label>
      <input type="range" min="50" max="100" step="1" value="${s.target}" data-input="target" aria-label="Target grade" />
      <div class="calc-out"><span class="calc-big ${needTone}">${needText}</span><span class="calc-on">on the remaining ${f0(r.weightLeft)}%</span></div>
      ${outcomeRange({
        floor: (r.earned / (total || 100)) * 100,
        ceiling: ((r.earned + r.weightLeft) / (total || 100)) * 100,
        projected: finish,
        target: s.target,
      })}
      <p class="calc-verdict">${
        need === null
          ? 'The course is fully graded.'
          : need <= 0
            ? `${s.target} is already secured, even with zero on the rest.`
            : need > 100
              ? `${s.target} is out of reach: full marks on the rest gives ${f1(((r.earned + r.weightLeft) / (total || 100)) * 100)}.`
              : `${s.target} is in reach. The red dot is where you are headed at ${f0(assumed)}% on the rest; the white tick is your target.`
      }</p>
    </div>`,
    {
      sub: `Pick a target with the slider; the goal line in the chart above moves with it.<br><br><b>Formula.</b> Score needed = (target − points earned) / (weight left / 100).<br><code>${esc(formula)}</code><br><br><b>The bar</b> runs from your floor (zero on everything left) to your ceiling (full marks). The red dot is your projected finish; the white tick is your target.<br><br>Points earned ${f1(r.earned)} of ${f0(r.gradedWeight)} graded. A simulation, not a grade.`,
    },
  );

  // Context: attendance, study hours and the Phase 3 model estimate
  const est = modelEstimate(r.enrollment, student.admissionPct);
  const contextCard = card(
    'Context',
    `<dl class="facts">
      <div><dt>Attendance</dt><dd class="${r.enrollment.attendancePct < 80 ? 'neg' : ''}">${f1(r.enrollment.attendancePct)}%</dd><small>class ${f1(stats.attendanceMean)}%</small></div>
      <div><dt>Study hours</dt><dd>${f1(r.enrollment.studyHours)}</dd><small>per week</small></div>
      <div><dt>Section</dt><dd>${r.enrollment.section}</dd><small>${esc(r.enrollment.instructorId)}</small></div>
      <div><dt>Model estimate</dt><dd>${f1(est)}</dd><small>± ${PHASE3_MODEL.rmse} typical error</small></div>
    </dl>`,
    {
      sub: `<b>Model estimate</b> comes from the Phase 3 regression: −73.44 + 0.23 × attendance + 0.97 × study hours + 1.39 × admission score + a course term. On unseen students its typical error is ±${PHASE3_MODEL.rmse} points. A labelled estimate, never a promise.`,
    },
  );

  const nextDue = r.items
    .filter((it) => it.status === 'Pending' && it.assessment.dueDate && it.assessment.dueDate >= model.snapshot)
    .sort((a, b) => a.assessment.dueDate!.localeCompare(b.assessment.dueDate!))[0];

  return `${pageHead(
    `My Courses: ${esc(r.course.name)}`,
    '',
  )}
  ${tabs}
  ${kpis}
  ${finishCard}
  <div class="grid-2">${calcCard}${historyCard}</div>
  ${drillCard}
  <div class="grid-2">${typeCard}${contextCard}</div>
  ${nextDue ? `<p class="footnote">Next due: ${esc(nextDue.assessment.title)} on ${shortDate(nextDue.assessment.dueDate!)}, worth ${nextDue.assessment.weightPct}%.</p>` : ''}`;
}
