// Hotellets katte: Balder, Mirah og Micah.
// Hver kat har et skelet (hofte, bryst, nakke, hoved, ben med knæ, hale med 10 led),
// pels-tekstur og en lille "hjerne" med adfærd: gå, sidde, ligge, vaske sig,
// strække sig og gnubbe sig op ad vægge og hjørner.
import * as THREE from 'three';
import { mergeInto } from './models.js';

// ---------------------------------------------------------------- Pels
const texCache = new Map();
function furTexture(base, light, dark, long) {
  const key = [base, light, dark, long].join();
  if (texCache.has(key)) return texCache.get(key);
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const strands = long ? 1100 : 1600;
  for (let i = 0; i < strands; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    const len = long ? 5 + Math.random() * 9 : 2 + Math.random() * 4;
    g.strokeStyle = Math.random() < 0.5 ? light : dark;
    g.globalAlpha = 0.18 + Math.random() * 0.32;
    g.lineWidth = long ? 1.2 : 1;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + (Math.random() - 0.5) * 3, y + len / 2, x + (Math.random() - 0.5) * 4, y + len);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  texCache.set(key, t);
  return t;
}

function furMat(base, long, sleek = false) {
  const col = new THREE.Color(base);
  if (sleek) {
    // Kort, tæt og blank pels: fine hår og lidt glans
    const light = '#' + col.clone().offsetHSL(0, 0, 0.07).getHexString();
    const dark = '#' + col.clone().offsetHSL(0, 0, -0.05).getHexString();
    return new THREE.MeshPhongMaterial({ map: furTexture(base, light, dark, false), shininess: 18, specular: '#2a2a32' });
  }
  const light = '#' + col.clone().offsetHSL(0, -0.05, 0.12).getHexString();
  const dark = '#' + col.clone().offsetHSL(0, 0, -0.12).getHexString();
  return new THREE.MeshLambertMaterial({ map: furTexture(base, light, dark, long) });
}
const plain = (color) => new THREE.MeshLambertMaterial({ color });

function blob(r, sx, sy, sz, material, shadow = true) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), material);
  m.scale.set(sx, sy, sz);
  m.castShadow = shadow;
  return m;
}
function capsule(r, len, material) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), material);
  m.castShadow = true;
  return m;
}

// ---------------------------------------------------------------- Model
// look: base, points (maske/ører/poter/hale), chest, eyes, long, slim
export function buildCat(look) {
  const L = look.long, k = look.slim ? 0.74 : 1, fl = L ? 1.22 : 1;
  const sl = !!look.slim;
  const M = {
    body: furMat(look.base, L, sl),
    chest: furMat(look.chest || look.base, L, sl),
    points: furMat(look.points || look.base, L, sl),
    legs: furMat(look.legs || look.base, L, sl),
    paws: furMat(look.paws || look.points || look.base, false, sl),
    tail: furMat(look.tail || look.points || look.base, L, sl),
    ear: furMat(look.ears || look.points || look.base, false, sl),
    inner: plain('#e7a7a7'),
    nose: plain(look.nose || '#c98a8a'),
    eye: new THREE.MeshLambertMaterial({ color: look.eyes, emissive: look.eyes, emissiveIntensity: 0.25 }),
    pupil: plain('#0d0d0d'),
    white: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    whisker: new THREE.MeshBasicMaterial({ color: '#f4f4f4' }),
  };

  const root = new THREE.Group();
  const lean = new THREE.Group();
  root.add(lean);

  // Krop: pivot ved hoften
  const body = new THREE.Group();
  body.position.set(0, 0.26, -0.13);
  lean.add(body);
  body.add(blob(0.12, 0.95 * k * fl, sl ? 0.78 : 0.9, sl ? 1.25 : 1.15, M.body));
  const belly = blob(0.125, 0.93 * k * fl, sl ? 0.72 : 0.88, 1.5, M.body);
  belly.position.set(0, -0.01, 0.13);
  body.add(belly);

  const chest = new THREE.Group();
  chest.position.set(0, 0.02, 0.26);
  body.add(chest);
  chest.add(blob(0.11, 0.92 * k * fl, sl ? 0.85 : 1, 1.1, M.chest));
  if (L) {
    // Krave af lang pels
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + (i / 6) * 2.4;
      const tuft = blob(0.05, 0.8, 1.3, 0.7, M.chest);
      tuft.position.set(Math.sin(a) * 0.085, -0.02 - Math.abs(Math.sin(a)) * 0.02, 0.06 + Math.cos(a) * 0.04);
      tuft.rotation.set(0.5, a * 0.5, 0);
      chest.add(tuft);
    }
  }

  // Ben: lår/overarm -> knæ/albue -> underben -> pote
  function leg(x, y, z, upLen, lowLen, r, upMat, lowMat, hind) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    r *= sl ? 0.82 : 1;
    const up = capsule(r * (hind ? 1.25 : 1), upLen, upMat);
    up.position.y = -upLen / 2;
    if (hind) up.scale.set(1, 1, 1.25);
    pivot.add(up);
    const knee = new THREE.Group();
    knee.position.y = -upLen;
    pivot.add(knee);
    const low = capsule(r * 0.8, lowLen, lowMat);
    low.position.y = -lowLen / 2;
    knee.add(low);
    const paw = blob(0.03, 1, 0.65, 1.25, M.paws);
    paw.position.set(0, -lowLen - 0.005, 0.012);
    knee.add(paw);
    return { pivot, knee };
  }
  const legs = {
    fl: leg(-0.055 * k, -0.04, 0.03, 0.11, 0.1, 0.034, M.legs, M.paws, false),
    fr: leg(0.055 * k, -0.04, 0.03, 0.11, 0.1, 0.034, M.legs, M.paws, false),
    hl: leg(-0.068 * k, -0.03, -0.03, 0.1, 0.11, 0.04, M.legs, M.paws, true),
    hr: leg(0.068 * k, -0.03, -0.03, 0.1, 0.11, 0.04, M.legs, M.paws, true),
  };
  chest.add(legs.fl.pivot, legs.fr.pivot);
  body.add(legs.hl.pivot, legs.hr.pivot);
  if (L) {
    // "Bukser" af pels på baglårene
    for (const sx of [-1, 1]) {
      const pants = blob(0.055, 0.8, 1.2, 0.9, M.body);
      pants.position.set(sx * 0.075 * k, -0.07, -0.07);
      body.add(pants);
    }
  }

  // Nakke og hoved
  const neck = new THREE.Group();
  neck.position.set(0, 0.05, 0.08);
  chest.add(neck);
  const neckMesh = capsule(0.05 * k * fl, 0.05, M.chest);
  neckMesh.rotation.x = -0.7;
  neckMesh.position.set(0, 0.03, 0.02);
  neck.add(neckMesh);
  const head = new THREE.Group();
  head.position.set(0, 0.075, 0.06);
  neck.add(head);
  head.add(blob(0.085, (sl ? 0.95 : 1.1) * (L ? 1.08 : 1), 0.95, sl ? 1.08 : 1.0, M.body));
  for (const sx of [-1, 1]) {
    const cheek = blob(sl ? 0.04 : 0.05, L ? 1.25 : 1, 0.9, 0.9, look.points ? M.points : M.body);
    cheek.position.set(sx * 0.045, -0.03, 0.035);
    head.add(cheek);
    const muzzle = blob(0.028, 1, 0.85, 1, look.points ? M.points : M.chest);
    muzzle.position.set(sx * 0.018, -0.035, 0.075);
    head.add(muzzle);
  }
  if (look.points) {
    const bridge = blob(0.03, 0.8, 1.2, 0.8, M.points);
    bridge.position.set(0, -0.005, 0.07);
    head.add(bridge);
  }
  const chin = blob(0.02, 1, 0.8, 1, M.chest);
  chin.position.set(0, -0.058, 0.06);
  head.add(chin);
  const nose = blob(0.012, 1.3, 0.7, 0.8, M.nose, false);
  nose.position.set(0, -0.014, 0.094);
  head.add(nose);

  // Øjne (med lodret spalte-pupil og glimt)
  const eyes = [];
  for (const sx of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(sx * 0.037, 0.008, 0.071);
    eye.rotation.y = sx * 0.35;
    const iris = blob(0.021, 1, 1, 0.6, M.eye, false);
    const pupil = blob(0.021, 0.28, 0.85, 0.4, M.pupil, false);
    pupil.position.z = 0.006;
    const glint = blob(0.0055, 1, 1, 1, M.white, false);
    glint.position.set(0.006, 0.008, 0.013);
    eye.add(iris, pupil, glint);
    head.add(eye);
    eyes.push(eye);
  }

  // Ører
  for (const sx of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(sx * 0.052, 0.058, -0.005);
    ear.rotation.set(-0.15, 0, -sx * 0.28);
    const outer = new THREE.Mesh(new THREE.ConeGeometry(0.042 * (sl ? 1.2 : 1), sl ? 0.085 : 0.07, 12), M.ear);
    outer.scale.z = 0.55;
    outer.position.y = 0.035;
    outer.castShadow = true;
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.055, 10), M.inner);
    inner.scale.z = 0.4;
    inner.position.set(0, 0.03, 0.01);
    ear.add(outer, inner);
    head.add(ear);
  }

  // Knurhår
  const wgeo = new THREE.CylinderGeometry(0.0012, 0.0012, 0.09, 3);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const w = new THREE.Mesh(wgeo, M.whisker);
      w.rotation.set(0, 0, Math.PI / 2 + (i - 1) * 0.18 * sx);
      w.rotation.y = -sx * 0.35;
      w.position.set(sx * 0.07, -0.035 - i * 0.006, 0.078);
      head.add(w);
    }
  }

  // Hale: 10 led der hver især kan bøje
  const tail = [];
  let parent = body;
  const segLen = 0.045;
  for (let i = 0; i < 10; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.04 : 0, i === 0 ? -0.13 : -segLen);
    const r = (L ? 0.04 : 0.022) * (1 - i * (L ? 0.03 : 0.055)) * (sl ? 0.75 : 1);
    const geo = new THREE.CapsuleGeometry(r, segLen * 0.7, 3, 8);
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, M.tail);
    m.position.z = -segLen / 2;
    m.castShadow = true;
    seg.add(m);
    parent.add(seg);
    tail.push(seg);
    parent = seg;
  }

  // Ydelse: slå de dele sammen, der ikke bevæger sig i forhold til hinanden
  for (const e of eyes) e.userData.dynamic = true;
  for (const k of Object.values(legs)) { k.pivot.userData.dynamic = true; mergeInto(k.knee); }
  tail[0].userData.dynamic = true;
  mergeInto(head);
  head.userData.dynamic = true;
  mergeInto(neck);
  neck.userData.dynamic = true;
  mergeInto(chest);
  chest.userData.dynamic = true;
  mergeInto(body);
  root.userData.rig = { lean, body, chest, neck, head, legs, tail, eyes };
  return root;
}

// ---------------------------------------------------------------- Stillinger
// Benvinkler er i forhold til lodret (verden), så benene står ret, når kroppen vipper.
const POSES = {
  stand:   { h: 0.255, pitch: 0, fU: 0.02, fL: 0.05, hU: -0.3, hL: 0.55, hp: 0, hr: 0, up: 0.7, curl: 0.5, swish: 0.18, sp: 1.6, wrap: 0, lean: 0 },
  walk:    { h: 0.255, pitch: 0, fU: 0.02, fL: 0.05, hU: -0.3, hL: 0.55, hp: 0.05, hr: 0, up: 1.15, curl: 0.8, swish: 0.12, sp: 2.5, wrap: 0, lean: 0 },
  sit:     { h: 0.1, pitch: -0.82, fU: 0.05, fL: 0.0, hU: -1.25, hL: 2.6, hp: -0.2, hr: 0, up: -0.6, curl: 0.2, swish: 0.04, sp: 1.2, wrap: 3.4, lean: 0 },
  lie:     { h: 0.1, pitch: 0.02, fU: -1.45, fL: 2.75, hU: -1.45, hL: 2.7, hp: 0.12, hr: 0, up: -0.15, curl: 0.05, swish: 0.04, sp: 0.8, wrap: 3.0, lean: 0 },
  stretch: { h: 0.2, pitch: 0.35, fU: -1.0, fL: 0.1, hU: -0.1, hL: 0.25, hp: -0.45, hr: 0, up: 1.35, curl: 0.3, swish: 0.05, sp: 1, wrap: 0, lean: 0 },
};
POSES.groom = { ...POSES.sit, hp: 0.45, hr: 0.25 };
POSES.rub = { ...POSES.walk, up: 1.45, curl: 0.4, swish: 0.04, sp: 14, hr: 0 };

const KEYS = Object.keys(POSES.stand);

function applyPose(cat, P, t, dt) {
  const r = cat.rig;
  const moving = cat.moving;
  if (moving) cat.phase += dt * 11 * cat.speedFactor;
  const ph = cat.phase;

  r.body.position.y = P.h + (moving ? Math.abs(Math.sin(ph)) * 0.008 : 0);
  r.body.rotation.x = P.pitch;
  r.lean.rotation.z = P.lean;

  // Gangart: diagonalt (venstre for + højre bag sammen)
  const g = moving ? Math.sin(ph) : 0;
  const lift = (v) => (moving ? Math.max(0, v) * 0.6 : 0);
  const legsSet = [
    ['fl', P.fU + g * 0.42, P.fL + lift(-Math.cos(ph))],
    ['fr', P.fU - g * 0.42, P.fL + lift(Math.cos(ph))],
    ['hl', P.hU - g * 0.42, P.hL + lift(Math.cos(ph))],
    ['hr', P.hU + g * 0.42, P.hL + lift(-Math.cos(ph))],
  ];
  for (const [key, up, low] of legsSet) {
    const leg = r.legs[key];
    let u = up, l = low;
    if (key === 'fr' && cat.state === 'groom') {
      // Løfter poten op til munden og slikker
      u = -2.4 + Math.sin(t * 7) * 0.1;
      l = 2.6;
    }
    // Negativ vinkel = benet svinger fremad. Kroppens hældning trækkes fra, så benene står lodret.
    leg.pivot.rotation.x = u - P.pitch;
    leg.knee.rotation.x = key[0] === 'h' ? l : -l * 0.6;
  }

  // Hoved
  let hp = P.hp, hr = P.hr;
  if (cat.state === 'groom') hp += Math.sin(t * 9) * 0.07;
  r.neck.rotation.x = -P.pitch * 0.85 + hp;
  r.head.rotation.y = cat.look;
  r.head.rotation.z = hr + (cat.state === 'rub' ? cat.rubSide * 0.45 : 0);
  if (moving) r.head.position.y = 0.075 + Math.sin(ph * 2) * 0.004;

  // Blink
  cat.blink -= dt;
  let eyeY = 1;
  if (cat.blink < 0.12) eyeY = 0.15;
  if (cat.blink < 0) cat.blink = 2 + Math.random() * 4;
  if (cat.state === 'lie') eyeY = Math.min(eyeY, 0.35);
  for (const e of r.eyes) e.scale.y = eyeY;

  // Hale
  r.tail.forEach((seg, i) => {
    if (i === 0) seg.rotation.x = P.up - P.pitch;
    else seg.rotation.x = P.curl / 9 * (i > 5 ? 1.8 : 0.6);
    const wave = Math.sin(t * P.sp - i * 0.55) * P.swish;
    seg.rotation.y = wave + (P.wrap / 10) * cat.wrapSide;
  });
}

// ---------------------------------------------------------------- Hjerne
// env: { getPath, randomSpot, rubSpots(), player, onMeow(cat) }
export class Cat {
  constructor(name, look, env, start) {
    this.name = name;
    this.env = env;
    this.mesh = buildCat(look);
    this.rig = this.mesh.userData.rig;
    this.mesh.position.copy(start);
    this.pose = { ...POSES.stand };
    this.state = 'idle';
    this.timer = 1 + Math.random() * 3;
    this.phase = Math.random() * 10;
    this.speedFactor = 1;
    this.moving = false;
    this.path = null;
    this.look = 0;
    this.lookTarget = 0;
    this.blink = Math.random() * 3;
    this.wrapSide = Math.random() < 0.5 ? -1 : 1;
    this.rubSide = 1;
    this.meowCd = 30 + Math.random() * 60;
  }

  go(target, speed = 1.1) {
    this.path = this.env.getPath(this.mesh.position, target);
    this.walkSpeed = speed;
  }

  decide() {
    const r = Math.random();
    if (r < 0.32) { this.state = 'walk'; this.go(this.env.randomSpot()); }
    else if (r < 0.55) {
      const spots = this.env.rubSpots();
      if (spots.length) {
        this.rubSpot = spots[Math.floor(Math.random() * spots.length)];
        this.state = 'toRub';
        this.go(this.rubSpot.start);
      } else { this.state = 'sit'; this.timer = 5; }
    } else if (r < 0.75) { this.state = 'sit'; this.timer = 4 + Math.random() * 6; }
    else if (r < 0.9) { this.state = 'lie'; this.timer = 10 + Math.random() * 12; }
    else { this.state = 'groom'; this.timer = 3 + Math.random() * 3; }
  }

  update(dt, t) {
    this.moving = false;
    const pos = this.mesh.position;

    if (this.state === 'walk' || this.state === 'toRub') {
      if (this.step(dt, this.walkSpeed)) {
        if (this.state === 'toRub') this.startRub();
        else { this.state = Math.random() < 0.6 ? 'sit' : 'idle'; this.timer = 3 + Math.random() * 5; }
      }
    } else if (this.state === 'rub') {
      // Går langsomt langs væggen frem og tilbage og læner sig ind mod den
      const s = this.rubSpot;
      const target = this.rubLeg % 2 === 0 ? s.end : s.start;
      const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
      if (d < 0.03) {
        this.rubLeg++;
        if (this.rubLeg >= 4) { this.state = Math.random() < 0.5 ? 'groom' : 'sit'; this.timer = 3 + Math.random() * 3; }
      } else {
        const st = Math.min(d, 0.35 * dt);
        pos.x += (dx / d) * st;
        pos.z += (dz / d) * st;
        this.turn(dx, dz, dt);
        this.moving = true;
        this.speedFactor = 0.45;
        this.rubSide = this.sideOf(s.normal);
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.state === 'lie') { this.state = 'stretch'; this.timer = 1.8; }
        else if (this.state === 'sit' && Math.random() < 0.35) { this.state = 'groom'; this.timer = 3 + Math.random() * 3; }
        else this.decide();
      }
    }

    // Kig rundt / kig på spilleren
    const pl = this.env.player.position;
    const dp = pl.distanceTo(pos);
    if (dp < 3 && this.state !== 'lie') {
      const ang = Math.atan2(pl.x - pos.x, pl.z - pos.z) - this.mesh.rotation.y;
      this.lookTarget = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(ang), Math.cos(ang))));
    } else if (Math.random() < dt * 0.3) this.lookTarget = (Math.random() - 0.5) * 1.2;
    this.look += (this.lookTarget - this.look) * Math.min(1, dt * 3);

    // Sjælden miav
    this.meowCd -= dt;
    if (dp < 2.5 && this.meowCd <= 0) {
      if (Math.random() < 0.35) {
        this.meowCd = 90 + Math.random() * 90;
        this.env.onMeow(this);
      } else this.meowCd = 20 + Math.random() * 20;
    }

    // Glid mod mål-stillingen
    const key = this.state === 'toRub' || this.state === 'walk' ? (this.moving ? 'walk' : 'stand')
      : this.state === 'rub' ? 'rub' : this.state === 'idle' ? 'stand' : this.state;
    const target = { ...POSES[key] };
    if (key === 'rub') target.lean = -this.rubSide * 0.32;
    const a = Math.min(1, dt * 5);
    for (const kk of KEYS) this.pose[kk] += (target[kk] - this.pose[kk]) * a;
    applyPose(this, this.pose, t, dt);
  }

  step(dt, speed) {
    if (!this.path || !this.path.length) return true;
    const pos = this.mesh.position;
    const tgt = this.path[0];
    const dx = tgt.x - pos.x, dz = tgt.z - pos.z, d = Math.hypot(dx, dz);
    const st = speed * dt;
    this.moving = true;
    this.speedFactor = speed / 1.1;
    if (d <= st) { pos.x = tgt.x; pos.z = tgt.z; this.path.shift(); return this.path.length === 0; }
    pos.x += (dx / d) * st;
    pos.z += (dz / d) * st;
    this.turn(dx, dz, dt);
    return false;
  }

  turn(dx, dz, dt) {
    const target = Math.atan2(dx, dz);
    let diff = target - this.mesh.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.mesh.rotation.y += diff * Math.min(1, dt * 8);
  }

  // +1 hvis væggen er på kattens venstre side (lokal +x), ellers -1
  sideOf(normal) {
    const a = this.mesh.rotation.y;
    const lx = Math.cos(a), lz = -Math.sin(a);
    return -(normal.x * lx + normal.z * lz) > 0 ? 1 : -1;
  }

  startRub() {
    this.state = 'rub';
    this.rubLeg = 0;
  }
}
