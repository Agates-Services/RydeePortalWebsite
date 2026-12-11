import { DAY, MIN, NOW, person, rint, rnd } from './seed';

export interface Person {
  name: string;
  phone: string;
}

export interface TicketMsg {
  from: 'them' | 'agent' | 'sys';
  text: string;
  tm: string;
}
export interface SupportChat {
  id: string;
  who: Person;
  from: 'customer' | 'rider';
  cat: string;
  rideCode: string | null;
  unread: number;
  waiting: number;
  msgs: TicketMsg[];
}

export type PromoStatus = 'active' | 'ended' | 'scheduled';
export interface Promo {
  code: string;
  pct: number;
  cap: number;
  uses: number;
  limit: number;
  ends: string;
  status: PromoStatus;
  target: string;
  newOnly: boolean;
}

export interface Station {
  name: string;
  ready: number;
  slots: number;
}

export interface Notice {
  id: string;
  t: number;
  to: string;
  title: string;
  body: string;
  sent: number;
}

const hhmm = (ts: number) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const code = () => `R-${String(rint(1, 999)).padStart(6, '0')}`;

function seed() {
  const chats: SupportChat[] = [
    {
      id: 'CH-1',
      who: person(),
      from: 'customer',
      cat: 'ride',
      rideCode: code(),
      unread: 2,
      waiting: 3,
      msgs: [
        { from: 'sys', text: 'Chat started', tm: '' },
        { from: 'them', text: 'My rider stopped for fuel? It is an e-bike.', tm: hhmm(NOW - 7 * MIN) },
        { from: 'them', text: 'He is not moving for 5 minutes.', tm: hhmm(NOW - 4 * MIN) },
      ],
    },
    {
      id: 'CH-2',
      who: person(),
      from: 'customer',
      cat: 'payment',
      rideCode: code(),
      unread: 1,
      waiting: 7,
      msgs: [
        { from: 'sys', text: 'Chat started', tm: '' },
        { from: 'them', text: 'JazzCash payment failed but money was deducted.', tm: hhmm(NOW - 9 * MIN) },
      ],
    },
    {
      id: 'CH-3',
      who: person(),
      from: 'rider',
      cat: 'payment',
      rideCode: null,
      unread: 0,
      waiting: 0,
      msgs: [
        { from: 'sys', text: 'Chat started', tm: '' },
        { from: 'them', text: 'My earnings for yesterday look too low.', tm: hhmm(NOW - 30 * MIN) },
        { from: 'agent', text: 'Checking your rides from yesterday now.', tm: hhmm(NOW - 28 * MIN) },
      ],
    },
  ];
  const promos: Promo[] = [
    {
      code: 'RYDEE20',
      pct: 20,
      cap: 60,
      uses: 1243,
      limit: 5000,
      ends: '2026-12-31',
      status: 'active',
      target: 'All customers',
      newOnly: false,
    },
    {
      code: 'WELCOME50',
      pct: 50,
      cap: 100,
      uses: 612,
      limit: 2000,
      ends: '2027-01-31',
      status: 'active',
      target: 'New customers',
      newOnly: true,
    },
    {
      code: 'HER15',
      pct: 15,
      cap: 50,
      uses: 388,
      limit: 3000,
      ends: '2026-12-15',
      status: 'active',
      target: 'RydeE Her rides',
      newOnly: false,
    },
    {
      code: 'EID25',
      pct: 25,
      cap: 75,
      uses: 2981,
      limit: 3000,
      ends: '2026-06-20',
      status: 'ended',
      target: 'All customers',
      newOnly: false,
    },
    {
      code: 'GULBERG10',
      pct: 10,
      cap: 40,
      uses: 0,
      limit: 1000,
      ends: '2026-12-31',
      status: 'scheduled',
      target: 'Gulberg pickups',
      newOnly: false,
    },
  ];
  const stations: Station[] = [
    { name: 'Gulberg Swap', ready: 9, slots: 12 },
    { name: 'DHA Swap', ready: 4, slots: 10 },
    { name: 'Johar Town Swap', ready: 11, slots: 12 },
    { name: 'Mall Road Swap', ready: 2, slots: 8 },
    { name: 'Model Town Swap', ready: 7, slots: 10 },
  ];
  const notices: Notice[] = [
    {
      id: 'N-21',
      t: NOW - DAY,
      to: 'Riders',
      title: 'Rain alert',
      body: 'Light rain expected after 7 pm. Ride carefully and keep your phone dry.',
      sent: 212,
    },
    {
      id: 'N-20',
      t: NOW - 4 * DAY,
      to: 'Customers',
      title: 'RYDEE20 is live',
      body: '20% off your next 5 rides this week.',
      sent: 4180,
    },
    {
      id: 'N-19',
      t: NOW - 9 * DAY,
      to: 'Riders · Gulberg',
      title: 'Busy area',
      body: 'Many requests near Liberty Market this evening.',
      sent: 31,
    },
  ];
  return {
    chats,
    promos,
    stations,
    notices,
    _r: rnd(),
  };
}

export type MockDb = ReturnType<typeof seed>;

// Mutated in place by the mock APIs; lives for the browser session like the prototype.
export const db: MockDb = seed();
