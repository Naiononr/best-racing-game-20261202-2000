// Synthesised sound, no audio files: an engine hum that follows the player's speed,
// countdown beeps, a lap chime and a finish fanfare. Created on the first user gesture;
// every call is safe before that (and when muted).
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 60;
      const osc2 = ctx.createOscillator();
      osc2.type = 'square';
      osc2.frequency.value = 30;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      osc.start();
      osc2.start();
      engine = { osc, osc2 };
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, when, dur, type, vol) {
    if (!ctx || muted) return;
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.16, ctx.currentTime + when);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(ctx.currentTime + when);
      o.stop(ctx.currentTime + when + dur + 0.02);
    } catch {
      // Sound is garnish: never let it break the game.
    }
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setMuted(m) {
      muted = m;
      if (engineGain && ctx) engineGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    /** speedFrac 0..1: pitch and loudness of the engine while racing. */
    engine(speedFrac, racing) {
      if (!ctx || muted || !engineGain) return;
      const target = racing ? 0.03 + speedFrac * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engine.osc.frequency.setTargetAtTime(55 + speedFrac * 165, ctx.currentTime, 0.08);
      engine.osc2.frequency.setTargetAtTime(28 + speedFrac * 82, ctx.currentTime, 0.08);
    },
    beep() {
      tone(440, 0, 0.14, 'square', 0.14);
    },
    go() {
      tone(880, 0, 0.3, 'square', 0.16);
      tone(1320, 0.05, 0.25, 'sine', 0.1);
    },
    lap() {
      tone(660, 0, 0.12, 'sine', 0.16);
      tone(990, 0.1, 0.18, 'sine', 0.14);
    },
    bump() {
      tone(90, 0, 0.12, 'triangle', 0.2);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.3, 'triangle', 0.16));
    },
  };
}
