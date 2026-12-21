// Procedural WebAudio: engine hum tied to throttle, ring chime,
// landing fanfare and a soft splash. No audio files, no network.
export function createAudio() {
  let ctx = null, engine = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ctx.destination);
    engine.start();
    return true;
  }

  function tone(freq, at, dur, type = 'sine', vol = 0.16) {
    if (!ctx || muted) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, ctx.currentTime + at);
    g.gain.linearRampToValueAtTime(vol, ctx.currentTime + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + at);
    o.stop(ctx.currentTime + at + dur + 0.05);
  }

  return {
    start() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    update(throttle, flying) {
      if (!ctx || !engine) return;
      const target = muted || !flying ? 0 : 0.028 + throttle * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.12);
      engine.frequency.setTargetAtTime(58 + throttle * 92, ctx.currentTime, 0.1);
    },
    ring(combo) {
      const base = 660 * Math.pow(1.059, Math.min(combo, 8));
      tone(base, 0, 0.35, 'sine', 0.18);
      tone(base * 1.5, 0.07, 0.4, 'sine', 0.14);
    },
    landed() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.55, 'triangle', 0.18)); },
    crashed() { tone(140, 0, 0.7, 'sawtooth', 0.12); tone(82, 0.1, 0.9, 'sine', 0.2); },
  };
}
