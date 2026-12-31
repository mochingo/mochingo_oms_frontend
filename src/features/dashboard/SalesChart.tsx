import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { compact, date, money, plural, shiftDay } from '@/lib/format';

interface Point { date: string; orders: number; total_sales: number }
type Bar = Point & { end: string };

/** Fills quiet days with zero, and groups long periods so a column never gets thinner than a few pixels. */
const toBars = (rows: Point[], from: string, to: string): { bars: Bar[]; unit: 'day' | 'week' | 'month' } => {
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
  const unit = days <= 45 ? 'day' : days <= 200 ? 'week' : 'month';
  const byDay = new Map(rows.map((r) => [r.date, r]));
  const bars: Bar[] = [];
  for (let i = 0, day = from; i < days; i += 1, day = shiftDay(day, 1)) {
    const last = bars.at(-1);
    const starts = !last || unit === 'day' || (unit === 'week' ? i % 7 === 0 : day.endsWith('-01'));
    const row = byDay.get(day);
    if (starts) bars.push({ date: day, end: day, orders: row?.orders ?? 0, total_sales: row?.total_sales ?? 0 });
    else { last.end = day; last.orders += row?.orders ?? 0; last.total_sales += row?.total_sales ?? 0; }
  }
  return { bars, unit };
};
const niceMax = (n: number) => {
  if (n <= 0) return 1;
  const base = 10 ** Math.floor(Math.log10(n));
  return [1, 2, 4, 6, 8, 10].map((m) => m * base).find((m) => m >= n)!;
};
const label = (b: Bar) => (b.date === b.end ? date(b.date) : `${date(b.date)} – ${date(b.end)}`);

/** Drawn on the black sales panel. One currency at a time: amounts in different currencies never share an axis. */
export const SalesChart = ({ rows, currency, from, to }: { rows: Point[]; currency: string; from: string; to: string }) => {
  const { bars, unit } = toBars(rows, from, to);
  const [active, setActive] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const max = niceMax(Math.max(...bars.map((b) => b.total_sales)));
  const point = (e: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    setActive(Math.min(bars.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * bars.length))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.min(bars.length - 1, Math.max(0, a === null ? 0 : a + step)));
  };
  const at = active === null ? null : bars[active];
  const ticks = bars.length < 3 ? bars.map((_, i) => i) : [0, Math.floor((bars.length - 1) / 2), bars.length - 1];
  const short = (d: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...(unit === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' }) }).format(new Date(d));
  return (
    <figure>
      <div className="grid grid-cols-[auto_1fr] gap-x-3">
        <div className="num relative h-52 w-10 text-right text-[13px] text-oat/65" aria-hidden>{[1, 0.5, 0].map((f) => <span key={f} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - f) * 100}%` }}>{compact(max * f)}</span>)}</div>
        <div ref={plot} role="group" tabIndex={0} aria-label={`Total sales per ${unit} in ${currency}. Use the arrow keys to read each column.`} className="relative h-52 touch-pan-y rounded-t-[4px] outline-offset-8 focus-visible:outline-oat"
          onPointerMove={point} onPointerDown={point} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)} onKeyDown={key}>
          {[0, 50].map((t) => <div key={t} aria-hidden className="absolute inset-x-0 border-t border-oat/15" style={{ top: `${t}%` }} />)}
          <div className="absolute inset-0 flex items-end border-b border-oat/35">
            {bars.map((b, i) => (
              <div key={b.date} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
                <div className="w-full max-w-6 rounded-t-[4px] bg-oat transition-opacity" style={{ height: `${(b.total_sales / max) * 100}%`, minHeight: b.total_sales > 0 ? 2 : 0, opacity: active === null || active === i ? 1 : 0.35 }} />
              </div>
            ))}
          </div>
          {at && active !== null && (
            <div role="status" className="pointer-events-none absolute -top-2 z-10 rounded-control bg-paper px-3 py-2 text-sm text-ink whitespace-nowrap shadow-pop"
              style={active < bars.length / 2 ? { left: `calc(${((active + 1) / bars.length) * 100}% + 6px)` } : { right: `calc(${(1 - active / bars.length) * 100}% + 6px)` }}>
              <strong className="num block text-base">{money(at.total_sales, currency)}</strong><span className="text-muted">{label(at)}, {plural(at.orders, 'order')}</span>
            </div>
          )}
        </div>
        <div />
        <div className="relative mt-1.5 h-5 text-[13px] text-oat/65" aria-hidden>
          {ticks.map((i, n) => <span key={i} className="absolute whitespace-nowrap" style={n === ticks.length - 1 && n > 0 ? { right: 0 } : n === 0 ? { left: 0 } : { left: `${((i + 0.5) / bars.length) * 100}%`, transform: 'translateX(-50%)' }}>{short(bars[i].date)}</span>)}
        </div>
      </div>
      <details className="mt-3 text-sm">
        <summary className="tap inline-block text-oat/65 underline hover:text-oat">Show as a table</summary>
        <div className="mt-2 max-h-64 overflow-y-auto"><table className="num w-full text-left"><thead className="text-oat/65"><tr><th className="py-1 font-medium">Date</th><th className="text-right font-medium">Orders</th><th className="text-right font-medium">Total sales</th></tr></thead>
          <tbody>{bars.filter((b) => b.orders).map((b) => <tr key={b.date} className="border-t border-oat/15"><td className="py-1">{label(b)}</td><td className="text-right">{b.orders}</td><td className="text-right">{money(b.total_sales, currency)}</td></tr>)}</tbody></table></div>
      </details>
    </figure>
  );
};
