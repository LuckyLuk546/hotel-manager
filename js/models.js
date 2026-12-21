// 3D-modeller: personer, katte og møbler bygget af simple, bløde former.
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../lib/RoundedBoxGeometry.js';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';

const matCache = new Map();
export function mat(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  }
  return matCache.get(color);
}

const rboxGeoCache = new Map();
export function rbox(w, h, d, color, r = 0.06) {
  const rr = Math.min(r, w / 2, h / 2, d / 2);
  const key = [w, h, d, rr].map((v) => v.toFixed(3)).join();
  if (!rboxGeoCache.has(key)) rboxGeoCache.set(key, new RoundedBoxGeometry(w, h, d, 2, rr));
  const m = new THREE.Mesh(rboxGeoCache.get(key), mat(color));
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function mesh(geo, color, shadow = true) {
  const m = new THREE.Mesh(geo, mat(color));
  m.castShadow = shadow;
  return m;
}

// ---------------------------------------------------------------- Ydelse
// Slår alle ikke-bevægelige dele under 'group' sammen til én del pr. materiale.
// 'group' skal stå i origo, når den kaldes (bruges når en figur bygges).
export function mergeInto(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const remove = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== group; p = p.parent) if (p.userData.dynamic) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) return;
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = m.uuid + (o.castShadow ? 'c' : '');
    if (!buckets.has(key)) buckets.set(key, { m, cast: o.castShadow, geos: [] });
    buckets.get(key).geos.push(g);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, b.m);
    mesh.castShadow = b.cast;
    group.add(mesh);
  }
}

// ---------------------------------------------------------------- Personer
// opts: skin, hair, hairStyle ('pony'|'bun'|'short'|'spiky'|'long'|'bob'|'curly'),
//       top, vest, bottom ('skirt'|'pants'), bottomColor, apron, shoes, glasses
const basic = (c) => new THREE.MeshBasicMaterial({ color: c });
function part(geo, material, shadow = true) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = shadow;
  return m;
}
// En hårlok: en strakt kugle, roteret og placeret i forhold til hovedets midte
function lock(group, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
  const l = part(new THREE.SphereGeometry(0.1, 14, 10), m);
  l.scale.set(sx, sy, sz);
  l.position.set(x, y, z);
  l.rotation.set(rx, ry, rz);
  group.add(l);
  return l;
}

function buildHair(head, style, color) {
  const m = mat(color);
  const hi = mat('#' + new THREE.Color(color).offsetHSL(0, 0, 0.14).getHexString());
  const tie = mat('#e2463c');
  const out = { pony: [] };

  // Kalot der dækker issen og bagsiden
  const cap = part(new THREE.SphereGeometry(0.218, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), m);
  cap.position.set(0, 0.012, -0.012);
  cap.rotation.x = -0.32;
  head.add(cap);
  const back = part(new THREE.SphereGeometry(0.212, 18, 14), m);
  back.position.set(0, -0.02, -0.045);
  back.scale.set(1.0, 0.95, 0.88);
  head.add(back);
  // Glans-stribe
  const shine = part(new THREE.TorusGeometry(0.17, 0.012, 6, 20, Math.PI * 0.55), hi, false);
  shine.rotation.set(-0.15, 0, Math.PI * 0.22);
  shine.position.set(0, 0.07, 0.02);
  if (style !== 'curly') head.add(shine);

  const bangs = () => {
    // Pandehår som fejer til siden
    lock(head, m, 0.75, 0.5, 0.42, -0.08, 0.13, 0.15, 0.5, 0, 0.6);
    lock(head, m, 0.8, 0.48, 0.42, 0.0, 0.14, 0.16, 0.55, 0, 0.35);
    lock(head, m, 0.7, 0.45, 0.4, 0.09, 0.12, 0.15, 0.5, 0, 0.1);
    // Sidelokker foran ørerne
    lock(head, m, 0.32, 0.85, 0.4, -0.185, -0.02, 0.06, 0, 0, 0.1);
    lock(head, m, 0.32, 0.85, 0.4, 0.185, -0.02, 0.06, 0, 0, -0.1);
  };

  if (style === 'pony') {
    bangs();
    const tieRing = part(new THREE.TorusGeometry(0.045, 0.016, 8, 14), tie);
    tieRing.position.set(0, 0.12, -0.2);
    tieRing.rotation.x = 0.9;
    head.add(tieRing);
    // Hestehale: kæde af led der kan svinge
    let parent = new THREE.Group();
    parent.userData.dynamic = true;
    parent.position.set(0, 0.14, -0.21);
    head.add(parent);
    const root = parent;
    const sizes = [[0.7, 1.15, 0.68], [0.78, 1.2, 0.72], [0.72, 1.15, 0.66], [0.6, 1.05, 0.55], [0.42, 0.9, 0.4], [0.25, 0.7, 0.25]];
    sizes.forEach(([sx, sy, sz], i) => {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0 : -0.1, 0);
      seg.rotation.x = i === 0 ? 1.1 : -0.2;
      lock(seg, m, sx, sy, sz, 0, -0.06, 0);
      parent.add(seg);
      out.pony.push(seg);
      parent = seg;
    });
    out.ponyRoot = root;
  } else if (style === 'bun') {
    bangs();
    const bun = part(new THREE.SphereGeometry(0.105, 16, 12), m);
    bun.position.set(0, 0.2, -0.1);
    head.add(bun);
    const wrap = part(new THREE.TorusGeometry(0.075, 0.018, 8, 18), hi);
    wrap.position.set(0, 0.17, -0.09);
    wrap.rotation.x = 1.2;
    head.add(wrap);
  } else if (style === 'short') {
    for (let i = 0; i < 7; i++) {
      const a = -1.2 + (i / 6) * 2.4;
      lock(head, m, 0.45, 0.5, 0.75, Math.sin(a) * 0.12, 0.17 - Math.abs(a) * 0.03, Math.cos(a) * 0.08 + 0.02, -0.6, a * 0.4, -a * 0.3);
    }
    lock(head, m, 0.9, 0.4, 0.45, 0.02, 0.13, 0.15, 0.5, 0, 0.3);
  } else if (style === 'spiky') {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      const spike = part(new THREE.ConeGeometry(0.055, 0.16, 8), m);
      spike.position.set(Math.sin(a) * 0.11, 0.17, Math.cos(a) * 0.1 - 0.02);
      spike.rotation.set(Math.cos(a) * 0.7 - 0.2, 0, -Math.sin(a) * 0.7);
      head.add(spike);
    }
    const top = part(new THREE.ConeGeometry(0.06, 0.18, 8), m);
    top.position.set(0, 0.23, 0);
    head.add(top);
  } else if (style === 'long') {
    bangs();
    const mass = part(new THREE.CapsuleGeometry(0.17, 0.22, 6, 14), m);
    mass.position.set(0, -0.15, -0.1);
    mass.scale.set(1.12, 1, 0.55);
    head.add(mass);
    for (const sx of [-1, 1]) {
      lock(head, m, 0.42, 1.5, 0.45, sx * 0.17, -0.18, 0.03, 0.1, 0, sx * 0.08);
      lock(head, m, 0.45, 0.45, 0.5, sx * 0.19, -0.33, 0.06, 0, 0, sx * -0.6); // krøllet spids
    }
  } else if (style === 'bob') {
    // Bob: hår rundt om siderne og bagpå, men åbent foran ansigtet
    const bobMat = new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });
    const bob = part(new THREE.SphereGeometry(0.235, 22, 16, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.72), bobMat);
    bob.position.set(0, -0.01, -0.02);
    bob.scale.set(1.05, 1.0, 0.97);
    head.add(bob);
    // Lige pandehår
    lock(head, m, 1.55, 0.42, 0.5, 0, 0.12, 0.13, 0.35, 0, 0);
  } else if (style === 'curly') {
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * 1.25;
      const r = 0.2;
      const c = part(new THREE.SphereGeometry(0.06 + Math.random() * 0.025, 10, 8), i % 4 ? m : hi);
      c.position.set(Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r + 0.02, Math.sin(b) * Math.sin(a) * r - 0.04);
      if (c.position.z > 0.12 && c.position.y < 0.08) c.position.z = 0.1;
      head.add(c);
    }
  }
  return out;
}

export function makePerson(opts) {
  const o = Object.assign({
    skin: '#f6c9a8', hair: '#5a3825', hairStyle: 'short', top: '#ffffff',
    vest: null, bottom: 'pants', bottomColor: '#3a3f55', apron: null, shoes: '#2a2a2a', glasses: false,
  }, opts);
  const skin = mat(o.skin);
  const skinDark = mat('#' + new THREE.Color(o.skin).offsetHSL(0, 0.05, -0.08).getHexString());

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Ben (pivot ved hoften) med sko
  const legs = [];
  for (const sx of [-0.08, 0.08]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.42, 0);
    const leg = part(new THREE.CapsuleGeometry(0.05, 0.28, 4, 10), o.bottom === 'skirt' ? skin : mat(o.bottomColor));
    leg.position.y = -0.18;
    const shoe = part(new THREE.SphereGeometry(0.065, 12, 8), mat(o.shoes));
    shoe.scale.set(1, 0.6, 1.55);
    shoe.position.set(0, -0.375, 0.035);
    const sole = part(new THREE.BoxGeometry(0.11, 0.02, 0.19), mat('#f3efe8'), false);
    sole.position.set(0, -0.41, 0.035);
    pivot.add(leg, shoe, sole);
    body.add(pivot);
    legs.push(pivot);
  }

  // Underdel
  if (o.bottom === 'skirt') {
    const skirt = part(new THREE.CylinderGeometry(0.15, 0.215, 0.27, 20), mat(o.bottomColor));
    skirt.position.y = 0.46;
    const hem = part(new THREE.TorusGeometry(0.212, 0.012, 6, 24), mat('#' + new THREE.Color(o.bottomColor).offsetHSL(0, 0, 0.12).getHexString()), false);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.33;
    body.add(skirt, hem);
  } else {
    const hips = part(new THREE.CylinderGeometry(0.155, 0.165, 0.2, 18), mat(o.bottomColor));
    hips.position.y = 0.48;
    const belt = part(new THREE.CylinderGeometry(0.158, 0.158, 0.035, 18), mat('#3a2a1e'), false);
    belt.position.y = 0.575;
    const buckle = part(new THREE.BoxGeometry(0.045, 0.035, 0.01), mat('#e8b630'), false);
    buckle.position.set(0, 0.575, 0.158);
    body.add(hips, belt, buckle);
  }

  // Overkrop
  const torso = part(new THREE.CapsuleGeometry(0.155, 0.2, 6, 18), mat(o.top));
  torso.position.y = 0.72;
  body.add(torso);
  const collar = part(new THREE.TorusGeometry(0.075, 0.022, 6, 16), mat(o.top), false);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.9;
  body.add(collar);
  if (o.vest) {
    const vest = part(new THREE.CapsuleGeometry(0.163, 0.16, 6, 18), mat(o.vest));
    vest.position.y = 0.7;
    body.add(vest);
    const shirt = part(new THREE.BoxGeometry(0.085, 0.2, 0.04), mat(o.top), false);
    shirt.position.set(0, 0.8, 0.152);
    body.add(shirt);
    for (let i = 0; i < 3; i++) {
      const btn = part(new THREE.SphereGeometry(0.012, 6, 6), mat('#e8b630'), false);
      btn.position.set(0.055, 0.66 + i * 0.06, 0.16);
      body.add(btn);
    }
    const tieKnot = part(new THREE.SphereGeometry(0.02, 8, 6), mat(o.vest), false);
    tieKnot.position.set(0, 0.885, 0.135);
    body.add(tieKnot);
  }
  if (o.apron) {
    const apron = part(new THREE.BoxGeometry(0.24, 0.36, 0.03), mat(o.apron));
    apron.position.set(0, 0.58, 0.165);
    const pocket = part(new THREE.BoxGeometry(0.12, 0.07, 0.01), mat('#dfe7ee'), false);
    pocket.position.set(0, 0.52, 0.182);
    body.add(apron, pocket);
  }

  // Arme
  const arms = [];
  for (const sx of [-0.2, 0.2]) {
    const pivot = new THREE.Group();
    pivot.position.set(sx, 0.86, 0);
    const sleeve = part(new THREE.CapsuleGeometry(0.05, 0.1, 4, 10), mat(o.top));
    sleeve.position.y = -0.07;
    const arm = part(new THREE.CapsuleGeometry(0.038, 0.12, 4, 10), skin);
    arm.position.y = -0.19;
    const hand = part(new THREE.SphereGeometry(0.048, 10, 8), skin);
    hand.position.y = -0.29;
    pivot.add(sleeve, arm, hand);
    pivot.rotation.z = sx > 0 ? 0.12 : -0.12;
    body.add(pivot);
    arms.push(pivot);
  }

  // Hals og hoved
  const neck = part(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 10), skin);
  neck.position.y = 0.92;
  body.add(neck);
  const head = new THREE.Group();
  head.position.y = 1.1;
  body.add(head);
  const skull = part(new THREE.SphereGeometry(0.2, 24, 18), skin);
  skull.scale.set(1, 1.02, 0.98);
  head.add(skull);
  for (const sx of [-1, 1]) {
    const ear = part(new THREE.SphereGeometry(0.045, 10, 8), skin);
    ear.scale.set(0.45, 0.8, 0.6);
    ear.position.set(sx * 0.196, -0.01, 0.0);
    head.add(ear);
    // Øjne: mørke ovaler med glimt
    const eye = part(new THREE.SphereGeometry(0.03, 12, 10), mat('#2b1d14'), false);
    eye.scale.set(0.78, 1.12, 0.5);
    eye.position.set(sx * 0.07, 0.01, 0.178);
    const glint = part(new THREE.SphereGeometry(0.009, 6, 6), basic('#ffffff'), false);
    glint.position.set(sx * 0.07 + 0.01, 0.025, 0.193);
    // Øjenbryn
    const brow = part(new THREE.CapsuleGeometry(0.008, 0.045, 3, 6), mat(o.hair), false);
    brow.rotation.z = Math.PI / 2 + sx * 0.15;
    brow.position.set(sx * 0.07, 0.072, 0.18);
    // Rosa kinder
    const blush = new THREE.Mesh(new THREE.CircleGeometry(0.03, 14), new THREE.MeshBasicMaterial({ color: '#ff8f8f', transparent: true, opacity: 0.4, depthWrite: false }));
    blush.position.set(sx * 0.115, -0.04, 0.165);
    blush.rotation.y = sx * 0.6;
    head.add(eye, glint, brow, blush);
  }
  const nose = part(new THREE.SphereGeometry(0.02, 8, 6), skinDark, false);
  nose.position.set(0, -0.025, 0.198);
  const smile = part(new THREE.TorusGeometry(0.032, 0.007, 6, 14, Math.PI), mat('#a2433d'), false);
  smile.rotation.z = Math.PI;
  smile.position.set(0, -0.07, 0.183);
  head.add(nose, smile);
  if (o.glasses) {
    for (const sx of [-1, 1]) {
      const lens = part(new THREE.TorusGeometry(0.038, 0.007, 6, 16), mat('#2a2a2a'), false);
      lens.position.set(sx * 0.07, 0.01, 0.2);
      head.add(lens);
    }
    const bridge = part(new THREE.BoxGeometry(0.05, 0.008, 0.008), mat('#2a2a2a'), false);
    bridge.position.set(0, 0.015, 0.205);
    head.add(bridge);
  }
  const hair = buildHair(head, o.hairStyle, o.hair);

  for (const l of legs) l.userData.dynamic = true;
  for (const a of arms) a.userData.dynamic = true;
  mergeInto(body);
  root.userData = { body, legs, arms, head, hair, phase: Math.random() * 10 };
  return root;
}

export function animatePerson(p, dt, moving) {
  const u = p.userData;
  if (moving) u.phase += dt * 11;
  const s = moving ? Math.sin(u.phase) : 0;
  u.legs[0].rotation.x = s * 0.55;
  u.legs[1].rotation.x = -s * 0.55;
  u.arms[0].rotation.x = -s * 0.5;
  u.arms[1].rotation.x = s * 0.5;
  u.body.position.y = moving ? Math.abs(Math.cos(u.phase)) * 0.03 : 0;
  // Hestehalen svinger
  if (u.hair && u.hair.pony.length) {
    u.idle = (u.idle || 0) + dt;
    const sway = moving ? Math.sin(u.phase) * 0.08 : Math.sin(u.idle * 1.8) * 0.02;
    const bounce = moving ? Math.abs(Math.cos(u.phase)) * 0.06 : 0;
    u.hair.pony.forEach((seg, i) => {
      seg.rotation.z = sway * (0.3 + i * 0.12);
      seg.rotation.x = (i === 0 ? 1.1 + bounce : -0.2 - bounce * 0.3);
    });
  }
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
// Lukket pengeskab med vault-hjul i guld. userData.wheel kan drejes.
export function makeSafe() {
  const g = new THREE.Group();
  const W = 0.82, H = 0.98, D = 0.72;
  const steel = '#3f4756', gold = mat('#e2b13c'), goldDark = mat('#b8862a');
  const body = rbox(W, H, D, steel, 0.06);
  body.position.y = H / 2 + 0.04;
  g.add(body);
  // Fødder
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const f = rbox(0.1, 0.06, 0.1, '#23272f', 0.02);
    f.position.set(sx * (W / 2 - 0.09), 0.03, sz * (D / 2 - 0.09));
    g.add(f);
  }
  // Dør på fronten (lidt hævet) med kant
  const doorFrame = rbox(W - 0.1, H - 0.12, 0.04, '#2f3542', 0.03);
  doorFrame.position.set(0, H / 2 + 0.04, D / 2 + 0.005);
  const door = rbox(W - 0.16, H - 0.18, 0.05, '#4d5668', 0.04);
  door.position.set(0, H / 2 + 0.04, D / 2 + 0.025);
  g.add(doorFrame, door);
  // Hængsler
  for (const y of [0.25, 0.8]) {
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.12, 12), goldDark);
    hinge.position.set(-W / 2 + 0.06, y, D / 2 + 0.04);
    g.add(hinge);
  }
  // Vault-hjul
  const wheel = new THREE.Group();
  wheel.position.set(0.02, H / 2 + 0.1, D / 2 + 0.07);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 28), gold);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 18), gold);
  hub.rotation.x = Math.PI / 2;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), goldDark);
  cap.position.z = 0.03;
  wheel.add(ring, hub, cap);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.2, 8), gold);
    spoke.rotation.z = a;
    spoke.position.set(-Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), gold);
    knob.position.set(-Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0);
    wheel.add(spoke, knob);
  }
  wheel.children.forEach((c) => { c.castShadow = true; });
  g.add(wheel);
  // Kodelås og håndtag
  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 20), mat('#cfd4dc'));
  dial.rotation.x = Math.PI / 2;
  dial.position.set(0.02, H / 2 + 0.36, D / 2 + 0.06);
  const handle = rbox(0.05, 0.2, 0.05, '#e2b13c', 0.02);
  handle.position.set(W / 2 - 0.13, H / 2 - 0.15, D / 2 + 0.07);
  const plate = rbox(0.3, 0.07, 0.01, '#e2b13c', 0.01);
  plate.position.set(0.02, 0.2, D / 2 + 0.055);
  g.add(dial, handle, plate);

  g.userData.wheel = wheel;
  g.userData.cash = 0;
  g.userData.setCash = () => {};
  return g;
}

// ---------------------------------------------------------------- Værelsesmøbler
export function makeWardrobe() {
  const g = new THREE.Group();
  const body = rbox(1.0, 1.25, 0.5, '#c98a4b', 0.04);
  body.position.y = 0.625;
  g.add(body);
  for (const sx of [-1, 1]) {
    const door = rbox(0.46, 1.12, 0.03, '#dca266', 0.02);
    door.position.set(sx * 0.245, 0.64, 0.255);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mat('#e2b13c'));
    knob.position.set(sx * 0.05, 0.68, 0.285);
    g.add(door, knob);
  }
  const top = rbox(1.06, 0.06, 0.55, '#a96f38', 0.02);
  top.position.y = 1.27;
  g.add(top);
  // En kuffert ovenpå
  const bag = rbox(0.45, 0.16, 0.3, '#3f6fb5', 0.04);
  bag.position.set(0.15, 1.38, 0);
  g.add(bag);
  return g;
}

export function makeMirror() {
  const g = new THREE.Group();
  const frame = rbox(0.5, 0.75, 0.04, '#e2b13c', 0.02);
  frame.castShadow = false;
  // Lagene ligger med tydelig afstand, så de ikke flimrer (z-fighting)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.67), new THREE.MeshLambertMaterial({
    color: '#cfe6f2', emissive: '#6d8da0', emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  glass.position.z = 0.035;
  g.add(frame, glass);
  // Lysrefleks-striber
  for (const [x, w] of [[-0.06, 0.07], [0.06, 0.03]]) {
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    streak.position.set(x, 0.02, 0.045);
    streak.rotation.z = 0.5;
    g.add(streak);
  }
  return g;
}

// TV på et TV-møbel. userData.screen er skærmens materiale (lyser når nogen ser TV).
export function makeTvSet() {
  const g = new THREE.Group();
  const stand = rbox(1.1, 0.42, 0.42, '#7a5233', 0.04);
  stand.position.y = 0.21;
  g.add(stand);
  for (const sx of [-1, 1]) {
    const drawer = rbox(0.48, 0.28, 0.02, '#946540', 0.015);
    drawer.position.set(sx * 0.26, 0.21, 0.215);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), mat('#e2b13c'));
    knob.position.set(sx * 0.26, 0.21, 0.235);
    g.add(drawer, knob);
  }
  const foot = rbox(0.25, 0.04, 0.15, '#2a2a2a', 0.015);
  foot.position.y = 0.44;
  const neck = rbox(0.05, 0.12, 0.04, '#2a2a2a', 0.01);
  neck.position.y = 0.52;
  const tv = rbox(0.95, 0.56, 0.05, '#1f1f24', 0.02);
  tv.position.y = 0.86;
  const screenMat = new THREE.MeshLambertMaterial({ color: '#16202c', emissive: '#000000' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.49), screenMat);
  screen.position.set(0, 0.86, 0.042);
  g.add(foot, neck, tv, screen);
  // Lille plante på møblet
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.08, 10), mat('#ffffff'));
  pot.position.set(0.42, 0.46, 0.05);
  const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#52b447'));
  leaf.position.set(0.42, 0.55, 0.05);
  g.add(pot, leaf);
  g.userData.screen = screenMat;
  return g;
}

export function makeChair(color = '#5aa9a0') {
  const g = new THREE.Group();
  const seat = rbox(0.36, 0.07, 0.36, color, 0.03);
  seat.position.y = 0.4;
  const back = rbox(0.36, 0.42, 0.06, color, 0.03);
  back.position.set(0, 0.62, -0.16);
  g.add(seat, back);
  for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 6), mat('#7a5233'));
    leg.position.set(x, 0.19, z);
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

export function makeSmallTable() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.05, 22), mat('#dca266'));
  top.position.y = 0.55;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.53, 10), mat('#7a5233'));
  leg.position.y = 0.27;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.03, 16), mat('#7a5233'));
  base.position.y = 0.015;
  // Vase med blomst og en kop
  const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.12, 10), mat('#5fb7e6'));
  vase.position.set(-0.08, 0.64, 0);
  const flower = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), mat('#f27fa5'));
  flower.position.set(-0.08, 0.74, 0);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.06, 10), mat('#ffffff'));
  cup.position.set(0.11, 0.605, 0.05);
  [top, leg, base, vase, flower, cup].forEach((m) => { m.castShadow = true; });
  g.add(top, leg, base, vase, flower, cup);
  return g;
}

// Tæppe med mønster (canvas-tekstur)
const rugTextures = new Map();
export function makeRug(w, d, colors = ['#e9d3a8', '#c65a4a', '#3f6fb5']) {
  const key = colors.join();
  if (!rugTextures.has(key)) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = colors[0]; g.fillRect(0, 0, 256, 192);
    g.strokeStyle = colors[1]; g.lineWidth = 14; g.strokeRect(14, 14, 228, 164);
    g.strokeStyle = colors[2]; g.lineWidth = 5; g.strokeRect(30, 30, 196, 132);
    g.fillStyle = colors[1];
    g.beginPath(); g.moveTo(128, 56); g.lineTo(170, 96); g.lineTo(128, 136); g.lineTo(86, 96); g.closePath(); g.fill();
    g.fillStyle = colors[2];
    g.beginPath(); g.moveTo(128, 76); g.lineTo(150, 96); g.lineTo(128, 116); g.lineTo(106, 96); g.closePath(); g.fill();
    // Frynser
    g.strokeStyle = colors[0]; g.lineWidth = 2;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    rugTextures.set(key, t);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: rugTextures.get(key) }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.012;
  m.receiveShadow = true;
  return m;
}

// Rengøringsvogn (front mod +z, håndtag bagpå mod -z)
export function makeCleaningCart() {
  const g = new THREE.Group();
  const wheels = [];
  const frameC = '#8a93a3';
  const shelfC = '#e4e8ee';
  for (const y of [0.16, 0.44, 0.74]) {
    const shelf = rbox(0.46, 0.04, 0.72, shelfC, 0.015);
    shelf.position.y = y;
    g.add(shelf);
  }
  for (const [x, z] of [[-0.21, -0.34], [0.21, -0.34], [-0.21, 0.34], [0.21, 0.34]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.74, 8), mat(frameC));
    post.position.set(x, 0.44, z);
    const wheel = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 12), mat('#2a2a2a'));
    tire.rotation.z = Math.PI / 2;
    const hubcap = rbox(0.045, 0.02, 0.06, '#c8ccd4', 0.008);
    wheel.add(tire, hubcap);
    wheel.position.set(x, 0.05, z);
    wheels.push(wheel);
    g.add(post, wheel);
  }
  // Håndtag
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 10), mat('#3a6fa0'));
  handle.rotation.z = Math.PI / 2;
  handle.position.set(0, 0.9, -0.36);
  g.add(handle);
  for (const x of [-0.21, 0.21]) {
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 8), mat(frameC));
    up.position.set(x, 0.82, -0.34);
    g.add(up);
  }
  // Håndklæder
  const towels = ['#ffffff', '#9fd3ee', '#ffffff', '#f7b8c8'];
  towels.forEach((c, k) => {
    const t = rbox(0.18, 0.08, 0.24, c, 0.04);
    t.position.set(k % 2 ? 0.1 : -0.1, 0.22 + Math.floor(k / 2) * 0.08, 0.15);
    g.add(t);
  });
  // Toiletruller
  for (let k = 0; k < 3; k++) {
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 12), mat('#ffffff'));
    roll.position.set(-0.12 + k * 0.12, 0.51, -0.15);
    g.add(roll);
  }
  // Sprayflasker og spand på toppen
  ['#5fb7e6', '#7ad36a', '#f2a22c'].forEach((c, k) => {
    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.14, 10), mat(c));
    bottle.position.set(-0.12 + k * 0.12, 0.83, 0.18);
    const nozzle = rbox(0.03, 0.04, 0.05, '#ffffff', 0.01);
    nozzle.position.set(-0.12 + k * 0.12, 0.92, 0.19);
    g.add(bottle, nozzle);
  });
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.14, 14), mat('#e2463c'));
  bucket.position.set(0, 0.83, -0.12);
  g.add(bucket);
  // Skraldepose i holder foran
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), mat('#3a3f4a'));
  bag.scale.set(1.1, 1.3, 0.8);
  bag.position.set(0, 0.42, 0.5);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.015, 6, 16), mat('#f2c94c'));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.66, 0.5);
  g.add(bag, ring);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.userData.wheels = wheels;
  return g;
}

// ---------------------------------------------------------------- Hotelskilt ved indgangen
function signTexture(text) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 240;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 240);
  bg.addColorStop(0, '#8e2333'); bg.addColorStop(1, '#5e1422');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 240);
  // Guldkant
  g.strokeStyle = '#f2c94c'; g.lineWidth = 12; g.strokeRect(14, 14, 996, 212);
  g.strokeStyle = '#b8862a'; g.lineWidth = 3; g.strokeRect(32, 32, 960, 176);
  // Tekst med guld-gradient
  const gold = g.createLinearGradient(0, 60, 0, 180);
  gold.addColorStop(0, '#fff1a8'); gold.addColorStop(0.5, '#f2c94c'); gold.addColorStop(1, '#c48a1e');
  g.font = 'italic 900 112px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 5;
  g.fillStyle = gold;
  g.fillText(text, 512, 126);
  g.shadowColor = 'transparent';
  // Stjerner i siderne
  g.fillStyle = '#f2c94c';
  g.font = '64px Georgia, serif';
  g.fillText('★', 82, 124);
  g.fillText('★', 942, 124);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeFlower(color) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 5), mat('#3f9b3a'));
  stem.position.y = 0.11;
  g.add(stem);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), mat(color));
    petal.scale.set(1, 0.5, 1);
    petal.position.set(Math.cos(a) * 0.035, 0.23, Math.sin(a) * 0.035);
    g.add(petal);
  }
  const center = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), mat('#f7d64a'));
  center.position.y = 0.24;
  g.add(center);
  return g;
}

export function makeFlowerBed(w, d) {
  const g = new THREE.Group();
  const border = rbox(w, 0.16, d, '#c9b8a0', 0.05);
  border.position.y = 0.08;
  const soil = rbox(w - 0.12, 0.1, d - 0.12, '#6b4a2e', 0.03);
  soil.position.y = 0.13;
  g.add(border, soil);
  const colors = ['#f27fa5', '#e2463c', '#f2c94c', '#ffffff', '#b07fe0', '#ff9a3c'];
  const nx = Math.max(2, Math.round(w / 0.22)), nz = Math.max(1, Math.round(d / 0.22));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const f = makeFlower(colors[(i * 3 + j * 2) % colors.length]);
      f.position.set(-w / 2 + 0.14 + (i / Math.max(1, nx - 1)) * (w - 0.28) + (Math.random() - 0.5) * 0.05, 0.16,
        -d / 2 + 0.14 + (j / Math.max(1, nz - 1)) * (d - 0.28) + (Math.random() - 0.5) * 0.05);
      f.rotation.y = Math.random() * 6;
      f.scale.setScalar(0.8 + Math.random() * 0.4);
      g.add(f);
    }
  }
  // Et par små buske
  for (const sx of [-1, 1]) {
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat('#3f9b3a'));
    bush.position.set(sx * (w / 2 - 0.2), 0.28, 0);
    bush.castShadow = true;
    g.add(bush);
  }
  return g;
}

// Portal over indgangen: to søjler, skilt med navnet, lamper og blomsterbede
export function makeHotelSign(text = 'Hotel Moltenow') {
  const g = new THREE.Group();
  const span = 3.4;
  for (const sx of [-1, 1]) {
    const base = rbox(0.42, 0.3, 0.42, '#d9cbb5', 0.04);
    base.position.set(sx * span / 2, 0.15, 0);
    const pillar = rbox(0.28, 2.1, 0.28, '#f3e6d0', 0.05);
    pillar.position.set(sx * span / 2, 1.2, 0);
    const cap = rbox(0.38, 0.12, 0.38, '#e2b13c', 0.03);
    cap.position.set(sx * span / 2, 2.31, 0);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshLambertMaterial({ color: '#fff3c4', emissive: '#ffcf5a', emissiveIntensity: 0.9 }));
    lamp.position.set(sx * span / 2, 2.48, 0);
    g.add(base, pillar, cap, lamp);
    const bed = makeFlowerBed(1.0, 0.7);
    bed.position.set(sx * (span / 2 + 0.25), 0, 0.55);
    g.add(bed);
  }
  // Skiltet vippes lidt bagover, så det kan læses oppefra
  const signG = new THREE.Group();
  signG.position.set(0, 1.85, 0);
  signG.rotation.x = -0.55;
  const board = rbox(span + 0.3, 0.86, 0.12, '#5e1422', 0.05);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(span + 0.15, 0.76), new THREE.MeshBasicMaterial({ map: signTexture(text) }));
  face.position.z = 0.08;
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.22, 5), mat('#e2b13c'));
  crown.position.set(0, 0.54, 0);
  signG.add(board, face, crown);
  g.add(signG);
  g.traverse((o) => { if (o.isMesh && o !== face) o.castShadow = true; });
  return g;
}

// ---------------------------------------------------------------- Receptionen
export function makeGuestBook() {
  const g = new THREE.Group();
  const cover = rbox(0.42, 0.025, 0.3, '#7a2a2a', 0.01);
  cover.position.y = 0.012;
  g.add(cover);
  for (const sx of [-1, 1]) {
    const page = rbox(0.19, 0.02, 0.27, '#fbf6e8', 0.008);
    page.position.set(sx * 0.1, 0.032, 0);
    page.rotation.z = -sx * 0.06;
    g.add(page);
    for (let k = 0; k < 4; k++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.002, 0.008), mat('#9aa3b5'));
      line.position.set(sx * 0.1, 0.044, -0.08 + k * 0.05);
      g.add(line);
    }
  }
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), mat('#1f3f8a'));
  pen.rotation.set(Math.PI / 2, 0, 0.5);
  pen.position.set(0.16, 0.05, 0.02);
  g.add(pen);
  return g;
}

export function makeLaptop() {
  const g = new THREE.Group();
  const base = rbox(0.4, 0.025, 0.28, '#c8ccd4', 0.01);
  base.position.y = 0.012;
  const keys = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.003, 0.15), mat('#5a5f6b'));
  keys.position.set(0, 0.026, -0.02);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.003, 0.06), mat('#aeb3bd'));
  pad.position.set(0, 0.026, 0.09);
  const lid = new THREE.Group();
  lid.position.set(0, 0.025, -0.14);
  lid.rotation.x = 0.35;
  const lidBox = rbox(0.4, 0.27, 0.015, '#c8ccd4', 0.01);
  lidBox.position.y = 0.135;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.23), new THREE.MeshLambertMaterial({ color: '#2c6fb0', emissive: '#3d8fe0', emissiveIntensity: 0.6 }));
  screen.position.set(0, 0.135, 0.016);
  const logo = new THREE.Mesh(new THREE.CircleGeometry(0.03, 12), mat('#ffffff'));
  logo.position.set(0, 0.14, -0.016);
  logo.rotation.y = Math.PI;
  lid.add(lidBox, screen, logo);
  g.add(base, keys, pad, lid);
  return g;
}

export function makeDeskPhone() {
  const g = new THREE.Group();
  const base = rbox(0.2, 0.06, 0.18, '#2a2a2e', 0.025);
  base.position.y = 0.03;
  const panel = rbox(0.1, 0.01, 0.1, '#3a3a40', 0.005);
  panel.position.set(0.03, 0.065, 0.02);
  panel.rotation.x = -0.2;
  g.add(base, panel);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.006, 0.018), mat('#e8e8ec'));
    b.position.set(0.0 + c * 0.028, 0.072, -0.005 + r * 0.028);
    g.add(b);
  }
  // Rør
  const handset = new THREE.Group();
  handset.position.set(-0.06, 0.08, 0);
  const grip = rbox(0.045, 0.03, 0.2, '#2a2a2e', 0.015);
  const ear = rbox(0.06, 0.035, 0.05, '#2a2a2e', 0.015);
  ear.position.z = -0.09;
  const mouth = ear.clone();
  mouth.position.z = 0.09;
  handset.add(grip, ear, mouth);
  g.add(handset);
  // Krøllet ledning
  const cord = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 16, Math.PI * 1.5), mat('#2a2a2e'));
  cord.rotation.y = Math.PI / 2;
  cord.position.set(-0.11, 0.04, 0.07);
  g.add(cord);
  return g;
}

export function makeDeskBell() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.025, 20), mat('#3a2a1e'));
  base.position.y = 0.012;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.065, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: '#e8b630', shininess: 80, specular: '#fff2b0' }));
  dome.position.y = 0.025;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), mat('#c9962a'));
  stem.position.y = 0.1;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshPhongMaterial({ color: '#f2c94c', shininess: 80 }));
  button.position.y = 0.118;
  g.add(base, dome, stem, button);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function makeReceptionSign() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#8e2333'); bg.addColorStop(1, '#5e1422');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.strokeStyle = '#f2c94c'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 112);
  const gold = g.createLinearGradient(0, 30, 0, 100);
  gold.addColorStop(0, '#fff1a8'); gold.addColorStop(1, '#d9a030');
  g.font = '900 62px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = gold;
  g.fillText('RECEPTION', 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const grp = new THREE.Group();
  const plate = rbox(1.3, 0.34, 0.04, '#e2b13c', 0.02);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.3), new THREE.MeshBasicMaterial({ map: t }));
  face.position.z = 0.04;
  grp.add(plate, face);
  return grp;
}

// ---------------------------------------------------------------- Badeværelse
const porcelain = () => new THREE.MeshPhongMaterial({ color: '#f7f9fb', shininess: 60, specular: '#ffffff' });
const chrome = () => new THREE.MeshPhongMaterial({ color: '#c9ced6', shininess: 90, specular: '#ffffff' });

// Pissoir (front mod +z), monteret på væg bag sig
export function makeUrinal() {
  const g = new THREE.Group();
  const body = rbox(0.34, 0.5, 0.26, '#f7f9fb', 0.1);
  body.material = porcelain();
  body.position.set(0, 0.62, 0.0);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#dfe7ee', side: THREE.DoubleSide }));
  bowl.rotation.x = Math.PI / 2;
  bowl.position.set(0, 0.56, 0.1);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.25, 8), chrome());
  pipe.position.set(0, 0.98, -0.06);
  const flush = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 12), chrome());
  flush.rotation.x = Math.PI / 2;
  flush.position.set(0, 0.92, 0.0);
  g.add(body, bowl, pipe, flush);
  return g;
}

export function makeUrinalDivider() {
  const d = rbox(0.04, 0.6, 0.42, '#b9c3cf', 0.015);
  d.position.y = 0.65;
  return d;
}

// Håndvask-bord med to vaske, haner og spejle (front mod +z)
export function makeSinkCounter(width = 2.2, sinks = 2) {
  const g = new THREE.Group();
  const cab = rbox(width, 0.5, 0.42, '#7a5233', 0.03);
  cab.position.y = 0.25;
  const top = rbox(width + 0.06, 0.06, 0.46, '#e9edf2', 0.02);
  top.position.y = 0.53;
  g.add(cab, top);
  for (let k = 0; k < sinks; k++) {
    const x = -width / 2 + (width / sinks) * (k + 0.5);
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.08, 18), porcelain());
    basin.position.set(x, 0.58, 0.03);
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), new THREE.MeshLambertMaterial({ color: '#cfe6f2' }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(x, 0.62, 0.03);
    const tap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.16, 8), chrome());
    tap.position.set(x, 0.66, -0.14);
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 8), chrome());
    spout.rotation.x = Math.PI / 2;
    spout.position.set(x, 0.73, -0.1);
    const soap = rbox(0.06, 0.1, 0.06, '#7ad3c0', 0.02);
    soap.position.set(x + 0.22, 0.61, -0.12);
    // Spejl med ramme (lagene har afstand, så de ikke flimrer)
    const frame = rbox(0.5, 0.42, 0.03, '#c9ced6', 0.02);
    frame.castShadow = false;
    frame.position.set(x, 0.86, -0.21);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.36), new THREE.MeshLambertMaterial({
      color: '#cfe6f2', emissive: '#6d8da0', emissiveIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    glass.position.set(x, 0.86, -0.18);
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.3), new THREE.MeshBasicMaterial({
      color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }));
    streak.rotation.z = 0.5;
    streak.position.set(x - 0.06, 0.87, -0.17);
    g.add(basin, water, tap, spout, soap, frame, glass, streak);
  }
  return g;
}

// Håndtørrer på væggen (front mod +z)
export function makeHandDryer() {
  const g = new THREE.Group();
  const body = rbox(0.3, 0.34, 0.16, '#f2f4f7', 0.06);
  body.position.y = 0.72;
  const stripe = rbox(0.28, 0.05, 0.02, '#5fb7e6', 0.01);
  stripe.position.set(0, 0.8, 0.08);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.08, 12), chrome());
  nozzle.position.set(0, 0.52, 0.03);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), new THREE.MeshLambertMaterial({ color: '#7cf07a', emissive: '#3fbf3a' }));
  light.position.set(0.09, 0.66, 0.085);
  g.add(body, stripe, nozzle, light);
  return g;
}

// Rundt skilt med symbol (♂/♀), front mod +z
export function makeRestroomSign(symbol, color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(64, 64, 60, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px -apple-system, "Segoe UI Symbol", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(symbol, 64, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 24), new THREE.MeshBasicMaterial({ map: t, transparent: true }));
  return m;
}

// Flisegulv (tekstur)
let tileTex = null;
export function makeTileFloor(w, d) {
  if (!tileTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#e9f4fa' : '#cfe7f3';
      ctx.fillRect(i * 32, j * 32, 32, 32);
    }
    ctx.strokeStyle = '#b5cfdc'; ctx.lineWidth = 2;
    for (let k = 0; k <= 4; k++) {
      ctx.beginPath(); ctx.moveTo(k * 32, 0); ctx.lineTo(k * 32, 128); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, k * 32); ctx.lineTo(128, k * 32); ctx.stroke();
    }
    tileTex = new THREE.CanvasTexture(c);
    tileTex.colorSpace = THREE.SRGBColorSpace;
    tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
    tileTex.repeat.set(4, 4);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: tileTex }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- Fitness
export function makeGymFloor(w, d) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  // Gummifliser i to grå toner med små prikker
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#4a4f5c' : '#535866';
    ctx.fillRect(i * 64, j * 64, 64, 64);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let k = 0; k < 500; k++) ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  ctx.strokeStyle = '#3b3f4a'; ctx.lineWidth = 2;
  for (let k = 0; k <= 4; k++) {
    ctx.beginPath(); ctx.moveTo(k * 64, 0); ctx.lineTo(k * 64, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, k * 64); ctx.lineTo(256, k * 64); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: tex }));
  m.rotation.x = -Math.PI / 2;
  m.receiveShadow = true;
  return m;
}

export function makeGymMirror(w) {
  const g = new THREE.Group();
  const frame = rbox(w + 0.08, 1.1, 0.03, '#2b2e36', 0.01);
  frame.position.set(0, 0.95, 0.015);
  const glass = mesh(new THREE.PlaneGeometry(w, 1.02), '#cfe6f2', false);
  glass.material = glass.material.clone();
  glass.material.polygonOffset = true; glass.material.polygonOffsetFactor = -2;
  glass.position.set(0, 0.95, 0.035);
  g.add(frame, glass);
  for (const x of [-w * 0.3, w * 0.15]) {
    const streak = mesh(new THREE.PlaneGeometry(0.06, 0.8), '#ffffff', false);
    streak.material = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, polygonOffset: true, polygonOffsetFactor: -4 });
    streak.rotation.z = 0.5;
    streak.position.set(x, 0.95, 0.045);
    g.add(streak);
  }
  return g;
}

// Bænkpres: langs model-z, stativet med stangen i hovedenden (z < 0)
export function makeBenchPress() {
  const g = new THREE.Group();
  const pad = rbox(0.34, 0.09, 1.15, '#c8323a', 0.04);
  pad.position.set(0, 0.43, 0.05);
  const frame = rbox(0.12, 0.36, 0.9, '#2e313a', 0.03);
  frame.position.set(0, 0.2, 0.05);
  const foot1 = rbox(0.5, 0.05, 0.08, '#2e313a', 0.02);
  foot1.position.set(0, 0.025, 0.55);
  const foot2 = foot1.clone();
  foot2.position.z = -0.45;
  g.add(pad, frame, foot1, foot2);
  // Stativ
  for (const sx of [-0.33, 0.33]) {
    const up = rbox(0.06, 1.0, 0.06, '#2e313a', 0.02);
    up.position.set(sx, 0.5, -0.5);
    const hook = rbox(0.06, 0.05, 0.12, '#8a90a0', 0.015);
    hook.position.set(sx, 0.86, -0.46);
    g.add(up, hook);
  }
  // Vægtstang med skiver
  const bar = mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.45, 8), '#c9ced6');
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 0.9, -0.44);
  g.add(bar);
  for (const sx of [-0.55, -0.47, 0.47, 0.55]) {
    const plate = mesh(new THREE.CylinderGeometry(Math.abs(sx) > 0.5 ? 0.13 : 0.17, Math.abs(sx) > 0.5 ? 0.13 : 0.17, 0.05, 18), Math.abs(sx) > 0.5 ? '#3f7fd1' : '#1f2228');
    plate.rotation.z = Math.PI / 2;
    plate.position.set(sx, 0.9, -0.44);
    g.add(plate);
  }
  return g;
}

// Pull-up bar: står ved bagvæggen (z = 0), stangen rager ud mod +z
export function makePullUpBar() {
  const g = new THREE.Group();
  for (const sx of [-0.45, 0.45]) {
    const post = rbox(0.08, 2.1, 0.08, '#2e313a', 0.02);
    post.position.set(sx, 1.05, 0);
    const arm = rbox(0.06, 0.06, 0.32, '#2e313a', 0.02);
    arm.position.set(sx, 2.0, 0.15);
    const base = rbox(0.12, 0.05, 0.5, '#2e313a', 0.02);
    base.position.set(sx, 0.025, 0.12);
    g.add(post, arm, base);
  }
  const bar = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.0, 10), '#c9ced6');
  bar.rotation.z = Math.PI / 2;
  bar.position.set(0, 2.0, 0.22);
  g.add(bar);
  for (const sx of [-0.22, 0.22]) {
    const grip = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.16, 10), '#1f2228');
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx, 2.0, 0.22);
    g.add(grip);
  }
  return g;
}

// Boksepude på stativ; svinger når den bliver ramt (userData.hit = 1)
export function makePunchingBag(anims) {
  const g = new THREE.Group();
  const post = rbox(0.08, 2.2, 0.08, '#2e313a', 0.02);
  post.position.set(0, 1.1, -0.28);
  const base = rbox(0.5, 0.06, 0.5, '#2e313a', 0.02);
  base.position.set(0, 0.03, -0.28);
  const arm = rbox(0.06, 0.06, 0.32, '#2e313a', 0.02);
  arm.position.set(0, 2.15, -0.13);
  g.add(post, base, arm);
  const swing = new THREE.Group();
  swing.position.set(0, 2.12, 0);
  const chain = mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 6), '#9aa0ad');
  chain.position.y = -0.15;
  const bag = mesh(new THREE.CapsuleGeometry(0.17, 0.75, 6, 16), '#b3242c');
  bag.position.y = -0.75;
  const band1 = mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 16), '#1f2228', false);
  band1.position.y = -0.5;
  const band2 = band1.clone();
  band2.position.y = -1.0;
  swing.add(chain, bag, band1, band2);
  g.add(swing);
  g.userData.hit = 0;
  let ang = 0, vel = 0, last = 0;
  anims.push((t) => {
    const dt = Math.min(0.05, t - last); last = t;
    if (g.userData.hit) { vel += 1.6; g.userData.hit = 0; }
    vel += -ang * 30 * dt - vel * 2.5 * dt;
    ang = Math.max(-0.35, Math.min(0.35, ang + vel * dt));
    swing.rotation.x = ang;
  });
  return g;
}

export function makeKettlebells() {
  const g = new THREE.Group();
  [['#e2574c', 0.11], ['#f2a22c', 0.13], ['#3f7fd1', 0.15]].forEach(([c, r], k) => {
    const x = -0.3 + k * 0.3;
    const ball = mesh(new THREE.SphereGeometry(r, 14, 10), c);
    ball.position.set(x, r, 0);
    const handle = mesh(new THREE.TorusGeometry(r * 0.6, 0.02, 6, 14, Math.PI), '#2e313a');
    handle.position.set(x, r * 1.8, 0);
    g.add(ball, handle);
  });
  return g;
}

export function makeYogaMats() {
  const g = new THREE.Group();
  ['#7cc8a0', '#b38be0', '#f28fb0'].forEach((c, k) => {
    const roll = mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.6, 14), c);
    roll.position.set(-0.18 + k * 0.18, 0.3, 0);
    g.add(roll);
  });
  return g;
}

export function makeWaterCooler() {
  const g = new THREE.Group();
  const body = rbox(0.34, 0.9, 0.34, '#eef1f5', 0.04);
  body.position.y = 0.45;
  const bottle = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.38, 16), '#7fc4ee');
  bottle.material = new THREE.MeshPhongMaterial({ color: '#7fc4ee', transparent: true, opacity: 0.75, shininess: 80 });
  bottle.position.y = 1.09;
  const tap = rbox(0.06, 0.06, 0.06, '#3f7fd1', 0.01);
  tap.position.set(-0.06, 0.7, 0.18);
  const tap2 = tap.clone();
  tap2.material = mat('#e2574c');
  tap2.position.x = 0.06;
  g.add(body, bottle, tap, tap2);
  return g;
}

export function makeTowelShelf() {
  const g = new THREE.Group();
  const shelf = rbox(0.6, 0.9, 0.34, '#b98a5a', 0.03);
  shelf.position.y = 0.45;
  g.add(shelf);
  ['#ffffff', '#7fc4ee', '#ffffff', '#f28fb0'].forEach((c, k) => {
    const t = rbox(0.24, 0.08, 0.26, c, 0.03);
    t.position.set(k % 2 ? 0.13 : -0.13, 0.94 + Math.floor(k / 2) * 0.08, 0);
    g.add(t);
  });
  return g;
}

export function makeGymPoster() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 176;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1f2228'; ctx.fillRect(0, 0, 128, 176);
  ctx.fillStyle = '#f2a22c'; ctx.fillRect(8, 8, 112, 160);
  ctx.fillStyle = '#1f2228';
  ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('NO', 64, 60); ctx.fillText('PAIN', 64, 94);
  ctx.font = 'bold 22px sans-serif'; ctx.fillText('NO GAIN', 64, 130);
  ctx.font = '26px sans-serif'; ctx.fillText('💪', 64, 160);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.75), new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 }));
  return m;
}
