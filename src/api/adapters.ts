import type {
  AdminAuditItem,
  AdminCandidate,
  AdminCustomer,
  AdminCustomerSummary,
  AdminDispatchRequest,
  AdminDocKey,
  AdminFares,
  AdminLiveRider,
  AdminPlace,
  AdminReview,
  AdminRide,
  AdminRider,
  AdminRiderDoc,
  AdminRideStatus,
  AdminRideSummary,
  AdminRiderSummary,
  AdminReport,
  AdminSettings,
  AdminReportParty,
  AdminSos,
} from './admin-types';
import type {
  AppSettings,
  AuditEntry,
  CancelledBy,
  Customer,
  DispatchCandidate,
  DispatchRequest,
  DocumentType,
  Endpoint,
  Fares,
  FeedbackItem,
  LiveRider,
  LiveState,
  PublicRider,
  Ride,
  ReportParty,
  RiderDocument,
  RideStatus,
  SafetyReport,
  Sos,
} from './types';

// The portal keeps its own status names; no_show and expired show as cancelled with the reason.
const STATUS: Record<AdminRideStatus, RideStatus> = {
  requested: 'matching',
  to_pickup: 'accepted',
  arrived: 'arrived',
  on_trip: 'in_progress',
  completed: 'completed',
  cancelled: 'cancelled',
  no_show: 'cancelled',
  expired: 'cancelled',
  rider_cancelled: 'cancelled',
};

const TO_ADMIN: Record<RideStatus, AdminRideStatus[]> = {
  matching: ['requested'],
  accepted: ['to_pickup'],
  arrived: ['arrived'],
  in_progress: ['on_trip'],
  completed: ['completed'],
  cancelled: ['cancelled', 'no_show', 'expired'],
};

// rydee-backend filters rides by Pakistan calendar day (UTC+5, no DST).
export const pkDay = (d: Date | string | number) =>
  new Date(new Date(d).getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

export const fromAdminStatus = (s: AdminRideStatus): RideStatus => STATUS[s] ?? 'matching';
export const toAdminStatuses = (s: RideStatus[]): AdminRideStatus[] => s.flatMap((x) => TO_ADMIN[x]);

export const iso = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === '' ? '' : typeof v === 'number' ? new Date(v).toISOString() : v;

const endpoint = (p: AdminPlace): Endpoint => ({
  lat: p.lat ?? 0,
  lng: p.lon ?? 0,
  address: [p.name, p.area].filter(Boolean).join(', ') || undefined,
});

const CANCEL_BY: Record<string, CancelledBy> = { customer: 'customer', rider: 'rider' };
const CANCEL_REASON: Record<string, string> = {
  customer_asked: 'Customer asked support to cancel',
  rider_problem: 'Rider has a problem',
  safety: 'Safety concern',
  other: 'Other',
  NO_RIDERS: 'No riders available',
  EXPIRED_PENDING: 'Nobody accepted in time',
  CUSTOMER_CANCELLED: 'Customer cancelled',
};

function cancelOf(r: AdminRideSummary & Partial<AdminRide>): Pick<Ride, 'cancelledBy' | 'cancelReason'> {
  if (r.status === 'no_show') return { cancelledBy: 'system', cancelReason: 'Customer did not show up' };
  if (r.status === 'rider_cancelled') return { cancelledBy: 'rider', cancelReason: 'Rider cancelled this ride' };
  if (r.status === 'expired') return { cancelledBy: 'system', cancelReason: 'Nobody accepted in time' };
  if (!r.cancel) return { cancelledBy: null, cancelReason: null };
  const code = r.cancel.reasonCode;
  const reason =
    r.cancel.note || CANCEL_REASON[code] || (code.startsWith('EXPIRED_') ? CANCEL_REASON.EXPIRED_PENDING! : code);
  return { cancelledBy: CANCEL_BY[r.cancel.by] ?? 'system', cancelReason: reason ?? null };
}

const stars = (r: AdminRide['rating'] | undefined) =>
  typeof r === 'number' ? r : typeof r?.stars === 'number' ? r.stars : null;

export function toRide(r: AdminRideSummary & Partial<AdminRide>): Ride {
  const createdAt = iso(r.createdAt);
  const t = r.timeline;
  const km = r.fare?.km ?? 0;
  return {
    rideId: r.id,
    rideCode: r.rideNo ?? r.id.slice(0, 8),
    status: fromAdminStatus(r.status),
    pickup: endpoint(r.pickup),
    dropoff: endpoint(r.dropoff),
    createdAt,
    updatedAt: t?.endedAt || t?.completedAt || t?.startedAt || t?.arrivedAt || t?.acceptedAt || createdAt,
    acceptedAt: t?.acceptedAt ?? null,
    arrivedAt: t?.arrivedAt ?? null,
    startedAt: t?.startedAt ?? null,
    completedAt: t?.completedAt ?? null,
    ...cancelOf(r),
    customer: { userId: r.customer.id ?? '', name: r.customer.name ?? '—', phone: '' },
    rider: r.rider
      ? { riderId: r.rider.id, name: r.rider.name ?? '—', phone: '', photoUrl: r.rider.photoUrl ?? null }
      : null,
    fare: { amount: r.total, currency: 'PKR' },
    distanceKm: km,
    etaMinutes: r.fare?.mins ?? 0,
    rating: stars(r.rating),
    payment:
      r.fare && (r.fare.fee !== null || r.fare.riderEarns !== null)
        ? {
            fare: r.fare.total,
            walletApplied: 0,
            cashDue: r.fare.total,
            currency: 'PKR',
            commissionPct: r.fare.feePct ?? undefined,
            platformFee: r.fare.fee ?? undefined,
            riderNet: r.fare.riderEarns ?? undefined,
          }
        : undefined,
    riderLocation: null,
    eta: null,
    riderCancels: r.riderCancels?.map((c) => ({
      riderId: c.riderId ?? '',
      name: c.name ?? '—',
      reason: c.reason,
      at: c.at ?? '',
    })),
  };
}

const BLOCK_REASON: Record<string, string> = {
  repeated_cancellations: 'Repeated cancellations',
  safety_report: 'Customer safety report',
  expired_licence: 'Expired licence',
  payment_problem: 'Payment problem',
  other: 'Other',
};

export function toRider(r: AdminRiderSummary & Partial<AdminRider>): PublicRider {
  const block = r.block ? (BLOCK_REASON[r.block.reasonCode] ?? r.block.reasonCode) : null;
  const photo = r.documents?.find((d) => d.doc === 'photo');
  return {
    userId: r.id,
    role: 'rider',
    name: r.name ?? '—',
    phone: r.phone ?? '',
    gender: r.gender ?? undefined,
    email: r.email ?? undefined,
    dob: r.dob ?? undefined,
    address: r.address ?? undefined,
    cnic: r.cnic ?? undefined,
    license: r.licenseNo ?? undefined,
    vehicle: r.bike?.model ?? undefined,
    plate: r.bike?.plate ?? r.plate ?? undefined,
    photoUrl: r.photoUrl || (photo?.status !== 'rejected' && photo?.url) || undefined,
    activationStatus: r.status,
    joinedAt: r.joinedAt ?? r.appliedAt ?? '',
    lastLocation: null,
    locationReportedAt: null,
    online: r.online,
    her: r.her,
    rating: r.rating,
    rides: r.rides,
    acceptPct: r.acceptPct,
    cancelPct: r.cancelPct ?? null,
    docsVerified: r.docsVerified,
    version: r.version,
    blockReason: block && r.block?.note ? `${block}: ${r.block.note}` : block,
  };
}

export const DOC_TYPE: Record<AdminDocKey, DocumentType> = {
  cnic: 'cnic_front',
  license: 'driving_license',
  vehicle: 'bike_registration',
  photo: 'profile_photo',
  utility: 'utility_bill',
};

export const docKeyOf = (t: DocumentType) => (Object.keys(DOC_TYPE) as AdminDocKey[]).find((k) => DOC_TYPE[k] === t);

const DOC_REASON: Record<string, string> = {
  blurry: 'Photo is blurry',
  expired: 'Document has expired',
  name_mismatch: 'Name does not match',
  other: 'Other',
};

// rydee-backend stores "code" or "code: note".
const docReason = (raw: string | null) => {
  if (!raw) return null;
  const [code = '', ...note] = raw.split(': ');
  const label = DOC_REASON[code];
  return label ? [label, ...note].join(': ') : raw;
};

// A "missing" document is left out, which the portal already shows as missing.
export const toRiderDocs = (docs: AdminRiderDoc[]): RiderDocument[] =>
  docs
    .filter((d) => d.status !== 'missing')
    .map((d) => ({
      docId: d.doc,
      type: DOC_TYPE[d.doc as AdminDocKey] ?? 'other',
      name: d.name ?? null,
      status: d.status === 'verified' ? 'approved' : d.status === 'rejected' ? 'rejected' : 'pending',
      reason: docReason(d.reason),
      contentType: d.contentType ?? '',
      sizeBytes: 0,
      uploadedAt: '',
      uploadedBy: '',
      downloadUrl: d.url ?? '',
    }));

export const toFeedback = (r: AdminReview): FeedbackItem => ({
  rideId: r.rideId ?? '',
  rating: Math.max(0, Math.min(5, Math.round(r.stars ?? 0))),
  comment: r.text || (r.tags.length ? r.tags.join(', ') : null),
  customerName: '',
  createdAt: r.at ?? '',
});

export const CUSTOMER_BLOCK_REASON: Record<string, string> = {
  abusive: 'Abusive to riders',
  no_shows: 'Repeated no-shows',
  payment_problem: 'Payment problem',
  fake_bookings: 'Fake bookings',
  other: 'Other',
};

export function toCustomer(c: AdminCustomerSummary & Partial<AdminCustomer>): Customer {
  const block = c.block ? (CUSTOMER_BLOCK_REASON[c.block.reasonCode] ?? c.block.reasonCode) : null;
  return {
    userId: c.id,
    name: c.name ?? '—',
    phone: c.phone ?? '',
    email: c.email ?? undefined,
    address: c.address ?? undefined,
    dob: c.dob ?? undefined,
    area: c.areaName ?? undefined,
    status: c.status,
    preferFemale: c.preferFemale === true,
    language: c.language ?? undefined,
    pay: c.pay ?? undefined,
    joinedAt: c.joinedAt ?? '',
    lastActiveAt: c.lastActiveAt,
    rides: c.rides,
    spent: c.spent,
    rating: c.rating ?? null,
    version: c.version,
    blockReason: block && c.block?.note ? `${block}: ${c.block.note}` : block,
  };
}

const km = (m: number | null) => (m === null ? null : Math.round(m / 100) / 10);

export const toDispatchRequest = (r: AdminDispatchRequest): DispatchRequest => ({
  rideId: r.rideId,
  rideCode: r.rideNo ?? r.rideId.slice(0, 8),
  createdAt: iso(r.createdAt),
  expiresAt: r.expiresAt,
  her: r.type === 'her',
  customerName: r.customer.name ?? '—',
  pickup: endpoint(r.pickup),
  dropoff: endpoint(r.dropoff),
  fare: r.total,
  sentTo: r.sentTo
    .filter((s) => s.riderId)
    .map((s) => ({ riderId: s.riderId!, name: s.name ?? '—', km: km(s.distanceM), declined: s.declined })),
  reservedFor: r.reservedFor && { ...r.reservedFor, name: r.reservedFor.name ?? '—' },
});

const LIVE_STATE: Record<AdminLiveRider['state'], LiveState> = {
  waiting: 'waiting',
  to_pickup: 'accepted',
  arrived: 'arrived',
  on_trip: 'in_progress',
};

export const toLiveRiders = (rows: AdminLiveRider[]): LiveRider[] =>
  rows.flatMap((r) =>
    r.id
      ? [
          {
            riderId: r.id,
            name: r.name ?? '—',
            lat: r.lat,
            lng: r.lon,
            state: LIVE_STATE[r.state] ?? 'waiting',
            her: r.her,
          },
        ]
      : [],
  );

export const toCandidate = (c: AdminCandidate): DispatchCandidate => ({
  riderId: c.riderId,
  name: c.name ?? '—',
  km: km(c.distanceM),
  declined: c.declined === true,
  her: c.her,
});

export function toSos(s: AdminSos): Sos {
  return {
    sosId: s.no,
    code: s.no,
    rideId: s.rideId,
    by: s.by,
    userId: s.userId,
    name: s.who?.name ?? '—',
    phone: s.who?.phone ?? '',
    location: s.pos ? { lat: s.pos.lat, lng: s.pos.lon } : null,
    status: s.status,
    notes: s.notes ?? [],
    createdAt: s.createdAt,
    resolvedAt: s.resolvedAt,
    resolvedBy: s.resolvedBy,
  };
}

const toParty = (p: AdminReportParty): ReportParty => ({ id: p.id, name: p.name ?? '—', role: p.role });

export function toReport(r: AdminReport): SafetyReport {
  return {
    reportId: r.no,
    code: r.no,
    rideId: r.rideId,
    from: toParty(r.from),
    about: toParty(r.about),
    category: r.cat,
    text: r.text,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const SETTING_KEY = {
  riderAcceptSeconds: 'riderNewRideCountdownSec',
  maxVisibleRequests: 'maxQueued',
  customerWaitSeconds: 'customerWait',
  noShowFeePkr: 'noShowFee',
  freeCancelMinutes: 'cancelFreeMins',
  supportHours: 'supportHours',
  sosNumbers: 'sosNumbers',
  facebookUrl: 'fb',
  instagramUrl: 'ig',
} as const satisfies Record<Exclude<keyof AppSettings, 'version' | 'riderAcceptMax'>, keyof AdminSettings>;

export const toSettings = (s: AdminSettings): AppSettings => ({
  version: s.version,
  riderAcceptSeconds: s.riderNewRideCountdownSec,
  // The backend refuses a countdown that reaches the resend gap.
  riderAcceptMax: Math.min(120, s.resendMinGapSec - 1),
  maxVisibleRequests: s.maxQueued ?? 0,
  customerWaitSeconds: s.customerWait ?? 0,
  noShowFeePkr: s.noShowFee ?? 0,
  freeCancelMinutes: s.cancelFreeMins ?? 0,
  supportHours: s.supportHours ?? '',
  sosNumbers: (s.sosNumbers ?? []).join(', '),
  facebookUrl: s.fb ?? '',
  instagramUrl: s.ig ?? '',
});

export const settingsBody = (patch: Partial<Omit<AppSettings, 'version' | 'riderAcceptMax'>>) =>
  Object.fromEntries(
    Object.entries(patch).map(([k, v]) => [
      SETTING_KEY[k as keyof typeof SETTING_KEY],
      k === 'sosNumbers'
        ? String(v)
            .split(',')
            .map((n) => n.trim())
            .filter(Boolean)
        : v,
    ]),
  );

export const toFares = (f: AdminFares): Fares => ({
  version: f.version,
  baseFarePkr: f.baseFare,
  perKmPkr: f.perKm,
  minFarePkr: f.minFare,
  feePct: f.feePct,
});

export const toAudit = (a: AdminAuditItem): AuditEntry => ({
  auditId: a.id,
  at: iso(a.at),
  actorId: a.actor.id ?? '',
  actorName: a.actor.name ?? '—',
  actorRole: a.actor.roleName,
  action: a.action,
  label: a.label ?? undefined,
  targetType: a.objType ?? '',
  targetId: a.objId ?? '',
  targetLabel: a.objLabel ?? undefined,
  details: a.details ?? {},
});
