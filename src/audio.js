// All sound is made in code: wind, sea and rain, soft clicks, and calm music that is written as it plays.
// Every island has its own key, chords, tempo and instrument (see themes.js), so no two of them sound alike.
import { THEMES } from './themes.js';

export function createAudio() {
  let ac = null, master = null, fxBus = null, music = null, wind = null, rainG = null, seaG = null, on = false, vol = 0.6, musicVol = 0.6, musicOn = true, place = 'sakura', song = null, nightK = 0;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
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
  let breath = null;
  function start() {
    if (ac) return;
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const safe = ac.createDynamicsCompressor(); safe.threshold.value = -14; safe.ratio.value = 4; safe.connect(ac.destination);
    master = ac.createGain(); master.gain.value = on ? vol : 0; master.connect(safe); fxBus = master;
    music = ac.createGain(); music.gain.value = 0; music.connect(safe);
    const nb = noise(4);
    wind = loop(nb, 'lowpass', 420, 0.14);
    seaG = loop(nb, 'bandpass', 260, 0.1);
    const white = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), wd = white.getChannelData(0); for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1; breath = white;
    rainG = loop(white, 'highpass', 1400, 0);
    play(place);
  }

  // ---------- music ----------
  // One song per island. Each has its own bus, so moving to another island is a slow crossfade.
  function play(id) {
    const T = THEMES[id].music, bus = ac.createGain(), wet = ac.createGain(), room = ac.createConvolver(), t = ac.currentTime;
    const len = Math.floor(ac.sampleRate * 3.6), ir = ac.createBuffer(2, len, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const u = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.55 - u * 0.4); d[i] = lp * Math.pow(1 - u, 2.6); } }
    room.buffer = ir; wet.gain.value = 0.62; bus.connect(wet).connect(room).connect(music); bus.connect(music); bus.gain.setValueAtTime(0, t); bus.gain.linearRampToValueAtTime(1, t + 5);
    if (song) { const old = song; old.bus.gain.cancelScheduledValues(t); old.bus.gain.setTargetAtTime(0, t, 1.6); setTimeout(() => { old.wetNode.disconnect(); old.bus.disconnect(); }, 12000); }
    song = { id, T, bus, wetNode: room, next: t + 0.4, step: 0, chord: 0, last: 3, rest: 0 };
  }
  const env = (g, t, peak, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  function osc(type, f, t, end, to, detune = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune; o.connect(to); o.start(t); o.stop(end); return o; }
  function pad(notes, t, len) {
    const S = song, kind = S.T.pad, f = ac.createBiquadFilter(), g = ac.createGain(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.setValueAtTime(kind === 'deep' ? 260 : 420, t); f.frequency.linearRampToValueAtTime((kind === 'air' ? 1500 : kind === 'deep' ? 620 : 950) * (1 - nightK * 0.35), t + len * 0.5); f.frequency.linearRampToValueAtTime(kind === 'deep' ? 240 : 400, t + len + 2.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.036, t + len * 0.4); g.gain.setValueAtTime(0.036, t + len * 0.75); g.gain.linearRampToValueAtTime(0.0001, t + len + 2.5); f.connect(g).connect(S.bus);
    for (const n of notes) for (const d of [-6, 5]) osc(kind === 'air' ? 'triangle' : 'sawtooth', hz(S.T.root + n + (kind === 'air' ? 12 : 0)), t, t + len + 2.6, f, d);
    const b = ac.createGain(); b.gain.setValueAtTime(0.0001, t); b.gain.linearRampToValueAtTime(0.05, t + 1.2); b.gain.linearRampToValueAtTime(0.0001, t + len + 1); b.connect(S.bus); osc('sine', hz(S.T.root + notes[0] - 12), t, t + len + 1.1, b);
  }
  function lead(m, t, soft = 1) {
    const S = song, g = ac.createGain(), pan = ac.createStereoPanner(), f = hz(m); pan.pan.value = Math.random() * 0.7 - 0.35; g.connect(pan).connect(S.bus);
    if (S.T.lead === 'felt') { env(g, t, 0.085 * soft, 0.012, 2.4); osc('triangle', f, t, t + 2.5, g); const h = ac.createGain(); env(h, t, 0.02 * soft, 0.004, 0.5); h.connect(pan); osc('sine', f * 3, t, t + 0.6, h); }
    else if (S.T.lead === 'kalimba') { env(g, t, 0.1 * soft, 0.004, 1.3); osc('sine', f, t, t + 1.4, g); const h = ac.createGain(); env(h, t, 0.03 * soft, 0.002, 0.16); h.connect(pan); osc('sine', f * 5.4, t, t + 0.2, h); }
    else if (S.T.lead === 'glass') { env(g, t, 0.05 * soft, 0.02, 4.6); osc('sine', f * 2, t, t + 4.7, g); osc('sine', f * 2 * 2.76, t, t + 4.7, (() => { const h = ac.createGain(); env(h, t, 0.012 * soft, 0.005, 2); h.connect(pan); return h; })()); }
    else if (S.T.lead === 'flute') {
      const len = 1.7 + Math.random() * 1.4; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 * soft, t + 0.28); g.gain.setValueAtTime(0.05 * soft, t + len * 0.6); g.gain.linearRampToValueAtTime(0.0001, t + len); const o = osc('sine', f, t, t + len, g), v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = 4.6; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.006, t + len * 0.7); v.connect(vg).connect(o.frequency); v.start(t); v.stop(t + len);
      const n = ac.createBufferSource(), bf = ac.createBiquadFilter(), ng = ac.createGain(); n.buffer = breath; n.loop = true; bf.type = 'bandpass'; bf.frequency.value = f * 2; bf.Q.value = 3; env(ng, t, 0.012 * soft, 0.12, len * 0.7); n.connect(bf).connect(ng).connect(pan); n.start(t); n.stop(t + len);
    } else { const len = 3 + Math.random() * 1.6, lf = ac.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 900; lf.connect(g); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.036 * soft, t + 0.8); g.gain.linearRampToValueAtTime(0.0001, t + len); osc('sawtooth', f / 2, t, t + len, lf, -4); osc('sawtooth', f / 2, t, t + len, lf, 4); }
  }
  function drum(t) { const g = ac.createGain(); env(g, t, 0.09, 0.006, 0.7); g.connect(song.bus); const o = osc('sine', 92, t, t + 0.75, g); o.frequency.setValueAtTime(92, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.4); }
  function compose() {
    const S = song, T = S.T, beat = T.beat * (1 + nightK * 0.15);
    while (S.next < ac.currentTime + 0.6) {
      const t = S.next, b = S.step % 8; if (b === 0) { S.now = T.chords[S.chord % T.chords.length]; S.chord += Math.random() < 0.12 ? 2 : 1; pad(S.now, t, beat * 8); if (S.rest > 0) S.rest--; else if (Math.random() < 0.18) S.rest = 1; }
      if (T.lead === 'cello' && (b === 0 || b === 5)) drum(t);
      // the tune: mostly small steps through the scale, landing on chord notes at the start of a bar
      if (!S.rest && Math.random() < T.busy * (b % 2 ? 0.62 : 1)) {
        const all = []; for (const o of [12, 24]) for (const n of T.scale) all.push(n + o); let k = Math.max(0, Math.min(all.length - 1, S.last + [-2, -1, -1, 1, 1, 2, 3][Math.floor(Math.random() * 7)]));
        if (b === 0) { const c = S.now.map(n => ((n % 12) + 12) % 12); let bd = 99; all.forEach((n, q) => { if (c.includes(n % 12) && Math.abs(q - k) < bd) { bd = Math.abs(q - k); S.pick = q; } }); if (bd < 99) k = S.pick; }
        S.last = k; const at = t + Math.random() * 0.03; lead(T.root + all[k], at, 0.75 + Math.random() * 0.4); if (T.lead === 'kalimba' && Math.random() < 0.35) lead(T.root + all[Math.max(0, k - 2)], at + beat / 2, 0.6);
      }
      S.step++; S.next += beat;
    }
  }

  function click(f = 520, len = 0.14, type = 'triangle') {
    if (!ac || !on) return;
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.5, t + 0.06);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(fxBus); o.start(); o.stop(t + len + 0.02);
  }
  // animal calls: short whistles, squawks, hoots and splashes, softer with distance
  const CALL = { owl: 'hoot', snowyOwl: 'hoot', barnOwl: 'hoot', crow: 'caw', magpie: 'caw', gull: 'gull', tern: 'gull', gannet: 'gull', pelican: 'caw', frigate: 'caw', puffin: 'caw', macaw: 'squawk', blueMacaw: 'squawk', hyacinth: 'squawk', cockatoo: 'squawk', galah: 'squawk', parakeet: 'squawk', toucan: 'caw', hornbill: 'caw', eagle: 'cry', hawk: 'cry', vulture: 'caw', mallard: 'quack', mandarin: 'quack', goose: 'quack', swan: 'quack', blackSwan: 'quack', pigeon: 'coo', peacock: 'cry', turkey: 'quack', splash: 'splash', blow: 'splash' };
  function animal(id, far) {
    if (!ac || !on || far > 46) return; const t = ac.currentTime + 0.02, v = Math.pow(1 - far / 46, 1.5) * 0.09, kind = CALL[id] || 'song', out = ac.createStereoPanner(); out.pan.value = Math.random() * 1.2 - 0.6; out.connect(fxBus);
    const note = (type, f0, f1, at, len, amp, fm = 0) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + at + len); if (fm) { const m = ac.createOscillator(), mg = ac.createGain(); m.frequency.value = fm; mg.gain.value = f0 * 0.12; m.connect(mg).connect(o.frequency); m.start(t + at); m.stop(t + at + len); } env(g, t + at, v * amp, Math.min(0.02, len * 0.3), len); o.connect(g).connect(out); o.start(t + at); o.stop(t + at + len + 0.05); };
    if (kind === 'song') { const b = 2300 + Math.random() * 1700, n = 3 + Math.floor(Math.random() * 5); for (let k = 0; k < n; k++) note('sine', b * (0.85 + Math.random() * 0.5), b * (0.85 + Math.random() * 0.5), k * (0.09 + Math.random() * 0.06), 0.07 + Math.random() * 0.07, 0.7); }
    else if (kind === 'hoot') { note('sine', 390, 350, 0, 0.35, 1.3); note('sine', 380, 330, 0.55, 0.7, 1.4); } else if (kind === 'coo') { note('sine', 480, 430, 0, 0.3, 0.9, 22); note('sine', 520, 420, 0.36, 0.5, 0.9, 22); }
    else if (kind === 'gull') for (let k = 0; k < 3; k++) note('sawtooth', 1300 - k * 60, 850, k * 0.3, 0.24, 0.32, 34); else if (kind === 'caw') for (let k = 0; k < 2; k++) note('sawtooth', 620, 430, k * 0.36, 0.26, 0.4, 70); else if (kind === 'squawk') for (let k = 0; k < 2; k++) note('sawtooth', 1500, 900, k * 0.24, 0.2, 0.4, 95); else if (kind === 'quack') for (let k = 0; k < 3; k++) note('sawtooth', 520, 330, k * 0.21, 0.13, 0.4, 45); else if (kind === 'cry') note('triangle', 2900, 1700, 0, 0.8, 0.6, 14);
    else { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); n.buffer = breath; f.type = 'bandpass'; f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.6); f.Q.value = 0.7; env(g, t, v * 3.2, 0.02, 0.75); n.connect(f).connect(g).connect(out); n.start(t); n.stop(t + 0.9); }
  }
  const level = () => { if (music) music.gain.setTargetAtTime(musicOn ? musicVol * 1.5 : 0, ac.currentTime, 0.5); };
  document.addEventListener('visibilitychange', () => { if (!ac) return; document.hidden ? ac.suspend() : ac.resume(); });
  return {
    unlock() { start(); if (ac.state === 'suspended' && !document.hidden) ac.resume(); level(); },
    set(enabled, volume = vol) { on = enabled; vol = volume; if (master) master.gain.setTargetAtTime(on ? vol : 0, ac.currentTime, 0.3); },
    setMusic(enabled, volume = musicVol) { musicOn = enabled; musicVol = volume; level(); },
    at(id) { place = id; if (ac && song && song.id !== id) play(id); },
    get on() { return on; }, get song() { return song?.id; }, get context() { return ac; },
    click, animal,
    update(dt, { rain = 0, night = 0, wind: w = 0.3 } = {}) {
      if (!ac) return; nightK = night; if (musicOn && ac.state === 'running') { if (song.next < ac.currentTime - 1) song.next = ac.currentTime + 0.1; compose(); }
      if (!on) return;
      wind.gain.setTargetAtTime(0.08 + w * 0.16 + rain * 0.1, ac.currentTime, 0.5);
      rainG.gain.setTargetAtTime(rain * 0.14, ac.currentTime, 0.8);
    },
  };
}
