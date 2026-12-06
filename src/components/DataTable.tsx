import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { count, date, money, pct } from '../lib/format.ts';

export type CellValue = string | number | null | undefined;

export interface Column<T> {
  key: string;
  header: string;
  value: (row: T) => CellValue;
  /** Default rendering when no render() is given. */
  kind?: 'text' | 'money' | 'count' | 'pct' | 'date';
  render?: (row: T) => ReactNode;
  align?: 'left' | 'right';
  /** Show a total of this column in the footer. */
  sum?: boolean;
  minWidth?: number;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  selectedKey?: string | null;
  filters?: string[];
  initialSort?: { key: string; dir: 'asc' | 'desc' };
  pageSize?: number;
  csvName?: string;
  emptyText?: string;
  searchPlaceholder?: string;
  toolbar?: ReactNode;
  compact?: boolean;
}

function formatCell(kind: Column<unknown>['kind'], v: CellValue): ReactNode {
  if (v === null || v === undefined || v === '') return <span className="muted">–</span>;
  switch (kind) {
    case 'money': return typeof v === 'number' ? money(v) : v;
    case 'count': return typeof v === 'number' ? count(v) : v;
    case 'pct': return typeof v === 'number' ? pct(v) : v;
    case 'date': return typeof v === 'string' ? date(v) : v;
    default: return v;
  }
}

const csvEscape = (v: CellValue) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export default function DataTable<T>({
  rows, columns, rowKey, onRowClick, selectedKey, filters = [], initialSort, pageSize = 25, csvName,
  emptyText = 'Nothing here yet.', searchPlaceholder = 'Search…', toolbar, compact,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);

  const colByKey = useMemo(() => new Map(columns.map((c) => [c.key, c])), [columns]);

  const filterOptions = useMemo(() => filters.map((k) => {
    const col = colByKey.get(k);
    const values = new Set<string>();
    if (col) for (const r of rows) { const v = col.value(r); if (v !== null && v !== undefined && v !== '') values.add(String(v)); }
    return { key: k, label: col?.header ?? k, options: [...values].sort() };
  }), [filters, rows, colByKey]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let out = rows.filter((r) => {
      for (const [k, v] of Object.entries(filterValues)) {
        if (v && String(colByKey.get(k)?.value(r) ?? '') !== v) return false;
      }
      if (!q) return true;
      return columns.some((c) => String(c.value(r) ?? '').toLowerCase().includes(q));
    });
    if (sort) {
      const col = colByKey.get(sort.key);
      if (col) {
        const dir = sort.dir === 'asc' ? 1 : -1;
        out = [...out].sort((a, b) => {
          const va = col.value(a), vb = col.value(b);
          if (va === vb) return 0;
          if (va === null || va === undefined || va === '') return 1;
          if (vb === null || vb === undefined || vb === '') return -1;
          return (typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), undefined, { numeric: true })) * dir;
        });
      }
    }
    return out;
  }, [rows, columns, query, filterValues, sort, colByKey]);

  const pages = Math.max(1, Math.ceil(visible.length / pageSize));
  const current = Math.min(page, pages - 1);
  const shown = visible.slice(current * pageSize, current * pageSize + pageSize);
  const sums = columns.some((c) => c.sum);

  const toggleSort = (key: string) => {
    setSort((s) => (s?.key === key ? (s.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' }));
  };

  const exportCsv = () => {
    const lines = [columns.map((c) => csvEscape(c.header)).join(','), ...visible.map((r) => columns.map((c) => csvEscape(c.value(r))).join(','))];
    const blob = new Blob([`﻿${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${csvName ?? 'export'}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className={`table-card${compact ? ' compact' : ''}`}>
      {!compact && (
        <div className="table-toolbar">
          <label className="search">
            <Search size={16} aria-hidden />
            <input
              className="input"
              type="search"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setPage(0); }}
              aria-label="Search table"
            />
          </label>
          {filterOptions.map((f) => (
            <select
              key={f.key}
              className="select filter"
              value={filterValues[f.key] ?? ''}
              onChange={(e) => { setFilterValues((fv) => ({ ...fv, [f.key]: e.target.value })); setPage(0); }}
              aria-label={`Filter by ${f.label}`}
            >
              <option value="">All {f.label.toLowerCase()}</option>
              {f.options.map((o) => <option key={o}>{o}</option>)}
            </select>
          ))}
          <div className="toolbar-end">
            {toolbar}
            {csvName && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={exportCsv} disabled={!visible.length}>
                <Download size={15} aria-hidden /> CSV
              </button>
            )}
          </div>
        </div>
      )}
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                return (
                  <th
                    key={c.key}
                    className={c.align === 'right' || (c.kind && c.kind !== 'text' && c.kind !== 'date') ? 'right' : ''}
                    style={c.minWidth ? { minWidth: c.minWidth } : undefined}
                    aria-sort={active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    <button type="button" onClick={() => toggleSort(c.key)}>
                      {c.header}
                      {active && (sort!.dir === 'asc' ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />)}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 ? (
              <tr><td colSpan={columns.length} className="empty-cell">{rows.length ? 'No rows match your search.' : emptyText}</td></tr>
            ) : shown.map((r) => {
              const k = rowKey(r);
              return (
                <tr
                  key={k}
                  className={`${onRowClick ? 'clickable' : ''}${selectedKey === k ? ' selected' : ''}`}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter') onRowClick(r); } : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                >
                  {columns.map((c) => (
                    <td key={c.key} className={c.align === 'right' || (c.kind && c.kind !== 'text' && c.kind !== 'date') ? 'right num' : ''}>
                      {c.render ? c.render(r) : formatCell(c.kind, c.value(r))}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {sums && visible.length > 0 && (
            <tfoot>
              <tr>
                {columns.map((c, i) => (
                  <td key={c.key} className={c.sum ? 'right num' : ''}>
                    {c.sum
                      ? formatCell(c.kind, visible.reduce((t, r) => t + (Number(c.value(r)) || 0), 0))
                      : i === 0 ? `Total (${count(visible.length)})` : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {!compact && visible.length > pageSize && (
        <div className="table-pager">
          <span className="muted">{current * pageSize + 1}–{Math.min(visible.length, (current + 1) * pageSize)} of {count(visible.length)}</span>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => setPage(current - 1)} disabled={current === 0} aria-label="Previous page"><ChevronLeft size={18} /></button>
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => setPage(current + 1)} disabled={current >= pages - 1} aria-label="Next page"><ChevronRight size={18} /></button>
        </div>
      )}
    </div>
  );
}
