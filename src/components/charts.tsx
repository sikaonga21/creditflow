// Charts follow the data-viz rules: one y-axis, thin marks with 4px rounded ends, hairline grid,
// legend for 2+ series, hover tooltips, and a table view for every chart.
import { ChartColumn, Table2 } from 'lucide-react';
import { useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
  type TooltipContentProps,
} from 'recharts';
import { money, moneyShort } from '../lib/format.ts';

/** Validated categorical slots (brand blue, brand teal, orange): adjacent CVD ΔE ≥ 12. */
export const SERIES_COLORS = ['#1f5fbf', '#0fa196', '#f47230'] as const;

const INK_2 = '#5b6677';
const GRID = '#e7e7e7';
const AXIS = '#c2c2c2';

export interface Series {
  key: string;
  name: string;
}

type Datum = Record<string, string | number | null>;

function ChartTooltip({ active, payload, label }: TooltipContentProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-title">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="chart-tooltip-row">
          <span className="swatch" style={{ background: p.color }} aria-hidden />
          <span>{p.name}</span>
          <b className="num">{money(Number(p.value))}</b>
        </p>
      ))}
    </div>
  );
}

export function ChartCard({ title, subtitle, data, xKey, series, kind, height = 240, note }: {
  title: string;
  subtitle?: string;
  data: Datum[];
  xKey: string;
  series: Series[];
  kind: 'bar' | 'line';
  height?: number;
  note?: string;
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const hasNegative = data.some((d) => series.some((s) => Number(d[s.key]) < 0));
  const allZero = data.every((d) => series.every((s) => !Number(d[s.key])));
  const last = data.length - 1;
  // Endpoint labels: nudge apart when two lines finish at nearly the same value.
  const values = data.flatMap((d) => series.map((s) => Number(d[s.key]) || 0));
  const range = Math.max(1, Math.max(...values) - Math.min(...values));
  const ends = series.map((s) => Number(data[last]?.[s.key]) || 0);
  const close = ends.length === 2 && Math.abs(ends[0] - ends[1]) < range * 0.08;
  const labelDy = (i: number) => (close ? (ends[i] >= ends[1 - i] && i === 0 ? -6 : 12) : 4);

  const axes = (
    <>
      <CartesianGrid vertical={false} stroke={GRID} />
      <XAxis dataKey={xKey} tickLine={false} axisLine={{ stroke: AXIS }} tick={{ fill: INK_2, fontSize: 12 }} interval="preserveStartEnd" minTickGap={8} />
      <YAxis tickFormatter={moneyShort} tickLine={false} axisLine={false} tick={{ fill: INK_2, fontSize: 12 }} width={58} allowDecimals={false} />
      {hasNegative && <ReferenceLine y={0} stroke={AXIS} />}
    </>
  );

  return (
    <section className="panel chart-card">
      <header className="panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p className="muted small">{subtitle}</p>}
        </div>
        <div className="view-toggle" role="group" aria-label="Chart or table">
          <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')} title="Chart"><ChartColumn size={15} /><span className="sr-only">Chart</span></button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')} title="Table"><Table2 size={15} /><span className="sr-only">Table</span></button>
        </div>
      </header>
      {series.length > 1 && view === 'chart' && (
        <ul className="legend">
          {series.map((s, i) => (
            <li key={s.key}><span className="swatch" style={{ background: SERIES_COLORS[i] }} aria-hidden />{s.name}</li>
          ))}
        </ul>
      )}
      <div className="panel-body chart-body">
        {view === 'table' ? (
          <div className="table-scroll">
            <table className="data-table mini">
              <thead><tr><th />{series.map((s) => <th key={s.key} className="right">{s.name}</th>)}</tr></thead>
              <tbody>
                {data.map((d) => (
                  <tr key={String(d[xKey])}>
                    <td>{d[xKey]}</td>
                    {series.map((s) => <td key={s.key} className="right num">{money(Number(d[s.key]))}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="chart-frame" style={{ height }}>
            {allZero ? <p className="chart-empty">No activity recorded in this period yet.</p> : (
            <ResponsiveContainer width="100%" height="100%">
              {kind === 'bar' ? (
                <BarChart data={data} barGap={2} barCategoryGap="24%" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                  {axes}
                  <Tooltip content={ChartTooltip} cursor={{ fill: 'rgba(3, 54, 107, 0.05)' }} />
                  {series.map((s, i) => (
                    <Bar key={s.key} dataKey={s.key} name={s.name} fill={SERIES_COLORS[i]} radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} />
                  ))}
                </BarChart>
              ) : (
                <LineChart data={data} margin={{ top: 8, right: series.length > 1 ? 72 : 12, bottom: 0, left: 0 }}>
                  {axes}
                  <Tooltip content={ChartTooltip} cursor={{ stroke: AXIS, strokeWidth: 1 }} />
                  {series.map((s, i) => (
                    <Line
                      key={s.key}
                      type="monotone"
                      dataKey={s.key}
                      name={s.name}
                      stroke={SERIES_COLORS[i]}
                      strokeWidth={2}
                      dot={false}
                      activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }}
                      isAnimationActive={false}
                      label={series.length > 1
                        ? ({ x, y, index }: { x?: number | string; y?: number | string; index?: number }) => (index === last
                          ? <text x={Number(x) + 8} y={Number(y)} dy={labelDy(i)} fontSize={12} fill={INK_2}>{s.name}</text>
                          : null)
                        : undefined}
                    />
                  ))}
                </LineChart>
              )}
            </ResponsiveContainer>
            )}
          </div>
        )}
        {note && <p className="muted small chart-note">{note}</p>}
      </div>
    </section>
  );
}
