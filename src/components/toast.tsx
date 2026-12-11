import { Icon } from '@/design/Icon';
import { useToast } from './toast-store';

export function Toaster() {
  const current = useToast((s) => s.current);
  if (!current) return null;
  return (
    <div key={current.id} className="toast" role="status">
      <Icon name={current.icon} />
      <span>{current.msg}</span>
    </div>
  );
}
