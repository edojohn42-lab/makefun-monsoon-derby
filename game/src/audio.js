// Sound, synthesised live with WebAudio — no files, no network. A looping
// bed of filtered crowd noise that swells with the match's excitement, a
// thump for a kick, a parry's slap, the referee's whistle, and a roar when
// the ball crosses the line. The context only opens on a player's first
// click or keypress (browser policy); staged screenshots stay silent.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let master = null;
  let muted = false;

  function open() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    // The crowd: two seconds of noise through a low-pass, looped forever.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02; // brownish, like a distant stand
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 640;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.05;
    source.connect(filter).connect(crowdGain).connect(master);
    source.start();
  }

  function blip(freqFrom, freqTo, seconds, type, gain) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), t + seconds);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(amp).connect(master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function whistle(times) {
    if (!ctx) return;
    for (let i = 0; i < times; i += 1) {
      const start = ctx.currentTime + i * 0.28;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      lfo.frequency.value = 38;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(osc.frequency);
      amp.gain.setValueAtTime(0.0001, start);
      amp.gain.exponentialRampToValueAtTime(0.045, start + 0.02);
      amp.gain.setValueAtTime(0.045, start + 0.16);
      amp.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(amp).connect(master);
      osc.start(start);
      lfo.start(start);
      osc.stop(start + 0.25);
      lfo.stop(start + 0.25);
    }
  }

  return {
    /** Call from any user gesture; safe to call again. */
    unlock() {
      open();
    },
    /** The SFX toggle on the broadcast bar: silence (or restore) everything. */
    setMuted(next) {
      muted = next;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    /** Follow the crowd's mood each frame (0..1). */
    setExcitement(level) {
      if (!ctx || !crowdGain) return;
      const target = 0.035 + level * 0.13;
      crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
    },
    /** React to the events world.step returned this frame. */
    play(events) {
      if (!ctx) return;
      for (const event of events) {
        if (event.type === 'pass') blip(210, 120, 0.07, 'sine', 0.10);
        else if (event.type === 'shoot') blip(150, 55, 0.13, 'sine', 0.22);
        else if (event.type === 'kick') blip(170, 80, 0.1, 'sine', 0.14);
        else if (event.type === 'save') blip(320, 190, 0.09, 'triangle', 0.18);
        else if (event.type === 'tackle') blip(120, 70, 0.08, 'sine', 0.12);
        else if (event.type === 'whistle') whistle(event.count || 1);
        else if (event.type === 'goal') {
          blip(140, 50, 0.2, 'sine', 0.25);
          if (crowdGain) {
            const t = ctx.currentTime;
            crowdGain.gain.cancelScheduledValues(t);
            crowdGain.gain.setValueAtTime(0.34, t);
            crowdGain.gain.setTargetAtTime(0.12, t + 0.5, 1.4);
          }
        }
      }
    },
  };
}
