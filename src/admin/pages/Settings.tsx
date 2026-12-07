import StatusBadge from '../../components/StatusBadge.tsx';
import { Card, Facts, PageHeader } from '../../components/ui.tsx';
import { currentProducts } from '../../../shared/pricing.ts';
import { date, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

export default function SettingsPage() {
  const { wb, canUpload } = useAdmin();
  const s = wb.settings;
  const l = wb.lists;
  const onOffer = new Set(currentProducts(s.products).map((p) => p.code));
  const lists: [string, string[]][] = [
    ['Loan officers', l.officers], ['Payment methods', l.paymentMethods], ['Receipt types', l.receiptTypes],
    ['Ownership evidence', l.ownershipDocs], ['Collateral condition', l.conditions], ['Sectors', l.sectors],
    ['ID types', l.idTypes], ['Customer statuses', l.customerStatuses], ['Decisions', l.decisions], ['Repayment frequencies', l.frequencies],
  ];
  return (
    <>
      <PageHeader
        title="Settings"
        subtitle={canUpload
          ? 'Read from the Settings and Lists sheets. Change them in Excel, save, then use Upload workbook; the website shows the new values straight away.'
          : 'Read from the Settings and Lists sheets. Change them in Excel; the website picks up the new values automatically.'}
      />
      <div className="grid-2col">
        <Card title="Business">
          <Facts cols={1} items={[
            ['Business name', s.businessName], ['Address', s.address], ['Phone', s.phone],
            ['Lending licence number', s.licenceNumber || <StatusBadge status="Missing" tone="warn" />],
            ['Report date', date(s.reportDate)], ['Opening cash & bank', money(s.openingCash)], ['First report month', date(s.firstReportMonth)],
          ]} />
        </Card>
        <Card title="Credit policy">
          <Facts cols={1} items={[
            ['Processing fee', pct(s.processingFeeRate)], ['Max repayment / disposable income', pct(s.maxRepaymentBurden, 0)],
            ['Minimum score to approve', pct(s.minApproveScore, 0)], ['Refer below score', pct(s.referScore, 0)],
            ["Days overdue before 'Default'", `${s.defaultDays} days`], ["'Maturing soon' window", `${s.maturingSoonDays} days`],
            ['Annual rate reference threshold', pct(s.annualRateThreshold, 0)],
          ]} />
        </Card>
      </div>

      <div className="grid-2col">
        <Card title="Loan products" pad={false}>
          <table className="data-table">
            <thead><tr><th>Code</th><th>Name</th><th className="right">Term</th><th className="right">Rate for term</th><th className="right">Annualised</th><th>On offer</th><th /></tr></thead>
            <tbody>
              {s.products.map((p) => {
                const offered = onOffer.has(p.code);
                return (
                  <tr key={p.code} className={offered ? undefined : 'muted'}>
                    <td>{p.code}</td><td>{p.name}</td><td className="right num">{p.termDays} days</td>
                    <td className="right num">{pct(p.rate, 0)}</td><td className="right num">{pct(p.annualised, 0)}</td>
                    <td>{offered ? 'Website and new approvals' : 'Replaced (older loans only)'}</td>
                    <td>{p.annualised > s.annualRateThreshold ? <StatusBadge status="Legal review" tone="warn" /> : <StatusBadge status="OK" />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="card-foot muted small">
            To change a rate, add a new code for that term below the old one in the workbook's Settings sheet and upload the workbook.
            The newest code for each term is offered; older codes stay for the loans that use them.
          </p>
        </Card>
        <Card title="Collateral rules" pad={false}>
          <table className="data-table">
            <thead><tr><th>Type</th><th className="right">Forced-sale haircut</th><th className="right">Max LTV on FSV</th><th className="right">Lend up to (of value)</th></tr></thead>
            <tbody>
              {s.collateralRules.map((r) => (
                <tr key={r.type}><td>{r.type}</td><td className="right num">{pct(r.haircut, 0)}</td><td className="right num">{pct(r.maxLtv, 0)}</td><td className="right num">{pct((1 - r.haircut) * r.maxLtv)}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Loss provisioning" pad={false}>
          <table className="data-table">
            <thead><tr><th>Days-overdue bucket</th><th className="right">From (days)</th><th className="right">Provision</th></tr></thead>
            <tbody>{s.provisionBuckets.map((b) => <tr key={b.bucket}><td>{b.bucket}</td><td className="right num">{b.fromDays}</td><td className="right num">{pct(b.rate, 0)}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card title="Cash book categories" pad={false}>
          <table className="data-table">
            <thead><tr><th>Category</th><th>Class</th></tr></thead>
            <tbody>{s.cashCategories.map((c) => <tr key={c.category}><td>{c.category}</td><td>{c.class}</td></tr>)}</tbody>
          </table>
        </Card>
      </div>

      <Card title="Dropdown lists">
        <div className="list-grid">
          {lists.map(([name, values]) => (
            <div key={name}>
              <h3>{name}</h3>
              <ul className="chips">{values.map((v) => <li key={v}>{v}</li>)}</ul>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
