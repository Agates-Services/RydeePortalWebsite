import type { AdminReport, AdminSos } from '@/api/admin-types';
import type {
  ActivationStatus,
  AuditEntry,
  ChatMessage,
  DocumentType,
  Gender,
  PublicRider,
  PublicUser,
  Ride,
  RideStatus,
  SafetyParty,
  Ticket,
  TicketCategory,
  TicketMessage,
} from '@/api/types';
import { AREAS, type AreaId } from '@/auth/permissions';

const SEED = 4242;
let seed = SEED;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const now = Date.now();
const iso = (t: number) => new Date(t).toISOString();
const SEED_COMMISSION_PCT = 10;

export const riderMoney = (fare: number, commissionPct: number) => {
  const platformFee = Math.round((fare * commissionPct) / 100);
  return { commissionPct, platformFee, riderNet: fare - platformFee };
};

const PLACES: [string, number, number][] = [
  ['Liberty Market', 31.5104, 74.3416],
  ['Emporium Mall', 31.4673, 74.2659],
  ['Packages Mall', 31.471, 74.3557],
  ['Mall Road', 31.558, 74.329],
  ['Gulberg Main Boulevard', 31.517, 74.348],
  ['Model Town Park', 31.483, 74.324],
  ['DHA Phase 5', 31.462, 74.408],
  ['Johar Town', 31.4697, 74.2728],
  ['Anarkali Bazaar', 31.569, 74.31],
  ['Allama Iqbal Airport', 31.5216, 74.4036],
  ['Fortress Stadium', 31.531, 74.364],
  ['Badshahi Mosque', 31.5882, 74.3105],
];
const MALE = [
  'Ahmed Raza',
  'Bilal Khan',
  'Usman Ali',
  'Hamza Siddiqui',
  'Faisal Qureshi',
  'Imran Shah',
  'Zeeshan Malik',
];
const FEMALE = ['Ayesha Noor', 'Sana Tariq', 'Hira Aslam', 'Mahnoor Ali', 'Fatima Zahra', 'Zainab Khan'];
const BIKES = ['Honda CD 70', 'Yamaha YBR 125', 'Suzuki GD 110', 'Honda CG 125', 'RydeE e-bike'];

export interface MockAccount {
  id: string;
  // The sign-in kind. Staff keep a separate roleId: the portal role they hold.
  role: 'admin' | 'operator' | 'customer' | 'rider';
  phone: string;
  secret: string;
  mustChangePassword?: boolean;
  roleId?: string;
  disabled?: boolean;
  lastSignInAt?: string;
}

export interface MockRole {
  id: string;
  name: string;
  description: string | null;
  areas: AreaId[];
  builtIn: boolean;
  locked: boolean;
}

export interface MockSession {
  id: string;
  staffId: string;
  device: string | null;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
}

export interface MockSecurity {
  autoLock: boolean;
  autoLockMins: number;
  pwMinLen: number;
  version: number;
}

export interface MockUser extends PublicUser {
  version?: number;
  areaName?: string;
  preferFemale?: boolean;
  language?: 'en' | 'ur';
  block?: { reasonCode: string; note: string | null; by: string; at: string };
  pwReset?: { day: string; count: number };
}

export interface MockRider extends PublicRider {
  vehicle: string;
  plate: string;
  photoUrl?: string;
  block?: { reasonCode: string; note: string | null; by: string; at: string };
}

export interface MockDoc {
  riderId: string;
  docId: string;
  type: DocumentType;
  name: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reason: string | null;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  uploadedBy: string;
  blob?: Blob;
}

const jitter = (v: number, d = 0.02) => +(v + (rnd() - 0.5) * d).toFixed(5);
const endpoint = () => {
  const [address, lat, lng] = pick(PLACES);
  return { address, lat: jitter(lat, 0.006), lng: jitter(lng, 0.006) };
};
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.max(1, +(Math.hypot(a.lat - b.lat, (a.lng - b.lng) * 0.85) * 111).toFixed(1));

function build() {
  // Every mock DB starts from the same seed, so its data does not depend on how many were built before.
  seed = SEED;
  // Mirrors the built-in roles rydee-backend seeds (admin-auth logic.js).
  const roles: MockRole[] = [
    {
      id: 'admin',
      name: 'Admin',
      description: 'Full access. Cannot be changed.',
      areas: AREAS.map((a) => a.id),
      builtIn: true,
      locked: true,
    },
    {
      id: 'operator',
      name: 'Operator',
      description: 'Runs live operations day to day.',
      areas: ['live', 'rides', 'riders', 'customers', 'support'],
      builtIn: true,
      locked: true,
    },
    {
      id: 'support',
      name: 'Support',
      description: 'Answers chats and tickets.',
      areas: ['support', 'riders', 'customers'],
      builtIn: true,
      locked: true,
    },
    {
      id: 'finance',
      name: 'Finance',
      description: 'Pricing, payments and reports.',
      areas: ['pricing', 'money', 'reports'],
      builtIn: true,
      locked: true,
    },
  ];
  const accounts: MockAccount[] = [
    {
      id: 'admin-seed-1',
      role: 'admin',
      roleId: 'admin',
      phone: '03007654321',
      secret: 'admin1234',
      lastSignInAt: iso(now - 2 * HOUR),
    },
    {
      id: 'operator-seed-1',
      role: 'operator',
      roleId: 'operator',
      phone: '03007654322',
      secret: 'operator1234',
      lastSignInAt: iso(now - 3 * DAY),
    },
    {
      id: 'operator-seed-2',
      role: 'operator',
      roleId: 'operator',
      phone: '03007654323',
      secret: 'temp1234',
      mustChangePassword: true,
    },
    { id: 'support-seed-1', role: 'operator', roleId: 'support', phone: '03007654324', secret: 'support1234' },
  ];
  const users: MockUser[] = [
    {
      userId: 'admin-seed-1',
      role: 'admin',
      name: 'Danial Khan',
      phone: '03007654321',
      address: 'Gulberg III, Lahore',
      joinedAt: iso(now - 300 * DAY),
    },
    {
      userId: 'operator-seed-1',
      role: 'operator',
      name: 'Sara Ahmed',
      phone: '03007654322',
      address: 'Model Town, Lahore',
      joinedAt: iso(now - 200 * DAY),
    },
    {
      userId: 'operator-seed-2',
      role: 'operator',
      name: 'Ali Hassan',
      phone: '03007654323',
      address: 'Johar Town, Lahore',
      joinedAt: iso(now - 60 * DAY),
    },
    {
      userId: 'support-seed-1',
      role: 'operator',
      name: 'Hira Aslam',
      phone: '03007654324',
      email: 'hira@rydee.pk',
      address: 'Garden Town, Lahore',
      joinedAt: iso(now - 20 * DAY),
    },
  ];
  const wallets = new Map<string, number>();
  for (let i = 1; i <= 24; i++) {
    const gender: Gender = rnd() < 0.4 ? 'f' : 'm';
    const userId = `customer-${i}`;
    const phone = `0300555${String(i).padStart(4, '0')}`;
    const area = pick(PLACES)[0];
    users.push({
      userId,
      role: 'customer',
      name: gender === 'f' ? pick(FEMALE) : pick(MALE),
      phone,
      gender,
      email: `customer${i}@example.pk`,
      address: `${area}, Lahore`,
      joinedAt: iso(now - rint(5, 240) * DAY),
      areaName: area,
      preferFemale: gender === 'f' && i % 2 === 0,
      language: i % 3 === 0 ? 'ur' : 'en',
      version: 0,
    });
    accounts.push({ id: userId, role: 'customer', phone, secret: 'demo1234' });
    wallets.set(userId, rint(0, 6) * 50);
  }

  const statuses: ActivationStatus[] = [
    'active',
    'active',
    'active',
    'active',
    'active',
    'active',
    'active',
    'active',
    'active',
    'active',
    'pending',
    'pending',
    'pending',
    'blocked',
  ];
  const riders: MockRider[] = statuses.map((activationStatus, i) => {
    const gender: Gender = i % 4 === 3 ? 'f' : 'm';
    const id = i === 0 ? 'rider-seed-1' : `rider-${i + 1}`;
    const phone = i === 0 ? '03001234567' : `0300555${String(1000 + i)}`;
    const online = activationStatus === 'active' && i < 8;
    const [, lat, lng] = pick(PLACES);
    accounts.push({ id, role: 'rider', phone, secret: i === 0 ? '123456' : '111111' });
    return {
      userId: id,
      role: 'rider',
      name: i === 0 ? 'Kashif Mehmood' : gender === 'f' ? pick(FEMALE) : pick(MALE),
      phone,
      gender,
      cnic: `35202-${rint(1000000, 9999999)}-${rint(1, 9)}`,
      license: `LHR-${rint(10000, 99999)}`,
      address: `${pick(PLACES)[0]}, Lahore`,
      activationStatus,
      joinedAt: iso(now - (activationStatus === 'pending' ? rint(0, 4) : rint(20, 300)) * DAY),
      lastLocation: online ? { lat: jitter(lat), lng: jitter(lng) } : null,
      locationReportedAt: online ? iso(now) : null,
      online,
      rideState: 'idle',
      her: gender === 'f',
      version: 0,
      vehicle: pick(BIKES),
      plate: `LE${rint(10, 25)}-${rint(1000, 9999)}`,
    };
  });

  const customers = users.filter((u) => u.role === 'customer');
  const active = riders.filter((r) => r.activationStatus === 'active');
  const rides: Ride[] = [];
  let code = 1;
  const make = (status: RideStatus, createdAt: number, rider: MockRider | null): Ride => {
    const c = pick(customers);
    const pickup = endpoint();
    let dropoff = endpoint();
    while (dropoff.address === pickup.address) dropoff = endpoint();
    const distanceKm = km(pickup, dropoff);
    const fare = Math.round(75 + distanceKm * 18);
    const walletApplied = rnd() < 0.3 ? Math.min(fare, rint(1, 4) * 50) : 0;
    const started = ['in_progress', 'completed'].includes(status) ? createdAt + rint(3, 12) * MIN : null;
    const done = status === 'completed' && started ? started + Math.round(distanceKm * 2.5) * MIN : null;
    const cancelled = status === 'cancelled';
    const by = cancelled ? pick(['customer', 'rider', 'system'] as const) : null;
    const assigned = rider && !(cancelled && rnd() < 0.4);
    const arrived = started
      ? started - rint(1, 2) * MIN
      : status === 'arrived'
        ? Math.min(now, createdAt + rint(2, 6) * MIN)
        : null;
    return {
      rideId: `ride-${code}`,
      rideCode: `R-${String(code++).padStart(6, '0')}`,
      status,
      pickup,
      dropoff,
      createdAt: iso(createdAt),
      updatedAt: iso(done ?? started ?? createdAt + MIN),
      acceptedAt: assigned ? iso(createdAt + rint(5, 60) * 1000) : null,
      arrivedAt: arrived ? iso(arrived) : null,
      startedAt: started ? iso(started) : null,
      completedAt: done ? iso(done) : null,
      cancelledBy: by,
      cancelReason: cancelled
        ? pick([
            'Rider took too long',
            'Changed my plans',
            'Customer not at pickup',
            'Booked by mistake',
            'Bike problem',
          ])
        : null,
      customer: { userId: c.userId, name: c.name, phone: c.phone },
      rider: assigned
        ? {
            riderId: rider.userId,
            name: rider.name,
            phone: rider.phone,
            vehicle: rider.vehicle,
            plate: rider.plate,
            rating: 4.7,
            tripCount: 0,
          }
        : null,
      fare: { amount: fare, currency: 'PKR' },
      distanceKm,
      etaMinutes: Math.round(distanceKm * 2.5),
      rating: status === 'completed' && rnd() < 0.7 ? pick([3, 4, 4, 5, 5, 5]) : null,
      payment: {
        fare,
        walletApplied,
        cashDue: fare - walletApplied,
        currency: 'PKR',
        ...(status === 'completed' ? riderMoney(fare, SEED_COMMISSION_PCT) : {}),
      },
      riderLocation: null,
      eta: null,
    };
  };
  for (let d = 180; d >= 0; d--) {
    const n = d < 30 ? rint(6, 14) : rint(2, 7);
    for (let k = 0; k < n; k++) {
      const t = now - d * DAY - rint(0, 23 * 60) * MIN - 60 * MIN;
      if (t > now - 60 * MIN) continue;
      rides.push(make(rnd() < 0.86 ? 'completed' : 'cancelled', t, pick(active)));
    }
  }
  const online = riders.filter((r) => r.online);
  const live: [RideStatus, MockRider | null][] = [
    ['in_progress', online[1] ?? null],
    ['in_progress', online[2] ?? null],
    ['arrived', online[3] ?? null],
    ['accepted', online[4] ?? null],
    ['matching', null],
    ['matching', null],
    ['matching', null],
  ];
  for (const [status, rider] of live) {
    const r = make(status, now - rint(1, 9) * MIN, rider);
    if (rider) {
      rider.rideState = status === 'in_progress' ? 'idle' : 'arriving';
      r.riderLocation = rider.lastLocation ? { ...rider.lastLocation, updatedAt: iso(now) } : null;
      r.eta = { minutes: rint(2, 12), distanceKm: rint(1, 6) };
    } else {
      r.candidates = online.slice(5, 5 + rint(1, 3)).map((c) => ({
        riderId: c.userId,
        name: c.name,
        distanceKm: rint(5, 30) / 10,
        acceptedAt: iso(now - rint(0, 60) * 1000),
        vehicle: c.vehicle,
        plate: c.plate,
        rating: 4.6,
        tripCount: 120,
      }));
    }
    rides.push(r);
  }
  rides.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const trips = new Map<string, number>();
  for (const r of rides)
    if (r.rider && r.status === 'completed') trips.set(r.rider.riderId, (trips.get(r.rider.riderId) ?? 0) + 1);
  for (const r of rides) if (r.rider) r.rider.tripCount = trips.get(r.rider.riderId) ?? 0;

  const TYPES: DocumentType[] = ['cnic_front', 'driving_license', 'bike_registration', 'profile_photo', 'utility_bill'];
  const docs: MockDoc[] = riders.flatMap((r) =>
    TYPES.filter((_, i) => r.activationStatus !== 'pending' || i < 3 + (Number(r.userId.split('-')[1]) % 3)).map(
      (type, i) => ({
        riderId: r.userId,
        docId: `${r.userId}-doc-${i + 1}`,
        type,
        name: null,
        status: r.activationStatus === 'pending' ? 'pending' : 'approved',
        reason: null,
        contentType: 'image/svg+xml',
        sizeBytes: rint(80, 900) * 1024,
        uploadedAt: r.joinedAt,
        uploadedBy: r.userId,
      }),
    ),
  );

  const chats = new Map<string, ChatMessage[]>();
  const LINES: [ChatMessage['role'], string][] = [
    ['customer', 'I am standing near the main gate.'],
    ['rider', 'OK, I am 2 minutes away.'],
    ['customer', 'Blue shirt, next to the pharmacy.'],
    ['rider', 'Reached. I am on the left side.'],
  ];
  for (const r of rides.filter((x) => x.rider && ['accepted', 'arrived', 'in_progress'].includes(x.status))) {
    const base = Date.parse(r.createdAt);
    chats.set(
      r.rideId,
      LINES.slice(0, rint(2, 4)).map(([role, text], i) => ({
        msgId: `${r.rideId}-m${i}`,
        from: role === 'customer' ? r.customer.userId : (r.rider?.riderId ?? ''),
        role,
        text,
        serverTs: base + (i + 1) * 40_000,
      })),
    );
  }

  const party = (r: Ride, by: SafetyParty) =>
    by === 'rider' && r.rider
      ? { id: r.rider.riderId, name: r.rider.name, phone: r.rider.phone, role: 'rider' as const }
      : { id: r.customer.userId, name: r.customer.name, phone: r.customer.phone, role: 'customer' as const };
  const onTrip = rides.find((r) => r.status === 'in_progress') ?? rides[0]!;
  const done = rides.filter((r) => r.status === 'completed' && r.rider);
  const sos: AdminSos[] = [
    [onTrip, 'customer', 4 * MIN, null],
    [done[0]!, 'rider', 2 * DAY, 'Rider reported an aggressive passenger. Team called rider; ride ended safely.'],
    [done[1]!, 'customer', 6 * DAY, 'Pressed by mistake. Confirmed with customer.'],
  ].map(([r, by, ago, note], i) => {
    const ride = r as Ride;
    const at = new Date(now - (ago as number)).toISOString();
    const p = party(ride, by as SafetyParty);
    return {
      no: `S-${String(3 - i).padStart(6, '0')}`,
      by: p.role,
      userId: p.id,
      who: { id: p.id, name: p.name, phone: p.phone },
      pos: { lat: ride.pickup.lat, lon: ride.pickup.lng, at },
      rideId: ride.rideId,
      status: note ? 'resolved' : 'active',
      notes: note ? [{ at, by: 'operator-seed-1', text: note as string }] : [],
      resolvedBy: note ? 'operator-seed-1' : null,
      resolvedAt: note ? at : null,
      createdAt: at,
      updatedAt: at,
    };
  });
  const reports: AdminReport[] = (
    [
      ['customer', 5 * HOUR, 'Unsafe riding', 'Rider was overspeeding on the main boulevard.', 'open'],
      ['rider', DAY, 'Rude behaviour', 'Customer shouted and refused to pay full fare.', 'reviewing'],
      ['customer', 3 * DAY, 'Wrong route', 'Took a longer route. Refund of PKR 40 given.', 'closed'],
    ] as const
  ).map(([from, ago, category, text, status], i) => {
    const ride = done[i + 2]!;
    const at = new Date(now - ago).toISOString();
    const tag = (by: SafetyParty) => {
      const p = party(ride, by);
      return { id: p.id, name: p.name, role: p.role };
    };
    return {
      no: `R-${String(3 - i).padStart(6, '0')}`,
      from: tag(from),
      about: tag(from === 'customer' ? 'rider' : 'customer'),
      cat: category,
      text,
      rideId: ride.rideId,
      status,
      history: [{ at, status: 'open' }],
      createdAt: at,
      updatedAt: at,
    };
  });

  const TOPICS: Record<TicketCategory, [string, string]> = {
    ride: ['Ride did not go as expected', 'The rider went the wrong way and the trip took 15 minutes longer.'],
    payment: ['Charged more than the estimate', 'The app showed PKR 145 but I was asked for PKR 180.'],
    rider: ['Problem with my rider', 'The rider was talking on the phone the whole time.'],
    lost: ['Left my bag on the bike', 'I left a black backpack. Please help me get it back.'],
    account: ['Cannot change my phone number', 'I have a new SIM. How do I move my account?'],
    other: ['Question about RydeE Her', 'Can I always get a female rider?'],
  };
  const agents = users.filter((u) => u.role === 'operator');
  const ticketMsgs = new Map<string, TicketMessage[]>();
  const tickets: Ticket[] = Array.from({ length: 14 }, (_, i) => {
    const ride = done[i % done.length]!;
    const fromRider = i % 4 === 3 && !!ride.rider;
    const category = pick(Object.keys(TOPICS) as TicketCategory[]);
    const status = i < 5 ? 'open' : i < 8 ? 'pending' : 'resolved';
    const agent = status === 'open' ? undefined : agents[i % agents.length]!;
    const p = party(ride, fromRider ? 'rider' : 'customer');
    const at = now - (i * rint(2, 9) + 1) * HOUR;
    const ticketId = `ticket-${i + 1}`;
    const [subject, first] = TOPICS[category];
    const msgs: TicketMessage[] = [
      { msgId: `${ticketId}-1`, from: p.role, authorId: p.id, authorName: p.name, text: first, createdAt: iso(at) },
    ];
    if (agent)
      msgs.push({
        msgId: `${ticketId}-2`,
        from: 'staff',
        authorId: agent.userId,
        authorName: agent.name,
        text: 'Thanks for telling us. We are checking the trip details now.',
        createdAt: iso(at + 4 * MIN),
      });
    ticketMsgs.set(ticketId, msgs);
    const onRide = category !== 'account' && category !== 'other';
    return {
      ticketId,
      code: `TK-${String(14 - i).padStart(6, '0')}`,
      from: p.role,
      userId: p.id,
      name: p.name,
      phone: p.phone,
      rideId: onRide ? ride.rideId : null,
      rideCode: onRide ? ride.rideCode : null,
      category,
      priority: i === 0 || i === 3 ? 'high' : i % 3 === 0 ? 'medium' : 'low',
      subject,
      status,
      agentId: agent?.userId ?? null,
      agentName: agent?.name ?? null,
      createdAt: iso(at),
      updatedAt: msgs.at(-1)!.createdAt,
      lastMessageAt: msgs.at(-1)!.createdAt,
      messageCount: msgs.length,
    };
  });

  const staffOf = (id: string) => users.find((u) => u.userId === id)!;
  const audit: AuditEntry[] = (
    [
      [
        'operator-seed-1',
        20 * MIN,
        'ticket.update',
        'ticket',
        tickets[5]!.ticketId,
        tickets[5]!.code,
        { status: 'resolved' },
      ],
      ['admin-seed-1', 2 * HOUR, 'rider.activate', 'rider', riders[1]!.userId, riders[1]!.name, {}],
      [
        'operator-seed-2',
        5 * HOUR,
        'ride.cancel',
        'ride',
        done[0]!.rideId,
        done[0]!.rideCode,
        { reason: 'Customer asked' },
      ],
      [
        'admin-seed-1',
        DAY,
        'customer.block',
        'user',
        'customer-3',
        users.find((u) => u.userId === 'customer-3')!.name,
        {},
      ],
      ['operator-seed-1', 2 * DAY, 'sos.resolve', 'sos', sos[1]!.no, sos[1]!.no, {}],
      ['admin-seed-1', 3 * DAY, 'staff.create', 'user', 'operator-seed-2', 'Ali Hassan', { roleId: 'operator' }],
    ] as const
  ).map(([actorId, ago, action, targetType, targetId, targetLabel, details], i) => ({
    auditId: `audit-${i + 1}`,
    at: iso(now - ago),
    actorId,
    actorName: staffOf(actorId).name,
    actorRole: staffOf(actorId).role as 'admin' | 'operator',
    action,
    targetType,
    targetId,
    targetLabel,
    details: { ...details },
  }));

  return {
    accounts,
    roles,
    sessions: [] as MockSession[],
    revokedSessions: [] as string[],
    security: { autoLock: true, autoLockMins: 30, pwMinLen: 8, version: 0 } as MockSecurity,
    users,
    riders,
    rides,
    docs,
    chats,
    wallets,
    refundDays: new Map<string, number>(),
    sos,
    reports,
    tickets,
    ticketMsgs,
    audit,
    // One version for both, like the backend's PORTAL item; feePct is never stored (no commission this release).
    settings: {
      version: 0,
      config: {
        riderNewRideCountdownSec: 25,
        resendMinGapSec: 30,
        maxQueued: 3,
        customerWait: 60,
        noShowFee: 0,
        cancelFreeMins: 2,
        supportHours: '24/7',
        sosNumbers: ['15', '1122'],
      } as Record<string, unknown>,
      fares: { baseFare: 50, perKm: 20, minFare: 93 },
    },
    nextCode: code,
    nextTicket: tickets.length,
  };
}

export type MockDb = ReturnType<typeof build>;
export const createMockDb = build;
export { jitter as nudge, rint as randInt };
