// BECAK BLITZ — bunyi-bunyian sintetis WebAudio (tanpa file suara).
// Klakson dua nada, ding koin, tabrakan, fanfare naik rute, dan dengung
// mesin becak (putt-putt) yang mengikuti kecepatan. Semua dibuat dari
// osilator + noise buffer, jadi game tetap tanpa network.
export function createAudio() {
  let ctx = null;
  let muted = false;
  let engineNodes = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime + when;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, lowpass = 1200) {
    const c = ensure();
    if (!c || muted) return;
    const t0 = c.currentTime;
    const len = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t0);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (muted) this.stopEngine(); },
    isMuted() { return muted; },
    coin() { tone(1318, 0.09, 'sine', 0.16); tone(1760, 0.14, 'sine', 0.14, 0.07); },
    passenger() { tone(523, 0.12, 'triangle', 0.18); tone(659, 0.12, 'triangle', 0.18, 0.1); tone(784, 0.2, 'triangle', 0.18, 0.2); },
    honk() { tone(392, 0.22, 'square', 0.1); tone(494, 0.22, 'square', 0.1); },
    crash() { noise(0.35, 0.5, 900); tone(110, 0.3, 'sawtooth', 0.25, 0, 55); },
    shield() { tone(880, 0.1, 'sine', 0.14); tone(1174, 0.16, 'sine', 0.14, 0.08); },
    route() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.16, 'triangle', 0.18, i * 0.09)); },
    gameOver() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'triangle', 0.18, i * 0.16)); },
    click() { tone(660, 0.06, 'square', 0.08); },
    /** Dengung mesin: osilator gigi gergaji pelan + LFO putt-putt. */
    startEngine() {
      const c = ensure();
      if (!c || muted || engineNodes) return;
      const osc = c.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      const lfo = c.createOscillator();
      lfo.frequency.value = 11;
      const lfoGain = c.createGain();
      lfoGain.gain.value = 0.02;
      const gain = c.createGain();
      gain.gain.value = 0.035;
      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      lfo.connect(lfoGain).connect(gain.gain);
      osc.connect(filter).connect(gain).connect(c.destination);
      osc.start();
      lfo.start();
      engineNodes = { osc, lfo, gain };
    },
    setEngineSpeed(mul) {
      if (!engineNodes || muted) return;
      engineNodes.osc.frequency.setTargetAtTime(58 + mul * 34, ctx.currentTime, 0.08);
      engineNodes.gain.gain.setTargetAtTime(0.03 + mul * 0.015, ctx.currentTime, 0.08);
    },
    stopEngine() {
      if (!engineNodes) return;
      try { engineNodes.osc.stop(); engineNodes.lfo.stop(); } catch { /* sudah berhenti */ }
      engineNodes = null;
    },
  };
}
