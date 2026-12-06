// Hand-built SVG/HTML charts that follow the Phase 4 design rules:
// one red accent for the student, white tick for the class median, values printed on marks.
import { esc, f1, shortDate } from './format';

/** Course colours: one red family, brightest for the first course (matches the Overview arcs). */
export const COURSE_COLORS = ['#ff4d5e', '#e8213f', '#c8102e', '#a00e26', '#7a0b1d'];

const TAU = Math.PI * 2;

function polar(cx: number, cy: number, r: number, frac: number): [number, number] {
  // frac of a full turn, measured clockwise from 12 o'clock
  const a = frac * TAU;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
}

function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  const large = to - from > 0.5 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

export interface Ring {
  label: string;
  value: number | null;
  median: number | null;
  color: string;
  href?: string;
}

/** Concentric 270° arcs, one per course, drawn out of 100 with a white median tick. */
export function radialStanding(rings: Ring[], centerValue: number | null, centerLabel: string): string {
  const cx = 170;
  const cy = 168;
  const outer = 150;
  const step = 22;
  const width = 13;
  const sweep = 0.75; // 270°
  const parts: string[] = [];
  rings.forEach((ring, i) => {
    const r = outer - i * step;
    parts.push(
      `<path d="${arcPath(cx, cy, r, 0, sweep)}" class="ring-track" stroke-width="${width}" fill="none" stroke-linecap="round"/>`,
    );
    if (ring.value !== null && ring.value > 0) {
      const frac = (Math.min(100, ring.value) / 100) * sweep;
      parts.push(
        `<path d="${arcPath(cx, cy, r, 0, Math.max(frac, 0.002))}" stroke="${ring.color}" stroke-width="${width}" fill="none" stroke-linecap="round" class="ring-arc"><title>${esc(ring.label)}: ${f1(ring.value)}</title></path>`,
      );
    }
    if (ring.median !== null) {
      const frac = (ring.median / 100) * sweep;
      const [x1, y1] = polar(cx, cy, r - 8, frac);
      const [x2, y2] = polar(cx, cy, r + 8, frac);
      parts.push(
        `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" class="ring-median"><title>Class median ${f1(ring.median)}</title></line>`,
      );
    }
    parts.push(
      `<text x="${cx - 12}" y="${cy - r + 4}" text-anchor="end" class="ring-label">${esc(ring.label)}</text>`,
    );
  });
  const center =
    centerValue === null
      ? ''
      : `<text x="${cx}" y="${cy + 6}" text-anchor="middle" class="ring-center">${f1(centerValue)}<tspan class="ring-center-unit">%</tspan></text>
         <text x="${cx}" y="${cy + 28}" text-anchor="middle" class="ring-center-label">${esc(centerLabel)}</text>`;
  return `<svg viewBox="0 0 340 340" class="radial" role="img" aria-label="Standing per course, drawn out of 100">${parts.join('')}${center}</svg>`;
}

export interface TimePoint {
  date: string;
  value: number;
  label?: string;
}

function dayIndex(iso: string): number {
  return Math.round(new Date(iso + 'T00:00:00Z').getTime() / 86400000);
}

/**
 * "Where you could finish": cumulative points earned (solid) and the projection over the
 * remaining work (dashed), out of 100, with a goal line and labelled end points.
 */
export function finishChart(opts: {
  earnedPath: TimePoint[];
  projection: TimePoint[];
  goal: number;
  finish: number;
  snapshot: string;
}): string {
  const W = 980;
  const H = 330;
  const left = 56;
  const right = 190;
  const top = 18;
  const bottom = 40;
  const all = [...opts.earnedPath, ...opts.projection];
  const d0 = Math.min(...all.map((p) => dayIndex(p.date)));
  const d1 = Math.max(...all.map((p) => dayIndex(p.date)));
  const x = (iso: string) => left + ((dayIndex(iso) - d0) / Math.max(1, d1 - d0)) * (W - left - right);
  const y = (v: number) => top + (1 - v / 100) * (H - top - bottom);

  const grid = [0, 25, 50, 75, 100]
    .map(
      (v) =>
        `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${left - 14}" y="${y(v) + 5}" text-anchor="end" class="axis">${v}</text>`,
    )
    .join('');

  const solid = opts.earnedPath.map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const lastEarned = opts.earnedPath[opts.earnedPath.length - 1];
  const area =
    opts.earnedPath.length > 1
      ? `<polygon points="${x(opts.earnedPath[0].date).toFixed(1)},${y(0)} ${solid} ${x(lastEarned.date).toFixed(1)},${y(0)}" class="area"/>`
      : '';
  const proj = [lastEarned, ...opts.projection].map((p) => `${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');

  const dots = opts.earnedPath
    .slice(1, -1)
    .map((p) => `<circle cx="${x(p.date)}" cy="${y(p.value)}" r="5" class="dot-small"><title>${esc(p.label ?? '')} · ${shortDate(p.date)} · ${f1(p.value)} pts</title></circle>`)
    .join('');
  const projDots = opts.projection
    .slice(0, -1)
    .map((p) => `<circle cx="${x(p.date)}" cy="${y(p.value)}" r="3" class="dot-proj"><title>${esc(p.label ?? '')} · ${shortDate(p.date)} · ${f1(p.value)} pts</title></circle>`)
    .join('');
  const end = opts.projection[opts.projection.length - 1] ?? lastEarned;

  // Labels at the right: keep them at least 40px apart.
  let goalY = y(opts.goal);
  let finY = y(opts.finish);
  if (Math.abs(goalY - finY) < 40) {
    const mid = (goalY + finY) / 2;
    const up = opts.goal >= opts.finish;
    goalY = mid + (up ? -20 : 20);
    finY = mid + (up ? 20 : -20);
  }
  const pill = (yy: number, text: string, cls: string) =>
    `<g class="${cls}"><rect x="${W - right + 14}" y="${yy - 16}" width="138" height="32" rx="16"/><text x="${W - right + 83}" y="${yy + 6}" text-anchor="middle">${esc(text)}</text></g>`;

  const xTicks = opts.earnedPath
    .concat(opts.projection)
    .filter((p) => p.label)
    .map((p) => `<text x="${x(p.date)}" y="${H - 12}" text-anchor="middle" class="axis axis-sm">${esc(p.label!)}</text>`)
    .join('');
  const snapX = x(opts.snapshot);

  return `<svg viewBox="0 0 ${W} ${H}" class="finish-chart" role="img" aria-label="Points earned so far and projected finish">
    <defs><linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#ff4d5e" stop-opacity=".35"/><stop offset="1" stop-color="#ff4d5e" stop-opacity="0"/></linearGradient></defs>
    ${grid}
    <line x1="${snapX}" x2="${snapX}" y1="${top}" y2="${H - bottom}" class="snap-line"/>
    <text x="${snapX + 6}" y="${top + 12}" class="axis axis-sm">Snapshot ${shortDate(opts.snapshot)}</text>
    <line x1="${left}" x2="${W - right}" y1="${y(opts.goal)}" y2="${y(opts.goal)}" class="goal-line"/>
    ${area}
    <polyline points="${proj}" class="proj-line" fill="none"/>
    <polyline points="${solid}" class="earned-line" fill="none"/>
    ${dots}${projDots}
    <circle cx="${x(lastEarned.date)}" cy="${y(lastEarned.value)}" r="9" class="dot-now"><title>Earned so far: ${f1(lastEarned.value)} pts</title></circle>
    <circle cx="${x(end.date)}" cy="${y(end.value)}" r="7" class="dot-end"/>
    ${pill(goalY, `Goal ${Math.round(opts.goal)}`, 'pill-goal')}
    ${pill(finY, `Finish ${f1(opts.finish)}`, 'pill-finish')}
    ${xTicks}
  </svg>`;
}

export interface HBar {
  label: string;
  value: number | null;
  tick?: number | null;
  tickLabel?: string;
  sub?: string;
  strong?: boolean;
}

/** Horizontal bars on 0–100 with an optional white tick (class average / median). */
export function hbars(rows: HBar[], opts: { tickName: string; muted?: boolean; flagBelow?: boolean } = { tickName: 'class' }): string {
  return `<div class="hbars">${rows
    .map((r) => {
      const v = r.value === null ? 0 : Math.max(0, Math.min(100, r.value));
      const tick =
        r.tick === null || r.tick === undefined
          ? ''
          : `<span class="hbar-tick" style="left:${Math.max(0, Math.min(100, r.tick))}%" title="${esc(opts.tickName)} ${f1(r.tick)}"></span>`;
      const below = r.value !== null && r.tick !== null && r.tick !== undefined && r.value < r.tick;
      return `<div class="hbar-row">
        <div class="hbar-label">${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</div>
        <div class="hbar-track"><span class="hbar-fill ${opts.muted ? 'muted' : ''}" style="width:${v}%"></span>${tick}</div>
        <div class="hbar-val ${below && !opts.muted && opts.flagBelow !== false ? 'neg' : ''}">${f1(r.value)}${r.tick !== null && r.tick !== undefined ? `<small>${esc(opts.tickName)} ${f1(r.tick)}</small>` : ''}</div>
      </div>`;
    })
    .join('')}</div>`;
}

/** Vertical bars for a distribution (instructor/faculty pages). */
export function columnBars(bins: { label: string; count: number; highlight?: boolean }[], unit = 'students'): string {
  const max = Math.max(1, ...bins.map((b) => b.count));
  return `<div class="cols">${bins
    .map(
      (b) => `<div class="col" title="${b.count} ${esc(unit)}">
        <span class="col-val">${b.count}</span>
        <span class="col-bar ${b.highlight ? 'hi' : ''}" style="height:${(b.count / max) * 100}%"></span>
        <span class="col-label">${esc(b.label)}</span>
      </div>`,
    )
    .join('')}</div>`;
}

/** Small percentile sparkline (0–100) with a 50th-percentile guide and labelled ends. */
export function sparkline(points: { label: string; value: number }[], tone: 'good' | 'bad' | 'neutral'): string {
  const W = 220;
  const H = 70;
  const pad = 16;
  const n = points.length;
  const x = (i: number) => pad + (n === 1 ? 0.5 : i / (n - 1)) * (W - pad * 2);
  const y = (v: number) => 8 + (1 - v / 100) * (H - 26);
  const line = points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H}" class="spark spark-${tone}" role="img" aria-label="Percentile by assessment">
    <line x1="${pad}" x2="${W - pad}" y1="${y(50)}" y2="${y(50)}" class="spark-mid"/>
    <polyline points="${line}" fill="none" class="spark-line"/>
    ${points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="${i === n - 1 ? 4.5 : 3}" class="spark-dot"><title>${esc(p.label)}: ${Math.round(p.value)}th percentile</title></circle><text x="${x(i)}" y="${H - 3}" text-anchor="middle" class="spark-lbl">${esc(p.label)}</text>`).join('')}
  </svg>`;
}

/** Class score histogram in 10-point bins with the student's bin and score marked. */
export function scoreHistogram(scores: number[], mine: number): string {
  const bins = Array.from({ length: 10 }, (_, i) => ({ lo: i * 10, hi: i === 9 ? 100.0001 : (i + 1) * 10, count: 0 }));
  for (const s of scores) bins[Math.min(9, Math.floor(s / 10))].count++;
  const myBin = Math.min(9, Math.floor(mine / 10));
  const max = Math.max(1, ...bins.map((b) => b.count));
  return `<div class="histo" role="img" aria-label="Class scores in 10-point bins">
    ${bins
      .map(
        (b, i) => `<div class="histo-col ${i === myBin ? 'me' : ''}" title="${b.lo}–${Math.min(100, Math.round(b.hi))}: ${b.count} students">
          <span class="histo-n">${b.count || ''}</span>
          <span class="histo-bar" style="height:${(b.count / max) * 100}%"></span>
          <span class="histo-x">${b.lo}</span>
        </div>`,
      )
      .join('')}
    <span class="histo-you" style="left:calc(${mine}% )"><b>You ${f1(mine)}</b></span>
  </div>`;
}

/** Percentile per graded item as a line on 0–100, with the median guide. */
export function percentileChart(points: { label: string; value: number; score: number }[]): string {
  const W = 520;
  const H = 230;
  const left = 40;
  const right = 18;
  const top = 22;
  const bottom = 34;
  const n = points.length;
  const x = (i: number) => left + (n === 1 ? 0.5 : i / (n - 1)) * (W - left - right);
  const y = (v: number) => top + (1 - v / 100) * (H - top - bottom);
  const bands = [
    { lo: 75, hi: 100, t: 'Top ¼' },
    { lo: 0, hi: 25, t: 'Bottom ¼' },
  ]
    .map((b) => `<rect x="${left}" y="${y(b.hi)}" width="${W - left - right}" height="${y(b.lo) - y(b.hi)}" class="q-band"/><text x="${W - right - 4}" y="${y(b.hi) + 14}" text-anchor="end" class="axis axis-sm">${b.t}</text>`)
    .join('');
  const grid = [0, 50, 100]
    .map((v) => `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" class="${v === 50 ? 'goal-line' : 'grid'}"/><text x="${left - 8}" y="${y(v) + 4}" text-anchor="end" class="axis axis-sm">${v}</text>`)
    .join('');
  const line = `<polyline points="${points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')}" class="earned-line" fill="none"/>`;
  const marks = points
    .map(
      (p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="5" class="dot-small"><title>${esc(p.label)}: score ${f1(p.score)}, ${Math.round(p.value)}th percentile</title></circle>
        <text x="${x(i)}" y="${y(p.value) - 11}" text-anchor="middle" class="val">${Math.round(p.value)}</text>
        <text x="${x(i)}" y="${H - 10}" text-anchor="middle" class="axis axis-sm">${esc(p.label)}</text>`,
    )
    .join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="history-chart" role="img" aria-label="Your percentile on each graded assessment">${bands}${grid}${line}${marks}</svg>`;
}

/** Floor (zero on the rest), ceiling (full marks on the rest), projection and target on 0–100. */
export function outcomeRange(o: { floor: number; ceiling: number; projected: number; target: number }): string {
  const c = (v: number) => Math.max(0, Math.min(100, v));
  return `<div class="range" role="img" aria-label="Range of final grades still possible">
    <div class="range-track">
      <span class="range-fill" style="left:${c(o.floor)}%;width:${c(o.ceiling) - c(o.floor)}%"></span>
      <span class="range-target" style="left:${c(o.target)}%" title="Target ${Math.round(o.target)}"></span>
      <span class="range-proj" style="left:${c(o.projected)}%" title="Projected ${f1(o.projected)}"></span>
    </div>
    <div class="range-labels">
      <span style="left:${c(o.floor)}%">Floor ${f1(o.floor)}</span>
      <span style="left:${c(o.ceiling)}%" class="end">Ceiling ${f1(o.ceiling)}</span>
    </div>
  </div>`;
}

/** Diverging bars around zero, e.g. points above or below the model estimate per course. */
export function divergingBars(rows: { label: string; value: number }[]): string {
  const max = Math.max(5, ...rows.map((r) => Math.abs(r.value)));
  return `<div class="dbars">${rows
    .map((r) => {
      const w = (Math.abs(r.value) / max) * 50;
      return `<div class="dbar-row"><span class="dbar-label">${esc(r.label)}</span><span class="dbar-track"><span class="dbar-fill ${r.value < 0 ? 'neg' : 'pos'}" style="${r.value < 0 ? `right:50%` : `left:50%`};width:${w}%"></span><span class="dbar-zero"></span></span><span class="dbar-val ${r.value < 0 ? 'neg' : ''}">${r.value >= 0 ? '+' : '−'}${Math.abs(r.value).toFixed(1)}</span></div>`;
    })
    .join('')}</div>`;
}
