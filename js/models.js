// 3D-modeller: personer, katte og møbler bygget af simple, bløde former.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../lib/RoundedBoxGeometry.js';

const matCache = new Map();
export function mat(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  }
  return matCache.get(color);
}

export function rbox(w, h, d, color, r = 0.06) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function mesh(geo, color, shadow = true) {
  const m = new THREE.Mesh(geo, mat(color));
  m.castShadow = shadow;
  return m;
}

// ---------------------------------------------------------------- Personer
// opts: skin, hair, hairStyle ('pony'|'bun'|'short'|'long'), top, vest, bottom ('skirt'|'pants'), bottomColor, apron
export function makePerson(opts) {
  const o = Object.assign({
    skin: '#f6c9a8', hair: '#5a3825', hairStyle: 'short', top: '#ffffff',
    vest: null, bottom: 'pants', bottomColor: '#3a3f55', apron: null, shoes: '#222222',
  }, opts);

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Ben (pivot ved hoften)
  const legs = [];
  for (const sx of [-0.08, 0.08]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.42, 0);
    const leg = mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.38, 10), o.bottom === 'skirt' ? o.skin : o.bottomColor);
    leg.position.y = -0.19;
    const shoe = mesh(new THREE.SphereGeometry(0.065, 10, 8), o.shoes);
    shoe.scale.set(1, 0.6, 1.5);
    shoe.position.set(0, -0.39, 0.03);
    pivot.add(leg, shoe);
    body.add(pivot);
    legs.push(pivot);
  }

  // Underdel
  if (o.bottom === 'skirt') {
    const skirt = mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.26, 16), o.bottomColor);
    skirt.position.y = 0.46;
    body.add(skirt);
  } else {
    const hips = mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.2, 16), o.bottomColor);
    hips.position.y = 0.48;
    body.add(hips);
  }

  // Overkrop
  const torso = mesh(new THREE.CapsuleGeometry(0.155, 0.2, 6, 16), o.top);
  torso.position.y = 0.72;
  body.add(torso);

  if (o.vest) {
    const vest = mesh(new THREE.CapsuleGeometry(0.163, 0.16, 6, 16), o.vest);
    vest.position.y = 0.7;
    body.add(vest);
    const shirt = mesh(new THREE.BoxGeometry(0.09, 0.2, 0.04), o.top);
    shirt.position.set(0, 0.8, 0.15);
    body.add(shirt);
  }
  if (o.apron) {
    const apron = mesh(new THREE.BoxGeometry(0.24, 0.36, 0.03), o.apron);
    apron.position.set(0, 0.58, 0.165);
    body.add(apron);
  }

  // Arme (pivot ved skulderen)
  const arms = [];
  for (const sx of [-0.2, 0.2]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.86, 0);
    const arm = mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 8), o.vest && false ? o.vest : o.top);
    arm.position.y = -0.14;
    const hand = mesh(new THREE.SphereGeometry(0.05, 10, 8), o.skin);
    hand.position.y = -0.29;
    pivot.add(arm, hand);
    pivot.rotation.z = sx > 0 ? 0.12 : -0.12;
    body.add(pivot);
    arms.push(pivot);
  }

  // Hoved
  const head = mesh(new THREE.SphereGeometry(0.2, 20, 16), o.skin);
  head.position.y = 1.1;
  body.add(head);
  for (const sx of [-0.07, 0.07]) {
    const eye = mesh(new THREE.SphereGeometry(0.025, 8, 6), '#2a2a2a', false);
    eye.position.set(sx, 1.11, 0.185);
    body.add(eye);
  }

  // Hår
  const cap = mesh(new THREE.SphereGeometry(0.215, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), o.hair);
  cap.position.set(0, 1.12, -0.015);
  cap.rotation.x = -0.25;
  body.add(cap);
  const back = mesh(new THREE.SphereGeometry(0.205, 16, 12), o.hair);
  back.position.set(0, 1.08, -0.05);
  back.scale.set(1, 0.95, 0.9);
  body.add(back);

  if (o.hairStyle === 'pony') {
    const tie = mesh(new THREE.SphereGeometry(0.075, 12, 10), o.hair);
    tie.position.set(0, 1.24, -0.19);
    const tail = mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 10), o.hair);
    tail.position.set(0, 1.12, -0.26);
    tail.rotation.x = 0.35;
    body.add(tie, tail);
  } else if (o.hairStyle === 'bun') {
    const bun = mesh(new THREE.SphereGeometry(0.1, 14, 10), o.hair);
    bun.position.set(0, 1.3, -0.08);
    body.add(bun);
  } else if (o.hairStyle === 'long') {
    const long = mesh(new THREE.CapsuleGeometry(0.17, 0.22, 4, 12), o.hair);
    long.position.set(0, 0.95, -0.1);
    long.scale.set(1, 1, 0.55);
    body.add(long);
  }

  root.userData = { body, legs, arms, phase: Math.random() * 10 };
  return root;
}

// Gå-animation: speed 0..1
export function animatePerson(p, dt, moving) {
  const u = p.userData;
  if (moving) u.phase += dt * 11;
  const s = moving ? Math.sin(u.phase) : 0;
  u.legs[0].rotation.x = s * 0.55;
  u.legs[1].rotation.x = -s * 0.55;
  u.arms[0].rotation.x = -s * 0.5;
  u.arms[1].rotation.x = s * 0.5;
  u.body.position.y = moving ? Math.abs(Math.cos(u.phase)) * 0.03 : 0;
}

// ---------------------------------------------------------------- Katte
// opts: fur, mask, ears, paws, tail, eyes, fluffy, slim
export function makeCat(o) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const s = o.fluffy ? 1.15 : 1;
  const slim = o.slim ? 0.82 : 1;

  const torso = mesh(new THREE.SphereGeometry(0.2, 16, 12), o.fur);
  torso.scale.set(0.95 * s * slim, 0.85 * s, 1.55 * s);
  torso.position.y = 0.24;
  body.add(torso);

  if (o.fluffy) {
    const chest = mesh(new THREE.SphereGeometry(0.16, 14, 10), o.chest || o.fur);
    chest.position.set(0, 0.28, 0.2);
    body.add(chest);
  }

  const head = mesh(new THREE.SphereGeometry(0.15, 16, 12), o.fur);
  head.position.set(0, 0.42, 0.3);
  head.scale.set(1.08 * (o.fluffy ? 1.08 : 1), 0.95, 0.95);
  body.add(head);

  if (o.mask) {
    const mask = mesh(new THREE.SphereGeometry(0.1, 14, 10), o.mask);
    mask.position.set(0, 0.4, 0.385);
    mask.scale.set(1.05, 0.9, 0.55);
    body.add(mask);
  }

  for (const sx of [-0.075, 0.075]) {
    const ear = mesh(new THREE.ConeGeometry(0.055, 0.12, 8), o.ears || o.fur);
    ear.position.set(sx, 0.56, 0.28);
    ear.rotation.z = sx > 0 ? -0.25 : 0.25;
    body.add(ear);
    const eye = mesh(new THREE.SphereGeometry(0.026, 10, 8), o.eyes, false);
    eye.position.set(sx * 0.75, 0.45, 0.43);
    body.add(eye);
    const pupil = mesh(new THREE.SphereGeometry(0.012, 6, 6), '#111111', false);
    pupil.position.set(sx * 0.75, 0.45, 0.452);
    body.add(pupil);
  }
  const nose = mesh(new THREE.SphereGeometry(0.016, 6, 6), '#c98a8a', false);
  nose.position.set(0, 0.405, 0.445);
  body.add(nose);

  const legs = [];
  for (const [lx, lz] of [[-0.09, 0.17], [0.09, 0.17], [-0.09, -0.17], [0.09, -0.17]]) {
    const pivot = new THREE.Group();
    pivot.position.set(lx * slim, 0.2, lz * s);
    const leg = mesh(new THREE.CylinderGeometry(0.035 * s, 0.035 * s, 0.2, 8), o.paws || o.fur);
    leg.position.y = -0.1;
    pivot.add(leg);
    body.add(pivot);
    legs.push(pivot);
  }

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.28, -0.3 * s);
  const tail = mesh(new THREE.CapsuleGeometry(o.fluffy ? 0.05 : 0.032, 0.3, 4, 8), o.tail || o.fur);
  tail.position.set(0, 0.15, -0.08);
  tail.rotation.x = -0.5;
  tailPivot.add(tail);
  body.add(tailPivot);

  root.userData = { body, legs, tailPivot, phase: Math.random() * 10 };
  return root;
}

export function animateCat(c, dt, moving, t) {
  const u = c.userData;
  if (moving) u.phase += dt * 12;
  const s = moving ? Math.sin(u.phase) : 0;
  u.legs[0].rotation.x = s * 0.6;
  u.legs[3].rotation.x = s * 0.6;
  u.legs[1].rotation.x = -s * 0.6;
  u.legs[2].rotation.x = -s * 0.6;
  u.tailPivot.rotation.z = Math.sin(t * 2 + u.phase) * 0.35;
}

// ---------------------------------------------------------------- Møbler
export function makeBed(color = '#f7b8c8') {
  const g = new THREE.Group();
  const frame = rbox(1.5, 0.3, 2.0, '#f0a030', 0.05);
  frame.position.y = 0.15;
  const mattress = rbox(1.4, 0.18, 1.9, '#ffffff', 0.08);
  mattress.position.y = 0.38;
  const blanket = rbox(1.44, 0.1, 1.3, color, 0.05);
  blanket.position.set(0, 0.45, 0.3);
  const head = rbox(1.5, 0.7, 0.12, '#f0a030', 0.05);
  head.position.set(0, 0.35, -1.0);
  g.add(frame, mattress, blanket, head);
  for (const px of [-0.35, 0.35]) {
    const pillow = rbox(0.55, 0.12, 0.35, '#fde3ec', 0.06);
    pillow.position.set(px, 0.52, -0.7);
    g.add(pillow);
  }
  return g;
}

export function makePlant() {
  const g = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.3, 12), '#5a5f66');
  pot.position.y = 0.15;
  g.add(pot);
  for (let i = 0; i < 6; i++) {
    const leaf = mesh(new THREE.SphereGeometry(0.13, 8, 6), i % 2 ? '#3f9b3a' : '#52b447');
    const a = (i / 6) * Math.PI * 2;
    leaf.position.set(Math.cos(a) * 0.12, 0.42 + (i % 3) * 0.06, Math.sin(a) * 0.12);
    leaf.scale.set(1, 1.5, 0.6);
    leaf.rotation.y = a;
    g.add(leaf);
  }
  return g;
}

export function makeBucket() {
  const b = mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.26, 14), '#6fb3b8');
  b.position.y = 0.13;
  const g = new THREE.Group();
  g.add(b);
  return g;
}

export function makeToilet() {
  const g = new THREE.Group();
  const bowl = mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.35, 14), '#f4f6f8');
  bowl.position.set(0, 0.18, 0.05);
  const seat = mesh(new THREE.TorusGeometry(0.15, 0.04, 6, 14), '#e6e9ee');
  seat.rotation.x = Math.PI / 2;
  seat.position.set(0, 0.37, 0.05);
  const tank = rbox(0.42, 0.42, 0.16, '#8fc4ea', 0.04);
  tank.position.set(0, 0.45, -0.2);
  g.add(bowl, seat, tank);
  return g;
}

export function makeTreadmill() {
  const g = new THREE.Group();
  const base = rbox(0.7, 0.14, 1.5, '#3d4250', 0.05);
  base.position.y = 0.07;
  const belt = rbox(0.56, 0.04, 1.3, '#222631', 0.02);
  belt.position.y = 0.15;
  const post = rbox(0.08, 0.9, 0.08, '#8a90a0', 0.03);
  post.position.set(-0.28, 0.55, -0.62);
  const post2 = post.clone();
  post2.position.x = 0.28;
  const panel = rbox(0.66, 0.2, 0.15, '#5fb7e6', 0.04);
  panel.position.set(0, 1.0, -0.6);
  g.add(base, belt, post, post2, panel);
  return g;
}

export function makeDumbbellRack() {
  const g = new THREE.Group();
  const rack = rbox(1.2, 0.5, 0.4, '#3d4250', 0.04);
  rack.position.y = 0.25;
  g.add(rack);
  for (let i = 0; i < 4; i++) {
    const bell = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10), i % 2 ? '#e2574c' : '#2e2e2e');
    bell.rotation.z = Math.PI / 2;
    bell.position.set(-0.42 + i * 0.28, 0.56, 0);
    g.add(bell);
  }
  return g;
}

export function makeMoneyStack(count) {
  const g = new THREE.Group();
  for (let i = 0; i < count; i++) {
    const bundle = rbox(0.42, 0.1, 0.24, i % 2 ? '#3ccf4e' : '#35bd46', 0.03);
    const col = i % 4;
    const layer = Math.floor(i / 4);
    bundle.position.set((col % 2) * 0.44 - 0.22, 0.05 + layer * 0.105, Math.floor(col / 2) * 0.26 - 0.13);
    g.add(bundle);
  }
  return g;
}

// Flad 2D-pil (peger nedad) der er trukket ud i 3D, med hvid kant
export function makeArrow() {
  const g = new THREE.Group();
  const shape = (k) => {
    const sh = new THREE.Shape();
    const hw = 0.38 * k, sw = 0.15 * k, hh = 0.42 * k, top = 0.5 * k;
    sh.moveTo(0, -hh + (1 - k) * 0.25);   // spids
    sh.lineTo(hw, 0);
    sh.lineTo(sw, 0);
    sh.lineTo(sw, top);
    sh.lineTo(-sw, top);
    sh.lineTo(-sw, 0);
    sh.lineTo(-hw, 0);
    sh.closePath();
    return sh;
  };
  const extrude = (k, depth, color, z) => {
    const geo = new THREE.ExtrudeGeometry(shape(k), { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 });
    geo.translate(0, 0, -depth / 2 + z);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
    m.castShadow = false;
    return m;
  };
  const outline = extrude(1.18, 0.08, '#ffffff', 0);
  outline.userData.outline = true;
  outline.position.y = 0.02;
  const front = extrude(1, 0.16, '#2fd14a', 0);
  g.add(outline, front);
  // Løft så spidsen er nederst ved y=0
  g.children.forEach((c) => { c.position.y += 0.42; });
  return g;
}

// ---------------------------------------------------------------- Pengeskab
// setCash(0..1) viser hvor fyldt skabet er (bundter indeni og ovenpå).
export function makeSafe() {
  const g = new THREE.Group();
  const W = 0.8, H = 0.95, D = 0.7, t = 0.07;
  const steel = '#4a5568', inside = '#262b35';
  const panel = (w, h, d, x, y, z, c = steel) => {
    const m = rbox(w, h, d, c, 0.025);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  panel(W, H, t, 0, H / 2, -D / 2 + t / 2);            // bagside
  panel(t, H, D, -W / 2 + t / 2, H / 2, 0);            // venstre
  panel(t, H, D, W / 2 - t / 2, H / 2, 0);             // højre
  panel(W, t, D, 0, H - t / 2, 0);                     // top
  panel(W, t, D, 0, t / 2, 0);                         // bund
  panel(W - 2 * t, 0.03, D - t, 0, H / 2, 0.01, '#3a414e'); // hylde
  const back = panel(W - 2 * t, H - 2 * t, 0.01, 0, H / 2, -D / 2 + t + 0.01, inside);
  back.castShadow = false;
  // Fødder
  for (const sx of [-1, 1]) panel(0.12, 0.05, 0.12, sx * (W / 2 - 0.1), -0.02, 0.2, '#2a2f3a');

  // Åben dør med drejeknap og håndtag
  const hinge = new THREE.Group();
  hinge.position.set(-W / 2, 0, D / 2);
  hinge.rotation.y = -2.6;
  const door = rbox(W, H, 0.08, steel, 0.03);
  door.position.set(W / 2, H / 2, 0.04);
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 20), mat('#d9b44a'));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(W / 2, H / 2 + 0.1, 0.1);
  const handle = rbox(0.05, 0.22, 0.05, '#d9b44a', 0.02);
  handle.position.set(W / 2 + 0.2, H / 2 - 0.12, 0.1);
  hinge.add(door, dial, handle);
  g.add(hinge);

  // Pengebundter
  const slots = [];
  for (const shelfY of [t + 0.05, H / 2 + 0.06]) {
    for (let col = 0; col < 2; col++) {
      for (let layer = 0; layer < 3; layer++) {
        slots.push([-0.15 + col * 0.31, shelfY + layer * 0.075, 0.03]);
      }
    }
  }
  for (let i = 0; i < 6; i++) slots.push([-0.17 + (i % 2) * 0.34, H + 0.05 + Math.floor(i / 2) * 0.09, 0]);
  const bundles = slots.map(([x, y, z], i) => {
    const b = rbox(0.28, 0.07, 0.2, i % 2 ? '#3ccf4e' : '#35bd46', 0.02);
    const band = rbox(0.06, 0.075, 0.205, '#f2e6b8', 0.01);
    b.add(band);
    b.position.set(x, y, z);
    b.visible = false;
    g.add(b);
    return b;
  });
  g.userData.cash = 0;
  g.userData.setCash = (f) => {
    const n = Math.round(Math.max(0, Math.min(1, f)) * bundles.length);
    bundles.forEach((b, i) => { b.visible = i < n || (f > 0 && i === 0); });
  };
  return g;
}
