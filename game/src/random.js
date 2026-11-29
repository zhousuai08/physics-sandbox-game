// Wreckwright — a tiny seeded RNG (mulberry32) so a screenshot scene staged
// from a seed always plays out the same way, and a challenge's scatter of
// debris never changes between two runs of the same seed.
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An integer in [min, max] from `random`. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one item of `items` from `random`. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
