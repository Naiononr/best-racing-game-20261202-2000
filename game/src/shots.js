// The screenshot scenes behind ?shot=start|play|play2|finish. Each one plays the real
// rules forward from a fresh world for a fixed time, with the player on autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same frame.
import { STEP } from './config.js';
import { PHASE_RACING } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const IDLE = { steer: 0, throttle: false, brake: false };
const START_SECONDS = 7;
const PLAY_SECONDS = 16;
const PLAY2_SECONDS = 34;
const FINISH_LIMIT_SECONDS = 300;

/** Jump a fresh race straight to green lights: no countdown in a staged scene. */
function greenLights(world) {
  world.state.phase = PHASE_RACING;
  world.state.countdown = 0;
  world.state.raceTime = 0;
  for (const car of world.state.cars) car.lapStart = 0;
}

/**
 * Set `world` to the named scene (start, play, play2 or finish; any other name is start)
 * and return the screen to draw over it and the best race time to show, in ms.
 */
export function stageShot(name, world) {
  world.state.autoDrive = true;
  if (name !== 'play' && name !== 'play2' && name !== 'finish') {
    world.reset(true);
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, IDLE);
    return { screen: SCREEN_TITLE, bestMs: 0 };
  }
  world.reset(false);
  greenLights(world);
  const limit = name === 'finish' ? FINISH_LIMIT_SECONDS : name === 'play2' ? PLAY2_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    world.step(STEP, IDLE);
    if (name === 'finish' && world.state.phase === 'finished') break;
  }
  const p = world.player();
  if (name === 'finish') {
    return { screen: SCREEN_OVER, bestMs: p.finishTime !== null ? Math.round(p.finishTime * 1000) : 0 };
  }
  return { screen: SCREEN_PLAY, bestMs: 0 };
}
