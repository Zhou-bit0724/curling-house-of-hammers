// config.js — every constant the championship sheet is built from: view size, sheet
// geometry (hack, hog lines, tee, house), team colours, difficulty tuning and the
// physics numbers shared by the live simulation, the aim preview and the AI search.

export const VIEW = { width: 1280, height: 720 };

// The sheet is drawn top-down, delivery hack on the left, house on the right, so the
// full 1280x720 frame is ice. Distances are pixels but keep real curling proportions:
// a 12-foot house against an 11.5-inch stone, hog line well short of the house.
export const SHEET = {
  x: 24, y: 96, width: 1232, height: 528,          // ice rectangle
  centerY: 360,                                     // centre line height
  hackX: 118,                                       // delivery hack
  nearHogX: 318,                                    // near hog line (release zone end)
  farHogX: 806,                                     // far hog line (must cross, untouched)
  teeX: 1046,                                       // tee = centre of the house
  backX: 1218,                                      // back line (fully past = out)
  houseRadius: 146,                                 // 12-foot ring
  stoneRadius: 15,
};

export const TEAMS = {
  red: {
    id: 'red', name: 'RED', label: 'RED — YOU',
    stone: '#d7263d', stoneDark: '#8f1224', stoneLight: '#ff7a8a',
    handle: '#ffd9de', accent: '#ff4757', ink: '#ffffff',
  },
  yellow: {
    id: 'yellow', name: 'YELLOW', label: 'YELLOW — AI',
    stone: '#f4b41a', stoneDark: '#a87408', stoneLight: '#ffe08a',
    handle: '#fff3cf', accent: '#ffc93c', ink: '#3a2a00',
  },
};

export const otherTeam = (team) => (team === 'red' ? 'yellow' : 'red');

// AI skill: aim/power noise (radians / fraction), how eagerly it calls takeouts,
// and how reliably its sweepers rescue a light stone.
export const DIFFICULTIES = {
  club:     { id: 'club',     name: 'CLUB',     angleNoise: 0.016, powerNoise: 0.045, takeoutBias: 0.45, sweepSkill: 0.35 },
  pro:      { id: 'pro',      name: 'PRO',      angleNoise: 0.008, powerNoise: 0.024, takeoutBias: 0.7,  sweepSkill: 0.65 },
  champion: { id: 'champion', name: 'CHAMPION', angleNoise: 0.0035, powerNoise: 0.011, takeoutBias: 0.88, sweepSkill: 0.9 },
};

export const PHYSICS = {
  friction: 88,            // px/s^2 deceleration on unswept pebbled ice
  sweptFriction: 72,       // hard sweeping melts a film of water: stone runs farther
  curlAccel: 40,           // max lateral acceleration from handle rotation
  sweptCurlFactor: 0.38,   // sweeping also straightens the line
  restitution: 0.93,       // granite-on-granite elasticity
  stopSpeed: 4,           // below this a stone is at rest
  minSpeed: 205,           // delivery speed at 0% power
  maxSpeed: 625,           // delivery speed at 100% power (a peeling takeout)
};

export const STONES_PER_END = 8;
export const END_CHOICES = [2, 4, 6];

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const speedForPower = (power) =>
  PHYSICS.minSpeed + (clamp(power, 0, 100) / 100) * (PHYSICS.maxSpeed - PHYSICS.minSpeed);
export const powerForSpeed = (speed) =>
  clamp(((speed - PHYSICS.minSpeed) / (PHYSICS.maxSpeed - PHYSICS.minSpeed)) * 100, 0, 100);
// Speed that coasts exactly `dist` pixels against plain friction (the draw-weight rule).
export const speedToReach = (dist, friction = PHYSICS.friction) => Math.sqrt(2 * friction * Math.max(0, dist));
