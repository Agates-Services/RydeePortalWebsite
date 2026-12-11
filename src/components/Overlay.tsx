import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@/design/Icon';
import { useT } from '@/i18n';

function useDialog(onClose: () => void) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    el?.querySelector<HTMLElement>('input,select,textarea,button:not(.dh-close)')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab' || !el) return;
      const f = el.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex="0"]');
      const first = f[0];
      const last = f[f.length - 1];
      if (!first || !last) return;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [onClose]);
  return ref;
}

interface DrawerProps {
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  after?: ReactNode;
}

export function Drawer({ title, sub, onClose, children, footer, after }: DrawerProps) {
  const t = useT();
  const ref = useDialog(onClose);
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <aside
        className="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        ref={ref}
      >
        <div className="dh">
          <div style={{ flex: 1 }}>
            <h2>{title}</h2>
            {sub && <div className="small muted">{sub}</div>}
          </div>
          <button type="button" className="icon-btn dh-close" onClick={onClose} aria-label={t('Close')}>
            <Icon name="close" />
          </button>
        </div>
        <div className="db">{children}</div>
        {after}
        {footer && <div className="df">{footer}</div>}
      </aside>
    </>,
    document.body,
  );
}

interface ModalProps {
  title: ReactNode;
  sub?: ReactNode;
  onClose: () => void;
  children?: ReactNode;
  actions?: ReactNode;
}

export function Modal({ title, sub, onClose, children, actions }: ModalProps) {
  const ref = useDialog(onClose);
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        ref={ref as React.RefObject<HTMLDivElement>}
      >
        <h3>{title}</h3>
        {sub && <p className="sub">{sub}</p>}
        {children}
        {actions && <div className="btns">{actions}</div>}
      </div>
    </>,
    document.body,
  );
}

interface ConfirmProps {
  title: string;
  sub: string;
  ok: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({ title, sub, ok, danger, busy, onConfirm, onClose }: ConfirmProps) {
  const t = useT();
  return (
    <Modal
      title={t(title)}
      sub={t(sub)}
      onClose={onClose}
      actions={
        <>
          <button type="button" className="btn btn-soft" onClick={onClose}>
            {t('Go back')}
          </button>
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {t(ok)}
          </button>
        </>
      }
    />
  );
}
