// Decorative stylised city from the prototype (login art and placeholders). Static markup only.
const W = 390;
const H = 844;
const GX = [30, 100, 200, 290, 360];
const GY = [120, 210, 330, 400, 470, 560, 650, 740];
const AREAS: [string, number, number][] = [
  ['Gulberg', 70, 62],
  ['Model Town', 245, 48],
  ['Johar Town', 330, 250],
  ['Mall Road', 60, 300],
  ['Garden Town', 250, 375],
  ['Cantt', 355, 610],
  ['DHA', 95, 700],
  ['Bahria', 290, 790],
];

function build() {
  let blocks = '';
  for (let i = 0; i < GY.length - 1; i++)
    for (let j = 0; j < GX.length - 1; j++) {
      const x = GX[j]! + 7;
      const y = GY[i]! + 7;
      const w = GX[j + 1]! - GX[j]! - 14;
      const h = GY[i + 1]! - GY[i]! - 14;
      blocks += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="var(--map-block)"/>`;
      if ((i * 3 + j) % 4 === 1)
        blocks += `<rect x="${x + w * 0.18}" y="${y + h * 0.2}" width="${w * 0.28}" height="${h * 0.22}" rx="3" fill="var(--map-land)" opacity=".7"/><rect x="${x + w * 0.55}" y="${y + h * 0.5}" width="${w * 0.3}" height="${h * 0.3}" rx="3" fill="var(--map-land)" opacity=".7"/>`;
    }
  const parks = `<rect x="108" y="218" width="84" height="104" rx="14" fill="var(--map-park)"/><circle cx="150" cy="270" r="14" fill="var(--map-water)" opacity=".8"/><rect x="298" y="408" width="54" height="54" rx="12" fill="var(--map-park)"/><rect x="38" y="568" width="54" height="74" rx="12" fill="var(--map-park)"/><rect x="208" y="128" width="74" height="74" rx="12" fill="var(--map-park)"/>`;
  const water = `<path d="M0 655 C60 660 110 700 150 745 C185 785 230 820 270 844 L0 844Z" fill="var(--map-water)"/>`;
  let roads = '';
  let cases = '';
  const road = (d: string, cw: number, rw: number, c: string, r: string) => {
    cases += `<path d="${d}" stroke="var(${c})" stroke-width="${cw}" fill="none" stroke-linecap="round"/>`;
    roads += `<path d="${d}" stroke="var(${r})" stroke-width="${rw}" fill="none" stroke-linecap="round"/>`;
  };
  GX.forEach((x) => road(`M${x} 0V${H}`, 11, 8, '--map-road-case', '--map-road'));
  GY.forEach((y) => road(`M0 ${y}H${W}`, 11, 8, '--map-road-case', '--map-road'));
  ['M-10 300 L400 85', `M200 0V${H}`, 'M0 400H390'].forEach((d) => road(d, 16, 12, '--map-major-case', '--map-major'));
  const labels = AREAS.map(
    ([n, x, y]) =>
      `<text x="${x}" y="${y}" text-anchor="middle" font-size="11" font-weight="700" letter-spacing=".6" fill="var(--map-label)" style="text-transform:uppercase" paint-order="stroke" stroke="var(--map-land)" stroke-width="3">${n}</text>`,
  ).join('');
  return `<rect width="${W}" height="${H}" fill="var(--map-land)"/>${water}${blocks}${parks}${cases}${roads}${labels}`;
}

const MARKUP = build();

export function CityArt() {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: MARKUP }}
    />
  );
}
