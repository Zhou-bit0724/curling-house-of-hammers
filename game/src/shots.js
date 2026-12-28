// shots.js — deterministic screenshot scenes (?shot=cover|aim|sweep|score). Each one
// arranges a real mid-match position through the game's own state and render path:
// same stones, same HUD, same brush trail — frozen so the frame can be captured.

import { SHEET } from './config.js';
import { createStone, scoreEnd } from './physics.js';

function placeStone(game, team, x, y, angle = 0.6) {
  const stone = createStone(team, x, y);
  stone.angle = angle;
  game.stones.push(stone);
  return stone;
}

function houseCluster(game) {
  // A tense house: red shot stone on the button's shoulder, yellow biting close,
  // counters and guards of both colours around the rings.
  placeStone(game, 'yellow', 1031, 341, 0.4);
  placeStone(game, 'red', 1076, 386, 1.9);
  placeStone(game, 'red', 1098, 322, 2.6);
  placeStone(game, 'yellow', 985, 404, 1.1);
  placeStone(game, 'red', 1004, 292, 3.4);
  placeStone(game, 'yellow', 1148, 360, 0.2);
  placeStone(game, 'yellow', 876, 330, 2.2);   // centre guard
  placeStone(game, 'red', 906, 424, 1.4);      // corner guard
}

function baseMatch(game, end, redScore, yellowScore, hammer) {
  game.shotMode = true;
  game.time = 1.0;
  game.end = end;
  game.totalEnds = 4;
  game.scores = { red: redScore, yellow: yellowScore };
  game.hammer = hammer;
  game.nextHammer = hammer;
  game.endScores = [{ red: 2, yellow: 0 }, { red: 0, yellow: 1 }];
  game.stones = [];
  game.brushTrail = [];
  game.particles = [];
  game.toast = null;
}

export function applyShotScene(game, name) {
  if (name === 'cover') {
    baseMatch(game, 3, 4, 3, 'red');
    game.phase = 'title';
    game.thrown = { red: 6, yellow: 6 };
    houseCluster(game);
    // A red stone mid-slide, sweepers working, frost trail curling behind it.
    const slider = placeStone(game, 'red', 806, 452, 0.9);
    slider.vx = 268; slider.vy = -64; slider.moving = true; slider.curl = -0.7;
    game.activeStone = slider;
    game.sweepIntensity = 0.92;
    game.seedBrushTrail(300, 528, 790, 458, 140);
    game.burstIceSpray(1052, 362, 10);
  } else if (name === 'aim') {
    baseMatch(game, 2, 2, 1, 'red');
    game.phase = 'aim';
    game.shotIndex = 9;                        // red to throw, yellow holds hammer
    game.thrown = { red: 4, yellow: 5 };
    houseCluster(game);
    game.aimAngle = -0.078;
    game.curl = 0.85;
    game.power = 47;
    game.charging = true;
    game.seedBrushTrail(400, 232, 872, 318, 100);
    game.showToast('YOUR SHOT — END 2', 'Yellow is shot stone: draw around the guard', 99);
  } else if (name === 'sweep') {
    baseMatch(game, 3, 4, 3, 'yellow');
    game.phase = 'sliding';
    game.shotIndex = 12;
    game.thrown = { red: 7, yellow: 6 };
    houseCluster(game);
    const slider = placeStone(game, 'red', 918, 392, 1.2);
    slider.vx = 342; slider.vy = -38; slider.moving = true; slider.curl = -0.55;
    game.activeStone = slider;
    game.sweepIntensity = 1;
    game.seedBrushTrail(280, 508, 902, 398, 160);
    game.burstIceSpray(962, 384, 22);
    game.showToast('SWEEP! SWEEP!', 'Brushes down — carry it past the guard', 99);
  } else if (name === 'score') {
    baseMatch(game, 3, 4, 3, 'yellow');
    game.phase = 'end-summary';
    game.thrown = { red: 8, yellow: 8 };
    placeStone(game, 'red', 1038, 350, 0.5);
    placeStone(game, 'red', 1072, 398, 1.8);
    placeStone(game, 'red', 998, 402, 2.9);
    placeStone(game, 'yellow', 1120, 318, 1.2);
    placeStone(game, 'yellow', 968, 300, 0.1);
    placeStone(game, 'yellow', 876, 330, 2.2);
    placeStone(game, 'red', 906, 424, 1.4);
    const result = scoreEnd(game.stones);
    game.scores = { red: 7, yellow: 3 };
    game.endScores = [{ red: 2, yellow: 0 }, { red: 0, yellow: 1 }, { red: 3, yellow: 0 }];
    game.lastEndResult = {
      team: result.team, points: result.points,
      countingIds: result.counting.map((c) => c.stone.id),
      rankedIds: result.ranked.map((r) => r.stone.id),
    };
    game.nextHammer = 'yellow';
    game.seedBrushTrail(360, 492, 980, 404, 120);
    game.confettiBurst();
    for (const p of game.particles) { p.age = 0.7; p.y += 120; }
  }
  game.clickRegions = [];
  return game;
}

export { SHEET };
