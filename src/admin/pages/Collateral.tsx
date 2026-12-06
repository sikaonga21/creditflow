import { useState } from 'react';
import { Link } from 'react-router';
import type { CollateralItem } from '../../../shared/types.ts';
import DataTable, { type Column } from '../../components/DataTable.tsx';
import StatusBadge from '../../components/StatusBadge.tsx';
import { Drawer, Facts, PageHeader, StatTile } from '../../components/ui.tsx';
import { count, date, money, pct } from '../../lib/format.ts';
import { useAdmin } from '../data.tsx';

export const collateralColumns: Column<CollateralItem>[] = [
  { key: 'id', header: 'ID', value: (k) => k.id },
  { key: 'app', header: 'Application', value: (k) => k.applicationId },
  { key: 'customer', header: 'Customer', value: (k) => k.customer, render: (k) => <b>{k.customer}</b>, minWidth: 140 },
  { key: 'type', header: 'Type', value: (k) => k.type },
  { key: 'description', header: 'Description', value: (k) => k.description, minWidth: 140 },
  { key: 'serial', header: 'Serial / reg. no.', value: (k) => k.serial },
  { key: 'market', header: 'Market value', value: (k) => k.marketValue, kind: 'money', sum: true },
  { key: 'fsv', header: 'Forced-sale value', value: (k) => k.forcedSaleValue, kind: 'money', sum: true },
  { key: 'maxLoan', header: 'Max loan', value: (k) => k.maxLoan, kind: 'money', sum: true },
  { key: 'location', header: 'Location', value: (k) => k.storageLocation },
  { key: 'loan', header: 'Loan', value: (k) => k.loanId },
  { key: 'status', header: 'Status', value: (k) => k.status, render: (k) => <StatusBadge status={k.status} /> },
  { key: 'check', header: 'Record check', value: (k) => k.recordCheck, render: (k) => <StatusBadge status={k.recordCheck} /> },
];

export default function CollateralPage() {
  const { wb } = useAdmin();
  const [open, setOpen] = useState<CollateralItem | null>(null);
  const held = wb.collateral.filter((k) => !/released|sold/i.test(k.status));
  const sum = (f: (k: CollateralItem) => number | null) => held.reduce((t, k) => t + (f(k) ?? 0), 0);

  return (
    <>
      <PageHeader title="Collateral" subtitle={`${count(wb.collateral.length)} items registered · ${count(held.length)} held in custody`} />
      <div className="kpi-grid">
        <StatTile label="Items held" value={count(held.length)} />
        <StatTile label="Market value held" value={money(sum((k) => k.marketValue))} />
        <StatTile label="Forced-sale value held" value={money(sum((k) => k.forcedSaleValue))} />
        <StatTile label="Ready for release" value={count(wb.collateral.filter((k) => k.status === 'Ready for Release').length)} tone={wb.arrears.release.length ? 'warn' : undefined} />
      </div>
      <DataTable
        rows={wb.collateral}
        columns={collateralColumns}
        rowKey={(k) => k.id}
        onRowClick={setOpen}
        selectedKey={open?.id}
        filters={['status', 'type']}
        csvName="collateral"
        emptyText="No collateral registered yet."
      />
      {open && (
        <Drawer title={`${open.id} · ${open.description}`} subtitle={`${open.type} pledged by ${open.customer}`} onClose={() => setOpen(null)}>
          <Facts items={[
            ['Status', <StatusBadge status={open.status} />], ['Record check', <StatusBadge status={open.recordCheck} />],
            ['Application', <Link to={`/admin/applications/${open.applicationId}`}>{open.applicationId}</Link>],
            ['Loan', open.loanId && <Link to={`/admin/loans/${open.loanId}`}>{open.loanId}</Link>],
            ['Serial / registration', open.serial], ['Ownership evidence', open.ownershipEvidence],
            ['Condition', open.condition], ['Registry (PACRA) ref', open.registryRef],
            ['Valuation date', open.valuationDate && date(open.valuationDate)], ['Valued by', open.valuedBy],
            ['Market value', money(open.marketValue)], ['Forced-sale value', money(open.forcedSaleValue)],
            ['Max LTV', pct(open.maxLtv, 0)], ['Max loan supported', money(open.maxLoan)],
            ['Received into custody', open.custodyDate && date(open.custodyDate)], ['Storage location', open.storageLocation],
            ['Release date', open.releaseDate && date(open.releaseDate)], ['Released to', open.releasedTo],
            ['Released by', open.releasedBy], ['Enforcement notice', open.enforcementNoticeDate && date(open.enforcementNoticeDate)],
            ['Sale date', open.saleDate && date(open.saleDate)],
          ]} />
        </Drawer>
      )}
    </>
  );
}
