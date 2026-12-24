export const WATER_LEVEL = 0.0

/**
 * Expanded sculpted hillside island elevation:
 * - r <= 6.8: spacious twin-knoll meadow + cottage terrace rising cleanly above waterLevel = 0
 * - 6.8 < r < 8.4: smooth shoreline slope dipping beneath the lake surface
 * - r >= 8.4: gentle lakebed basin at y ~ -0.74
 */
export function getHillHeight(x: number, z: number): number {
  const ellipseR = Math.hypot(x / 7.2, z / 5.2)
  const islandMask = 1 / (1 + Math.exp((ellipseR - 1.02) * 6.0))

  const mainPeak =
    Math.exp(
      -((x + 0.15) * (x + 0.15) * 0.042 + (z + 0.9) * (z + 0.9) * 0.085),
    ) * 1.15
  const cottageTerrace =
    Math.exp(-((x + 3.8) * (x + 3.8) * 0.09 + (z + 2.1) * (z + 2.1) * 0.12)) *
    0.72
  const eastKnoll =
    Math.exp(
      -((x - 4.1) * (x - 4.1) * 0.075 + (z + 0.15) * (z + 0.15) * 0.11),
    ) * 0.76
  const westMeadow =
    Math.exp(-((x + 3.8) * (x + 3.8) * 0.085 + (z - 1.5) * (z - 1.5) * 0.12)) *
    0.42
  const microWave = Math.sin(x * 0.62) * Math.cos(z * 0.7) * 0.045

  const ridgeElevation =
    0.28 + mainPeak + cottageTerrace + eastKnoll + westMeadow + microWave
  const lakeBed = -0.74
  return lakeBed + (ridgeElevation - lakeBed) * islandMask
}
