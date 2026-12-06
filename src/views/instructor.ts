// Instructor view: view-only section totals. No names and no individual grades.
import { columnBars, hbars } from '../charts';
import { esc, f0, f1, shortDate } from '../format';
import { attentionFor, distribution, MIN_GROUP, weeklyLoad } from '../metrics';
import type { State } from '../state';
import type { AssessmentCode, Model } from '../types';
import { card, chips, instructorFor, kpiStrip, pageHead } from '../ui';

const LABELS: Partial<Record<AssessmentCode, string>> = {
  A1: 'Assignment 1',
  Q1: 'Quiz 1',
  A2: 'Assignment 2',
  MID: 'Midterm',
  PART: 'Participation',
};

export function standingBins(values: number[]): { label: string; count: number; highlight?: boolean }[] {
  const edges: [string, number, number][] = [
    ['<50', 0, 50],
    ['50–59', 50, 60],
    ['60–69', 60, 70],
    ['70–79', 70, 80],
    ['80–89', 80, 90],
    ['90+', 90, 100.0001],
  ];
  return edges.map(([label, lo, hi]) => ({ label, count: values.filter((v) => v >= lo && v < hi).length, highlight: lo === 0 }));
}

export function instructor(model: Model, s: State): string {
  const course = model.courseById.get(s.instCourse)!;
  const sections = [...new Set(model.enrollments.filter((e) => e.courseId === course.id).map((e) => e.section))].sort((a, b) => a - b);
  const sec = model.allResults.filter((r) => r.course.id === course.id && r.enrollment.section === s.instSection);
  const courseAll = model.allResults.filter((r) => r.course.id === course.id);
  const stats = model.courseStats.get(course.id)!;
  const standings = sec.map((r) => r.standing).filter((v): v is number => v !== null);
  const d = distribution(standings);
  const hidden = d.n < MIN_GROUP;
  const under50 = standings.filter((v) => v < 50).length;
  const flagged = sec.filter((r) => attentionFor(r, stats).flagged).length;
  const missing = sec.reduce((a, r) => a + r.items.filter((i) => i.status === 'Missing').length, 0);

  const courseChips = chips(
    model.courses.map((c) => ({ label: c.short, attr: `data-inst-course="${c.id}"`, active: c.id === course.id })),
    'chips-lg',
  );
  const sectionChips = chips(
    sections.map((n) => ({ label: `Section ${n}`, attr: `data-inst-section="${n}"`, active: n === s.instSection })),
  );

  const kpis = kpiStrip([
    { value: String(d.n), label: 'Students', note: `in section ${s.instSection} (${esc(instructorFor(model, course.id, s.instSection))})` },
    { value: hidden ? '—' : f1(d.mean), unit: hidden ? '' : '%', label: 'Section mean', note: `course mean ${f1(stats.standing.mean)}` },
    { value: hidden ? '—' : f1(d.median), unit: hidden ? '' : '%', label: 'Median', note: `middle 50% ${f1(d.q1)}–${f1(d.q3)}` },
    {
      value: f0(d.n ? (under50 / d.n) * 100 : 0),
      unit: '%',
      label: 'Under 50%',
      note: `${flagged} with the attention flag`,
      tone: under50 > 0 ? 'neg' : 'plain',
    },
  ]);

  const codes: AssessmentCode[] = ['A1', 'Q1', 'A2', 'MID', 'PART'];
  const itemMean = (rs: typeof sec, code: AssessmentCode) => {
    const v = rs.flatMap((r) => r.items.filter((i) => i.assessment.code === code && i.pct !== null).map((i) => i.pct!));
    return v.length >= MIN_GROUP ? v.reduce((a, b) => a + b, 0) / v.length : null; // small-group rule
  };
  const perItem = card(
    'Average score per assessment',
    hbars(
      codes.map((c) => ({ label: LABELS[c]!, value: itemMean(sec, c), tick: itemMean(courseAll, c) })),
      { tickName: 'course', flagBelow: false },
    ),
    { sub: 'Section average; the white tick is the course average across all sections.' },
  );

  const hist = card('Standing distribution', hidden ? `<p class="empty">Hidden: fewer than ${MIN_GROUP} graded students in this section.</p>` : columnBars(standingBins(standings)), {
    sub: `Students in this section by current standing. ${missing} missing score${missing === 1 ? '' : 's'} left out of the standing.`,
  });

  const attAvg = sec.reduce((a, r) => a + r.enrollment.attendancePct, 0) / Math.max(1, sec.length);
  const lowAtt = sec.filter((r) => r.enrollment.attendancePct < 80).length;
  const studyAvg = sec.reduce((a, r) => a + r.enrollment.studyHours, 0) / Math.max(1, sec.length);
  const weeks = weeklyLoad(model, [course.id]);
  const nextItems = weeks.flatMap((w) => w.items).slice(0, 4);
  const engagement = card(
    'Engagement and what is next',
    `<dl class="facts">
      <div><dt>Attendance</dt><dd>${f1(attAvg)}%</dd><small>course ${f1(stats.attendanceMean)}%</small></div>
      <div><dt>Under 80%</dt><dd class="${lowAtt ? 'neg' : ''}">${lowAtt}</dd><small>students</small></div>
      <div><dt>Study hours</dt><dd>${f1(studyAvg)}</dd><small>per week</small></div>
      <div><dt>Flagged</dt><dd class="${flagged ? 'neg' : ''}">${flagged}</dd><small>> 5 under median, attendance < 80%</small></div>
    </dl>
    <ul class="due-list compact">${nextItems
      .map((i) => `<li><span class="due-date">${shortDate(i.due)}</span><span class="due-what">${esc(i.assessment.title)}</span><span class="due-w">${i.assessment.weightPct}%</span></li>`)
      .join('')}</ul>`,
  );

  // View as student: the section roster, weakest first, with flags.
  const roster = card(
    `Students in this section (${sec.length})`,
    `<div class="table-wrap"><table class="table table-compact">
      <thead><tr><th class="left">Student</th><th class="left">Program</th><th>Standing</th><th>Vs median</th><th>Attendance</th><th>Graded</th><th></th></tr></thead>
      <tbody>${[...sec]
        .sort((a, b) => (a.standing ?? -1) - (b.standing ?? -1))
        .map((r) => {
          const a = attentionFor(r, stats);
          const prog = model.studentById.get(r.enrollment.studentId)?.program ?? '';
          return `<tr>
            <th scope="row" class="left">${esc(r.enrollment.studentId)}${a.flagged ? ' <span class="flag">flag</span>' : ''}</th>
            <td class="left muted">${esc(prog)}</td>
            <td class="${a.belowMedian ? 'neg' : ''}">${f1(r.standing)}</td>
            <td class="muted">${a.gap === null ? '—' : (a.gap >= 0 ? '+' : '−') + Math.abs(a.gap).toFixed(1)}</td>
            <td class="${r.enrollment.attendancePct < 80 ? 'neg' : 'muted'}">${f0(r.enrollment.attendancePct)}%</td>
            <td class="muted">${f0(r.gradedWeight)}%</td>
            <td><button class="chip chip-xs" data-viewas="${esc(r.enrollment.studentId)}">View as student</button></td>
          </tr>`;
        })
        .join('')}</tbody></table></div>`,
    { sub: 'Weakest first. Flag = more than 5 points under the course median with attendance under 80%. View as student opens their dashboard read-only.' },
  );

  return `${pageHead(
    `Instructor view: ${esc(course.id)}, Section ${s.instSection}`,
    'View-only. Section totals first; open any student to see exactly what they see.',
  )}
  ${courseChips}
  ${sectionChips}
  ${kpis}
  <div class="grid-2">${perItem}${hist}</div>
  ${engagement}
  ${roster}`;
}
