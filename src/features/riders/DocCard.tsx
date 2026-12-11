import { useState } from 'react';
import { DOC_FILE_TYPES } from '@/api/riders';
import type { RiderDocument } from '@/api/types';
import { StatusBadge } from '@/components/Badge';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';

const isPdf = (d: RiderDocument) =>
  d.contentType === 'application/pdf' ||
  /\.pdf(\?|$)/i.test(d.downloadUrl) ||
  d.downloadUrl.startsWith('data:application/pdf');

function Thumb({ doc, label }: { doc: RiderDocument; label: string }) {
  const [broken, setBroken] = useState(false);
  if (!doc.downloadUrl || broken || isPdf(doc))
    return (
      <span className="doc-file">
        <Icon name="fileCheck" />
        {isPdf(doc) && <span>PDF</span>}
      </span>
    );
  return <img src={doc.downloadUrl} alt={label} loading="lazy" onError={() => setBroken(true)} />;
}

function FileInput({ busy, onPick }: { busy: boolean; onPick: (input: HTMLInputElement) => void }) {
  return (
    <input
      type="file"
      hidden
      accept={DOC_FILE_TYPES.join(',')}
      disabled={busy}
      onChange={(e) => onPick(e.currentTarget)}
    />
  );
}

export function DocCard({
  label,
  doc,
  uploading,
  busy,
  onPick,
  onApprove,
  onReject,
  onRemove,
}: {
  label: string;
  doc?: RiderDocument;
  uploading: boolean;
  busy: boolean;
  onPick?: (input: HTMLInputElement) => void;
  onApprove: () => void;
  onReject: () => void;
  onRemove?: () => void;
}) {
  const t = useT();
  return (
    <div className="doc">
      {doc?.downloadUrl ? (
        <a className="img" href={doc.downloadUrl} target="_blank" rel="noreferrer" aria-label={t('Open')}>
          <Thumb doc={doc} label={label} />
        </a>
      ) : onPick ? (
        <label className={`img drop${busy ? ' disabled' : ''}`}>
          <Icon name={uploading ? 'clock' : 'plus'} />
          <span>{t(uploading ? 'Uploading…' : 'Upload')}</span>
          <FileInput busy={busy} onPick={onPick} />
        </label>
      ) : (
        <span className="img">
          <Icon name="fileCheck" />
        </span>
      )}
      <div className="between doc-h">
        <b title={label}>{label}</b>
        <StatusBadge status={doc?.status ?? 'missing'} />
      </div>
      {doc?.status === 'rejected' && doc.reason && <div className="small muted">{doc.reason}</div>}
      {doc && (
        <div className="doc-actions">
          {doc.status === 'pending' && (
            <>
              <button type="button" className="btn btn-sm btn-soft" disabled={busy} onClick={onApprove}>
                <Icon name="check" /> {t('Approve')}
              </button>
              <button type="button" className="btn btn-sm btn-ghost-danger" disabled={busy} onClick={onReject}>
                <Icon name="close" /> {t('Reject')}
              </button>
            </>
          )}
          {onPick && (
            <label className={`btn btn-sm btn-soft${busy ? ' disabled' : ''}`}>
              <Icon name={uploading ? 'clock' : 'refresh'} /> {t(uploading ? 'Uploading…' : 'Replace')}
              <FileInput busy={busy} onPick={onPick} />
            </label>
          )}
          {onRemove && (
            <button type="button" className="btn btn-sm btn-ghost-danger" disabled={busy} onClick={onRemove}>
              <Icon name="trash" /> {t('Remove')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AddDocCard({
  uploading,
  busy,
  onPick,
}: {
  uploading: boolean;
  busy: boolean;
  onPick: (input: HTMLInputElement, name: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState('');
  return (
    <div className="doc">
      <label className={`img drop${busy ? ' disabled' : ''}`}>
        <Icon name={uploading ? 'clock' : 'plus'} />
        <span>{t(uploading ? 'Uploading…' : 'Add document')}</span>
        <FileInput
          busy={busy}
          onPick={(input) => {
            onPick(input, name.trim());
            setName('');
          }}
        />
      </label>
      <input
        className="doc-name"
        value={name}
        maxLength={80}
        placeholder={t('Document name')}
        aria-label={t('Document name')}
        disabled={busy}
        onChange={(e) => setName(e.target.value)}
      />
    </div>
  );
}
