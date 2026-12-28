// ai.js — the yellow skip's brain. It reads the house (who is shot, where the guards
// sit, stones remaining, hammer), calls a shot — draw, guard, freeze or takeout —
// then searches angle/power/curl against the real physics integrator to find the
// delivery that lands there, before difficulty noise is sprinkled on top.

import { SHEET, DIFFICULTIES, clamp, distance, speedToReach } from './config.js';
import { simulatePath, scoreEnd, distanceToButton, isInHouse } from './physics.js';
import { bellNoise } from './random.js';

// Search deliveries whose simulated rest position is closest to (targetX, targetY).
// `speedHint` centres the power search; curl options cover both handle directions.
function searchDelivery(targetX, targetY, speedHint, curls = [-0.8, -0.45, 0, 0.45, 0.8]) {
  const baseAngle = Math.atan2(targetY - SHEET.centerY, targetX - SHEET.hackX);
  let best = null;
  for (const curl of curls) {
    for (let da = -0.055; da <= 0.055; da += 0.0055) {
      for (let ds = -46; ds <= 46; ds += 9.2) {
        const angle = baseAngle + da;
        const speed = speedHint + ds;
        const path = simulatePath(angle, speed, curl);
        const err = distance(path.endX, path.endY, targetX, targetY);
        if (!best || err < best.err) best = { angle, speed, curl, err, endX: path.endX, endY: path.endY };
      }
    }
  }
  return best;
}

// A takeout is aimed through the target stone's centre at peeling weight; the search
// instead minimises how centrally the ghost path passes through the target.
function searchTakeout(target) {
  const baseAngle = Math.atan2(target.y - SHEET.centerY, target.x - SHEET.hackX);
  let best = null;
  for (const curl of [-0.5, -0.25, 0, 0.25, 0.5]) {
    for (let da = -0.04; da <= 0.04; da += 0.004) {
      const speed = 545;
      const path = simulatePath(baseAngle + da, speed, curl);
      let closest = Infinity;
      for (const p of path.points) closest = Math.min(closest, distance(p.x, p.y, target.x, target.y));
      if (!best || closest < best.err) best = { angle: baseAngle + da, speed, curl, err: closest };
    }
  }
  return best;
}

export function chooseAiShot(state, rng) {
  const diff = DIFFICULTIES[state.difficulty] || DIFFICULTIES.pro;
  const stones = state.stones.filter((s) => s.inPlay);
  const { ranked, team: shotTeam } = scoreEnd(stones);
  const shot = ranked.length ? ranked[0].stone : null;
  const aiStonesLeft = 8 - state.thrown.yellow;
  const playerStonesLeft = 8 - state.thrown.red;
  const aiHasHammer = state.hammer === 'yellow';
  const guards = stones.filter((s) => s.x > SHEET.farHogX && s.x < SHEET.teeX - SHEET.houseRadius && Math.abs(s.y - SHEET.centerY) < 95);
  const houseStones = stones.filter(isInHouse);

  let plan = null;
  const roll = rng();

  if (shot && shot.team === 'red' && roll < diff.takeoutBias) {
    // Opponent is shot: peel it out, especially late in the end or with hammer pressure.
    const hit = searchTakeout(shot);
    plan = { ...hit, type: 'takeout', label: 'AI calls the takeout' };
  } else if (shot && shot.team === 'yellow' && guards.length === 0 && aiStonesLeft >= 3 && roll < 0.75) {
    // Sitting shot with no cover: throw a centre guard in front of the house.
    const gx = SHEET.teeX - SHEET.houseRadius - 78;
    const gy = SHEET.centerY + (shot.y > SHEET.centerY ? -34 : 34);
    const found = searchDelivery(gx, gy, speedToReach(gx - SHEET.hackX));
    plan = { ...found, type: 'guard', label: 'AI guards the house' };
  } else if (shot && shot.team === 'yellow' && houseStones.length >= 2 && roll < 0.5) {
    // Already counting two: add a third counter on the open side of the button.
    const side = shot.y > SHEET.centerY ? -1 : 1;
    const tx = SHEET.teeX + 26, ty = SHEET.centerY + side * 62;
    const found = searchDelivery(tx, ty, speedToReach(distance(SHEET.hackX, SHEET.centerY, tx, ty)));
    plan = { ...found, type: 'draw', label: 'AI draws for another counter' };
  } else if (shot && shot.team === 'red' && aiStonesLeft === 1 && !aiHasHammer) {
    // Last stone without hammer, opponent shot: freeze onto it to steal the point.
    const tx = shot.x - SHEET.stoneRadius * 2 - 2, ty = shot.y;
    const found = searchDelivery(tx, ty, speedToReach(distance(SHEET.hackX, SHEET.centerY, tx, ty)) + 12);
    plan = { ...found, type: 'freeze', label: 'AI freezes on shot stone' };
  } else {
    // Default: draw to the button, nudged to the side away from traffic.
    const traffic = houseStones.reduce((sum, s) => sum + (s.y - SHEET.centerY), 0);
    const offsetY = clamp(-traffic * 0.35, -46, 46) + (rng() - 0.5) * 22;
    const tx = SHEET.teeX + (rng() - 0.5) * 30, ty = SHEET.centerY + offsetY;
    const found = searchDelivery(tx, ty, speedToReach(distance(SHEET.hackX, SHEET.centerY, tx, ty)));
    plan = { ...found, type: 'draw', label: playerStonesLeft === 0 ? 'AI draws with the hammer' : 'AI draws to the button' };
  }

  // Difficulty noise: the champion's hand barely trembles, the club skip's does.
  plan.angle += bellNoise(rng) * diff.angleNoise;
  plan.speed *= 1 + bellNoise(rng) * diff.powerNoise;
  plan.speed = clamp(plan.speed, 215, 620);
  plan.sweep = rng() < diff.sweepSkill;
  return plan;
}
