const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** One decimal, or an em dash for missing values. */
export function f1(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? '—' : v.toFixed(1);
}

export function f0(v: number | null | undefined): string {
  return v === null || v === undefined || Number.isNaN(v) ? '—' : Math.round(v).toString();
}

export function signed(v: number): string {
  const s = v.toFixed(1);
  return v > 0 ? `+${s}` : v < 0 ? `−${s.slice(1)}` : s;
}

function parse(iso: string): Date {
  return new Date(iso + 'T00:00:00Z');
}

/** "Sun 8 Nov" */
export function dayLabel(iso: string): string {
  const d = parse(iso);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "2 Nov 2026" */
export function longDate(iso: string): string {
  const d = parse(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function dayNum(iso: string): number {
  return parse(iso).getUTCDate();
}

export function monthShort(iso: string): string {
  return MONTHS[parse(iso).getUTCMonth()];
}

export function shortDate(iso: string): string {
  const d = parse(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function plural(n: number, one: string, many = one + 's'): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "S0014" -> "S14" for the avatar badge. */
export function badge(id: string): string {
  const m = id.match(/^([A-Z]+)0*(\d+)$/);
  return m ? `${m[1]}${m[2]}` : id;
}
