// random.js — a tiny seeded PRNG so ice pebble, crowd dots and screenshot scenes are
// identical on every load, while AI noise still gets its own live stream.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Gaussian-ish noise in [-1, 1] from three uniform draws (AI aim error).
export function bellNoise(rng) {
  return (rng() + rng() + rng() - 1.5) / 1.5;
}

// Deterministic scatter of points inside a rectangle: ice pebble and crowd.
export function scatterPoints(seed, count, x, y, width, height) {
  const rng = mulberry32(seed);
  const points = [];
  for (let i = 0; i < count; i++) {
    points.push({ x: x + rng() * width, y: y + rng() * height, r: 0.6 + rng() * 1.7, a: 0.05 + rng() * 0.16 });
  }
  return points;
}
