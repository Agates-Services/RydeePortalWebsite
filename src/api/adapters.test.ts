import { describe, expect, it } from 'vitest';
import type {
  AdminCustomerSummary,
  AdminDispatchRequest,
  AdminRide,
  AdminRideSummary,
  AdminRiderSummary,
} from './admin-types';
import {
  docKeyOf,
  fromAdminStatus,
  pkDay,
  toAdminStatuses,
  toCandidate,
  toCustomer,
  toDispatchRequest,
  toFeedback,
  toLiveRiders,
  toRide,
  toRider,
  settingsBody,
  toRiderDocs,
  toSettings,
} from './adapters';
import { fareFor } from './settings';

const summary: AdminRideSummary = {
  id: 'ride-abc12345xyz',
  rideNo: 'R-000042',
  createdAt: '2026-12-10T20:30:00.000Z',
  status: 'completed',
  rawStatus: null,
  type: 'bike',
  customer: { id: 'cust-1', name: 'Ayesha' },
  rider: { id: 'rider-1', name: 'Bilal' },
  pickup: { name: 'Liberty Market', area: 'Gulberg', lat: 31.5, lon: 74.3 },
  dropoff: { name: null, area: null, lat: 31.6, lon: 74.4 },
  total: 250,
  pay: 'cash',
  flags: { sos: false, report: false },
  riderCancelCount: 0,
};

describe('admin ride adapter', () => {
  it('maps the summary to the portal ride', () => {
    const r = toRide(summary);
    expect(r).toMatchObject({
      rideId: 'ride-abc12345xyz',
      rideCode: 'R-000042',
      status: 'completed',
      pickup: { lat: 31.5, lng: 74.3, address: 'Liberty Market, Gulberg' },
      dropoff: { lat: 31.6, lng: 74.4, address: undefined },
      customer: { userId: 'cust-1', name: 'Ayesha', phone: '' },
      rider: { riderId: 'rider-1', name: 'Bilal' },
      fare: { amount: 250, currency: 'PKR' },
      cancelledBy: null,
      payment: undefined,
    });
    expect(toRide({ ...summary, rideNo: null }).rideCode).toBe('ride-abc');
    expect(toRide(summary).rider?.photoUrl).toBeNull();
    const withPhoto = { ...summary, rider: { id: 'rider-1', name: 'Bilal', photoUrl: 'p.png' } };
    expect(toRide(withPhoto).rider?.photoUrl).toBe('p.png');
  });

  it('carries money, timeline and rider cancels from the detail', () => {
    const detail: AdminRide = {
      ...summary,
      timeline: {
        requestedAt: summary.createdAt as string,
        acceptedAt: '2026-12-10T20:31:00.000Z',
        arrivedAt: null,
        startedAt: null,
        completedAt: '2026-12-10T20:50:00.000Z',
        endedAt: null,
      },
      fare: { km: 5.2, mins: 18, total: 250, feePct: 10, fee: 25, riderEarns: 225, pay: 'cash' },
      cancel: null,
      riderCancels: [{ riderId: 'rider-2', name: null, fromStatus: 'to_pickup', reason: 'flat tyre', at: null }],
      rating: { stars: 4 },
      pin: null,
      sosId: null,
      reportId: null,
      ticketIds: [],
    };
    const r = toRide(detail);
    expect(r).toMatchObject({
      distanceKm: 5.2,
      etaMinutes: 18,
      rating: 4,
      acceptedAt: '2026-12-10T20:31:00.000Z',
      updatedAt: '2026-12-10T20:50:00.000Z',
      payment: { fare: 250, commissionPct: 10, platformFee: 25, riderNet: 225 },
      riderCancels: [{ riderId: 'rider-2', name: '—', reason: 'flat tyre', at: '' }],
    });
  });

  it('shows the end states the portal has no name for as cancelled with a reason', () => {
    expect(toRide({ ...summary, status: 'no_show' })).toMatchObject({
      status: 'cancelled',
      cancelReason: 'Customer did not show up',
    });
    expect(toRide({ ...summary, status: 'rider_cancelled' })).toMatchObject({ cancelledBy: 'rider' });
    expect(
      toRide({ ...summary, status: 'cancelled', cancel: { by: 'system', reasonCode: 'EXPIRED_MATCHING' } } as never),
    ).toMatchObject({ cancelledBy: 'system', cancelReason: 'Nobody accepted in time' });
    expect(fromAdminStatus('to_pickup')).toBe('accepted');
    expect(toAdminStatuses(['cancelled', 'in_progress'])).toEqual(['cancelled', 'no_show', 'expired', 'on_trip']);
  });

  it('uses the Pakistan calendar day', () => {
    expect(pkDay('2026-12-10T19:30:00.000Z')).toBe('2026-12-11');
    expect(pkDay('2026-12-10T18:59:00.000Z')).toBe('2026-12-10');
  });
});

describe('admin rider adapter', () => {
  const summary: AdminRiderSummary = {
    id: 'r1',
    name: 'Bilal',
    phone: '+923001234567',
    areaId: null,
    areaName: null,
    her: true,
    status: 'blocked',
    online: false,
    state: 'offline',
    battery: null,
    rating: 4.6,
    rides: 12,
    acceptPct: 80,
    plate: 'LE21-1',
    docsVerified: 5,
    appliedAt: '2026-11-01T00:00:00.000Z',
  };

  it('maps the rider and names the block reason', () => {
    const r = toRider({
      ...summary,
      licenseNo: 'LHR-1',
      bike: { model: 'Honda', plate: 'LE21-1', color: null },
      block: { reasonCode: 'payment_problem', note: 'owes', by: 's1', at: '' },
      version: 3,
    });
    expect(r).toMatchObject({
      userId: 'r1',
      activationStatus: 'blocked',
      her: true,
      license: 'LHR-1',
      vehicle: 'Honda',
      plate: 'LE21-1',
      version: 3,
      joinedAt: '2026-11-01T00:00:00.000Z',
      blockReason: 'Payment problem: owes',
    });
  });

  it('uses the profile picture as the rider photo unless it was rejected', () => {
    const photo = (status: 'pending' | 'verified' | 'rejected') => ({
      ...summary,
      documents: [{ doc: 'photo' as const, status, url: 'p.png', reason: null, reviewedBy: null, reviewedAt: null }],
    });
    expect(toRider(photo('pending')).photoUrl).toBe('p.png');
    expect(toRider(photo('verified')).photoUrl).toBe('p.png');
    expect(toRider(photo('rejected')).photoUrl).toBeUndefined();
    expect(toRider(summary).photoUrl).toBeUndefined();
    expect(toRider({ ...summary, photoUrl: 'be.png' }).photoUrl).toBe('be.png');
  });

  it('drops missing documents and maps verified to approved', () => {
    const docs = toRiderDocs([
      { doc: 'cnic', status: 'verified', url: 'u1', reason: null, reviewedBy: null, reviewedAt: null },
      { doc: 'utility', status: 'missing', url: null, reason: null, reviewedBy: null, reviewedAt: null },
      { doc: 'photo', status: 'rejected', url: 'u2', reason: 'blurry: glare', reviewedBy: null, reviewedAt: null },
      {
        doc: 'extra-1',
        name: 'Police certificate',
        status: 'verified',
        url: 'u3',
        reason: null,
        reviewedBy: null,
        reviewedAt: null,
      },
    ]);
    expect(docs[1]!.reason).toBe('Photo is blurry: glare');
    expect(docs.map((d) => [d.type, d.status, d.downloadUrl])).toEqual([
      ['cnic_front', 'approved', 'u1'],
      ['profile_photo', 'rejected', 'u2'],
      ['other', 'approved', 'u3'],
    ]);
    expect(docs[2]).toMatchObject({ docId: 'extra-1', name: 'Police certificate' });
    expect(docKeyOf('bike_registration')).toBe('vehicle');
  });

  it('turns review tags into the comment when there is no text', () => {
    expect(toFeedback({ at: 'x', stars: 4.4, tags: ['Polite', 'Safe'], text: null, rideId: 'd1' })).toMatchObject({
      rating: 4,
      comment: 'Polite, Safe',
    });
  });
});

describe('admin customer adapter', () => {
  const summary: AdminCustomerSummary = {
    id: 'c1',
    name: 'Sana',
    phone: '+923005550001',
    areaName: 'Gulberg',
    status: 'active',
    preferFemale: null,
    joinedAt: '2026-10-01T00:00:00.000Z',
    lastActiveAt: null,
    rides: 4,
    spent: 1200,
  };

  it('maps a list row, treating an unknown female preference as no', () => {
    expect(toCustomer(summary)).toMatchObject({
      userId: 'c1',
      area: 'Gulberg',
      preferFemale: false,
      rides: 4,
      spent: 1200,
      rating: null,
      blockReason: null,
    });
  });

  it('names the block reason and keeps the note', () => {
    const c = toCustomer({
      ...summary,
      status: 'blocked',
      email: null,
      language: 'ur',
      version: 2,
      block: { reasonCode: 'no_shows', note: 'three times', by: 's1', at: '' },
    });
    expect(c).toMatchObject({ status: 'blocked', language: 'ur', email: undefined, version: 2 });
    expect(c.blockReason).toBe('Repeated no-shows: three times');
    expect(toCustomer({ ...summary, block: { reasonCode: 'custom', note: null, by: 's', at: '' } }).blockReason).toBe(
      'custom',
    );
  });
});

describe('admin live + dispatch adapters', () => {
  const request: AdminDispatchRequest = {
    rideId: 'ride-xyz98765abc',
    rideNo: null,
    createdAt: '2026-12-11T09:00:00.000Z',
    expiresAt: '2026-12-11T09:01:30.000Z',
    resendUntil: null,
    type: 'her',
    customer: { id: 'cust-2', name: null },
    pickup: { name: 'Mall Road', area: null, lat: 31.55, lon: 74.33 },
    dropoff: { name: null, area: null, lat: 31.6, lon: 74.4 },
    total: 180,
    sentTo: [
      { riderId: 'rider-7', name: 'Sana', distanceM: 1260, via: 'auto', declined: true, declinedAt: null },
      { riderId: null, name: null, distanceM: null, via: 'auto', declined: false, declinedAt: null },
    ],
    reservedFor: { riderId: 'rider-8', name: null, until: '2026-12-11T09:00:30.000Z' },
  };

  it('maps a dispatch request, dropping rider rows without an id', () => {
    expect(toDispatchRequest(request)).toMatchObject({
      rideId: 'ride-xyz98765abc',
      rideCode: 'ride-xyz',
      her: true,
      customerName: '—',
      pickup: { lat: 31.55, lng: 74.33, address: 'Mall Road' },
      fare: 180,
      sentTo: [{ riderId: 'rider-7', name: 'Sana', km: 1.3, declined: true }],
      reservedFor: { riderId: 'rider-8', name: '—' },
    });
  });

  it('maps live rider states to ride statuses and skips riders without an id', () => {
    const base = { name: 'Ali', lat: 31.5, lon: 74.3, her: false, updatedAt: null };
    expect(
      toLiveRiders([
        { ...base, id: 'rider-1', state: 'to_pickup' },
        { ...base, id: 'rider-2', state: 'on_trip' },
        { ...base, id: null, state: 'waiting' },
      ]),
    ).toEqual([
      { riderId: 'rider-1', name: 'Ali', lat: 31.5, lng: 74.3, state: 'accepted', her: false },
      { riderId: 'rider-2', name: 'Ali', lat: 31.5, lng: 74.3, state: 'in_progress', her: false },
    ]);
  });

  it('converts candidate distance to km', () => {
    expect(toCandidate({ riderId: 'rider-3', name: null, distanceM: 850, her: true })).toEqual({
      riderId: 'rider-3',
      name: '—',
      km: 0.9,
      declined: false,
      her: true,
    });
  });
});

describe('settings adapters', () => {
  it('fills never-saved keys and caps the accept time below the resend gap', () => {
    expect(toSettings({ version: 3, riderNewRideCountdownSec: 25, resendMinGapSec: 30 })).toEqual({
      version: 3,
      riderAcceptSeconds: 25,
      riderAcceptMax: 29,
      maxVisibleRequests: 0,
      customerWaitSeconds: 0,
      noShowFeePkr: 0,
      freeCancelMinutes: 0,
      supportHours: '',
      sosNumbers: '',
      facebookUrl: '',
      instagramUrl: '',
    });
  });

  it('sends backend keys and splits the emergency numbers', () => {
    expect(settingsBody({ riderAcceptSeconds: 20, sosNumbers: '15, 1122 ,', facebookUrl: 'x' })).toEqual({
      riderNewRideCountdownSec: 20,
      sosNumbers: ['15', '1122'],
      fb: 'x',
    });
  });

  it('works out fares like the backend', () => {
    const f = { baseFarePkr: 50, perKmPkr: 20, minFarePkr: 93 };
    expect([2, 3.1, 3.2, 5].map((km) => fareFor(f, km))).toEqual([93, 112, 114, 150]);
  });
});
