// Shared layout pieces: header with pill nav, the student / role picker, KPI strip, cards, chips.
import { badge, esc, f1 } from './format';
import { attentionFor, overallStanding, studentResults } from './metrics';
import { roleOf, STUDENT_PAGES, type State } from './state';
import type { Model } from './types';

export function header(model: Model, s: State): string {
  const role = roleOf(s.page);
  const nav =
    role === 'student'
      ? STUDENT_PAGES.map(
          (p) => `<button class="nav-item ${s.page === p.id ? 'active' : ''}" data-go="${p.id}" ${s.page === p.id ? 'aria-current="page"' : ''}>${p.label}</button>`,
        ).join('')
      : role === 'instructor'
        ? `<button class="nav-item active" aria-current="page">Section totals</button>`
        : `<button class="nav-item active" aria-current="page">Program totals</button>`;

  const who =
    role === 'student'
      ? { badge: badge(s.studentId), label: `Student ${s.studentId}` }
      : role === 'instructor'
        ? { badge: 'IN', label: `Instructor ${instructorFor(model, s.instCourse, s.instSection)}` }
        : { badge: 'FA', label: 'Faculty' };

  const banner =
    role === 'student' && s.viewFrom
      ? `<div class="viewas" role="status"><span><b>Viewing as ${esc(s.studentId)}.</b> Read only. This is exactly what the student sees.</span><button class="viewas-exit" data-action="exit-viewas">Back to ${esc(s.viewFrom.course)}, Section ${s.viewFrom.section}</button></div>`
      : '';
  return `${banner}<header class="topbar">
    <a class="brand" href="#/overview/${esc(s.studentId)}" data-go="overview"><span class="brand-mark">S</span><span class="brand-name">Semester at a Glance</span></a>
    <nav class="nav" aria-label="Pages">${nav}</nav>
    <div class="who-wrap">
      <button class="who" data-action="toggle-picker" aria-haspopup="dialog" aria-expanded="${s.pickerOpen}">
        <span class="who-badge">${esc(who.badge)}</span><span class="who-label">${esc(who.label)}</span><span class="who-caret" aria-hidden="true">▾</span>
      </button>
      ${s.pickerOpen ? picker(model, s) : ''}
    </div>
  </header>`;
}

export function instructorFor(model: Model, courseId: string, section: number): string {
  const e = model.enrollments.find((x) => x.courseId === courseId && x.section === section);
  return e ? e.instructorId : '';
}

function picker(model: Model, s: State): string {
  const role = roleOf(s.page);
  const q = s.pickerQuery.trim().toLowerCase();
  const rows = model.students
    .map((st) => {
      const rs = studentResults(model, st.id);
      const overall = overallStanding(rs);
      const flags = rs.filter((r) => attentionFor(r, model.courseStats.get(r.course.id)!).flagged).length;
      return { st, overall, flags };
    })
    .filter(
      (r) =>
        (q === '' || r.st.id.toLowerCase().includes(q) || r.st.program.toLowerCase().includes(q)) &&
        (s.pickerFilter === 'all' || r.flags > 0),
    );

  const list = rows
    .map(
      (r) => `<li><button class="pick ${r.st.id === s.studentId && role === 'student' ? 'current' : ''}" data-pick="${r.st.id}">
        <span class="pick-badge">${esc(badge(r.st.id))}</span>
        <span class="pick-main"><b>${esc(r.st.id)}</b><small>${esc(r.st.program)}</small></span>
        ${r.flags > 0 ? `<span class="pick-flag" title="Courses with the attention flag">${r.flags} flag${r.flags > 1 ? 's' : ''}</span>` : ''}
        <span class="pick-val">${f1(r.overall)}</span>
      </button></li>`,
    )
    .join('');

  return `<div class="picker" role="dialog" aria-label="Choose a student or view">
    <div class="seg seg-full" role="tablist" aria-label="View as">
      <button class="seg-btn ${role === 'student' ? 'active' : ''}" data-role="student">Student</button>
      <button class="seg-btn ${role === 'instructor' ? 'active' : ''}" data-role="instructor">Instructor</button>
      <button class="seg-btn ${role === 'faculty' ? 'active' : ''}" data-role="faculty">Faculty</button>
    </div>
    <input class="picker-search" type="search" placeholder="Search ${model.students.length} students by ID or program" value="${esc(s.pickerQuery)}" data-input="picker-query" autocomplete="off" spellcheck="false" />
    <div class="picker-meta">
      <span>${rows.length} of ${model.students.length} students · overall standing</span>
      <span class="chips chips-sm">
        <button class="chip ${s.pickerFilter === 'all' ? 'active' : ''}" data-set="pickerFilter:all">All</button>
        <button class="chip ${s.pickerFilter === 'attention' ? 'active' : ''}" data-set="pickerFilter:attention">Flagged</button>
      </span>
    </div>
    <ul class="picker-list">${list || '<li class="empty">No student matches that search.</li>'}</ul>
    <button class="picker-out" data-action="sign-out">Sign out</button>
  </div>`;
}

let tipSeq = 0;

/**
 * Circled "i" button with a tooltip holding the explanation. Opens on hover, keyboard focus and tap;
 * main.ts positions it inside the viewport. `html` is trusted markup built by the views.
 */
export function info(html: string, label = 'How to read this'): string {
  if (!html) return '';
  const id = `tip-${++tipSeq}`;
  return `<span class="info-wrap"><button type="button" class="info" aria-label="${esc(label)}" aria-describedby="${id}" aria-expanded="false"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M10 9v5"/><circle cx="10" cy="6.2" r=".6" class="info-dot"/></svg></button><span class="tip" role="tooltip" id="${id}">${html}</span></span>`;
}

/** Title with its explanation behind an info icon. */
export function titled(tag: 'h1' | 'h2', title: string, infoHtml = ''): string {
  return `<${tag} class="titled">${title}${info(infoHtml)}</${tag}>`;
}

export function pageHead(title: string, infoHtml: string, right = ''): string {
  return `<div class="page-head"><div>${titled('h1', title, infoHtml)}</div>${right}</div>`;
}

export interface Kpi {
  value: string;
  unit?: string;
  label: string;
  note: string;
  tone?: 'neg' | 'plain';
}

export function kpiStrip(items: Kpi[]): string {
  return `<section class="card kpis kpis-${items.length}">${items
    .map(
      (k) => `<div class="kpi"><div class="kpi-val ${k.tone === 'neg' ? 'neg' : ''}">${k.value}${k.unit ? `<span class="kpi-unit">${k.unit}</span>` : ''}</div><div class="kpi-label">${k.label}</div><div class="kpi-note">${k.note}</div></div>`,
    )
    .join('')}</section>`;
}

export function chips(items: { label: string; attr: string; active: boolean }[], cls = ''): string {
  return `<div class="chips ${cls}">${items
    .map((c) => `<button class="chip ${c.active ? 'active' : ''}" ${c.attr}>${esc(c.label)}</button>`)
    .join('')}</div>`;
}

/**
 * A card. `sub` is the explanation and goes behind the title's info icon;
 * `note` is a short visible line for key numbers.
 */
export function card(title: string, body: string, opts: { sub?: string; note?: string; right?: string; cls?: string } = {}): string {
  const head = title ? titled('h2', title, opts.sub) : opts.sub ? `<span class="head-info">${info(opts.sub)}</span>` : '';
  return `<section class="card ${opts.cls ?? ''}">
    ${head || opts.right ? `<div class="card-head"><div>${head}${opts.note ? `<p class="card-note">${opts.note}</p>` : ''}</div>${opts.right ?? ''}</div>` : ''}
    ${body}
  </section>`;
}

export function sortHeader(label: string, key: string, current: { key: string; dir: string }, action: string, cls = ''): string {
  const active = current.key === key;
  const arrow = active ? (current.dir === 'asc' ? '▲' : '▼') : '';
  return `<th class="${cls} ${active ? 'sorted' : ''}" aria-sort="${active ? (current.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button data-sort="${action}:${key}">${esc(label)}<span class="arrow">${arrow}</span></button></th>`;
}
