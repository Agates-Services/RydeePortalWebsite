// Response shapes of rydee-backend /admin/* (src/shared/admin/format.js). The portal maps them to its own types in adapters.ts.

export type AdminRideStatus =
  | 'requested'
  | 'to_pickup'
  | 'arrived'
  | 'on_trip'
  | 'completed'
  | 'cancelled'
  | 'no_show'
  | 'expired'
  | 'rider_cancelled';

export interface AdminPlace {
  name: string | null;
  area: string | null;
  lat: number | null;
  lon: number | null;
}

export interface AdminRideSummary {
  id: string;
  rideNo: string | null;
  createdAt: string | number | null;
  status: AdminRideStatus;
  rawStatus: string | null;
  type: 'bike' | 'her';
  customer: { id: string | null; name: string | null };
  rider: { id: string; name: string | null; photoUrl?: string | null } | null;
  pickup: AdminPlace;
  dropoff: AdminPlace;
  total: number;
  pay: string | null;
  flags: { sos: boolean; report: boolean };
  riderCancelCount: number;
}

export interface AdminRiderCancel {
  riderId: string | null;
  name: string | null;
  fromStatus: AdminRideStatus | null;
  reason: string;
  at: string | null;
}

export interface AdminRide extends AdminRideSummary {
  timeline: {
    requestedAt: string | null;
    acceptedAt: string | null;
    arrivedAt: string | null;
    startedAt: string | null;
    completedAt: string | null;
    endedAt: string | null;
  };
  fare: {
    km: number | null;
    mins: number | null;
    total: number;
    feePct: number | null;
    fee: number | null;
    riderEarns: number | null;
    pay: string | null;
  };
  cancel: { by: string; byId?: string; reasonCode: string; note?: string; at?: string } | null;
  riderCancels: AdminRiderCancel[];
  rating: number | { stars?: number } | null;
  pin: string | null;
  sosId: string | null;
  reportId: string | null;
  ticketIds: string[];
}

export interface AdminListMeta {
  nextCursor: string | null;
  total?: number;
  [k: string]: unknown;
}

export type AdminRiderStatus = 'pending' | 'active' | 'blocked';

export interface AdminRiderSummary {
  id: string;
  name: string | null;
  phone: string | null;
  areaId: string | null;
  areaName: string | null;
  her: boolean;
  status: AdminRiderStatus;
  online: boolean;
  state: string;
  battery: number | null;
  rating: number | null;
  rides: number;
  acceptPct: number | null;
  plate: string | null;
  docsVerified: number;
  appliedAt: string | null;
  photoUrl?: string | null;
}

export type AdminDocKey = 'cnic' | 'license' | 'vehicle' | 'photo' | 'utility';

export interface AdminDocUpload {
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
  expiresAt: string;
  key: string;
  maxBytes: number;
}

export type AdminExtraDocKey = `extra-${string}`;

export interface AdminRiderDoc {
  doc: AdminDocKey | AdminExtraDocKey;
  name?: string | null;
  status: 'pending' | 'verified' | 'rejected' | 'missing';
  url: string | null;
  reason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  contentType?: string | null;
}

export interface AdminRider extends AdminRiderSummary {
  cnic: string | null;
  gender: 'm' | 'f' | null;
  email: string | null;
  address: string | null;
  dob: string | null;
  licenseNo: string | null;
  version: number;
  joinedAt: string | null;
  cancelPct: number | null;
  bike: { model: string | null; plate: string | null; color: string | null };
  documents: AdminRiderDoc[];
  block: { reasonCode: string; note: string | null; by: string; at: string } | null;
  preRegistered: boolean;
}

export interface AdminReview {
  at: string | null;
  stars: number | null;
  tags: string[];
  text: string | null;
  rideId: string | null;
}

export interface AdminCustomerSummary {
  id: string;
  name: string | null;
  phone: string | null;
  areaName: string | null;
  status: 'active' | 'blocked';
  preferFemale: boolean | null;
  joinedAt: string | null;
  lastActiveAt: string | null;
  rides: number;
  spent: number;
}

export interface AdminCustomer extends AdminCustomerSummary {
  rating: number | null;
  email: string | null;
  address: string | null;
  dob: string | null;
  version: number;
  pay: string | null;
  language: 'en' | 'ur' | null;
  savedPlaces: unknown[];
  trustedContacts: unknown[];
  block: { reasonCode: string; note: string | null; by: string; at: string } | null;
}

export interface AdminSosAlert {
  no: string;
  rideId: string | null;
  rideNo: string | null;
  who: { name: string | null; phone: string | null };
  createdAt: string | null;
}

// Area-gated tiles are null when the caller lacks the area.
export interface AdminDashboard {
  live: { onTrip: number; requesting: number } | null;
  riders: { online: number; waiting: number; active: number } | null;
  today: { requested: number; completed: number; cancelledPct: number; fareSum: number } | null;
  openRequests: number | null;
  pendingApplications: number | null;
  activeSos: number | null;
  sosAlerts: AdminSosAlert[] | null;
  liveNow: AdminRideSummary[];
}

export interface AdminSentTo {
  riderId: string | null;
  name: string | null;
  distanceM: number | null;
  via: string;
  declined: boolean;
  declinedAt: string | null;
}

export interface AdminDispatchRequest {
  rideId: string;
  rideNo: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  resendUntil: string | null;
  type: 'bike' | 'her';
  customer: { id: string | null; name: string | null };
  pickup: AdminPlace;
  dropoff: AdminPlace;
  total: number;
  sentTo: AdminSentTo[];
  reservedFor: { riderId: string; name: string | null; until: string } | null;
}

export type AdminLiveState = 'waiting' | 'to_pickup' | 'arrived' | 'on_trip';

export interface AdminLiveRider {
  id: string | null;
  name: string | null;
  lat: number;
  lon: number;
  state: AdminLiveState;
  her: boolean;
  updatedAt: string | null;
}

export interface AdminLive {
  asOf: string;
  riders: AdminLiveRider[];
  rides: AdminRideSummary[];
  requests: AdminDispatchRequest[];
}

export interface AdminDispatchBoard {
  asOf: string;
  requests: AdminDispatchRequest[];
  recentlyMissed: AdminRideSummary[];
  rules: { requestTimeoutSec: number; searchRadiusKm: number };
}

export interface AdminCandidate {
  riderId: string;
  name: string | null;
  distanceM: number | null;
  her: boolean;
  declined?: boolean;
}

export type AdminStaffStatus = 'active' | 'invited' | 'disabled';

export interface AdminStaff {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  roleId: string | null;
  roleName: string | null;
  status: AdminStaffStatus;
  invited: boolean;
  lastSignInAt: string | number | null;
  createdAt: string | number | null;
}

export interface AdminAuditItem {
  id: string;
  at: string;
  actor: { id: string | null; name: string | null; roleName: string | null };
  action: string;
  label: string | null;
  objType: string | null;
  objId: string | null;
  objLabel: string | null;
  details: Record<string, unknown>;
}

export interface AdminSession {
  id: string;
  staffId: string | null;
  device: string | null;
  ip: string | null;
  createdAt: string | number | null;
  lastSeenAt: string | number | null;
  current: boolean;
  staffName: string | null;
}

export interface AdminStaffDetail extends AdminStaff {
  recentActions: AdminAuditItem[];
  sessions: AdminSession[];
}

export interface AdminRole {
  id: string;
  name: string | null;
  description: string | null;
  areas: string[];
  builtIn: boolean;
  locked: boolean;
}

export interface AdminSecurity {
  autoLock: boolean;
  autoLockMins: number;
  pwMinLen: number;
  version: number;
}

export type AdminStatsRange = '7d' | '30d' | '90d' | 'all';

export interface AdminCustomerStats {
  range: AdminStatsRange;
  rides: { completed: number; cancelled: number; total: number };
  cancellationRatePct: number | null;
  spend: number;
  ratingGiven: { average: number | null; count: number; distribution: Record<string, number> };
  trend: { bucket: string; completed: number; cancelled: number; spend: number }[];
}

// Shapes of rydee-backend shared/support/keys.js buildSos / buildReport, as admin-safety returns them.
export type AdminSafetyRole = 'customer' | 'rider';

export interface AdminSafetyNote {
  at: string;
  by: string | null;
  text: string;
}

export interface AdminSos {
  no: string;
  by: AdminSafetyRole;
  userId: string;
  who: { id: string; name: string | null; phone: string | null };
  pos: { lat: number; lon: number; at: string } | null;
  rideId: string;
  status: 'active' | 'resolved';
  notes: AdminSafetyNote[];
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReportParty {
  id: string;
  name: string | null;
  role: AdminSafetyRole;
}

export interface AdminReport {
  no: string;
  from: AdminReportParty;
  about: AdminReportParty;
  cat: string;
  text: string;
  rideId: string;
  status: 'open' | 'reviewing' | 'closed';
  history: { at: string; status: string; by?: string | null }[];
  createdAt: string;
  updatedAt: string;
}

// Keys the backend has never saved come back absent.
export interface AdminSettings {
  version: number;
  riderNewRideCountdownSec: number;
  resendMinGapSec: number;
  maxQueued?: number;
  customerWait?: number;
  noShowFee?: number;
  cancelFreeMins?: number;
  supportHours?: string;
  sosNumbers?: string[];
  fb?: string;
  ig?: string;
}

export interface AdminFares {
  version: number;
  baseFare: number;
  perKm: number;
  minFare: number;
  feePct: number;
}

// Each list is present only when the caller has that area; tickets is always empty for now.
export interface AdminSearch {
  rides?: AdminRideSummary[];
  riders?: AdminRiderSummary[];
  customers?: AdminCustomerSummary[];
}

export type AdminExportDataset = 'rides' | 'riders' | 'customers';

export interface AdminExport {
  url: string;
  expiresAt: string;
  rows: number;
}
