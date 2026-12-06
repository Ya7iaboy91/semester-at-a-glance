// Login: demo sign-in by student ID. No password is asked for, stored or checked.
import { COURSE_COLORS, radialStanding } from '../charts';
import { esc, longDate } from '../format';
import { mean } from '../metrics';
import type { State } from '../state';
import type { Model } from '../types';

const SAMPLES = ['S0014', 'S0120', 'S0245'];

export function login(model: Model, s: State): string {
  const rings = model.courses.map((c, i) => {
    const st = model.courseStats.get(c.id)!.standing;
    return { label: c.short, value: st.median, median: null, color: COURSE_COLORS[i % COURSE_COLORS.length] };
  });
  const classMedianOverall = mean(model.courses.map((c) => model.courseStats.get(c.id)!.standing.median));
  const first = model.students[0]?.id ?? '';
  const last = model.students[model.students.length - 1]?.id ?? '';

  return `<div class="login">
    <section class="login-panel">
      <div class="brand brand-lg"><span class="brand-mark">S</span><span class="brand-name">Semester at a Glance</span></div>
      <h1>See where you stand in all five courses.</h1>
      <p class="sub">Standing, rank, what is due and what it takes to hit your target, from graded work only.</p>
      <form class="login-form" data-form="login" novalidate>
        <label for="login-id">Student ID</label>
        <div class="login-row">
          <input id="login-id" name="id" type="text" inputmode="text" autocomplete="username" autocapitalize="characters" spellcheck="false"
            placeholder="e.g. S0014" value="${esc(s.loginId)}" data-input="login-id" aria-invalid="${s.loginError ? 'true' : 'false'}" aria-describedby="login-msg" />
          <button type="submit" class="btn-primary">Continue</button>
        </div>
        <p id="login-msg" class="login-msg ${s.loginError ? 'neg' : ''}" role="status">${esc(s.loginError || `IDs run from ${first} to ${last}.`)}</p>
      </form>
      <div class="login-samples">
        <span>Try a sample student</span>
        <div class="chips chips-sm">${SAMPLES.filter((id) => model.studentById.has(id))
          .map((id) => `<button class="chip" data-login="${id}">${id}</button>`)
          .join('')}</div>
      </div>
      <div class="login-staff">
        <span>Staff, view-only</span>
        <div class="chips chips-sm">
          <button class="chip" data-role="instructor">Instructor view</button>
          <button class="chip" data-role="faculty">Faculty view</button>
        </div>
      </div>
      <p class="login-note">Demo sign-in for AMS 1910, Group 2. Synthetic data for ${model.students.length} students; no password is asked for or stored.</p>
    </section>
    <section class="login-art" aria-label="Class medians">
      ${radialStanding(rings, classMedianOverall, 'class median')}
      <p class="login-caption">Class medians per course · snapshot ${longDate(model.snapshot)}</p>
    </section>
  </div>`;
}
