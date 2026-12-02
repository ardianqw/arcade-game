// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by an
// autopilot, so the frame is what a short game really looks like and the same
// seed always gives the same frame. The play pilot hunts the nearest enemy and
// dodges what comes close; the end pilot is careless, so it is caught out once
// the waves speed up, as a hurried player is.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 55;
const END_LIMIT_SECONDS = 600;
const HOME_Y = FIELD.height - 120;

/** The nearest living enemy to the player, or null. */
function nearestEnemy(state) {
  let best = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    const d = Math.abs(e.x - state.player.x) + Math.abs(e.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** A careful pilot: line up under the nearest enemy, dodge what closes in. */
function goodPilot(state) {
  const player = state.player;
  let mx = 0;
  let my = 0;
  // Dodge: anything close above the ship pushes it sideways, away from it.
  for (const e of state.enemies) {
    const dx = e.x - player.x;
    const dy = player.y - e.y;
    if (Math.abs(dx) < 70 && dy > 0 && dy < 240) {
      mx = dx >= 0 ? -1 : 1;
      break;
    }
  }
  for (const b of state.enemyBullets) {
    const dx = b.x - player.x;
    const dy = player.y - b.y;
    if (Math.abs(dx) < 60 && dy > 0 && dy < 200) {
      mx = dx >= 0 ? -1 : 1;
      break;
    }
  }
  if (mx === 0) {
    const target = nearestEnemy(state);
    const wantX = target ? target.x : FIELD.width / 2;
    mx = wantX > player.x + 10 ? 1 : wantX < player.x - 10 ? -1 : 0;
  }
  my = player.y > HOME_Y + 12 ? -1 : player.y < HOME_Y - 12 ? 1 : 0;
  const target = nearestEnemy(state);
  const aim = target ? Math.atan2(target.y - player.y, target.x - player.x) : -Math.PI / 2;
  return { x: mx, y: my, aim, firing: true };
}

/** A careless pilot: drifts to the middle, fires for a while, then stops. */
function weakPilot(state) {
  const player = state.player;
  const mx = player.x > FIELD.width / 2 + 12 ? -1 : player.x < FIELD.width / 2 - 12 ? 1 : 0;
  const aim = -Math.PI / 2;
  return { x: mx, y: 0, aim, firing: state.time < 10 };
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      world.step(STEP, { x: 0, y: 0, aim: -Math.PI / 2, firing: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const pilot = name === 'end' ? weakPilot : goodPilot;
  for (let i = 0; i < limit / STEP; i += 1) {
    if (world.step(STEP, pilot(world.state), false) & EVENT_OVER) break;
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
