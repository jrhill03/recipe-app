// Stands in for the photo until there is one: a plate whose food is picked from
// the recipe's id, so each recipe keeps its own look.
const FOODS = [
  { base: "#d4311a", bits: ["#f3a712", "#3f8f4f", "#fff3d6"] },
  { base: "#f0b429", bits: ["#d4311a", "#3f8f4f", "#8a4b1f"] },
  { base: "#f4e3bd", bits: ["#3f8f4f", "#d4311a", "#c98a2b"] },
  { base: "#8a4b1f", bits: ["#f4e3bd", "#3f8f4f", "#f3a712"] },
  { base: "#5a9e4b", bits: ["#fff3d6", "#d4311a", "#f3a712"] },
];

export function Dish({ seed }: { seed: string }) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  const next = (n: number) => {
    h = (Math.imul(h, 1103515245) + 12345) >>> 0;
    return (h >>> 8) % n;
  };
  const food = FOODS[next(FOODS.length)];
  const bits = Array.from({ length: 13 }, (_, i) => {
    const angle = i * 2.4 + next(10) / 10;
    const r = 8.2 * Math.sqrt(i + 0.4);
    return { x: 100 + Math.cos(angle) * r, y: 98 + Math.sin(angle) * r, turn: next(180), color: food.bits[i % 3], shape: (i + next(2)) % 3 };
  });
  return (
    <svg className="dish" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path fill="var(--dish-ground)" d="M-200-200h600v600h-600z" />
      <circle cx="106" cy="108" r="76" fill="var(--dish-shadow)" />
      <circle cx="100" cy="100" r="76" fill="#fff" />
      <circle cx="100" cy="100" r="71" fill="none" stroke="#1746a2" strokeWidth="3" />
      <circle cx="100" cy="100" r="52" fill="#e4e8f0" />
      <circle cx="100" cy="98" r="43" fill={food.base} />
      {bits.map((b, i) => (
        <g key={i} transform={`translate(${b.x} ${b.y}) rotate(${b.turn})`} fill={b.color}>
          {b.shape === 0 && <path d="M-9 0Q0-9 9 0 0 9-9 0z" />}
          {b.shape === 1 && <rect x="-7" y="-4" width="14" height="8" rx="3" />}
          {b.shape === 2 && <circle r="5" />}
        </g>
      ))}
    </svg>
  );
}
