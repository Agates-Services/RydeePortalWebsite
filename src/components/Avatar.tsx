import type { ReactNode } from 'react';
import { colorFor } from '@/lib/color';
import { initials } from '@/lib/format';

interface Person {
  name: string;
  color?: string;
}

export function Avatar({ person, size, online }: { person: Person; size?: 'sm' | 'lg'; online?: boolean }) {
  return (
    <span className={`avatar ${size ?? ''}`} style={{ background: person.color ?? colorFor(person.name) }}>
      {initials(person.name || '?')}
      {online && <i className="on" />}
    </span>
  );
}

export function Who({ person, sub, online }: { person?: Person | null; sub?: ReactNode; online?: boolean }) {
  if (!person) return <span className="muted">—</span>;
  return (
    <span className="who">
      <Avatar person={person} size="sm" online={online} />
      <span>
        <b>{person.name}</b>
        {sub !== undefined && <span>{sub}</span>}
      </span>
    </span>
  );
}
