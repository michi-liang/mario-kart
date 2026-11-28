// Levels are combined across the three parts. Drivers share level 10.
export const statLabels = {
  speed: 'Top speed', acceleration: 'Acceleration', weight: 'Weight',
  handling: 'Handling', traction: 'Off-road grip', turbo: 'Mini-turbo', glide: 'Airspeed', lift: 'Glide lift',
};

export const kartParts = {
  body: [
    { id: 'sprint', name: 'Sprint', detail: 'Balanced open-wheel kart', scale: [1, 1, 1], wheelbase: 1, stance: 1, stats: {} },
    { id: 'arrow', name: 'Arrow', detail: 'Low, long straight-line racer', scale: [0.83, 0.76, 1.16], wheelbase: 1.13, stance: 0.94,
      stats: { speed: 4, acceleration: -3, weight: 1, handling: -3, traction: -2, turbo: -4 } },
    { id: 'trail', name: 'Trail Buggy', detail: 'Wide off-road buggy with a roll cage', scale: [1.13, 1.19, 0.97], wheelbase: 1, stance: 1.12,
      stats: { speed: -1, acceleration: -1, weight: 4, handling: -1, traction: 4 } },
    { id: 'zip', name: 'Zip', detail: 'Short, light kart for tight turns', scale: [0.94, 0.97, 0.83], wheelbase: 0.87, stance: 0.94,
      stats: { speed: -3, acceleration: 3, weight: -3, handling: 4, turbo: 4 } },
  ],
  wheels: [
    { id: 'street', name: 'Street', detail: 'Balanced road tires', radius: 1, width: 1, rim: null, stats: {} },
    { id: 'slick', name: 'Slicks', detail: 'Wide racing tires with bronze rims', radius: 0.93, width: 1.34, rim: '#ffc475',
      stats: { speed: 2, acceleration: -1, weight: 1, handling: -1, traction: -3, turbo: -1 } },
    { id: 'roller', name: 'Rollers', detail: 'Small tires with white rims', radius: 0.78, width: 0.79, rim: '#ebf8ff',
      stats: { speed: -2, acceleration: 2, weight: -2, handling: 2, turbo: 2 } },
    { id: 'tread', name: 'All-Terrains', detail: 'Tall, chunky tires with graphite rims', radius: 1.19, width: 1.18, rim: '#667d97',
      stats: { speed: -1, acceleration: -1, weight: 2, traction: 4 } },
  ],
  glider: [
    { id: 'kite', name: 'Sky Kite', detail: 'Balanced swept wing', stats: {} },
    { id: 'dart', name: 'Dart Wing', detail: 'Narrow wing built for fast dives',
      stats: { speed: 1, acceleration: -1, weight: 1, glide: 6, lift: -1 } },
    { id: 'sail', name: 'Cloud Sail', detail: 'Wide canopy that holds lift',
      stats: { acceleration: 1, weight: -1, turbo: 1, glide: -4, lift: 5 } },
  ],
};

export const partLabels = { body: 'Kart body', wheels: 'Wheels', glider: 'Glider' };
export const defaultBuild = Object.freeze(Object.fromEntries(
  Object.entries(kartParts).map(([slot, choices]) => [slot, choices[0].id]),
));

export function buildParts(build = defaultBuild) {
  return Object.fromEntries(Object.entries(kartParts).map(([slot, choices]) =>
    [slot, choices.find(part => part.id === build?.[slot]) ?? choices[0]]));
}

export function buildLevels(parts) {
  const stats = Object.fromEntries(Object.keys(statLabels).map(key => [key, 10]));
  for (const part of Object.values(parts)) {
    for (const [key, offset] of Object.entries(part.stats)) stats[key] += offset;
  }
  return stats;
}

export const statRanges = Object.fromEntries(Object.keys(statLabels).map(key => [
  key, Object.values(kartParts).reduce(([min, max], parts) => {
    const deltas = parts.map(part => part.stats[key] ?? 0);
    return [min + Math.min(...deltas), max + Math.max(...deltas)];
  }, [10, 10]),
]));

// Translate 150cc reference coefficients into the game's meters and seconds.
// https://www.mariowiki.com/Mario_Kart_8_Deluxe_in-game_statistics
export function buildStats(parts) {
  const level = buildLevels(parts);
  const handling = level.handling - 10;
  const extraHandling = Math.max(0, Math.min(5, handling));
  const steeringDelta = (Math.min(0, handling) * 0.0005 + extraHandling * 0.0004 +
    Math.max(0, handling - 5) * 0.0003) / 0.011;
  const turbo = level.turbo;
  const charge = turbo <= 14 ? 296 - 4 * turbo : turbo <= 16 ? 310 - 5 * turbo : 342 - 7 * turbo;
  return {
    speed: (7.75 + (level.speed - 10) * 0.025) / 7.75,
    acceleration: (0.005 + 0.0005 * level.acceleration) * 60 * 1.2,
    accelerationLimit: (0.03 + 0.005 * level.acceleration) * 60 * (27 / 7.75),
    weight: Math.exp((level.weight - 10) * 0.085),
    handling: 1 + steeringDelta,
    driftHandling: (0.019 + Math.min(0, handling) * 0.0005 + Math.max(0, handling) * 0.0003) / 0.019,
    traction: 1 + (level.traction - 10) * 0.012,
    turboThresholds: [charge, 2 * charge + 30, 3 * charge + 60],
    turboSeconds: [(20 + turbo) / 60, (70 + 2 * turbo) / 60, (120 + 3 * turbo) / 60],
    turboSpeed: 1.05 + turbo * 0.005,
    glide: (8.05 + (level.glide - 10) * 0.045) / 8.05,
    lift: 1 + (level.lift - 10) * 0.04,
  };
}

export function steeringRate(speed, topSpeed, stats, drifting, airborne, grip) {
  const ratio = Math.abs(speed) / topSpeed;
  if (airborne) return Math.sign(speed) * Math.min(1, ratio * 2) * 0.94 * stats.handling;
  if (drifting) return Math.sign(speed) * Math.min(1, ratio / 0.65) * 2.05 * stats.driftHandling * grip;
  const lowSpeed = Math.min(1, ratio / 0.46);
  const highSpeed = Math.min(1.24, Math.max(0, (ratio - 0.58) / 0.42));
  const stability = 0.25 + (1 - stats.handling) * 0.24;
  return Math.sign(speed) * 2.02 * lowSpeed * (1 - stability * highSpeed) * stats.handling * grip;
}

export function cornerSpeedFactor(steering, handling) {
  return 1 - (0.13 + 0.10 * (1 - handling)) * steering ** 2;
}

export function engineAcceleration(speed, target, stats) {
  return Math.min(stats.accelerationLimit,
    Math.max(0, target - speed) * stats.acceleration);
}
