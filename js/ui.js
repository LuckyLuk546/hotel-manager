// Sørger for at alle knapper og paneler findes, også hvis telefonen har en ældre
// udgave af index.html i cachen (fx midt i en opdatering fra GitHub).
const STAR = '<div id="star">\n      <svg id="star-svg" viewBox="0 0 100 100" aria-label="Hotel-level">\n        <defs>\n          <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">\n            <stop offset="0" stop-color="#fff38a"/>\n            <stop offset="0.55" stop-color="#ffc21f"/>\n            <stop offset="1" stop-color="#f08c00"/>\n          </linearGradient>\n          <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">\n            <stop offset="0" stop-color="#ffffff" stop-opacity="0.85"/>\n            <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>\n          </linearGradient>\n        </defs>\n        <path d="M50 6 L62 35 L94 37 L69 57 L77 89 L50 72 L23 89 L31 57 L6 37 L38 35 Z"\n              fill="#ffffff" stroke="#ffffff" stroke-width="12" stroke-linejoin="round"/>\n        <path d="M50 6 L62 35 L94 37 L69 57 L77 89 L50 72 L23 89 L31 57 L6 37 L38 35 Z"\n              fill="url(#sg)" stroke="#c46a00" stroke-width="4" stroke-linejoin="round"/>\n        <path d="M50 13 L59 37 L84 39 L50 46 L16 39 L41 37 Z" fill="url(#shine)"/>\n        <text id="level" x="50" y="62" text-anchor="middle">1</text>\n      </svg>\n      <div id="xp-bar"><div id="xp-fill"></div><span id="xp-text">Level 1</span></div>\n    </div>';
const MENU = '<div id="menu" class="ui"><div class="title">🐾 Dyreterapi – tilføj dyr</div><div id="menu-list"></div></div>';
const PANEL = '<div id="panel" class="ui">\n    <div class="title">💾 Gem &amp; backup</div>\n    <p>Spillet gemmer automatisk på telefonen. Lav en backup-kode, hvis du vil kunne hente dit hotel tilbage, fx på en ny telefon.</p>\n    <button id="bk-copy">📋 Kopiér backup-kode</button>\n    <button id="bk-file">⬇️ Gem backup som fil</button>\n    <button id="bk-load">📥 Indlæs backup-kode</button>\n    <button id="bk-close" class="secondary">Luk</button>\n  </div>';

function add(html, parent = document.body) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  const node = t.content.firstElementChild;
  parent.appendChild(node);
  return node;
}

export function ensureUI() {
  const hud = document.getElementById('hud') || add('<div id="hud"></div>');
  if (!document.getElementById('star-svg')) {
    const old = document.getElementById('star');
    if (old) old.remove();
    hud.prepend(add(STAR, hud));
  }
  if (!document.getElementById('settings-btn')) add('<button id="settings-btn" class="ui" aria-label="Indstillinger">⚙️</button>', hud);
  if (!document.getElementById('speed-btn')) add('<button id="speed-btn" class="ui" aria-label="Dobbelt hastighed">⏩</button>', hud);
  if (!document.getElementById('rate')) add('<div id="rate"></div>', hud);
  if (!document.getElementById('overlay')) add('<div id="overlay"></div>');
  if (!document.getElementById('toast')) add('<div id="toast"></div>');
  if (!document.getElementById('panel')) add(PANEL);
  if (!document.getElementById('menu')) add(MENU);
  if (!document.getElementById('joystick')) add('<div id="joystick"><div id="knob"></div></div>');
}
