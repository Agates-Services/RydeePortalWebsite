// Deterministic demo data for domains RydeeBackend does not expose yet (mirrors the prototype generator).
let SEED = 20261123;
export const rnd = () => {
  SEED = (SEED * 1664525 + 1013904223) % 4294967296;
  return SEED / 4294967296;
};
export const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
export const rint = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
export const NOW = Date.now();

export const MALE = [
  'Ahmed Raza',
  'Bilal Khan',
  'Usman Ali',
  'Hamza Siddiqui',
  'Faisal Qureshi',
  'Imran Shah',
  'Zeeshan Malik',
  'Kamran Iqbal',
  'Asad Mehmood',
  'Waqas Ahmed',
  'Danish Hussain',
  'Owais Sheikh',
];
export const FEMALE = [
  'Ayesha Noor',
  'Sana Tariq',
  'Hira Aslam',
  'Mahnoor Ali',
  'Fatima Zahra',
  'Zainab Khan',
  'Maryam Saleem',
  'Iqra Yousuf',
];
export const PLACES = [
  'Liberty Market',
  'Emporium Mall',
  'Packages Mall',
  'Mall Road',
  'Gulberg Main Boulevard',
  'Model Town Park',
  'DHA Phase 5',
  'Johar Town',
  'Anarkali Bazaar',
  'Allama Iqbal Airport',
  'Fortress Stadium',
  'Badshahi Mosque',
];

export const phone = () => `03${rint(0, 4)}${rint(0, 9)}${rint(1000000, 9999999)}`;
export const person = () => {
  const f = rnd() < 0.35;
  return { name: f ? pick(FEMALE) : pick(MALE), phone: phone() };
};

export const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));

export const mocksEnabled = import.meta.env.VITE_ENABLE_MOCKS !== 'false';
