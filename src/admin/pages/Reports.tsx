import { useState } from 'react';
import type { Breakdown, MonthlyStatement } from '../../../shared/types.ts';
import { ChartCard } from '../../components/charts.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, Meter, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, date, money, monthLabel, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

type Tab = 'cash' | 'pnl' | 'portfolio';

function StatementTable({ st }: { st: MonthlyStatement }) {
  const isPct = (label: string) => /margin/i.test(label);
  return (
    <div className="table-scroll statement">
      <table className="data-table">
        <thead>
          <tr>
            <th className="sticky-col" />
            {st.months.map((m) => <th key={m} className="right">{monthLabel(m)}</th>)}
            <th className="right">12 months</th>
          </tr>
        </thead>
        <tbody>
          {st.lines.map((l, i) => l.kind === 'section' ? (
            <tr key={i} className="section-row"><td className="sticky-col" colSpan={st.months.length + 2}>{l.label}</td></tr>
          ) : (
            <tr key={i} className={l.kind === 'total' ? 'total-row' : ''}>
              <td className="sticky-col">{l.label}</td>
              {l.values.map((v, j) => <td key={j} className={`right num${v < 0 ? ' bad-text' : ''}`}>{isPct(l.label) ? pct(v) : v === 0 ? <span className="muted">–</span> : money(v)}</td>)}
              <td className="right num">{l.total === null ? '' : isPct(l.label) ? pct(l.total) : money(l.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function line(st: MonthlyStatement, re: RegExp) {
  return st.lines.find((l) => re.test(l.label))?.values ?? [];
}

function breakdownCell(col: string, i: number, v: string | number | null) {
  if (v === null || v === '') return <span className="muted">–</span>;
  if (i === 0 || typeof v === 'string') return /status/i.test(col) && v !== 'TOTAL' ? <StatusBadge status={String(v)} /> : v;
  if (/^loans$|overdue loans|days overdue/i.test(col)) return count(v);
  if (/share/i.test(col)) return <Meter value={v} label={pct(v)} />;
  if (/%|exposure \/ fsv/i.test(col)) return pct(v);
  return money(v);
}

function BreakdownCard({ b }: { b: Breakdown }) {
  const title = b.title.toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return (
    <Card title={title} pad={false}>
      <div className="table-scroll">
        <table className="data-table">
          <thead><tr>{b.columns.map((c, i) => <th key={c} className={i ? 'right' : ''}>{c}</th>)}</tr></thead>
          <tbody>
            {b.rows.length === 0 && <tr><td colSpan={b.columns.length} className="empty-cell">No data.</td></tr>}
            {b.rows.map((r, i) => (
              <tr key={i} className={r[0] === 'TOTAL' ? 'total-row' : ''}>
                {b.columns.map((c, j) => <td key={c} className={j ? 'right num' : ''}>{breakdownCell(c, j, r[j] ?? null)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

export default function ReportsPage() {
  const { wb } = useAdmin();
  const [tab, setTab] = useState<Tab>('cash');
  const months = wb.cashFlow.months.map(monthLabel);

  const cashIn = line(wb.cashFlow, /^TOTAL CASH IN/);
  const cashOut = line(wb.cashFlow, /^TOTAL CASH OUT/);
  const cashData = months.map((m, i) => ({ month: m, in: cashIn[i] ?? 0, out: cashOut[i] ?? 0 }));
  const revenue = line(wb.profitAndLoss, /^TOTAL REVENUE/);
  const expenses = line(wb.profitAndLoss, /^TOTAL OPERATING EXPENSES/);
  const pnlData = wb.profitAndLoss.months.map((m, i) => ({ month: monthLabel(m), revenue: revenue[i] ?? 0, expenses: expenses[i] ?? 0 }));

  const moneyRatio = (label: string) => /^(gross outstanding|principal outstanding|average loan size)/i.test(label);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`Management accounts in ZMW, 12 months from ${date(wb.settings.firstReportMonth)}. Cash basis, read live from the workbook.`}
        actions={<button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>Print</button>}
      />
      <div className="tabs" role="tablist">
        {([['cash', 'Cash flow'], ['pnl', 'Profit & loss'], ['portfolio', 'Portfolio']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>

      {tab === 'cash' && (
        <>
          <div className="kpi-grid">
            {wb.cashFlow.extras.map((e) => <StatTile key={e.label} label={e.label} value={money(e.value)} />)}
            <StatTile label="Opening cash" value={money(wb.settings.openingCash)} />
            <StatTile label="Expected in the next 5 weeks" value={money(wb.forecast.reduce((t, f) => t + f.expected, 0))} />
          </div>
          <ChartCard title="Cash in and cash out" subtitle="By month" data={cashData} xKey="month" kind="bar" series={[{ key: 'in', name: 'Total cash in' }, { key: 'out', name: 'Total cash out' }]} />
          <Card title="Cash flow statement" pad={false}><StatementTable st={wb.cashFlow} /></Card>
          <Card title="Collections forecast" pad={false}>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Period</th><th>From</th><th>To</th><th className="right">Expected</th></tr></thead>
                <tbody>{wb.forecast.map((f) => <tr key={f.period}><td>{f.period}</td><td>{date(f.from)}</td><td>{date(f.to)}</td><td className="right num">{money(f.expected)}</td></tr>)}</tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {tab === 'pnl' && (
        <>
          <div className="kpi-grid">
            {wb.profitAndLoss.extras.map((e) => <StatTile key={e.label} label={e.label} value={money(e.value)} tone={e.value < 0 ? 'bad' : undefined} />)}
          </div>
          <ChartCard title="Revenue and operating expenses" subtitle="By month" data={pnlData} xKey="month" kind="bar" series={[{ key: 'revenue', name: 'Revenue' }, { key: 'expenses', name: 'Operating expenses' }]} />
          <Card title="Profit and loss" pad={false}><StatementTable st={wb.profitAndLoss} /></Card>
        </>
      )}

      {tab === 'portfolio' && (
        <>
          <div className="kpi-grid ratios">
            {wb.portfolio.ratios.map((r) => <StatTile key={r.label} label={r.label} value={moneyRatio(r.label) ? money(r.value) : pct(r.value)} />)}
          </div>
          {wb.portfolio.breakdowns.map((b) => <BreakdownCard key={b.title} b={b} />)}
        </>
      )}
    </>
  );
}
