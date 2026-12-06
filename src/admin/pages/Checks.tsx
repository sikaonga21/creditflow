import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, PageHeader, StatTile } from '../../components/ui.tsx';
import { count } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

export default function ChecksPage() {
  const { wb } = useAdmin();
  const errors = wb.checks.filter((c) => c.result === 'ERROR');
  const review = wb.checks.filter((c) => c.result === 'REVIEW');
  const sorted = [...wb.checks].sort((a, b) => rank(a.result) - rank(b.result) || a.no - b.no);
  return (
    <>
      <PageHeader title="System checks" subtitle="The workbook's own error and reconciliation controls. Every line should read OK. Fix errors in Excel, then reload." />
      <div className="kpi-grid">
        <StatTile label="Errors" value={count(errors.length)} tone={errors.length ? 'bad' : 'good'} hint="Fix before relying on reports" />
        <StatTile label="To review" value={count(review.length)} tone={review.length ? 'warn' : undefined} hint="Needs a human decision" />
        <StatTile label="Passing" value={count(wb.checks.length - errors.length - review.length)} hint={`of ${wb.checks.length} checks`} />
      </div>
      <Card pad={false}>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>#</th><th>Check</th><th className="right">Count / difference</th><th>Result</th><th>Where to fix</th></tr></thead>
            <tbody>
              {sorted.map((c) => (
                <tr key={c.no}>
                  <td className="num">{c.no}</td>
                  <td>{c.check}</td>
                  <td className="right num">{count(c.count)}</td>
                  <td><StatusBadge status={c.result} /></td>
                  <td className="muted">{c.whereToFix}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

const rank = (r: string) => (r === 'ERROR' ? 0 : r === 'REVIEW' ? 1 : 2);
