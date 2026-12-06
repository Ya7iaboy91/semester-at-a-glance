import './styles.css';
import { loadModel } from './load';
import { initialState, readHash, roleOf, toHash, type Page, type State } from './state';
import { header } from './ui';
import { compare } from './views/compare';
import { courses } from './views/courses';
import { faculty } from './views/faculty';
import { grades } from './views/grades';
import { instructor } from './views/instructor';
import { login } from './views/login';
import { overview } from './views/overview';
import { schedule } from './views/schedule';
import type { Model } from './types';

const DEFAULT_STUDENT = 'S0014'; // sample student used in the Phase 4 mockups

const model: Model = loadModel();
const valid = {
  student: (id: string) => model.studentById.has(id),
  course: (id: string) => model.courseById.has(id),
  section: (c: string, n: number) => model.enrollments.some((e) => e.courseId === c && e.section === n),
};

const SESSION_KEY = 'saag.session';
function savedStudent(): string | null {
  try {
    const v = localStorage.getItem(SESSION_KEY);
    return v && model.studentById.has(v) ? v : null;
  } catch {
    return null;
  }
}
function saveSession(id: string | null) {
  try {
    if (id) localStorage.setItem(SESSION_KEY, id);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable: the session simply isn't remembered */
  }
}

let state: State = readHash(
  location.hash,
  { ...initialState({ studentId: savedStudent() ?? DEFAULT_STUDENT, courseId: model.courses[0].id }), page: location.hash || savedStudent() ? 'overview' : 'login' },
  valid,
);

const app = document.getElementById('app')!;

function view(s: State): string {
  switch (s.page) {
    case 'overview':
      return overview(model, s);
    case 'courses':
      return courses(model, s);
    case 'grades':
      return grades(model, s);
    case 'schedule':
      return schedule(model, s);
    case 'compare':
      return compare(model, s);
    case 'instructor':
      return instructor(model, s);
    case 'faculty':
      return faculty(model, s);
    case 'login':
      return login(model, s);
  }
}

function render(opts: { keepPickerFocus?: boolean; scrollTop?: boolean } = {}) {
  const searchCaret = (document.activeElement as HTMLInputElement | null)?.selectionStart ?? null;
  if (state.page === 'login') {
    app.innerHTML = `<main class="page page-login" id="main">${login(model, state)}</main>`;
    document.title = 'Sign in · Semester at a Glance';
    if (opts.scrollTop) window.scrollTo({ top: 0 });
    return;
  }
  app.innerHTML = `${header(model, state)}<main class="page page-${state.page}" id="main">${view(state)}</main>
    <footer class="foot">Semester at a Glance · AMS 1910 Group 2 · Synthetic data, snapshot 2 Nov 2026 · Standing and projections are estimates, not official grades.</footer>`;
  document.title = `${pageTitle(state)} · Semester at a Glance`;
  if (state.pickerOpen) {
    const input = app.querySelector<HTMLInputElement>('.picker-search');
    if (input) {
      input.focus();
      if (opts.keepPickerFocus && searchCaret !== null) input.setSelectionRange(searchCaret, searchCaret);
    }
    app.querySelector('.pick.current')?.scrollIntoView({ block: 'nearest' });
  }
  if (opts.scrollTop) window.scrollTo({ top: 0 });
}

function pageTitle(s: State): string {
  const role = roleOf(s.page);
  if (role === 'instructor') return `Instructor ${s.instCourse} §${s.instSection}`;
  if (role === 'faculty') return 'Faculty';
  if (s.page === 'login') return 'Sign in';
  const names: Record<string, string> = { overview: 'Overview', courses: 'My Courses', grades: 'Grades', schedule: 'Schedule', compare: 'Compare' };
  return `${names[s.page]} · ${s.studentId}`;
}

function update(patch: Partial<State>, opts: { scrollTop?: boolean; keepPickerFocus?: boolean } = {}) {
  state = { ...state, ...patch };
  const hash = toHash(state);
  if (location.hash !== hash) history.replaceState(null, '', hash);
  render(opts);
}

function go(page: Page, patch: Partial<State> = {}) {
  state = { ...state, ...patch, page, pickerOpen: false };
  const hash = toHash(state);
  if (location.hash !== hash) history.pushState(null, '', hash);
  render({ scrollTop: true });
}

// ------------------------------------------------------------------ events
app.addEventListener('click', (ev) => {
  const t = (ev.target as HTMLElement).closest<HTMLElement>(
    '[data-go],[data-course],[data-set],[data-sort],[data-pick],[data-role],[data-action],[data-inst-course],[data-inst-section],[data-login],[data-viewas]',
  );
  if (!t) {
    if (state.pickerOpen && !(ev.target as HTMLElement).closest('.picker')) update({ pickerOpen: false });
    return;
  }
  const d = t.dataset;
  if (d.viewas) {
    go('overview', { studentId: d.viewas, courseId: state.instCourse, viewFrom: { course: state.instCourse, section: state.instSection } });
  } else if (d.action === 'exit-viewas') {
    const vf = state.viewFrom;
    go('instructor', vf ? { instCourse: vf.course, instSection: vf.section, viewFrom: null } : { viewFrom: null });
  } else if (d.login) {
    signIn(d.login);
  } else if (d.go) {
    ev.preventDefault();
    go(d.go as Page);
  } else if (d.course) {
    go('courses', { courseId: d.course });
  } else if (d.set) {
    const idx = d.set.indexOf(':');
    const key = d.set.slice(0, idx) as keyof State;
    const raw = d.set.slice(idx + 1);
    const value = /^\d+$/.test(raw) ? Number(raw) : raw;
    update({ [key]: value } as Partial<State>, { keepPickerFocus: state.pickerOpen });
  } else if (d.sort) {
    const [table, key] = d.sort.split(':');
    const field = table === 'grades' ? 'gradesSort' : 'itemsSort';
    const cur = state[field];
    const dir = cur.key === key ? (cur.dir === 'asc' ? 'desc' : 'asc') : key === 'course' || key === 'title' || key === 'due' ? 'asc' : 'desc';
    update({ [field]: { key, dir } } as Partial<State>);
  } else if (d.pick) {
    const page = roleOf(state.page) === 'student' ? state.page : 'overview';
    if (!state.viewFrom) saveSession(d.pick);
    go(page, { studentId: d.pick, pickerQuery: '' });
  } else if (d.role) {
    state = { ...state, viewFrom: null };
    if (d.role === 'student') go('overview');
    else if (d.role === 'instructor') go('instructor');
    else go('faculty');
  } else if (d.action === 'sign-out') {
    saveSession(null);
    go('login', { loginId: '', loginError: '' });
  } else if (d.action === 'toggle-picker') {
    update({ pickerOpen: !state.pickerOpen });
  } else if (d.instCourse) {
    const sections = model.enrollments.filter((e) => e.courseId === d.instCourse).map((e) => e.section);
    go('instructor', { instCourse: d.instCourse, instSection: sections.includes(state.instSection) ? state.instSection : Math.min(...sections) });
  } else if (d.instSection) {
    go('instructor', { instSection: Number(d.instSection) });
  }
});

function signIn(raw: string) {
  const v = raw.trim().toUpperCase();
  const id = /^S?\d{1,4}$/.test(v) ? `S${v.replace(/^S/, '').padStart(4, '0')}` : v;
  if (!id) {
    update({ loginError: 'Enter your student ID to continue.' });
  } else if (!model.studentById.has(id)) {
    update({ loginId: raw, loginError: `No student ${id} in this class. Check the ID and try again.` });
  } else {
    saveSession(id);
    go('overview', { studentId: id, loginId: '', loginError: '', viewFrom: null });
  }
}

app.addEventListener('submit', (ev) => {
  const form = ev.target as HTMLFormElement;
  if (form.dataset.form !== 'login') return;
  ev.preventDefault();
  const input = form.querySelector<HTMLInputElement>('#login-id');
  signIn(input?.value ?? '');
  if (state.page === 'login') app.querySelector<HTMLInputElement>('#login-id')?.focus();
});

app.addEventListener('input', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.dataset.input === 'login-id') {
    state = { ...state, loginId: el.value };
    return;
  }
  if (el.dataset.input === 'picker-query') {
    update({ pickerQuery: el.value }, { keepPickerFocus: true });
  } else if (el.dataset.input === 'target') {
    // Live label while dragging; the full page re-renders on "change".
    const out = app.querySelector('[data-out="target"]');
    if (out) out.textContent = el.value;
  }
});

app.addEventListener('change', (ev) => {
  const el = ev.target as HTMLInputElement;
  if (el.dataset.input === 'target') {
    update({ target: Number(el.value) });
    app.querySelector<HTMLInputElement>('[data-input="target"]')?.focus();
  }
});

app.addEventListener('keydown', (ev) => {
  const el = ev.target as HTMLElement;
  if (el.classList.contains('picker-search') && ev.key === 'Enter') {
    const first = app.querySelector<HTMLElement>('.pick');
    first?.click();
  }
});

document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && state.pickerOpen) update({ pickerOpen: false });
  if (ev.key === '/' && !state.pickerOpen && !(ev.target instanceof HTMLInputElement)) {
    ev.preventDefault();
    update({ pickerOpen: true });
  }
});

// ------------------------------------------------------------------ info tooltips
// Tooltips are position: fixed so they never get clipped; this places them next to their icon,
// kept inside the viewport. Hover and keyboard focus open them via CSS; a tap toggles .open.
function placeTip(wrap: Element) {
  const btn = wrap.querySelector<HTMLElement>('.info');
  const tip = wrap.querySelector<HTMLElement>('.tip');
  if (!btn || !tip) return;
  const r = btn.getBoundingClientRect();
  const margin = 16;
  const w = tip.offsetWidth;
  const h = tip.offsetHeight;
  let left = r.left + r.width / 2 - 24;
  left = Math.max(margin, Math.min(left, window.innerWidth - w - margin));
  let top = r.bottom + 8;
  if (top + h > window.innerHeight - margin && r.top - h - 8 > margin) top = r.top - h - 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}
function closeTips(except?: Element) {
  app.querySelectorAll('.info-wrap.open').forEach((w) => {
    if (w === except) return;
    w.classList.remove('open');
    w.querySelector('.info')?.setAttribute('aria-expanded', 'false');
  });
}
app.addEventListener('pointerover', (ev) => {
  const wrap = (ev.target as HTMLElement).closest('.info-wrap');
  if (wrap) placeTip(wrap);
});
app.addEventListener('focusin', (ev) => {
  const wrap = (ev.target as HTMLElement).closest('.info-wrap');
  if (wrap) placeTip(wrap);
});
app.addEventListener(
  'click',
  (ev) => {
    const btn = (ev.target as HTMLElement).closest('.info');
    if (!btn) {
      closeTips();
      return;
    }
    ev.stopPropagation(); // an info icon inside a clickable row must not trigger the row
    ev.preventDefault();
    const wrap = btn.closest('.info-wrap')!;
    const open = !wrap.classList.contains('open');
    closeTips(wrap);
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) placeTip(wrap);
  },
  true,
);
window.addEventListener('scroll', () => closeTips(), { passive: true });
window.addEventListener('resize', () => closeTips());
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    closeTips();
    (document.activeElement as HTMLElement | null)?.closest('.info-wrap') && (document.activeElement as HTMLElement).blur();
  }
});

window.addEventListener('popstate', () => {
  state = readHash(location.hash, { ...state, pickerOpen: false }, valid);
  render();
});
window.addEventListener('hashchange', () => {
  state = readHash(location.hash, { ...state, pickerOpen: false }, valid);
  render();
});

if (!location.hash) history.replaceState(null, '', toHash(state));
render();
