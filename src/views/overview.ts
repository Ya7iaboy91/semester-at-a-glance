// Overview: answers Q1 (how am I doing), Q2 (which courses need attention) and Q6 (what is coming up).
import { COURSE_COLORS, divergingBars, radialStanding, sparkline } from '../charts';
import { coursePosition, ordinal, overallPosition, studentInsights } from '../insights';
import { dayLabel, esc, f0, f1, longDate, signed } from '../format';
import {
  ATTENTION_ATTENDANCE,
  ATTENTION_GAP,
  attentionFor,
  gradedShare,
  overallStanding,
  studentResults,
  upcoming,
} from '../metrics';
import type { State } from '../state';
import type { Model } from '../types';
import { card, chips, kpiStrip, pageHead, titled } from '../ui';

export function overview(model: Model, s: State): string {
  const rs = studentResults(model, s.studentId);
  const student = model.studentById.get(s.studentId)!;
  const cids = rs.map((r) => r.course.id);
  const due7 = upcoming(model, cids, 7);
  const dueRange = upcoming(model, cids, s.overviewRange);
  const att = rs.map((r) => ({ r, a: attentionFor(r, model.courseStats.get(r.course.id)!, s.target) }));
  const below = att.filter((x) => x.a.belowMedian).length;
  const overall = overallStanding(rs);
  const graded = gradedShare(rs);
  const missingAny = rs.some((r) => r.missingWeight > 0);
  const pos = overallPosition(model, s.studentId);

  const kpis = kpiStrip([
    {
      value: f0(graded),
      unit: '%',
      label: 'Graded',
      note: missingAny ? 'of the syllabus (missing work excluded)' : 'of the syllabus',
    },
    {
      value: pos ? `#${pos.rank}` : '—',
      label: 'Class rank',
      note: pos ? `of ${pos.n} overall, ahead of ${Math.round(pos.percentile)}%` : 'not ranked yet',
    },
    {
      value: String(due7.length),
      label: 'Due in 7 days',
      note: `${due7.reduce((a, b) => a + b.assessment.weightPct, 0)} points`,
    },
    {
      value: String(below),
      label: 'Need attention',
      note: `${below} of ${rs.length} below the class median`,
      tone: below > 0 ? 'neg' : 'plain',
    },
  ]);

  const rings = rs.map((r, i) => ({
    label: r.course.short,
    value: r.standing,
    median: model.courseStats.get(r.course.id)!.standing.median,
    color: COURSE_COLORS[i % COURSE_COLORS.length],
  }));

  const list = att
    .map(({ r, a }, i) => {
      const notes: string[] = [];
      if (a.flagged) {
        notes.push(`attendance ${f0(r.enrollment.attendancePct)}%`);
        if (a.showNeeded && a.needed !== null) {
          notes.push(
            a.needed > 100
              ? `${s.target} is not reachable on the rest`
              : `Needs ${f0(a.needed)}% on the rest to finish on ${s.target}`,
          );
        }
      }
      const note = notes.length ? `<span class="row-note">Needs attention: ${esc(notes.join('. '))}.</span>` : '';
      const cp = coursePosition(model, r);
      const gap = a.gap === null ? '' : `<span class="vs ${a.gap < 0 ? 'neg' : ''}">${signed(a.gap)} vs median${cp ? `<small>${ordinal(cp.percentile)} percentile</small>` : ''}</span>`;
      return `<li><button class="standing-row" data-course="${r.course.id}" title="Open ${esc(r.course.name)}">
        <span class="dot" style="background:${COURSE_COLORS[i % COURSE_COLORS.length]}"></span>
        <span class="standing-name">${esc(r.course.short)}${note}</span>
        ${gap}
        <span class="standing-val">${f1(r.standing)}</span>
      </button></li>`;
    })
    .join('');

  const standingCard = `<section class="card standing-card">
    <div class="standing-chart">${radialStanding(rings, overall, 'overall standing')}</div>
    <div class="standing-side">
      ${titled('h2', 'Standing per course', `<b>How to read it.</b> Each arc is one course, drawn out of 100, brightest on the outside. The white tick is the class median. The number under "vs median" is your percentile in that course.<br><br><b>Red notes</b> mark courses more than ${ATTENTION_GAP} points under the median with attendance below ${ATTENTION_ATTENDANCE}% (the Phase 3 attention flag). Click a course to open it.`)}
      <ul class="standing-list">${list}</ul>
    </div>
  </section>`;

  const points = dueRange.reduce((a, b) => a + b.assessment.weightPct, 0);
  const dueList = dueRange.length
    ? `<ul class="due-list">${dueRange
        .map((d) => {
          const c = model.courseById.get(d.courseId)!;
          return `<li><button class="due-row" data-course="${c.id}"><span class="due-date">${dayLabel(d.due)}</span><span class="due-what"><b>${esc(c.short)}</b> , ${esc(d.assessment.title)}</span><span class="due-w">${d.assessment.weightPct}%</span></button></li>`;
        })
        .join('')}</ul>`
    : '<p class="empty">Nothing is due in this window.</p>';

  const upcomingCard = card(`Next ${s.overviewRange} days, ${dueRange.length} item${dueRange.length === 1 ? '' : 's'}`, dueList, {
    note: `${points} points due across ${new Set(dueRange.map((d) => d.courseId)).size} courses`,
    sub: 'Pending work with a due date, counted from the snapshot (2 Nov). Points are the syllabus weight of each item. Click a row to open its course.',
    right: chips([
      { label: '7 days', attr: 'data-set="overviewRange:7"', active: s.overviewRange === 7 },
      { label: '14 days', attr: 'data-set="overviewRange:14"', active: s.overviewRange === 14 },
    ]),
  });

  const insights = studentInsights(model, s.studentId);
  const insightCards = `<section class="insights" aria-label="What stands out">${insights
    .map(
      (i) => `<article class="card insight insight-${i.tone}">
        ${titled('h2', esc(i.title), esc(i.detail))}
        <div class="insight-fig"><b>${esc(i.figure)}</b><span>${esc(i.figureLabel)}</span></div>
        ${i.spark ? sparkline(i.spark, i.tone) : ''}${i.bars ? divergingBars(i.bars) : ''}
      </article>`,
    )
    .join('')}</section>`;

  return `${pageHead(
    'Overview',
    'Where you stand in five courses, from graded work only. Missing work is left out, never counted as zero. Nothing here is an official grade.',
    `<span class="snapshot">${esc(student.program)} · Snapshot ${longDate(model.snapshot)}</span>`,
  )}
  ${kpis}
  ${standingCard}
  ${titled('h2', 'What stands out', 'Four findings worked out from your grades, attendance and study hours, compared with the class and with the Phase 3 model. Hover the icon on each card for how it was worked out.').replace('class="titled"', 'class="titled section-title"')}
  ${insightCards}
  ${upcomingCard}`;
}
