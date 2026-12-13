/**
 * Deterministic spatial micro-perturbation pass over RGBA pixel data.
 * Perturbs visible RGB channels subtly (±2 or ±4 levels) using a multi-frequency
 * pattern seeded from `seedText` so scraped exports differ from clean originals
 * while preserving perceptual visual fidelity.
 */
export function applyAntiScrapeMicroShield(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedText: string,
  strength: 1 | 2
): void {
  let seed = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    seed ^= seedText.charCodeAt(i);
    seed = Math.imul(seed, 16777619) >>> 0;
  }

  const amplitude = strength === 2 ? 4 : 2;
  const phaseA = (seed & 0xff) * 0.025;
  const phaseB = ((seed >>> 8) & 0xff) * 0.025;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (rgba[idx + 3] < 8) continue;

      const wave =
        Math.sin(x * 0.37 + y * 0.19 + phaseA) *
        Math.cos(x * 0.13 - y * 0.41 + phaseB);
      const checker = ((x ^ y) & 1) === 0 ? 1 : -1;
      const delta = Math.round(wave * amplitude + checker * (strength === 2 ? 1 : 0));

      rgba[idx] = Math.max(0, Math.min(255, rgba[idx] + delta));
      rgba[idx + 1] = Math.max(0, Math.min(255, rgba[idx + 1] - delta));
      rgba[idx + 2] = Math.max(0, Math.min(255, rgba[idx + 2] + Math.round(delta * 0.5)));
    }
  }
}
