import { FileCheck, IdCard, Package } from 'lucide-react';
import type { PublicInfo } from '../../shared/types.ts';
import { orList } from './selection.ts';

/** The documents a customer brings to the valuation, from the workbook's lists. */
export default function WhatToBring({ info }: { info: PublicInfo }) {
  return (
    <div className="bring-grid">
      <div className="bring-card">
        <IdCard size={22} aria-hidden />
        <div>
          <h3>One form of ID</h3>
          <p>{orList(info.idTypes)}.</p>
        </div>
      </div>
      <div className="bring-card">
        <Package size={22} aria-hidden />
        <div>
          <h3>The item you are pledging</h3>
          <p>We value it with you before your loan is approved.</p>
        </div>
      </div>
      <div className="bring-card">
        <FileCheck size={22} aria-hidden />
        <div>
          <h3>Proof that it is yours</h3>
          <p>{orList(info.ownershipDocs.filter((d) => d !== 'Other'))}.</p>
        </div>
      </div>
    </div>
  );
}
