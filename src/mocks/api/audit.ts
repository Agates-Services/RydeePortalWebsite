import type { AuditEntry } from '@/api/types';
import type { MockAccount, MockDb } from './data';

type Json = Record<string, unknown>;
type Rule = {
  action: (b: Json) => string;
  type: string;
  id?: (o: Json, b: Json) => unknown;
  label?: (o: Json, b: Json) => unknown;
  details?: (b: Json, o: Json) => AuditEntry['details'];
};

const obj = (v: unknown): Json => (typeof v === 'object' && v !== null ? (v as Json) : {});
const fields = (b: Json) => ({ fields: Object.keys(b).sort().join(',') });
const ride = (o: Json) => obj(o.ride).rideCode;
const to = (b: Json) => ({ to: String(b.status ?? '') });
const money = (b: Json) => ({ amount: Number(b.amount), reason: String(b.reason ?? '') });

// Mirrors AUDIT_RULES in RydeeBackend src/domain/audit.ts for the routes the mock serves.
const RULES: Record<string, Rule> = {
  'POST /admin/auth/sign-in': { action: () => 'auth.sign_in', type: 'user', id: (o) => obj(o.me).userId },
  'POST /admin/staff': {
    action: () => 'staff.create',
    type: 'user',
    id: (o) => o.id,
    label: (o) => o.name,
    details: (b) => ({ roleId: String(b.roleId ?? '') }),
  },
  'PATCH /admin/staff/:id': { action: () => 'staff.update', type: 'user', label: (o) => o.name, details: fields },
  'POST /admin/staff/:id/disable': { action: () => 'staff.disable', type: 'user', label: (o) => o.name },
  'POST /admin/staff/:id/enable': { action: () => 'staff.enable', type: 'user', label: (o) => o.name },
  'POST /admin/staff/:id/reset-password': { action: () => 'staff.password.reset', type: 'user' },
  'POST /admin/staff/:id/sign-out': {
    action: () => 'staff.sign_out',
    type: 'user',
    details: (_, o) => ({ signedOut: Number(o.signedOut ?? 0) }),
  },
  'DELETE /admin/staff/:id': { action: () => 'staff.remove', type: 'user' },
  'POST /admin/roles': { action: () => 'role.create', type: 'role', id: (o) => o.id, label: (o) => o.name },
  'PATCH /admin/roles/:id': { action: () => 'role.update', type: 'role', label: (o) => o.name, details: fields },
  'PUT /admin/roles/:id/areas': {
    action: () => 'role.permissions',
    type: 'role',
    label: (o) => o.name,
    details: (b) => ({ areas: Array.isArray(b.areas) ? b.areas.join(',') : '' }),
  },
  'DELETE /admin/roles/:id': { action: () => 'role.delete', type: 'role' },
  'PATCH /admin/security': {
    action: () => 'security.update',
    type: 'settings',
    id: () => 'security',
    details: (b) => fields(Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'version'))),
  },
  'PATCH /riders/:id': {
    action: (b) => (b.activationStatus !== undefined ? 'rider.status' : 'rider.update'),
    type: 'rider',
    label: (o) => obj(o.rider).name,
    details: (b) => (b.activationStatus !== undefined ? { to: String(b.activationStatus) } : fields(b)),
  },
  'POST /riders/:id/activation': { action: () => 'rider.activate', type: 'rider', label: (o) => obj(o.rider).name },
  'POST /riders/:id/pin-reset': { action: () => 'rider.pin-reset', type: 'rider' },
  'POST /riders/:id/documents': { action: () => 'document.upload', type: 'rider' },
  'PATCH /riders/:id/documents/:docId': { action: () => 'document.review', type: 'rider', details: to },
  'DELETE /riders/:id/documents/:docId': { action: () => 'document.delete', type: 'rider' },
  'POST /rides/:id/status': { action: () => 'ride.status', type: 'ride', label: ride, details: to },
  'POST /admin/riders': { action: () => 'rider.add', type: 'rider', id: (o) => o.id, label: (o) => o.name },
  'PATCH /admin/riders/:id': {
    action: () => 'rider.update',
    type: 'rider',
    label: (o) => o.name,
    details: (b) => fields(Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'version'))),
  },
  'POST /admin/riders/:id/documents/:doc/approve': {
    action: () => 'rider.doc.approve',
    type: 'rider',
    details: (_, o) => ({ doc: String(o.doc ?? '') }),
  },
  'POST /admin/riders/:id/documents/:doc/confirm': {
    action: () => 'rider.doc.upload',
    type: 'rider',
    details: (_, o) => ({ doc: String(o.doc ?? '') }),
  },
  'DELETE /admin/riders/:id/documents/:doc': {
    action: () => 'rider.doc.delete',
    type: 'rider',
    details: (_, o) => ({ doc: String(o.doc ?? '') }),
  },
  'POST /admin/riders/:id/documents/:doc/reject': {
    action: () => 'rider.doc.reject',
    type: 'rider',
    details: (b, o) => ({ doc: String(o.doc ?? ''), reasonCode: String(b.reasonCode ?? '') }),
  },
  'POST /admin/riders/:id/approve': { action: () => 'rider.approve', type: 'rider', label: (o) => o.name },
  'POST /admin/riders/:id/pin': { action: () => 'rider.pin.reset', type: 'rider' },
  'POST /admin/riders/:id/block': {
    action: () => 'rider.block',
    type: 'rider',
    label: (o) => o.name,
    details: (b) => ({ reasonCode: String(b.reasonCode ?? '') }),
  },
  'POST /admin/riders/:id/unblock': { action: () => 'rider.unblock', type: 'rider', label: (o) => o.name },
  'POST /admin/riders/:id/messages': { action: () => 'rider.message', type: 'rider' },
  'PATCH /admin/customers/:id': {
    action: () => 'customer.update',
    type: 'user',
    label: (o) => o.name,
    details: (b) => fields(Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'version'))),
  },
  'POST /admin/customers/:id/password-reset': {
    action: () => 'customer.password.reset',
    type: 'user',
    details: (b) => ({ reasonCode: String(b.reasonCode ?? '') }),
  },
  'POST /admin/customers/:id/block': {
    action: () => 'customer.block',
    type: 'user',
    label: (o) => o.name,
    details: (b) => ({ reasonCode: String(b.reasonCode ?? '') }),
  },
  'POST /admin/customers/:id/unblock': { action: () => 'customer.unblock', type: 'user', label: (o) => o.name },
  'POST /admin/customers/:id/messages': { action: () => 'customer.message', type: 'user' },
  'POST /admin/rides/:id/cancel': {
    action: () => 'ride.cancel',
    type: 'ride',
    id: (o) => o.id,
    label: (o) => o.rideNo,
    details: (b) => ({ reason: String(b.note || b.reasonCode || 'other') }),
  },
  'POST /admin/dispatch/requests/:id/assign': {
    action: () => 'dispatch.assign',
    type: 'ride',
    id: (o) => o.rideId,
    label: (o) => o.rideNo,
    details: (b) => ({ riderId: String(b.riderId ?? '') }),
  },
  'POST /admin/dispatch/requests/:id/widen': {
    action: () => 'dispatch.widen',
    type: 'ride',
    id: (o) => o.rideId,
    label: (o) => o.rideNo,
  },
  'POST /admin/dispatch/requests/:id/cancel': {
    action: () => 'dispatch.cancel',
    type: 'ride',
    id: (o) => o.id,
    label: (o) => o.rideNo,
    details: (b) => ({ reason: String(b.note || b.reasonCode || 'other') }),
  },
  'POST /admin/safety/sos/:no/notes': { action: () => 'sos.note', type: 'sos' },
  'POST /admin/safety/sos/:no/resolve': { action: () => 'sos.resolve', type: 'sos' },
  'POST /admin/safety/reports/:no/status': { action: () => 'report.status', type: 'report', details: to },
  'POST /admin/safety/reports/:no/warn': {
    action: () => 'report.warn',
    type: 'report',
    details: (_, o) => ({ warnedUserId: String(o.userId ?? '') }),
  },
  'POST /tickets': {
    action: () => 'ticket.create',
    type: 'ticket',
    id: (o) => obj(o.ticket).ticketId,
    label: (o) => obj(o.ticket).code,
  },
  'PATCH /tickets/:id': {
    action: () => 'ticket.update',
    type: 'ticket',
    label: (o) => obj(o.ticket).code,
    details: (b) =>
      Object.fromEntries(
        Object.entries(b).filter(([k]) => ['status', 'priority', 'agentId'].includes(k)),
      ) as AuditEntry['details'],
  },
  'POST /rides/:id/refunds': { action: () => 'ride.refund', type: 'ride', label: ride, details: (b) => money(b) },
  'PATCH /admin/settings': {
    action: () => 'settings.update',
    type: 'settings',
    id: () => 'PORTAL',
    details: (b) => fields(Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'version'))),
  },
  'POST /admin/exports': {
    action: () => 'export.csv',
    type: 'export',
    id: (_, b) => b.dataset,
    label: (o, b) => `Exported ${Number(o.rows)} ${String(b.dataset)}`,
    details: (b, o) => ({ dataset: String(b.dataset), rows: Number(o.rows) }),
  },
  'PUT /admin/fares': {
    action: () => 'fares.update',
    type: 'settings',
    id: () => 'fares',
    details: (b) => ({ baseFare: Number(b.baseFare), perKm: Number(b.perKm), minFare: Number(b.minFare) }),
  },
};

export function recordAudit(
  db: MockDb,
  me: MockAccount | null,
  route: string,
  params: string[],
  body: Json,
  out: Json,
) {
  const rule = RULES[route];
  const actorId = me?.id ?? (route === 'POST /admin/auth/sign-in' ? String(obj(out.me).userId ?? '') : '');
  const actor = db.users.find((u) => u.userId === actorId);
  if (!rule || !actor || (actor.role !== 'admin' && actor.role !== 'operator')) return;
  const label = rule.label?.(out, body);
  db.audit.unshift({
    auditId: crypto.randomUUID(),
    at: new Date().toISOString(),
    actorId,
    actorName: actor.name,
    actorRole: actor.role,
    action: rule.action(body),
    targetType: rule.type,
    targetId: String(rule.id?.(out, body) ?? (params[0] === undefined || params[0] === 'me' ? actorId : params[0])),
    ...(typeof label === 'string' && label ? { targetLabel: label } : {}),
    details: rule.details?.(body, out) ?? {},
  });
}
