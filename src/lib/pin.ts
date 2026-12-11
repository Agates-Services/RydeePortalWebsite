// Same rules as rydee-backend validatePin (admin-ops): 6 digits, not all the same, not a straight run.
export function pinProblem(pin: string): string | null {
  if (!/^\d{6}$/.test(pin)) return 'Enter a 6-digit PIN.';
  if (/^(\d)\1{5}$/.test(pin)) return 'PIN cannot be all the same digit.';
  const d = [...pin].map(Number);
  const run = (step: number) => d.every((x, i) => i === 0 || x === d[i - 1]! + step);
  if (run(1) || run(-1)) return 'PIN cannot be a straight run like 123456.';
  return null;
}

export function generatePin(): string {
  for (;;) {
    const p = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, '0');
    if (!pinProblem(p)) return p;
  }
}
