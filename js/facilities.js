// Kantine, badeområde og dyreterapirum (med dyr).
import * as THREE from 'three';
import { mat, rbox, makePlant } from './models.js';

function mesh(geo, color, shadow = true) {
  const m = new THREE.Mesh(geo, mat(color));
  m.castShadow = shadow;
  return m;
}
const glassMat = new THREE.MeshLambertMaterial({ color: '#bfe8ff', transparent: true, opacity: 0.35, depthWrite: false });
const waterMat = new THREE.MeshLambertMaterial({ color: '#4fc3f0', transparent: true, opacity: 0.85 });

// ---------------------------------------------------------------- Kantine
export function makeCounter() {
  const g = new THREE.Group();
  const base = rbox(2.2, 0.85, 0.6, '#f0a030', 0.05);
  base.position.y = 0.425;
  const top = rbox(2.3, 0.08, 0.7, '#fff3e2', 0.03);
  top.position.y = 0.88;
  g.add(base, top);
  const foods = ['#e85b4a', '#f2c94c', '#6fcf5a', '#c27a45'];
  foods.forEach((c, i) => {
    const tray = rbox(0.4, 0.05, 0.3, '#c8ccd4', 0.02);
    tray.position.set(-0.75 + i * 0.5, 0.95, 0);
    const food = mesh(new THREE.SphereGeometry(0.11, 10, 8), c);
    food.scale.y = 0.5;
    food.position.set(-0.75 + i * 0.5, 1.0, 0);
    g.add(tray, food);
  });
  return g;
}

export function makeTableSet() {
  const g = new THREE.Group();
  const top = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 20), '#ffffff');
  top.position.y = 0.6;
  const leg = mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.6, 10), '#8a90a0');
  leg.position.y = 0.3;
  g.add(top, leg);
  for (const sx of [-0.65, 0.65]) {
    const seat = rbox(0.36, 0.08, 0.36, '#e2574c', 0.03);
    seat.position.set(sx, 0.38, 0);
    const back = rbox(0.06, 0.4, 0.36, '#e2574c', 0.03);
    back.position.set(sx + Math.sign(sx) * 0.16, 0.6, 0);
    const legs = rbox(0.3, 0.34, 0.3, '#8a90a0', 0.02);
    legs.position.set(sx, 0.17, 0);
    g.add(seat, back, legs);
  }
  return g;
}

// ---------------------------------------------------------------- Badeområde
export function makePool(anims) {
  const g = new THREE.Group();
  const w = 2.2, d = 2.6;
  const rim = rbox(w + 0.3, 0.3, d + 0.3, '#ffffff', 0.08);
  rim.position.y = 0.15;
  const water = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, d), waterMat);
  water.position.y = 0.31;
  g.add(rim, water);
  const ladder = rbox(0.4, 0.5, 0.08, '#c8ccd4', 0.03);
  ladder.position.set(0, 0.35, d / 2 + 0.1);
  g.add(ladder);
  anims.push((t) => { water.position.y = 0.31 + Math.sin(t * 2) * 0.01; });
  return g;
}

export function makeLounger(color = '#4fb0e0') {
  const g = new THREE.Group();
  const base = rbox(0.55, 0.2, 1.3, '#ffffff', 0.04);
  base.position.y = 0.2;
  const pad = rbox(0.5, 0.06, 1.0, color, 0.03);
  pad.position.set(0, 0.33, 0.12);
  const back = rbox(0.5, 0.06, 0.5, color, 0.03);
  back.position.set(0, 0.48, -0.5);
  back.rotation.x = 0.7;
  g.add(base, pad, back);
  return g;
}

// ---------------------------------------------------------------- Dyr
function makeBird(color) {
  const g = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.07, 10, 8), color);
  body.scale.set(1, 1, 1.3);
  const head = mesh(new THREE.SphereGeometry(0.05, 10, 8), color);
  head.position.set(0, 0.07, 0.06);
  const beak = mesh(new THREE.ConeGeometry(0.018, 0.05, 6), '#f2a22c');
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.07, 0.12);
  g.add(body, head, beak);
  return g;
}

export const ANIMALS = [
  { key: 'fish', icon: '🐠', name: 'Akvarie med fisk', price: 1000 },
  { key: 'rabbit', icon: '🐰', name: 'Kanin', price: 1500 },
  { key: 'rats', icon: '🐀', name: '4 kælerotter', price: 2000 },
  { key: 'parrot', icon: '🦜', name: 'Papegøje', price: 2500 },
  { key: 'cornsnake', icon: '🐍', name: 'Kornsnog', price: 3000 },
  { key: 'boa', icon: '🐍', name: 'Boa', price: 5000 },
];

export function makeBirdCage(anims) {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.12, 18), '#e8b630');
  base.position.y = 0.6;
  const stand = mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.6, 10), '#e8b630');
  stand.position.y = 0.3;
  g.add(base, stand);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const bar = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4), '#e8b630', false);
    bar.position.set(Math.cos(a) * 0.38, 1.03, Math.sin(a) * 0.38);
    g.add(bar);
  }
  const roof = mesh(new THREE.ConeGeometry(0.42, 0.3, 18, 1, true), '#e8b630');
  roof.position.y = 1.55;
  const perch = mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.6, 6), '#8b5a2b');
  perch.rotation.z = Math.PI / 2;
  perch.position.y = 0.95;
  g.add(roof, perch);
  const birds = [makeBird('#f7d64a'), makeBird('#5fb7e6')];
  birds.forEach((b, i) => { b.position.set(-0.13 + i * 0.26, 1.02, 0); g.add(b); });
  anims.push((t) => birds.forEach((b, i) => {
    b.position.y = 1.02 + Math.max(0, Math.sin(t * 3 + i * 2)) * 0.06;
    b.rotation.y = Math.sin(t * 1.3 + i) * 0.8;
  }));
  return g;
}

export function makeAquarium(anims) {
  const g = new THREE.Group();
  const stand = rbox(1.1, 0.55, 0.5, '#3d4250', 0.04);
  stand.position.y = 0.275;
  const water = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.5, 0.42), new THREE.MeshLambertMaterial({ color: '#6fd0f2', transparent: true, opacity: 0.55, depthWrite: false }));
  water.position.y = 0.82;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.58, 0.48), glassMat);
  glass.position.y = 0.84;
  const sand = rbox(1.0, 0.06, 0.42, '#f2d79a', 0.02);
  sand.position.y = 0.6;
  g.add(stand, sand, water, glass);
  for (let i = 0; i < 3; i++) {
    const weed = mesh(new THREE.ConeGeometry(0.04, 0.3, 6), '#3f9b3a', false);
    weed.position.set(-0.35 + i * 0.3, 0.76, -0.12);
    g.add(weed);
  }
  const fish = ['#f2852c', '#f7d64a', '#e2574c', '#5fb7e6'].map((c) => {
    const f = new THREE.Group();
    const b = mesh(new THREE.SphereGeometry(0.05, 8, 6), c, false);
    b.scale.set(1.5, 1, 0.6);
    const tail = mesh(new THREE.ConeGeometry(0.035, 0.06, 4), c, false);
    tail.rotation.z = Math.PI / 2;
    tail.position.x = -0.09;
    f.add(b, tail);
    g.add(f);
    return f;
  });
  anims.push((t) => fish.forEach((f, i) => {
    const a = t * (0.6 + i * 0.15) + i * 1.7;
    f.position.set(Math.cos(a) * 0.38, 0.8 + Math.sin(t * 1.5 + i) * 0.1, Math.sin(a) * 0.12);
    f.rotation.y = -a - Math.PI / 2;
  }));
  return g;
}

export function makeRabbitPen(anims) {
  const g = new THREE.Group();
  const w = 1.2, d = 0.9;
  const hay = rbox(w - 0.1, 0.05, d - 0.1, '#e8cf7a', 0.02);
  hay.position.y = 0.03;
  g.add(hay);
  for (const [x0, z0, x1, z1] of [[-w / 2, -d / 2, w / 2, -d / 2], [-w / 2, d / 2, w / 2, d / 2], [-w / 2, -d / 2, -w / 2, d / 2], [w / 2, -d / 2, w / 2, d / 2]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const rail = rbox(len, 0.06, 0.05, '#ffffff', 0.02);
    rail.position.set((x0 + x1) / 2, 0.35, (z0 + z1) / 2);
    rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
    g.add(rail);
    for (let k = 0; k <= 3; k++) {
      const post = rbox(0.05, 0.38, 0.05, '#ffffff', 0.02);
      post.position.set(x0 + ((x1 - x0) * k) / 3, 0.19, z0 + ((z1 - z0) * k) / 3);
      g.add(post);
    }
  }
  const rabbit = new THREE.Group();
  const body = mesh(new THREE.SphereGeometry(0.13, 12, 10), '#f4efe8');
  body.scale.set(1, 0.9, 1.25);
  body.position.y = 0.13;
  const head = mesh(new THREE.SphereGeometry(0.09, 12, 10), '#f4efe8');
  head.position.set(0, 0.24, 0.14);
  const tail = mesh(new THREE.SphereGeometry(0.04, 8, 6), '#ffffff');
  tail.position.set(0, 0.14, -0.16);
  rabbit.add(body, head, tail);
  for (const sx of [-0.035, 0.035]) {
    const ear = mesh(new THREE.CapsuleGeometry(0.022, 0.14, 4, 6), '#f4efe8');
    ear.position.set(sx, 0.38, 0.12);
    ear.rotation.z = sx * 3;
    const eye = mesh(new THREE.SphereGeometry(0.015, 6, 6), '#2a2a2a', false);
    eye.position.set(sx * 1.5, 0.26, 0.22);
    rabbit.add(ear, eye);
  }
  g.add(rabbit);
  const carrot = mesh(new THREE.ConeGeometry(0.03, 0.14, 6), '#f2852c');
  carrot.rotation.z = Math.PI / 2;
  carrot.position.set(0.35, 0.06, 0.2);
  g.add(carrot);
  anims.push((t) => {
    const a = t * 0.5;
    rabbit.position.set(Math.cos(a) * 0.3, Math.abs(Math.sin(t * 5)) * 0.07, Math.sin(a) * 0.18);
    rabbit.rotation.y = -a;
  });
  return g;
}

export function makeRatCage(anims) {
  const g = new THREE.Group();
  const stand = rbox(1.0, 0.5, 0.55, '#f0a030', 0.04);
  stand.position.y = 0.25;
  const floor = rbox(0.95, 0.05, 0.5, '#e8cf7a', 0.02);
  floor.position.y = 0.53;
  g.add(stand, floor);
  // Gitter
  for (let i = 0; i <= 10; i++) {
    for (const z of [-0.25, 0.25]) {
      const bar = mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), '#c8ccd4', false);
      bar.position.set(-0.475 + i * 0.095, 0.8, z);
      g.add(bar);
    }
  }
  for (let i = 0; i <= 5; i++) {
    for (const x of [-0.475, 0.475]) {
      const bar = mesh(new THREE.BoxGeometry(0.012, 0.5, 0.012), '#c8ccd4', false);
      bar.position.set(x, 0.8, -0.25 + i * 0.1);
      g.add(bar);
    }
  }
  const roof = mesh(new THREE.BoxGeometry(0.97, 0.02, 0.52), '#c8ccd4');
  roof.position.y = 1.05;
  const wheel = mesh(new THREE.TorusGeometry(0.14, 0.02, 6, 16), '#5fb7e6');
  wheel.position.set(0.3, 0.72, -0.1);
  g.add(roof, wheel);
  const rats = ['#f4efe8', '#8a8a8a', '#a0785a', '#f4efe8'].map((c) => {
    const r = new THREE.Group();
    const b = mesh(new THREE.SphereGeometry(0.06, 8, 6), c);
    b.scale.set(0.8, 0.7, 1.4);
    const h = mesh(new THREE.SphereGeometry(0.04, 8, 6), c);
    h.position.set(0, 0.01, 0.08);
    const tail = mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.14, 4), '#f0b4b4', false);
    tail.rotation.x = Math.PI / 2 + 0.3;
    tail.position.set(0, 0, -0.14);
    r.add(b, h, tail);
    g.add(r);
    return r;
  });
  anims.push((t) => {
    wheel.rotation.z = t * 4;
    rats.forEach((r, i) => {
      const a = t * (0.7 + i * 0.2) + i * 1.6;
      r.position.set(Math.cos(a) * 0.3 - 0.05, 0.6, Math.sin(a * 1.3) * 0.15);
      r.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a * 1.3)) ;
    });
  });
  return g;
}

export function makeParrot(anims) {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.08, 14), '#8b5a2b');
  base.position.y = 0.04;
  const pole = mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.1, 8), '#8b5a2b');
  pole.position.y = 0.6;
  const bar = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 8), '#8b5a2b');
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 1.15;
  g.add(base, pole, bar);
  const parrot = new THREE.Group();
  const body = mesh(new THREE.CapsuleGeometry(0.08, 0.12, 4, 10), '#e2463c');
  const head = mesh(new THREE.SphereGeometry(0.075, 10, 8), '#e2463c');
  head.position.set(0, 0.14, 0.03);
  const beak = mesh(new THREE.ConeGeometry(0.03, 0.07, 6), '#f2d79a');
  beak.rotation.x = Math.PI / 2 + 0.5;
  beak.position.set(0, 0.12, 0.11);
  const wingL = mesh(new THREE.SphereGeometry(0.06, 8, 6), '#2f6fd1');
  wingL.scale.set(0.4, 1.3, 1);
  wingL.position.set(-0.08, 0, -0.01);
  const wingR = wingL.clone();
  wingR.position.x = 0.08;
  const tail = mesh(new THREE.ConeGeometry(0.04, 0.22, 6), '#f2c94c');
  tail.rotation.x = Math.PI - 0.3;
  tail.position.set(0, -0.15, -0.06);
  parrot.add(body, head, beak, wingL, wingR, tail);
  for (const sx of [-0.035, 0.035]) {
    const eye = mesh(new THREE.SphereGeometry(0.013, 6, 6), '#111111', false);
    eye.position.set(sx, 0.16, 0.08);
    parrot.add(eye);
  }
  parrot.position.set(0.12, 1.32, 0);
  g.add(parrot);
  anims.push((t) => {
    parrot.rotation.z = Math.sin(t * 2.2) * 0.12;
    head.rotation.y = Math.sin(t * 0.9) * 0.6;
    const flap = Math.max(0, Math.sin(t * 0.7)) > 0.97 ? Math.sin(t * 40) * 0.5 : 0;
    wingL.rotation.z = flap;
    wingR.rotation.z = -flap;
  });
  return g;
}

function makeSnake(color, pattern, thickness, length) {
  const g = new THREE.Group();
  const n = 14;
  const parts = [];
  for (let i = 0; i < n; i++) {
    const r = thickness * (i === 0 ? 1.15 : 1 - (i / n) * 0.55);
    const seg = mesh(new THREE.SphereGeometry(r, 8, 6), i % 3 === 1 ? pattern : color);
    seg.scale.y = 0.75;
    g.add(seg);
    parts.push(seg);
  }
  for (const sx of [-0.4, 0.4]) {
    const eye = mesh(new THREE.SphereGeometry(thickness * 0.22, 6, 6), '#111111', false);
    eye.position.set(thickness * 0.6, thickness * 0.35, sx * thickness);
    parts[0].add(eye);
  }
  g.userData.update = (t) => {
    parts.forEach((p, i) => {
      const u = 0.5 - i / (n - 1);
      p.position.set(u * length, thickness * 0.6, Math.sin(t * 2 - i * 0.55) * length * 0.13);
    });
  };
  return g;
}

function makeTerrarium(w, d, h, anims, snake) {
  const g = new THREE.Group();
  const stand = rbox(w + 0.06, 0.5, d + 0.06, '#3d4250', 0.04);
  stand.position.y = 0.25;
  const sand = rbox(w, 0.06, d, '#d9b27a', 0.02);
  sand.position.y = 0.53;
  const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glassMat);
  glass.position.y = 0.5 + h / 2;
  const rock = mesh(new THREE.SphereGeometry(0.1, 8, 6), '#8a8478');
  rock.scale.set(1.4, 0.6, 1);
  rock.position.set(w * 0.3, 0.58, -d * 0.2);
  const lamp = rbox(w * 0.4, 0.05, 0.12, '#f7e08a', 0.02);
  lamp.position.set(0, 0.5 + h, 0);
  g.add(stand, sand, rock, glass, lamp);
  snake.position.y = 0.53;
  g.add(snake);
  anims.push((t) => snake.userData.update(t));
  return g;
}

export function makeCornSnake(anims) {
  return makeTerrarium(0.95, 0.5, 0.45, anims, makeSnake('#e8683a', '#c23a2c', 0.035, 0.7));
}

export function makeBoa(anims) {
  return makeTerrarium(1.35, 0.6, 0.55, anims, makeSnake('#a07a52', '#5e4630', 0.06, 1.1));
}

export function makeTherapyDecor() {
  const g = new THREE.Group();
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.02, 28), mat('#f2c6d8'));
  rug.position.y = 0.01;
  rug.receiveShadow = true;
  const sofa = rbox(1.3, 0.4, 0.55, '#7fb36a', 0.1);
  sofa.position.set(0, 0.2, 0);
  const back = rbox(1.3, 0.5, 0.18, '#6a9c57', 0.08);
  back.position.set(0, 0.45, -0.25);
  const sofaG = new THREE.Group();
  sofaG.add(sofa, back);
  g.add(rug, sofaG);
  g.userData.sofa = sofaG;
  return g;
}

export { makePlant };
