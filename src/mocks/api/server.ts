import type {
  DispatchStats,
  DocumentType,
  FeedbackItem,
  PublicRider,
  Ride,
  RiderDocument,
  ReportStatus,
  RiderStats,
  RideStatus,
  Ticket,
  TicketCategory,
  TicketMessage,
  TicketPriority,
  TicketStatus,
  WalletTransaction,
} from '@/api/types';
import { AREAS, type AreaId } from '@/auth/permissions';
import { pinProblem } from '@/lib/pin';
import { matchesSearch } from '@/lib/search';
import { recordAudit } from './audit';
import {
  createMockDb,
  nudge,
  riderMoney,
  type MockAccount,
  type MockDb,
  type MockDoc,
  type MockRole,
  type MockSession,
  type MockRider,
  type MockUser,
} from './data';

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message = code,
  ) {
    super(message);
  }
}

type Ctx = {
  db: MockDb;
  method: string;
  url: URL;
  body: unknown;
  me: MockAccount | null;
  sid: string | null;
};
type Handler = (ctx: Ctx, params: string[]) => unknown;

const DAY = 86_400_000;
const STAFF = new Set(['admin', 'operator']);
const TERMINAL: RideStatus[] = ['completed', 'cancelled'];
const PATCHABLE = ['name', 'email', 'address', 'dob', 'vehicle', 'plate', 'photoUrl', 'cnic', 'license'] as const;

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const need = (ctx: Ctx, ...roles: MockAccount['role'][]) => {
  if (!ctx.me) throw new HttpError(401, 'unauthorized');
  if (roles.length && !roles.includes(ctx.me.role)) throw new HttpError(403, 'forbidden');
  return ctx.me;
};
const staff = (ctx: Ctx) => need(ctx, 'admin', 'operator');
const body = <T>(ctx: Ctx) => (ctx.body ?? {}) as T;
const find = <T>(x: T | undefined): T => {
  if (x === undefined) throw new HttpError(404, 'not-found');
  return x;
};

const REPORT_STATUSES: ReportStatus[] = ['open', 'reviewing', 'closed'];
const REPORT_ORDER: Record<ReportStatus, number> = { open: 0, reviewing: 1, closed: 2 };

const TICKET_STATUSES: TicketStatus[] = ['open', 'pending', 'resolved'];
const TICKET_CATEGORIES: TicketCategory[] = ['ride', 'payment', 'rider', 'lost', 'account', 'other'];
const TICKET_PRIORITIES: TicketPriority[] = ['high', 'medium', 'low'];

const DAILY_REFUND_LIMIT = 5000;
const DISPATCH_DAYS = 30;

function dispatchStats(rides: Ride[], now: number): DispatchStats {
  const decided = rides.filter(
    (r) => r.status !== 'matching' && Date.parse(r.createdAt) >= now - DISPATCH_DAYS * 86_400_000,
  );
  const accepted = decided.filter((r) => r.rider).length;
  const avg = (at: (r: Ride) => string | null) => {
    const xs = decided.flatMap((r) => {
      const v = at(r);
      return v ? [Date.parse(v) - Date.parse(r.createdAt)] : [];
    });
    return xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : null;
  };
  const acceptMs = avg((r) => r.acceptedAt);
  const pickupMs = avg((r) => r.arrivedAt);
  return {
    days: DISPATCH_DAYS,
    requested: decided.length,
    accepted,
    acceptRatePct: decided.length ? Math.round((accepted / decided.length) * 100) : null,
    avgAcceptSeconds: acceptMs === null ? null : Math.round(acceptMs / 1000),
    avgPickupMinutes: pickupMs === null ? null : Math.round(pickupMs / 6000) / 10,
  };
}

function refundBody(ctx: Ctx) {
  const { amount, reason } = body<{ amount?: unknown; reason?: unknown }>(ctx);
  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount <= 0)
    throw new HttpError(400, 'invalid-body', 'amount must be a positive whole number of PKR.');
  return { amount, reason: ticketText(reason, 'reason', 200) };
}

function applyRefund(
  ctx: Ctx,
  customerId: string,
  amount: number,
  txn: Pick<WalletTransaction, 'txnId' | 'type' | 'rideId' | 'reason'>,
) {
  const me = staff(ctx);
  const key = `${me.id}#${new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 10)}`;
  const spent = ctx.db.refundDays.get(key) ?? 0;
  if (spent + amount > DAILY_REFUND_LIMIT)
    throw new HttpError(
      409,
      'refund-limit-reached',
      `You can give PKR ${Math.max(0, DAILY_REFUND_LIMIT - spent)} more today.`,
    );
  ctx.db.refundDays.set(key, spent + amount);
  const balanceAfter = (ctx.db.wallets.get(customerId) ?? 0) + amount;
  ctx.db.wallets.set(customerId, balanceAfter);
  const transaction: WalletTransaction = {
    ...txn,
    amount,
    currency: 'PKR',
    balanceAfter,
    createdAt: new Date().toISOString(),
    actorId: me.id,
  };
  return { transaction, walletBalance: balanceAfter };
}

const staffName = (ctx: Ctx, id: string) => ctx.db.users.find((u) => u.userId === id)?.name ?? 'Support';

function visibleTicket(ctx: Ctx, id: string) {
  const me = need(ctx);
  const ticket = ctx.db.tickets.find((x) => x.ticketId === id);
  if (!ticket || (!STAFF.has(me.role) && ticket.userId !== me.id)) throw new HttpError(404, 'not-found');
  return ticket;
}

function ticketText(raw: unknown, field: string, max: number) {
  if (typeof raw !== 'string' || !raw.trim()) throw new HttpError(400, 'invalid-body', `${field} is required.`);
  if (raw.trim().length > max) throw new HttpError(400, 'invalid-body', `${field} is too long.`);
  return raw.trim();
}

function ticketParty(ctx: Ctx, from: Ticket['from'], userId: string) {
  const p =
    from === 'rider'
      ? ctx.db.riders.find((r) => r.userId === userId)
      : ctx.db.users.find((u) => u.userId === userId && u.role === 'customer');
  if (!p) throw new HttpError(404, 'not-found', `No ${from} with that id.`);
  return { name: p.name, phone: p.phone };
}

function searchQuery(ctx: Ctx) {
  const q = ctx.url.searchParams.get('q')?.trim();
  if (q && q.length > 100) throw new HttpError(400, 'invalid-query');
  return q || undefined;
}

function page<T>(ctx: Ctx, items: T[]) {
  const limit = Math.min(100, Number(ctx.url.searchParams.get('limit') ?? 20));
  const offset = Number(ctx.url.searchParams.get('cursor') ?? 0);
  const next = offset + limit;
  return { items: items.slice(offset, next), nextCursor: next < items.length ? String(next) : null };
}

const publicRider = (r: MockRider): PublicRider => ({ ...r });
const normPhone = (raw: string) => {
  const p = raw.replace(/[^\d+]/g, '');
  return /^03\d{9}$/.test(p) ? `+92${p.slice(1)}` : /^92\d{10}$/.test(p) ? `+${p}` : p;
};
const riderById = (ctx: Ctx, id: string) => find(ctx.db.riders.find((r) => r.userId === id));
const rideById = (ctx: Ctx, id: string) => {
  const ride = find(ctx.db.rides.find((r) => r.rideId === id));
  const me = need(ctx);
  if (me.role === 'rider' && ride.rider?.riderId !== me.id) throw new HttpError(404, 'not-found');
  if (me.role === 'customer' && ride.customer.userId !== me.id) throw new HttpError(404, 'not-found');
  return ride;
};
const selfOrStaff = (ctx: Ctx, id: string) => {
  const me = need(ctx);
  if (!STAFF.has(me.role) && me.id !== id) throw new HttpError(403, 'forbidden');
};

const sinceOf = (range: string | null) =>
  range === 'today'
    ? new Date().setHours(0, 0, 0, 0)
    : range === '7d'
      ? Date.now() - 7 * DAY
      : range === '90d'
        ? Date.now() - 90 * DAY
        : range === 'all'
          ? 0
          : Date.now() - 30 * DAY;
const dayKey = (iso: string, monthly: boolean) => {
  const d = new Date(iso);
  const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  return monthly ? m : `${m}-${String(d.getDate()).padStart(2, '0')}`;
};
const dist = (ratings: number[]) => {
  const out = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
  for (const r of ratings) out[String(r) as keyof typeof out]++;
  return {
    average: ratings.length ? +(ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(2) : null,
    count: ratings.length,
    distribution: out,
  };
};
const topAreas = (rides: Ride[]) => {
  const m = new Map<string, number>();
  for (const r of rides) if (r.pickup.address) m.set(r.pickup.address, (m.get(r.pickup.address) ?? 0) + 1);
  return [...m]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, rides]) => ({ label, rides }));
};

function trend<K extends string>(rides: Ride[], monthly: boolean, key: K, value: (r: Ride) => number) {
  const m = new Map<string, { bucket: string; completed: number; cancelled: number } & Record<K, number>>();
  for (const r of rides) {
    const b = dayKey(r.createdAt, monthly);
    const row = m.get(b) ?? ({ bucket: b, completed: 0, cancelled: 0, [key]: 0 } as never);
    if (r.status === 'completed') {
      row.completed++;
      (row as Record<K, number>)[key] += value(r);
    } else if (r.status === 'cancelled') row.cancelled++;
    m.set(b, row);
  }
  return [...m.values()].sort((a, b) => a.bucket.localeCompare(b.bucket));
}

const setPin = (ctx: Ctx, id: string) => {
  const { pin } = body<{ pin?: unknown }>(ctx);
  const problem = typeof pin === 'string' ? pinProblem(pin) : 'Enter a 6-digit PIN.';
  if (problem) throw new HttpError(400, 'weak-pin', problem);
  find(ctx.db.accounts.find((a) => a.id === id)).secret = pin as string;
};
const toDoc = ({ riderId, blob: _b, ...d }: MockDoc): RiderDocument => ({
  ...d,
  downloadUrl: `/v1/riders/${riderId}/documents/${d.docId}/content`,
});

const placeholderDoc = (d: MockDoc, name: string) =>
  new Blob(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><rect width="640" height="400" rx="24" fill="#e6f6f4"/><rect x="24" y="24" width="592" height="352" rx="16" fill="none" stroke="#00a499" stroke-width="4" stroke-dasharray="12 8"/><text x="320" y="180" font-family="sans-serif" font-size="30" fill="#00756d" text-anchor="middle">${d.type.replace(/_/g, ' ')}</text><text x="320" y="230" font-family="sans-serif" font-size="22" fill="#3f6b64" text-anchor="middle">${name} · sample document</text></svg>`,
    ],
    { type: 'image/svg+xml' },
  );

function login(ctx: Ctx, role: 'staff' | 'rider', phone: string, secret: string) {
  const acc = ctx.db.accounts.find(
    (a) =>
      normPhone(a.phone) === normPhone(phone) &&
      a.secret === secret &&
      (role === 'rider' ? a.role === 'rider' : STAFF.has(a.role)),
  );
  if (!acc) throw new HttpError(401, 'invalid-credentials', 'Wrong phone or password');
  return acc;
}

const issue = (id: string) => `mock.${id}.${Math.random().toString(36).slice(2)}`;
const tokenOwner = (t: string) => (t.startsWith('mock.') ? t.split('.')[1] : undefined);
const tokenSid = (t: string) => t.split('.')[2] ?? null;
const dropSessions = (db: MockDb, hit: (x: MockSession) => boolean) => {
  const gone = db.sessions.filter(hit);
  db.revokedSessions.push(...gone.map((x) => x.id));
  db.sessions = db.sessions.filter((x) => !hit(x));
  return gone.length;
};
// The mock DB lives in memory, so a page reload forgets every session. Bring back any that was
// not revoked, so a reload keeps you signed in while a sign-out from the Staff page still bites.
const liveSession = (db: MockDb, staffId: string, sid: string | null) => {
  if (!sid || db.revokedSessions.includes(sid)) return false;
  if (!db.sessions.some((x) => x.id === sid)) {
    const at = new Date().toISOString();
    db.sessions.push({ id: sid, staffId, device: 'Web browser', ip: null, createdAt: at, lastSeenAt: at });
  }
  return true;
};
// Same allow-list as rydee-backend shared/admin/router.js PWD_CHANGE_ALLOWED.
const PWD_CHANGE_ALLOWED = new Set(['POST /admin/me/password', 'POST /admin/auth/sign-out', 'GET /admin/me']);

function staffMe(ctx: Ctx) {
  if (!ctx.me || !STAFF.has(ctx.me.role)) throw new HttpError(401, 'UNAUTHENTICATED', 'Sign in again.');
  return ctx.me;
}

// Same rule as rydee-backend: the admin role always resolves to every area, others read their role.
function toMe(ctx: Ctx, acc: MockAccount) {
  const u = find(ctx.db.users.find((x) => x.userId === acc.id));
  const role = ctx.db.roles.find((r) => r.id === acc.roleId);
  return {
    userId: acc.id,
    name: u.name,
    phone: acc.phone,
    email: u.email ?? null,
    roleId: acc.roleId ?? null,
    roleName: role?.name ?? null,
    areas: acc.roleId === 'admin' ? AREAS.map((a) => a.id) : (role?.areas ?? []),
    mustChangePassword: acc.mustChangePassword === true,
  };
}

function inArea(ctx: Ctx, area: AreaId) {
  const me = staffMe(ctx);
  if (!toMe(ctx, me).areas.includes(area)) throw new HttpError(403, 'FORBIDDEN', 'Not allowed');
  return me;
}

function adminPage<T>(ctx: Ctx, items: T[]) {
  const limit = Math.min(100, Number(ctx.url.searchParams.get('limit') ?? 25));
  const offset = Number(ctx.url.searchParams.get('cursor') ?? 0);
  const next = offset + limit;
  return json(200, {
    data: items.slice(offset, next),
    meta: { nextCursor: next < items.length ? String(next) : null, total: items.length },
  });
}

const ADMIN_STATUS: Record<RideStatus, string> = {
  matching: 'requested',
  accepted: 'to_pickup',
  arrived: 'arrived',
  in_progress: 'on_trip',
  completed: 'completed',
  cancelled: 'cancelled',
};
const adminPlace = (e: Ride['pickup']) => ({ name: e.address ?? null, area: null, lat: e.lat, lon: e.lng });
const pkDay = (ms: number) => new Date(ms + 5 * 3_600_000).toISOString().slice(0, 10);

// Shapes of rydee-backend src/shared/admin/format.js rideSummary / ride.
function adminRideSummary(r: Ride) {
  return {
    id: r.rideId,
    rideNo: r.rideCode,
    createdAt: r.createdAt,
    status: ADMIN_STATUS[r.status],
    rawStatus: null,
    type: 'bike',
    customer: { id: r.customer.userId, name: r.customer.name },
    rider: r.rider ? { id: r.rider.riderId, name: r.rider.name } : null,
    pickup: adminPlace(r.pickup),
    dropoff: adminPlace(r.dropoff),
    total: r.fare.amount,
    pay: 'cash',
    flags: { sos: false, report: false },
    riderCancelCount: 0,
  };
}

function adminRide(r: Ride) {
  return {
    ...adminRideSummary(r),
    timeline: {
      requestedAt: r.createdAt,
      acceptedAt: r.acceptedAt,
      arrivedAt: r.arrivedAt,
      startedAt: r.startedAt,
      completedAt: r.completedAt,
      endedAt: r.status === 'cancelled' ? r.updatedAt : r.completedAt,
    },
    fare: {
      km: r.distanceKm,
      mins: r.etaMinutes,
      total: r.fare.amount,
      feePct: r.payment?.commissionPct ?? null,
      fee: r.payment?.platformFee ?? null,
      riderEarns: r.payment?.riderNet ?? null,
      pay: 'cash',
    },
    cancel: r.status === 'cancelled' ? adminCancel(r) : null,
    riderCancels: [],
    rating: r.rating,
    pin: null,
    sosId: null,
    reportId: null,
    ticketIds: [],
  };
}

const CANCEL_CODES = ['customer_asked', 'rider_problem', 'safety', 'other'];
function adminCancel(r: Ride) {
  const by = r.cancelledBy === 'system' ? 'staff' : (r.cancelledBy ?? 'staff');
  const coded = CANCEL_CODES.includes(r.cancelReason ?? '');
  return { by, reasonCode: coded ? r.cancelReason! : 'other', note: coded ? '' : (r.cancelReason ?? '') };
}

const adminRideById = (ctx: Ctx, id: string) => find(ctx.db.rides.find((r) => r.rideId === id || r.rideCode === id));
const newestFirst = (rides: Ride[]) => [...rides].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
const ADMIN_TABS: Record<string, RideStatus[]> = {
  live: ['matching', 'accepted', 'arrived', 'in_progress'],
  completed: ['completed'],
  missed: ['cancelled'],
};

const adminRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/rides',
    (ctx) => {
      inArea(ctx, 'rides');
      const q = ctx.url.searchParams;
      const tab = ADMIN_TABS[q.get('tab') ?? ''];
      const to = q.get('to') ?? pkDay(Date.now());
      const from = q.get('from') ?? pkDay(Date.now() - 6 * DAY);
      if ((Date.parse(to) - Date.parse(from)) / DAY + 1 > 31)
        throw new HttpError(400, 'RANGE_TOO_LARGE', 'Range exceeds 31 days');
      const rows = ctx.db.rides.filter((r) => {
        if (tab && !tab.includes(r.status)) return false;
        if (q.get('tab') === 'live') return true;
        const d = pkDay(Date.parse(r.createdAt));
        return d >= from && d <= to;
      });
      return adminPage(ctx, newestFirst(rows).map(adminRideSummary));
    },
  ],
  ['GET', '/admin/rides/:id', (ctx, [id = '']) => (inArea(ctx, 'rides'), adminRide(adminRideById(ctx, id)))],
  [
    'POST',
    '/admin/rides/:id/cancel',
    (ctx, [id = '']) => {
      inArea(ctx, 'rides');
      const r = adminRideById(ctx, id);
      const { reasonCode, note } = body<{ reasonCode?: string; note?: string }>(ctx);
      if (reasonCode && !CANCEL_CODES.includes(reasonCode))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Unknown reasonCode');
      if (r.status === 'cancelled') return adminRide(r);
      if (TERMINAL.includes(r.status)) throw new HttpError(409, 'INVALID_STATE', 'Ride cannot be cancelled');
      Object.assign(r, {
        status: 'cancelled',
        cancelledBy: 'system',
        cancelReason: note || reasonCode || 'other',
        updatedAt: new Date().toISOString(),
      });
      return adminRide(r);
    },
  ],
  [
    'GET',
    '/admin/riders/:id/rides',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      riderById(ctx, id);
      return adminPage(ctx, newestFirst(ctx.db.rides.filter((r) => r.rider?.riderId === id)).map(adminRideSummary));
    },
  ],
  [
    'GET',
    '/admin/customers/:id/rides',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      const rows = ctx.db.rides.filter((r) => r.customer.userId === id);
      return adminPage(ctx, newestFirst(rows).map(adminRideSummary));
    },
  ],
  [
    'GET',
    '/admin/customers/:id/stats',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      customerById(ctx, id);
      const range = ctx.url.searchParams.get('range') ?? '30d';
      return customerStats(
        ctx.db.rides.filter((r) => r.customer.userId === id),
        range,
      );
    },
  ],
];

// Shapes of rydee-backend format.js riderSummary / rider / riderDocuments.
const ADMIN_DOCS: [string, DocumentType][] = [
  ['cnic', 'cnic_front'],
  ['license', 'driving_license'],
  ['vehicle', 'bike_registration'],
  ['photo', 'profile_photo'],
  ['utility', 'utility_bill'],
];
const ADMIN_DOC_STATUS = { approved: 'verified', pending: 'pending', rejected: 'rejected' } as const;
const RIDER_BLOCK_CODES = ['repeated_cancellations', 'safety_report', 'expired_licence', 'payment_problem', 'other'];
const DOC_REJECT_CODES = ['blurry', 'expired', 'name_mismatch', 'other'];
const DOC_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const DOC_MAX_BYTES = 10 * 1024 * 1024;
// Stand-in for the S3 staging bucket: upload-url hands out /admin/mock-uploads/<id>, the browser PUTs there.
const staged = new WeakMap<MockDb, Map<string, Blob>>();
const stagedOf = (db: MockDb) => staged.get(db) ?? staged.set(db, new Map()).get(db)!;
const isExtra = (doc: string) => doc === 'extra' || doc.startsWith('extra-');
const docTypeOf = (doc: string) => {
  const type = isExtra(doc) ? 'other' : ADMIN_DOCS.find(([k]) => k === doc)?.[1];
  if (!type) throw new HttpError(400, 'VALIDATION_ERROR', 'Unknown document');
  return type;
};

const docUrl = (d: MockDoc, name: string) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><rect width="640" height="400" rx="24" fill="#e6f6f4"/><text x="320" y="200" font-family="sans-serif" font-size="26" fill="#00756d" text-anchor="middle">${d.type.replace(/_/g, ' ')} · ${name}</text></svg>`,
  )}`;

const blobUrls = new WeakMap<Blob, string>();
const blobUrl = (b: Blob) => blobUrls.get(b) ?? blobUrls.set(b, URL.createObjectURL(b)).get(b)!;

const adminDoc = (doc: string, d: MockDoc | undefined, r: MockRider) => ({
  doc,
  ...(isExtra(doc) && { name: d?.name ?? null }),
  status: d ? ADMIN_DOC_STATUS[d.status] : 'missing',
  url: d ? (d.blob && typeof URL.createObjectURL === 'function' ? blobUrl(d.blob) : docUrl(d, r.name)) : null,
  contentType: d?.contentType ?? null,
  reason: d?.reason ?? null,
  reviewedBy: null,
  reviewedAt: null,
});

const requiredRiderDocs = (ctx: Ctx, r: MockRider) =>
  ADMIN_DOCS.map(([doc, type]) =>
    adminDoc(
      doc,
      ctx.db.docs.find((x) => x.riderId === r.userId && x.type === type),
      r,
    ),
  );

function adminRiderDocs(ctx: Ctx, r: MockRider) {
  const extras = ctx.db.docs.filter((x) => x.riderId === r.userId && x.type === 'other');
  return [...requiredRiderDocs(ctx, r), ...extras.map((d) => adminDoc(`extra-${d.docId}`, d, r))];
}

function riderDoc(ctx: Ctx, r: MockRider, doc: string) {
  const type = docTypeOf(doc);
  return ctx.db.docs.find(
    (x) => x.riderId === r.userId && (isExtra(doc) ? `extra-${x.docId}` === doc : x.type === type),
  );
}

function adminRiderSummary(ctx: Ctx, r: MockRider) {
  const done = ctx.db.rides.filter((x) => x.rider?.riderId === r.userId && x.status === 'completed');
  const rated = done.flatMap((x) => (x.rating ? [x.rating] : []));
  return {
    id: r.userId,
    name: r.name,
    phone: normPhone(r.phone),
    areaId: null,
    areaName: null,
    her: r.her === true,
    status: r.activationStatus === 'offboarded' ? 'blocked' : r.activationStatus,
    online: r.online,
    state: 'offline',
    battery: null,
    rating: rated.length ? +(rated.reduce((a, b) => a + b, 0) / rated.length).toFixed(2) : null,
    rides: done.length,
    acceptPct: null,
    plate: r.plate || null,
    docsVerified: requiredRiderDocs(ctx, r).filter((d) => d.status === 'verified').length,
    appliedAt: r.joinedAt,
  };
}

const adminRider = (ctx: Ctx, r: MockRider) => ({
  ...adminRiderSummary(ctx, r),
  cnic: r.cnic?.replace(/-/g, '') ?? null,
  gender: r.gender ?? null,
  email: r.email ?? null,
  address: r.address ?? null,
  dob: r.dob ?? null,
  licenseNo: r.license ?? null,
  version: r.version ?? 0,
  joinedAt: r.joinedAt,
  cancelPct: null,
  rangeKm: null,
  position: null,
  bike: { model: r.vehicle || null, plate: r.plate || null, color: null },
  documents: adminRiderDocs(ctx, r),
  block:
    r.activationStatus === 'blocked'
      ? (r.block ?? { reasonCode: 'other', note: null, by: 'system', at: r.joinedAt })
      : null,
  week: [],
  preRegistered: false,
});

const RIDER_EDIT: Record<string, (r: MockRider, v: string | null) => void> = {
  name: (r, v) => (r.name = v ?? r.name),
  gender: (r, v) => (r.gender = v === 'f' ? 'f' : 'm'),
  email: (r, v) => (r.email = v ?? undefined),
  address: (r, v) => (r.address = v ?? undefined),
  dob: (r, v) => (r.dob = v ?? undefined),
  cnic: (r, v) => (r.cnic = v ?? undefined),
  licenseNo: (r, v) => (r.license = v ?? undefined),
};

function patchAdminRider(ctx: Ctx, r: MockRider, b: Record<string, unknown>) {
  const { version, bike, her, phone, ...rest } = b;
  if (version !== undefined && version !== (r.version ?? 0))
    throw new HttpError(409, 'VERSION_CONFLICT', 'Changed by someone else; reload and try again');
  for (const [k, v] of Object.entries(rest)) {
    if (!RIDER_EDIT[k]) throw new HttpError(400, 'VALIDATION_ERROR', `Not editable: ${k}`);
    if (v !== null && typeof v !== 'string') throw new HttpError(400, 'VALIDATION_ERROR', `${k} must be a string`);
    if (k === 'name' && (!v || v.trim().length < 2))
      throw new HttpError(400, 'VALIDATION_ERROR', 'name must be 2 to 60 characters');
    if (k === 'cnic' && v && !/^\d{13}$/.test(v.replace(/[\s-]/g, '')))
      throw new HttpError(400, 'VALIDATION_ERROR', 'cnic must be 13 digits');
    RIDER_EDIT[k]!(r, k === 'cnic' && v ? v.replace(/[\s-]/g, '') : v?.trim() || null);
  }
  if (her !== undefined) {
    if (typeof her !== 'boolean') throw new HttpError(400, 'VALIDATION_ERROR', 'her must be true or false');
    r.her = her;
  }
  if (bike !== undefined) {
    const { model, plate } = bike as { model?: string | null; plate?: string | null };
    if (model !== undefined) r.vehicle = model ?? '';
    if (plate !== undefined) r.plate = plate?.toUpperCase() ?? '';
  }
  if (phone !== undefined) {
    const next = normPhone(String(phone));
    if (!/^\+92\d{10}$/.test(next))
      throw new HttpError(400, 'VALIDATION_ERROR', 'phone must be a Pakistani mobile number (+92...)');
    if (ctx.db.accounts.some((a) => a.id !== r.userId && normPhone(a.phone) === next))
      throw new HttpError(409, 'PHONE_TAKEN', 'Another account uses this phone');
    const acc = ctx.db.accounts.find((a) => a.id === r.userId);
    if (acc) acc.phone = next;
    r.phone = next;
  }
  r.version = (r.version ?? 0) + 1;
  for (const ride of ctx.db.rides)
    if (ride.rider?.riderId === r.userId)
      Object.assign(ride.rider, { name: r.name, vehicle: r.vehicle, plate: r.plate });
}

function adminSetPin(ctx: Ctx, id: string) {
  const { pin } = body<{ pin?: unknown }>(ctx);
  const s = typeof pin === 'string' ? pin : '';
  if (!/^\d{6}$/.test(s)) throw new HttpError(400, 'VALIDATION_ERROR', 'PIN must be 6 digits');
  const problem = pinProblem(s);
  if (problem) throw new HttpError(400, 'WEAK_PIN', problem);
  find(ctx.db.accounts.find((a) => a.id === id)).secret = s;
}

function pendingDoc(ctx: Ctx, r: MockRider, doc: string) {
  const d = riderDoc(ctx, r, doc);
  if (d?.status !== 'pending') throw new HttpError(409, 'INVALID_STATE', 'Document is not pending');
  return d;
}

const adminRiderRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/riders',
    (ctx) => {
      inArea(ctx, 'riders');
      const q = ctx.url.searchParams;
      const status = q.get('status');
      if (status && !['pending', 'active', 'blocked'].includes(status))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Bad status');
      const all = ctx.db.riders.map((r) => adminRiderSummary(ctx, r));
      const rows = all
        .filter((r) => !status || r.status === status)
        .filter((r) => matchesSearch(q.get('q') ?? undefined, { text: [r.name, r.id, r.plate], phones: [r.phone] }))
        .sort((a, b) => a.name.localeCompare(b.name));
      const limit = Math.min(100, Number(q.get('limit') ?? 25));
      const pageNo = Math.max(1, Number(q.get('page') ?? 1));
      const start = (pageNo - 1) * limit;
      const counts = {
        all: all.length,
        online: all.filter((r) => r.online).length,
        active: all.filter((r) => r.status === 'active').length,
        pending: all.filter((r) => r.status === 'pending').length,
        blocked: all.filter((r) => r.status === 'blocked').length,
        her: all.filter((r) => r.her).length,
      };
      return json(200, {
        data: rows.slice(start, start + limit),
        meta: {
          total: rows.length,
          counts,
          nextCursor: start + limit < rows.length ? btoa(`{"page":${pageNo + 1}}`) : null,
        },
      });
    },
  ],
  [
    'POST',
    '/admin/riders',
    (ctx) => {
      inArea(ctx, 'riders');
      const { name, phone, her } = body<{ name?: string; phone?: string; her?: boolean }>(ctx);
      if (!name?.trim() || !phone?.trim()) throw new HttpError(400, 'VALIDATION_ERROR', 'name and phone are required');
      const p = normPhone(phone);
      if (!/^\+92\d{10}$/.test(p)) throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid phone number');
      if (ctx.db.accounts.some((a) => normPhone(a.phone) === p))
        throw new HttpError(409, 'PHONE_EXISTS', 'A user with this phone already exists');
      const r: MockRider = {
        userId: `rider-${crypto.randomUUID().slice(0, 8)}`,
        role: 'rider',
        name: name.trim(),
        phone: p,
        her: her === true,
        activationStatus: 'pending',
        joinedAt: new Date().toISOString(),
        lastLocation: null,
        locationReportedAt: null,
        online: false,
        rideState: 'idle',
        vehicle: '',
        plate: '',
        version: 0,
      };
      ctx.db.riders.unshift(r);
      ctx.db.accounts.push({ id: r.userId, role: 'rider', phone: p, secret: '' });
      return adminRider(ctx, r);
    },
  ],
  ['GET', '/admin/riders/:id', (ctx, [id = '']) => (inArea(ctx, 'riders'), adminRider(ctx, riderById(ctx, id)))],
  [
    'PATCH',
    '/admin/riders/:id',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const b = body<Record<string, unknown>>(ctx);
      const { version: _v, ...fields } = b;
      if (Object.keys(fields).length === 0)
        throw new HttpError(400, 'VALIDATION_ERROR', 'Send at least one field to change');
      patchAdminRider(ctx, r, b);
      return adminRider(ctx, r);
    },
  ],
  [
    'GET',
    '/admin/riders/:id/documents',
    (ctx, [id = '']) => (inArea(ctx, 'riders'), adminRiderDocs(ctx, riderById(ctx, id))),
  ],
  [
    'POST',
    '/admin/riders/:id/documents/:doc/approve',
    (ctx, [id = '', doc = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const d = pendingDoc(ctx, r, doc);
      Object.assign(d, { status: 'approved', reason: null });
      return adminRiderDocs(ctx, r).find((x) => x.doc === doc);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/documents/:doc/reject',
    (ctx, [id = '', doc = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const { reasonCode, note } = body<{ reasonCode?: string; note?: string }>(ctx);
      if (!DOC_REJECT_CODES.includes(reasonCode ?? ''))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid reasonCode');
      const d = pendingDoc(ctx, r, doc);
      Object.assign(d, { status: 'rejected', reason: note ? `${reasonCode}: ${note}` : reasonCode });
      return adminRiderDocs(ctx, r).find((x) => x.doc === doc);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/documents/:doc/upload-url',
    (ctx, [id = '', doc = '']) => {
      inArea(ctx, 'riders');
      riderById(ctx, id);
      docTypeOf(doc);
      const { contentType, sizeBytes } = body<{ contentType?: string; sizeBytes?: number }>(ctx);
      const bad = !DOC_FILE_TYPES.includes(String(contentType ?? '').toLowerCase());
      if (bad || (sizeBytes != null && !(Number.isInteger(sizeBytes) && sizeBytes > 0 && sizeBytes <= DOC_MAX_BYTES)))
        throw new HttpError(400, 'VALIDATION_ERROR', 'File must be JPEG, PNG, WebP or PDF and at most 10 MB');
      const upload = crypto.randomUUID();
      return {
        url: `/admin/mock-uploads/${upload}`,
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        key: `staging/${id}/${doc}/${upload}`,
        maxBytes: DOC_MAX_BYTES,
      };
    },
  ],
  [
    'PUT',
    '/admin/mock-uploads/:upload',
    (ctx, [upload = '']) => {
      const blob = ctx.body instanceof Blob ? ctx.body : new Blob([String(ctx.body ?? '')]);
      stagedOf(ctx.db).set(upload, blob);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/documents/:doc/confirm',
    (ctx, [id = '', doc = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const type = docTypeOf(doc);
      const { key: rawKey, name } = body<{ key?: string; name?: string }>(ctx);
      const key = String(rawKey ?? '');
      const prefix = `staging/${id}/${doc}/`;
      const upload = key.slice(prefix.length);
      if (!key.startsWith(prefix)) throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid upload key');
      const blob = stagedOf(ctx.db).get(upload);
      if (!blob) throw new HttpError(400, 'VALIDATION_ERROR', 'File has not been uploaded');
      stagedOf(ctx.db).delete(upload);
      const file = {
        status: 'pending' as const,
        reason: null,
        contentType: blob.type || 'application/octet-stream',
        sizeBytes: blob.size,
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'staff',
        blob,
      };
      const d = doc === 'extra' ? undefined : riderDoc(ctx, r, doc);
      if (d) Object.assign(d, file);
      else {
        const label =
          doc === 'extra'
            ? String(name ?? '')
                .trim()
                .slice(0, 80) || null
            : null;
        ctx.db.docs.push({ riderId: r.userId, docId: upload, type, name: label, ...file });
      }
      const saved = doc === 'extra' ? `extra-${upload}` : doc;
      return adminRiderDocs(ctx, r).find((x) => x.doc === saved);
    },
  ],
  [
    'DELETE',
    '/admin/riders/:id/documents/:doc',
    (ctx, [id = '', doc = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const d = riderDoc(ctx, r, doc);
      if (!d) throw new HttpError(409, 'INVALID_STATE', 'Document is already missing');
      if (!isExtra(doc) && r.activationStatus === 'active')
        throw new HttpError(409, 'INVALID_STATE', 'A required document cannot be removed from an active rider');
      ctx.db.docs.splice(ctx.db.docs.indexOf(d), 1);
      return adminRiderDocs(ctx, r).find((x) => x.doc === doc) ?? adminDoc(doc, undefined, r);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/approve',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      if (r.activationStatus !== 'pending') throw new HttpError(409, 'INVALID_STATE', 'Rider is not pending');
      const notVerified = requiredRiderDocs(ctx, r).filter((d) => d.status !== 'verified');
      if (notVerified.length) throw new HttpError(409, 'DOCS_NOT_VERIFIED', 'All required documents must be verified');
      adminSetPin(ctx, id);
      r.activationStatus = 'active';
      r.version = (r.version ?? 0) + 1;
      return adminRider(ctx, r);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/pin',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      if (riderById(ctx, id).activationStatus !== 'active')
        throw new HttpError(409, 'INVALID_STATE', 'Rider is not active');
      adminSetPin(ctx, id);
      return { ok: true };
    },
  ],
  [
    'POST',
    '/admin/riders/:id/block',
    (ctx, [id = '']) => {
      const me = inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      const { reasonCode, note } = body<{ reasonCode?: string; note?: string }>(ctx);
      if (!RIDER_BLOCK_CODES.includes(reasonCode ?? ''))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid reasonCode');
      if (r.activationStatus !== 'active') throw new HttpError(409, 'INVALID_STATE', 'Rider is not active');
      Object.assign(r, {
        activationStatus: 'blocked',
        online: false,
        lastLocation: null,
        block: { reasonCode: reasonCode!, note: note ?? null, by: me.id, at: new Date().toISOString() },
        version: (r.version ?? 0) + 1,
      });
      return adminRider(ctx, r);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/unblock',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      const r = riderById(ctx, id);
      if (r.activationStatus !== 'blocked') throw new HttpError(409, 'INVALID_STATE', 'Rider is not blocked');
      Object.assign(r, { activationStatus: 'active', block: undefined, version: (r.version ?? 0) + 1 });
      return adminRider(ctx, r);
    },
  ],
  [
    'GET',
    '/admin/riders/:id/reviews',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      riderById(ctx, id);
      const items = newestFirst(ctx.db.rides.filter((r) => r.rider?.riderId === id && r.rating)).map((r) => ({
        at: r.completedAt ?? r.createdAt,
        stars: r.rating,
        tags: [],
        text: null,
        rideId: r.rideId,
      }));
      return adminPage(ctx, items);
    },
  ],
  [
    'POST',
    '/admin/riders/:id/messages',
    (ctx, [id = '']) => {
      inArea(ctx, 'riders');
      riderById(ctx, id);
      const { kind, text } = body<{ kind?: string; text?: string }>(ctx);
      if (kind !== 'message' && kind !== 'warning')
        throw new HttpError(400, 'VALIDATION_ERROR', 'kind must be message or warning');
      const s = String(text ?? '').trim();
      if (!s) throw new HttpError(400, 'VALIDATION_ERROR', 'text is required');
      if (s.length > 500) throw new HttpError(400, 'VALIDATION_ERROR', 'text exceeds 500 characters');
      return {
        id: crypto.randomUUID(),
        at: new Date().toISOString(),
        kind,
        title: kind === 'warning' ? 'Warning' : 'Message',
        body: s,
        readAt: null,
      };
    },
  ],
];

const customerById = (ctx: Ctx, id: string) => find(ctx.db.users.find((u) => u.userId === id && u.role === 'customer'));

// Shapes of rydee-backend src/shared/admin/format.js customerSummary / customer.
function adminCustomerSummary(ctx: Ctx, u: MockUser) {
  const mine = newestFirst(ctx.db.rides.filter((r) => r.customer.userId === u.userId));
  return {
    id: u.userId,
    name: u.name,
    phone: u.phone,
    areaName: u.areaName ?? null,
    status: u.status ?? 'active',
    preferFemale: u.preferFemale ?? null,
    joinedAt: u.joinedAt,
    lastActiveAt: mine[0]?.createdAt ?? null,
    rides: mine.length,
    spent: mine.filter((r) => r.status === 'completed').reduce((a, r) => a + r.fare.amount, 0),
  };
}

function adminCustomer(ctx: Ctx, u: MockUser) {
  const rated = ctx.db.rides.filter((r) => r.customer.userId === u.userId && r.rating);
  return {
    ...adminCustomerSummary(ctx, u),
    rating: rated.length ? +(rated.reduce((a, r) => a + r.rating!, 0) / rated.length).toFixed(1) : null,
    email: u.email ?? null,
    address: u.address ?? null,
    dob: u.dob ?? null,
    version: u.version ?? 0,
    pay: 'cash',
    language: u.language ?? null,
    savedPlaces: [],
    trustedContacts: [],
    block: u.block ?? null,
  };
}

// Same windows and buckets as rydee-backend admin-people/customerStats.js, on the Karachi calendar.
const KARACHI_MS = 5 * 3_600_000;
const STATS_DAYS: Record<string, number> = { '7d': 7, '30d': 30, '90d': 90 };
const karachiDay = (ms: number) => new Date(ms + KARACHI_MS).toISOString().slice(0, 10);

function customerStats(rides: Ride[], range: string, now = Date.now()) {
  if (range !== 'all' && !STATS_DAYS[range])
    throw new HttpError(400, 'VALIDATION_ERROR', 'range must be one of 7d, 30d, 90d, all');
  const days = STATS_DAYS[range];
  const fromMs = days ? Date.parse(`${karachiDay(now)}T00:00:00+05:00`) - (days - 1) * 86_400_000 : null;
  const bucketOf = (ms: number) => (days ? karachiDay(ms) : karachiDay(ms).slice(0, 7));
  const inWindow = (ms: number) => (fromMs === null || ms >= fromMs) && ms <= now;
  const trend = new Map<string, { bucket: string; completed: number; cancelled: number; spend: number }>();
  const slot = (ms: number) => {
    const k = bucketOf(ms);
    if (!trend.has(k)) trend.set(k, { bucket: k, completed: 0, cancelled: 0, spend: 0 });
    return trend.get(k)!;
  };
  let total = 0;
  let completed = 0;
  let cancelled = 0;
  let spend = 0;
  const stars: number[] = [];
  for (const r of rides) {
    const at = Date.parse((r.status === 'completed' ? r.completedAt : null) ?? r.updatedAt ?? r.createdAt);
    if (r.status === 'completed' && r.rating && inWindow(at)) stars.push(r.rating);
    if (!inWindow(at)) continue;
    total += 1;
    if (r.status === 'completed') {
      completed += 1;
      spend += r.fare.amount;
      slot(at).completed += 1;
      slot(at).spend += r.fare.amount;
    } else if (r.status === 'cancelled') {
      cancelled += 1;
      slot(at).cancelled += 1;
    }
  }
  const distribution: Record<string, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const n of stars) distribution[n] = (distribution[n] ?? 0) + 1;
  let labels: string[] = [];
  if (days) labels = Array.from({ length: days }, (_, i) => karachiDay(fromMs! + i * 86_400_000));
  else if (trend.size) {
    const last = karachiDay(now).slice(0, 7);
    const [y0 = 0, m0 = 1] = [...trend.keys()].sort()[0]!.split('-').map(Number);
    for (let i = y0 * 12 + m0 - 1; ; i++) {
      labels.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
      if (labels.at(-1)! >= last) break;
    }
  }
  const decided = completed + cancelled;
  return {
    range,
    rides: { completed, cancelled, total },
    cancellationRatePct: decided ? Math.round((cancelled / decided) * 100) : null,
    spend,
    ratingGiven: {
      average: stars.length ? Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 100) / 100 : null,
      count: stars.length,
      distribution,
    },
    trend: labels.map((b) => trend.get(b) ?? { bucket: b, completed: 0, cancelled: 0, spend: 0 }),
  };
}

const LIVE: RideStatus[] = ['matching', 'accepted', 'arrived', 'in_progress'];
const CUSTOMER_PATCH = ['name', 'phone', 'email', 'address', 'dob', 'preferFemale', 'language'];
const TEMP_PASSWORD_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';

function patchAdminCustomer(ctx: Ctx, u: MockUser, b: Record<string, unknown>) {
  const { version, ...fields } = b;
  const keys = Object.keys(fields);
  if (!keys.length) throw new HttpError(400, 'VALIDATION_ERROR', 'Send at least one field to change');
  const unknown = keys.filter((k) => !CUSTOMER_PATCH.includes(k));
  if (unknown.length) throw new HttpError(400, 'VALIDATION_ERROR', `Not editable: ${unknown.join(', ')}`);
  if (version !== undefined && version !== (u.version ?? 0))
    throw new HttpError(409, 'VERSION_CONFLICT', 'Someone else changed this customer. Reload and try again.');
  const str = (k: string) => (typeof fields[k] === 'string' ? (fields[k] as string).trim() : undefined);
  const name = str('name');
  if (fields.name !== undefined && (!name || name.length < 2 || name.length > 60))
    throw new HttpError(400, 'VALIDATION_ERROR', 'name must be 2 to 60 characters');
  let phone: string | undefined;
  if (fields.phone !== undefined) {
    phone = normPhone(str('phone') ?? '');
    if (!/^\+92\d{10}$/.test(phone))
      throw new HttpError(400, 'VALIDATION_ERROR', 'phone must be a Pakistani mobile number (+92...)');
    if (ctx.db.accounts.some((a) => a.id !== u.userId && normPhone(a.phone) === phone))
      throw new HttpError(409, 'PHONE_TAKEN', 'Another account uses this phone number');
  }
  const email = str('email');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(400, 'VALIDATION_ERROR', 'email is not a valid address');
  const dob = str('dob');
  if (dob && !(/^\d{4}-\d{2}-\d{2}$/.test(dob) && Date.parse(dob) < Date.now()))
    throw new HttpError(400, 'VALIDATION_ERROR', 'dob must be a past date in YYYY-MM-DD form');
  if (fields.preferFemale !== undefined && typeof fields.preferFemale !== 'boolean')
    throw new HttpError(400, 'VALIDATION_ERROR', 'preferFemale must be true or false');
  if (fields.language !== undefined && fields.language !== 'en' && fields.language !== 'ur')
    throw new HttpError(400, 'VALIDATION_ERROR', 'language must be one of en, ur');
  const clear = (v: string | undefined) => (v === '' ? undefined : v);
  if (name) u.name = name;
  if (phone) {
    u.phone = phone;
    find(ctx.db.accounts.find((a) => a.id === u.userId)).phone = phone;
  }
  if (fields.email !== undefined) u.email = clear(email);
  if (fields.address !== undefined) u.address = clear(str('address'));
  if (fields.dob !== undefined) u.dob = clear(dob);
  if (fields.preferFemale !== undefined) u.preferFemale = fields.preferFemale as boolean;
  if (fields.language !== undefined) u.language = fields.language as 'en' | 'ur';
  u.version = (u.version ?? 0) + 1;
}

const adminCustomerRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/customers',
    (ctx) => {
      inArea(ctx, 'customers');
      const q = ctx.url.searchParams;
      const status = q.get('status');
      if (status && status !== 'blocked') throw new HttpError(400, 'VALIDATION_ERROR', 'status must be blocked');
      const all = ctx.db.users.filter((u) => u.role === 'customer').map((u) => adminCustomerSummary(ctx, u));
      const rows = all
        .filter((c) => c.status === (status ?? 'active'))
        .filter((c) => q.get('preferFemale') !== 'true' || c.preferFemale)
        .sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
      const counts = {
        all: all.length,
        active: all.filter((c) => c.status === 'active').length,
        blocked: all.filter((c) => c.status === 'blocked').length,
        preferFemale: all.filter((c) => c.preferFemale).length,
      };
      const limit = Math.min(100, Number(q.get('limit') ?? 25));
      const offset = Number(q.get('cursor') ?? 0);
      const next = offset + limit;
      return json(200, {
        data: rows.slice(offset, next),
        meta: { nextCursor: next < rows.length ? String(next) : null, counts, kpis: null },
      });
    },
  ],
  [
    'GET',
    '/admin/customers/:id',
    (ctx, [id = '']) => (inArea(ctx, 'customers'), adminCustomer(ctx, customerById(ctx, id))),
  ],
  [
    'PATCH',
    '/admin/customers/:id',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      const u = customerById(ctx, id);
      patchAdminCustomer(ctx, u, body<Record<string, unknown>>(ctx));
      return adminCustomer(ctx, u);
    },
  ],
  [
    'POST',
    '/admin/customers/:id/password-reset',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      const u = customerById(ctx, id);
      const { reasonCode } = body<{ reasonCode?: string }>(ctx);
      if (!['forgot', 'security', 'other'].includes(reasonCode ?? ''))
        throw new HttpError(400, 'VALIDATION_ERROR', 'reasonCode must be one of forgot, security, other');
      const day = pkDay(Date.now());
      const count = u.pwReset?.day === day ? u.pwReset.count : 0;
      if (count >= 3) throw new HttpError(429, 'RATE_LIMITED', 'At most 3 password resets per customer per day');
      u.pwReset = { day, count: count + 1 };
      const tempPassword = Array.from(
        crypto.getRandomValues(new Uint32Array(10)),
        (n) => TEMP_PASSWORD_CHARS[n % TEMP_PASSWORD_CHARS.length],
      ).join('');
      Object.assign(find(ctx.db.accounts.find((a) => a.id === id)), { secret: tempPassword, mustChangePassword: true });
      return { tempPassword, expiresAt: new Date(Date.now() + DAY).toISOString() };
    },
  ],
  [
    'POST',
    '/admin/customers/:id/block',
    (ctx, [id = '']) => {
      const me = inArea(ctx, 'customers');
      const u = customerById(ctx, id);
      const { reasonCode, note } = body<{ reasonCode?: string; note?: string }>(ctx);
      if (!reasonCode) throw new HttpError(400, 'VALIDATION_ERROR', 'reasonCode is required');
      Object.assign(u, {
        status: 'blocked',
        block: { reasonCode, note: note ? String(note).slice(0, 500) : null, by: me.id, at: new Date().toISOString() },
      });
      const live = newestFirst(ctx.db.rides).find((r) => r.customer.userId === id && LIVE.includes(r.status));
      return json(200, { data: adminCustomer(ctx, u), meta: live ? { liveRideId: live.rideId } : {} });
    },
  ],
  [
    'POST',
    '/admin/customers/:id/unblock',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      const u = customerById(ctx, id);
      Object.assign(u, { status: 'active', block: undefined });
      return adminCustomer(ctx, u);
    },
  ],
  [
    'POST',
    '/admin/customers/:id/messages',
    (ctx, [id = '']) => {
      inArea(ctx, 'customers');
      customerById(ctx, id);
      const { kind, text } = body<{ kind?: string; text?: string }>(ctx);
      if (kind !== 'message' && kind !== 'warning')
        throw new HttpError(400, 'VALIDATION_ERROR', 'kind must be message or warning');
      const s = String(text ?? '').trim();
      if (!s) throw new HttpError(400, 'VALIDATION_ERROR', 'text is required');
      if (s.length > 500) throw new HttpError(400, 'VALIDATION_ERROR', 'text exceeds 500 characters');
      return { id: crypto.randomUUID(), at: new Date().toISOString(), kind, body: s, readAt: null };
    },
  ],
];

// Mock dispatch state: the real backend keeps these on the ride item (offer round, staff reservation).
const dispatchState = new WeakMap<
  Ride,
  { offeredAt: number; reservedFor: { riderId: string; name: string; until: string } | null }
>();
const REQUEST_TIMEOUT_SEC = 90;
const RESERVE_MS = 30_000;

function offerOf(r: Ride) {
  let s = dispatchState.get(r);
  if (!s) dispatchState.set(r, (s = { offeredAt: Date.now(), reservedFor: null }));
  if (s.reservedFor && Date.parse(s.reservedFor.until) < Date.now()) s.reservedFor = null;
  return s;
}

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.round(Math.sqrt(x * x + y * y) * 6_371_000);
};

const herRide = (ctx: Ctx, r: Ride) => ctx.db.users.find((u) => u.userId === r.customer.userId)?.preferFemale === true;

function dispatchRequest(ctx: Ctx, r: Ride) {
  const s = offerOf(r);
  return {
    rideId: r.rideId,
    rideNo: r.rideCode,
    createdAt: r.createdAt,
    expiresAt: new Date(s.offeredAt + REQUEST_TIMEOUT_SEC * 1000).toISOString(),
    resendUntil: null,
    type: herRide(ctx, r) ? 'her' : 'bike',
    customer: { id: r.customer.userId, name: r.customer.name },
    pickup: adminPlace(r.pickup),
    dropoff: adminPlace(r.dropoff),
    total: r.fare.amount,
    sentTo: (r.candidates ?? []).map((c) => ({
      riderId: c.riderId,
      name: c.name,
      distanceM: Math.round(c.distanceKm * 1000),
      via: 'auto',
      declined: false,
      declinedAt: null,
    })),
    reservedFor: s.reservedFor,
  };
}

function pendingRide(ctx: Ctx, id: string) {
  const r = adminRideById(ctx, id);
  if (r.status !== 'matching') throw new HttpError(409, 'INVALID_STATE', 'Ride is no longer waiting for a rider');
  return r;
}

function freeRiders(ctx: Ctx, r: Ride, herOnly = true) {
  const busy = new Set(ctx.db.rides.filter((x) => LIVE.includes(x.status)).map((x) => x.rider?.riderId));
  const her = herOnly && herRide(ctx, r);
  return ctx.db.riders
    .filter((x) => x.activationStatus === 'active' && x.online && x.lastLocation && !busy.has(x.userId))
    .filter((x) => !her || x.her)
    .map((x) => ({ rider: x, distanceM: metres(x.lastLocation!, r.pickup) }))
    .sort((a, b) => a.distanceM - b.distanceM);
}

const LIVE_STATE: Partial<Record<RideStatus, string>> = {
  accepted: 'to_pickup',
  arrived: 'arrived',
  in_progress: 'on_trip',
};

const adminLiveRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/dashboard',
    (ctx) => {
      const areas = toMe(ctx, staffMe(ctx)).areas;
      const gate = <T>(area: AreaId, v: T) => (areas.includes(area) ? v : null);
      const live = newestFirst(ctx.db.rides.filter((r) => LIVE.includes(r.status)));
      const requesting = live.filter((r) => r.status === 'matching').length;
      const today = ctx.db.rides.filter((r) => pkDay(Date.parse(r.createdAt)) === pkDay(Date.now()));
      const completed = today.filter((r) => r.status === 'completed');
      const cancelled = today.filter((r) => r.status === 'cancelled').length;
      const active = ctx.db.riders.filter((r) => r.activationStatus === 'active');
      const sos = ctx.db.sos.filter((s) => s.status === 'active');
      return {
        live: gate('live', { onTrip: live.filter((r) => r.status === 'in_progress').length, requesting }),
        riders: gate('riders', {
          online: ctx.db.riders.filter((r) => r.online).length,
          waiting: active.filter((r) => !r.online).length,
          active: active.length,
        }),
        today: gate('rides', {
          requested: today.length,
          completed: completed.length,
          cancelledPct: today.length ? Math.round((cancelled / today.length) * 100) : 0,
          fareSum: completed.reduce((n, r) => n + r.fare.amount, 0),
        }),
        openRequests: gate('live', requesting),
        pendingApplications: gate('riders', ctx.db.riders.filter((r) => r.activationStatus === 'pending').length),
        activeSos: gate('safety', sos.length),
        sosAlerts: gate(
          'safety',
          sos.slice(0, 5).map((s) => ({
            no: s.no,
            rideId: s.rideId,
            rideNo: ctx.db.rides.find((r) => r.rideId === s.rideId)?.rideCode ?? null,
            who: { name: s.who.name, phone: s.who.phone },
            createdAt: s.createdAt,
          })),
        ),
        openTickets: 0,
        chatsWaiting: 0,
        liveNow: gate('live', live.slice(0, 20).map(adminRideSummary)) ?? [],
        busyAreas: [],
        recentActivity: [],
      };
    },
  ],
  [
    'GET',
    '/admin/live',
    (ctx) => {
      inArea(ctx, 'live');
      const at = new Date().toISOString();
      const live = newestFirst(ctx.db.rides.filter((r) => LIVE.includes(r.status)));
      const riders = ctx.db.riders
        .filter((r) => r.online && r.lastLocation)
        .map((r) => {
          r.lastLocation = { lat: nudge(r.lastLocation!.lat, 0.003), lng: nudge(r.lastLocation!.lng, 0.003) };
          const ride = live.find((x) => x.rider?.riderId === r.userId);
          return {
            id: r.userId,
            name: r.name,
            lat: r.lastLocation.lat,
            lon: r.lastLocation.lng,
            state: (ride && LIVE_STATE[ride.status]) ?? 'waiting',
            battery: null,
            rangeKm: null,
            her: r.her === true,
            updatedAt: at,
          };
        });
      return {
        asOf: at,
        riders,
        rides: live
          .filter((r) => r.status !== 'matching')
          .map((r) => ({ ...adminRideSummary(r), riderPosition: null, eta: null })),
        requests: live.filter((r) => r.status === 'matching').map((r) => dispatchRequest(ctx, r)),
        stations: [],
        sos: [],
      };
    },
  ],
  [
    'GET',
    '/admin/dispatch',
    (ctx) => {
      inArea(ctx, 'live');
      const rides = newestFirst(ctx.db.rides);
      return {
        asOf: new Date().toISOString(),
        requests: rides.filter((r) => r.status === 'matching').map((r) => dispatchRequest(ctx, r)),
        recentlyMissed: rides
          .filter((r) => r.status === 'cancelled' && r.cancelledBy === 'system')
          .slice(0, 10)
          .map(adminRideSummary),
        kpis: { open: 0, offered: 0, reserved: 0, missed: 0 },
        rules: {
          requestTimeoutSec: REQUEST_TIMEOUT_SEC,
          searchRadiusKm: 10,
          resendIntervalSec: 30,
          resendMaxSec: 300,
          resendMinGapSec: 10,
        },
      };
    },
  ],
  [
    'GET',
    '/admin/dispatch/requests/:id/candidates',
    (ctx, [id = '']) => {
      inArea(ctx, 'live');
      const r = pendingRide(ctx, id);
      return freeRiders(ctx, r)
        .slice(0, 6)
        .map(({ rider, distanceM }) => ({
          riderId: rider.userId,
          name: rider.name,
          distanceM,
          battery: null,
          her: rider.her === true,
        }));
    },
  ],
  [
    'POST',
    '/admin/dispatch/requests/:id/assign',
    (ctx, [id = '']) => {
      inArea(ctx, 'live');
      const r = pendingRide(ctx, id);
      const { riderId } = body<{ riderId?: unknown }>(ctx);
      if (typeof riderId !== 'string' || !riderId) throw new HttpError(400, 'VALIDATION_ERROR', 'riderId is required');
      const s = offerOf(r);
      if (s.reservedFor) throw new HttpError(409, 'ALREADY_RESERVED', 'This request is already reserved for a rider');
      const rider = riderById(ctx, riderId);
      if (!freeRiders(ctx, r, false).some((c) => c.rider.userId === riderId))
        throw new HttpError(409, 'RIDER_UNAVAILABLE', 'That rider is offline or already on a ride');
      if (herRide(ctx, r) && !rider.her)
        throw new HttpError(422, 'RIDER_NOT_ELIGIBLE', 'Her rides go to Her riders only');
      s.reservedFor = { riderId, name: rider.name, until: new Date(Date.now() + RESERVE_MS).toISOString() };
      return dispatchRequest(ctx, r);
    },
  ],
  [
    'POST',
    '/admin/dispatch/requests/:id/widen',
    (ctx, [id = '']) => {
      inArea(ctx, 'live');
      const r = pendingRide(ctx, id);
      const sent = new Set((r.candidates ?? []).map((c) => c.riderId));
      const more = freeRiders(ctx, r)
        .filter((c) => !sent.has(c.rider.userId))
        .slice(0, 3);
      if (!more.length) throw new HttpError(422, 'NO_RIDERS_NEARBY', 'No more riders nearby');
      r.candidates = [
        ...(r.candidates ?? []),
        ...more.map(({ rider, distanceM }) => ({
          riderId: rider.userId,
          name: rider.name,
          distanceKm: distanceM / 1000,
          acceptedAt: new Date().toISOString(),
          vehicle: rider.vehicle,
          plate: rider.plate,
        })),
      ];
      offerOf(r).offeredAt = Date.now();
      return dispatchRequest(ctx, r);
    },
  ],
  [
    'POST',
    '/admin/dispatch/requests/:id/cancel',
    (ctx, [id = '']) => {
      inArea(ctx, 'live');
      const r = pendingRide(ctx, id);
      const { reasonCode, note } = body<{ reasonCode?: string; note?: string }>(ctx);
      if (reasonCode && !CANCEL_CODES.includes(reasonCode))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Unknown reasonCode');
      Object.assign(r, {
        status: 'cancelled',
        cancelledBy: 'system',
        cancelReason: note || reasonCode || 'other',
        candidates: [],
        updatedAt: new Date().toISOString(),
      });
      return adminRide(r);
    },
  ],
];

const PW_FLOOR = 8;
const PW_CEIL = 20;
const STAFF_PAGE = 50;
const staffAccounts = (ctx: Ctx) => ctx.db.accounts.filter((a) => STAFF.has(a.role));
const staffAccount = (ctx: Ctx, id: string) => find(staffAccounts(ctx).find((a) => a.id === id));
const roleOf = (ctx: Ctx, id: string | undefined) => ctx.db.roles.find((r) => r.id === id);
const staffStatus = (a: MockAccount) => (a.disabled ? 'disabled' : a.lastSignInAt ? 'active' : 'invited');

function adminStaff(ctx: Ctx, a: MockAccount) {
  const u = find(ctx.db.users.find((x) => x.userId === a.id));
  return {
    id: a.id,
    name: u.name,
    phone: normPhone(a.phone),
    email: u.email ?? null,
    roleId: a.roleId ?? null,
    roleName: roleOf(ctx, a.roleId)?.name ?? null,
    status: staffStatus(a),
    invited: !a.lastSignInAt && !a.disabled,
    lastSignInAt: a.lastSignInAt ?? null,
    createdAt: u.joinedAt,
  };
}

function tempPassword(ctx: Ctx, raw: unknown) {
  const min = ctx.db.security.pwMinLen;
  if (typeof raw !== 'string' || raw.length < min)
    throw new HttpError(400, 'WEAK_PASSWORD', `Password must be at least ${min} characters`);
  return raw;
}

// rydee-backend refuses to leave the portal without an enabled admin.
function keepAnAdmin(ctx: Ctx, a: MockAccount) {
  if (a.roleId !== 'admin' || a.disabled) return;
  if (!staffAccounts(ctx).some((x) => x.id !== a.id && x.roleId === 'admin' && !x.disabled))
    throw new HttpError(409, 'LAST_ADMIN', 'There must be at least one admin');
}

const sameName = (ctx: Ctx, name: string, except?: string) =>
  ctx.db.roles.some((r) => r.id !== except && r.name.toLowerCase() === name.toLowerCase());

function roleSlug(ctx: Ctx, name: string) {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'role';
  let id = base;
  for (let i = 2; ctx.db.roles.some((r) => r.id === id); i++) id = `${base}-${i}`;
  return id;
}

const editableRole = (ctx: Ctx, id: string) => {
  const r = find(roleOf(ctx, id));
  if (r.builtIn || r.locked) throw new HttpError(403, 'ROLE_LOCKED', 'Built-in roles cannot be changed');
  return r;
};

const adminStaffRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/staff',
    (ctx) => {
      inArea(ctx, 'admin');
      const p = ctx.url.searchParams;
      const q = p.get('q') ?? '';
      const all = staffAccounts(ctx).map((a) => adminStaff(ctx, a));
      const rows = all
        .filter((s) => matchesSearch(q, { text: [s.name, s.email], phones: [s.phone] }))
        .filter((s) => !p.get('roleId') || s.roleId === p.get('roleId'))
        .filter((s) => !p.get('status') || s.status === p.get('status'));
      const byRole: Record<string, number> = {};
      for (const s of all) if (s.roleId) byRole[s.roleId] = (byRole[s.roleId] ?? 0) + 1;
      const start = (Math.max(1, Number(p.get('page')) || 1) - 1) * STAFF_PAGE;
      return json(200, {
        data: rows.slice(start, start + STAFF_PAGE),
        meta: { total: rows.length, counts: { byRole } },
      });
    },
  ],
  [
    'POST',
    '/admin/staff',
    (ctx) => {
      inArea(ctx, 'admin');
      const b = body<Record<string, unknown>>(ctx);
      const str = (k: string) => (typeof b[k] === 'string' ? (b[k] as string).trim() : '');
      const [name, rawPhone, roleId, email] = [str('name'), str('phone'), str('roleId'), str('email')];
      if (!name || !rawPhone || !roleId) throw new HttpError(400, 'VALIDATION_ERROR', 'Missing required fields');
      const phone = normPhone(rawPhone);
      if (!/^\+923\d{9}$/.test(phone)) throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid phone number');
      const secret = tempPassword(ctx, b.temporaryPassword);
      if (!roleOf(ctx, roleId)) throw new HttpError(404, 'ROLE_NOT_FOUND', 'roleId does not exist');
      if (staffAccounts(ctx).some((a) => normPhone(a.phone) === phone))
        throw new HttpError(409, 'PHONE_EXISTS', 'A staff member with that phone already exists');
      const id = crypto.randomUUID();
      const role = roleId === 'admin' ? 'admin' : 'operator';
      ctx.db.users.push({
        userId: id,
        role,
        name,
        phone,
        ...(email && { email }),
        joinedAt: new Date().toISOString(),
      });
      const acc: MockAccount = { id, role, roleId, phone, secret, mustChangePassword: true };
      ctx.db.accounts.push(acc);
      return adminStaff(ctx, acc);
    },
  ],
  [
    'GET',
    '/admin/staff/:id',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      return {
        ...adminStaff(ctx, a),
        recentActions: ctx.db.audit
          .filter((e) => e.actorId === id)
          .slice(0, 10)
          .map((e) => ({
            id: e.auditId,
            at: e.at,
            actor: { id: e.actorId, name: e.actorName, roleName: null },
            action: e.action,
            label: e.action,
            objType: e.targetType,
            objId: e.targetId,
            objLabel: e.targetLabel ?? null,
            details: e.details,
          })),
        sessions: ctx.db.sessions
          .filter((x) => x.staffId === id)
          .map((x) => ({ ...x, current: x.id === ctx.sid, staffName: adminStaff(ctx, a).name })),
      };
    },
  ],
  [
    'PATCH',
    '/admin/staff/:id',
    (ctx, [id = '']) => {
      const me = inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      const u = find(ctx.db.users.find((x) => x.userId === id));
      const { name, email, roleId } = body<{ name?: unknown; email?: unknown; roleId?: unknown }>(ctx);
      if (typeof roleId === 'string' && roleId !== a.roleId) {
        if (me.id === id) throw new HttpError(403, 'CANNOT_CHANGE_OWN_ROLE', 'You cannot change your own role');
        if (!roleOf(ctx, roleId)) throw new HttpError(404, 'ROLE_NOT_FOUND', 'roleId does not exist');
        keepAnAdmin(ctx, a);
        a.roleId = roleId;
        a.role = roleId === 'admin' ? 'admin' : 'operator';
        u.role = a.role;
      }
      if (typeof name === 'string' && name.trim()) u.name = name.trim();
      if (email !== undefined) u.email = typeof email === 'string' && email.trim() ? email.trim() : undefined;
      return adminStaff(ctx, a);
    },
  ],
  [
    'POST',
    '/admin/staff/:id/disable',
    (ctx, [id = '']) => {
      const me = inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      if (me.id === id) throw new HttpError(403, 'CANNOT_MODIFY_SELF', 'You cannot disable yourself');
      keepAnAdmin(ctx, a);
      a.disabled = true;
      dropSessions(ctx.db, (x) => x.staffId === id);
      return adminStaff(ctx, a);
    },
  ],
  [
    'POST',
    '/admin/staff/:id/enable',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      a.disabled = false;
      return adminStaff(ctx, a);
    },
  ],
  [
    'POST',
    '/admin/staff/:id/reset-password',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      a.secret = tempPassword(ctx, body<{ temporaryPassword?: unknown }>(ctx).temporaryPassword);
      a.mustChangePassword = true;
      dropSessions(ctx.db, (x) => x.staffId === id);
      return { ok: true };
    },
  ],
  [
    'POST',
    '/admin/staff/:id/sign-out',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      staffAccount(ctx, id);
      const { sessionId } = body<{ sessionId?: unknown }>(ctx);
      const hit = (x: MockSession) => x.staffId === id && (typeof sessionId !== 'string' || x.id === sessionId);
      return { signedOut: dropSessions(ctx.db, hit) };
    },
  ],
  [
    'DELETE',
    '/admin/staff/:id',
    (ctx, [id = '']) => {
      const me = inArea(ctx, 'admin');
      const a = staffAccount(ctx, id);
      if (me.id === id) throw new HttpError(403, 'CANNOT_MODIFY_SELF', 'You cannot remove yourself');
      keepAnAdmin(ctx, a);
      ctx.db.accounts = ctx.db.accounts.filter((x) => x.id !== id);
      ctx.db.users = ctx.db.users.filter((x) => x.userId !== id);
      dropSessions(ctx.db, (x) => x.staffId === id);
      return { ok: true };
    },
  ],
  [
    'GET',
    '/admin/roles',
    (ctx) => (inArea(ctx, 'admin'), { roles: ctx.db.roles, areas: AREAS.map((a) => ({ key: a.id, label: a.label })) }),
  ],
  [
    'POST',
    '/admin/roles',
    (ctx) => {
      inArea(ctx, 'admin');
      const { name, description, copyFrom } = body<Record<string, unknown>>(ctx);
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'VALIDATION_ERROR', 'name is required');
      if (sameName(ctx, name.trim()))
        throw new HttpError(409, 'ROLE_NAME_EXISTS', 'A role with that name already exists');
      const src = typeof copyFrom === 'string' ? roleOf(ctx, copyFrom) : undefined;
      const role: MockRole = {
        id: roleSlug(ctx, name.trim()),
        name: name.trim(),
        description: typeof description === 'string' && description.trim() ? description.trim() : null,
        areas: src?.areas.length ? [...src.areas] : ['live'],
        builtIn: false,
        locked: false,
      };
      ctx.db.roles.push(role);
      return role;
    },
  ],
  [
    'PATCH',
    '/admin/roles/:id',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      const r = editableRole(ctx, id);
      const { name, description } = body<Record<string, unknown>>(ctx);
      if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim())
          throw new HttpError(400, 'VALIDATION_ERROR', 'name cannot be empty');
        if (sameName(ctx, name.trim(), id))
          throw new HttpError(409, 'ROLE_NAME_EXISTS', 'A role with that name already exists');
        r.name = name.trim();
      }
      if (description !== undefined)
        r.description = typeof description === 'string' && description.trim() ? description.trim() : null;
      return r;
    },
  ],
  [
    'PUT',
    '/admin/roles/:id/areas',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      const r = find(roleOf(ctx, id));
      if (id === 'admin') throw new HttpError(403, 'ROLE_LOCKED', "The Admin role's permissions cannot be changed");
      const { areas } = body<{ areas?: unknown }>(ctx);
      if (!Array.isArray(areas)) throw new HttpError(400, 'VALIDATION_ERROR', 'areas must be an array');
      const unknown = areas.find((x) => !AREAS.some((a) => a.id === x));
      if (unknown !== undefined) throw new HttpError(400, 'UNKNOWN_AREA', `Unknown area '${String(unknown)}'`);
      r.areas = [...new Set(areas as AreaId[])];
      return r;
    },
  ],
  [
    'DELETE',
    '/admin/roles/:id',
    (ctx, [id = '']) => {
      inArea(ctx, 'admin');
      editableRole(ctx, id);
      if (staffAccounts(ctx).some((a) => a.roleId === id))
        throw new HttpError(409, 'ROLE_IN_USE', 'Staff still hold this role');
      ctx.db.roles = ctx.db.roles.filter((r) => r.id !== id);
      return { ok: true };
    },
  ],
  ['GET', '/admin/security', (ctx) => (inArea(ctx, 'admin'), ctx.db.security)],
  [
    'PATCH',
    '/admin/security',
    (ctx) => {
      inArea(ctx, 'admin');
      const b = body<Record<string, unknown>>(ctx);
      const sec = ctx.db.security;
      if (!Number.isInteger(b.version)) throw new HttpError(400, 'VALIDATION_ERROR', 'version is required');
      if (b.version !== sec.version)
        throw new HttpError(409, 'VERSION_CONFLICT', 'Security was modified by someone else');
      const int = (k: string, lo: number, hi: number) => {
        const n = b[k];
        if (n === undefined) return undefined;
        if (typeof n !== 'number' || !Number.isInteger(n) || n < lo || n > hi)
          throw new HttpError(400, 'VALIDATION_ERROR', `${k} must be ${lo}-${hi}`);
        return n;
      };
      const autoLockMins = int('autoLockMins', 1, 1440);
      const pwMinLen = int('pwMinLen', PW_FLOOR, PW_CEIL);
      const next = {
        ...sec,
        ...(b.autoLock !== undefined && { autoLock: b.autoLock === true }),
        ...(autoLockMins !== undefined && { autoLockMins }),
        ...(pwMinLen !== undefined && { pwMinLen }),
      };
      ctx.db.security = { ...next, version: sec.version + 1 };
      return ctx.db.security;
    },
  ],
];

// Mirrors rydee-backend src/lambdas/admin-insights/logic.js (search, exports, audit).
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const digits = (v: string) => v.replace(/\D/g, '');
const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function exportRows(ctx: Ctx, dataset: string, filters: Record<string, unknown>) {
  if (dataset === 'riders') {
    const rs = ctx.db.riders
      .map((r) => adminRiderSummary(ctx, r))
      .filter((r) => !filters.status || r.status === filters.status);
    return [
      ['id', 'name', 'phone', 'area', 'status', 'rating', 'rides'],
      ...rs.map((r) => [r.id, r.name, r.phone, r.areaName, r.status, r.rating, r.rides]),
    ];
  }
  if (dataset === 'customers') {
    const status = filters.status === 'blocked' ? 'blocked' : 'active';
    const cs = ctx.db.users
      .filter((u) => u.role === 'customer')
      .map((u) => adminCustomerSummary(ctx, u))
      .filter((c) => c.status === status);
    return [['id', 'name', 'phone', 'rides', 'spent'], ...cs.map((c) => [c.id, c.name, c.phone, c.rides, c.spent])];
  }
  const to = String(filters.to ?? pkDay(Date.now()));
  const from = String(filters.from ?? to);
  if (!isDay(from) || !isDay(to)) throw new HttpError(400, 'VALIDATION_ERROR', 'Bad export date range');
  if (from > to) throw new HttpError(400, 'VALIDATION_ERROR', 'from after to');
  if ((Date.parse(to) - Date.parse(from)) / DAY + 1 > 31)
    throw new HttpError(400, 'RANGE_TOO_LARGE', 'Export range exceeds 31 days');
  const rides = ctx.db.rides.filter((r) => {
    const d = pkDay(Date.parse(r.createdAt));
    return d >= from && d <= to;
  });
  return [
    ['ride', 'rideId', 'date', 'from', 'to', 'customer', 'rider', 'fare', 'status'],
    ...rides.map((r) => [
      r.rideCode,
      r.rideId,
      r.createdAt,
      r.pickup.address,
      r.dropoff.address,
      r.customer.name,
      r.rider?.name,
      r.fare.amount,
      ADMIN_STATUS[r.status],
    ]),
  ];
}

const adminInsightRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/search',
    (ctx) => {
      const areas = toMe(ctx, staffMe(ctx)).areas;
      const q = (ctx.url.searchParams.get('q') ?? '').trim();
      if (q.length < 2 || q.length > 60) throw new HttpError(400, 'VALIDATION_ERROR', 'q must be 2-60 chars');
      const term = q.toLowerCase();
      const d = digits(q);
      const out: Record<string, unknown[]> = {};
      if (areas.includes('rides'))
        out.rides = ctx.db.rides
          .filter((r) => r.rideCode.toLowerCase() === term || r.rideId === term)
          .slice(0, 5)
          .map(adminRideSummary);
      if (areas.includes('riders'))
        out.riders = ctx.db.riders
          .map((r) => adminRiderSummary(ctx, r))
          .filter(
            (r) =>
              r.name.toLowerCase().includes(term) ||
              (d.length > 0 && digits(r.phone).includes(d)) ||
              (r.plate ?? '').toLowerCase().includes(term),
          )
          .slice(0, 5);
      if (areas.includes('customers'))
        out.customers = ctx.db.users
          .filter((u) => u.role === 'customer')
          .filter(
            (u) =>
              u.userId === q || (d.length >= 3 ? digits(u.phone).includes(d) : u.name.toLowerCase().includes(term)),
          )
          .slice(0, 5)
          .map((u) => adminCustomerSummary(ctx, u));
      if (areas.includes('support')) out.tickets = [];
      return out;
    },
  ],
  [
    'POST',
    '/admin/exports',
    (ctx) => {
      staffMe(ctx);
      const b = body<{ dataset?: unknown; filters?: Record<string, unknown> }>(ctx);
      const dataset = String(b.dataset ?? '');
      if (!['riders', 'customers', 'rides'].includes(dataset))
        throw new HttpError(400, 'VALIDATION_ERROR', 'dataset must be riders|customers|rides');
      const [header = [], ...rows] = exportRows(ctx, dataset, b.filters ?? {});
      const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n');
      return {
        url: `data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`,
        expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
        rows: rows.length,
      };
    },
  ],
  [
    'GET',
    '/admin/audit',
    (ctx) => {
      inArea(ctx, 'admin');
      const p = ctx.url.searchParams;
      const to = p.get('to') ?? new Date().toISOString().slice(0, 10);
      const from = p.get('from') ?? new Date(Date.now() - 29 * DAY).toISOString().slice(0, 10);
      if (!isDay(from) || !isDay(to)) throw new HttpError(400, 'VALIDATION_ERROR', 'Bad date');
      if (from > to) throw new HttpError(400, 'VALIDATION_ERROR', 'from after to');
      const rows = ctx.db.audit
        .filter((e) => e.at >= from && e.at.slice(0, 10) <= to)
        .filter((e) => !p.get('actorId') || e.actorId === p.get('actorId'))
        .filter((e) => !p.get('action') || e.action === p.get('action'))
        .filter((e) => !p.get('objType') || e.targetType === p.get('objType'))
        .sort((x, y) => y.at.localeCompare(x.at))
        .map((e) => ({
          id: e.auditId,
          at: e.at,
          actor: {
            id: e.actorId,
            name: e.actorName,
            roleName: ctx.db.roles.find((r) => r.id === e.actorRole)?.name ?? e.actorRole,
          },
          action: e.action,
          label: e.label ?? null,
          objType: e.targetType,
          objId: e.targetId,
          objLabel: e.targetLabel ?? null,
          details: e.details,
        }));
      return adminPage(ctx, rows);
    },
  ],
];

// Mirrors rydee-backend src/lambdas/admin-config/logic.js (settings area admin, fares area pricing).
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const intIn = (lo: number, hi: number) => (v: unknown) => isInt(v) && v >= lo && v <= hi;
const strUpTo = (n: number) => (v: unknown) => typeof v === 'string' && v.length <= n;
const SETTING_CHECKS: Record<string, (v: unknown) => boolean> = {
  riderNewRideCountdownSec: intIn(10, 120),
  resendMinGapSec: intIn(26, 600),
  maxQueued: intIn(0, 1000),
  customerWait: intIn(0, 3600),
  noShowFee: intIn(0, 10000),
  cancelFreeMins: intIn(0, 120),
  supportHours: strUpTo(200),
  sosNumbers: (v) => Array.isArray(v) && v.length <= 20 && v.every(strUpTo(40)),
  fb: strUpTo(300),
  ig: strUpTo(300),
};
const settingsView = (ctx: Ctx) => {
  const { config, version } = ctx.db.settings;
  return { ...config, version, settings: config };
};
const faresView = (ctx: Ctx) => {
  const fares = { ...ctx.db.settings.fares, feePct: 0 };
  return { ...fares, version: ctx.db.settings.version, fares };
};
const configVersion = (ctx: Ctx, sent: unknown) => {
  if (!isInt(sent)) throw new HttpError(400, 'VALIDATION_ERROR', 'version is required');
  if (sent !== ctx.db.settings.version) throw new HttpError(409, 'CONFLICT', 'Settings changed since you loaded them');
};

const adminConfigRoutes: [string, string, Handler][] = [
  ['GET', '/admin/settings', (ctx) => (inArea(ctx, 'admin'), settingsView(ctx))],
  [
    'PATCH',
    '/admin/settings',
    (ctx) => {
      inArea(ctx, 'admin');
      const { version, ...sent } = body<Record<string, unknown>>(ctx);
      const bad = Object.entries(sent).filter(([k, v]) => !SETTING_CHECKS[k]?.(v));
      if (bad.length)
        throw new HttpError(400, 'VALIDATION_ERROR', `Invalid settings: ${bad.map(([k]) => k).join(', ')}`);
      if (!Object.keys(sent).length) throw new HttpError(400, 'VALIDATION_ERROR', 'No settable fields in the request');
      configVersion(ctx, version);
      const merged = { ...ctx.db.settings.config, ...sent };
      const floor = Math.max(Number(merged.riderNewRideCountdownSec), 25);
      if (!(Number(merged.resendMinGapSec) > floor))
        throw new HttpError(400, 'VALIDATION_ERROR', `resendMinGapSec must be greater than ${floor}`);
      ctx.db.settings = { ...ctx.db.settings, config: merged, version: ctx.db.settings.version + 1 };
      return settingsView(ctx);
    },
  ],
  ['GET', '/admin/fares', (ctx) => (inArea(ctx, 'pricing'), faresView(ctx))],
  [
    'PUT',
    '/admin/fares',
    (ctx) => {
      inArea(ctx, 'pricing');
      const b = body<Record<string, unknown>>(ctx);
      const ok =
        isNum(b.baseFare) &&
        b.baseFare >= 0 &&
        b.baseFare <= 500 &&
        isNum(b.perKm) &&
        b.perKm >= 1 &&
        b.perKm <= 200 &&
        intIn(0, 1000)(b.minFare) &&
        (b.feePct === undefined || (isNum(b.feePct) && b.feePct >= 0 && b.feePct <= 50));
      if (!ok) throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid fares');
      configVersion(ctx, b.version);
      ctx.db.settings = {
        ...ctx.db.settings,
        fares: { baseFare: b.baseFare as number, perKm: b.perKm as number, minFare: b.minFare as number },
        version: ctx.db.settings.version + 1,
      };
      return faresView(ctx);
    },
  ],
];

// Mirrors rydee-backend src/lambdas/admin-safety/logic.js (area safety, codes NOT_FOUND / INVALID_STATE).
const safetyText = (v: unknown, field: string) => {
  const text = typeof v === 'string' ? v.trim() : '';
  if (!text) throw new HttpError(400, 'VALIDATION_ERROR', `${field} is required`);
  if (text.length > 2000) throw new HttpError(400, 'VALIDATION_ERROR', `${field} exceeds 2000 characters`);
  return text;
};
const sosByNo = (ctx: Ctx, no: string) => {
  const sos = ctx.db.sos.find((x) => x.no === no);
  if (!sos) throw new HttpError(404, 'NOT_FOUND', 'No such SOS');
  return sos;
};
const reportByNo = (ctx: Ctx, no: string) => {
  const report = ctx.db.reports.find((x) => x.no === no);
  if (!report) throw new HttpError(404, 'NOT_FOUND', 'No such report');
  return report;
};
const safetyPage = <T extends { createdAt: string }>(ctx: Ctx, rows: T[]) => {
  const limit = Math.min(100, Math.max(1, Number(ctx.url.searchParams.get('limit')) || 25));
  const from = Number(ctx.url.searchParams.get('cursor') ?? 0);
  const sorted = [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const next = from + limit;
  return json(200, { data: sorted.slice(from, next), meta: { cursor: next < sorted.length ? String(next) : null } });
};

const adminSafetyRoutes: [string, string, Handler][] = [
  [
    'GET',
    '/admin/safety/sos',
    (ctx) => {
      inArea(ctx, 'safety');
      const status = (ctx.url.searchParams.get('status') ?? 'active').toLowerCase();
      if (status !== 'active' && status !== 'resolved')
        throw new HttpError(400, 'VALIDATION_ERROR', 'status must be active or resolved');
      return safetyPage(
        ctx,
        ctx.db.sos.filter((x) => x.status === status),
      );
    },
  ],
  [
    'POST',
    '/admin/safety/sos/:no/notes',
    (ctx, [no = '']) => {
      const me = inArea(ctx, 'safety');
      const text = safetyText(body<{ text?: unknown }>(ctx).text, 'text');
      const sos = sosByNo(ctx, no);
      const at = new Date().toISOString();
      sos.notes.push({ at, by: me.id, text });
      sos.updatedAt = at;
      return sos;
    },
  ],
  [
    'POST',
    '/admin/safety/sos/:no/resolve',
    (ctx, [no = '']) => {
      const me = inArea(ctx, 'safety');
      const raw = body<{ note?: unknown }>(ctx).note;
      const note = raw == null ? null : safetyText(raw, 'note');
      const sos = sosByNo(ctx, no);
      if (sos.status === 'resolved') throw new HttpError(409, 'INVALID_STATE', 'SOS already resolved');
      const at = new Date().toISOString();
      Object.assign(sos, { status: 'resolved', resolvedBy: me.id, resolvedAt: at, updatedAt: at });
      if (note) sos.notes.push({ at, by: me.id, text: note });
      return sos;
    },
  ],
  [
    'GET',
    '/admin/safety/reports',
    (ctx) => {
      inArea(ctx, 'safety');
      const status = ctx.url.searchParams.get('status')?.toLowerCase() ?? null;
      if (status !== null && !REPORT_STATUSES.includes(status as ReportStatus))
        throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid status filter');
      return safetyPage(
        ctx,
        ctx.db.reports.filter((x) => !status || x.status === status),
      );
    },
  ],
  [
    'POST',
    '/admin/safety/reports/:no/status',
    (ctx, [no = '']) => {
      const me = inArea(ctx, 'safety');
      const target = String(body<{ status?: unknown }>(ctx).status ?? '').toLowerCase();
      if (target !== 'reviewing' && target !== 'closed')
        throw new HttpError(400, 'VALIDATION_ERROR', 'status must be reviewing or closed');
      const report = reportByNo(ctx, no);
      if (REPORT_ORDER[target] <= REPORT_ORDER[report.status])
        throw new HttpError(409, 'INVALID_STATE', `Cannot move report from ${report.status} to ${target}`);
      const at = new Date().toISOString();
      report.history.push({ at, status: target, by: me.id });
      Object.assign(report, { status: target, updatedAt: at });
      return report;
    },
  ],
  [
    'POST',
    '/admin/safety/reports/:no/warn',
    (ctx, [no = '']) => {
      const me = inArea(ctx, 'safety');
      const text = safetyText(body<{ text?: unknown }>(ctx).text, 'text');
      const report = reportByNo(ctx, no);
      return {
        id: crypto.randomUUID(),
        userId: report.about.id,
        kind: 'warning',
        title: 'Safety warning',
        body: text,
        by: me.id,
        ref: `REPORT#${no}`,
        at: new Date().toISOString(),
      };
    },
  ],
];

const routes: [string, string, Handler][] = [
  ['GET', '/health', () => ({ ok: true })],
  ...adminRoutes,
  ...adminRiderRoutes,
  ...adminCustomerRoutes,
  ...adminLiveRoutes,
  ...adminSafetyRoutes,
  ...adminConfigRoutes,
  ...adminInsightRoutes,
  ...adminStaffRoutes,
  [
    'POST',
    '/admin/auth/sign-in',
    (ctx) => {
      const { phone, password } = body<{ phone?: unknown; password?: unknown }>(ctx);
      if (typeof phone !== 'string' || typeof password !== 'string' || !phone || !password)
        throw new HttpError(400, 'VALIDATION_ERROR', 'phone and password are required');
      const acc = ctx.db.accounts.find(
        (a) => STAFF.has(a.role) && normPhone(a.phone) === normPhone(phone) && a.secret === password,
      );
      if (!acc || acc.disabled) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Wrong phone or password');
      const at = new Date().toISOString();
      const sid = crypto.randomUUID();
      acc.lastSignInAt = at;
      ctx.db.sessions.push({
        id: sid,
        staffId: acc.id,
        device: 'Web browser',
        ip: null,
        createdAt: at,
        lastSeenAt: at,
      });
      return {
        accessToken: `mock.${acc.id}.${sid}`,
        expiresAt: new Date(Date.now() + 8 * 3_600_000).toISOString(),
        me: toMe(ctx, acc),
      };
    },
  ],
  [
    'POST',
    '/admin/auth/sign-out',
    (ctx) => {
      staffMe(ctx);
      dropSessions(ctx.db, (x) => x.id === ctx.sid);
      return { ok: true };
    },
  ],
  ['GET', '/admin/me', (ctx) => toMe(ctx, staffMe(ctx))],
  [
    'PATCH',
    '/admin/me',
    (ctx) => {
      const me = staffMe(ctx);
      const { name } = body<{ name?: unknown }>(ctx);
      if (typeof name !== 'string' || !name.trim()) throw new HttpError(400, 'VALIDATION_ERROR', 'name is required');
      find(ctx.db.users.find((u) => u.userId === me.id)).name = name.trim();
      return toMe(ctx, me);
    },
  ],
  [
    'POST',
    '/admin/me/password',
    (ctx) => {
      const me = staffMe(ctx);
      const { currentPassword, newPassword } = body<{ currentPassword?: unknown; newPassword?: unknown }>(ctx);
      if (currentPassword !== me.secret) throw new HttpError(401, 'WRONG_PASSWORD', 'Current password is incorrect');
      if (typeof newPassword !== 'string' || newPassword.length < 8)
        throw new HttpError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters');
      if (newPassword === currentPassword)
        throw new HttpError(400, 'PASSWORD_UNCHANGED', 'New password must differ from the current one');
      me.secret = newPassword;
      me.mustChangePassword = false;
      return { ok: true };
    },
  ],
  [
    'POST',
    '/tokens',
    (ctx) => {
      const { phone = '', pin: p = '' } = body<{ phone?: string; pin?: string }>(ctx);
      const acc = login(ctx, 'rider', phone, p);
      const r = riderById(ctx, acc.id);
      if (r.activationStatus !== 'active') throw new HttpError(403, 'not-activated');
      return {
        userId: r.userId,
        profile: { riderId: r.userId, name: r.name, phone: r.phone, activationStatus: r.activationStatus },
        accessToken: issue(r.userId),
        refreshToken: issue(r.userId),
        expiresIn: 1800,
      };
    },
  ],
  [
    'GET',
    '/riders',
    (ctx) => {
      staff(ctx);
      const status = ctx.url.searchParams.get('status');
      const q = searchQuery(ctx);
      return {
        riders: ctx.db.riders
          .filter((r) => !status || r.activationStatus === status)
          .filter((r) => matchesSearch(q, { text: [r.name, r.cnic, r.userId], phones: [r.phone] }))
          .map(publicRider),
      };
    },
  ],
  [
    'GET',
    '/riders/:id',
    (ctx, [id = '']) => {
      selfOrStaff(ctx, id);
      return { rider: publicRider(riderById(ctx, id)) };
    },
  ],
  [
    'PATCH',
    '/riders/:id',
    (ctx, [id = '']) => {
      selfOrStaff(ctx, id);
      const r = riderById(ctx, id);
      const b = body<Record<string, unknown>>(ctx);
      for (const f of PATCHABLE) {
        if (b[f] === undefined) continue;
        if (typeof b[f] !== 'string') throw new HttpError(400, 'invalid-body', `${f} must be a string.`);
        Object.assign(r, { [f]: b[f] });
      }
      if (STAFF.has(ctx.me!.role) && b.gender !== undefined) {
        if (b.gender !== 'm' && b.gender !== 'f') throw new HttpError(400, 'invalid-body');
        r.gender = b.gender;
      }
      if (STAFF.has(ctx.me!.role) && b.phone !== undefined) {
        const next = normPhone(String(b.phone));
        if (!/^\+\d{10,15}$/.test(next)) throw new HttpError(400, 'invalid-body', 'Enter a valid phone number.');
        if (next !== normPhone(r.phone)) {
          if (ctx.db.accounts.some((a) => a.id !== r.userId && normPhone(a.phone) === next))
            throw new HttpError(409, 'duplicate-phone', 'This phone number is already in use.');
          const acc = ctx.db.accounts.find((a) => a.id === r.userId);
          if (acc) acc.phone = next;
        }
        r.phone = next;
      }
      if (b.activationStatus !== undefined && STAFF.has(ctx.me!.role)) {
        if (!['pending', 'active', 'blocked', 'offboarded'].includes(String(b.activationStatus)))
          throw new HttpError(400, 'invalid-body');
        r.activationStatus = b.activationStatus as MockRider['activationStatus'];
      }
      for (const ride of ctx.db.rides)
        if (ride.rider?.riderId === r.userId)
          Object.assign(ride.rider, { name: r.name, vehicle: r.vehicle, plate: r.plate, photoUrl: r.photoUrl ?? null });
      if (r.activationStatus !== 'active') {
        r.online = false;
        r.lastLocation = null;
      }
      return { rider: publicRider(r) };
    },
  ],
  [
    'POST',
    '/riders/:id/activation',
    (ctx, [id = '']) => {
      staff(ctx);
      const r = riderById(ctx, id);
      setPin(ctx, id);
      r.activationStatus = 'active';
      return { rider: publicRider(r) };
    },
  ],
  [
    'POST',
    '/riders/:id/pin-reset',
    (ctx, [id = '']) => {
      staff(ctx);
      riderById(ctx, id);
      setPin(ctx, id);
    },
  ],
  [
    'GET',
    '/riders/:id/stats',
    (ctx, [id = '']): RiderStats => {
      selfOrStaff(ctx, id);
      riderById(ctx, id);
      const range = (ctx.url.searchParams.get('range') ?? '30d') as RiderStats['range'];
      const since = sinceOf(range);
      const mine = ctx.db.rides.filter((r) => r.rider?.riderId === id && Date.parse(r.createdAt) >= since);
      const completed = mine.filter((r) => r.status === 'completed');
      const gross = completed.reduce((a, r) => a + r.fare.amount, 0);
      return {
        range,
        earnings: {
          gross,
          net: completed.reduce((a, r) => a + (r.payment?.riderNet ?? r.fare.amount), 0),
          currency: 'PKR',
        },
        rides: {
          completed: completed.length,
          cancelled: mine.filter((r) => r.status === 'cancelled').length,
          total: mine.length,
        },
        distanceKm: +completed.reduce((a, r) => a + r.distanceKm, 0).toFixed(1),
        rating: dist(completed.flatMap((r) => (r.rating ? [r.rating] : []))),
        topAreas: topAreas(completed),
        trend: trend(mine, range === 'all', 'gross', (r) => r.fare.amount),
      };
    },
  ],
  [
    'GET',
    '/riders/:id/feedback',
    (ctx, [id = '']) => {
      selfOrStaff(ctx, id);
      const COMMENTS = [
        'Very polite and on time.',
        'Safe driving, thank you!',
        null,
        'Bike was clean.',
        null,
        'Took a longer route.',
      ];
      const items: FeedbackItem[] = ctx.db.rides
        .filter((r) => r.rider?.riderId === id && r.rating)
        .map((r, i) => ({
          rideId: r.rideId,
          rating: r.rating!,
          comment: COMMENTS[i % COMMENTS.length] ?? null,
          customerName: r.customer.name,
          createdAt: r.completedAt ?? r.createdAt,
        }));
      return page(ctx, items);
    },
  ],
  [
    'GET',
    '/riders/:id/documents',
    (ctx, [id = '']) => {
      selfOrStaff(ctx, id);
      return { documents: ctx.db.docs.filter((d) => d.riderId === id).map(toDoc) };
    },
  ],
  [
    'POST',
    '/riders/:id/documents',
    (ctx, [id = '']) => {
      selfOrStaff(ctx, id);
      const form = ctx.body as FormData;
      const file = form.get('file');
      if (!(file instanceof Blob)) throw new HttpError(400, 'invalid-body');
      if (file.size > 4 * 1024 * 1024) throw new HttpError(413, 'payload-too-large');
      if (!['image/jpeg', 'image/png', 'application/pdf'].includes(file.type))
        throw new HttpError(415, 'unsupported-media-type');
      const doc: MockDoc = {
        riderId: id,
        docId: `${id}-doc-${Date.now()}`,
        type: String(form.get('type') ?? 'other') as MockDoc['type'],
        name: (form.get('name') as string | null) ?? null,
        status: 'pending',
        reason: null,
        contentType: file.type,
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        uploadedBy: ctx.me!.id,
        blob: file,
      };
      ctx.db.docs.push(doc);
      return { document: toDoc(doc) };
    },
  ],
  [
    'GET',
    '/riders/:id/documents/:docId/content',
    (ctx, [id = '', docId]) => {
      selfOrStaff(ctx, id);
      const d = find(ctx.db.docs.find((x) => x.riderId === id && x.docId === docId));
      return new Response(d.blob ?? placeholderDoc(d, riderById(ctx, id).name), {
        headers: { 'Content-Type': d.blob?.type ?? 'image/svg+xml' },
      });
    },
  ],
  [
    'PATCH',
    '/riders/:id/documents/:docId',
    (ctx, [id = '', docId]) => {
      staff(ctx);
      const d = find(ctx.db.docs.find((x) => x.riderId === id && x.docId === docId));
      const { status, reason } = body<{ status?: MockDoc['status']; reason?: string }>(ctx);
      if (status !== 'approved' && status !== 'rejected') throw new HttpError(400, 'invalid-body');
      d.status = status;
      d.reason = status === 'rejected' ? (reason ?? null) : null;
      return { document: toDoc(d) };
    },
  ],
  [
    'DELETE',
    '/riders/:id/documents/:docId',
    (ctx, [id, docId]) => {
      staff(ctx);
      const i = ctx.db.docs.findIndex((x) => x.riderId === id && x.docId === docId);
      if (i < 0) throw new HttpError(404, 'not-found');
      ctx.db.docs.splice(i, 1);
      return undefined;
    },
  ],
  [
    'GET',
    '/rides',
    (ctx) => {
      const me = need(ctx);
      const q = ctx.url.searchParams;
      const status = q.get('status')?.split(',');
      const from = q.get('from');
      const to = q.get('to');
      const text = searchQuery(ctx);
      const rides = ctx.db.rides.filter(
        (r) =>
          (STAFF.has(me.role) || r.rider?.riderId === me.id || r.customer.userId === me.id) &&
          (!status || status.includes(r.status)) &&
          (!q.get('riderId') || r.rider?.riderId === q.get('riderId')) &&
          (!q.get('customerId') || r.customer.userId === q.get('customerId')) &&
          (!from || r.createdAt >= from) &&
          (!to || r.createdAt <= to) &&
          matchesSearch(text, {
            text: [r.rideCode, r.customer.name, r.rider?.name],
            phones: [r.customer.phone, r.rider?.phone],
          }),
      );
      return page(ctx, rides);
    },
  ],
  [
    'GET',
    '/rides/summary',
    (ctx) => {
      staff(ctx);
      const counts = { matching: 0, accepted: 0, arrived: 0, in_progress: 0, completed: 0, cancelled: 0 };
      for (const r of ctx.db.rides) counts[r.status]++;
      const d = new Date();
      const monthly = Array.from({ length: 6 }, (_, i) => {
        const m = new Date(d.getFullYear(), d.getMonth() - 5 + i, 1);
        const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
        const inMonth = ctx.db.rides.filter((r) => dayKey(r.createdAt, true) === key);
        return {
          month: key,
          completed: inMonth.filter((r) => r.status === 'completed').length,
          cancelled: inMonth.filter((r) => r.status === 'cancelled').length,
        };
      });
      return { counts, monthly, areas: topAreas(ctx.db.rides), dispatch: dispatchStats(ctx.db.rides, Date.now()) };
    },
  ],
  [
    'GET',
    '/rides/by-code/:code',
    (ctx, [code]) => {
      staff(ctx);
      return { ride: find(ctx.db.rides.find((r) => r.rideCode.toLowerCase() === code?.toLowerCase())) };
    },
  ],
  ['GET', '/rides/:id', (ctx, [id = '']) => ({ ride: rideById(ctx, id) })],
  [
    'POST',
    '/rides/:id/status',
    (ctx, [id = '']) => {
      staff(ctx);
      const ride = rideById(ctx, id);
      const { status } = body<{ status?: RideStatus }>(ctx);
      const next: Partial<Record<RideStatus, RideStatus>> = {
        accepted: 'arrived',
        arrived: 'in_progress',
        in_progress: 'completed',
      };
      if (!status || next[ride.status] !== status) throw new HttpError(409, 'invalid-transition');
      const at = new Date().toISOString();
      ride.status = status;
      ride.updatedAt = at;
      if (status === 'arrived') ride.arrivedAt ??= at;
      if (status === 'in_progress') ride.startedAt = at;
      if (status === 'completed') {
        ride.completedAt = at;
        ride.eta = null;
        if (ride.payment) Object.assign(ride.payment, riderMoney(ride.payment.fare, 0));
      }
      return { ride };
    },
  ],
  [
    'GET',
    '/tickets',
    (ctx) => {
      const me = need(ctx);
      const status = ctx.url.searchParams.get('status');
      if (status !== null && !TICKET_STATUSES.includes(status as TicketStatus))
        throw new HttpError(400, 'invalid-query');
      const q = searchQuery(ctx);
      const items = ctx.db.tickets
        .filter((x) => (STAFF.has(me.role) || x.userId === me.id) && (!status || x.status === status))
        .filter((x) => matchesSearch(q, { text: [x.code, x.subject, x.name, x.rideCode], phones: [x.phone] }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return page(ctx, items);
    },
  ],
  [
    'POST',
    '/tickets',
    (ctx) => {
      const me = need(ctx);
      const isStaff = STAFF.has(me.role);
      const b = body<Record<string, unknown>>(ctx);
      const subject = ticketText(b.subject, 'subject', 120);
      const text = ticketText(b.text, 'text', 2000);
      const category = (b.category ?? 'other') as TicketCategory;
      if (!TICKET_CATEGORIES.includes(category)) throw new HttpError(400, 'invalid-body');
      const priority = isStaff ? ((b.priority ?? 'medium') as TicketPriority) : 'medium';
      if (!TICKET_PRIORITIES.includes(priority)) throw new HttpError(400, 'invalid-body');
      let ride: Ride | undefined;
      if (b.rideId || b.rideCode) {
        ride = ctx.db.rides.find((r) =>
          b.rideId ? r.rideId === b.rideId : r.rideCode === String(b.rideCode).trim().toUpperCase(),
        );
        if (!ride) throw new HttpError(404, 'not-found', 'Ride not found.');
      }
      let from: Ticket['from'];
      let userId: string | null = null;
      let who: { name: string; phone: string | null };
      if (isStaff) {
        if (b.from !== 'customer' && b.from !== 'rider') throw new HttpError(400, 'invalid-body');
        from = b.from;
        if (typeof b.userId === 'string' && b.userId) {
          userId = b.userId;
          who = ticketParty(ctx, from, userId);
        } else {
          const phone = typeof b.phone === 'string' && b.phone.trim() ? b.phone.trim() : null;
          who = { name: ticketText(b.name, 'name', 80), phone };
        }
      } else {
        if (me.role !== 'customer' && me.role !== 'rider') throw new HttpError(403, 'forbidden');
        from = me.role;
        userId = me.id;
        who = ticketParty(ctx, from, userId);
        const party = from === 'rider' ? ride?.rider?.riderId : ride?.customer.userId;
        if (ride && party !== me.id) throw new HttpError(404, 'not-found', 'Ride not found.');
      }
      const at = new Date().toISOString();
      const ticket: Ticket = {
        ticketId: crypto.randomUUID(),
        code: `TK-${String(++ctx.db.nextTicket).padStart(6, '0')}`,
        from,
        userId,
        ...who,
        rideId: ride?.rideId ?? null,
        rideCode: ride?.rideCode ?? null,
        category,
        priority,
        subject,
        status: 'open',
        agentId: null,
        agentName: null,
        createdAt: at,
        updatedAt: at,
        lastMessageAt: at,
        messageCount: 1,
      };
      const message: TicketMessage = {
        msgId: crypto.randomUUID(),
        from: isStaff ? 'staff' : from,
        authorId: me.id,
        authorName: isStaff ? staffName(ctx, me.id) : who.name,
        text,
        createdAt: at,
      };
      ctx.db.tickets.unshift(ticket);
      ctx.db.ticketMsgs.set(ticket.ticketId, [message]);
      return json(201, { ticket, messages: [message] });
    },
  ],
  [
    'GET',
    '/tickets/:id',
    (ctx, [id = '']) => {
      const ticket = visibleTicket(ctx, id);
      return { ticket, messages: ctx.db.ticketMsgs.get(id) ?? [] };
    },
  ],
  [
    'POST',
    '/tickets/:id/messages',
    (ctx, [id = '']) => {
      const me = need(ctx);
      const ticket = visibleTicket(ctx, id);
      const isStaff = STAFF.has(me.role);
      const at = new Date().toISOString();
      const message: TicketMessage = {
        msgId: crypto.randomUUID(),
        from: isStaff ? 'staff' : ticket.from,
        authorId: me.id,
        authorName: isStaff ? staffName(ctx, me.id) : ticket.name,
        text: ticketText(body<{ text?: unknown }>(ctx).text, 'text', 2000),
        createdAt: at,
      };
      ctx.db.ticketMsgs.set(id, [...(ctx.db.ticketMsgs.get(id) ?? []), message]);
      Object.assign(ticket, {
        status: isStaff ? (ticket.status === 'open' ? 'pending' : ticket.status) : 'open',
        agentId: ticket.agentId ?? (isStaff ? me.id : null),
        agentName: ticket.agentName ?? (isStaff ? message.authorName : null),
        updatedAt: at,
        lastMessageAt: at,
        messageCount: ticket.messageCount + 1,
      });
      return json(201, { ticket, message });
    },
  ],
  [
    'PATCH',
    '/tickets/:id',
    (ctx, [id = '']) => {
      const me = staff(ctx);
      const b = body<{ status?: TicketStatus; priority?: TicketPriority; agentId?: string | null }>(ctx);
      if (b.status === undefined && b.priority === undefined && b.agentId === undefined)
        throw new HttpError(400, 'invalid-body');
      if (b.status !== undefined && !TICKET_STATUSES.includes(b.status)) throw new HttpError(400, 'invalid-body');
      if (b.priority !== undefined && !TICKET_PRIORITIES.includes(b.priority)) throw new HttpError(400, 'invalid-body');
      const ticket = visibleTicket(ctx, id);
      if (b.agentId) {
        const agent = ctx.db.users.find((u) => u.userId === b.agentId);
        if (b.agentId !== me.id && (!agent || !STAFF.has(agent.role)))
          throw new HttpError(400, 'invalid-body', 'agentId must be a staff user.');
      }
      Object.assign(ticket, {
        ...(b.status && { status: b.status }),
        ...(b.priority && { priority: b.priority }),
        ...(b.agentId !== undefined && {
          agentId: b.agentId,
          agentName: b.agentId ? staffName(ctx, b.agentId) : null,
        }),
        updatedAt: new Date().toISOString(),
      });
      return { ticket };
    },
  ],
  [
    'POST',
    '/rides/:id/cancellation',
    (ctx, [id = '']) => {
      staff(ctx);
      const ride = rideById(ctx, id);
      if (TERMINAL.includes(ride.status) || ride.status === 'in_progress')
        throw new HttpError(409, 'invalid-transition');
      ride.status = 'cancelled';
      ride.cancelledBy = 'system';
      ride.cancelReason = body<{ reason?: string }>(ctx).reason ?? null;
      ride.updatedAt = new Date().toISOString();
      ride.eta = null;
      return { ride };
    },
  ],
  [
    'POST',
    '/rides/:id/refunds',
    (ctx, [id = '']) => {
      staff(ctx);
      const ride = rideById(ctx, id);
      const { amount, reason } = refundBody(ctx);
      if (ride.status !== 'completed')
        throw new HttpError(409, 'ride-not-completed', 'Only completed rides can be refunded.');
      const done = ride.refunds?.total ?? 0;
      const left = (ride.payment?.fare ?? ride.fare.amount) - done;
      if (amount > left) throw new HttpError(409, 'refund-exceeds-fare', `At most PKR ${left} can still be refunded.`);
      const count = (ride.refunds?.count ?? 0) + 1;
      const out = applyRefund(ctx, ride.customer.userId, amount, {
        txnId: `${id}#refund#${count}`,
        type: 'refund',
        rideId: id,
        reason,
      });
      ride.refunds = { total: done + amount, count };
      ride.updatedAt = new Date().toISOString();
      return json(201, { ride, ...out });
    },
  ],
  [
    'GET',
    '/rides/:id/chat',
    (ctx, [id = '']) => {
      rideById(ctx, id);
      return { items: ctx.db.chats.get(id) ?? [], reads: [], nextCursor: null };
    },
  ],
  [
    'POST',
    '/rides/:id/messages',
    (ctx, [id = '']) => {
      const me = need(ctx);
      const ride = rideById(ctx, id);
      if (TERMINAL.includes(ride.status)) throw new HttpError(409, 'chat-closed');
      const { msgId = '', text = '', sentAt } = body<{ msgId?: string; text?: string; sentAt?: number }>(ctx);
      const list = ctx.db.chats.get(id) ?? [];
      list.push({
        msgId,
        from: me.id,
        role: STAFF.has(me.role) ? 'staff' : (me.role as 'customer' | 'rider'),
        text,
        sentAt,
        serverTs: Date.now(),
      });
      ctx.db.chats.set(id, list);
      return { result: 'sent', msgId };
    },
  ],
];

const compiled = routes.map(([method, path, fn]) => ({
  method,
  path,
  re: new RegExp(`^${path.replace(/:[^/]+/g, '([^/]+)')}$`),
  fn,
}));

export function createMockServer(db: MockDb = createMockDb()) {
  return async (url: URL, init: RequestInit = {}): Promise<Response> => {
    const method = (init.method ?? 'GET').toUpperCase();
    const path = url.pathname.replace(/^\/v1/, '') || '/';
    const headers = new Headers(init.headers);
    const token = headers.get('Authorization')?.replace(/^Bearer /, '');
    const found = (token && db.accounts.find((a) => a.id === tokenOwner(token))) || null;
    const sid = token ? tokenSid(token) : null;
    const me = found && STAFF.has(found.role) && !liveSession(db, found.id, sid) ? null : found;
    if (token && !me) return json(401, { error: { code: 'SESSION_EXPIRED', message: 'Session expired' } });
    const admin = path.startsWith('/admin/');
    const parsed = typeof init.body === 'string' ? (JSON.parse(init.body) as unknown) : init.body;
    for (const r of compiled) {
      if (r.method !== method) continue;
      const m = path.match(r.re);
      if (!m) continue;
      try {
        if (me?.mustChangePassword && !PWD_CHANGE_ALLOWED.has(`${method} ${r.path}`))
          throw new HttpError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your password first.');
        const params = m.slice(1).map(decodeURIComponent);
        const raw = r.fn({ db, method, url, body: parsed, me, sid }, params);
        const out = admin && raw !== undefined && !(raw instanceof Response) ? { data: raw } : raw;
        const res =
          out instanceof Response
            ? out
            : out === undefined
              ? new Response(null, { status: 204 })
              : json(method === 'POST' && path === '/admin/riders' ? 201 : 200, out);
        if (res.ok && method !== 'GET') {
          const sent = res.status === 204 ? {} : admin && !(raw instanceof Response) ? raw : await res.clone().json();
          const data = (admin && raw instanceof Response ? (sent as { data?: unknown }).data : sent) as Record<
            string,
            unknown
          >;
          recordAudit(db, me, `${method} ${r.path}`, params, (parsed ?? {}) as Record<string, unknown>, data);
        }
        return res;
      } catch (e) {
        if (e instanceof HttpError) return json(e.status, { error: { code: e.code, message: e.message } });
        throw e;
      }
    }
    return json(404, { error: { code: 'not-found', message: `No mock for ${method} ${path}` } });
  };
}

export function installMockApi() {
  const server = createMockServer();
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
    if (!url.pathname.startsWith('/v1/') && !url.pathname.startsWith('/admin/')) return real(input, init);
    await new Promise((r) => setTimeout(r, 120 + Math.random() * 180));
    return server(url, init);
  };
}
