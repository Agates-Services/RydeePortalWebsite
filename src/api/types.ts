// Mirrors RydeeBackend /v1 DTOs (docs/api/CONTRACT.md §6).
export type Role = 'customer' | 'rider' | 'admin' | 'operator';
export type ActivationStatus = 'pending' | 'active' | 'blocked' | 'offboarded';
export type Gender = 'm' | 'f';
export type UserStatus = 'active' | 'blocked';
export type RideStatus = 'matching' | 'accepted' | 'arrived' | 'in_progress' | 'completed' | 'cancelled';
export type CancelledBy = 'customer' | 'rider' | 'system';
export type RideState = 'idle' | 'dispatching' | 'arriving';
export type DocumentType =
  'cnic_front' | 'cnic_back' | 'profile_photo' | 'bike_registration' | 'driving_license' | 'utility_bill' | 'other';
export type DocumentStatus = 'pending' | 'approved' | 'rejected';

export const LIVE_STATUSES: RideStatus[] = ['matching', 'accepted', 'arrived', 'in_progress'];
export const isLive = (s: RideStatus) => LIVE_STATUSES.includes(s);

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PublicUser {
  userId: string;
  role: Role;
  name: string;
  phone: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  gender?: Gender;
  dob?: string;
  address?: string;
  status?: UserStatus;
  joinedAt: string;
}

export interface PublicRider {
  userId: string;
  role: 'rider';
  name: string;
  phone: string;
  gender?: Gender;
  email?: string;
  dob?: string;
  address?: string;
  cnic?: string;
  license?: string;
  vehicle?: string;
  plate?: string;
  photoUrl?: string;
  activationStatus: ActivationStatus;
  joinedAt: string;
  lastLocation: LatLng | null;
  locationReportedAt: string | null;
  online: boolean;
  rideState?: RideState;
  her?: boolean;
  rating?: number | null;
  rides?: number;
  acceptPct?: number | null;
  cancelPct?: number | null;
  docsVerified?: number;
  version?: number;
  blockReason?: string | null;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Endpoint extends LatLng {
  address?: string;
}

export interface RideParty {
  userId: string;
  name: string;
  phone: string;
}

export interface RideRider {
  riderId: string;
  name: string;
  phone: string;
  vehicle?: string;
  plate?: string;
  rating?: number | null;
  tripCount?: number;
  photoUrl?: string | null;
}

export interface Candidate {
  riderId: string;
  name: string;
  distanceKm: number;
  acceptedAt: string;
  vehicle?: string;
  plate?: string;
  rating?: number | null;
  tripCount?: number;
  photoUrl?: string | null;
}

export interface Money {
  amount: number;
  currency: 'PKR';
}

export interface Ride {
  rideId: string;
  rideCode: string;
  status: RideStatus;
  pickup: Endpoint;
  dropoff: Endpoint;
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
  arrivedAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledBy: CancelledBy | null;
  cancelReason: string | null;
  customer: RideParty;
  rider: RideRider | null;
  fare: Money;
  distanceKm: number;
  etaMinutes: number;
  rating: number | null;
  candidates?: Candidate[];
  payment?: {
    fare: number;
    walletApplied: number;
    cashDue: number;
    currency: 'PKR';
    commissionPct?: number;
    platformFee?: number;
    riderNet?: number;
  };
  walletCredit?: { amount: number; status: 'credited' };
  refunds?: { total: number; count: number };
  riderLocation: (LatLng & { updatedAt: string }) | null;
  eta: { minutes: number; distanceKm: number } | null;
  riderCancels?: { riderId: string; name: string; reason: string; at: string }[];
}

export interface OfferedRider {
  riderId: string;
  name: string;
  km: number | null;
  declined: boolean;
}

export interface DispatchRequest {
  rideId: string;
  rideCode: string;
  createdAt: string;
  expiresAt: string | null;
  her: boolean;
  customerName: string;
  pickup: Endpoint;
  dropoff: Endpoint;
  fare: number;
  sentTo: OfferedRider[];
  reservedFor: { riderId: string; name: string; until: string } | null;
}

export type LiveState = 'waiting' | 'accepted' | 'arrived' | 'in_progress';

export interface LiveRider {
  riderId: string;
  name: string;
  lat: number;
  lng: number;
  state: LiveState;
  her: boolean;
}

export interface LiveMap {
  riders: LiveRider[];
  rides: Ride[];
  requests: DispatchRequest[];
}

export interface DispatchCandidate extends OfferedRider {
  her: boolean;
}

export interface WalletTransaction {
  txnId: string;
  type: 'cashback' | 'redemption' | 'refund';
  amount: number;
  currency: 'PKR';
  rideId: string;
  balanceAfter: number;
  createdAt: string;
  reason?: string;
  actorId?: string;
}

export interface RidesSummary {
  counts: Record<RideStatus, number>;
  monthly: { month: string; completed: number; cancelled: number }[];
  areas: { label: string; rides: number }[];
  dispatch: DispatchStats;
}

export interface DispatchStats {
  days: number;
  requested: number;
  accepted: number;
  acceptRatePct: number | null;
  avgAcceptSeconds: number | null;
  avgPickupMinutes: number | null;
}

export interface RiderDocument {
  docId: string;
  type: DocumentType;
  name: string | null;
  status: DocumentStatus;
  reason: string | null;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  downloadUrl: string;
}

export type ChatRole = 'customer' | 'rider' | 'staff';

export interface ChatMessage {
  msgId: string;
  from: string;
  role: ChatRole;
  text: string;
  sentAt?: number;
  serverTs: number;
}

export interface ChatHistory {
  items: ChatMessage[];
  reads: { userId: string; role: ChatRole; upTo: string; serverTs: number }[];
  nextCursor: string | null;
}

export type CustomerLanguage = 'en' | 'ur';

export interface Customer {
  userId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  dob?: string;
  area?: string;
  status: UserStatus;
  preferFemale: boolean;
  language?: CustomerLanguage;
  pay?: string;
  joinedAt: string;
  lastActiveAt: string | null;
  rides: number;
  spent: number;
  rating: number | null;
  version?: number;
  blockReason: string | null;
}

type Distribution = Record<'1' | '2' | '3' | '4' | '5', number>;

export type RiderStatsRange = 'today' | '7d' | '30d' | 'all';

export interface RiderStats {
  range: RiderStatsRange;
  earnings: { gross: number; net: number; currency: 'PKR' };
  rides: { completed: number; cancelled: number; total: number };
  distanceKm: number;
  rating: { average: number | null; count: number; distribution: Distribution };
  topAreas: { label: string; rides: number }[];
  trend: { bucket: string; completed: number; cancelled: number; gross: number }[];
}

export interface FeedbackItem {
  rideId: string;
  rating: number;
  comment: string | null;
  customerName: string;
  createdAt: string;
}

export interface WalletTxn {
  txnId: string;
  type: 'cashback' | 'redemption';
  amount: number;
  currency: 'PKR';
  rideId: string;
  balanceAfter: number;
  createdAt: string;
}

export type SafetyParty = 'customer' | 'rider';
export type SosStatus = 'active' | 'resolved';
export type ReportStatus = 'open' | 'reviewing' | 'closed';

export interface SafetyNote {
  at: string;
  by: string | null;
  text: string;
}

export interface Sos {
  sosId: string;
  code: string;
  rideId: string;
  by: SafetyParty;
  userId: string;
  name: string;
  phone: string;
  location: { lat: number; lng: number } | null;
  status: SosStatus;
  notes: SafetyNote[];
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

export interface ReportParty {
  id: string;
  name: string;
  role: SafetyParty;
}

export interface SafetyReport {
  reportId: string;
  code: string;
  rideId: string;
  from: ReportParty;
  about: ReportParty;
  category: string;
  text: string;
  status: ReportStatus;
  createdAt: string;
  updatedAt: string;
}

export type TicketStatus = 'open' | 'pending' | 'resolved';
export type TicketPriority = 'high' | 'medium' | 'low';
export type TicketCategory = 'ride' | 'payment' | 'rider' | 'lost' | 'account' | 'other';

export interface Ticket {
  ticketId: string;
  code: string;
  from: SafetyParty;
  userId: string | null;
  name: string;
  phone: string | null;
  rideId: string | null;
  rideCode: string | null;
  category: TicketCategory;
  priority: TicketPriority;
  subject: string;
  status: TicketStatus;
  agentId: string | null;
  agentName: string | null;
  createdAt: string;
  updatedAt: string;
  lastMessageAt: string;
  messageCount: number;
}

export interface TicketMessage {
  msgId: string;
  from: SafetyParty | 'staff';
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface AuditEntry {
  auditId: string;
  at: string;
  actorId: string;
  actorName: string;
  actorRole: string | null;
  action: string;
  label?: string;
  targetType: string;
  targetId: string;
  targetLabel?: string;
  details: Record<string, unknown>;
}

export interface AppSettings {
  version: number;
  riderAcceptSeconds: number;
  riderAcceptMax: number;
  maxVisibleRequests: number;
  customerWaitSeconds: number;
  noShowFeePkr: number;
  freeCancelMinutes: number;
  supportHours: string;
  sosNumbers: string;
  facebookUrl: string;
  instagramUrl: string;
}

export interface Fares {
  version: number;
  baseFarePkr: number;
  perKmPkr: number;
  minFarePkr: number;
  feePct: number;
}
