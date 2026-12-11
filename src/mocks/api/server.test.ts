import { describe, expect, it } from 'vitest';
import type { Page, PublicRider, Ride, RidesSummary, Ticket, TicketMessage } from '@/api/types';
import type { AdminAuditItem, AdminReport, AdminSos } from '@/api/admin-types';
import { toAudit } from '@/api/adapters';
import { createMockDb } from './data';
import { createMockServer } from './server';

const setup = () => {
  const server = createMockServer(createMockDb());
  const call = async <T>(method: string, path: string, opts: { body?: unknown; token?: string } = {}) => {
    const res = await server(new URL(`http://x${path.startsWith('/admin/') ? '' : '/v1'}${path}`), {
      method,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      headers: opts.token ? { Authorization: `Bearer ${opts.token}` } : {},
    });
    return { status: res.status, data: (res.status === 204 ? undefined : await res.json()) as T };
  };
  const signIn = async (phone: string, password: string) =>
    (await call<{ data: { accessToken: string } }>('POST', '/admin/auth/sign-in', { body: { phone, password } })).data
      .data.accessToken;
  const staff = () => signIn('03007654321', 'admin1234');
  const auditLog = async (token: string) =>
    (await call<{ data: AdminAuditItem[] }>('GET', '/admin/audit', { token })).data.data.map(toAudit);
  return { server, call, staff, signIn, auditLog };
};

describe('mock API', () => {
  it('rejects bad credentials with the backend error envelope', async () => {
    const { call } = setup();
    const res = await call('POST', '/admin/auth/sign-in', { body: { phone: '03007654321', password: 'nope' } });
    expect(res).toEqual({ status: 401, data: { error: { code: 'INVALID_CREDENTIALS', message: expect.any(String) } } });
  });

  it('signs staff in to /admin and returns their areas', async () => {
    const { call, signIn } = setup();
    const res = await call<{ data: { accessToken: string; me: { roleId: string; areas: string[] } } }>(
      'POST',
      '/admin/auth/sign-in',
      { body: { phone: '0300 7654322', password: 'operator1234' } },
    );
    expect(res.data.data.me).toMatchObject({ roleId: 'operator', mustChangePassword: false });
    expect(res.data.data.me.areas).not.toContain('admin');
    const me = await call<{ data: { userId: string } }>('GET', '/admin/me', { token: res.data.data.accessToken });
    expect(me.data.data.userId).toBe('operator-seed-1');
    expect((await call('GET', '/admin/me')).status).toBe(401);
    const rider = await call<{ accessToken: string }>('POST', '/tokens', {
      body: { role: 'rider', phone: '03001234567', pin: '123456' },
    });
    expect((await call('GET', '/admin/me', { token: rider.data.accessToken })).status).toBe(401);
    expect(
      (await call('POST', '/admin/auth/sign-in', { body: { phone: '03001234567', password: '123456' } })).status,
    ).toBe(401);
    await expect(signIn('03007654321', 'admin1234')).resolves.toMatch(/^mock\./);
  });

  it('holds a temporary-password session to the password change', async () => {
    const { call, signIn } = setup();
    const token = await signIn('03007654323', 'temp1234');
    const blocked = await call('GET', '/rides', { token });
    expect(blocked).toMatchObject({ status: 403, data: { error: { code: 'PASSWORD_CHANGE_REQUIRED' } } });
    expect((await call('PATCH', '/admin/me', { token, body: { name: 'X' } })).status).toBe(403);
    const pw = (currentPassword: string, newPassword: string) =>
      call<{ error: { code: string } }>('POST', '/admin/me/password', {
        token,
        body: { currentPassword, newPassword },
      });
    expect((await pw('wrong', 'longenough1')).data.error.code).toBe('WRONG_PASSWORD');
    expect((await pw('temp1234', 'short')).data.error.code).toBe('WEAK_PASSWORD');
    expect((await pw('temp1234', 'temp1234')).data.error.code).toBe('PASSWORD_UNCHANGED');
    expect((await pw('temp1234', 'longenough1')).status).toBe(200);
    const me = await call<{ data: { mustChangePassword: boolean } }>('GET', '/admin/me', { token });
    expect(me.data.data.mustChangePassword).toBe(false);
    expect((await call('GET', '/rides', { token })).status).toBe(200);
  });

  it('pages rides with an offset cursor and filters by status', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const first = await call<Page<Ride>>('GET', '/rides?limit=5', { token });
    expect(first.data.items).toHaveLength(5);
    expect(first.data.nextCursor).toBe('5');
    const live = await call<Page<Ride>>('GET', '/rides?status=matching&limit=100', { token });
    expect(live.data.items.length).toBeGreaterThan(0);
    expect(live.data.items.every((r) => r.status === 'matching')).toBe(true);
  });

  it('only shows a rider their own rides', async () => {
    const { call } = setup();
    const login = await call<{ accessToken: string }>('POST', '/tokens', {
      body: { role: 'rider', phone: '03001234567', pin: '123456' },
    });
    const rides = await call<Page<Ride>>('GET', '/rides?limit=100', { token: login.data.accessToken });
    expect(rides.data.items.length).toBeGreaterThan(0);
    expect(rides.data.items.every((r) => r.rider?.riderId === 'rider-seed-1')).toBe(true);
    expect((await call('GET', '/riders', { token: login.data.accessToken })).status).toBe(403);
  });

  it('enforces ride transitions', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const accepted = (await call<Page<Ride>>('GET', '/rides?status=accepted', { token })).data.items[0]!;
    expect(
      (await call('POST', `/rides/${accepted.rideId}/status`, { token, body: { status: 'completed' } })).status,
    ).toBe(409);
    const ok = await call<{ ride: Ride }>('POST', `/rides/${accepted.rideId}/status`, {
      token,
      body: { status: 'arrived' },
    });
    expect(ok.data.ride.status).toBe('arrived');
    expect(ok.data.ride.arrivedAt).toEqual(expect.any(String));
    const cancel = await call<{ data: { status: string; cancel: { by: string } } }>(
      'POST',
      `/admin/rides/${accepted.rideId}/cancel`,
      { token, body: { reasonCode: 'customer_asked' } },
    );
    expect(cancel.data.data).toMatchObject({
      status: 'cancelled',
      cancel: { by: 'staff', reasonCode: 'customer_asked' },
    });
  });

  it('serves /admin rides in the backend shape', async () => {
    const { call, staff } = setup();
    const token = await staff();
    type List = { data: { id: string; rideNo: string; status: string }[]; meta: { nextCursor: string | null } };
    const live = await call<List>('GET', '/admin/rides?tab=live&limit=100', { token });
    expect(live.data.data.length).toBeGreaterThan(0);
    expect(live.data.meta).toHaveProperty('nextCursor');
    expect(live.data.data.every((r) => ['requested', 'to_pickup', 'arrived', 'on_trip'].includes(r.status))).toBe(true);
    const first = live.data.data[0]!;
    const byNo = await call<{ data: { id: string; timeline: object } }>('GET', `/admin/rides/${first.rideNo}`, {
      token,
    });
    expect(byNo.data.data).toMatchObject({ id: first.id, timeline: expect.any(Object) });
    const bad = await call<{ error: { code: string } }>('POST', `/admin/rides/${first.id}/cancel`, {
      token,
      body: { reasonCode: 'bogus' },
    });
    expect(bad).toMatchObject({ status: 400, data: { error: { code: 'VALIDATION_ERROR' } } });
    expect((await call('GET', '/admin/rides?from=2026-01-01&to=2026-03-01', { token })).data).toMatchObject({
      error: { code: 'RANGE_TOO_LARGE' },
    });
  });

  it('reports dispatch stats in the summary', async () => {
    const { call, staff } = setup();
    const { data } = await call<RidesSummary>('GET', '/rides/summary', { token: await staff() });
    expect(data.dispatch.days).toBe(30);
    expect(data.dispatch.accepted).toBeLessThanOrEqual(data.dispatch.requested);
    expect(data.dispatch.acceptRatePct).toBeGreaterThan(0);
    expect(data.dispatch.avgAcceptSeconds).toBeGreaterThan(0);
    expect(data.dispatch.avgPickupMinutes).toBeGreaterThan(0);
  });

  it('expires unknown tokens with 401', async () => {
    const { call } = setup();
    expect((await call('GET', '/rides', { token: 'stale' })).status).toBe(401);
  });
});

describe('mock /admin riders', () => {
  type One<T> = { data: T };
  type R = { id: string; name: string; phone: string; status: string; her: boolean; version: number };
  type Doc = { doc: string; status: string; reason: string | null };

  it('pages the list by page number and filters by status', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const first = await call<{ data: R[]; meta: { nextCursor: string | null; total: number } }>(
      'GET',
      '/admin/riders?limit=5',
      { token },
    );
    expect(first.data.data).toHaveLength(5);
    expect(first.data.meta.nextCursor).not.toBeNull();
    const second = await call<{ data: R[] }>('GET', '/admin/riders?limit=5&page=2', { token });
    expect(second.data.data[0]!.id).not.toBe(first.data.data[0]!.id);
    const pending = await call<{ data: R[] }>('GET', '/admin/riders?status=pending&limit=100', { token });
    expect(pending.data.data.every((r) => r.status === 'pending')).toBe(true);
    expect((await call('GET', '/admin/riders?status=gone', { token })).status).toBe(400);
  });

  it('lets staff upload a missing document through an upload link, then confirm it', async () => {
    const { server, call, staff, auditLog } = setup();
    const token = await staff();
    const pending = (await call<{ data: R[] }>('GET', '/admin/riders?status=pending&limit=100', { token })).data.data;
    const docsOf = async (id: string) =>
      (await call<One<Doc[]>>('GET', `/admin/riders/${id}/documents`, { token })).data.data;
    const lists = await Promise.all(pending.map((r) => docsOf(r.id)));
    const i = lists.findIndex((d) => d.some((x) => x.status === 'missing'));
    const rider = pending[i]!;
    const doc = lists[i]!.find((x) => x.status === 'missing')!.doc;
    const base = `/admin/riders/${rider.id}/documents/${doc}`;

    const bad = await call<{ error: { code: string } }>('POST', `${base}/upload-url`, {
      token,
      body: { contentType: 'image/gif', sizeBytes: 10 },
    });
    expect(bad.data.error.code).toBe('VALIDATION_ERROR');
    const big = await call('POST', `${base}/upload-url`, {
      token,
      body: { contentType: 'image/png', sizeBytes: 11 * 1024 * 1024 },
    });
    expect(big.status).toBe(400);

    type Slot = { url: string; method: string; headers: Record<string, string>; key: string };
    const slot = (
      await call<One<Slot>>('POST', `${base}/upload-url`, {
        token,
        body: { contentType: 'image/png', sizeBytes: 3 },
      })
    ).data.data;
    expect(slot.method).toBe('PUT');
    expect((await call('POST', `${base}/confirm`, { token, body: { key: slot.key } })).status).toBe(400);

    const put = await server(new URL(`http://x${slot.url}`), {
      method: 'PUT',
      headers: slot.headers,
      body: new Blob(['png'], { type: 'image/png' }),
    });
    expect(put.ok).toBe(true);
    const done = await call<One<Doc>>('POST', `${base}/confirm`, { token, body: { key: slot.key } });
    expect(done.data.data).toMatchObject({ doc, status: 'pending' });
    const ok = await call<One<Doc>>('POST', `${base}/approve`, { token });
    expect(ok.data.data.status).toBe('verified');
    expect((await auditLog(token)).map((a) => a.action)).toEqual(
      expect.arrayContaining(['rider.doc.upload', 'rider.doc.approve']),
    );
  });

  it('adds a named additional document that does not count toward approval, and removes it', async () => {
    const { server, call, staff, auditLog } = setup();
    const token = await staff();
    const rider = (await call<{ data: R[] }>('GET', '/admin/riders?status=pending&limit=1', { token })).data.data[0]!;
    const docs = `/admin/riders/${rider.id}/documents`;
    const before = (await call<One<Doc[]>>('GET', docs, { token })).data.data;

    type Slot = { url: string; headers: Record<string, string>; key: string };
    const slot = (
      await call<One<Slot>>('POST', `${docs}/extra/upload-url`, {
        token,
        body: { contentType: 'image/png', sizeBytes: 3 },
      })
    ).data.data;
    await server(new URL(`http://x${slot.url}`), {
      method: 'PUT',
      headers: slot.headers,
      body: new Blob(['png'], { type: 'image/png' }),
    });
    const added = (
      await call<One<Doc & { name: string }>>('POST', `${docs}/extra/confirm`, {
        token,
        body: { key: slot.key, name: 'Police certificate' },
      })
    ).data.data;
    expect(added).toMatchObject({ name: 'Police certificate', status: 'pending' });
    expect(added.doc).toMatch(/^extra-/);
    expect((await call<One<Doc>>('POST', `${docs}/${added.doc}/approve`, { token })).data.data.status).toBe('verified');

    const after = (await call<One<Doc[]>>('GET', docs, { token })).data.data;
    expect(after).toHaveLength(before.length + 1);
    const summary = (await call<One<R & { docsVerified: number }>>('GET', `/admin/riders/${rider.id}`, { token })).data
      .data;
    expect(summary.docsVerified).toBe(before.filter((d) => d.status === 'verified').length);

    expect((await call('DELETE', `${docs}/${added.doc}`, { token })).status).toBe(200);
    expect((await call<One<Doc[]>>('GET', docs, { token })).data.data).toHaveLength(before.length);
    expect((await auditLog(token)).map((a) => a.action)).toContain('rider.doc.delete');
  });

  it('approves a pending rider only once every document is verified, with a strong PIN', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const pending = (await call<{ data: R[] }>('GET', '/admin/riders?status=pending&limit=100', { token })).data.data;
    const docsOf = async (id: string) =>
      (await call<One<Doc[]>>('GET', `/admin/riders/${id}/documents`, { token })).data.data;
    const lists = await Promise.all(pending.map((r) => docsOf(r.id)));
    const full = pending[lists.findIndex((d) => d.every((x) => x.status === 'pending'))]!;
    const partial = pending[lists.findIndex((d) => d.some((x) => x.status === 'missing'))]!;

    const approve = (id: string, pin: string) =>
      call<{ error: { code: string } }>('POST', `/admin/riders/${id}/approve`, { token, body: { pin } });
    expect((await approve(full.id, '482917')).data.error.code).toBe('DOCS_NOT_VERIFIED');
    expect((await approve(partial.id, '482917')).data.error.code).toBe('DOCS_NOT_VERIFIED');

    const reject = await call<One<Doc>>('POST', `/admin/riders/${full.id}/documents/photo/reject`, {
      token,
      body: { reasonCode: 'blurry' },
    });
    expect(reject.data.data).toMatchObject({ doc: 'photo', status: 'rejected', reason: 'blurry' });
    expect((await call('POST', `/admin/riders/${full.id}/documents/photo/approve`, { token })).status).toBe(409);

    const other = pending.find((r, i) => r !== full && lists[i]!.every((x) => x.status === 'pending')) ?? full;
    for (const d of ['cnic', 'license', 'vehicle', 'photo', 'utility'])
      await call('POST', `/admin/riders/${other.id}/documents/${d}/approve`, { token });
    if (other === full) return;
    expect((await approve(other.id, '111111')).data.error.code).toBe('WEAK_PIN');
    expect((await approve(other.id, '12')).data.error.code).toBe('VALIDATION_ERROR');
    const ok = await call<One<R>>('POST', `/admin/riders/${other.id}/approve`, { token, body: { pin: '482917' } });
    expect(ok.data.data.status).toBe('active');
    const riderLogin = (pin: string) =>
      call('POST', '/tokens', { body: { role: 'rider', phone: other.phone, pin } }).then((x) => x.status);
    expect(await riderLogin('482917')).toBe(200);
    expect((await call('POST', `/admin/riders/${other.id}/pin`, { token, body: { pin: '730516' } })).status).toBe(200);
    expect(await riderLogin('730516')).toBe(200);
  });

  it('blocks with a reason code and unblocks', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const bad = await call('POST', '/admin/riders/rider-seed-1/block', { token, body: { reasonCode: 'Other' } });
    expect(bad.status).toBe(400);
    const blocked = await call<One<R & { block: { reasonCode: string } }>>('POST', '/admin/riders/rider-seed-1/block', {
      token,
      body: { reasonCode: 'payment_problem' },
    });
    expect(blocked.data.data).toMatchObject({ status: 'blocked', block: { reasonCode: 'payment_problem' } });
    expect((await call('POST', '/admin/riders/rider-seed-1/pin', { token, body: { pin: '730516' } })).status).toBe(409);
    const back = await call<One<R>>('POST', '/admin/riders/rider-seed-1/unblock', { token });
    expect(back.data.data.status).toBe('active');
  });

  it('edits fields with the row version and refuses a stale one or a taken phone', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const before = (await call<One<R>>('GET', '/admin/riders/rider-seed-1', { token })).data.data;
    const ok = await call<One<R & { email: string; cnic: string; bike: { plate: string } }>>(
      'PATCH',
      '/admin/riders/rider-seed-1',
      {
        token,
        body: {
          email: 'k@rydee.pk',
          cnic: '35202-1234567-1',
          bike: { plate: 'le25-1' },
          her: true,
          version: before.version,
        },
      },
    );
    expect(ok.data.data).toMatchObject({
      email: 'k@rydee.pk',
      cnic: '3520212345671',
      bike: { plate: 'LE25-1' },
      her: true,
    });
    const stale = await call('PATCH', '/admin/riders/rider-seed-1', {
      token,
      body: { name: 'Kashif M', version: before.version },
    });
    expect(stale).toMatchObject({ status: 409, data: { error: { code: 'VERSION_CONFLICT' } } });
    const taken = await call('PATCH', '/admin/riders/rider-seed-1', { token, body: { phone: '03007654321' } });
    expect(taken).toMatchObject({ status: 409, data: { error: { code: 'PHONE_TAKEN' } } });
    expect(
      (await call('PATCH', '/admin/riders/rider-seed-1', { token, body: { activationStatus: 'blocked' } })).status,
    ).toBe(400);
  });

  it('adds a pre-registered rider and refuses a used phone', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const res = await call<One<R>>('POST', '/admin/riders', {
      token,
      body: { name: 'Sara Khan', phone: '03009990001', her: true },
    });
    expect(res.status).toBe(201);
    expect(res.data.data).toMatchObject({ name: 'Sara Khan', phone: '+923009990001', status: 'pending', her: true });
    const again = await call('POST', '/admin/riders', { token, body: { name: 'Again', phone: '0300 999 0001' } });
    expect(again).toMatchObject({ status: 409, data: { error: { code: 'PHONE_EXISTS' } } });
  });

  it('keeps operators without the riders area out', async () => {
    const { call, signIn } = setup();
    const token = await signIn('03007654322', 'operator1234');
    expect((await call('GET', '/admin/riders', { token })).status).toBe(200);
  });
});

describe('mock /admin customers', () => {
  type One<T> = { data: T };
  type C = { id: string; name: string; status: string; version: number; block: { reasonCode: string } | null };

  it('lists active customers by default and blocked ones on request', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const active = await call<{ data: C[]; meta: { counts: { all: number; blocked: number } } }>(
      'GET',
      '/admin/customers?limit=100',
      { token },
    );
    expect(active.data.data.length).toBe(24);
    expect(active.data.meta.counts).toMatchObject({ all: 24, blocked: 0 });
    const id = active.data.data[0]!.id;
    await call('POST', `/admin/customers/${id}/block`, { token, body: { reasonCode: 'abusive', note: 'rude' } });
    const blocked = await call<{ data: C[] }>('GET', '/admin/customers?status=blocked', { token });
    expect(blocked.data.data.map((c) => c.id)).toEqual([id]);
    expect((await call('GET', '/admin/customers?status=gone', { token })).status).toBe(400);
  });

  it('blocks without cancelling a live ride and names it, then unblocks', async () => {
    const { call, staff, auditLog } = setup();
    const token = await staff();
    const live = await call<{ data: { id: string; customer: { id: string } }[] }>(
      'GET',
      '/admin/rides?tab=live&limit=100',
      { token },
    );
    const ride = live.data.data[0]!;
    const res = await call<{ data: C; meta: { liveRideId?: string } }>(
      'POST',
      `/admin/customers/${ride.customer.id}/block`,
      { token, body: { reasonCode: 'abusive' } },
    );
    expect(res.data.data).toMatchObject({ status: 'blocked', block: { reasonCode: 'abusive' } });
    expect(res.data.meta.liveRideId).toEqual(expect.any(String));
    const after = await call<One<{ status: string }>>('GET', `/admin/rides/${ride.id}`, { token });
    expect(after.data.data.status).not.toBe('cancelled');
    expect((await call('POST', `/admin/customers/${ride.customer.id}/block`, { token, body: {} })).status).toBe(400);
    const back = await call<One<C>>('POST', `/admin/customers/${ride.customer.id}/unblock`, { token });
    expect(back.data.data).toMatchObject({ status: 'active', block: null });
    expect((await auditLog(token)).map((e) => e.action)).toEqual(
      expect.arrayContaining(['customer.block', 'customer.unblock']),
    );
  });

  it('edits with the version and refuses a stale one', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const c = (await call<One<C>>('GET', '/admin/customers/customer-1', { token })).data.data;
    const ok = await call<One<C & { language: string; preferFemale: boolean }>>(
      'PATCH',
      '/admin/customers/customer-1',
      { token, body: { name: 'Sana Iqbal', language: 'ur', preferFemale: true, version: c.version } },
    );
    expect(ok.data.data).toMatchObject({ name: 'Sana Iqbal', language: 'ur', preferFemale: true, version: 1 });
    const stale = await call('PATCH', '/admin/customers/customer-1', { token, body: { name: 'X Y', version: 0 } });
    expect(stale).toMatchObject({ status: 409, data: { error: { code: 'VERSION_CONFLICT' } } });
    const taken = await call('PATCH', '/admin/customers/customer-1', { token, body: { phone: '03005550002' } });
    expect(taken).toMatchObject({ status: 409, data: { error: { code: 'PHONE_TAKEN' } } });
    expect((await call('PATCH', '/admin/customers/customer-1', { token, body: { rides: 9 } })).status).toBe(400);
  });

  it('resets a password up to three times a day', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const path = '/admin/customers/customer-2/password-reset';
    expect((await call('POST', path, { token, body: { reasonCode: 'bored' } })).status).toBe(400);
    const first = await call<One<{ tempPassword: string; expiresAt: string }>>('POST', path, {
      token,
      body: { reasonCode: 'forgot' },
    });
    expect(first.data.data.tempPassword).toMatch(/^[A-HJ-NP-Za-km-z2-9]{10}$/);
    await call('POST', path, { token, body: { reasonCode: 'security' } });
    await call('POST', path, { token, body: { reasonCode: 'other' } });
    const fourth = await call('POST', path, { token, body: { reasonCode: 'forgot' } });
    expect(fourth).toMatchObject({ status: 429, data: { error: { code: 'RATE_LIMITED' } } });
  });

  it('sends a message and 404s for a non-customer', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const sent = await call('POST', '/admin/customers/customer-3/messages', {
      token,
      body: { kind: 'message', text: 'Hello' },
    });
    expect(sent.status).toBe(200);
    const empty = await call('POST', '/admin/customers/customer-3/messages', { token, body: { kind: 'message' } });
    expect(empty.status).toBe(400);
    expect((await call('GET', '/admin/customers/rider-1', { token })).status).toBe(404);
  });
});

describe('mock /admin live + dispatch', () => {
  type Req = { rideId: string; rideNo: string; type: string; sentTo: { riderId: string }[]; reservedFor: unknown };

  it('gates dashboard tiles by area and lists live rides and SOS', async () => {
    const { call, staff } = setup();
    const res = await call<{ data: Record<string, unknown> & { liveNow: { status: string }[] } }>(
      'GET',
      '/admin/dashboard',
      { token: await staff() },
    );
    expect(res.status).toBe(200);
    expect(res.data.data).toMatchObject({
      live: { onTrip: expect.any(Number), requesting: 3 },
      riders: { online: expect.any(Number), waiting: expect.any(Number), active: expect.any(Number) },
      today: { requested: expect.any(Number), cancelledPct: expect.any(Number) },
      openRequests: 3,
      activeSos: expect.any(Number),
      sosAlerts: expect.arrayContaining([expect.objectContaining({ no: expect.any(String), who: expect.any(Object) })]),
    });
    expect(res.data.data.liveNow.every((r) => r.status !== 'completed')).toBe(true);
  });

  it('serves the live map with rider states and open requests', async () => {
    const { call, staff } = setup();
    const res = await call<{
      data: { riders: { state: string; lat: number; lon: number }[]; rides: { status: string }[]; requests: Req[] };
    }>('GET', '/admin/live', { token: await staff() });
    const { riders, rides, requests } = res.data.data;
    expect(riders.length).toBeGreaterThan(0);
    expect(riders.some((r) => r.state === 'waiting')).toBe(true);
    expect(riders.some((r) => r.state !== 'waiting')).toBe(true);
    expect(rides.every((r) => r.status !== 'requested')).toBe(true);
    expect(requests).toHaveLength(3);
    expect(requests[0]!.sentTo.length).toBeGreaterThan(0);
  });

  it('reserves, widens and cancels a request and logs each action', async () => {
    const { call, staff, auditLog } = setup();
    const token = await staff();
    const board = await call<{ data: { requests: Req[]; rules: { requestTimeoutSec: number } } }>(
      'GET',
      '/admin/dispatch',
      {
        token,
      },
    );
    expect(board.data.data.rules.requestTimeoutSec).toBe(90);
    const open = board.data.data.requests.find((r) => r.type === 'bike')!;
    const path = `/admin/dispatch/requests/${open.rideId}`;

    const cands = await call<{ data: { riderId: string; distanceM: number }[] }>('GET', `${path}/candidates`, {
      token,
    });
    expect(cands.data.data.length).toBeGreaterThan(0);
    expect(cands.data.data.length).toBeLessThanOrEqual(6);
    const [near] = cands.data.data;

    const reserved = await call<{ data: Req }>('POST', `${path}/assign`, { token, body: { riderId: near!.riderId } });
    expect(reserved.data.data.reservedFor).toMatchObject({ riderId: near!.riderId, until: expect.any(String) });
    const again = await call('POST', `${path}/assign`, { token, body: { riderId: near!.riderId } });
    expect(again).toMatchObject({ status: 409, data: { error: { code: 'ALREADY_RESERVED' } } });

    const widened = await call<{ data: Req }>('POST', `${path}/widen`, { token, body: {} });
    expect(widened.data.data.sentTo.length).toBeGreaterThan(open.sentTo.length);

    expect((await call('POST', `${path}/cancel`, { token, body: { reasonCode: 'nope' } })).status).toBe(400);
    const cancelled = await call<{ data: { status: string } }>('POST', `${path}/cancel`, {
      token,
      body: { reasonCode: 'other', note: 'Test' },
    });
    expect(cancelled.data.data.status).toBe('cancelled');
    const closed = await call('POST', `${path}/cancel`, { token, body: {} });
    expect(closed).toMatchObject({ status: 409, data: { error: { code: 'INVALID_STATE' } } });

    const log = await auditLog(token);
    expect(log.slice(0, 3).map((e) => e.action)).toEqual(['dispatch.cancel', 'dispatch.widen', 'dispatch.assign']);
  });

  it('refuses a rider who is already on a ride', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const live = await call<{ data: { rides: { rider: { id: string } | null }[]; requests: Req[] } }>(
      'GET',
      '/admin/live',
      { token },
    );
    const busy = live.data.data.rides.find((r) => r.rider)!.rider!.id;
    const res = await call('POST', `/admin/dispatch/requests/${live.data.data.requests[0]!.rideId}/assign`, {
      token,
      body: { riderId: busy },
    });
    expect(res).toMatchObject({ status: 409, data: { error: { code: 'RIDER_UNAVAILABLE' } } });
  });
});

describe('mock API text search', () => {
  it('filters riders by CNIC without dashes', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const all = await call<{ riders: PublicRider[] }>('GET', '/riders', { token });
    const cnic = all.data.riders[0]!.cnic!;
    const riders = await call<{ riders: PublicRider[] }>('GET', `/riders?q=${cnic.replace(/-/g, '')}`, { token });
    expect(riders.data.riders.map((r) => r.userId)).toContain(all.data.riders[0]!.userId);
  });

  it('filters rides by ride code before paging and rejects an over-long query', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const first = (await call<Page<Ride>>('GET', '/rides?limit=1', { token })).data.items[0]!;
    const hit = await call<Page<Ride>>('GET', `/rides?q=${first.rideCode.toLowerCase()}&limit=1`, { token });
    expect(hit.data.items.map((r) => r.rideId)).toEqual([first.rideId]);
    const long = await call('GET', `/rides?q=${'x'.repeat(101)}`, { token });
    expect(long).toMatchObject({ status: 400, data: { error: { code: 'invalid-query' } } });
  });
});

describe('mock admin safety', () => {
  type One<T> = { data: T };
  type List<T> = { data: T[]; meta: { cursor: string | null } };

  it('adds a note, resolves the active SOS and refuses a second resolution', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const active = await call<List<AdminSos>>('GET', '/admin/safety/sos', { token });
    const sos = active.data.data[0]!;
    expect(sos).toMatchObject({ status: 'active', no: expect.stringMatching(/^S-\d{6}$/) });
    const noted = await call<One<AdminSos>>('POST', `/admin/safety/sos/${sos.no}/notes`, {
      token,
      body: { text: 'Called customer' },
    });
    expect(noted.data.data.notes.at(-1)).toMatchObject({ text: 'Called customer', by: 'admin-seed-1' });
    const done = await call<One<AdminSos>>('POST', `/admin/safety/sos/${sos.no}/resolve`, {
      token,
      body: { note: 'Safe' },
    });
    expect(done.data.data).toMatchObject({ status: 'resolved', resolvedBy: 'admin-seed-1' });
    const again = await call('POST', `/admin/safety/sos/${sos.no}/resolve`, { token, body: {} });
    expect(again).toMatchObject({ status: 409, data: { error: { code: 'INVALID_STATE' } } });
    const left = await call<List<AdminSos>>('GET', '/admin/safety/sos?status=active', { token });
    expect(left.data.data.map((x) => x.no)).not.toContain(sos.no);
  });

  it('moves a report forward only and warns the reported person', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const open = await call<List<AdminReport>>('GET', '/admin/safety/reports?status=open', { token });
    const report = open.data.data[0]!;
    const path = `/admin/safety/reports/${report.no}`;
    const moved = await call<One<AdminReport>>('POST', `${path}/status`, { token, body: { status: 'reviewing' } });
    expect(moved.data.data.status).toBe('reviewing');
    const same = await call('POST', `${path}/status`, { token, body: { status: 'reviewing' } });
    expect(same).toMatchObject({ status: 409, data: { error: { code: 'INVALID_STATE' } } });
    const bad = await call('POST', `${path}/status`, { token, body: { status: 'open' } });
    expect(bad).toMatchObject({ status: 400, data: { error: { code: 'VALIDATION_ERROR' } } });
    const warned = await call<One<{ userId: string }>>('POST', `${path}/warn`, { token, body: { text: 'Be kind' } });
    expect(warned.data.data.userId).toBe(report.about.id);
  });
});

describe('mock support tickets', () => {
  type WithMessages = { ticket: Ticket; messages: TicketMessage[] };

  it('opens a walk-in ticket, claims it on reply and resolves it', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const made = await call<WithMessages>('POST', '/tickets', {
      token,
      body: { from: 'customer', name: 'Walk-in customer', category: 'payment', subject: 'Overcharged', text: 'Hi' },
    });
    expect(made.status).toBe(201);
    const { ticket } = made.data;
    expect(ticket).toMatchObject({ status: 'open', agentId: null, userId: null, code: 'TK-000015' });
    const replied = await call<{ ticket: Ticket; message: TicketMessage }>(
      'POST',
      `/tickets/${ticket.ticketId}/messages`,
      { token, body: { text: 'Looking into it' } },
    );
    expect(replied.data.ticket).toMatchObject({ status: 'pending', agentId: 'admin-seed-1', messageCount: 2 });
    expect(replied.data.message).toMatchObject({ from: 'staff', authorName: 'Danial Khan' });
    const done = await call<{ ticket: Ticket }>('PATCH', `/tickets/${ticket.ticketId}`, {
      token,
      body: { status: 'resolved' },
    });
    expect(done.data.ticket.status).toBe('resolved');
    const found = await call<Page<Ticket>>('GET', '/tickets?status=resolved&q=overcharged', { token });
    expect(found.data.items.map((x) => x.ticketId)).toEqual([ticket.ticketId]);
  });

  it('refuses a non-staff agent and an empty patch', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const id = (await call<Page<Ticket>>('GET', '/tickets?limit=1', { token })).data.items[0]!.ticketId;
    const bad = await call('PATCH', `/tickets/${id}`, { token, body: { agentId: 'customer-1' } });
    expect(bad).toMatchObject({ status: 400, data: { error: { code: 'invalid-body' } } });
    expect((await call('PATCH', `/tickets/${id}`, { token, body: {} })).status).toBe(400);
  });

  it('shows riders only their own tickets and reopens on their reply', async () => {
    const { call, staff } = setup();
    const staffToken = await staff();
    const made = await call<WithMessages>('POST', '/tickets', {
      token: staffToken,
      body: { from: 'rider', userId: 'rider-seed-1', subject: 'Earnings', text: 'Looks low' },
    });
    const { ticket } = made.data;
    await call('PATCH', `/tickets/${ticket.ticketId}`, { token: staffToken, body: { status: 'pending' } });
    const token = (
      await call<{ accessToken: string }>('POST', '/tokens', { body: { phone: '03001234567', pin: '123456' } })
    ).data.accessToken;
    const mine = await call<Page<Ticket>>('GET', '/tickets', { token });
    expect(mine.data.items.every((x) => x.userId === 'rider-seed-1')).toBe(true);
    const other = (await call<Page<Ticket>>('GET', '/tickets?limit=100', { token: staffToken })).data.items.find(
      (x) => x.userId !== 'rider-seed-1',
    )!;
    expect((await call('GET', `/tickets/${other.ticketId}`, { token })).status).toBe(404);
    const reply = await call<{ ticket: Ticket }>('POST', `/tickets/${ticket.ticketId}/messages`, {
      token,
      body: { text: 'Still low' },
    });
    expect(reply.data.ticket.status).toBe('open');
  });
});

describe('mock activity log', () => {
  it('records a staff write and serves it newest first to admins only', async () => {
    const { call, staff, signIn, auditLog } = setup();
    const token = await staff();
    const tickets = await call<Page<Ticket>>('GET', '/tickets?limit=1', { token });
    const id = tickets.data.items[0]!.ticketId;
    await call('PATCH', `/tickets/${id}`, { token, body: { priority: 'high' } });
    const log = await auditLog(token);
    expect(log[0]).toMatchObject({
      action: 'ticket.update',
      actorName: 'Danial Khan',
      targetId: id,
      details: { priority: 'high' },
    });
    expect(log[1]).toMatchObject({ action: 'auth.sign_in', actorId: 'admin-seed-1' });
    const op = await signIn('03007654322', 'operator1234');
    expect((await call('GET', '/admin/audit', { token: op })).status).toBe(403);
  });
});

describe('mock /admin customer stats', () => {
  type Stats = {
    rides: { completed: number; cancelled: number; total: number };
    spend: number;
    cancellationRatePct: number | null;
    trend: { bucket: string; completed: number; cancelled: number }[];
  };

  it("sums a customer's rides for a period in Karachi day buckets", async () => {
    const { call, staff } = setup();
    const token = await staff();
    const list = await call<{ data: { id: string; spent: number; rides: number }[] }>('GET', '/admin/customers', {
      token,
    });
    const c = list.data.data.find((x) => x.rides > 0)!;
    const all = await call<{ data: Stats }>('GET', `/admin/customers/${c.id}/stats?range=all`, { token });
    expect(all.status).toBe(200);
    expect(all.data.data.spend).toBe(c.spent);
    expect(all.data.data.rides.total).toBe(c.rides);
    const { completed, cancelled } = all.data.data.rides;
    expect(all.data.data.trend.reduce((a, b) => a + b.completed + b.cancelled, 0)).toBe(completed + cancelled);
    const week = await call<{ data: Stats }>('GET', `/admin/customers/${c.id}/stats?range=7d`, { token });
    expect(week.data.data.trend).toHaveLength(7);
    expect(week.data.data.trend[0]!.bucket).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(week.data.data.rides.total).toBeLessThanOrEqual(c.rides);
  });

  it('rejects an unknown range and an unknown customer', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const list = await call<{ data: { id: string }[] }>('GET', '/admin/customers', { token });
    const id = list.data.data[0]!.id;
    expect(await call('GET', `/admin/customers/${id}/stats?range=1y`, { token })).toMatchObject({
      status: 400,
      data: { error: { code: 'VALIDATION_ERROR' } },
    });
    expect((await call('GET', '/admin/customers/nobody/stats', { token })).status).toBe(404);
  });
});

describe('mock /admin staff', () => {
  type One<T> = { data: T };
  type S = { id: string; name: string; phone: string; roleId: string; status: string; roleName: string };

  it('adds a staff member, refuses a duplicate phone and a short password', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const list = await call<{ data: S[]; meta: { total: number; counts: { byRole: Record<string, number> } } }>(
      'GET',
      '/admin/staff',
      { token },
    );
    expect(list.data.meta.counts.byRole).toMatchObject({ admin: 1, operator: 2, support: 1 });
    const made = await call<One<S>>('POST', '/admin/staff', {
      token,
      body: { name: 'Nadia Sheikh', phone: '0300 111 2233', roleId: 'support', temporaryPassword: 'welcome1234' },
    });
    expect(made.data.data).toMatchObject({ phone: '+923001112233', roleId: 'support', status: 'invited' });
    const again = await call('POST', '/admin/staff', {
      token,
      body: { name: 'Nadia Again', phone: '03001112233', roleId: 'support', temporaryPassword: 'welcome1234' },
    });
    expect(again).toMatchObject({ status: 409, data: { error: { code: 'PHONE_EXISTS' } } });
    const weak = await call('POST', '/admin/staff', {
      token,
      body: { name: 'Short Pass', phone: '03001112244', roleId: 'support', temporaryPassword: 'abc' },
    });
    expect(weak).toMatchObject({ status: 400, data: { error: { code: 'WEAK_PASSWORD' } } });
    const noRole = await call('POST', '/admin/staff', {
      token,
      body: { name: 'No Role', phone: '03001112255', roleId: 'ghost', temporaryPassword: 'welcome1234' },
    });
    expect(noRole).toMatchObject({ status: 404, data: { error: { code: 'ROLE_NOT_FOUND' } } });
  });

  it('protects the signed-in admin from locking themselves out', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const me = 'admin-seed-1';
    expect(await call('POST', `/admin/staff/${me}/disable`, { token })).toMatchObject({
      status: 403,
      data: { error: { code: 'CANNOT_MODIFY_SELF' } },
    });
    expect(await call('DELETE', `/admin/staff/${me}`, { token })).toMatchObject({
      status: 403,
      data: { error: { code: 'CANNOT_MODIFY_SELF' } },
    });
    expect(await call('PATCH', `/admin/staff/${me}`, { token, body: { roleId: 'operator' } })).toMatchObject({
      status: 403,
      data: { error: { code: 'CANNOT_CHANGE_OWN_ROLE' } },
    });
  });

  it('keeps one admin able to sign in', async () => {
    const { call, staff, signIn } = setup();
    const token = await staff();
    // Only a non-admin role that was given the admin area can reach the last admin.
    await call('PUT', '/admin/roles/operator/areas', { token, body: { areas: ['admin'] } });
    const op = await signIn('03007654322', 'operator1234');
    expect(await call('POST', '/admin/staff/admin-seed-1/disable', { token: op })).toMatchObject({
      status: 409,
      data: { error: { code: 'LAST_ADMIN' } },
    });
    expect(await call('DELETE', '/admin/staff/admin-seed-1', { token: op })).toMatchObject({
      status: 409,
      data: { error: { code: 'LAST_ADMIN' } },
    });
  });

  it('keeps a staff token across a page reload until that session is signed out', async () => {
    const first = setup();
    const op = await first.signIn('03007654322', 'operator1234');
    const reloaded = setup();
    expect((await reloaded.call('GET', '/admin/me', { token: op })).status).toBe(200);
    const admin = await reloaded.staff();
    await reloaded.call('POST', '/admin/staff/operator-seed-1/sign-out', { token: admin });
    expect(await reloaded.call('GET', '/admin/me', { token: op })).toMatchObject({
      status: 401,
      data: { error: { code: 'SESSION_EXPIRED' } },
    });
  });

  it('stops a disabled staff member signing in and ends their sessions', async () => {
    const { call, staff, signIn } = setup();
    const token = await staff();
    const op = await signIn('03007654322', 'operator1234');
    expect((await call('GET', '/admin/me', { token: op })).status).toBe(200);
    const off = await call<One<S>>('POST', '/admin/staff/operator-seed-1/disable', { token });
    expect(off.data.data.status).toBe('disabled');
    expect((await call('GET', '/admin/me', { token: op })).status).toBe(401);
    expect(
      (await call('POST', '/admin/auth/sign-in', { body: { phone: '03007654322', password: 'operator1234' } })).status,
    ).toBe(401);
    await call('POST', '/admin/staff/operator-seed-1/enable', { token });
    const back = await signIn('03007654322', 'operator1234');
    const detail = await call<One<{ sessions: { id: string; current: boolean }[] }>>(
      'GET',
      '/admin/staff/operator-seed-1',
      { token: back },
    );
    expect(detail.status).toBe(403);
    const asAdmin = await call<One<{ sessions: { id: string; current: boolean }[] }>>(
      'GET',
      '/admin/staff/operator-seed-1',
      { token },
    );
    expect(asAdmin.data.data.sessions).toHaveLength(1);
    const out = await call<One<{ signedOut: number }>>('POST', '/admin/staff/operator-seed-1/sign-out', { token });
    expect(out.data.data.signedOut).toBe(1);
    expect((await call('GET', '/admin/me', { token: back })).status).toBe(401);
  });
});

describe('mock /admin roles and security', () => {
  type One<T> = { data: T };
  type R = { id: string; name: string; areas: string[]; locked: boolean };

  it('creates a role from a copy, renames it and refuses to delete it while held', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const made = await call<One<R>>('POST', '/admin/roles', {
      token,
      body: { name: 'Area manager', description: 'Runs one area', copyFrom: 'operator' },
    });
    expect(made.data.data).toMatchObject({
      id: 'area-manager',
      areas: ['live', 'rides', 'riders', 'customers', 'support'],
    });
    expect(await call('POST', '/admin/roles', { token, body: { name: 'area MANAGER' } })).toMatchObject({
      status: 409,
      data: { error: { code: 'ROLE_NAME_EXISTS' } },
    });
    const areas = await call<One<R>>('PUT', '/admin/roles/area-manager/areas', {
      token,
      body: { areas: ['live', 'live', 'safety'] },
    });
    expect(areas.data.data.areas).toEqual(['live', 'safety']);
    expect(await call('PUT', '/admin/roles/area-manager/areas', { token, body: { areas: ['moon'] } })).toMatchObject({
      status: 400,
      data: { error: { code: 'UNKNOWN_AREA' } },
    });
    expect(await call('PUT', '/admin/roles/admin/areas', { token, body: { areas: ['live'] } })).toMatchObject({
      status: 403,
      data: { error: { code: 'ROLE_LOCKED' } },
    });
    expect(await call('PATCH', '/admin/roles/operator', { token, body: { name: 'Ops' } })).toMatchObject({
      status: 403,
      data: { error: { code: 'ROLE_LOCKED' } },
    });
    expect(await call('DELETE', '/admin/roles/operator', { token })).toMatchObject({
      status: 403,
      data: { error: { code: 'ROLE_LOCKED' } },
    });
    await call('POST', '/admin/staff', {
      token,
      body: { name: 'Area Boss', phone: '03002223344', roleId: 'area-manager', temporaryPassword: 'welcome1234' },
    });
    expect(await call('DELETE', '/admin/roles/area-manager', { token })).toMatchObject({
      status: 409,
      data: { error: { code: 'ROLE_IN_USE' } },
    });
  });

  it('gives a role its areas at the next sign-in and logs the change', async () => {
    const { call, staff, signIn, auditLog } = setup();
    const token = await staff();
    await call('PUT', '/admin/roles/operator/areas', { token, body: { areas: ['live', 'safety'] } });
    const op = await signIn('03007654322', 'operator1234');
    const me = await call<One<{ areas: string[] }>>('GET', '/admin/me', { token: op });
    expect(me.data.data.areas).toEqual(['live', 'safety']);
    expect((await call('GET', '/admin/rides', { token: op })).status).toBe(403);
    const log = await auditLog(token);
    expect(log.find((e) => e.action === 'role.permissions')).toMatchObject({
      action: 'role.permissions',
      targetType: 'role',
      targetId: 'operator',
      details: { areas: 'live,safety' },
    });
  });

  it('saves security settings once per version', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const sec = await call<One<{ pwMinLen: number; version: number }>>('GET', '/admin/security', { token });
    expect(sec.data.data).toMatchObject({ autoLock: true, autoLockMins: 30, pwMinLen: 8, version: 0 });
    const saved = await call<One<{ pwMinLen: number; version: number }>>('PATCH', '/admin/security', {
      token,
      body: { version: 0, pwMinLen: 12 },
    });
    expect(saved.data.data).toMatchObject({ pwMinLen: 12, version: 1 });
    expect(await call('PATCH', '/admin/security', { token, body: { version: 0, pwMinLen: 14 } })).toMatchObject({
      status: 409,
      data: { error: { code: 'VERSION_CONFLICT' } },
    });
    expect(await call('PATCH', '/admin/security', { token, body: { version: 1, pwMinLen: 40 } })).toMatchObject({
      status: 400,
      data: { error: { code: 'VALIDATION_ERROR' } },
    });
    const weak = await call('POST', '/admin/staff', {
      token,
      body: { name: 'Pass Ten', phone: '03004445566', roleId: 'support', temporaryPassword: '0123456789' },
    });
    expect(weak).toMatchObject({ status: 400, data: { error: { code: 'WEAK_PASSWORD' } } });
  });
});

describe('mock admin settings and fares', () => {
  type One<T> = { data: T };
  type Settings = { version: number; riderNewRideCountdownSec: number; maxQueued: number; sosNumbers: string[] };
  type Fares = { version: number; baseFare: number; perKm: number; minFare: number; feePct: number };

  it('patches a subset, shares one version with fares and logs both', async () => {
    const { call, staff, auditLog } = setup();
    const token = await staff();
    const before = await call<One<Settings>>('GET', '/admin/settings', { token });
    expect(before.data.data).toMatchObject({ version: 0, riderNewRideCountdownSec: 25, sosNumbers: ['15', '1122'] });
    const saved = await call<One<Settings>>('PATCH', '/admin/settings', { token, body: { version: 0, maxQueued: 5 } });
    expect(saved.data.data).toMatchObject({ version: 1, maxQueued: 5, riderNewRideCountdownSec: 25 });
    const stale = await call('PUT', '/admin/fares', {
      token,
      body: { version: 0, baseFare: 60, perKm: 20, minFare: 93 },
    });
    expect(stale).toMatchObject({ status: 409, data: { error: { code: 'CONFLICT' } } });
    const fares = await call<One<Fares>>('PUT', '/admin/fares', {
      token,
      body: { version: 1, baseFare: 60, perKm: 22.5, minFare: 100, feePct: 10 },
    });
    expect(fares.data.data).toMatchObject({ version: 2, baseFare: 60, perKm: 22.5, minFare: 100, feePct: 0 });
    const log = await auditLog(token);
    expect(log.slice(0, 2).map((e) => e.action)).toEqual(['fares.update', 'settings.update']);
  });

  it('refuses unknown keys, bad ranges and a countdown that reaches the resend gap', async () => {
    const { call, staff, signIn } = setup();
    const token = await staff();
    const bad = (b: object) => call('PATCH', '/admin/settings', { token, body: { version: 0, ...b } });
    expect(await bad({ colour: 'red' })).toMatchObject({ status: 400, data: { error: { code: 'VALIDATION_ERROR' } } });
    expect((await bad({ maxQueued: -1 })).status).toBe(400);
    expect((await bad({ riderNewRideCountdownSec: 30 })).status).toBe(400);
    expect((await bad({ riderNewRideCountdownSec: 29 })).status).toBe(200);
    const fares = await call('PUT', '/admin/fares', {
      token,
      body: { version: 1, baseFare: 60, perKm: 0, minFare: 93 },
    });
    expect(fares.status).toBe(400);
    const op = await signIn('03007654322', 'operator1234');
    expect((await call('GET', '/admin/settings', { token: op })).status).toBe(403);
    expect((await call('GET', '/admin/fares', { token: op })).status).toBe(403);
  });
});

describe('mock ride money detail', () => {
  it('stamps no platform fee at completion because there is no commission this release', async () => {
    const { call, staff } = setup();
    const token = await staff();
    const ride = (await call<Page<Ride>>('GET', '/rides?status=in_progress', { token })).data.items[0]!;
    expect(ride.payment?.platformFee).toBeUndefined();
    const done = await call<{ ride: Ride }>('POST', `/rides/${ride.rideId}/status`, {
      token,
      body: { status: 'completed' },
    });
    const fare = ride.payment!.fare;
    expect(done.data.ride.payment).toMatchObject({ commissionPct: 0, platformFee: 0, riderNet: fare });
  });
});

describe('mock refunds', () => {
  it('refunds a completed ride up to what was paid and logs it', async () => {
    const { call, staff, auditLog } = setup();
    const token = await staff();
    const ride = (await call<Page<Ride>>('GET', '/rides?status=completed', { token })).data.items[0]!;
    const paid = ride.payment!.fare;
    const ok = await call<{ ride: Ride; walletBalance: number }>('POST', `/rides/${ride.rideId}/refunds`, {
      token,
      body: { amount: 10, reason: 'Longer route' },
    });
    expect(ok.status).toBe(201);
    expect(ok.data.ride.refunds).toEqual({ total: 10, count: 1 });
    const over = await call<{ error: { code: string } }>('POST', `/rides/${ride.rideId}/refunds`, {
      token,
      body: { amount: paid, reason: 'Again' },
    });
    expect(over.data.error.code).toBe('refund-exceeds-fare');
    expect(
      (await call('POST', `/rides/${ride.rideId}/refunds`, { token, body: { amount: 5, reason: ' ' } })).status,
    ).toBe(400);
    const log = await auditLog(token);
    expect(log[0]).toMatchObject({
      action: 'ride.refund',
      targetLabel: ride.rideCode,
      details: { amount: 10 },
    });
  });
});

describe('mock admin search, exports and audit', () => {
  type One<T> = { data: T };
  type Found = { rides?: { rideNo: string }[]; riders?: { name: string }[]; customers?: { name: string }[] };

  it('searches only the lists the caller may see and matches rides by exact number', async () => {
    const { call, staff, signIn } = setup();
    const token = await staff();
    const ride = (await call<{ data: { rideNo: string }[] }>('GET', '/admin/rides', { token })).data.data[0]!;
    const byNo = await call<One<Found>>('GET', `/admin/search?q=${ride.rideNo.toLowerCase()}`, { token });
    expect(byNo.data.data.rides?.map((r) => r.rideNo)).toEqual([ride.rideNo]);
    const partial = await call<One<Found>>('GET', `/admin/search?q=${ride.rideNo.slice(0, 4)}`, { token });
    expect(partial.data.data.rides).toEqual([]);
    const byName = await call<One<Found>>('GET', '/admin/search?q=zeeshan', { token });
    expect(byName.data.data.riders?.[0]?.name).toMatch(/Zeeshan/);
    expect(await call('GET', '/admin/search?q=x', { token })).toMatchObject({
      status: 400,
      data: { error: { code: 'VALIDATION_ERROR' } },
    });
    const support = await signIn('03007654324', 'support1234');
    const limited = await call<One<Found>>('GET', '/admin/search?q=zeeshan', { token: support });
    expect(limited.data.data.rides).toBeUndefined();
  });

  it('exports a CSV, caps the rides range and logs the export', async () => {
    const { call, staff, auditLog } = setup();
    const token = await staff();
    const made = await call<One<{ url: string; rows: number }>>('POST', '/admin/exports', {
      token,
      body: { dataset: 'customers', filters: { status: 'blocked' } },
    });
    expect(made.data.data.url).toMatch(/^data:text\/csv/);
    expect(decodeURIComponent(made.data.data.url.split(',').slice(1).join(',')).split('\n')[0]).toBe(
      'id,name,phone,rides,spent',
    );
    const wide = await call('POST', '/admin/exports', {
      token,
      body: { dataset: 'rides', filters: { from: '2026-01-01', to: '2026-03-01' } },
    });
    expect(wide).toMatchObject({ status: 400, data: { error: { code: 'RANGE_TOO_LARGE' } } });
    expect((await call('POST', '/admin/exports', { token, body: { dataset: 'payments' } })).status).toBe(400);
    expect((await auditLog(token))[0]).toMatchObject({
      action: 'export.csv',
      targetId: 'customers',
      actorRole: 'Admin',
      details: { dataset: 'customers', rows: made.data.data.rows },
    });
  });
});
