// Grades: exact marks to look up and sort. A blank score shows as not graded, never as zero.
import { esc, f0, f1, shortDate } from '../format';
import { mean, studentResults } from '../metrics';
import type { State } from '../state';
import type { AssessmentCode, Category, CourseResult, Model } from '../types';
import { card, chips, pageHead, sortHeader } from '../ui';

const GRADED_COLS: { code: AssessmentCode; label: string }[] = [
  { code: 'A1', label: 'Assignment 1' },
  { code: 'Q1', label: 'Quiz 1' },
  { code: 'A2', label: 'Assignment 2' },
  { code: 'MID', label: 'Midterm' },
  { code: 'PART', label: 'Participation' },
];

function cellFor(r: CourseResult, code: AssessmentCode): { v: number | null; status: string } {
  const it = r.items.find((x) => x.assessment.code === code);
  return { v: it?.pct ?? null, status: it?.status ?? 'Pending' };
}

function cmp(a: number | string | null, b: number | string | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1; // blanks last
  if (b === null) return -1;
  return typeof a === 'string' ? a.localeCompare(String(b)) : (a as number) - (b as number);
}

export function grades(model: Model, s: State): string {
  const rs = studentResults(model, s.studentId);

  // ---- summary table (one row per course)
  const key = s.gradesSort.key;
  const dir = s.gradesSort.dir === 'asc' ? 1 : -1;
  const sorted = [...rs].sort((a, b) => {
    const val = (r: CourseResult): number | string | null =>
      key === 'course' ? r.course.id : key === 'graded' ? r.gradedWeight : key === 'standing' ? r.standing : cellFor(r, key as AssessmentCode).v;
    return cmp(val(a), val(b)) * dir || a.course.id.localeCompare(b.course.id);
  });

  const head = `<tr>
    ${sortHeader('Course', 'course', s.gradesSort, 'grades', 'left')}
    ${GRADED_COLS.map((c) => sortHeader(c.label, c.code, s.gradesSort, 'grades')).join('')}
    ${sortHeader('Graded', 'graded', s.gradesSort, 'grades')}
    ${sortHeader('Standing', 'standing', s.gradesSort, 'grades')}
  </tr>`;

  const body = sorted
    .map(
      (r) => `<tr>
      <th scope="row" class="left"><button class="link" data-course="${r.course.id}">${esc(r.course.short)}</button></th>
      ${GRADED_COLS.map((c) => {
        const cell = cellFor(r, c.code);
        return cell.v === null
          ? `<td class="blank" title="${cell.status === 'Missing' ? 'Missing: no score recorded, left out of the standing (not zero)' : 'Not graded yet'}">${cell.status === 'Missing' ? 'missing' : '—'}</td>`
          : `<td>${f1(cell.v)}</td>`;
      }).join('')}
      <td>${f0(r.gradedWeight)}%</td>
      <td class="accent">${f1(r.standing)}</td>
    </tr>`,
    )
    .join('');

  // Class average across all 1,500 enrollments for each column.
  const all = model.allResults;
  const classAvg = (code: AssessmentCode) =>
    mean(all.map((r) => cellFor(r, code).v).filter((v): v is number => v !== null));
  const classStanding = mean(all.map((r) => r.standing).filter((v): v is number => v !== null));
  const foot = `<tr class="class-row">
    <th scope="row" class="left">Class average</th>
    ${GRADED_COLS.map((c) => `<td>${f1(classAvg(c.code))}</td>`).join('')}
    <td></td>
    <td>${f1(classStanding)}</td>
  </tr>`;

  const summary = card(
    '',
    `<div class="table-wrap"><table class="table"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>`,
    { cls: 'table-card' },
  );

  // ---- every assessment (filter by course and category, sort any column)
  const categories: Category[] = ['Assignment', 'Quiz', 'Midterm', 'Final', 'Participation'];
  const rows = rs
    .filter((r) => s.itemsCourse === 'all' || r.course.id === s.itemsCourse)
    .flatMap((r) =>
      r.items
        .filter((it) => s.itemsCategory === 'all' || it.assessment.category === s.itemsCategory)
        .map((it) => ({
          r,
          it,
          classMean: model.courseStats.get(r.course.id)!.itemMean[it.assessment.code] ?? null,
        })),
    );
  const ik = s.itemsSort.key;
  const idir = s.itemsSort.dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const val = (x: (typeof rows)[number]): number | string | null =>
      ik === 'course'
        ? x.r.course.id
        : ik === 'title'
          ? String(x.it.assessment.order).padStart(2, '0')
          : ik === 'due'
            ? x.it.assessment.dueDate
            : ik === 'weight'
              ? x.it.assessment.weightPct
              : ik === 'score'
                ? x.it.pct
                : ik === 'class'
                  ? x.classMean
                  : ik === 'gap'
                    ? x.it.pct === null || x.classMean === null
                      ? null
                      : x.it.pct - x.classMean
                    : x.it.status;
    return cmp(val(a), val(b)) * idir || a.r.course.id.localeCompare(b.r.course.id) || a.it.assessment.order - b.it.assessment.order;
  });

  const itemsHead = `<tr>
    ${sortHeader('Course', 'course', s.itemsSort, 'items', 'left')}
    ${sortHeader('Assessment', 'title', s.itemsSort, 'items', 'left')}
    ${sortHeader('Due', 'due', s.itemsSort, 'items', 'left')}
    ${sortHeader('Weight', 'weight', s.itemsSort, 'items')}
    ${sortHeader('Status', 'status', s.itemsSort, 'items')}
    ${sortHeader('Score', 'score', s.itemsSort, 'items')}
    ${sortHeader('Class avg', 'class', s.itemsSort, 'items')}
    ${sortHeader('Vs class', 'gap', s.itemsSort, 'items')}
  </tr>`;
  const itemsBody = rows
    .map(({ r, it, classMean }) => {
      const gap = it.pct === null || classMean === null ? null : it.pct - classMean;
      return `<tr>
        <td class="left">${esc(r.course.short)}</td>
        <td class="left">${esc(it.assessment.title)}</td>
        <td class="left muted">${it.assessment.dueDate ? shortDate(it.assessment.dueDate) : 'ongoing'}</td>
        <td>${it.assessment.weightPct}%</td>
        <td><span class="status status-${it.status.toLowerCase()}">${it.status}</span></td>
        <td>${it.pct === null ? '<span class="blank">—</span>' : f1(it.pct)}</td>
        <td class="muted">${f1(classMean)}</td>
        <td class="${gap !== null && gap < 0 ? 'neg' : 'muted'}">${gap === null ? '' : (gap >= 0 ? '+' : '−') + Math.abs(gap).toFixed(1)}</td>
      </tr>`;
    })
    .join('');

  const filters = `<div class="filters">
    ${chips([{ label: 'All courses', attr: 'data-set="itemsCourse:all"', active: s.itemsCourse === 'all' }, ...rs.map((r) => ({ label: r.course.short, attr: `data-set="itemsCourse:${r.course.id}"`, active: s.itemsCourse === r.course.id }))])}
    ${chips([{ label: 'All types', attr: 'data-set="itemsCategory:all"', active: s.itemsCategory === 'all' }, ...categories.map((c) => ({ label: c, attr: `data-set="itemsCategory:${c}"`, active: s.itemsCategory === c }))])}
  </div>`;

  const items = card(
    'Every assessment',
    `${filters}<div class="table-wrap"><table class="table table-compact"><thead>${itemsHead}</thead><tbody>${itemsBody || '<tr><td colspan="8" class="empty">No assessments match these filters.</td></tr>'}</tbody></table></div>`,
    { note: `${rows.length} rows`, sub: 'Every assessment in your five courses with its due date, weight and status. Pending work has no score yet; missing work is left out of the standing, never counted as zero. Vs class = your score minus the class average on that item. Filter with the chips; click a column to sort.' },
  );

  return `${pageHead('Grades', 'Your exact marks, as percentages. Click a column to sort. A blank score shows as not graded (—) or missing, never as zero. The last row is the class average across all 1,500 enrollments.')}
  ${summary}
  ${items}`;
}
