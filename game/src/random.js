// A tiny seeded random source, so a staged screenshot scene plays out the same way
// every time it runs. Gameplay itself may use Math.random for AI jitter; anything a
// screenshot depends on goes through here.

/** Mulberry32: a small, fast seeded generator with a full 32-bit period. */
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random number in [min, max) from the given generator. */
export function randomRange(random, min, max) {
  return min + random() * (max - min);
}

/** A random integer in [min, max] from the given generator. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of `items`, picked by the given generator. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}

/** Clamp `value` into [min, max]. */
export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

/** The length of the vector (x, y). */
export function length(x, y) {
  return Math.sqrt(x * x + y * y);
}

/** Distance between two points. */
export function distance(ax, ay, bx, by) {
  return length(bx - ax, by - ay);
}
