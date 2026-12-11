import { useQuery } from '@tanstack/react-query';
import { supportChatsQuery } from '@/api/demo';
import { ticketsQuery } from '@/api/tickets';
import { sosQuery } from '@/api/safety';
import { ridesQuery } from '@/api/rides';
import { ridersQuery } from '@/api/riders';
import { useCan } from '@/auth/useCan';
import type { CountKey } from './nav';

export function useNavCounts(enabled: boolean): Record<CountKey, number> {
  const can = useCan();
  const requests = useQuery({ ...ridesQuery({ status: ['matching'] }, true), enabled: enabled && can('dispatch') });
  const pending = useQuery({ ...ridersQuery('pending'), enabled: enabled && can('applications') });
  const sos = useQuery({ ...sosQuery(), enabled: enabled && can('safety') });
  const tickets = useQuery({ ...ticketsQuery(), enabled: enabled && can('support') });
  const chats = useQuery({ ...supportChatsQuery(), enabled: enabled && can('chat') });
  return {
    requests: requests.data?.length ?? 0,
    applications: pending.data?.length ?? 0,
    sos: sos.data?.filter((s) => s.status === 'active').length ?? 0,
    tickets: tickets.data?.filter((x) => x.status === 'open').length ?? 0,
    chats: chats.data?.reduce((a, c) => a + c.unread, 0) ?? 0,
  };
}
