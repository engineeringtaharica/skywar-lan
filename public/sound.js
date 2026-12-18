// Suara sintetis: mesin sesuai jenis pesawat, senjata sesuai kaliber, ledakan, peringatan.
// Semua dibangkitkan dengan Web Audio (tanpa file rekaman).

// Karakter mesin tiap pesawat. prop: f = frekuensi dasar (Hz) saat gas penuh, rough = kekasaran.
// jet: whine = nada turbin (Hz), rumble = frekuensi gemuruh, twin = dua mesin.
const ENGINES = {
  f4u: { f: 76, rough: 0.8, radial: 1 }, fw190: { f: 80, rough: 0.78, radial: 1 }, p38: { f: 94, rough: 0.55 },
  mig29: { whine: 2750, rumble: 245, twin: 1 }, mirage3: { whine: 2450, rumble: 310 }, f14: { whine: 2200, rumble: 235, twin: 1 },
  f35: { whine: 3200, rumble: 250 }, typhoon: { whine: 2950, rumble: 245, twin: 1 }, rafale: { whine: 2900, rumble: 250, twin: 1 },
  p51: { f: 96, rough: 0.5 }, spit: { f: 100, rough: 0.45 }, bf109: { f: 88, rough: 0.6 }, zero: { f: 74, rough: 0.85, radial: 1 },
  f86: { whine: 2100, rumble: 300 }, mig21: { whine: 2600, rumble: 340 }, f4: { whine: 1750, rumble: 260, twin: 1 },
  f22: { whine: 3000, rumble: 240, twin: 1 }, f16: { whine: 3400, rumble: 300 }, su30: { whine: 2700, rumble: 230, twin: 1 },
};

export function createSound(settings) {
  let ac = null, master, noiseBuf, eng = null, engId = '', growl = null;
  const on = () => ac && settings.sound;

  function init() {
    if (ac) return;
    try {
      ac = new AudioContext();
      master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { ac = null; }
  }
  const noiseSrc = (loop) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; s.loopStart = Math.random(); return s; };
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to || master); return g; };
  const filt = (type, f, q, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };

  // ---------- mesin (berjalan terus selama terbang)
  function buildEngine(spec) {
    const c = ENGINES[spec.id] || (spec.kind === 'jet' ? { whine: 2500, rumble: 280 } : { f: 90, rough: 0.5 });
    const out = gain(0), e = { c, out, jet: spec.kind === 'jet', nodes: [] };
    const start = (n) => { n.start(); e.nodes.push(n); return n; };
    if (e.jet) {
      e.rumbleF = filt('lowpass', c.rumble, 0.7, e.rumbleG = gain(0.5, out)); start(noiseSrc(true)).connect(e.rumbleF);
      e.hissF = filt('bandpass', 4200, 0.6, e.hissG = gain(0.12, out)); start(noiseSrc(true)).connect(e.hissF);
      e.whines = (c.twin ? [1, 1.035] : [1]).map((k) => { const o = start(ac.createOscillator()); o.type = 'sine'; o.connect(e.whineG || (e.whineG = gain(0.03, out))); o.k = k; return o; });
      e.abF = filt('lowpass', 120, 1.2, e.abG = gain(0, out)); start(noiseSrc(true)).connect(e.abF);
    } else {
      const lp = e.lp = filt('lowpass', 700, 0.8, gain(0.5, out));
      e.oscs = [[1, 'sawtooth', 0.55], [0.5, c.radial ? 'square' : 'sawtooth', 0.5], [1.5, 'square', 0.14], [2.02, 'sawtooth', 0.1]].map(([k, type, v]) => { const o = start(ac.createOscillator()); o.type = type; const g = gain(v, lp); o.connect(g); o.k = k; return o; });
      // denyut baling-baling dan letupan silinder
      e.trem = gain(1 - c.rough * 0.5, out); lp.disconnect(); const lg = gain(0.5, e.trem); lp.connect(lg);
      e.lfo = start(ac.createOscillator()); e.lfo.type = 'sawtooth'; const lfoG = ac.createGain(); lfoG.gain.value = c.rough * 0.5; e.lfo.connect(lfoG); lfoG.connect(e.trem.gain);
    }
    e.windF = filt('bandpass', 900, 0.5, e.windG = gain(0, out)); start(noiseSrc(true)).connect(e.windF);
    return e;
  }
  function stopEngine() { if (!eng) return; eng.out.gain.setTargetAtTime(0, ac.currentTime, 0.1); const e = eng; setTimeout(() => { e.nodes.forEach((n) => { try { n.stop(); } catch { /* sudah berhenti */ } }); e.out.disconnect(); }, 500); eng = null; engId = ''; }
  // Dipanggil tiap frame. thr 0..1, speed m/s, cockpit = suara teredam di dalam kokpit
  function engine(spec, thr, speed, active, cockpit) {
    if (!ac) return;
    if (!active || !settings.sound || !spec) { if (eng) stopEngine(); return; }
    if (engId !== spec.id) { stopEngine(); eng = buildEngine(spec); engId = spec.id; }
    const t = ac.currentTime, e = eng, set = (p, v) => p.setTargetAtTime(v, t, 0.08);
    set(e.out.gain, cockpit ? 0.2 : 0.3);
    const sp = Math.min(1.3, speed / spec.max);
    set(e.windG.gain, 0.02 + sp * sp * (cockpit ? 0.12 : 0.2)); set(e.windF.frequency, 500 + sp * 900);
    if (e.jet) {
      const n = 0.55 + thr * 0.45;
      for (const o of e.whines) set(o.frequency, e.c.whine * n * o.k);
      set(e.whineG.gain, 0.012 + thr * 0.03);
      set(e.rumbleF.frequency, e.c.rumble * (0.6 + thr * 0.9)); set(e.rumbleG.gain, 0.25 + thr * 0.5);
      set(e.hissG.gain, 0.04 + thr * 0.12);
      set(e.abG.gain, thr > 0.9 ? 1.4 : 0); // afterburner
    } else {
      const f = e.c.f * (0.5 + thr * 0.5);
      for (const o of e.oscs) set(o.frequency, f * o.k);
      set(e.lfo.frequency, f / (e.c.radial ? 3.5 : 6)); set(e.lp.frequency, 380 + thr * 700);
    }
  }

  // ---------- suara sesaat
  function burst(dur, vol, type, freq, q = 0.8, sweepTo) {
    if (!on() || vol <= 0) return;
    const s = noiseSrc(false), g = gain(vol), f = filt(type, freq, q, g), t = ac.currentTime;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    s.connect(f); s.start(t); s.stop(t + dur + 0.05);
  }
  function tone(freq, dur, type = 'square', vol = 0.06, toFreq) {
    if (!on()) return;
    const o = ac.createOscillator(), g = gain(vol), t = ac.currentTime; o.type = type; o.frequency.value = freq;
    if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.02);
  }
  // Tembakan sesuai kaliber: senapan mesin = letupan tajam, kanon 20–23 mm = dentum, 30 mm+ = dentum berat,
  // kanon putar (Vulcan) = dengung rapat
  function gun(w, vol = 1) {
    if (!on()) return;
    if (w.type === 'rocket') { burst(0.7, 0.35 * vol, 'bandpass', 500, 0.7, 2500); tone(90, 0.3, 'sawtooth', 0.12 * vol, 40); return; }
    if (w.interval <= 0.05 && w.dmg >= 9) { burst(0.07, 0.3 * vol, 'bandpass', 900, 1.2); tone(105, 0.07, 'sawtooth', 0.22 * vol); return; }
    if (w.dmg >= 16) { burst(0.16, 0.45 * vol, 'lowpass', 700, 0.7); tone(70, 0.16, 'sine', 0.4 * vol, 35); }
    else if (w.dmg >= 8) { burst(0.11, 0.38 * vol, 'lowpass', 1300, 0.7); tone(110, 0.1, 'sine', 0.28 * vol, 50); }
    else { burst(0.06, 0.26 * vol, 'bandpass', 2200, 0.9); tone(180, 0.05, 'square', 0.08 * vol, 90); }
  }
  const launch = (vol = 1) => { burst(1.3, 0.4 * vol, 'bandpass', 350, 0.6, 3000); tone(60, 0.5, 'sawtooth', 0.15 * vol, 30); };
  const boom = (vol) => { if (vol > 0.01) { burst(1.6, 0.9 * vol, 'lowpass', 600, 0.6, 50); tone(55, 0.9, 'sine', 0.7 * vol, 25); } };
  const clank = () => { tone(1250, 0.06, 'square', 0.1); tone(790, 0.09, 'triangle', 0.14); burst(0.05, 0.2, 'highpass', 3000); };
  // Nada pencari misil: dengung rendah saat mencari, nada tinggi saat terkunci
  function seeker(state) { // 0 mati, 1 mencari, 2 terkunci
    if (!ac) return;
    if (!state || !settings.sound) { if (growl) { growl.g.gain.setTargetAtTime(0, ac.currentTime, 0.03); const o = growl.o; setTimeout(() => o.stop(), 200); growl = null; } return; }
    if (!growl) { const o = ac.createOscillator(), g = gain(0); o.type = 'sawtooth'; o.connect(g); o.start(); growl = { o, g }; }
    growl.o.frequency.setTargetAtTime(state === 2 ? 1150 : 190, ac.currentTime, 0.03); growl.g.gain.setTargetAtTime(state === 2 ? 0.035 : 0.05, ac.currentTime, 0.03);
  }
  return { init, engine, gun, launch, boom, clank, seeker, blip: tone, noise: (dur, vol) => burst(dur, vol, 'lowpass', 2500) };
}
