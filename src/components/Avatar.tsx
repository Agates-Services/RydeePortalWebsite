import { useState, type ReactNode } from 'react';
import { colorFor } from '@/lib/color';
import { initials } from '@/lib/format';

interface Person {
  name: string;
  color?: string;
  photoUrl?: string | null;
}

export function Avatar({ person, size, online }: { person: Person; size?: 'sm' | 'lg'; online?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = person.photoUrl && person.photoUrl !== failed ? person.photoUrl : null;
  return (
    <span className={`avatar ${size ?? ''}`} style={{ background: person.color ?? colorFor(person.name) }}>
      {url ? <img src={url} alt="" loading="lazy" onError={() => setFailed(url)} /> : initials(person.name || '?')}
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
