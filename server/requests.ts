// Loan requests: sent from the public website, or entered by staff for a client at the office.
// They are kept apart from the Excel file (whose rows are formula-driven) so staff can review,
// approve or reject them in the admin panel, give the client an agreement, and then register
// the customer in the workbook. On a server or PC they are all in data/loan-requests.json; on
// Vercel each one is requests/<id>.json in the private Blob store.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { buildAgreement, securitySupports } from '../shared/agreement.ts';
import { addDays, KIN_RELATIONSHIPS, lusakaToday, meetingDays, meetingSlots, phoneKey } from '../shared/application.ts';
import {
  ASSET_HOLDERS, statusChoices, type ApprovalInput, type AssetHolder, type Lists, type LoanDecision, type LoanRequest, type LoanRequestInput,
  type LoanRequestStatus, type NextOfKin, type PublicInfo, type RequestSource, type Settings,
} from '../shared/types.ts';
import { currentProducts } from '../shared/pricing.ts';
import * as blob from './blob.ts';
import { ValidationError } from './errors.ts';
import { describeFiles, removeFiles, storeFiles, type IncomingFile } from './uploads.ts';

export { ValidationError };

const FILE = path.resolve(process.cwd(), 'data', 'loan-requests.json');
const ID = /^WEB-\d{4,}$/;
const blobFile = (id: string) => `requests/${id}.json`;
const idNumber = (id: string) => Number(id.replace(/\D/g, '')) || 0;
const makeId = (n: number) => `WEB-${String(n).padStart(4, '0')}`;

/** Requests saved before documents, next of kin, appointments, staff entry and decisions were added. */
const before: Pick<LoanRequest, 'employer' | 'nextOfKin' | 'meetingDate' | 'meetingTime' | 'files' | 'source' | 'addedBy' | 'decision'> =
  { employer: '', nextOfKin: [], meetingDate: '', meetingTime: '', files: [], source: 'Website', addedBy: '', decision: null };
const upgrade = (r: LoanRequest): LoanRequest => ({ ...before, ...r });

let queue: Promise<unknown> = Promise.resolve();
/** Serialise file writes so two submissions can't overwrite each other. */
const exclusive = <T>(fn: () => Promise<T>): Promise<T> => {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
};

async function diskList(): Promise<LoanRequest[]> {
  try {
    return (JSON.parse(await readFile(FILE, 'utf8')) as LoanRequest[]).map(upgrade);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
}

async function diskSave(all: LoanRequest[]): Promise<void> {
  await mkdir(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(all, null, 2), 'utf8');
  await rename(tmp, FILE);
}

async function blobIds(): Promise<string[]> {
  return (await blob.listNames('requests/'))
    .map((p) => /^requests\/(WEB-\d+)\.json$/.exec(p)?.[1])
    .filter((id): id is string => Boolean(id));
}

export async function listRequests(): Promise<LoanRequest[]> {
  if (!blob.blobEnabled()) return diskList();
  const ids = await blobIds();
  const out: LoanRequest[] = [];
  for (let i = 0; i < ids.length; i += 20) {
    const batch = await Promise.all(ids.slice(i, i + 20).map((id) => blob.readJson<LoanRequest>(blobFile(id))));
    for (const r of batch) if (r) out.push(upgrade(r));
  }
  return out;
}

export async function getRequest(id: string): Promise<LoanRequest | null> {
  if (!ID.test(id)) return null;
  if (!blob.blobEnabled()) return (await diskList()).find((r) => r.id === id) ?? null;
  const r = await blob.readJson<LoanRequest>(blobFile(id));
  return r ? upgrade(r) : null;
}

const text = (v: unknown, max = 120): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.replace(/[, ]/g, '')) : NaN;
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

/**
 * Checks an application. `office`: staff entering it for a client who is with them, so no
 * valuation appointment is booked.
 */
export function validateRequest(body: unknown, info: PublicInfo, { office = false } = {}): LoanRequestInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const oneOf = (field: string, options: string[], required = true): string => {
    const v = text(b[field]);
    if (!v) { if (required) errors[field] = 'Please choose an option.'; return ''; }
    if (options.length && !options.includes(v)) errors[field] = 'Please choose an option from the list.';
    return v;
  };

  const input: LoanRequestInput = {
    customerType: oneOf('customerType', info.customerTypes),
    fullName: text(b.fullName, 100),
    idType: oneOf('idType', info.idTypes),
    idNumber: text(b.idNumber, 40),
    mobile: text(b.mobile, 20).replace(/[^\d+]/g, ''),
    email: text(b.email, 120),
    gender: oneOf('gender', info.genders, false),
    town: text(b.town, 60),
    address: text(b.address, 160),
    occupation: text(b.occupation, 100),
    employer: text(b.employer, 100),
    sector: oneOf('sector', info.sectors, false),
    monthlyIncome: money(b.monthlyIncome),
    nextOfKin: [0, 1].map((i): NextOfKin => {
      const k = (Array.isArray(b.nextOfKin) ? b.nextOfKin[i] ?? {} : {}) as Record<string, unknown>;
      return { name: text(k.name, 100), relationship: text(k.relationship, 40), mobile: text(k.mobile, 20).replace(/[^\d+]/g, '') };
    }),
    productCode: oneOf('productCode', info.products.map((p) => p.code)),
    amount: money(b.amount) ?? 0,
    frequency: oneOf('frequency', info.frequencies),
    purpose: text(b.purpose, 200),
    collateralType: oneOf('collateralType', info.collateralRules.map((c) => c.type)),
    collateralDescription: text(b.collateralDescription, 200),
    collateralValue: money(b.collateralValue),
    meetingDate: text(b.meetingDate, 10),
    meetingTime: text(b.meetingTime, 5),
    consent: b.consent === true,
  };
  if (input.customerType === 'Business') input.employer = '';
  if (office) { input.meetingDate = ''; input.meetingTime = ''; }

  if (input.fullName.length < 3) errors.fullName = 'Please enter your full name.';
  if (input.idNumber.length < 4) errors.idNumber = 'Please enter your ID number.';
  if (!/^\+?\d{9,13}$/.test(input.mobile)) errors.mobile = 'Please enter a valid mobile number, e.g. 0971234567.';
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email)) errors.email = 'Please enter a valid email or leave it blank.';
  if (!input.town) errors.town = 'Please enter your town.';
  if (input.customerType !== 'Business' && input.employer.length < 2) errors.employer = 'Please enter the company you work for, or Self-employed.';
  const seen = new Set([phoneKey(input.mobile)]);
  input.nextOfKin.forEach((k, i) => {
    if (k.name.length < 3) errors[`kin${i}.name`] = 'Please enter their full name.';
    if (!KIN_RELATIONSHIPS.includes(k.relationship)) errors[`kin${i}.relationship`] = 'Please choose how they are related to you.';
    if (!/^\+?\d{9,13}$/.test(k.mobile)) errors[`kin${i}.mobile`] = 'Please enter a valid mobile number.';
    else if (seen.has(phoneKey(k.mobile))) errors[`kin${i}.mobile`] = i === 0 || phoneKey(k.mobile) === phoneKey(input.mobile) ? 'Use their number, not your own.' : 'Use a different person from next of kin 1.';
    seen.add(phoneKey(k.mobile));
  });
  if (office) { /* no appointment */ } else if (!meetingDays().includes(input.meetingDate)) errors.meetingDate = 'Please choose a day to meet us.';
  else if (!meetingSlots(input.meetingDate).includes(input.meetingTime)) errors.meetingTime = 'Please choose a time.';
  if (input.amount < 100) errors.amount = 'Please enter an amount of at least K100.';
  if (input.amount > 10_000_000) errors.amount = 'Please enter a smaller amount.';
  if (input.monthlyIncome !== null && input.monthlyIncome < 0) errors.monthlyIncome = 'Income cannot be negative.';
  if (!input.collateralDescription) errors.collateralDescription = 'Please describe the item you will pledge.';
  if (input.collateralValue !== null && input.collateralValue < 0) errors.collateralValue = 'Value cannot be negative.';
  if (!input.consent) errors.consent = 'We need your consent to process your details.';

  if (Object.keys(errors).length) throw new ValidationError(errors);
  return input;
}

export interface Origin { source: RequestSource; addedBy: string }

function newRequest(id: string, input: LoanRequestInput, files: IncomingFile[], origin: Origin): LoanRequest {
  const now = new Date().toISOString();
  return {
    ...input, id, submittedAt: now, status: 'New', staffNote: '', updatedAt: now, files: describeFiles(files), ...origin, decision: null,
  };
}

export async function addRequest(
  input: LoanRequestInput, files: IncomingFile[], origin: Origin = { source: 'Website', addedBy: '' },
): Promise<LoanRequest> {
  if (!blob.blobEnabled()) {
    return exclusive(async () => {
      const all = await diskList();
      const request = newRequest(makeId(all.reduce((m, r) => Math.max(m, idNumber(r.id)), 0) + 1), input, files, origin);
      try {
        await storeFiles(request.id, files, request.files);
        await diskSave([...all, request]);
        return request;
      } catch (e) {
        await removeFiles(request.id).catch(() => undefined);
        throw e;
      }
    });
  }
  // Claim the next number by creating its file, which fails if it already exists, so two
  // applications sent at the same moment never share a number.
  let n = (await blobIds()).reduce((m, id) => Math.max(m, idNumber(id)), 0) + 1;
  for (let attempt = 0; attempt < 8; attempt++, n++) {
    const request = newRequest(makeId(n), input, files, origin);
    try {
      await blob.writeJson(blobFile(request.id), request, false);
    } catch (e) {
      if (await blob.exists(blobFile(request.id))) continue;
      throw e;
    }
    try {
      await storeFiles(request.id, files, request.files);
      return request;
    } catch (e) {
      await removeFiles(request.id).catch(() => undefined);
      await blob.remove([blobFile(request.id)]).catch(() => undefined);
      throw e;
    }
  }
  throw new Error('Could not give the application a number.');
}

function applyPatch(r: LoanRequest, patch: { status?: unknown; staffNote?: unknown }): void {
  if (patch.status !== undefined && patch.status !== r.status) {
    if (!statusChoices(r.decision).includes(patch.status as LoanRequestStatus)) {
      throw new ValidationError({ status: 'Use Approve or Reject to decide an application. A decision cannot be changed.' });
    }
    r.status = patch.status as LoanRequestStatus;
  }
  if (patch.staffNote !== undefined) r.staffNote = text(patch.staffNote, 1000);
  r.updatedAt = new Date().toISOString();
}

/** Reads, changes and saves one request (one at a time on disk). Returns null if there is none. */
async function change(id: string, fn: (r: LoanRequest) => void): Promise<LoanRequest | null> {
  if (!ID.test(id)) return null;
  if (blob.blobEnabled()) {
    const r = await getRequest(id);
    if (!r) return null;
    fn(r);
    await blob.writeJson(blobFile(id), r);
    return r;
  }
  return exclusive(async () => {
    const all = await diskList();
    const r = all.find((x) => x.id === id);
    if (!r) return null;
    fn(r);
    await diskSave(all);
    return r;
  });
}

export const updateRequest = (id: string, patch: { status?: unknown; staffNote?: unknown }) => change(id, (r) => applyPatch(r, patch));

/** How far ahead staff may plan the disbursement when approving. */
const MAX_DAYS_AHEAD = 60;

function validateApproval(body: unknown, settings: Settings, lists: Pick<Lists, 'frequencies' | 'paymentMethods' | 'conditions'>): ApprovalInput {
  const b = (body ?? {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};
  const today = lusakaToday();
  const input: ApprovalInput = {
    amount: money(b.amount) ?? 0,
    productCode: text(b.productCode, 20),
    frequency: text(b.frequency, 30),
    disbursementDate: text(b.disbursementDate, 10),
    collateralType: text(b.collateralType, 60),
    collateralDescription: text(b.collateralDescription, 200),
    collateralSerial: text(b.collateralSerial, 60),
    collateralValue: money(b.collateralValue) ?? 0,
    collateralCondition: text(b.collateralCondition, 60),
    collateralAccessories: text(b.collateralAccessories, 200),
    heldBy: b.heldBy === 'Borrower' ? 'Borrower' : 'CreditFlow',
    storageLocation: text(b.storageLocation, 100),
    payoutMethod: text(b.payoutMethod, 40),
    note: text(b.note, 500),
  };
  if (b.heldBy !== undefined && !ASSET_HOLDERS.includes(b.heldBy as AssetHolder)) errors.heldBy = 'Choose who keeps the item.';
  if (input.collateralCondition && lists.conditions.length && !lists.conditions.includes(input.collateralCondition)) {
    errors.collateralCondition = 'Choose the condition from the list.';
  }
  if (input.payoutMethod && lists.paymentMethods.length && !lists.paymentMethods.includes(input.payoutMethod)) {
    errors.payoutMethod = 'Choose how the money is paid out.';
  }
  if (input.heldBy === 'Borrower') input.storageLocation = '';
  if (input.amount < 100) errors.amount = 'Enter an amount of at least K100.';
  else if (input.amount > 10_000_000) errors.amount = 'Enter a smaller amount.';
  if (!currentProducts(settings.products).some((p) => p.code === input.productCode)) errors.productCode = 'Choose a term.';
  if (!lists.frequencies.includes(input.frequency)) errors.frequency = 'Choose how it is repaid.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.disbursementDate) || input.disbursementDate < today) {
    errors.disbursementDate = 'Choose today or a later date: the money cannot be paid out before the approval.';
  } else if (input.disbursementDate > addDays(today, MAX_DAYS_AHEAD)) {
    errors.disbursementDate = `Choose a date within ${MAX_DAYS_AHEAD} days.`;
  }
  if (!settings.collateralRules.some((c) => c.type === input.collateralType)) errors.collateralType = 'Choose the type of security.';
  if (input.collateralDescription.length < 3) errors.collateralDescription = 'Describe the item held as security.';
  if (input.collateralValue <= 0) errors.collateralValue = 'Enter the value found when the item was checked.';
  const supports = securitySupports(settings, input.collateralType, input.collateralValue);
  // As on the Loans sheet: above what the security supports only with a reason (the override).
  if (!errors.amount && supports && input.amount > supports.maxLoan && input.note.length < 5) {
    errors.note = `The security supports at most K${supports.maxLoan.toLocaleString('en-GB')}. Lower the amount, or give the reason for lending more here.`;
  }
  if (Object.keys(errors).length) throw new ValidationError(errors, 'Please check the highlighted fields.');
  return input;
}

/**
 * Approves (with the final terms, which become the agreement) or rejects an application.
 * A decision is made once: it cannot be changed or made again.
 */
export function decideRequest(
  id: string, body: unknown, by: string, settings: Settings, lists: Pick<Lists, 'frequencies' | 'paymentMethods' | 'conditions'>,
): Promise<LoanRequest | null> {
  const b = (body ?? {}) as { outcome?: unknown; approval?: unknown; reason?: unknown };
  return change(id, (r) => {
    if (r.decision) {
      const when = new Date(r.decision.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      throw new ValidationError({}, `This application was already ${r.decision.outcome.toLowerCase()} by ${r.decision.by} on ${when}.`);
    }
    if (r.status === 'Not proceeding' || r.status === 'Registered in Excel') {
      throw new ValidationError({}, `This application is marked "${r.status}". Set its status back to New or Contacted first.`);
    }
    const at = new Date().toISOString();
    let decision: LoanDecision;
    if (b.outcome === 'Approved') {
      const input = validateApproval(b.approval, settings, lists);
      decision = { outcome: 'Approved', by, at, reason: input.note, agreement: buildAgreement(r.id, input, settings, lusakaToday()) };
    } else if (b.outcome === 'Rejected') {
      const reason = text(b.reason, 500);
      if (reason.length < 5) throw new ValidationError({ reason: 'Give the reason, so the client can be told why.' }, 'Please give a reason.');
      decision = { outcome: 'Rejected', by, at, reason, agreement: null };
    } else {
      throw new ValidationError({}, 'Invalid request.');
    }
    r.decision = decision;
    r.status = decision.outcome;
    r.updatedAt = at;
  });
}
