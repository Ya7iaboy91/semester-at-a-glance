// Schedule: answers Q6 (what is coming up) with weekly weight bars and a 7/14-day list.
import { dayLabel, dayNum, esc, monthShort, plural, shortDate } from '../format';
import { addDays, CRUNCH_LINE, SNAPSHOT, studentResults, upcoming, weekStart, weeklyLoad } from '../metrics';
import type { State } from '../state';
import type { Model } from '../types';
import { card, chips, pageHead } from '../ui';

export function schedule(model: Model, s: State): string {
  const rs = studentResults(model, s.studentId);
  const cids = rs.map((r) => r.course.id);
  const weeks = weeklyLoad(model, cids);
  const max = Math.max(CRUNCH_LINE + 25, ...weeks.map((w) => w.points));
  const thisWeek = weekStart(SNAPSHOT);

  const bars = weeks
    .map((w) => {
      const over = Math.max(0, w.points - CRUNCH_LINE);
      const base = w.points - over;
      const totalH = (w.points / max) * 100;
      const overH = w.points > 0 ? (over / w.points) * 100 : 0;
      const detail = w.items
        .map((d) => `${model.courseById.get(d.courseId)!.short} ${d.assessment.title} (${d.assessment.weightPct}%, ${shortDate(d.due)})`)
        .join('\n');
      return `<div class="week ${w.week === thisWeek ? 'current' : ''}" title="${esc(`Week of ${shortDate(w.week)}: ${w.points} points\n${detail}`)}">
        <div class="week-plot">
          ${over > 0 ? `<span class="week-over">+${over} over</span>` : ''}
          <span class="week-val">${w.points}</span>
          <div class="week-bar" style="height:${totalH}%">
            ${over > 0 ? `<span class="week-bar-over" style="height:${overH}%"></span>` : ''}
            <span class="week-bar-base" style="height:${100 - overH}%" data-base="${base}"></span>
          </div>
        </div>
        <div class="week-day">${dayNum(w.week)}</div>
        <div class="week-mon">${monthShort(w.week)}</div>
      </div>`;
    })
    .join('');

  const crunchWeeks = weeks.filter((w) => w.points >= CRUNCH_LINE);
  const weekCard = card(
    'Weight due per week',
    `<div class="weeks">${bars}</div>`,
    {
      note: crunchWeeks.length
        ? `Crunch ahead: ${crunchWeeks.map((w) => `week of ${shortDate(w.week)}, ${w.points} points`).join('; ')}`
        : 'No crunch weeks ahead',
      sub: `Syllabus points due each week (Monday to Sunday), added across your five courses. The bright top of a bar is the part above ${CRUNCH_LINE} points, the crunch line from our Phase 3 analysis. Each bar is labelled with its Monday; the shaded one is the snapshot week. Hover a bar to see what is due.`,
    },
  );

  const list = upcoming(model, cids, s.scheduleRange);
  const until = addDays(SNAPSHOT, s.scheduleRange);
  const points = list.reduce((a, b) => a + b.assessment.weightPct, 0);
  const listHtml = list.length
    ? `<ul class="due-list">${list
        .map((d) => {
          const c = model.courseById.get(d.courseId)!;
          return `<li><button class="due-row" data-course="${c.id}" title="Open ${esc(c.name)}"><span class="due-date">${dayLabel(d.due)}</span><span class="due-what"><b>${esc(c.short)}</b> , ${esc(d.assessment.title)}</span><span class="due-w">${d.assessment.weightPct}%</span></button></li>`;
        })
        .join('')}</ul>`
    : `<p class="empty">Nothing is due between ${shortDate(SNAPSHOT)} and ${shortDate(until)}.</p>`;

  const listCard = card(`Next ${s.scheduleRange} days, ${plural(list.length, 'item')}`, listHtml, {
    note: `${points} points due`,
    sub: 'Pending work due from the snapshot (2 Nov) up to 7 or 14 days later. Points are each item’s syllabus weight. Click a row to open its course.',
    right: chips([
      { label: '7 days', attr: 'data-set="scheduleRange:7"', active: s.scheduleRange === 7 },
      { label: '14 days', attr: 'data-set="scheduleRange:14"', active: s.scheduleRange === 14 },
    ]),
  });

  return `${pageHead('Schedule', 'What is still due, and how heavy each week is.')}
  ${weekCard}
  ${listCard}`;
}
