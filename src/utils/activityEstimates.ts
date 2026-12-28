export type ActivityType =
  | 'walking'
  | 'running'
  | 'hiking'
  | 'cycling'
  | 'stair_stepper'
  | 'swimming'
  | 'physiotherapy';

export interface EstimateInput {
  type: ActivityType;
  distanceMeters: number;
  durationSeconds: number;
  weightKg?: number;
  hikingDifficulty?: 'Easy' | 'Moderate' | 'Hard';
  stairFloors?: number;
  gpsAltitudesMeters?: number[];
}

export interface ActivityEstimates {
  elevationGainMeters: number;
  caloriesKcal: number;
}

const DEFAULT_BODY_WEIGHT_KG = 105;
const METERS_PER_STAIR_FLOOR = 3;
const GPS_ASCENT_NOISE_THRESHOLD_METERS = 1.5;

export function estimateElevationGainMeters(
  gpsAltitudesMeters?: number[],
  fallbackMeters?: number | null
): number {
  const altitudes = (gpsAltitudesMeters ?? []).filter(Number.isFinite);

  if (altitudes.length > 1) {
    let gain = 0;

    for (let index = 1; index < altitudes.length; index += 1) {
      const delta = altitudes[index] - altitudes[index - 1];
      if (delta >= GPS_ASCENT_NOISE_THRESHOLD_METERS) {
        gain += delta;
      }
    }

    return Math.round(gain);
  }

  return Math.max(0, Math.round(fallbackMeters ?? 0));
}

export function estimateRouteElevationGainMeters(
  input: Pick<EstimateInput, 'type' | 'distanceMeters' | 'hikingDifficulty' | 'stairFloors'>
): number {
  const distanceMeters = Math.max(0, input.distanceMeters);

  if (input.type === 'stair_stepper') {
    return Math.max(0, Math.round((input.stairFloors ?? 0) * METERS_PER_STAIR_FLOOR));
  }

  const gradeByType: Partial<Record<ActivityType, number>> = {
    walking: 0.01,
    running: 0.01,
    cycling: 0.01,
    hiking:
      input.hikingDifficulty === 'Easy'
        ? 0.03
        : input.hikingDifficulty === 'Hard'
          ? 0.1
          : 0.06,
  };

  return Math.round(distanceMeters * (gradeByType[input.type] ?? 0));
}

function estimateMet(input: EstimateInput, speedKmh: number): number {
  if (input.type === 'running') {
    if (speedKmh >= 11) return 11;
    if (speedKmh >= 9.5) return 9.8;
    if (speedKmh >= 8) return 8.3;
    return 6;
  }

  if (input.type === 'hiking') return 5.3;
  if (input.type === 'stair_stepper') return 6.8;
  if (input.type === 'physiotherapy') return 3;

  if (input.type === 'cycling') {
    if (speedKmh >= 25.7) return 12;
    if (speedKmh >= 22.5) return 10;
    if (speedKmh >= 19.3) return 8;
    if (speedKmh >= 16) return 6.8;
    return 4;
  }

  if (input.type === 'swimming') {
    return speedKmh >= 2 ? 9.8 : 5.8;
  }

  if (speedKmh >= 7.2) return 7;
  if (speedKmh >= 6.4) return 5;
  if (speedKmh >= 5.6) return 4.3;
  if (speedKmh >= 4.8) return 3.5;
  if (speedKmh >= 4) return 3;
  if (speedKmh >= 3.2) return 2.8;
  return 2;
}

export function estimateCaloriesKcal(input: EstimateInput): number {
  const durationSeconds = Math.max(0, input.durationSeconds);
  if (durationSeconds === 0) return 0;

  const weightKg =
    input.weightKg && Number.isFinite(input.weightKg) && input.weightKg > 0
      ? input.weightKg
      : DEFAULT_BODY_WEIGHT_KG;
  const speedKmh =
    Math.max(0, input.distanceMeters) / 1000 / (durationSeconds / 3600);
  const met = estimateMet(input, speedKmh);

  return Math.round((met * 3.5 * weightKg * durationSeconds) / 12000);
}

export function estimateActivityMetrics(input: EstimateInput): ActivityEstimates {
  const routeEstimate = estimateRouteElevationGainMeters(input);

  return {
    elevationGainMeters: estimateElevationGainMeters(
      input.gpsAltitudesMeters,
      routeEstimate
    ),
    caloriesKcal: estimateCaloriesKcal(input),
  };
}
