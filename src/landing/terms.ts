// The office's late-payment and collateral policy, from its "Loan information & terms summary".
// The printed agreement form (agreement-template.pdf) has the same terms in sections 4.2–4.7.
export interface PolicyItem {
  title: string;
  text: string;
}

export const LATE_CHARGE = 'If a scheduled payment is missed, a one-time charge of 5% of the overdue amount is applied. This charge does not compound.';

export const LOAN_POLICY: PolicyItem[] = [
  {
    title: 'No early settlement penalty',
    text: 'You may repay or settle your loan balance before the due date at any time, without any additional charges or penalties.',
  },
  { title: 'Late payment charge', text: LATE_CHARGE },
  {
    title: 'Default notice period (7 days)',
    text: 'Should a loan default occur, CreditFlow will issue a formal written default notice giving you 7 calendar days to cure the default and settle the outstanding balance.',
  },
  {
    title: 'Collateral realisation and sale',
    text: 'If the default is not cured within the 7-day notice period, CreditFlow has the legal right to repossess and sell the pledged asset to recover the outstanding principal, interest and lawful costs. Any surplus from the sale, after the account is settled in full, is returned to you in accordance with the law.',
  },
];
