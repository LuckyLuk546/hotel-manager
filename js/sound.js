// Små lydeffekter lavet direkte i browseren (ingen lydfiler).
let ctx = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.12, delay = 0, slide = null } = {}) {
  const c = ac();
  if (!c || c.state !== 'running') return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

const CAT_PITCH = { Balder: 1.0, Mirah: 1.18, Micah: 1.32 };

export const sound = {
  unlock() {
    const c = ac();
    if (c && c.state !== 'running') c.resume();
  },
  ding() {
    tone(988, 0.18, { vol: 0.14 });
    tone(1480, 0.35, { vol: 0.12, delay: 0.1 });
  },
  checkIn() {
    tone(1318, 0.12, { vol: 0.08, type: 'triangle' });
  },
  coinDrop() {
    tone(1500, 0.06, { vol: 0.04, type: 'square' });
  },
  coins() {
    for (let i = 0; i < 4; i++) tone(1200 + i * 220, 0.08, { vol: 0.06, type: 'square', delay: i * 0.06 });
  },
  buy() {
    tone(660, 0.12, { vol: 0.1, type: 'triangle' });
    tone(880, 0.12, { vol: 0.1, type: 'triangle', delay: 0.1 });
    tone(1320, 0.25, { vol: 0.1, type: 'triangle', delay: 0.2 });
  },
  error() {
    tone(180, 0.28, { vol: 0.08, type: 'sawtooth', slide: 120 });
  },
  levelUp() {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.2, { vol: 0.1, type: 'triangle', delay: i * 0.09 }));
  },
  // Miav lavet med formant-syntese: en stemme (savtak) der filtreres gennem
  // tre "mund-resonanser", som glider fra 'mi' over 'a' til 'ou'.
  meow(name) {
    const c = ac();
    if (!c || c.state !== 'running') return;
    const p = CAT_PITCH[name] || 1;
    const t0 = c.currentTime + 0.02;
    const short = Math.random() < 0.3;               // nogle gange et kort "mrrp"
    const dur = short ? 0.32 : 0.6 + Math.random() * 0.3;
    const f0 = (short ? 600 : 520) * p;

    const voice = c.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(f0 * 0.8, t0);
    voice.frequency.linearRampToValueAtTime(f0 * 1.22, t0 + dur * 0.3);
    voice.frequency.linearRampToValueAtTime(f0 * 1.1, t0 + dur * 0.6);
    voice.frequency.exponentialRampToValueAtTime(f0 * 0.72, t0 + dur);

    const vib = c.createOscillator();
    vib.frequency.value = 6.5;
    const vibAmt = c.createGain();
    vibAmt.gain.value = f0 * 0.018;
    vib.connect(vibAmt).connect(voice.frequency);

    const mix = c.createGain();
    mix.gain.value = 1;
    const sp = Math.sqrt(p);
    const formants = [
      { f: [380, 950, 520], q: 7, g: 1.0 },
      { f: [2100, 1550, 950], q: 9, g: 0.55 },
      { f: [3300, 2900, 2500], q: 12, g: 0.22 },
    ];
    for (const fm of formants) {
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = fm.q;
      bp.frequency.setValueAtTime(fm.f[0] * sp, t0);
      bp.frequency.linearRampToValueAtTime(fm.f[1] * sp, t0 + dur * 0.35);
      bp.frequency.linearRampToValueAtTime(fm.f[2] * sp, t0 + dur);
      const g = c.createGain();
      g.gain.value = fm.g;
      voice.connect(bp).connect(g).connect(mix);
    }

    // Lidt luft/ånde
    const nBuf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
    const data = nBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = c.createBufferSource();
    noise.buffer = nBuf;
    const nf = c.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 2600 * sp;
    nf.Q.value = 1.2;
    const ng = c.createGain();
    ng.gain.value = 0.06;
    noise.connect(nf).connect(ng).connect(mix);

    // Lydstyrke-kurve (og en "rrr"-rullen på den korte variant)
    const env = c.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.exponentialRampToValueAtTime(0.5, t0 + 0.05);
    env.gain.setValueAtTime(0.5, t0 + dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    if (short) {
      const trill = c.createOscillator();
      trill.frequency.value = 28;
      const tg = c.createGain();
      tg.gain.value = 0.25;
      trill.connect(tg).connect(env.gain);
      trill.start(t0); trill.stop(t0 + dur);
    }
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5000;
    const out = c.createGain();
    out.gain.value = 0.55;
    mix.connect(env).connect(lp).connect(out).connect(c.destination);

    voice.start(t0); vib.start(t0); noise.start(t0);
    voice.stop(t0 + dur + 0.05); vib.stop(t0 + dur + 0.05); noise.stop(t0 + dur + 0.05);
  },
};
