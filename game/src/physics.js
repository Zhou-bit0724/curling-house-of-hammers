// physics.js — the granite-and-ice simulation: friction, curl that grows as the stone
// slows, elastic stone-on-stone collisions, hog/back/side removal, the aim-preview
// path (same integrator, no collisions) and end scoring by closest stones.

import { SHEET, PHYSICS, clamp, distance } from './config.js';

let nextStoneId = 1;

export function createStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    angle: 0, spin: 0, curl: 0, inPlay: true, moving: false,
    touchedStone: false, delivered: false, trail: [],
  };
}

export function launchStone(stone, angle, speed, curl) {
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.curl = clamp(curl, -1, 1);
  stone.spin = stone.curl * 2.4;           // handle rotation, radians per second
  stone.angle = angle;
  stone.moving = true;
  stone.delivered = true;
}

export const stoneSpeed = (stone) => Math.hypot(stone.vx, stone.vy);
export const distanceToButton = (stone) => distance(stone.x, stone.y, SHEET.teeX, SHEET.centerY);
export const isInHouse = (stone) =>
  stone.inPlay && distanceToButton(stone) <= SHEET.houseRadius + SHEET.stoneRadius;

// One integration step for a single stone. Curl is a lateral acceleration whose bite
// grows as speed falls (real stones curl late); sweeping cuts both friction and curl.
export function stepStone(stone, dt, sweepIntensity = 0) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) { stone.moving = false; return; }
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const friction = PHYSICS.friction + (PHYSICS.sweptFriction - PHYSICS.friction) * sweepIntensity;
  const curlBite = clamp(1.18 - speed / 430, 0.12, 1);
  const curlAccel = stone.curl * PHYSICS.curlAccel * curlBite *
    (1 - (1 - PHYSICS.sweptCurlFactor) * sweepIntensity);
  // Perpendicular to travel; positive curl bends the stone to its right (down-sheet).
  stone.vx += (-uy * curlAccel - ux * friction) * dt;
  stone.vy += (ux * curlAccel - uy * friction) * dt;
  const newSpeed = stoneSpeed(stone);
  if (newSpeed <= PHYSICS.stopSpeed || (stone.vx * ux + stone.vy * uy) <= 0) {
    stone.vx = 0; stone.vy = 0; stone.moving = false;
  } else {
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * clamp(newSpeed / 300, 0.25, 1);
    stone.moving = true;
  }
}

// Elastic collision between equal-mass stones: exchange the normal velocity
// components (scaled by restitution), keep the tangential parts, separate overlap.
export function collideStones(a, b, events) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = SHEET.stoneRadius * 2;
  if (dist === 0 || dist >= minDist) return;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const aNormal = a.vx * nx + a.vy * ny;
  const bNormal = b.vx * nx + b.vy * ny;
  const closing = aNormal - bNormal;
  if (closing <= 0) return;
  const impulse = closing * PHYSICS.restitution;
  a.vx -= impulse * nx; a.vy -= impulse * ny;
  b.vx += impulse * nx; b.vy += impulse * ny;
  a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
  b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
  if (!a.moving) { a.vx = 0; a.vy = 0; }
  if (!b.moving) { b.vx = 0; b.vy = 0; }
  a.touchedStone = true; b.touchedStone = true;
  // The struck stone inherits a whisper of the shooter's rotation.
  b.curl = clamp(b.curl + a.curl * 0.25, -1, 1);
  b.spin = b.curl * 2.4;
  events.push({ type: 'collision', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, impact: closing, a, b });
}

// Advance every stone with substeps so a 625 px/s takeout cannot tunnel through a
// guard. `sweepingId` gets the swept-ice treatment. Returns collision/out events.
export function stepPhysics(stones, dt, sweepingId = null, sweepIntensity = 0) {
  const events = [];
  const substeps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / substeps;
  for (let s = 0; s < substeps; s++) {
    for (const stone of stones) {
      if (!stone.inPlay || !stone.moving) continue;
      stepStone(stone, h, stone.id === sweepingId ? sweepIntensity : 0);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        const a = stones[i], b = stones[j];
        if (a.inPlay && b.inPlay && (a.moving || b.moving)) collideStones(a, b, events);
      }
    }
    for (const stone of stones) {
      if (!stone.inPlay) continue;
      const outBack = stone.x - SHEET.stoneRadius > SHEET.backX;
      const outSide = stone.y < SHEET.y - 6 || stone.y > SHEET.y + SHEET.height + 6;
      const outFront = stone.x + SHEET.stoneRadius < SHEET.x;
      if (outBack || outSide || outFront) {
        stone.inPlay = false; stone.moving = false; stone.vx = 0; stone.vy = 0;
        events.push({ type: 'out', stone });
      }
    }
  }
  return events;
}

export const anyStoneMoving = (stones) => stones.some((s) => s.inPlay && s.moving);

// The dotted preview arc: run the exact integrator on a ghost stone from the hack.
export function simulatePath(angle, speed, curl, sweepIntensity = 0) {
  const ghost = createStone('red', SHEET.hackX, SHEET.centerY);
  launchStone(ghost, angle, speed, curl);
  const points = [{ x: ghost.x, y: ghost.y }];
  let t = 0;
  while (ghost.moving && t < 9) {
    stepStone(ghost, 1 / 120, sweepIntensity);
    t += 1 / 120;
    if (points.length === 0 || distance(ghost.x, ghost.y, points[points.length - 1].x, points[points.length - 1].y) > 26) {
      points.push({ x: ghost.x, y: ghost.y });
    }
    if (ghost.x > SHEET.backX + 40 || ghost.y < SHEET.y || ghost.y > SHEET.y + SHEET.height) break;
  }
  return { points, endX: ghost.x, endY: ghost.y, seconds: t };
}

// Scoring: the team owning the closest stone scores one per stone closer than the
// opponent's best. Returns the ranked house stones and which of them count.
export function scoreEnd(stones) {
  const ranked = stones
    .filter(isInHouse)
    .map((stone) => ({ stone, dist: distanceToButton(stone) }))
    .sort((a, b) => a.dist - b.dist);
  if (ranked.length === 0) return { team: null, points: 0, ranked, counting: [] };
  const winner = ranked[0].stone.team;
  const counting = [];
  for (const entry of ranked) {
    if (entry.stone.team !== winner) break;
    counting.push(entry);
  }
  return { team: winner, points: counting.length, ranked, counting };
}

// Who is "shot stone" right now (closest in the house), or null on an empty house.
export function shotStone(stones) {
  const { ranked } = scoreEnd(stones);
  return ranked.length ? ranked[0].stone : null;
}
