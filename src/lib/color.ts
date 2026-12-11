const PALETTE = ['#00A499', '#6C5CE7', '#E07B2C', '#2F7BFF', '#E5484D', '#0F8A6E', '#B5487A', '#3F6B64'];

export function colorFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}
