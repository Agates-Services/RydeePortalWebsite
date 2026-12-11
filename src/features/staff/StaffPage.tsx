import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  rolesQuery,
  securityQuery,
  staffApi,
  staffKeys,
  staffListQuery,
  staffQuery,
  type Role,
  type Staff,
} from '@/api/staff';
import { QueryError } from '@/app/Fallbacks';
import { AREAS } from '@/auth/permissions';
import { Avatar, Who } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { DataTable, type Column } from '@/components/DataTable';
import { Kpi } from '@/components/Kpi';
import { ConfirmModal, Drawer } from '@/components/Overlay';
import { PageHead } from '@/components/PageHead';
import { Chips, Tabs } from '@/components/Tabs';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useLang, useT } from '@/i18n';
import { ago, fday, toMs } from '@/lib/format';
import { matchesSearch } from '@/lib/search';
import { useSession } from '@/stores/session';
import { actionLabel } from '../audit/actions';
import { AddStaffModal, EditStaffModal, ResetPasswordModal, RoleModal } from './modals';
import { ROLE_TONE, STATUS_TONE, staffErr } from './shared';
import { RolesTab, SecurityTab } from './tabs';

type Tab = 'people' | 'roles' | 'security';
const STATUS_LABEL: Record<string, string> = {
  active: 'Signs in',
  invited: 'Never signed in',
  disabled: 'Cannot sign in',
};

export function StaffPage() {
  const t = useT();
  const lang = useLang();
  const meId = useSession((s) => s.user?.userId ?? '');
  const staff = useQuery(staffListQuery());
  const roles = useQuery(rolesQuery());
  const security = useQuery(securityQuery());
  const [tab, setTab] = useState<Tab>('people');
  const [viewId, setViewId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editRole, setEditRole] = useState<Role | 'new' | null>(null);
  const [roleFilter, setRoleFilter] = useState('all');
  const [q, setQ] = useState('');

  const people = useMemo(() => staff.data?.items ?? [], [staff.data]);
  const byRole = staff.data?.byRole ?? {};
  const roleList = useMemo(() => roles.data ?? [], [roles.data]);
  const pwMinLen = security.data?.pwMinLen ?? 8;

  const rows = useMemo(
    () =>
      people
        .filter((s) => roleFilter === 'all' || s.roleId === roleFilter)
        .filter((s) => matchesSearch(q, { text: [s.name, s.email], phones: [s.phone] })),
    [people, roleFilter, q],
  );
  const count = (status: string) => people.filter((s) => s.status === status).length;

  const columns: Column<Staff>[] = [
    {
      key: 'n',
      header: 'Name',
      sortValue: (s) => s.name,
      cell: (s) => <Who person={{ name: s.name, color: '#0F2A24' }} sub={s.email || '—'} />,
    },
    { key: 'p', header: 'Phone', cell: (s) => <span className="num small">{s.phone}</span> },
    {
      key: 'r',
      header: 'Role',
      sortValue: (s) => s.roleName,
      cell: (s) => <Badge tone={ROLE_TONE[s.roleId]}>{t(s.roleName)}</Badge>,
    },
    {
      key: 's',
      header: 'Sign-in',
      sortValue: (s) => s.status,
      cell: (s) => <Badge tone={STATUS_TONE[s.status]}>{t(STATUS_LABEL[s.status] ?? s.status)}</Badge>,
    },
    {
      key: 'l',
      header: 'Last signed in',
      sortValue: (s) => s.lastSignInAt,
      cell: (s) => <span className="small">{s.lastSignInAt ? ago(lang, toMs(s.lastSignInAt)) : t('Never')}</span>,
    },
    {
      key: 'a',
      header: '',
      cell: (s) => (
        <button type="button" className="btn btn-soft btn-sm" onClick={() => setViewId(s.id)}>
          <Icon name="eye" /> {t('View')}
        </button>
      ),
    },
  ];

  return (
    <>
      <PageHead
        title={t('Staff & roles')}
        sub={t('Who can sign in to this portal, what each role can do, and sign-in security.')}
        actions={
          <>
            <button type="button" className="btn btn-soft" onClick={() => setEditRole('new')}>
              <Icon name="shield" /> {t('New role')}
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <Icon name="plus" /> {t('Add staff')}
            </button>
          </>
        }
      />
      {staff.isError && <QueryError error={staff.error} onRetry={() => void staff.refetch()} />}
      {roles.isError && <QueryError error={roles.error} onRetry={() => void roles.refetch()} />}
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi icon="users" label="Staff" value={people.length} />
        <Kpi icon="user" tone="b" label="Signing in" value={count('active')} />
        <Kpi icon="send" tone="o" label="Never signed in" value={count('invited')} />
        <Kpi icon="lock" tone="v" label="Roles" value={roleList.length} />
      </div>
      <Tabs
        items={[
          { key: 'people', label: 'People' },
          { key: 'roles', label: 'Roles & permissions' },
          { key: 'security', label: 'Security' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'people' && (
        <>
          <div className="bar">
            <label className="input" style={{ flex: 1, maxWidth: 320 }}>
              <Icon name="search" />
              <input
                aria-label={t('Name, phone or email')}
                placeholder={t('Name, phone or email')}
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <Chips
              items={[
                { key: 'all', label: 'All', count: people.length },
                ...roleList.map((r) => ({ key: r.id, label: r.name, count: byRole[r.id] ?? 0 })),
              ]}
              value={roleFilter}
              onChange={setRoleFilter}
            />
          </div>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(s) => s.id}
            pageSize={10}
            empty="No staff match"
            loading={staff.isPending}
          />
        </>
      )}
      {tab === 'roles' && <RolesTab roles={roleList} byRole={byRole} onEdit={setEditRole} />}
      {tab === 'security' && <SecurityTab />}

      {viewId && (
        <StaffDrawer
          id={viewId}
          isSelf={viewId === meId}
          roles={roleList}
          pwMinLen={pwMinLen}
          onClose={() => setViewId(null)}
          onRoles={() => {
            setViewId(null);
            setTab('roles');
          }}
        />
      )}
      {adding && <AddStaffModal roles={roleList} pwMinLen={pwMinLen} onClose={() => setAdding(false)} />}
      {editRole && <RoleModal role={editRole === 'new' ? undefined : editRole} onClose={() => setEditRole(null)} />}
    </>
  );
}

type Dialog = 'edit' | 'password' | 'remove' | null;

function StaffDrawer({
  id,
  isSelf,
  roles,
  pwMinLen,
  onClose,
  onRoles,
}: {
  id: string;
  isSelf: boolean;
  roles: Role[];
  pwMinLen: number;
  onClose: () => void;
  onRoles: () => void;
}) {
  const t = useT();
  const lang = useLang();
  const qc = useQueryClient();
  const detail = useQuery(staffQuery(id));
  const [dialog, setDialog] = useState<Dialog>(null);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: staffKeys.all });
  };
  const failed = (e: unknown) => toast(t(staffErr(e)), 'alert');
  const after = (msg: string, icon?: IconName) => async () => {
    await refresh();
    toast(t(msg), icon);
  };

  const disable = useMutation({
    mutationFn: () => staffApi.disable(id),
    onSuccess: after('They can no longer sign in.'),
    onError: failed,
  });
  const enable = useMutation({
    mutationFn: () => staffApi.enable(id),
    onSuccess: after('They can sign in again.'),
    onError: failed,
  });
  const signOut = useMutation({
    mutationFn: (sessionId?: string) => staffApi.signOut(id, sessionId),
    onSuccess: after('Signed out.'),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: () => staffApi.remove(id),
    onSuccess: async () => {
      await after('Staff member removed', 'trash')();
      onClose();
    },
    onError: failed,
  });

  const s = detail.data;
  const role = roles.find((r) => r.id === s?.roleId);
  const busy = disable.isPending || enable.isPending || remove.isPending;

  return (
    <Drawer
      title={s?.name ?? t('Staff')}
      sub={s ? `${t(s.roleName)} · ${s.phone}` : ''}
      onClose={onClose}
      footer={
        s && (
          <>
            <button type="button" className="btn btn-soft" onClick={() => setDialog('edit')}>
              <Icon name="edit" /> {t('Edit')}
            </button>
            <button type="button" className="btn btn-soft" onClick={() => setDialog('password')}>
              <Icon name="lock" /> {t('Reset password')}
            </button>
            {s.status === 'disabled' ? (
              <button type="button" className="btn btn-soft" disabled={busy} onClick={() => enable.mutate()}>
                <Icon name="check" /> {t('Let them sign in')}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost-danger"
                disabled={busy || isSelf}
                title={isSelf ? t('You cannot do this to your own account.') : undefined}
                onClick={() => disable.mutate()}
              >
                <Icon name="ban" /> {t('Stop sign-in')}
              </button>
            )}
            <button
              type="button"
              className="btn btn-ghost-danger"
              disabled={busy || isSelf}
              title={isSelf ? t('You cannot do this to your own account.') : undefined}
              onClick={() => setDialog('remove')}
            >
              <Icon name="trash" /> {t('Remove')}
            </button>
          </>
        )
      }
    >
      {detail.isError && <QueryError error={detail.error} onRetry={() => void detail.refetch()} />}
      {s && (
        <>
          <div className="card card-b" style={{ marginBottom: 14 }}>
            <div className="row" style={{ marginBottom: 12 }}>
              <Avatar person={{ name: s.name, color: '#0F2A24' }} size="lg" />
              <div>
                <b style={{ fontSize: 17 }}>{s.name}</b>
                <div className="small muted">{s.email || '—'}</div>
                <div className="row" style={{ marginTop: 6, gap: 6 }}>
                  <Badge tone={ROLE_TONE[s.roleId]}>{t(s.roleName)}</Badge>
                  <Badge tone={STATUS_TONE[s.status]}>{t(STATUS_LABEL[s.status] ?? s.status)}</Badge>
                </div>
              </div>
            </div>
            <dl className="kv-list">
              <dt>{t('Phone')}</dt>
              <dd className="num">{s.phone}</dd>
              <dt>{t('Added')}</dt>
              <dd>{s.createdAt ? fday(lang, toMs(s.createdAt)) : '—'}</dd>
              <dt>{t('Last signed in')}</dt>
              <dd>{s.lastSignInAt ? ago(lang, toMs(s.lastSignInAt)) : t('Never')}</dd>
            </dl>
          </div>
          <div className="card card-b" style={{ marginBottom: 14 }}>
            <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('Can open')}</h3>
            <div className="chips">
              {AREAS.map((a) => {
                const on = role?.areas.includes(a.id) ?? false;
                return (
                  <span
                    key={a.id}
                    className={`badge ${on ? 'green' : ''}`}
                    style={on ? undefined : { textDecoration: 'line-through', opacity: 0.6 }}
                  >
                    {t(a.label)}
                  </span>
                );
              })}
            </div>
            <button type="button" className="link small" style={{ marginTop: 10 }} onClick={onRoles}>
              {t('Change what {r} can do', { r: t(s.roleName) })} →
            </button>
          </div>
          <div className="card card-b" style={{ marginBottom: 14 }}>
            <div className="between" style={{ marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>{t('Signed in on')}</h3>
              {s.sessions.length > 1 && (
                <button
                  type="button"
                  className="link small"
                  disabled={signOut.isPending}
                  onClick={() => signOut.mutate(undefined)}
                >
                  {t('Sign out everywhere')}
                </button>
              )}
            </div>
            {s.sessions.length ? (
              s.sessions.map((x) => (
                <div
                  key={x.id}
                  className="between"
                  style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 13 }}
                >
                  <span>
                    <b>{x.device}</b>
                    {x.current && <span className="small muted"> · {t('This device')}</span>}
                    <div className="small muted">{ago(lang, toMs(x.lastSeenAt))}</div>
                  </span>
                  <button
                    type="button"
                    className="btn btn-soft btn-sm"
                    disabled={signOut.isPending}
                    onClick={() => signOut.mutate(x.id)}
                  >
                    {t('Sign out')}
                  </button>
                </div>
              ))
            ) : (
              <div className="small muted">{t('Not signed in anywhere')}</div>
            )}
          </div>
          <div className="card card-b">
            <h3 style={{ margin: '0 0 8px', fontSize: 14 }}>{t('Recent actions')}</h3>
            {s.recentActions.length ? (
              s.recentActions.map((a) => (
                <div key={a.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--line)', fontSize: 13 }}>
                  <b>{t(actionLabel(a.action))}</b>
                  {a.target && <span className="muted"> · {a.target}</span>}
                  <div className="small muted">{ago(lang, toMs(a.at))}</div>
                </div>
              ))
            ) : (
              <div className="small muted">{t('Nothing yet')}</div>
            )}
          </div>
          {dialog === 'edit' && (
            <EditStaffModal staff={s} roles={roles} isSelf={isSelf} onClose={() => setDialog(null)} />
          )}
          {dialog === 'password' && (
            <ResetPasswordModal staff={s} pwMinLen={pwMinLen} onClose={() => setDialog(null)} />
          )}
          {dialog === 'remove' && (
            <ConfirmModal
              title="Remove this staff member?"
              sub="They lose access to the portal. Their past actions stay in the activity log."
              ok="Remove"
              danger
              busy={remove.isPending}
              onConfirm={() => remove.mutate()}
              onClose={() => setDialog(null)}
            />
          )}
        </>
      )}
    </Drawer>
  );
}
