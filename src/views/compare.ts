// Compare: answers Q5 (how do I compare with the class). Context for one student, not a ranking.
import { esc, f1 } from '../format';
import { distribution, MIN_GROUP, studentResults } from '../metrics';
import { ordinal, positionIn, quartileLabel } from '../insights';
import type { State } from '../state';
import type { Distribution, Model } from '../types';
import { card, chips, info, pageHead } from '../ui';

export function compare(model: Model, s: State): string {
  const rs = studentResults(model, s.studentId);

  const rows = rs
    .map((r) => {
      let dist: Distribution;
      let groupLabel: string;
      if (s.compareScope === 'section') {
        const peers = model.allResults
          .filter((x) => x.course.id === r.course.id && x.enrollment.section === r.enrollment.section)
          .map((x) => x.standing)
          .filter((v): v is number => v !== null);
        dist = distribution(peers);
        groupLabel = `section ${r.enrollment.section}, n = ${dist.n}`;
      } else {
        dist = model.courseStats.get(r.course.id)!.standing;
        groupLabel = `class, n = ${dist.n}`;
      }
      const hidden = dist.n < MIN_GROUP;
      const below = r.standing !== null && r.standing < dist.median;
      const sortedPeers =
        s.compareScope === 'section'
          ? model.allResults.filter((x) => x.course.id === r.course.id && x.enrollment.section === r.enrollment.section).map((x) => x.standing).filter((v): v is number => v !== null).sort((a, b) => a - b)
          : model.allResults.filter((x) => x.course.id === r.course.id).map((x) => x.standing).filter((v): v is number => v !== null).sort((a, b) => a - b);
      const pos = r.standing === null || hidden ? null : positionIn(sortedPeers, r.standing);
      const band = hidden
        ? `<span class="band-hidden">Hidden: group under ${MIN_GROUP} students</span>`
        : `<span class="band" style="left:${dist.q1}%;width:${dist.q3 - dist.q1}%" title="Middle 50%: ${f1(dist.q1)} to ${f1(dist.q3)}"></span>
           <span class="band-median" style="left:${dist.median}%" title="Median ${f1(dist.median)}"></span>
           ${r.standing === null ? '' : `<span class="band-dot" style="left:${r.standing}%" title="You: ${f1(r.standing)}"></span>`}`;
      return `<div class="band-row">
        <button class="band-label link" data-course="${r.course.id}" title="${esc(groupLabel)}">${esc(r.course.short)}</button>
        <div class="band-track">${band}</div>
        <div class="band-val ${below ? 'neg' : ''}">${f1(r.standing)}</div>
      </div>
      <div class="band-meta">${pos ? `<b class="${pos.quartile === 4 ? 'neg' : ''}">#${pos.rank} of ${pos.n} · ${ordinal(pos.percentile)} percentile</b>` : 'Hidden'}${info(`${esc(r.course.name)}: ${esc(groupLabel)}.<br>Median ${hidden ? '—' : f1(dist.median)}, middle 50% ${hidden ? '—' : `${f1(dist.q1)} to ${f1(dist.q3)}`}.${pos ? `<br>You: ${f1(r.standing)}, ${quartileLabel(pos.quartile).toLowerCase()}.` : ''}`, `Details for ${r.course.short}`)}</div>`;
    })
    .join('');

  const sectionSizes = rs.map(
    (r) => model.allResults.filter((x) => x.course.id === r.course.id && x.enrollment.section === r.enrollment.section).length,
  );
  const scope = chips([
    { label: `Whole class (${model.students.length})`, attr: 'data-set="compareScope:class"', active: s.compareScope === 'class' },
    { label: 'My section', attr: 'data-set="compareScope:section"', active: s.compareScope === 'section' },
  ]);

  const body = `<div class="bands">${rows}</div>
    <div class="scale"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
`;

  return `${pageHead(
    'Compare with the class',
    `Where you sit in each course, by rank and percentile.<br><br><b>Red dot</b> = you. <b>White line</b> = class median. <b>Soft red band</b> = middle 50% (Q1 to Q3).<br><br>Hidden for any group under ${MIN_GROUP} students (the class has ${model.students.length}; your sections have ${Math.min(...sectionSizes)} to ${Math.max(...sectionSizes)}).`,
  )}
  ${card('', body, { right: scope, cls: 'compare-card' })}`;
}
