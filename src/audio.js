// Calm sound made in code: wind, rain, the sea, and soft pentatonic chimes now and then.
export function createAudio() {
  let ac = null, master = null, wind = null, rainG = null, seaG = null, on = false, vol = 0.6, nextChime = 3;
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // pentatonic
  function noise(seconds) {
    const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.02; }
    return b;
  }
  function loop(buffer, filterType, freq, gain) {
    const src = ac.createBufferSource(); src.buffer = buffer; src.loop = true;
    const f = ac.createBiquadFilter(); f.type = filterType; f.frequency.value = freq;
    const g = ac.createGain(); g.gain.value = gain;
    src.connect(f).connect(g).connect(master); src.start();
    return g;
  }
  function start() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = on ? vol : 0; master.connect(ac.destination);
    const nb = noise(4);
    wind = loop(nb, 'lowpass', 420, 0.18);
    seaG = loop(nb, 'bandpass', 260, 0.12);
    const white = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), wd = white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;
    rainG = loop(white, 'highpass', 1400, 0);
  }
  function chime(night) {
    const base = night ? 196 : 293.66, n = scale[Math.floor(Math.random() * scale.length)];
    const f = base * Math.pow(2, n / 12), t = ac.currentTime;
    for (const [mult, amp] of [[1, 0.06], [2.01, 0.018], [3.02, 0.008]]) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f * mult;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
      o.connect(g).connect(master); o.start(t); o.stop(t + 2.7);
    }
  }
  function click(f = 520, len = 0.14, type = 'triangle') {
    if (!ac || !on) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.06);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(master); o.start(); o.stop(t + len + 0.02);
  }
  return {
    unlock() { start(); if (ac.state === 'suspended') ac.resume(); },
    set(enabled, volume = vol) { on = enabled; vol = volume; if (master) master.gain.setTargetAtTime(on ? vol : 0, ac.currentTime, 0.3); },
    get on() { return on; },
    click,
    update(dt, { rain = 0, night = 0, wind: w = 0.3 } = {}) {
      if (!ac || !on) return;
      wind.gain.setTargetAtTime(0.1 + w * 0.2 + rain * 0.1, ac.currentTime, 0.5);
      rainG.gain.setTargetAtTime(rain * 0.16, ac.currentTime, 0.8);
      nextChime -= dt;
      if (nextChime < 0) { nextChime = 5 + Math.random() * 9; if (rain < 0.5) chime(night > 0.5); }
    },
  };
}
