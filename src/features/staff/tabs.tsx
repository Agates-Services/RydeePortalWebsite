import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { rolesApi, securityApi, securityQuery, staffKeys, type Role } from '@/api/staff';
import { QueryError } from '@/app/Fallbacks';
import { Badge } from '@/components/Badge';
import { ConfirmModal } from '@/components/Overlay';
import { Toggle } from '@/components/Toggle';
import { toast } from '@/components/toast-store';
import { Icon } from '@/design/Icon';
import { AREAS, type AreaId } from '@/auth/permissions';
import { useT } from '@/i18n';
import { ROLE_TONE, staffErr } from './shared';

export function RolesTab({
  roles,
  byRole,
  onEdit,
}: {
  roles: Role[];
  byRole: Record<string, number>;
  onEdit: (role: Role) => void;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Record<string, AreaId[]>>({});
  const [confirm, setConfirm] = useState<Role | null>(null);
  const areasOf = (r: Role) => draft[r.id] ?? r.areas;
  const dirty = Object.keys(draft);

  const toggle = (r: Role, a: AreaId) => {
    const cur = areasOf(r);
    setDraft({ ...draft, [r.id]: cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a] });
  };

  const done = async (msg: string) => {
    setDraft({});
    await qc.invalidateQueries({ queryKey: staffKeys.roles });
    toast(t(msg), 'shield');
  };
  const failed = async (e: unknown) => {
    setDraft({});
    await qc.invalidateQueries({ queryKey: staffKeys.roles });
    toast(t(staffErr(e)), 'alert');
  };

  const save = useMutation({
    mutationFn: async () => {
      for (const id of dirty) await rolesApi.setAreas(id, draft[id] ?? []);
    },
    onSuccess: () => done('Permissions saved. They apply the next time each person opens a page.'),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => rolesApi.remove(id),
    onSuccess: async () => {
      setConfirm(null);
      await done('Role deleted');
    },
    onError: async (e) => {
      setConfirm(null);
      await failed(e);
    },
  });

  return (
    <>
      <div className="role-cards">
        {roles.map((r) => (
          <div className="card" key={r.id}>
            <div className="between">
              <Badge tone={ROLE_TONE[r.id]}>
                <span style={{ fontSize: 13 }}>{t(r.name)}</span>
              </Badge>
              <span className="small muted">{t('{n} people', { n: byRole[r.id] ?? 0 })}</span>
            </div>
            <p className="small muted" style={{ margin: '8px 0' }}>
              {r.description ? t(r.description) : '—'}
            </p>
            <div className="small">
              <b>{areasOf(r).length}</b> / {AREAS.length} {t('areas')}
            </div>
            {r.locked ? (
              <div className="small muted" style={{ marginTop: 6 }}>
                <Icon name="lock" /> {t('Built in. Name cannot change.')}
              </div>
            ) : (
              <div className="row" style={{ marginTop: 8 }}>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => onEdit(r)}>
                  <Icon name="edit" /> {t('Rename')}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  disabled={(byRole[r.id] ?? 0) > 0}
                  title={(byRole[r.id] ?? 0) > 0 ? t('Move everyone to another role first.') : undefined}
                  onClick={() => setConfirm(r)}
                >
                  <Icon name="trash" /> {t('Delete')}
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="card">
        <div className="card-h">
          <div>
            <h3>{t('What each role can do')}</h3>
            <div className="sub">{t('Switch an area on or off for a role. Admin always has everything.')}</div>
          </div>
          {dirty.length > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={save.isPending}
              onClick={() => save.mutate()}
            >
              <Icon name="check" /> {t('Save changes')}
            </button>
          )}
        </div>
        <div className="tbl-wrap">
          <table className="tbl perm-t">
            <thead>
              <tr>
                <th>{t('Area')}</th>
                {roles.map((r) => (
                  <th key={r.id}>{t(r.name)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {AREAS.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{t(a.label)}</b>
                  </td>
                  {roles.map((r) => (
                    <td key={r.id}>
                      <Toggle
                        on={areasOf(r).includes(a.id)}
                        disabled={r.id === 'admin' || save.isPending}
                        label={`${t(r.name)}: ${t(a.label)}`}
                        onChange={() => toggle(r, a.id)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {confirm && (
        <ConfirmModal
          title="Delete this role?"
          sub="The role disappears from the portal. Nobody holds it right now."
          ok="Delete role"
          danger
          busy={remove.isPending}
          onConfirm={() => remove.mutate(confirm.id)}
          onClose={() => setConfirm(null)}
        />
      )}
    </>
  );
}

export function SecurityTab() {
  const t = useT();
  const qc = useQueryClient();
  const sec = useQuery(securityQuery());
  const [mins, setMins] = useState<number | null>(null);
  const [pwLen, setPwLen] = useState<number | null>(null);

  const save = useMutation({
    mutationFn: (patch: { autoLock?: boolean; autoLockMins?: number; pwMinLen?: number }) =>
      securityApi.patch({ ...patch, version: sec.data?.version ?? 0 }),
    onSuccess: (next) => {
      qc.setQueryData(staffKeys.security, next);
      setMins(null);
      setPwLen(null);
      toast(t('Saved'));
    },
    onError: async (e) => {
      setMins(null);
      setPwLen(null);
      await qc.invalidateQueries({ queryKey: staffKeys.security });
      toast(t(staffErr(e)), 'alert');
    },
  });

  if (sec.isError) return <QueryError error={sec.error} onRetry={() => void sec.refetch()} />;
  const data = sec.data;
  if (!data) return null;

  const commit = (value: number | null, current: number, key: 'autoLockMins' | 'pwMinLen') => {
    if (value !== null && value !== current) save.mutate({ [key]: value });
  };

  return (
    <div className="card" style={{ maxWidth: 560 }}>
      <div className="card-h">
        <h3>{t('Sign-in rules')}</h3>
      </div>
      <div className="card-b">
        <div className="between" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
          <span>
            <b>{t('Sign out after a while with no activity')}</b>
            <div className="small muted">{t('Protects shared office computers.')}</div>
          </span>
          <Toggle
            on={data.autoLock}
            disabled={save.isPending}
            label={t('Sign out after a while with no activity')}
            onChange={(on) => save.mutate({ autoLock: on })}
          />
        </div>
        <div className="grid g2" style={{ gap: 12, marginTop: 14 }}>
          <div className="field">
            <label htmlFor="autoLockMins">{t('Minutes of no activity')}</label>
            <input
              id="autoLockMins"
              type="number"
              min={1}
              max={1440}
              disabled={!data.autoLock}
              value={mins ?? data.autoLockMins}
              onChange={(e) => setMins(Number(e.target.value))}
              onBlur={() => commit(mins, data.autoLockMins, 'autoLockMins')}
            />
          </div>
          <div className="field">
            <label htmlFor="pwMinLen">{t('Minimum password length')}</label>
            <input
              id="pwMinLen"
              type="number"
              min={8}
              max={20}
              value={pwLen ?? data.pwMinLen}
              onChange={(e) => setPwLen(Number(e.target.value))}
              onBlur={() => commit(pwLen, data.pwMinLen, 'pwMinLen')}
            />
            <span className="hint">{t('Between 8 and 20 characters.')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
