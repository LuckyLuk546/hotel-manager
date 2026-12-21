// Hotel Manager – Hotel Moltenow
import * as THREE from 'three';
import {
  mat, rbox, makePerson, animatePerson, makeSafe, makeBed, makePlant,
  makeBucket, makeToilet, makeTreadmill, makeDumbbellRack, makeMoneyStack, makeArrow,
  makeWardrobe, makeMirror, makeTvSet, makeChair, makeSmallTable, makeRug, makeCleaningCart, makeHotelSign, makeFlowerBed,
  makeGuestBook, makeLaptop, makeDeskPhone, makeDeskBell, makeReceptionSign,
  makeUrinal, makeUrinalDivider, makeSinkCounter, makeHandDryer, makeRestroomSign, makeTileFloor,
  makeGymFloor, makeGymMirror, makeBenchPress, makePullUpBar, makePunchingBag, makeKettlebells, makeYogaMats, makeWaterCooler, makeTowelShelf, makeGymPoster,
} from './models.js';
import { sound } from './sound.js';
import { ensureUI } from './ui.js';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { Cat } from './cats.js';
import {
  ANIMALS, makeCounter, makeTableSet, makePool, makeLounger, makeBirdCage, makeAquarium,
  makeRabbitPen, makeRatCage, makeParrot, makeCornSnake, makeBoa, makeTherapyDecor,
} from './facilities.js';

// ================================================================ Indstillinger
const CFG = {
  playerSpeed: 4.2,
  guestSpeed: 2.3,
  staffSpeed: 2.6,
  catSpeed: 1.2,
  stayMin: 8, stayMax: 12,          // sekunder en gæst bliver på værelset
  wearMin: 0.12, wearMax: 0.34,      // slid pr. gæst pr. opgave
  playerCleanRate: 0.32,             // slid fjernet pr. sekund
  cleanerRate: 0.16,
  checkInTime: 0.7,
  receptionistCheckIn: 1.4,
  collectTime: 0.5,
  buyTime: 1.2,
  queueSad: 60, queueAngry: 100, queueLeave: 150,   // sekunder som en af de 2 forreste i køen
};

// Priser og oplåsning (startværdier fra designdokumentet)
const PRICES = {
  room: (owned) => 50 * owned,                     // værelse 2 = 50, derefter +50
  receptionist: (n) => (n === 0 ? 150 : 400),
  cleaner: () => 200,
  bathroom: (n) => 300 * Math.pow(2, n),
  gym: (n) => 800 * Math.pow(2, n),
  canteen: (n) => 1500 * Math.pow(2, n),
  spa: (n) => 2500 * Math.pow(2, n),
  therapy: () => 10000,
};
const UNLOCK = { receptionist: 2, cleaner: 1, bathroom: 2, gym: 3, canteen: 4, spa: 5, therapy: 6 };   // kun badeværelse bruger værelsestallet; resten låses op én ad gangen
const CAPACITY = { bathroom: 4, gym: 10, canteen: 10, spa: 8 };
const MAX_RECEPTIONISTS = 3;

const TASKS = [
  { key: 'vac', icon: '🧹', name: 'Støvsug' },
  { key: 'spray', icon: '🧽', name: 'Overflader' },
  { key: 'bed', icon: '🛏️', name: 'Sengetøj' },
  { key: 'trash', icon: '🗑️', name: 'Skrald' },
];

const COLORS = {
  grass: '#86cf5a', wood: '#f1bb8c', carpet: '#d9443f', carpetEdge: '#b8322f',
  roomFloor: '#f4a8a2', dirty: '#5e5048', bath: '#a6d8f0', gym: '#b9bdc8', canteen: '#f6e3b4', spa: '#d4eef5', therapy: '#cfe8c0',
  wall: '#f6dfc4', wallCap: '#fff3e2', wallBand: '#e2703c', door: '#f2892d',
  desk: '#f5d49a', deskTop: '#ffe7b8',
};

// ================================================================ Geometri / layout
const CORR = 1.5;              // halv korridorbredde
const ROOM_HALF = 2.4;         // halv værelsesstørrelse
const ROW_PITCH = 5;
const LOBBY = { x0: -6, x1: 6, z0: 4, z1: 11 };
const DESK_Z = 7;
const SPOT_DX = 2.2;
const PASS_X = -3.6;
const SAFE = new THREE.Vector3(-2.15, 0, 7.0);   // pengeskab ved skranken
const PAY = new THREE.Vector3(-2.15, 0, 8.0);    // her lægger gæsterne pengene
const PILE = SAFE;
const SPAWN = new THREE.Vector3(0.7, 0, 14.5);
const EXIT = new THREE.Vector3(-0.7, 0, 15);

const rowZ = (r) => 1.5 - r * ROW_PITCH;
// Flere gange: hver gang har 7 værelser på hver side (14 pladser). Når en gang er fuld,
// starter en ny ved siden af – først til højre, så til venstre, så længere ude osv.
// Gangene forbindes af en tværgang langs lobbyens bagkant.
const ROWS_PER_CORR = 7;
const SLOTS_PER_CORR = ROWS_PER_CORR * 2;
const CORR_SPACING = 2 * (CORR + 2 * ROOM_HALF);   // 12,6
const HALL = { z0: 4.0, z1: 6.2, zc: 5.1 };
function corrX(c) {
  if (c === 0) return 0;
  const k = Math.ceil(c / 2);
  return (c % 2 === 1 ? 1 : -1) * k * CORR_SPACING;
}
function slotInfo(i) {
  const c = Math.floor(i / SLOTS_PER_CORR);
  const j = i % SLOTS_PER_CORR;
  const row = Math.floor(j / 2);
  const side = j % 2 === 0 ? -1 : 1;
  const ox = corrX(c);
  const cz = rowZ(row);
  const cx = ox + side * (CORR + ROOM_HALF);
  return {
    c, ox, row, side, cx, cz,
    inner: new THREE.Vector3(ox + side * (CORR + 0.8), 0, cz + 1.4),
    outer: new THREE.Vector3(ox + side * 0.7, 0, cz + 1.4),
    center: new THREE.Vector3(cx, 0, cz),
  };
}
let corridorCount = 1;   // sættes i buildWorld

// ================================================================ Tilstand
const state = {
  money: 0,
  pile: 0,
  slots: [{ type: 'room', wear: { vac: 0, spray: 0, bed: 0, trash: 0 } }],
  receptionists: 0,
  cleaners: 0,
};

function load() {
  try {
    const raw = localStorage.getItem('hotel-moltenow-save');
    if (!raw) return;
    const s = JSON.parse(raw);
    Object.assign(state, s);
    // Huller i listen (fra ældre gemte spil) bliver til tomme pladser
    state.slots = (Array.isArray(state.slots) ? state.slots : []).map((x) => (x && x.type ? x : { type: 'empty' }));
    if (!state.slots.some((x) => x.type === 'room')) state.slots[0] = { type: 'room', wear: { vac: 0, spray: 0, bed: 0, trash: 0 } };
  } catch (e) { /* ingen gemt spil */ }
}
let noSave = false;
function save() {
  if (noSave) return;
  try { state.guests = serializeGuests(); } catch (e) {}
  try { localStorage.setItem('hotel-moltenow-save', JSON.stringify(state)); } catch (e) {}
}

// En plads kan være tom ('empty'), hvis man har bygget længere fremme først
const built = (s) => !!s && !!s.type && s.type !== 'empty';
function setSlot(i, data) {
  while (state.slots.length < i) state.slots.push({ type: 'empty' });
  state.slots[i] = data;
}
const count = (type) => state.slots.filter((s) => s?.type === type).length;
const roomsOwned = () => count('room');
const spotsCount = () => Math.min(MAX_RECEPTIONISTS, state.receptionists + 1);

function xpTotal() {
  const animals = state.slots.reduce((n, s) => n + (s?.animals ? s.animals.length : 0), 0);
  return roomsOwned() * 10 + count('bathroom') * 25 + count('gym') * 30
    + count('canteen') * 40 + count('spa') * 50 + count('therapy') * 100 + animals * 20
    + state.receptionists * 15 + state.cleaners * 15;
}
function levelFromXp(xp) { return 1 + Math.floor(Math.sqrt(xp / 12)); }
function xpForLevel(l) { return 12 * (l - 1) * (l - 1); }
const level = () => levelFromXp(xpTotal());

// Hvor mange af hver facilitet hotellet må have.
// Badeværelser: ubegrænset. Dyreterapi: 1. Fitness, kantine og badeområde:
// 1 for 1–2 gange med værelser, 2 for 3–4 gange, 3 for et stort hotel (5+ gange).
// Antal fulde gange med værelser (en gang = 14 værelser)
const roomCorridors = () => Math.max(1, Math.ceil(roomsOwned() / SLOTS_PER_CORR));
function maxFacility(type) {
  if (type === 'bathroom') return Infinity;
  if (type === 'therapy') return 1;
  const c = roomCorridors();
  return c <= 2 ? 1 : c <= 4 ? 2 : 3;
}

function overloaded() {
  const rooms = roomsOwned();
  const list = [];
  if (rooms >= 3 && rooms > count('bathroom') * CAPACITY.bathroom) list.push('bathroom');
  for (const t of ['gym', 'canteen', 'spa']) {
    if (count(t) > 0 && rooms > count(t) * CAPACITY[t]) list.push(t);
  }
  // Rigtig kø foran en facilitet tæller også som overbelastet
  for (const t of ['bathroom', 'gym', 'canteen', 'spa']) {
    if (!list.includes(t) && facQueueOf(t) >= 2) list.push(t);
  }
  // Man kan ikke bede om mere, end hotellet må have
  return list.filter((t) => count(t) < maxFacility(t));
}

// ================================================================ Three.js opsætning
ensureUI();
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
// Opløsning tilpasser sig: starter skarpt og sænkes lidt, hvis spillet hakker
const DPR_STEPS = [2, 1.75, 1.5, 1.25, 1];
let dprIdx = Math.max(0, DPR_STEPS.findIndex((v) => v <= Math.min(window.devicePixelRatio, 2)));
renderer.setPixelRatio(DPR_STEPS[dprIdx]);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.grass);

const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
const CAM_OFFSET = new THREE.Vector3(0, 16.5, 9.5);

scene.add(new THREE.HemisphereLight(0xffffff, 0xcdb79a, 1.25));
const sun = new THREE.DirectionalLight(0xffffff, 1.5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -14; sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14; sun.shadow.camera.bottom = -14;
sun.shadow.camera.near = 1; sun.shadow.camera.far = 50;
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Smallere skærm = lidt længere væk, så man ser nok af hotellet
  camera.fov = w / h < 0.7 ? 46 : 40;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), mat(COLORS.grass));
grass.rotation.x = -Math.PI / 2;
grass.position.y = -0.02;
grass.receiveShadow = true;
scene.add(grass);

// ================================================================ Verden (genbygges ved køb)
let world = new THREE.Group();
scene.add(world);
let walkRects = [];
let doorRects = [];   // { i, rect, mesh } – lukkes når værelset er optaget
let rubCandidates = [];
let rubSpots = [];
let plantSpots = [];
let facilityAnims = [];
const facBags = new Map();   // boksepuder pr. plads
let blockRects = [];
const roomFloors = new Map(); // slot-index -> mesh
const roomTvs = new Map();    // slot-index -> skærm-materiale
const facDoors = new Map();   // slot-index -> båsedøre på badeværelset

function floor(x0, x1, z0, z1, color, y = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, 0.06, z1 - z0), mat(color));
  m.position.set((x0 + x1) / 2, y - 0.03, (z0 + z1) / 2);
  m.receiveShadow = true;
  world.add(m);
  return m;
}

function wall(x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.01) return;
  const g = new THREE.Group();
  const h = 0.9, t = 0.2;
  const body = rbox(len + t, h, t, COLORS.wall, 0.03);
  body.position.y = h / 2;
  const band = new THREE.Mesh(new THREE.BoxGeometry(len + t + 0.01, 0.16, t + 0.02), mat(COLORS.wallBand));
  band.position.y = 0.08;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(len + t + 0.02, 0.05, t + 0.04), mat(COLORS.wallCap));
  cap.position.y = h + 0.02;
  g.add(body, band, cap);
  g.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
  g.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
  world.add(g);
  // Steder hvor kattene kan gnubbe sig: ved hjørner/ender af væggen og midt på lange vægge
  const dx = (x1 - x0) / len, dz = (z1 - z0) / len;
  const nx = -dz, nz = dx;
  const anchors = [[0, 1], [len, -1]];
  if (len > 2.2) anchors.push([len / 2 - 0.45, 1]);
  for (const [a, dirSign] of anchors) {
    for (const sd of [-1, 1]) {
      const off = 0.37;
      const sx = x0 + dx * (a + dirSign * 0.2) + nx * off * sd;
      const sz = z0 + dz * (a + dirSign * 0.2) + nz * off * sd;
      rubCandidates.push({
        start: V(sx, sz),
        end: V(sx + dx * dirSign * 0.9, sz + dz * dirSign * 0.9),
        normal: V(-nx * sd, -nz * sd),
      });
    }
  }
}

function doorPosts(x, z) {
  for (const dz of [-0.62, 0.62]) {
    const p = rbox(0.28, 1.0, 0.16, COLORS.door, 0.04);
    p.position.set(x, 0.5, z + dz);
    world.add(p);
  }
}

function buildWorld() {
  scene.remove(world);
  // Frigiv den gamle verdens grafikhukommelse (ellers vokser den ved hvert køb)
  world.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const m = o.material;
    if (m && !Array.isArray(m) && m.map) m.map.dispose();
  });
  world = new THREE.Group();
  scene.add(world);
  walkRects = [];
  blockRects = [];
  facilityAnims = [];
  facBags.clear();
  rubCandidates = [];
  plantSpots = [];
  doorRects = [];
  roomFloors.clear();
  roomTvs.clear();
  facDoors.clear();

  const maxIdx = Math.max(0, ...state.slots.map((x, k) => (built(x) ? k : 0)), ...offers.filter((o) => o.slot != null).map((o) => o.slot));
  const maxC = Math.floor(maxIdx / SLOTS_PER_CORR);
  corridorCount = maxC + 1;
  const rowsIn = (c) => (c < maxC ? ROWS_PER_CORR : Math.max(1, Math.ceil(((maxIdx % SLOTS_PER_CORR) + 1) / 2)));
  // Tværgang til venstre/højre, hvis der er gange i den side
  const hallEnd = { '-1': 0, '1': 0 };
  for (let c = 1; c <= maxC; c++) {
    const ox = corrX(c);
    const sg = Math.sign(ox);
    hallEnd[sg] = Math.max(hallEnd[sg], Math.abs(ox) + CORR + 0.1);
  }

  // Lobby
  floor(LOBBY.x0, LOBBY.x1, LOBBY.z0, LOBBY.z1, COLORS.wood);
  floor(-1.0, 1.0, LOBBY.z0, LOBBY.z1, COLORS.carpetEdge, 0.005);
  floor(-0.85, 0.85, LOBBY.z0, LOBBY.z1, COLORS.carpet, 0.01);
  floor(-1.0, 1.0, LOBBY.z1, 16, '#d9c3a0', -0.005); // gangsti ude på græsset
  // Indgangsportal med hotellets navn og blomster
  const sign = makeHotelSign('Hotel Moltenow');
  sign.position.set(0, 0, 12.6);
  world.add(sign);
  for (const sx of [-1, 1]) {
    const bed = makeFlowerBed(2.4, 0.6);
    bed.position.set(sx * 3.2, 0, 11.55);
    world.add(bed);
  }
  // Lobbyens sidevægge – med åbning ud til tværgangen, hvis den findes
  wall(LOBBY.x0, hallEnd[-1] ? HALL.z1 : LOBBY.z0, LOBBY.x0, LOBBY.z1);
  wall(LOBBY.x1, hallEnd[1] ? HALL.z1 : LOBBY.z0, LOBBY.x1, LOBBY.z1);
  for (const sg of [-1, 1]) {
    const end = hallEnd[sg];
    if (!end) continue;
    const a = sg * Math.abs(LOBBY.x1), b = sg * end;
    floor(Math.min(a, b), Math.max(a, b), HALL.z0, HALL.z1, COLORS.wood);
    floor(Math.min(a, b), Math.max(a, b), HALL.zc - 0.5, HALL.zc + 0.5, COLORS.carpet, 0.01);
    walkRects.push({ x0: sg > 0 ? a - 0.3 : b + 0.15, x1: sg > 0 ? b - 0.15 : a + 0.3, z0: HALL.z0 + 0.15, z1: HALL.z1 - 0.15 });
    wall(a, HALL.z1, b, HALL.z1);   // forvæg
    wall(b, HALL.z0, b, HALL.z1);   // endevæg
    // Bagvæg med åbninger ind til gangene
    const gaps = [];
    for (let c = 1; c <= maxC; c++) if (Math.sign(corrX(c)) === sg) gaps.push(corrX(c));
    gaps.sort((u, v) => Math.abs(u) - Math.abs(v));
    let from = a;
    for (const gx of gaps) {
      const g0 = gx - sg * (CORR + 0.1);
      wall(from, HALL.z0, g0, HALL.z0);
      from = gx + sg * (CORR + 0.1);
    }
    if (Math.abs(from) < end - 0.05) wall(from, HALL.z0, b, HALL.z0);
  }
  wall(LOBBY.x0, LOBBY.z1, -1.5, LOBBY.z1);
  wall(1.5, LOBBY.z1, LOBBY.x1, LOBBY.z1);
  wall(LOBBY.x0, LOBBY.z0, -CORR - 0.1, LOBBY.z0);
  wall(CORR + 0.1, LOBBY.z0, LOBBY.x1, LOBBY.z0);
  for (const [px, pz] of [[-5.4, 7.9], [-5.4, 4.6], [5.4, 4.6]]) {
    const p = makePlant();
    p.position.set(px, 0, pz);
    world.add(p);
    plantSpots.push(V(px, pz));
  }
  walkRects.push({ x0: LOBBY.x0 + 0.2, x1: LOBBY.x1 - 0.2, z0: LOBBY.z0 + 0.25, z1: LOBBY.z1 - 0.2 });

  // Skranke (udvides med flere receptionister)
  const spots = spotsCount();
  const dx0 = -1.5, dx1 = 1.5 + SPOT_DX * (spots - 1);
  const desk = rbox(dx1 - dx0, 0.85, 0.8, COLORS.desk, 0.08);
  desk.position.set((dx0 + dx1) / 2, 0.425, DESK_Z);
  const top = rbox(dx1 - dx0 + 0.12, 0.08, 0.92, COLORS.deskTop, 0.04);
  top.position.set((dx0 + dx1) / 2, 0.88, DESK_Z);
  world.add(desk, top);
  // Skilt på fronten
  const rsign = makeReceptionSign();
  rsign.position.set(0, 0.5, DESK_Z + 0.42);
  world.add(rsign);
  // Ting på skranken ved hver plads
  const TOP = 0.92;
  for (let i = 0; i < spots; i++) {
    const x = i * SPOT_DX;
    const book = makeGuestBook();
    book.position.set(x - 0.5, TOP, DESK_Z + 0.18);
    book.rotation.y = 0.15;
    const bell = makeDeskBell();
    bell.position.set(x + 0.55, TOP, DESK_Z + 0.25);
    const laptop = makeLaptop();
    laptop.position.set(x + 0.02, TOP, DESK_Z - 0.12);
    laptop.rotation.y = Math.PI + 0.12;   // skærmen vender mod receptionisten
    const phone = makeDeskPhone();
    phone.position.set(x - 0.55, TOP, DESK_Z - 0.2);
    phone.rotation.y = Math.PI - 0.3;
    world.add(book, bell, laptop, phone);
  }
  blockRects.push({ x0: SAFE.x - 0.55, x1: dx1 + 0.2, z0: DESK_Z - 0.6, z1: DESK_Z + 0.6 });

  // Gange og rækker
  for (let c = 0; c <= maxC; c++) {
    const ox = corrX(c);
    const rows = rowsIn(c);
    const corrEnd = rowZ(rows - 1) - ROOM_HALF - 0.1;
    const top = c === 0 ? LOBBY.z0 : HALL.z0;
    floor(ox - CORR, ox + CORR, corrEnd, top, COLORS.wood);
    floor(ox - 1.0, ox + 1.0, corrEnd + 0.3, top, COLORS.carpetEdge, 0.005);
    floor(ox - 0.85, ox + 0.85, corrEnd + 0.3, top, COLORS.carpet, 0.01);
    walkRects.push({ x0: ox - CORR + 0.15, x1: ox + CORR - 0.15, z0: corrEnd + 0.2, z1: top + 0.5 });
    wall(ox - CORR - 0.1, corrEnd, ox + CORR + 0.1, corrEnd);
  for (let r = 0; r < rows; r++) {
    for (const side of [-1, 1]) {
      const i = c * SLOTS_PER_CORR + r * 2 + (side === -1 ? 0 : 1);
      const info = slotInfo(i);
      const slot = state.slots[i];
      const wx = ox + side * (CORR + 0.1);
      if (!built(slot)) {
        wall(wx, info.cz - ROOM_HALF, wx, info.cz + ROOM_HALF);
        continue;
      }
      buildSlot(i, slot, info);
    }
  }
  }

  // Gnubbesteder: skal kunne gås på, og ikke ved planter (kaktusser!)
  rubSpots = rubCandidates.filter((r) => walkable(r.start.x, r.start.z) && walkable(r.end.x, r.end.z)
    && !plantSpots.some((pp) => pp.distanceTo(r.start) < 0.9 || pp.distanceTo(r.end) < 0.9));

  mergeStatic(world);
}

// ---------------------------------------------------------------- Ydelse: slå stillestående ting sammen
// Alt i verden, der ikke bevæger sig, slås sammen til én tegne-ordre pr. materiale.
// Det skærer flere tusind små dele ned til nogle få hundrede.
function mergeStatic(root) {
  if (window.__noMerge) return;
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const remove = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (let p = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return;
    const m = o.material;
    if (Array.isArray(m) || m.transparent) return;
    const key = m.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) return;
    g.applyMatrix4(o.matrixWorld);
    if (!buckets.has(key)) buckets.set(key, { material: m, cast: o.castShadow, receive: o.receiveShadow, geos: [] });
    buckets.get(key).geos.push(g);
    remove.push(o);
  });
  for (const o of remove) o.parent.remove(o);
  for (const b of buckets.values()) {
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive || true;
    mesh.matrixAutoUpdate = false;
    root.add(mesh);
  }
}

function buildSlot(i, slot, info) {
  const { cx, cz, side } = info;
  const x0 = cx - ROOM_HALF, x1 = cx + ROOM_HALF, z0 = cz - ROOM_HALF, z1 = cz + ROOM_HALF;
  const color = { room: COLORS.roomFloor, bathroom: COLORS.bath, gym: COLORS.gym, canteen: COLORS.canteen, spa: COLORS.spa, therapy: COLORS.therapy }[slot.type];
  const f = floor(x0, x1, z0, z1, color);
  if (slot.type === 'room') {
    f.material = new THREE.MeshLambertMaterial({ color });
    roomFloors.set(i, f);
  }

  // Vægge med dør mod korridoren
  const wx = info.ox + side * (CORR + 0.1);
  const far = info.ox + side * (CORR + 0.1 + ROOM_HALF * 2);
  const doorZ = cz + 1.4;
  wall(wx, z0, wx, doorZ - 0.6);
  wall(wx, doorZ + 0.6, wx, z1);
  wall(far, z0, far, z1);
  wall(wx, z0, far, z0);
  if (info.row > 0) wall(wx, z1, far, z1); // række 0 deler væg med lobbyen
  doorPosts(wx, doorZ);

  walkRects.push({ x0: Math.min(x0, x1) + 0.35, x1: Math.max(x0, x1) - 0.35, z0: z0 + 0.35, z1: z1 - 0.35 });
  walkRects.push({ x0: Math.min(wx - 0.6, wx + 0.6), x1: Math.max(wx - 0.6, wx + 0.6), z0: doorZ - 0.5, z1: doorZ + 0.5 });

  if (slot.type === 'room') {
    // Døren hænger på et hængsel og svinger ind i værelset, når den åbnes
    const hinge = new THREE.Group();
    hinge.userData.dynamic = true;
    hinge.position.set(wx, 0, doorZ - 0.56);
    const door = rbox(0.12, 0.95, 1.12, '#c9772c', 0.03);
    door.position.set(0, 0.48, 0.56);
    hinge.add(door);
    const handle = rbox(0.18, 0.04, 0.12, '#e2b13c', 0.015);
    handle.position.set(0, 0.0, 0.42);
    door.add(handle);
    const sign = rbox(0.04, 0.22, 0.4, '#e3463c', 0.02);
    sign.position.set(-side * 0.08, 0.2, 0);
    door.add(sign);
    // Kattelem nederst i døren (hængslet foroven, svinger når en kat går igennem)
    const flapFrame = rbox(0.15, 0.27, 0.31, '#6b4423', 0.02);
    flapFrame.position.set(0, -0.48 + 0.15, 0);
    door.add(flapFrame);
    const flap = new THREE.Group();
    flap.position.set(0, -0.48 + 0.27, 0);
    const flapPanel = rbox(0.165, 0.22, 0.25, '#e9c48f', 0.02);
    flapPanel.position.y = -0.115;
    flap.add(flapPanel);
    door.add(flap);
    const openAngle = side * 1.62;
    hinge.rotation.y = openAngle;
    world.add(hinge);
    doorRects.push({ i, mesh: door, hinge, openAngle, closed: false, flap, cx: wx, cz: doorZ, rect: { x0: Math.min(wx - 0.6, wx + 0.6), x1: Math.max(wx - 0.6, wx + 0.6), z0: doorZ - 0.5, z1: doorZ + 0.5 } });
    const bed = makeBed(['#f7b8c8', '#b9d7f7', '#c9efb5', '#f7e1a8'][i % 4]);
    bed.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    bed.position.set(cx + side * 1.15, 0, cz - 0.6);
    world.add(bed);
    blockRects.push({ x0: Math.min(cx + side * 0.2, cx + side * 2.4), x1: Math.max(cx + side * 0.2, cx + side * 2.4), z0: cz - 1.5, z1: cz + 0.3 });
    const stand = rbox(0.45, 0.45, 0.45, '#f0a030', 0.05);
    stand.position.set(cx + side * 1.97, 0.225, cz + 0.55);
    world.add(stand);
    const lamp = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.16, 12, 1, true), new THREE.MeshLambertMaterial({ color: '#fff2c4', emissive: '#6b5a20', side: THREE.DoubleSide }));
    lamp.position.set(cx + side * 1.97, 0.62, cz + 0.55);
    world.add(lamp);
    // Tæppe, lille bord og to stole
    const rug = makeRug(2.1, 1.5, [['#e9d3a8', '#c65a4a', '#3f6fb5'], ['#d8e6f0', '#3f6fb5', '#e2b13c'], ['#efe0c8', '#5a9a5a', '#c65a4a']][i % 3]);
    rug.position.set(cx + side * 1.0, 0.012, cz + 1.4);
    world.add(rug);
    const table = makeSmallTable();
    table.position.set(cx + side * 1.0, 0, cz + 1.4);
    world.add(table);
    blockRects.push(sideRect(cx, side, 0.7, 1.3, cz + 1.1, cz + 1.7));
    for (const sx of [-1, 1]) {
      const chair = makeChair(['#5aa9a0', '#e07a5f', '#8e6ad0'][i % 3]);
      chair.position.set(cx + side * (1.0 + sx * 0.62), 0, cz + 1.4);
      chair.rotation.y = (side * sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      world.add(chair);
    }
    const bin = makeBucket();
    bin.position.set(cx - side * 1.9, 0, cz - 2.0);
    world.add(bin);
    const plant = makePlant();
    plant.position.set(cx + side * 1.95, 0, cz - 1.95);
    world.add(plant);
    plantSpots.push(V(cx + side * 1.95, cz - 1.95));
    // Klædeskab og spejl på bagvæggen
    const wardrobe = makeWardrobe();
    wardrobe.position.set(cx - side * 0.65, 0, cz - 2.03);
    world.add(wardrobe);
    blockRects.push(sideRect(cx, side, -1.2, -0.1, cz - 2.4, cz - 1.7));
    const mirror = makeMirror();
    mirror.position.set(cx + side * 0.5, 0.6, cz - 2.25);
    world.add(mirror);
    // TV på TV-møbel over for sengen (ved væggen ud mod gangen)
    const tvSet = makeTvSet();
    tvSet.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    tvSet.position.set(cx - side * 2.02, 0, cz - 0.6);
    world.add(tvSet);
    roomTvs.set(i, tvSet.userData.screen);
    blockRects.push(sideRect(cx, side, -2.4, -1.75, cz - 1.2, cz));
  } else if (slot.type === 'bathroom') {
    const X = (xl) => cx + side * xl;
    const faceIn = side > 0 ? -Math.PI / 2 : Math.PI / 2;   // vender ind mod rummet fra bagvæggen
    const faceOut = side > 0 ? Math.PI / 2 : -Math.PI / 2;  // vender ind mod rummet fra væggen mod gangen
    const tiles = makeTileFloor(4.6, 4.6);
    tiles.position.set(cx, 0.006, cz);
    world.add(tiles);

    // Lukkede toiletbåse til kvinder langs bagvæggen
    const stallZ = [-1.7, -0.85, 0.0];
    const stallDoors = [];
    for (const [k, zl] of stallZ.entries()) {
      const t = makeToilet();
      t.rotation.y = faceIn;
      t.position.set(X(2.05), 0, cz + zl);
      world.add(t);
      const doorHinge = new THREE.Group();
      doorHinge.userData.dynamic = true;
      // Hængslet sidder i den nederste side, så døren svinger væk fra håndvasken
      doorHinge.position.set(X(1.25), 0, cz + zl + 0.38);
      const door = rbox(0.05, 0.9, 0.74, '#f28fb0', 0.015);
      door.position.set(0, 0.55, -0.37);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), mat('#c9ced6'));
      knob.position.set(-side * 0.04, 0.55, -0.62);
      doorHinge.add(door, knob);
      doorHinge.rotation.y = side * 1.1;
      world.add(doorHinge);
      stallDoors.push({ hinge: doorHinge, open: side * 1.1 });
    }
    for (const zl of [-2.125, -1.275, -0.425, 0.425]) {
      const wallP = rbox(1.15, 1.0, 0.05, '#efe7f5', 0.015);
      wallP.position.set(X(1.825), 0.58, cz + zl);
      world.add(wallP);
    }
    const rail = rbox(0.05, 0.05, 2.6, '#c9ced6', 0.01);
    rail.position.set(X(1.25), 1.1, cz - 0.85);
    world.add(rail);
    const fSign = makeRestroomSign('♀', '#e8679a');
    fSign.position.set(X(1.22), 1.22, cz - 0.85);
    fSign.rotation.y = faceOut + Math.PI;
    world.add(fSign);
    facDoors.set(i, stallDoors);
    blockRects.push(sideRect(cx, side, 1.2, 2.4, cz - 2.4, cz + 0.45));

    // Pissoirer til mænd på væggen ud mod gangen
    for (const zl of [-1.9, -1.2, -0.5]) {
      const u = makeUrinal();
      u.rotation.y = faceOut;
      u.position.set(X(-2.2), 0, cz + zl);
      world.add(u);
    }
    for (const zl of [-1.55, -0.85]) {
      const d = makeUrinalDivider();
      d.position.set(X(-2.05), 0, cz + zl);
      d.rotation.y = Math.PI / 2;
      world.add(d);
    }
    const mSign = makeRestroomSign('♂', '#3f7fd1');
    mSign.position.set(X(-2.28), 1.12, cz - 1.2);
    mSign.rotation.y = faceOut;
    world.add(mSign);
    blockRects.push(sideRect(cx, side, -2.4, -2.0, cz - 2.3, cz - 0.2));

    // Håndvaske med spejle på væggen ved siden af
    const sinks = makeSinkCounter(2.2, 2);
    sinks.position.set(X(-0.35), 0, cz - 2.07);
    world.add(sinks);
    blockRects.push(sideRect(cx, side, -1.5, 0.8, cz - 2.4, cz - 1.8));
    // Håndtørrere
    const dryer1 = makeHandDryer();
    dryer1.position.set(X(1.0), 0, cz - 2.22);
    world.add(dryer1);
    const dryer2 = makeHandDryer();
    dryer2.rotation.y = faceOut;
    dryer2.position.set(X(-2.22), 0, cz + 0.3);
    world.add(dryer2);
  } else if (slot.type === 'gym') {
    const X = (xl) => cx + side * xl;
    const faceOut = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    const floor = makeGymFloor(4.7, 4.7);
    floor.position.set(cx, 0.006, cz);
    world.add(floor);
    // Løbebånd langs væggen øverst
    for (const xl of [0.35, 1.35]) {
      const t = makeTreadmill();
      t.position.set(X(xl), 0, cz - 1.55);
      world.add(t);
    }
    const mirror = makeGymMirror(2.4);
    mirror.position.set(X(0.85), 0, cz - 2.36);
    world.add(mirror);
    blockRects.push(sideRect(cx, side, -0.1, 1.8, cz - 2.4, cz - 0.8));
    // Håndvægte i hjørnet
    const rack = makeDumbbellRack();
    rack.rotation.y = faceOut + Math.PI;
    rack.position.set(X(2.15), 0, cz - 1.55);
    world.add(rack);
    blockRects.push(sideRect(cx, side, 1.9, 2.4, cz - 2.3, cz - 0.8));
    // Bænkpres
    const bench = makeBenchPress();
    bench.rotation.y = faceOut + Math.PI;
    bench.position.set(X(1.35), 0, cz + 0.35);
    world.add(bench);
    blockRects.push(sideRect(cx, side, 0.7, 2.25, cz - 0.05, cz + 0.75));
    // Pull-up bar mod bagvæggen
    const pull = makePullUpBar();
    pull.rotation.y = faceOut + Math.PI;
    pull.position.set(X(2.15), 0, cz + 1.65);
    world.add(pull);
    // Boksepude
    const bag = makePunchingBag(facilityAnims);
    bag.userData.dynamic = true;
    bag.position.set(X(0.55), 0, cz + 1.75);
    world.add(bag);
    facBags.set(i, bag);
    blockRects.push(sideRect(cx, side, 0.3, 0.8, cz + 1.5, cz + 2.0));
    // Detaljer: kettlebells, yogamåtter, vandautomat, håndklæder, plakat
    const kb = makeKettlebells();
    kb.position.set(X(-0.95), 0, cz - 2.15);
    world.add(kb);
    const mats = makeYogaMats();
    mats.position.set(X(-1.9), 0, cz - 2.0);
    world.add(mats);
    const cooler = makeWaterCooler();
    cooler.rotation.y = faceOut;
    cooler.position.set(X(-2.15), 0, cz - 0.6);
    world.add(cooler);
    const towels = makeTowelShelf();
    towels.rotation.y = faceOut;
    towels.position.set(X(-2.18), 0, cz + 0.2);
    world.add(towels);
    blockRects.push(sideRect(cx, side, -2.4, -1.95, cz - 2.4, cz + 0.55));
    blockRects.push(sideRect(cx, side, -1.3, -0.6, cz - 2.4, cz - 1.9));
    const poster = makeGymPoster();
    poster.rotation.y = faceOut + Math.PI;
    poster.position.set(X(2.36), 1.25, cz + 0.35);
    world.add(poster);
  } else if (slot.type === 'canteen') {
    const counter = makeCounter();
    counter.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    counter.position.set(cx + side * 1.9, 0, cz - 0.4);
    world.add(counter);
    blockRects.push(sideRect(cx, side, 1.5, 2.4, cz - 1.6, cz + 0.8));
    for (const [xl, zl] of [[0.4, -1.6], [-1.2, -1.6], [0.4, 0.2], [-1.2, 0.2]]) {
      const t = makeTableSet();
      t.position.set(cx + side * xl, 0, cz + zl);
      world.add(t);
    }
  } else if (slot.type === 'spa') {
    const pool = makePool(facilityAnims);
    pool.userData.dynamic = true;
    pool.position.set(cx + side * 0.95, 0, cz - 0.5);
    world.add(pool);
    blockRects.push(sideRect(cx, side, -0.4, 2.4, cz - 2.0, cz + 1.0));
    for (const [zl, c] of [[-1.5, '#4fb0e0'], [-0.2, '#f2a22c']]) {
      const l = makeLounger(c);
      l.position.set(cx - side * 1.25, 0, cz + zl);
      world.add(l);
    }
  } else if (slot.type === 'therapy') {
    const decor = makeTherapyDecor();
    decor.position.set(cx + side * 0.1, 0, cz + 0.2);
    decor.userData.sofa.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    world.add(decor);
    placeAnimal(makeBirdCage(facilityAnims), info, 1.85, -1.75, 'far');
    const owned = slot.animals || [];
    if (owned.includes('fish')) placeAnimal(makeAquarium(facilityAnims), info, 1.85, -0.45, 'far');
    if (owned.includes('parrot')) placeAnimal(makeParrot(facilityAnims), info, 1.85, 0.95, 'far');
    if (owned.includes('rats')) placeAnimal(makeRatCage(facilityAnims), info, -1.2, -1.85, 'top');
    if (owned.includes('rabbit')) placeAnimal(makeRabbitPen(facilityAnims), info, -0.05, -1.65, 'top');
    if (owned.includes('cornsnake')) placeAnimal(makeCornSnake(facilityAnims), info, -0.55, 1.85, 'bottom');
    if (owned.includes('boa')) placeAnimal(makeBoa(facilityAnims), info, 0.95, 1.8, 'bottom');
  }
}

// Rektangel målt fra rummets midte ind mod bagvæggen (xl) – virker for begge sider af gangen
function sideRect(cx, side, xa, xb, z0, z1) {
  const a = cx + side * xa, b = cx + side * xb;
  return { x0: Math.min(a, b), x1: Math.max(a, b), z0, z1 };
}
function placeAnimal(obj, info, xl, zl, wallSide) {
  obj.userData.dynamic = true;
  obj.position.set(info.cx + info.side * xl, 0, info.cz + zl);
  if (wallSide === 'far') obj.rotation.y = info.side > 0 ? -Math.PI / 2 : Math.PI / 2;
  else if (wallSide === 'bottom') obj.rotation.y = Math.PI;
  world.add(obj);
}

function updateRoomDirt() {
  for (const [i, f] of roomFloors) {
    const w = maxWear(state.slots[i]);
    f.material.color.set(COLORS.roomFloor).lerp(new THREE.Color(COLORS.dirty), Math.min(0.75, w * 0.75));
  }
}

// ================================================================ Gangbarhed og stier
function inRect(r, x, z, m = 0) {
  return x >= r.x0 + m && x <= r.x1 - m && z >= r.z0 + m && z <= r.z1 - m;
}
function walkable(x, z) {
  if (!walkRects.some((r) => inRect(r, x, z))) return false;
  return !blockRects.some((r) => inRect(r, x, z));
}

function areaOf(p) {
  for (let i = 0; i < state.slots.length; i++) {
    if (!built(state.slots[i])) continue;
    const info = slotInfo(i);
    if (Math.abs(p.x - info.cx) < ROOM_HALF && Math.abs(p.z - info.cz) < ROOM_HALF) return { kind: 'slot', i };
  }
  for (let c = 0; c < corridorCount; c++) {
    if (Math.abs(p.x - corrX(c)) <= CORR + 0.05 && p.z < (c === 0 ? LOBBY.z0 : HALL.z0)) return { kind: 'corridor', c };
  }
  if (Math.abs(p.x) > LOBBY.x1 - 0.05 && p.z >= HALL.z0 - 0.05 && p.z <= HALL.z1 + 0.05) return { kind: 'hall', s: Math.sign(p.x) };
  if (p.z < DESK_Z - 0.6) return { kind: 'back' };
  return { kind: 'front' };
}

const V = (x, z) => new THREE.Vector3(x, 0, z);
// Vejen fra et område hen til lobbyens "knudepunkt" (HUB). To ruter mødes i det
// første fælles punkt, og det punkt springes over, så man ikke går omveje.
const HUB = V(0, 4.6);
function corridorToHub(c) {
  const ox = corrX(c);
  if (c === 0) return [V(0, 3.6), HUB];
  const sg = Math.sign(ox);
  return [V(ox, 3.6), V(ox, HALL.zc), V(sg * (LOBBY.x1 - 0.6), HALL.zc), HUB];
}
function exitSeq(a, p) {
  if (a.kind === 'slot') { const s = slotInfo(a.i); return [s.inner.clone(), s.outer.clone(), ...corridorToHub(s.c)]; }
  if (a.kind === 'corridor') return corridorToHub(a.c);
  if (a.kind === 'hall') return [V(p.x, HALL.zc), V(a.s * (LOBBY.x1 - 0.6), HALL.zc), HUB];
  if (a.kind === 'back') return [HUB];
  if (a.kind === 'front') return [V(PASS_X, Math.min(Math.max(p.z, DESK_Z + 0.9), 10)), V(PASS_X, 5.2), HUB];
  return [HUB];
}
const samePt = (u, v) => Math.abs(u.x - v.x) < 0.01 && Math.abs(u.z - v.z) < 0.01;
function getPath(from, to) {
  const a = areaOf(from), b = areaOf(to);
  if (a.kind === b.kind && (a.kind !== 'slot' || a.i === b.i) && (a.kind !== 'corridor' || a.c === b.c) && (a.kind !== 'hall' || a.s === b.s)) return [to.clone()];
  if ((a.kind === 'back' && b.kind === 'front') || (a.kind === 'front' && b.kind === 'back')) {
    return [V(PASS_X, a.kind === 'front' ? Math.max(from.z, DESK_Z + 0.9) : 5.2),
      V(PASS_X, a.kind === 'front' ? 5.2 : DESK_Z + 0.9), to.clone()];
  }
  const sa = exitSeq(a, from), sb = exitSeq(b, to);
  for (let i = 0; i < sa.length; i++) {
    const j = sb.findIndex((q) => samePt(q, sa[i]));
    if (j >= 0) {
      // Gå ikke helt hen til det fælles punkt, hvis begge er i samme gang/område
      return [...sa.slice(0, i), ...sb.slice(0, j).reverse(), to.clone()].map((v) => v.clone());
    }
  }
  return [...sa, ...sb.reverse(), to.clone()].map((v) => v.clone());
}

// Flyt en figur langs en sti. Returnerer true når stien er færdig.
function followPath(ent, dt, speed) {
  if (!ent.path || ent.path.length === 0) return true;
  const target = ent.path[0];
  const pos = ent.mesh.position;
  const dx = target.x - pos.x, dz = target.z - pos.z;
  const d = Math.hypot(dx, dz);
  const step = speed * dt;
  if (d <= step) {
    pos.x = target.x; pos.z = target.z;
    ent.path.shift();
    return ent.path.length === 0;
  }
  pos.x += (dx / d) * step;
  pos.z += (dz / d) * step;
  turnTowards(ent.mesh, dx, dz, dt);
  return false;
}
function turnTowards(mesh, dx, dz, dt) {
  const target = Math.atan2(dx, dz);
  let diff = target - mesh.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  mesh.rotation.y += diff * Math.min(1, dt * 12);
}

// ================================================================ DOM-overlay (ikoner over verden)
const overlay = document.getElementById('overlay');
const tmpV = new THREE.Vector3();
function toScreen(x, y, z) {
  tmpV.set(x, y, z).project(camera);
  return { x: (tmpV.x * 0.5 + 0.5) * window.innerWidth, y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight, ok: tmpV.z < 1 };
}
function el(cls, html = '') {
  const d = document.createElement('div');
  d.className = cls;
  d.innerHTML = html;
  overlay.appendChild(d);
  return d;
}
function placeEl(d, x, y, z) {
  const s = toScreen(x, y, z);
  const px = Math.round(s.x), py = Math.round(s.y);
  if (d._px !== px) { d.style.left = px + 'px'; d._px = px; }
  if (d._py !== py) { d.style.top = py + 'px'; d._py = py; }
  const disp = s.ok ? '' : 'none';
  if (d._disp !== disp) { d.style.display = disp; d._disp = disp; }
}
function makeBadge(icon, color = '#2fb67c') {
  const d = el('badge', `<div class="in">${icon}</div>`);
  d.style.setProperty('--c', color);
  return d;
}
function setBadge(d, progress, color, icon) {
  d.style.setProperty('--deg', Math.round(progress * 360) + 'deg');
  if (color) d.style.setProperty('--c', color);
  if (icon && d.firstChild.textContent !== icon) d.firstChild.textContent = icon;
}
// Opgave-ikon: fyldes op nedefra i takt med snavset, vokser lidt og bliver grå med lås når værelset er optaget
// Glidende farve: grøn -> orange -> rød
const C_GREEN = new THREE.Color('#2fb67c'), C_ORANGE = new THREE.Color('#f2a22c'), C_RED = new THREE.Color('#e3463c');
const tmpC = new THREE.Color();
function blendWearColor(w) {
  const f = Math.min(1, w / 0.75);
  if (f < 0.5) tmpC.copy(C_GREEN).lerp(C_ORANGE, f / 0.5);
  else tmpC.copy(C_ORANGE).lerp(C_RED, (f - 0.5) / 0.5);
  return '#' + tmpC.getHexString();
}
function hideEl(d) { if (d._disp !== 'none') { d.style.display = 'none'; d._disp = 'none'; } }
function setWearBadge(d, w, progress, locked, color) {
  const f = Math.min(1, w / 0.75);
  const col = color || wearColor(w);
  // Skriv kun til siden, når noget har ændret sig
  const key = `${Math.round(f * 50)}|${Math.round(progress * 60)}|${locked}|${col}`;
  if (d._wkey === key) return;
  d._wkey = key;
  d.style.setProperty('--deg', Math.round(progress * 360) + 'deg');
  d.firstChild.style.background = `linear-gradient(to top, ${col} ${Math.round(f * 100)}%, rgba(255,255,255,.9) ${Math.round(f * 100)}%)`;
  d.style.transform = `scale(${(0.62 + 0.38 * f).toFixed(2)})`;
  d.classList.toggle('locked', locked);
}
const DIRTY = 0.03;   // over dette skal opgaven gøres, før næste gæst kan komme ind
const wearColor = (w) => (w < 0.35 ? '#2fb67c' : w < 0.75 ? '#f2a22c' : '#e3463c');
// Vedligeholdelse af faciliteter
const FAC_TASKS = {
  bathroom: [{ key: 'towel', icon: '🧺', name: 'Håndklæder' }, { key: 'paper', icon: '🧻', name: 'Toiletpapir' }],
  gym: [{ key: 'sweat', icon: '💦', name: 'Tør sved af' }, { key: 'gymclean', icon: '🧹', name: 'Rengøring' }],
  canteen: [{ key: 'dishes', icon: '🍽️', name: 'Ryd op' }, { key: 'wipe', icon: '🧽', name: 'Tør borde af' }],
};
const tasksOf = (slot) => (slot?.type === 'room' ? TASKS : FAC_TASKS[slot?.type] || []);
function ensureWear(slot) {
  slot.wear = slot.wear || {};
  for (const t of tasksOf(slot)) if (typeof slot.wear[t.key] !== 'number') slot.wear[t.key] = 0;
}
const maxWear = (slot) => Math.max(0, ...tasksOf(slot).map((t) => slot.wear[t.key] || 0));
// Rengøringsdamernes prioritet: beskidte værelser først, men røde faciliteter går foran grønne værelser
function cleanPriority(slot) {
  const w = maxWear(slot);
  if (slot.type === 'room') return w >= 0.35 ? 4 : 2;
  return w >= 0.75 ? 3 : 1;
}

// ================================================================ Toast
const toastEl = document.getElementById('toast');
let toastTimer = 0;
const toastSeen = new Map();
function toast(msg, secs = 3, key = null, cooldown = 0) {
  if (key) {
    const last = toastSeen.get(key) || -999;
    if (clock.elapsedTime - last < cooldown) return;
    toastSeen.set(key, clock.elapsedTime);
  }
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  toastTimer = secs;
}

// ================================================================ HUD
const moneyEl = document.getElementById('money');
const moneyVal = document.getElementById('money-value');
const levelEl = document.getElementById('level');
const xpFill = document.getElementById('xp-fill');
let lastLevel = 0;
// ---------------------------------------------------------------- Pris pr. gæst
// Grundpris (stiger med level) ganget med en bonus for hotellets faciliteter.
const FAC_BONUS = { bathroom: 0.15, gym: 0.2, canteen: 0.25, spa: 0.3, therapy: 0.4 };
function facilityBonus() {
  let b = 0;
  for (const [type, v] of Object.entries(FAC_BONUS)) {
    const n = count(type);
    if (n > 0) b += v + Math.min(3, n - 1) * 0.05;
  }
  const animals = state.slots.reduce((m, x) => m + (x?.animals ? x.animals.length : 0), 0);
  return b + animals * 0.05;
}
const roomPrice = () => (12 + level() * 2) * (1 + facilityBonus());

function updateHud() {
  const rateEl = document.getElementById('rate');
  if (rateEl) {
    const bonus = Math.round(facilityBonus() * 100);
    rateEl.textContent = `🛏️ ${Math.round(roomPrice())} pr. gæst` + (bonus ? `  (+${bonus}%)` : '');
  }
  moneyVal.textContent = Math.floor(state.money).toLocaleString('da-DK');
  const xp = xpTotal();
  const l = levelFromXp(xp);
  levelEl.textContent = l;
  const a = xpForLevel(l), b = xpForLevel(l + 1);
  xpFill.style.width = Math.round(((xp - a) / (b - a)) * 100) + '%';
  document.getElementById('xp-text').textContent = `${xp - a} / ${b - a} XP`;
  if (lastLevel && l > lastLevel) {
    const st = document.getElementById('star-svg');
    st.classList.remove('pop'); void st.getBoundingClientRect(); st.classList.add('pop');
    toast(`⭐ Hotellet er nu level ${l}! Flere gæster på vej.`, 3);
    sound.levelUp();
  }
  lastLevel = l;
}
function bumpMoney() {
  moneyEl.classList.remove('bump');
  void moneyEl.offsetWidth;
  moneyEl.classList.add('bump');
}

// ================================================================ Spilleren
const player = {
  mesh: makePerson({
    skin: '#f7cfb0', hair: '#d8662a', hairStyle: 'pony', top: '#ffffff', vest: '#d9452b',
    bottom: 'skirt', bottomColor: '#232323',
  }),
};
player.mesh.position.set(0, 0, 9.4);
player.mesh.rotation.y = Math.PI;
scene.add(player.mesh);

// ================================================================ Input: joystick + tastatur
const joyEl = document.getElementById('joystick');
const knobEl = document.getElementById('knob');
const input = { x: 0, z: 0, active: false, id: null, ox: 0, oy: 0 };
const keys = new Set();

function joyStart(id, x, y) {
  sound.unlock();
  input.active = true; input.id = id; input.ox = x; input.oy = y;
  joyEl.style.left = x + 'px'; joyEl.style.top = y + 'px';
  joyEl.style.display = 'block';
  knobEl.style.transform = 'translate(0,0)';
}
function joyMove(x, y) {
  const max = 52;
  let dx = x - input.ox, dy = y - input.oy;
  let d = Math.hypot(dx, dy);
  if (d > max) {
    // Cirklen følger med fingeren, så man altid holder topfart
    input.ox = x - (dx / d) * max;
    input.oy = y - (dy / d) * max;
    joyEl.style.left = input.ox + 'px';
    joyEl.style.top = input.oy + 'px';
    dx = (dx / d) * max; dy = (dy / d) * max; d = max;
  }
  knobEl.style.transform = `translate(${dx}px, ${dy}px)`;
  const mag = Math.min(1, d / (max * 0.75));   // fuld fart allerede lidt før kanten
  input.x = d > 4 ? (dx / d) * mag : 0;
  input.z = d > 4 ? (dy / d) * mag : 0;
}
function joyEnd() {
  input.active = false; input.id = null; input.x = 0; input.z = 0;
  joyEl.style.display = 'none';
}
// Zoom med to fingre (knib) – og musehjul på computer
let zoom = Number(localStorage.getItem('hotel-moltenow-zoom')) || 1;
const ZOOM_MIN = 0.5;
// Man kan zoome længere ud, jo større hotellet bliver
const zoomMax = () => Math.min(4.5, 1.8 + 0.07 * state.slots.filter(built).length + 0.4 * (corridorCount - 1));
const pinch = { active: false, d0: 0, z0: 1 };
const touchDist = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
function setZoom(z) {
  zoom = Math.max(ZOOM_MIN, Math.min(zoomMax(), z));
  try { localStorage.setItem('hotel-moltenow-zoom', String(zoom)); } catch (e) {}
}
window.addEventListener('wheel', (e) => { setZoom(zoom * (1 + e.deltaY * 0.001)); e.preventDefault(); }, { passive: false });

window.addEventListener('touchstart', (e) => {
  if (e.target.closest && e.target.closest('.ui')) return;
  if (e.touches.length >= 2) {
    joyEnd();
    pinch.active = true;
    pinch.d0 = touchDist(e);
    pinch.z0 = zoom;
    e.preventDefault();
    return;
  }
  if (pinch.active || input.active) return;
  const t = e.changedTouches[0];
  joyStart(t.identifier, t.clientX, t.clientY);
  e.preventDefault();
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  if (pinch.active) {
    if (e.touches.length >= 2) setZoom(pinch.z0 * (pinch.d0 / Math.max(10, touchDist(e))));
    e.preventDefault();
    return;
  }
  for (const t of e.changedTouches) if (t.identifier === input.id) joyMove(t.clientX, t.clientY);
  e.preventDefault();
}, { passive: false });
window.addEventListener('touchend', (e) => {
  if (pinch.active) { if (e.touches.length === 0) pinch.active = false; return; }
  for (const t of e.changedTouches) if (t.identifier === input.id) joyEnd();
});
window.addEventListener('touchcancel', () => { joyEnd(); pinch.active = false; });
window.addEventListener('mousedown', (e) => { if (!e.target.closest('.ui')) joyStart('mouse', e.clientX, e.clientY); });
window.addEventListener('mousemove', (e) => { if (input.id === 'mouse') joyMove(e.clientX, e.clientY); });
window.addEventListener('mouseup', () => { if (input.id === 'mouse') joyEnd(); });
window.addEventListener('keydown', (e) => { keys.add(e.key.toLowerCase()); sound.unlock(); });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function readInput() {
  let x = input.x, z = input.z;
  if (keys.has('a') || keys.has('arrowleft')) x -= 1;
  if (keys.has('d') || keys.has('arrowright')) x += 1;
  if (keys.has('w') || keys.has('arrowup')) z -= 1;
  if (keys.has('s') || keys.has('arrowdown')) z += 1;
  const m = Math.hypot(x, z);
  if (m > 1) { x /= m; z /= m; }
  return { x, z, m: Math.min(1, m) };
}

const STAY_STATES = new Set(['inRoom', 'toFacility', 'facQueue', 'goingIn', 'using', 'backToRoom']);
const isOccupied = (i) => STAY_STATES.has(roomRuntime[i]?.occupied?.state);
function playerCanStep(x, z) {
  if (!walkable(x, z)) return false;
  // Lukket dør til et optaget værelse (men man kan altid gå ud igen)
  const cur = player.mesh.position;
  const here = areaOf(cur);
  for (const d of doorRects) {
    // Spærret både når gæsten er derinde og når en gæst er på vej derind
    const guest = roomRuntime[d.i]?.occupied;
    if (!guest || (here.kind === 'slot' && here.i === d.i)) continue;
    if (inRect(d.rect, cur.x, cur.z)) {
      // Står allerede i døråbningen: må gå ud, men ikke ind i værelset
      const to = areaOf(V(x, z));
      if (to.kind === 'slot' && to.i === d.i) return false;
      continue;
    }
    if (inRect(d.rect, x, z)) {
      if (isOccupied(d.i)) toast('Værelset er optaget – der er en gæst derinde 💤', 2, 'occupied', 4);
      else toast('En gæst er på vej til værelset 🧳', 2, 'reserved', 4);
      return false;
    }
  }
  return true;
}

function updatePlayer(dt) {
  const inp = readInput();
  const pos = player.mesh.position;
  const moving = inp.m > 0.05;
  if (moving) {
    const sp = CFG.playerSpeed * inp.m * dt;
    const nx = pos.x + inp.x * sp, nz = pos.z + inp.z * sp;
    if (playerCanStep(nx, nz)) { pos.x = nx; pos.z = nz; }
    else if (playerCanStep(nx, pos.z)) pos.x = nx;
    else if (playerCanStep(pos.x, nz)) pos.z = nz;
    turnTowards(player.mesh, inp.x, inp.z, dt);
  }
  animatePerson(player.mesh, dt, moving);
}

// ================================================================ Gæster
const guestLooks = [];
const SKINS = ['#f7d4b8', '#eab48f', '#c98b62', '#8d5a3b', '#f3c6a5'];
const HAIRS = ['#2b1d14', '#5a3825', '#e0c070', '#9a4f2a', '#1a1a1a', '#b8b8b8'];
const TOPS = ['#5b7bd5', '#57b4e0', '#e2c94c', '#8e6ad0', '#5ac48a', '#e07a9d', '#e46b46'];
const BOTTOMS = ['#3a3f55', '#2e5e9e', '#6b4e3d', '#2a2a2a', '#7a7a8a'];
const STYLES = ['short', 'spiky', 'bun', 'long', 'bob', 'curly', 'pony'];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function randomGuestLook() {
  const skirt = Math.random() < 0.4;
  return {
    skin: pick(SKINS), hair: pick(HAIRS), hairStyle: pick(STYLES), top: pick(TOPS),
    bottom: skirt ? 'skirt' : 'pants', bottomColor: pick(BOTTOMS),
    glasses: Math.random() < 0.15, shoes: pick(['#2a2a2a', '#ffffff', '#8b5a2b', '#c0392b']),
  };
}

const guests = [];
const queue = [];
let spawnTimer = 2;

function spawnGuest() {
  const look = randomGuestLook();
  const mesh = makePerson(look);
  mesh.position.copy(SPAWN);
  mesh.rotation.y = Math.PI;
  scene.add(mesh);
  const g = { mesh, look, state: 'queue', wait: 0, room: null, stay: 0, bubble: null, mood: null, path: null };
  guests.push(g);
  queue.push(g);
}

// Hvor meget en gæst sviner: de fleste er normale, nogle er pæne, nogle sviner meget
function guestMess() {
  const r = Math.random();
  const [lo, hi] = r < 0.2 ? [0.04, 0.12] : r < 0.75 ? [0.1, 0.28] : r < 0.95 ? [0.22, 0.45] : [0.45, 0.8];
  const m = {};
  for (const t of TASKS) m[t.key] = Math.max(0.08, (lo + Math.random() * (hi - lo)) * (0.6 + Math.random() * 0.8));
  return m;
}
let dirtDirty = false;

// ---------------------------------------------------------------- Gem/hent gæster
// Gæster i kø og på værelser gemmes, så hotellet ikke er tomt, når man åbner spillet igen.
function serializeGuests() {
  const out = [];
  for (const g of queue) out.push({ s: 'q', look: g.look, wait: g.wait, front: Math.min(g.frontWait || 0, CFG.queueSad - 1) });
  for (const g of guests) {
    if (g.state === 'toRoom' || STAY_STATES.has(g.state)) {
      out.push({ s: 'r', look: g.look, room: g.room, stay: g.state === 'toRoom' ? null : g.stay,
        stayTotal: g.stayTotal, mess: g.mess, visits: g.visits || [], unhappy: !!g.unhappy });
    } else if (g.state === 'toPile') out.push({ s: 'p', pay: g.pay });
  }
  return out;
}
function restoreGuests(list) {
  for (const d of list || []) {
    if (d.s === 'p') { state.pile += d.pay || 0; continue; }
    const look = d.look || randomGuestLook();
    const g = { mesh: makePerson(look), look, state: 'queue', wait: d.wait || 0, frontWait: d.front || 0, room: null, stay: 0, bubble: null, mood: null, path: null };
    if (d.s === 'q') {
      if (queue.length >= 10) continue;
      g.mesh.position.copy(queuePos(queue.length));
      g.mesh.rotation.y = Math.PI;
      queue.push(g);
    } else if (d.s === 'r' && state.slots[d.room]?.type === 'room' && roomRuntime[d.room] && !roomRuntime[d.room].occupied) {
      const info = slotInfo(d.room);
      g.state = 'inRoom';
      g.room = d.room;
      g.stayTotal = d.stayTotal || CFG.stayMax;
      g.stay = d.stay ?? g.stayTotal;
      g.mess = d.mess || guestMess();
      g.visits = d.visits || [];
      g.unhappy = !!d.unhappy;
      g.mesh.position.copy(V(info.cx - info.side * 0.5, info.cz + 1.0));
      g.mesh.visible = false;
      roomRuntime[d.room].occupied = g;
    } else continue;
    scene.add(g.mesh);
    guests.push(g);
  }
}

function queuePos(i) { return V(0, DESK_Z + 1.05 + i * 0.8); }

function setBubble(g, emoji) {
  if (g.mood === emoji) return;
  g.mood = emoji;
  if (!emoji) { if (g.bubble) { g.bubble.remove(); g.bubble = null; } return; }
  if (!g.bubble) g.bubble = el('bubble');
  g.bubble.textContent = emoji;
}

function freeRoom() {
  let best = null;
  state.slots.forEach((s, i) => {
    if (s.type !== 'room' || best !== null) return;
    if (!roomRuntime[i]?.occupied && maxWear(s) < DIRTY) best = i;   // skal være helt rent
  });
  return best;
}

function checkIn() {
  if (!queue.length) return false;
  const front = queue[0];
  if (front.mesh.position.distanceTo(queuePos(0)) > 0.6) return false;
  const i = freeRoom();
  if (i === null) {
    return false;
  }
  queue.shift();
  const info = slotInfo(i);
  roomRuntime[i].occupied = front;
  front.room = i;
  front.state = 'toRoom';
  front.path = getPath(front.mesh.position, V(info.cx - info.side * 0.5, info.cz + 1.0));
  setBubble(front, null);
  sound.checkIn();
  return true;
}

function updateGuests(dt) {
  const lvl = level();
  spawnTimer -= dt;
  // Flere værelser og højere level = flere gæster
  const interval = Math.max(2, (9 / Math.sqrt(roomsOwned())) * (1 - Math.min(0.4, lvl * 0.03)));
  if (spawnTimer <= 0) {
    spawnTimer = interval * (0.7 + Math.random() * 0.6);
    if (queue.length < Math.min(10, roomsOwned() * 2 + 2)) spawnGuest();
  }

  const over = overloaded();

  for (let k = guests.length - 1; k >= 0; k--) {
    const g = guests[k];
    let moving = false;

    if (g.state === 'queue') {
      const qi = queue.indexOf(g);
      const target = queuePos(qi);
      const pos = g.mesh.position;
      const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
      if (d > 0.05) {
        const step = Math.min(d, CFG.guestSpeed * dt);
        pos.x += (dx / d) * step; pos.z += (dz / d) * step;
        turnTowards(g.mesh, dx, dz, dt);
        moving = true;
      } else {
        turnTowards(g.mesh, 0, -1, dt);
        g.wait += dt;
        if (qi < 2) g.frontWait = (g.frontWait || 0) + dt;   // tid som en af de 2 forreste
      }
      if ((g.frontWait || 0) > CFG.queueLeave) {
        queue.splice(qi, 1);
        g.state = 'leaving';
        setBubble(g, '😠');
        g.path = [V(1.4, pos.z + 1), EXIT.clone()];
      } else if (qi >= 2) setBubble(g, null);            // kun de forreste 2 viser smileys
      else if ((g.frontWait || 0) > CFG.queueAngry) setBubble(g, '😠');
      else if ((g.frontWait || 0) > CFG.queueSad) setBubble(g, '😢');
    } else if (g.state === 'toRoom') {
      moving = !followPath(g, dt, CFG.guestSpeed);
      if (!moving) {
        g.state = 'inRoom';
        g.stay = CFG.stayMin + Math.random() * (CFG.stayMax - CFG.stayMin);
        g.stayTotal = g.stay;
        g.mess = guestMess();
        g.visits = planVisits(g);
        g.mesh.visible = false;
      }
    } else if (g.state === 'inRoom') {
      g.stay -= dt;
      // Tid til at gå ud og bruge en facilitet?
      if (g.visits.length && g.stayTotal - g.stay >= g.visits[0].at * g.stayTotal) {
        startVisit(g, g.visits.shift().type);
      }
      // Snavset bygger sig op lidt efter lidt, mens gæsten er der
      const slot = state.slots[g.room];
      for (const t of TASKS) {
        slot.wear[t.key] = Math.min(1, slot.wear[t.key] + g.mess[t.key] * (dt / g.stayTotal));
      }
      dirtDirty = true;
      if (g.stay <= 0) {
        roomRuntime[g.room].occupied = null;
        g.mesh.visible = true;
        g.state = 'toPile';
        const unhappy = !!g.unhappy;
        g.pay = Math.round(roomPrice() * (unhappy ? 0.7 : 1)) + (g.tips || 0);
        g.unhappy = unhappy;
        setBubble(g, null);
        g.path = getPath(g.mesh.position, PAY.clone());
        g.room = null;
        updateRoomDirt();
      }
    } else if (STAY_STATES.has(g.state)) {
      moving = updateVisit(g, dt);
    } else if (g.state === 'toPile') {
      moving = !followPath(g, dt, CFG.guestSpeed);
      if (!moving) {
        state.pile += g.pay;
        sound.coinDrop();
        turnTowards(g.mesh, 0, -1, 1);
        refreshPile();
        g.state = 'leaving';
        if (!g.unhappy) setBubble(g, '😊');
        g.path = [V(-1.2, 10.8), EXIT.clone()];
      }
    } else if (g.state === 'leaving') {
      moving = !followPath(g, dt, CFG.guestSpeed);
      if (!moving) {
        scene.remove(g.mesh);
        setBubble(g, null);
        guests.splice(k, 1);
        continue;
      }
    }

    const pose = g.state === 'using' ? facSpots(g.fac)[g.spotIdx]?.[6] : null;
    animatePerson(g.mesh, dt, moving || pose === 'run');
    if (pose && pose !== 'run') applyGymPose(g, pose, dt);
    else if (g.posed) clearPose(g);
    if (g.bubble) placeEl(g.bubble, g.mesh.position.x, 1.75 + g.mesh.position.y, g.mesh.position.z);
  }
  updateFacilities();
  updateRequests(dt);
}

// ---------------------------------------------------------------- Ønsker fra gæsterne
// Er en facilitet for lille (eller mangler), spørger gæsterne i receptionen efter mere,
// i stedet for at der står en sur smiley ved faciliteten hele tiden.
const REQUESTS = {
  bathroom: ['🚽 Kunne I ikke få flere toiletter?', '🚽 Der er altid kø på toilettet…', '🚽 Mangler I ikke et ekstra WC?'],
  gym: ['🏋️ Fitnesscentret er altid fyldt!', '🏋️ Kunne I ikke få et større fitnesscenter?'],
  canteen: ['🍽️ Der er ingen ledige borde i kantinen…', '🍽️ Kantinen er for lille!'],
  spa: ['🏊 Poolen er helt fyldt!', '🏊 Kunne I ikke få et badeområde mere?'],
};
const NO_BATHROOM = '🚽 Er der slet ingen toiletter her?';
let requestTimer = 6, requestIdx = 0;
function updateRequests(dt) {
  requestTimer -= dt;
  for (const g of guests) {
    if (g.reqEl) {
      g.reqTime -= dt;
      if (g.reqTime <= 0 || !g.mesh.visible) { g.reqEl.remove(); g.reqEl = null; }
      else placeEl(g.reqEl, g.mesh.position.x, 2.05, g.mesh.position.z);
    }
  }
  if (requestTimer > 0) return;
  requestTimer = 18 + Math.random() * 10;
  const over = overloaded();
  if (!over.length) return;
  const type = over[requestIdx++ % over.length];
  const lines = type === 'bathroom' && count('bathroom') === 0 ? [NO_BATHROOM] : REQUESTS[type];
  if (!lines) return;
  // Den forreste i køen spørger – ellers en gæst ved pengeskabet
  const g = queue[0] || guests.find((x) => x.state === 'toPile' && x.mesh.visible);
  if (!g || g.reqEl) return;
  g.reqEl = el('bubble wide request');
  g.reqEl.textContent = pick(lines);
  g.reqTime = 4.5;
}

// ================================================================ Faciliteter i brug (kø og pladser)
// Hvor mange gæster en facilitet kan have på én gang
const FAC_CAP = { bathroom: 6, gym: 6, canteen: 6, spa: 4, therapy: 4 };
const facRuntime = new Map(); // slot-index -> { users: [guest|null...], queue: [] }
function facRt(i) {
  if (!facRuntime.has(i)) facRuntime.set(i, { users: new Array(FAC_CAP[state.slots[i].type] || 2).fill(null), queue: [] });
  return facRuntime.get(i);
}
function facQueueOf(type) {
  let n = 0;
  state.slots.forEach((s, i) => { if (s.type === type && facRuntime.has(i)) n = Math.max(n, facRuntime.get(i).queue.length); });
  return n;
}

// Pladser inde i faciliteten: [x, z, y, retning-x, retning-z]
function facSpots(i) {
  const s = state.slots[i];
  const { cx, cz, side } = slotInfo(i);
  const X = (xl) => cx + side * xl;
  switch (s.type) {
    case 'bathroom': return [
      // Pissoirer (mænd) – står med front mod væggen
      ...[-1.9, -1.2, -0.5].map((zl) => [X(-1.8), cz + zl, 0, -side, 0, 'm']),
      // Toiletbåse (kvinder)
      ...[-1.7, -0.85, 0.0].map((zl) => [X(1.8), cz + zl, 0, -side, 0, 'f']),
    ];
    case 'gym': return [
      [X(0.35), cz - 1.25, 0.15, 0, -1, null, 'run'], [X(1.35), cz - 1.25, 0.15, 0, -1, null, 'run'],
      [X(2.15), cz - 0.6, 0, 0, -1, null, 'lift'],
      // Bænkpres: fødderne ved enden, hovedet mod bagvæggen
      [X(0.75), cz + 0.35, 0.47, -side, 0, null, 'bench'],
      [X(1.95), cz + 1.65, 0, side, 0, null, 'pullup'],
      [X(0.55) - side * 0.62, cz + 1.75, 0, side, 0, null, 'punch'],
    ];
    case 'canteen': return [[0.4, -1.6], [-1.2, -1.6], [0.4, 0.2]].flatMap(([xl, zl]) => [
      [X(xl - 0.65), cz + zl, 0, side, 0], [X(xl + 0.65), cz + zl, 0, -side, 0]]);
    case 'spa': return [[X(0.5), cz - 1.2, -0.32, 0, 1], [X(1.4), cz - 1.0, -0.32, -side, 0], [X(0.9), cz + 0.2, -0.32, 0, -1], [X(-1.25), cz - 1.5, 0.05, 0, 1]];
    case 'therapy': return [[X(1.2), cz - 1.3, 0, side, 0], [X(-0.6), cz - 1.0, 0, 0, -1], [X(0.6), cz + 1.2, 0, 0, 1], [X(1.1), cz + 0.5, 0, side, 0]];
  }
  return [[cx, cz, 0, 0, 1]];
}
const facDoor = (i) => slotInfo(i).outer.clone();
function facQueuePos(i, q) {
  const info = slotInfo(i);
  return V(info.ox + info.side * 0.75, info.cz + 1.4 + 0.65 * (q + 1));
}

// Hvilke faciliteter en gæst vil bruge under sit ophold
function planVisits(g) {
  const want = [];
  const has = (t) => count(t) > 0;
  if (Math.random() < 0.85) {
    if (has('bathroom')) want.push('bathroom');
    else if (roomsOwned() >= 3) { g.unhappy = true; }   // intet badeværelse!
  }
  if (has('canteen') && Math.random() < 0.55) want.push('canteen');
  if (has('gym') && Math.random() < 0.4) want.push('gym');
  if (has('spa') && Math.random() < 0.4) want.push('spa');
  if (has('therapy') && Math.random() < 0.35) want.push('therapy');
  // Højst to besøg pr. ophold, spredt ud over opholdet
  const picks = want.sort(() => Math.random() - 0.5).slice(0, 2);
  return picks.map((type, k) => ({ type, at: (k + 1) / (picks.length + 1) + (Math.random() - 0.5) * 0.15 }));
}

function startVisit(g, type) {
  // Vælg den facilitet af typen med færrest i kø
  let best = null, bestLoad = 1e9;
  state.slots.forEach((s, i) => {
    if (s.type !== type) return;
    const rt = facRt(i);
    const load = rt.users.filter(Boolean).length + rt.queue.length * 2;
    if (load < bestLoad) { bestLoad = load; best = i; }
  });
  if (best === null) return;
  g.fac = best;
  g.facType = type;
  g.state = 'toFacility';
  g.mesh.visible = true;
  g.facWait = 0;
  g.path = getPath(g.mesh.position, facDoor(best));
}

const isFemale = (g) => g.look?.bottom === 'skirt';
function freeSpotFor(g) {
  const rt = facRt(g.fac);
  const spots = facSpots(g.fac);
  return rt.users.findIndex((u, k) => u === null && (!spots[k]?.[5] || spots[k][5] === (isFemale(g) ? 'f' : 'm')));
}
function claimSpot(g) {
  const rt = facRt(g.fac);
  const k = freeSpotFor(g);
  if (k < 0) return false;
  rt.users[k] = g;
  g.spotIdx = k;
  const sp = facSpots(g.fac)[k];
  g.state = 'goingIn';
  g.path = getPath(g.mesh.position, V(sp[0], sp[1]));
  return true;
}

function releaseSpot(g) {
  if (g.fac == null) return;
  const rt = facRt(g.fac);
  if (g.spotIdx != null && rt.users[g.spotIdx] === g) rt.users[g.spotIdx] = null;
  const qi = rt.queue.indexOf(g);
  if (qi >= 0) rt.queue.splice(qi, 1);
  g.spotIdx = null;
}

// Træningsbevægelser i fitness
function applyGymPose(g, pose, dt) {
  const u = g.mesh.userData;
  g.posed = true;
  g.poseT = (g.poseT || 0) + dt;
  const t = g.poseT;
  const sp = facSpots(g.fac)[g.spotIdx];
  if (pose === 'bench') {
    g.mesh.rotation.order = 'YXZ';
    g.mesh.rotation.x = -Math.PI / 2;
    g.mesh.position.y = sp[2] + 0.13;
    const push = (Math.sin(t * 3) + 1) / 2;
    for (const a of u.arms) { a.rotation.x = -Math.PI / 2; a.scale.y = 0.65 + 0.35 * push; }
    u.legs[0].rotation.x = u.legs[1].rotation.x = 0;
  } else if (pose === 'pullup') {
    const up = (Math.sin(t * 2.6) + 1) / 2;
    g.mesh.position.y = 0.55 + up * 0.32;
    for (const a of u.arms) { a.rotation.x = Math.PI; a.scale.y = 1 - up * 0.35; }
    u.legs[0].rotation.x = u.legs[1].rotation.x = 0.25;
  } else if (pose === 'punch') {
    const k = Math.floor(t * 3) % 2, f = (t * 3) % 1;
    const hit = Math.sin(f * Math.PI);
    u.arms[k].rotation.x = -1.2 - hit * 0.4;
    u.arms[1 - k].rotation.x = -1.0;
    u.body.position.y = 0;
    const bag = facBags.get(g.fac);
    if (bag && f > 0.45 && f < 0.55) bag.userData.hit = 1;
  } else if (pose === 'lift') {
    const curl = (Math.sin(t * 3.2) + 1) / 2;
    u.arms[0].rotation.x = -curl * 1.8;
    u.arms[1].rotation.x = -(1 - curl) * 1.8;
  }
}
function clearPose(g) {
  const u = g.mesh.userData;
  g.posed = false;
  g.poseT = 0;
  g.mesh.rotation.x = 0;
  for (const a of u.arms) a.scale.y = 1;
}

function backToRoom(g) {
  releaseSpot(g);
  if (g.posed) clearPose(g);
  g.mesh.position.y = 0;
  g.state = 'backToRoom';
  const info = slotInfo(g.room);
  g.path = getPath(g.mesh.position, V(info.cx - info.side * 0.5, info.cz + 1.0));
}

// Returnerer om gæsten går
function updateVisit(g, dt) {
  if (g.state === 'toFacility') {
    if (!followPath(g, dt, CFG.guestSpeed)) return true;
    if (!claimSpot(g)) {
      g.state = 'facQueue';
      facRt(g.fac).queue.push(g);
    }
    return false;
  }
  if (g.state === 'facQueue') {
    const rt = facRt(g.fac);
    const qi = rt.queue.indexOf(g);
    const target = facQueuePos(g.fac, qi);
    const pos = g.mesh.position;
    const dx = target.x - pos.x, dz = target.z - pos.z, d = Math.hypot(dx, dz);
    g.facWait += dt;
    if (g.facWait > 7) { setBubble(g, qi < 2 ? (g.facWait > 15 ? '😠' : '😤') : null); g.unhappy = true; }
    if (freeSpotFor(g) >= 0) { rt.queue.splice(qi, 1); setBubble(g, null); claimSpot(g); return false; }
    if (g.facWait > 26) { setBubble(g, null); backToRoom(g); return false; }   // giver op
    if (d > 0.05) {
      const st = Math.min(d, CFG.guestSpeed * dt);
      pos.x += (dx / d) * st; pos.z += (dz / d) * st;
      turnTowards(g.mesh, dx, dz, dt);
      return true;
    }
    const info = slotInfo(g.fac);
    turnTowards(g.mesh, 0, -1, dt);
    return false;
  }
  if (g.state === 'goingIn') {
    if (!followPath(g, dt, CFG.guestSpeed)) return true;
    const sp = facSpots(g.fac)[g.spotIdx];
    g.mesh.position.y = sp[2];
    if (sp[3] || sp[4]) turnTowards(g.mesh, sp[3], sp[4], 1);
    g.state = 'using';
    g.useTime = 5 + Math.random() * 4;
    return false;
  }
  if (g.state === 'using') {
    const sp = facSpots(g.fac)[g.spotIdx];
    if (sp && (sp[3] || sp[4])) turnTowards(g.mesh, sp[3], sp[4], dt);
    g.useTime -= dt;
    if (g.useTime <= 0) {
      const fs = state.slots[g.fac];
      const tl = tasksOf(fs);
      if (tl.length) {
        // Beskidt facilitet (rød): gæsten bliver sur og giver ingen drikkepenge
        if (maxWear(fs) >= 0.75) g.unhappy = true;
        else g.tips = (g.tips || 0) + 3;
        for (const t of tl) fs.wear[t.key] = Math.min(1, (fs.wear[t.key] || 0) + 0.03 + Math.random() * 0.06);
      } else g.tips = (g.tips || 0) + 3;   // drikkepenge for en god oplevelse
      backToRoom(g);
    }
    return false;
  }
  if (g.state === 'backToRoom') {
    if (!followPath(g, dt, CFG.guestSpeed)) return true;
    g.state = 'inRoom';
    g.mesh.visible = false;
    setBubble(g, null);
    g.fac = null;
    return false;
  }
  return false;
}

// Rydder op hvis en facilitet ændrer sig, og viser sure smileys ved kø
function updateFacilities() {
  // Båsedøre lukker, når en kvinde bruger toilettet
  for (const [i, doors] of facDoors) {
    const users = facRuntime.get(i)?.users || [];
    doors.forEach((d, k) => {
      const u = users[3 + k];
      const goal = u && u.state === 'using' ? 0 : d.open;
      d.hinge.rotation.y += (goal - d.hinge.rotation.y) * 0.15;
    });
  }
  for (const [i, rt] of facRuntime) {
    rt.queue = rt.queue.filter((g) => g.state === 'facQueue' && g.fac === i);
    rt.users = rt.users.map((g) => (g && ['goingIn', 'using'].includes(g.state) && g.fac === i ? g : null));
  }
}

// ================================================================ Værelser (runtime)
const roomRuntime = [];
function syncRoomRuntime() {
  state.slots.forEach((s, i) => {
    if (!built(s)) return;
    if (!roomRuntime[i]) roomRuntime[i] = { occupied: null, badges: {}, sleep: null, angry: null };
    const rt = roomRuntime[i];
    ensureWear(s);
    for (const t of tasksOf(s)) if (!rt.badges[t.key]) rt.badges[t.key] = makeBadge(t.icon);
    if (s.type === 'room' && !rt.sleep) rt.sleep = el('tag', '💤 Optaget');
  });
}

function taskPos(i, key) {
  const { cx, cz, side } = slotInfo(i);
  switch (key) {
    case 'bed': return V(cx - side * 0.2, cz - 0.6);
    case 'vac': return V(cx - side * 0.45, cz + 1.5);
    case 'spray': return V(cx - side * 1.35, cz + 0.25);
    case 'trash': return V(cx - side * 1.5, cz - 1.75);
    case 'towel': return V(cx - side * 0.35, cz - 1.45);
    case 'paper': return V(cx + side * 0.95, cz - 0.4);
    case 'sweat': return V(cx + side * 1.0, cz - 0.45);
    case 'gymclean': return V(cx - side * 0.7, cz + 0.9);
    case 'dishes': return V(cx - side * 0.4, cz - 1.6);
    case 'wipe': return V(cx - side * 0.4, cz + 0.2);
  }
}

// ================================================================ Zoner (stå i zonen for at gøre noget)
// Hver zone: { id, pos, r, kind, ... }. Kun én zone er aktiv for spilleren ad gangen.
let activeZone = null;
let zoneProgress = 0;
let zoneLocked = null;     // køb skal man gå ud af og ind i igen
let cleanStart = 0;

function serveZonePos() { return V((spotsCount() - 1) * SPOT_DX, DESK_Z - 0.95); }

function playerZones() {
  const zones = [];
  // Skranke: den ledige plads uden receptionist
  if (state.receptionists < MAX_RECEPTIONISTS) zones.push({ id: 'serve', pos: serveZonePos(), r: 0.6, kind: 'serve' });
  if (state.pile > 0) zones.push({ id: 'pile', pos: PILE, r: 0.95, kind: 'pile' });
  state.slots.forEach((s, i) => {
    for (const t of tasksOf(s)) {
      const id = `task-${i}-${t.key}`;
      if (s.wear[t.key] >= DIRTY || (activeZone && activeZone.id === id)) zones.push({ id, pos: taskPos(i, t.key), r: 0.65, kind: 'task', i, key: t.key });
    }
  });
  for (const o of offers) zones.push({ id: o.id, pos: o.pos, kind: 'buy', offer: o, rect: true });
  return zones;
}

function zoneContains(z, p) {
  if (z.kind === 'pile') return Math.abs(p.x - SAFE.x) < 1.0 && Math.abs(p.z - SAFE.z) < 1.5;
  if (z.rect) return Math.abs(p.x - z.pos.x) < 0.75 && Math.abs(p.z - z.pos.z) < 0.75;
  return Math.hypot(p.x - z.pos.x, p.z - z.pos.z) < z.r;
}

function leaveZone() {
  if (activeZone && activeZone.kind === 'task' && zoneProgress < 1) {
    // Gik for tidligt: opgaven bliver ikke færdig
    state.slots[activeZone.i].wear[activeZone.key] = cleanStart;
    updateRoomDirt();
  }
  if (activeZone && activeZone.kind === 'buy') activeZone.offer.progress = 0;
  activeZone = null;
  zoneProgress = 0;
}

function updateZones(dt) {
  const p = player.mesh.position;
  const zones = playerZones();
  let inside = null;
  for (const z of zones) if (zoneContains(z, p)) { inside = z; break; }

  if (zoneLocked && (!inside || inside.id !== zoneLocked)) zoneLocked = null;
  if (!inside || (activeZone && inside.id !== activeZone.id)) leaveZone();
  if (!inside || inside.id === zoneLocked) return;

  if (!activeZone) {
    activeZone = inside;
    zoneProgress = 0;
    if (inside.kind === 'task') cleanStart = state.slots[inside.i].wear[inside.key];
  }
  const z = activeZone;

  if (z.kind === 'serve') {
    if (!queue.length) { zoneProgress = 0; return; }
    if (freeRoom() === null) {
      zoneProgress = 0;
      return;
    }
    zoneProgress += dt / CFG.checkInTime;
    if (zoneProgress >= 1) { zoneProgress = 0; checkIn(); }
  } else if (z.kind === 'pile') {
    zoneProgress += dt / CFG.collectTime;
    if (zoneProgress >= 1) { collectPile(); activeZone = null; zoneProgress = 0; }
  } else if (z.kind === 'task') {
    const slot = state.slots[z.i];
    if (isOccupied(z.i)) {
      toast('Der er en gæst på værelset – vent til de tjekker ud.', 2, 'busy', 5);
      return;
    }
    slot.wear[z.key] = Math.max(0, slot.wear[z.key] - CFG.playerCleanRate * dt);
    zoneProgress = cleanStart > 0 ? 1 - slot.wear[z.key] / cleanStart : 1;
    spawnSparkle(z.pos, dt);
    updateRoomDirt();
    if (slot.wear[z.key] <= 0) {
      slot.wear[z.key] = 0;
      zoneProgress = 1;
      sound.ding();
      activeZone = null;
      zoneProgress = 0;
    }
  } else if (z.kind === 'buy') {
    const o = z.offer;
    if (o.locked) return;
    if (state.money < o.price) {
      sound.error();
      o.errorTime = 1.4;
      toast(`Ikke penge nok – du mangler ${Math.ceil(o.price - state.money)} 💵`, 2);
      zoneLocked = z.id;
      activeZone = null;
      zoneProgress = 0;
      return;
    }
    zoneProgress += dt / (CFG.buyTime * (o.id.startsWith('recep') ? 2 : 1));   // receptionist: dobbelt så lang tid, så man ikke køber ved en fejl
    o.progress = Math.min(1, zoneProgress);
    if (zoneProgress >= 1) {
      if (state.money >= o.price) {
        state.money -= o.price;
        o.buy();
        sound.buy();
        afterPurchase();
      } else {
        sound.error();
        o.errorTime = 1.2;
        toast('Ikke penge nok', 1.5);
      }
      o.progress = 0;
      zoneLocked = z.id;
      activeZone = null;
      zoneProgress = 0;
    }
  }
}

// ================================================================ Pengebunken
const safe = makeSafe();
safe.position.copy(SAFE);
scene.add(safe);
const pileBadge = makeBadge('💵', '#2fb67c');
pileBadge.classList.add('bounce');
let safeShrink = 0;
safe.rotation.y = 0;
function refreshPile() {
  safe.userData.cash = Math.min(1, state.pile / 150);
  safe.userData.setCash(safe.userData.cash);
}
function collectPile() {
  const amount = state.pile;
  if (amount <= 0) return;
  state.pile = 0;
  safeShrink = 0.6;
  sound.coins();
  const s = toScreen(PILE.x, 0.8, PILE.z);
  const f = document.createElement('div');
  f.className = 'fly';
  f.textContent = `+${amount} 💵`;
  f.style.left = s.x + 'px';
  f.style.top = s.y + 'px';
  document.body.appendChild(f);
  const r = moneyEl.getBoundingClientRect();
  requestAnimationFrame(() => {
    f.style.left = (r.left + r.width / 2 - 30) + 'px';
    f.style.top = r.top + 'px';
    f.style.transform = 'scale(.7)';
    f.style.opacity = '0.4';
  });
  setTimeout(() => {
    f.remove();
    state.money += amount;
    bumpMoney();
    updateHud();
    save();
  }, 620);
}

// ================================================================ Gnister ved rengøring
const sparkles = [];
let sparkleTimer = 0;
const sparkleGeo = new THREE.OctahedronGeometry(0.06);
const sparkleMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true });
function spawnSparkle(pos, dt) {
  sparkleTimer -= dt;
  if (sparkleTimer > 0) return;
  sparkleTimer = 0.07;
  const m = new THREE.Mesh(sparkleGeo, sparkleMat.clone());
  m.material.color.set(Math.random() < 0.5 ? '#ffffff' : '#bfe9ff');
  m.position.set(pos.x + (Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 0.4, pos.z + (Math.random() - 0.5) * 0.9);
  scene.add(m);
  sparkles.push({ m, life: 0.8 });
}
function updateSparkles(dt) {
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const s = sparkles[i];
    s.life -= dt;
    s.m.position.y += dt * 0.8;
    s.m.rotation.y += dt * 6;
    s.m.material.opacity = Math.max(0, s.life / 0.8);
    if (s.life <= 0) { scene.remove(s.m); s.m.material.dispose(); sparkles.splice(i, 1); }
  }
}

// ================================================================ Køb (felter på gulvet)
let offers = [];
const offerMeshes = new Map();

function makeOffer(id, pos, icon, label, price, buy, locked = false, lockText = '') {
  return { id, pos, icon, label, price, buy, locked, lockText, progress: 0, errorTime: 0 };
}

function computeOffers() {
  const rooms = roomsOwned();
  const list = [];
  // Ledige pladser: først huller i listen, derefter nye pladser bagerst
  const free = [];
  state.slots.forEach((x, k) => { if (!built(x)) free.push(k); });
  let next = state.slots.length;
  const takeFree = () => (free.length ? free.shift() : next++);

  // Nyt værelse i næste ledige plads
  {
    const i = takeFree();
    const info = slotInfo(i);
    list.push(Object.assign(makeOffer(`room-${i}`, V(info.ox + info.side * 0.55, info.cz + 1.4), '🛏️', 'Værelse', PRICES.room(rooms), () => {
      setSlot(i, { type: 'room', wear: { vac: 0, spray: 0, bed: 0, trash: 0 } });
      toast('Nyt værelse bygget! 🛏️', 2);
    }), { slot: i }));
  }
  // Faciliteter
  const fac = [
    { type: 'bathroom', icon: '🚽', label: 'Badeværelse', unlock: UNLOCK.bathroom },
    { type: 'gym', icon: '🏋️', label: 'Fitness', unlock: UNLOCK.gym },
    { type: 'canteen', icon: '🍽️', label: 'Kantine', unlock: UNLOCK.canteen },
    { type: 'spa', icon: '🏊', label: 'Badeområde', unlock: UNLOCK.spa },
    { type: 'therapy', icon: '🐾', label: 'Dyreterapi', unlock: UNLOCK.therapy, unique: true },
  ];
  // Faciliteterne låses op én ad gangen: den næste kommer frem, når den forrige er bygget
  let prevBuilt = rooms >= UNLOCK.bathroom;
  for (const f of fac) {
    if (!prevBuilt) break;
    const have = count(f.type);
    prevBuilt = have > 0;
    const needed = have < maxFacility(f.type) && (have === 0 || (!f.unique && overloaded().includes(f.type)));
    if (!needed) continue;
    const i = takeFree();
    const info = slotInfo(i);
    list.push(Object.assign(makeOffer(`${f.type}-${i}`, V(info.ox + info.side * 0.55, info.cz + 1.4), f.icon, f.label, PRICES[f.type](have), () => {
      setSlot(i, { type: f.type, wear: { vac: 0, spray: 0, bed: 0, trash: 0 } });
      if (f.type === 'therapy') {
        state.slots[i].animals = [];
        toast('Dyreterapirum bygget! 🐾 Gå ind i rummet for at tilføje dyr.', 3.5);
      } else {
        const nx = fac[fac.indexOf(f) + 1];
        const unlockTxt = have === 0 && nx ? ` Ny facilitet låst op: ${nx.label} ${nx.icon}` : '';
        toast(`${f.label} bygget! ${f.icon} Gæsterne betaler nu ${Math.round(roomPrice())} 💵.${unlockTxt}`, 3.5);
      }
    }), { slot: i }));
  }
  // Personale: altid synligt i lobbyens nederste hjørner (låst indtil man har nok værelser)
  if (state.receptionists < MAX_RECEPTIONISTS) {
    const n = state.receptionists;
    const locked = rooms < UNLOCK.receptionist;
    list.push(makeOffer(`recep-${n}${locked ? '-l' : ''}`, V(3.0, 4.8), '🛎️', 'Receptionist', PRICES.receptionist(n), () => {
      state.receptionists++;
      spawnStaff('receptionist', state.receptionists - 1);
      toast('Receptionist ansat! Hun tager imod gæsterne.', 2.5);
    }, locked, `Ved ${UNLOCK.receptionist} værelser`));
  }
  {
    const max = rooms;   // én rengøringsdame pr. værelse
    const locked = state.cleaners >= max;
    list.push(makeOffer(`clean-${state.cleaners}${locked ? '-l' + max : ''}`, V(-3.0, 4.8), '🧹', 'Rengøring', PRICES.cleaner(), () => {
      state.cleaners++;
      spawnStaff('cleaner', state.cleaners - 1);
      toast('Rengøringspersonale ansat! 🧹', 2);
    }, locked, `Ved ${max + 1} værelser`));
  }
  return list;
}

function drawOffer(ctx, o) {
  const W = 256, H = 256;
  ctx.clearRect(0, 0, W, H);
  const affordable = state.money >= o.price && !o.locked;
  // Baggrund (grå når låst)
  ctx.fillStyle = o.locked ? 'rgba(120, 120, 120, 0.45)' : affordable ? 'rgba(255, 170, 60, 0.30)' : 'rgba(60, 40, 30, 0.20)';
  roundRect(ctx, 8, 8, W - 16, H - 16, 30);
  ctx.fill();
  // Fremdrift (fylder nedefra)
  if (o.progress > 0) {
    ctx.save();
    roundRect(ctx, 8, 8, W - 16, H - 16, 30);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 150, 30, 0.85)';
    const h = (H - 16) * o.progress;
    ctx.fillRect(8, H - 8 - h, W - 16, h);
    ctx.restore();
  }
  // Hjørnebeslag
  ctx.strokeStyle = o.errorTime > 0 ? '#e3463c' : o.locked ? '#bdbdbd' : '#ffffff';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  const L = 40, m = 14;
  for (const [x, y, sx, sy] of [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(x, y + sy * L); ctx.quadraticCurveTo(x, y, x + sx * L, y);
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Navn på det man køber
  ctx.font = '900 30px -apple-system, "Arial Rounded MT Bold", sans-serif';
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#2b2b2b';
  ctx.strokeText(o.label, W / 2, 46);
  ctx.fillStyle = o.locked ? '#d0d0d0' : '#ffffff';
  ctx.fillText(o.label, W / 2, 46);
  // Ikon i hvid cirkel (fuld dækkevne, så emojien ikke bliver gennemsigtig)
  ctx.beginPath();
  ctx.arc(W / 2, 118, 44, 0, Math.PI * 2);
  ctx.fillStyle = o.errorTime > 0 ? '#ffe1de' : '#ffffff';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = affordable ? '#ff9a2e' : '#bdb3a8';
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#000000';
  ctx.font = '54px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(o.errorTime > 0 ? '❌' : o.icon, W / 2, 121);
  if (o.locked) {
    // Gør ikonet gråt og sæt en stor lås på
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, 118, 44, 0, Math.PI * 2);
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = '#808080';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(W / 2 + 40, 150, 26, 0, Math.PI * 2);
    ctx.fillStyle = '#555555';
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.font = '30px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.fillText('🔒', W / 2 + 40, 152);
  }
  // Pris
  if (o.locked) {
    // Pris (grå) og hvad der skal til for at låse op
    ctx.font = '900 40px -apple-system, "Arial Rounded MT Bold", sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#2b2b2b';
    const price = o.price.toLocaleString('da-DK');
    ctx.strokeText(price, W / 2, 186);
    ctx.fillStyle = '#bdbdbd';
    ctx.fillText(price, W / 2, 186);
    ctx.font = '800 19px -apple-system, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeText(o.lockText, W / 2, 224);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(o.lockText, W / 2, 224);
  } else {
    const shown = Math.ceil(o.price * (1 - o.progress)).toLocaleString('da-DK');
    ctx.font = '900 48px -apple-system, "Arial Rounded MT Bold", sans-serif';
    ctx.lineWidth = 9;
    ctx.strokeStyle = '#2b2b2b';
    ctx.strokeText(shown, W / 2, 200);
    ctx.fillStyle = affordable ? '#5df06a' : '#d6d6d6';
    ctx.fillText(shown, W / 2, 200);
  }
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function syncOfferMeshes() {
  const ids = new Set(offers.map((o) => o.id));
  for (const [id, m] of offerMeshes) {
    if (!ids.has(id)) { scene.remove(m.mesh); m.tex.dispose(); offerMeshes.delete(id); }
  }
  for (const o of offers) {
    if (offerMeshes.has(o.id)) continue;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(o.pos.x, 0.03, o.pos.z);
    scene.add(mesh);
    offerMeshes.set(o.id, { mesh, tex, ctx: c.getContext('2d'), key: '' });
  }
}
function updateOfferMeshes(dt) {
  for (const o of offers) {
    const m = offerMeshes.get(o.id);
    if (!m) continue;
    if (o.errorTime > 0) o.errorTime -= dt;
    const key = `${o.progress.toFixed(2)}|${state.money >= o.price}|${o.errorTime > 0}|${o.locked}`;
    if (key !== m.key) { drawOffer(m.ctx, o); m.tex.needsUpdate = true; m.key = key; }
  }
}

function afterPurchase() {
  offers = computeOffers();
  buildWorld();
  syncRoomRuntime();
  syncOfferMeshes();
  updateRoomDirt();
  updateHud();
  save();
}

// ================================================================ Personale
const staff = [];
function spawnStaff(kind, n) {
  let mesh;
  if (kind === 'receptionist') {
    mesh = makePerson({ skin: pick(SKINS), hair: ['#3b2618', '#e0c070', '#1a1a1a'][n % 3], hairStyle: 'bun', top: '#ffffff', vest: '#2f4fa8', bottom: 'skirt', bottomColor: '#232323' });
    mesh.position.set(n * SPOT_DX, 0, DESK_Z - 0.95);
    mesh.rotation.y = 0;
  } else {
    mesh = makePerson({ skin: pick(SKINS), hair: pick(HAIRS), hairStyle: 'short', top: '#7fd0e8', apron: '#ffffff', bottom: 'pants', bottomColor: '#3a6fa0' });
    mesh.position.copy(cleanerHome(n));
  }
  scene.add(mesh);
  const st = { kind, n, mesh, timer: 0, state: 'idle', target: null, path: null, badge: null };
  if (kind === 'cleaner') {
    st.cart = makeCleaningCart();
    st.cart.position.copy(cartHome(n));
    st.cart.rotation.y = Math.PI;
    st.cart.userData.mode = 'parked';
    st.cart.userData.parkKey = 'home';
    st.cart.userData.parkPos = cartHome(n);
    scene.add(st.cart);
  }
  staff.push(st);
}
function cleanerHome(n) { return V(-5.2 + (n % 2) * 0.9, 5.4 + Math.floor(n / 2) * 1.2); }
function cartHome(n) { const h = cleanerHome(n); return V(h.x, h.z - CART_REACH + 0.0); }
// Vognen parkeres i gangen lige ved siden af værelsesdøren
function cartPark(i) { const info = slotInfo(i); return V(info.ox + info.side * 1.0, info.cz + 2.25); }

function updateCart(s, dt, moving) {
  const cart = s.cart;
  const c = cart.userData;
  const before = cart.position.clone();
  if (c.mode === 'push') {
    const a = s.cartHeading ?? s.mesh.rotation.y;
    const f = fwd(a);
    cart.position.set(s.mesh.position.x + f.x * CART_REACH, 0, s.mesh.position.z + f.z * CART_REACH);
    cart.rotation.y = a;
  } else if (c.parkPos) {
    cart.position.lerp(c.parkPos, Math.min(1, dt * 8));
    let diff = Math.PI - cart.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    cart.rotation.y += diff * Math.min(1, dt * 8);
  }
  // Hjulene drejer og vognen rasler lidt, når den kører
  const moved = before.distanceTo(cart.position);
  for (const w of c.wheels) w.rotation.x += moved / 0.05;
}

function updateStaff(dt) {
  for (const s of staff) {
    let moving = false;
    if (s.kind === 'receptionist') {
      turnTowards(s.mesh, 0, 1, dt);
      s.timer += dt;
      if (s.timer >= CFG.receptionistCheckIn && queue.length) {
        if (checkIn()) s.timer = 0;
        else s.timer = CFG.receptionistCheckIn * 0.5;
      }
    } else {
      moving = updateCleaner(s, dt);
    }
    animatePerson(s.mesh, dt, moving);
    if (s.cart) {
      updateCart(s, dt, moving);
      if (s.cart.userData.mode === 'push') {
        // Armene frem på håndtaget
        s.mesh.userData.arms[0].rotation.x = -1.2;
        s.mesh.userData.arms[1].rotation.x = -1.2;
      }
    }
  }
}

// ---------------------------------------------------------------- Rengøringsdame + vogn
// Vognen er enten 'push' (hun skubber den) eller 'parked' (står på en plads).
// Når hun skal et nyt sted hen, går hun først hen til vognens håndtag, tager fat
// og skubber den hen til pladsen ved døren (eller hjem i lobbyen).
const CART_REACH = 0.62;
const fwd = (a) => V(Math.sin(a), Math.cos(a));
function handlePoint(cart) {
  const f = fwd(cart.rotation.y);
  return V(cart.position.x - f.x * CART_REACH, cart.position.z - f.z * CART_REACH);
}
// Hvor hun skal stå for at vognen ender på pladsen (hun skubber mod -z, ind mod værelserne)
const pushPointFor = (park) => V(park.x, park.z + CART_REACH);

function cartGoTo(s, park, parkKey, next) {
  const c = s.cart.userData;
  if (c.mode === 'parked' && c.parkKey === parkKey) { next(); return; }
  s.afterPark = next;
  s.parkTarget = park;
  s.parkKey = parkKey;
  if (c.mode === 'parked') {
    s.state = 'toCart';
    s.path = getPath(s.mesh.position, handlePoint(s.cart));
  } else {
    s.state = 'pushCart';
    s.cartHeading = s.cartHeading ?? s.mesh.rotation.y;
    s.path = getPath(s.mesh.position, pushPointFor(park));
  }
}

function updateCleaner(s, dt) {
  let moving = false;
  if (s.state === 'idle') {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = 1;
      const job = findCleaningJob(s);
      if (job) {
        s.target = job;
        roomRuntime[job.i].cleaner = roomRuntime[job.i].cleaner || {};
        roomRuntime[job.i].cleaner[job.key] = s;
        cartGoTo(s, cartPark(job.i), 'room' + job.i, () => {
          s.state = 'walk';
          s.path = getPath(s.mesh.position, taskPos(job.i, job.key));
        });
      } else {
        const home = cleanerHome(s.n);
        const c = s.cart.userData;
        if (!(c.mode === 'parked' && c.parkKey === 'home') && s.mesh.position.distanceTo(home) > 0.3) {
          cartGoTo(s, cartHome(s.n), 'home', () => { s.state = 'idle'; s.path = null; });
        }
      }
    }
  } else if (s.state === 'toCart') {
    moving = !followPath(s, dt, CFG.staffSpeed);
    if (!moving) {
      // Tag fat i håndtaget
      s.mesh.rotation.y = s.cart.rotation.y;
      s.cartHeading = s.cart.rotation.y;
      s.cart.userData.mode = 'push';
      s.cart.userData.parkKey = null;
      s.state = 'pushCart';
      s.path = getPath(s.mesh.position, pushPointFor(s.parkTarget));
    }
  } else if (s.state === 'pushCart') {
    // Drej vognen roligt mod næste punkt, før hun går videre (ingen pludselige sving)
    const wp = s.path && s.path[0];
    let aligned = true;
    if (wp) {
      const dx = wp.x - s.mesh.position.x, dz = wp.z - s.mesh.position.z;
      if (Math.hypot(dx, dz) > 0.05) {
        let diff = Math.atan2(dx, dz) - s.cartHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const stepA = Math.min(Math.abs(diff), dt * 2.6) * Math.sign(diff);
        s.cartHeading += stepA;
        aligned = Math.abs(diff) < 0.35;
      }
    }
    if (aligned) moving = !followPath(s, dt, CFG.staffSpeed * 0.85);
    else moving = true; // træder lidt på stedet mens hun drejer vognen
    s.mesh.rotation.y = s.cartHeading;
    if (!s.path || !s.path.length) {
      // Slip vognen på pladsen
      const c = s.cart.userData;
      c.mode = 'parked';
      c.parkKey = s.parkKey;
      c.parkPos = s.parkTarget.clone();
      const next = s.afterPark;
      s.afterPark = null;
      next();
    }
  } else if (s.state === 'walk') {
    moving = !followPath(s, dt, CFG.staffSpeed);
    if (!moving) s.state = 'clean';
  } else if (s.state === 'clean') {
    const { i, key } = s.target;
    const slot = state.slots[i];
    if (isOccupied(i)) { /* vent */ } else {
      slot.wear[key] = Math.max(0, slot.wear[key] - CFG.cleanerRate * dt);
      spawnSparkle(taskPos(i, key), dt * 0.5);
      updateRoomDirt();
    }
    if (slot.wear[key] <= 0) {
      roomRuntime[i].cleaner[key] = null;
      s.state = 'idle';
      s.timer = 0.3;
    }
  }
  return moving;
}

// Rengøringspersonalet gør ét værelse færdigt ad gangen:
// 1) bliv i det værelse man er i gang med, til det er helt rent
// 2) ellers vælg det nærmeste beskidte værelse, som ingen anden kollega er i gang med
// Et værelse er optaget, hvis en kollega er i gang med det eller har sin vogn ved døren
function takenByOther(s, i) {
  return staff.some((o) => o !== s && o.kind === 'cleaner' && (
    (o.room === i && o.state !== 'idle') || o.cart?.userData.parkKey === 'room' + i || o.parkKey === 'room' + i));
}
function findCleaningJob(s) {
  const pos = s.mesh.position;
  const openTasks = (i) => tasksOf(state.slots[i]).filter((t) => state.slots[i].wear[t.key] >= DIRTY
    && !roomRuntime[i].cleaner?.[t.key]
    && !(activeZone && activeZone.id === `task-${i}-${t.key}`));
  const nearestTask = (i) => {
    let best = null, bd = 1e9;
    for (const t of openTasks(i)) {
      const d = taskPos(i, t.key).distanceTo(pos);
      if (d < bd) { bd = d; best = t.key; }
    }
    return best;
  };
  const usable = (i) => tasksOf(state.slots[i]).length > 0 && !isOccupied(i) && openTasks(i).length > 0;

  // Find det vigtigste (og derefter nærmeste) sted
  let bestRoom = null, bestScore = 1e9, bestPri = -1;
  state.slots.forEach((slot, i) => {
    if (!usable(i)) return;
    if (takenByOther(s, i)) return;
    const pri = cleanPriority(slot);
    const score = slotInfo(i).center.distanceTo(pos);
    if (pri > bestPri || (pri === bestPri && score < bestScore)) { bestPri = pri; bestScore = score; bestRoom = i; }
  });
  // Gør det nuværende sted færdigt, medmindre noget vigtigere venter
  if (s.room != null && usable(s.room) && !takenByOther(s, s.room) && cleanPriority(state.slots[s.room]) >= bestPri) return { i: s.room, key: nearestTask(s.room) };
  s.room = bestRoom;
  return bestRoom === null ? null : { i: bestRoom, key: nearestTask(bestRoom) };
}

// ================================================================ Katte: Balder, Mirah og Micah
function randomCatSpot() {
  const opts = [V(-4.5 + Math.random() * 1.5, 8.8 + Math.random() * 1.6), V(3 + Math.random() * 2.5, 8.5 + Math.random() * 2), V((Math.random() - 0.5) * 1.6, 3.5 - Math.random() * 3)];
  state.slots.forEach((s, i) => {
    if (!built(s)) return;
    {
      const info = slotInfo(i);
      opts.push(V(info.cx - info.side * 0.6, info.cz + 0.9 + Math.random() * 0.8));
    }
  });
  const p = pick(opts);
  return walkable(p.x, p.z) ? p : V(-4, 9.5);
}

let lastMeow = -999;
const catEnv = {
  getPath,
  randomSpot: randomCatSpot,
  rubSpots: () => rubSpots,
  player: player.mesh,
  onMeow(c) {
    if (clock.elapsedTime - lastMeow < 45) return;   // højst én miav pr. 45 sek. i alt
    lastMeow = clock.elapsedTime;
    if (!c.bubble) c.bubble = el('bubble wide');
    c.bubble.textContent = `🐱 ${c.name}: Meow!`;
    c.bubbleTime = 2.2;
  },
};
const cats = [
  new Cat('Balder', { base: '#efe4d6', chest: '#faf5ee', points: '#6b584d', legs: '#e8dccb', paws: '#8f7766', tail: '#7d6a5c', ears: '#5b4a41', eyes: '#4aa3ff', nose: '#7a5f58', long: true }, catEnv, V(-4.5, 9.6)),
  new Cat('Mirah', { base: '#1d1d22', chest: '#25252b', eyes: '#c9d84b', nose: '#2a2a2e', long: true }, catEnv, V(3.6, 9.8)),
  new Cat('Micah', { base: '#17171b', eyes: '#b9d84b', nose: '#2a2a2e', slim: true }, catEnv, V(4.6, 8.9)),
];
cats.forEach((c) => scene.add(c.mesh));

function updateCats(dt, t) {
  for (const c of cats) {
    c.update(dt, t);
    if (c.bubble) {
      c.bubbleTime -= dt;
      if (c.bubbleTime <= 0) { c.bubble.remove(); c.bubble = null; }
      else placeEl(c.bubble, c.mesh.position.x, 0.95, c.mesh.position.z);
    }
  }
}

// ================================================================ Guide-pil
const arrow = makeArrow();
scene.add(arrow);
let arrowTarget = null, arrowTimer = 0, arrowOk = true;
const arrowGreen = new THREE.MeshLambertMaterial({ color: '#2fd14a', emissive: '#1a7a2a', emissiveIntensity: 0.35 });
const arrowGrey = new THREE.MeshLambertMaterial({ color: '#a5a5a5', emissive: '#555555', emissiveIntensity: 0.2 });
arrow.traverse((m) => { if (m.isMesh && !m.userData.outline) m.material = arrowGreen; });

// Pilen viser det mest kritiske sted. Grøn = det kan gøres nu. Grå = ikke penge nok endnu.
function pickArrowTarget() {
  const p = player.mesh.position;
  const hasFree = freeRoom() !== null;
  const safeSpot = V(SAFE.x, SAFE.z + 1.0);
  const offerTarget = (o) => {
    if (!o) return null;
    if (state.money >= o.price) return [o.pos, true];
    if (state.money + state.pile >= o.price) return [safeSpot, true]; // hent pengene først
    return [o.pos, false];
  };

  // 1. Gæster venter og der er et ledigt værelse – tag imod dem
  if (state.receptionists === 0 && queue.length && hasFree) return [serveZonePos(), true];

  // 2. Ingen ledige værelser og gæster venter
  if (!hasFree && queue.length) {
    let best = null, bd = 1e9;
    state.slots.forEach((s, i) => {
      if (s.type !== 'room' || isOccupied(i)) return;
      for (const tk of TASKS) {
        if (s.wear[tk.key] >= DIRTY) {
          const tp = taskPos(i, tk.key);
          const d = tp.distanceTo(p);
          if (d < bd) { bd = d; best = tp; }
        }
      }
    });
    if (best && state.cleaners === 0) return [best, true];
    if (queue.length >= 2) {
      const t = offerTarget(offers.find((o) => o.id.startsWith('room-')));
      if (t) return t;
    }
  }

  // 3. Overbelastet facilitet
  const over = overloaded();
  if (over.length) {
    const t = offerTarget(offers.find((o) => over.some((ty) => o.id.startsWith(ty + '-'))));
    if (t) return t;
  }

  // 4. Penge i pengeskabet
  if (state.pile >= 10) return [safeSpot, true];

  // 5. Noget man har råd til
  const o = offers.find((of) => !of.locked && state.money >= of.price);
  if (o) return [o.pos, true];
  return null;
}

function updateArrow(dt, t) {
  arrowTimer -= dt;
  if (arrowTimer <= 0) {
    arrowTimer = 0.4;
    const r = pickArrowTarget();
    arrowTarget = r ? r[0] : null;
    arrowOk = r ? r[1] : true;
    if (arrowTarget && arrowTarget.distanceTo(player.mesh.position) < 0.9) arrowTarget = null;
    arrow.traverse((m) => { if (m.isMesh && !m.userData.outline) m.material = arrowOk ? arrowGreen : arrowGrey; });
  }
  arrow.visible = !!arrowTarget;
  if (arrowTarget) {
    arrow.position.set(arrowTarget.x, 2.5 + Math.abs(Math.sin(t * 4)) * 0.35, arrowTarget.z);
    arrow.rotation.set(-0.55, Math.sin(t * 2) * 0.45, 0);
  }
}

// ================================================================ Ikoner over verden hver frame
const serveBadge = makeBadge('🔑', '#2fb67c');
function updateBadges() {
  // Skranken
  if (state.receptionists < MAX_RECEPTIONISTS) {
    const sp = serveZonePos();
    serveBadge.style.display = '';
    placeEl(serveBadge, sp.x, 1.9, sp.z + 0.6);
    const canCheckIn = queue.length > 0 && freeRoom() !== null;
    setBadge(serveBadge, activeZone?.kind === 'serve' ? zoneProgress : 0, canCheckIn ? '#2fb67c' : '#9aa3a8');
    serveBadge.classList.toggle('locked', queue.length > 0 && freeRoom() === null);
  } else serveBadge.style.display = 'none';

  // Pengebunken
  if (state.pile > 0) {
    pileBadge.style.display = '';
    placeEl(pileBadge, SAFE.x, 1.75, SAFE.z);
    setBadge(pileBadge, activeZone?.kind === 'pile' ? zoneProgress : 0);
  } else pileBadge.style.display = 'none';

  // Værelser og faciliteter
  const over = overloaded();
  const here = areaOf(player.mesh.position);
  state.slots.forEach((s, i) => {
    if (!built(s)) return;
    const rt = roomRuntime[i];
    const info = slotInfo(i);
    const tl = tasksOf(s);
    if (tl.length) {
      // Uden rengøringspersonale: alle opgaver vises. Med personale: kun ét samlet ikon,
      // medmindre spilleren selv står inde i rummet.
      const detailed = state.cleaners === 0 || (here.kind === 'slot' && here.i === i);
      let sum = 0, any = false;
      for (const t of tl) {
        const b = rt.badges[t.key];
        const w = s.wear[t.key];
        sum += w;
        if (w >= DIRTY) any = true;
        if (!detailed || w < DIRTY) { hideEl(b); continue; }
        const tp = taskPos(i, t.key);
        placeEl(b, tp.x, 1.4, tp.z);
        const active = activeZone?.id === `task-${i}-${t.key}`;
        setWearBadge(b, w, active ? zoneProgress : 0, isOccupied(i));
      }
      if (!rt.summary) rt.summary = makeBadge('🧹');
      if (detailed || !any) hideEl(rt.summary);
      else {
        const avg = sum / tl.length;
        placeEl(rt.summary, info.cx, 1.25, info.cz + 0.9);
        setWearBadge(rt.summary, avg, 0, isOccupied(i), blendWearColor(avg));
      }
    }
    if (s.type === 'room') {
      const occ = isOccupied(i);
      const tv = roomTvs.get(i);
      if (tv) {
        if (rt.occupied?.state === 'inRoom') tv.emissive.setHSL((clock.elapsedTime * 0.05 + i * 0.3) % 1, 0.6, 0.35 + Math.sin(clock.elapsedTime * 3) * 0.05);
        else tv.emissive.set('#000000');
      }
      const door = doorRects.find((d) => d.i === i);
      if (door) {
        // Lukket når gæsten er derinde – men åben når gæsten selv går ind eller ud
        const gst = rt.occupied;
        const guestAtDoor = gst && gst.mesh.visible && gst.mesh.position.distanceTo(V(door.cx, door.cz)) < 1.5;
        door.wantClosed = (occ && !guestAtDoor) || !!window.__forceDoors;
      }
      if (occ) { rt.sleep.style.display = ''; placeEl(rt.sleep, info.cx, 1.6, info.cz); }
      else rt.sleep.style.display = 'none';
    } else if (rt.angry) {
      if (over.includes(s.type)) { rt.angry.style.display = ''; placeEl(rt.angry, info.cx, 1.8, info.cz); }
      else rt.angry.style.display = 'none';
    }
  });
}

// ================================================================ Dyremenu i dyreterapirummet
const menuEl = document.getElementById('menu');
const menuList = document.getElementById('menu-list');
let menuKey = '';
function therapySlotHere() {
  const a = areaOf(player.mesh.position);
  return a.kind === 'slot' && state.slots[a.i].type === 'therapy' ? a.i : null;
}
function updateAnimalMenu() {
  const i = therapySlotHere();
  if (i === null) { menuEl.classList.remove('show'); menuKey = ''; return; }
  menuEl.classList.add('show');
  const slot = state.slots[i];
  slot.animals = slot.animals || [];
  const key = i + '|' + slot.animals.join() + '|' + ANIMALS.map((a) => state.money >= a.price).join();
  if (key === menuKey) return;
  menuKey = key;
  menuList.innerHTML = '<div class="row owned"><span>🐦 Fugle</span><b>✓</b></div>' + ANIMALS.map((a) => {
    const owned = slot.animals.includes(a.key);
    const can = state.money >= a.price;
    return `<button class="row ${owned ? 'owned' : can ? '' : 'poor'}" data-key="${a.key}" ${owned ? 'disabled' : ''}>
      <span>${a.icon} ${a.name}</span><b>${owned ? '✓' : a.price.toLocaleString('da-DK') + ' 💵'}</b></button>`;
  }).join('');
}
menuList.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-key]');
  if (!btn) return;
  sound.unlock();
  const i = therapySlotHere();
  if (i === null) return;
  const a = ANIMALS.find((x) => x.key === btn.dataset.key);
  const slot = state.slots[i];
  if (slot.animals.includes(a.key)) return;
  if (state.money < a.price) {
    sound.error();
    btn.classList.add('shake');
    setTimeout(() => btn.classList.remove('shake'), 400);
    toast('Ikke penge nok', 1.5);
    return;
  }
  state.money -= a.price;
  slot.animals.push(a.key);
  sound.buy();
  toast(`${a.icon} ${a.name} er flyttet ind!`, 2);
  menuKey = '';
  afterPurchase();
});

// ================================================================ Kattelemme
function updateCatFlaps(dt) {
  for (const d of doorRects) {
    let target = 0;
    // Dør svinger op/i
    const goal = d.wantClosed ? 0 : d.openAngle;
    d.hinge.rotation.y += (goal - d.hinge.rotation.y) * Math.min(1, dt * 5);
    d.closed = Math.abs(d.hinge.rotation.y) < 0.12;
    if (d.closed) {
      for (const c of cats) {
        const p = c.mesh.position;
        if (Math.abs(p.x - d.cx) < 0.45 && Math.abs(p.z - d.cz) < 0.35) {
          target = (p.x > d.cx ? -1 : 1) * 1.15;   // lemmen skubbes væk fra katten
        }
      }
    }
    d.flap.rotation.z += (target - d.flap.rotation.z) * Math.min(1, dt * (target ? 10 : 4));
  }
}

// ================================================================ Kamera
const camTarget = new THREE.Vector3();
function updateCamera(dt, snap = false) {
  const p = player.mesh.position;
  camTarget.lerp(p, snap ? 1 : Math.min(1, dt * 5));
  camera.position.copy(camTarget).addScaledVector(CAM_OFFSET, zoom);
  const sh = 14 * Math.max(1, zoom);
  if (sun.shadow.camera.right !== sh) {
    Object.assign(sun.shadow.camera, { left: -sh, right: sh, top: sh, bottom: -sh });
    sun.shadow.camera.updateProjectionMatrix();
  }
  camera.lookAt(camTarget.x, 0, camTarget.z - 1.2);
  sun.position.set(camTarget.x + 6, 14, camTarget.z + 6);
  sun.target.position.set(camTarget.x, 0, camTarget.z);
}

// ================================================================ Start
const clock = new THREE.Clock();
load();
offers = computeOffers();
buildWorld();
syncRoomRuntime();
restoreGuests(state.guests);
syncOfferMeshes();
updateRoomDirt();
refreshPile();
for (let n = 0; n < state.receptionists; n++) spawnStaff('receptionist', n);
for (let n = 0; n < state.cleaners; n++) spawnStaff('cleaner', n);
updateHud();
updateCamera(0, true);
toast('Velkommen til Hotel Moltenow! 🏨 Gå hen til skranken og tag imod gæsterne.', 4.5);

let saveTimer = 0;
let offerTimer = 0;
const SPEED = Number(new URLSearchParams(location.search).get('speed')) || 1;
// Måler hvor hurtigt spillet kører og sænker opløsningen, hvis det hakker
const perf = { t: performance.now(), frames: 0, slow: 0 };
function watchPerformance() {
  perf.frames++;
  const now = performance.now();
  if (now - perf.t < 2000) return;
  const fps = (perf.frames * 1000) / (now - perf.t);
  perf.t = now; perf.frames = 0;
  if (document.hidden) return;
  if (fps < 45) perf.slow++; else perf.slow = 0;
  if (perf.slow >= 2 && dprIdx < DPR_STEPS.length - 1) {
    dprIdx++;
    perf.slow = 0;
    renderer.setPixelRatio(DPR_STEPS[dprIdx]);
    resize();
  }
}
// Speed-up knap: dobbelt hastighed når den lyser
let gameSpeed = 1;
const speedBtn = document.getElementById('speed-btn');
speedBtn.addEventListener('click', () => {
  sound.unlock();
  gameSpeed = gameSpeed === 1 ? 2 : 1;
  speedBtn.classList.toggle('on', gameSpeed === 2);
  toast(gameSpeed === 2 ? '⏩ Dobbelt hastighed' : '▶️ Normal hastighed', 1.2);
});
// Spil-løkken: går noget galt, vises fejlkode-boksen, og spillet kører videre
let frameErrors = 0;
function frame() {
  try {
    frameInner();
  } catch (e) {
    frameErrors++;
    if (frameErrors === 1 && window.__hmReportError) {
      window.__hmReportError({ message: `${e.name}: ${e.message}`, stack: e.stack, file: (e.stack || '').match(/\/(js|lib)\/[\w.]+/)?.[0] });
    }
    try { renderer.render(scene, camera); } catch (e2) {}
    window.__gameStarted = true;
  }
  requestAnimationFrame(frame);
}
function frameInner() {
  const dt = Math.min(0.05, clock.getDelta()) * SPEED * gameSpeed;
  const t = clock.elapsedTime;

  updatePlayer(dt);
  updateZones(dt);
  updateGuests(dt);
  updateStaff(dt);
  updateCats(dt, t);
  updateSparkles(dt);
  updateArrow(dt, t);
  updateCamera(dt);

  offerTimer -= dt;
  if (offerTimer <= 0) {
    offerTimer = 0.5;
    // Låste tilbud kan blive låst op (fx flere rengøringsfolk)
    const fresh = computeOffers();
    if (fresh.map((o) => o.id + o.locked).join() !== offers.map((o) => o.id + o.locked).join()) {
      offers = fresh;
      buildWorld();
      syncOfferMeshes();
      updateRoomDirt();
    }
  }
  updateOfferMeshes(dt);
  updateBadges();
  for (const a of facilityAnims) a(t);
  updateCatFlaps(dt);
  if (dirtDirty) { dirtDirty = false; updateRoomDirt(); }
  if (safeShrink > 0) {
    // Vault-hjulet drejer når pengene hentes
    safeShrink -= dt;
    safe.userData.wheel.rotation.z -= dt * 14;
  }
  updateAnimalMenu();

  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) toastEl.classList.remove('show'); }
  saveTimer += dt;
  if (saveTimer > 3) { saveTimer = 0; save(); }

  renderer.render(scene, camera);
  watchPerformance();
  if (!window.__gameStarted) { window.__gameStarted = true; try { sessionStorage.removeItem('hm-boot-retries'); } catch (e) {} }
}
requestAnimationFrame(frame);

document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

// ================================================================ Backup
const panel = document.getElementById('panel');
document.getElementById('settings-btn').addEventListener('click', () => { save(); panel.classList.add('show'); });
document.getElementById('bk-close').addEventListener('click', () => panel.classList.remove('show'));
const backupCode = () => 'HM1:' + btoa(unescape(encodeURIComponent(JSON.stringify(state))));
document.getElementById('bk-copy').addEventListener('click', async () => {
  const code = backupCode();
  try { await navigator.clipboard.writeText(code); toast('Backup-kode kopieret ✅ Gem den fx i Noter.', 3); }
  catch (e) { window.prompt('Kopiér denne backup-kode:', code); }
});
document.getElementById('bk-file').addEventListener('click', () => {
  const blob = new Blob([backupCode()], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hotel-moltenow-backup-${new Date().toISOString().slice(0, 10)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});
document.getElementById('bk-load').addEventListener('click', () => {
  const code = (window.prompt('Indsæt din backup-kode:') || '').trim();
  if (!code) return;
  try {
    if (!code.startsWith('HM1:')) throw new Error('format');
    const data = JSON.parse(decodeURIComponent(escape(atob(code.slice(4)))));
    if (!Array.isArray(data.slots)) throw new Error('data');
    localStorage.setItem('hotel-moltenow-save', JSON.stringify(data));
    noSave = true;
    location.reload();
  } catch (e) {
    toast('Den backup-kode virker ikke 😕', 2.5);
  }
});

// Til test i browseren
window.__game = { facSpots, facRt, applyGymPose, getPath, slotInfo, renderer, get doorRects() { return doorRects; }, spawnGuest, cats, camOffset: CAM_OFFSET, get az() { return [activeZone && activeZone.id, zoneProgress, zoneLocked]; }, state, save, guests, queue, player, get offers() { return offers; }, taskPos, serveZonePos, PILE, TASKS, staff };
