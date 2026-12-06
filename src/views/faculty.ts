// Faculty view: view-only program totals. Aggregates only; no individual student records.
import { columnBars, hbars } from '../charts';
import { esc, f1 } from '../format';
import { attentionFor, distribution, mean, MIN_GROUP } from '../metrics';
import type { State } from '../state';
import type { Category, Model } from '../types';
import { card, chips, kpiStrip, pageHead } from '../ui';
import { standingBins } from './instructor';

export function faculty(model: Model, s: State): string {
  const programs = [...new Set(model.students.map((st) => st.program))].sort();
  const inScope = (sid: string) => s.facultyProgram === 'all' || model.studentById.get(sid)!.program === s.facultyProgram;
  const rows = model.allResults.filter((r) => inScope(r.enrollment.studentId));
  const studentsN = model.students.filter((st) => inScope(st.id)).length;
  const standings = rows.map((r) => r.standing).filter((v): v is number => v !== null);
  const d = distribution(standings);
  const flagged = rows.filter((r) => attentionFor(r, model.courseStats.get(r.course.id)!).flagged).length;
  const under50 = standings.filter((v) => v < 50).length;

  const programChips = chips([
    { label: 'All programs', attr: 'data-set="facultyProgram:all"', active: s.facultyProgram === 'all' },
    ...programs.map((p) => ({ label: p, attr: `data-set="facultyProgram:${p}"`, active: s.facultyProgram === p })),
  ]);

  const kpis = kpiStrip([
    { value: String(studentsN), label: 'Students', note: s.facultyProgram === 'all' ? `${programs.length} programs` : esc(s.facultyProgram) },
    { value: f1(d.mean), unit: '%', label: 'Mean standing', note: `all ${rows.length.toLocaleString('en-US')} enrollments` },
    { value: f1(d.n ? (under50 / d.n) * 100 : 0), unit: '%', label: 'Under 50%', note: 'of enrollments', tone: under50 ? 'neg' : 'plain' },
    { value: f1(rows.length ? (flagged / rows.length) * 100 : 0), unit: '%', label: 'Attention flag', note: `${flagged} enrollments` },
  ]);

  const allMean = mean(model.allResults.map((r) => r.standing).filter((v): v is number => v !== null));
  const byProgram = card(
    'Mean standing by program',
    hbars(
      programs.map((p) => {
        const v = model.allResults.filter((r) => model.studentById.get(r.enrollment.studentId)!.program === p).map((r) => r.standing).filter((x): x is number => x !== null);
        return { label: p, value: mean(v), tick: allMean, sub: `${model.students.filter((st) => st.program === p).length} students` };
      }),
      { tickName: 'all', flagBelow: false },
    ),
    { sub: 'White tick = mean across all programs.' },
  );

  const byCourse = card(
    'Mean standing by course',
    hbars(
      model.courses.map((c) => {
        const v = rows.filter((r) => r.course.id === c.id).map((r) => r.standing).filter((x): x is number => x !== null);
        const below = v.filter((x) => x < 50).length;
        return { label: c.short, value: mean(v), tick: distribution(v).median, sub: `${f1((below / Math.max(1, v.length)) * 100)}% under 50` };
      }),
      { tickName: 'median', flagBelow: false },
    ),
    { sub: 'Bar = mean, white tick = median, for the programs selected.' },
  );

  const hist = card('Standing distribution', columnBars(standingBins(standings), 'enrollments'), {
    sub: 'All enrollments in scope by current standing.',
  });

  // Assessment balance: class mean per type of work in each course (Phase 3 course × assessment table).
  const cats: Category[] = ['Assignment', 'Quiz', 'Midterm', 'Participation'];
  const cellMean = (cid: string, cat: Category) => {
    const v = rows.filter((r) => r.course.id === cid).flatMap((r) => r.items.filter((i) => i.assessment.category === cat && i.pct !== null).map((i) => i.pct!));
    return v.length >= MIN_GROUP ? mean(v) : null; // small-group rule
  };
  const grid = model.courses.map((c) => ({ c, vals: cats.map((k) => cellMean(c.id, k)) }));
  const flat = grid.flatMap((g) => g.vals).filter((v): v is number => v !== null);
  const lo = Math.min(...flat);
  const hi = Math.max(...flat);
  const shade = (v: number | null) => (v === null ? 'transparent' : `color-mix(in srgb, var(--accent) ${Math.round(15 + ((hi - v) / Math.max(1, hi - lo)) * 60)}%, var(--card))`);
  const load = card(
    'Assessment balance',
    `<div class="table-wrap"><table class="table heat"><thead><tr><th class="left">Course</th>${cats.map((k) => `<th>${k}</th>`).join('')}</tr></thead><tbody>${grid
      .map((g) => `<tr><th scope="row" class="left">${esc(g.c.short)}</th>${g.vals.map((v) => `<td style="background:${shade(v)}">${f1(v)}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></div>`,
    { sub: 'Class mean score by type of work. Deeper red = lower, where students struggle most.' },
  );

  return `${pageHead('Faculty view: program totals', 'View-only. Aggregate statistics; no individual student records.')}
  ${programChips}
  ${kpis}
  <div class="grid-2">${byProgram}${byCourse}</div>
  <div class="grid-2">${hist}${load}</div>`;
}
