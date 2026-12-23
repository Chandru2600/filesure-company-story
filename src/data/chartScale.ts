export interface LinearScale {
  min: number;
  max: number;
  ticks: number[];
  step: number;
  hasNegative: boolean;
  isZeroOnly: boolean;
  isEmpty: boolean;
}

const NICE_MULTIPLIERS = [1, 1.5, 2, 2.5, 3, 4, 5, 10];

function pickNiceStep(rawStep: number): number {
  if (!Number.isFinite(rawStep) || rawStep <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  for (const m of NICE_MULTIPLIERS) {
    if (normalized <= m) return m * magnitude;
  }
  return 10 * magnitude;
}

/**
 * Computes a clean, zero-anchored linear y-axis scale with rounded tick intervals.
 * Handles empty arrays, all-zero values, negative-only series, and diverging profit/loss.
 */
export function computeLinearScale(
  values: Array<number | null | undefined>,
  targetIntervals = 4,
): LinearScale {
  const finite = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (finite.length === 0) {
    return {
      min: 0,
      max: 1,
      ticks: [0, 1],
      step: 1,
      hasNegative: false,
      isZeroOnly: false,
      isEmpty: true,
    };
  }

  const dataMin = Math.min(...finite, 0);
  const dataMax = Math.max(...finite, 0);

  if (dataMin === 0 && dataMax === 0) {
    return {
      min: 0,
      max: 100,
      ticks: [0, 50, 100],
      step: 50,
      hasNegative: false,
      isZeroOnly: true,
      isEmpty: false,
    };
  }

  const rawRange = dataMax - dataMin;
  const step = pickNiceStep(rawRange / Math.max(2, targetIntervals));

  const min = dataMin < 0 ? Math.floor(dataMin / step) * step : 0;
  const max = dataMax > 0 ? Math.ceil(dataMax / step) * step : 0;

  const ticks: number[] = [];
  const count = Math.round((max - min) / step);
  for (let i = 0; i <= count; i += 1) {
    // Round to eliminate floating-point artifacts like -0 or 30000000.000000004
    const val = Math.round((min + i * step) * 1e6) / 1e6;
    ticks.push(Object.is(val, -0) ? 0 : val);
  }

  // Ensure exact 0 baseline tick is always included when crossing or touching zero.
  if (!ticks.includes(0) && min <= 0 && max >= 0) {
    ticks.push(0);
    ticks.sort((a, b) => a - b);
  }

  return {
    min,
    max,
    ticks,
    step,
    hasNegative: min < 0,
    isZeroOnly: false,
    isEmpty: false,
  };
}

/** Maps a numeric value to its SVG y-coordinate inside [topY, topY + plotHeight]. */
export function valueToY(value: number, scale: LinearScale, topY: number, plotHeight: number): number {
  const range = scale.max - scale.min;
  if (!Number.isFinite(range) || range === 0) return topY + plotHeight;
  const ratio = (value - scale.min) / range;
  return topY + plotHeight - ratio * plotHeight;
}

/** Returns true strictly proportional linear bar geometry anchored at the zero baseline. */
export function computeBarRect(
  value: number,
  scale: LinearScale,
  topY: number,
  plotHeight: number,
): { y: number; height: number; isNegative: boolean } {
  const zeroY = valueToY(0, scale, topY, plotHeight);
  const valY = valueToY(value, scale, topY, plotHeight);
  if (value >= 0) {
    return { y: valY, height: Math.max(0, zeroY - valY), isNegative: false };
  }
  return { y: zeroY, height: Math.max(0, valY - zeroY), isNegative: true };
}
