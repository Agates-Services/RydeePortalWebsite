export interface Series {
  name: string;
  color: string;
  data: number[];
  fill?: boolean;
}

export const W = 640;
export const L = 44;
export const R = 12;
export const T = 14;
export const B = 28;

export const short = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
