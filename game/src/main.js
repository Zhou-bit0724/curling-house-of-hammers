// main.js — boot: build the game, wire input, run the render loop, honour the
// ?shot=cover|aim|sweep|score screenshot scenes, and expose a snapshot hook.

import { HouseOfHammersGame } from './game.js';
import { Renderer } from './render.js';
import { attachInput } from './input.js';

const canvas = document.getElementById('sheet');
const game = new HouseOfHammersGame();
const renderer = new Renderer(canvas);
attachInput(game, canvas);

const shot = new URLSearchParams(window.location.search).get('shot');
if (shot) game.applyShotScene(shot);

// Test/automation hook: read-only view of match state.
window.__hammers = {
  snapshot: () => game.snapshot(),
  game,
};

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  game.update(dt);
  renderer.draw(game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
