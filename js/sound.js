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
  meow(name) {
    const c = ac();
    if (!c || c.state !== 'running') return;
    const p = CAT_PITCH[name] || 1;
    const t0 = c.currentTime;
    const o = c.createOscillator();
    const f = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(420 * p, t0);
    o.frequency.linearRampToValueAtTime(780 * p, t0 + 0.18);
    o.frequency.linearRampToValueAtTime(520 * p, t0 + 0.5);
    f.type = 'bandpass';
    f.Q.value = 3;
    f.frequency.setValueAtTime(900 * p, t0);
    f.frequency.linearRampToValueAtTime(1600 * p, t0 + 0.2);
    f.frequency.linearRampToValueAtTime(800 * p, t0 + 0.5);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.05);
    g.gain.setValueAtTime(0.25, t0 + 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
    o.connect(f).connect(g).connect(c.destination);
    o.start(t0);
    o.stop(t0 + 0.6);
  },
};
