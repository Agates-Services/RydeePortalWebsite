import { Icon } from '@/design/Icon';
import type { IconName } from '@/design/icons';
import { useT } from '@/i18n';

export function Empty({ text = 'Nothing found', icon = 'search' }: { text?: string; icon?: IconName }) {
  const t = useT();
  return (
    <div className="empty">
      <Icon name={icon} />
      <div>{t(text)}</div>
    </div>
  );
}
