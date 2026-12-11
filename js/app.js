// Point d'entrée : routeur et démarrage.
import { applyTheme } from './themes.js';
import { unlockAudio } from './audio.js';
import { persist } from './store.js';
import { toast } from './util.js';

const ROUTES = [
  [/^$/, 'home'],
  [/^jouer$/, 'play-entry'],
  [/^depart\/([A-Z0-9]+)(\/test)?$/, 'start', ['id', 'test']],
  [/^partie$/, 'game'],
  [/^org$/, 'org'],
  [/^edit\/([A-Z0-9]+)$/, 'editor', ['id']],
  [/^edit\/([A-Z0-9]+)\/s\/([A-Z0-9]+)$/, 'step-editor', ['id', 'sid']],
  [/^edit\/([A-Z0-9]+)\/carte$/, 'map-editor', ['id']],
  [/^partager\/([A-Z0-9]+)$/, 'share', ['id']],
  [/^imprimer\/([A-Z0-9]+)$/, 'print', ['id']],
  [/^q\/([A-Z0-9]+)\/([A-Z0-9]+)$/i, 'scan-link', ['hunt', 'code']],
  [/^i\/(.+)$/, 'import', ['data']],
  [/^aide$/, 'help'],
];

const app = document.getElementById('app');
let cleanup = null;
let navToken = 0;

async function route() {
  const token = ++navToken;
  const hash = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  let screen = 'home', params = {};
  for (const [re, name, keys = []] of ROUTES) {
    const m = hash.match(re);
    if (m) { screen = name; keys.forEach((k, i) => { params[k] = m[i + 1]; }); break; }
  }
  document.querySelectorAll('.dialog-wrap, .sheet-wrap, .found-burst').forEach(e => e.remove());
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { console.warn(e); } }
  cleanup = null;
  try {
    const mod = await import(`./screens/${screen}.js`);
    if (token !== navToken) return;
    applyTheme(null);
    app.classList.remove('enter');
    void app.offsetWidth;
    app.classList.add('enter');
    window.scrollTo(0, 0);
    cleanup = await mod.default(app, params);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="page"><div class="card stack"><h2>Oups, cet écran n'a pas pu s'ouvrir.</h2>
      <p>${String(e.message || e)}</p>
      <p class="help">C'est souvent une mise à jour arrivée à moitié. « Mettre à jour l'appli » recharge la dernière version. Tes chasses et ta partie en cours sont conservées.</p>
      <button class="btn primary" id="repair">🔄 Mettre à jour l'appli</button>
      <a class="btn" href="#/">Retour à l'accueil</a></div></div>`;
    app.querySelector('#repair').onclick = repairApp;
  }
}

export function go(path) {
  const target = '#/' + path.replace(/^#?\/?/, '');
  if (location.hash === target) route();
  else location.hash = target;
}

window.addEventListener('hashchange', route);
document.addEventListener('pointerdown', unlockAudio, { once: true });
persist();
route();

// --- Appli installable et hors ligne ---
// Version en service : demandée au service worker, sinon lue dans sw.js
export function appVersion() {
  const fromFile = () => fetch('sw.js', { cache: 'no-store' }).then(r => r.text())
    .then(t => (t.match(/const VERSION = '([^']+)'/) || [])[1] || null).catch(() => null);
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return fromFile();
  return new Promise(resolve => {
    const ch = new MessageChannel();
    const t = setTimeout(() => fromFile().then(resolve), 1500);
    ch.port1.onmessage = e => { clearTimeout(t); resolve(e.data); };
    sw.postMessage('version', [ch.port2]);
  });
}

// Recharge la dernière version : vide le cache de l'appli (pas les chasses, qui sont dans IndexedDB)
export async function repairApp() {
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(regs.map(r => r.unregister()));
    const keys = await caches?.keys?.() || [];
    await Promise.all(keys.filter(k => k.startsWith('chasse-app-')).map(k => caches.delete(k)));
  } catch { /* on recharge quand même */ }
  location.reload();
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  // Une nouvelle version vient de prendre la main : on recharge pour ne pas mélanger deux versions
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    location.reload();
  });
  // updateViaCache: 'none' : la vérification des mises à jour ne passe jamais par le cache du navigateur
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    // vérifie s'il y a une mise à jour à chaque retour sur l'appli
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
  }).catch(() => {});
}

let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installPrompt = e;
  document.dispatchEvent(new CustomEvent('can-install'));
});
export const canInstall = () => !!installPrompt;
export async function install() {
  if (!installPrompt) return false;
  installPrompt.prompt();
  const r = await installPrompt.userChoice;
  installPrompt = null;
  return r.outcome === 'accepted';
}
export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
