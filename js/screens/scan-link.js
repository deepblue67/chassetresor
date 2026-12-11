// Un QR d'étape scanné avec l'appareil photo du téléphone ouvre l'appli ici.
import { loadGame, getHunt, clearGame } from '../store.js';
import { rememberPendingScan } from '../game.js';
import { go } from '../app.js';
import { empty } from '../ui.js';
import { esc } from '../util.js';
import { FOREIGN_HELP } from '../game.js';

export default async function scanLink(app, { hunt, code }) {
  const huntId = hunt.toUpperCase();
  const g = loadGame();
  const ongoing = g && g.phase !== 'done' ? g : null;
  if (ongoing && ongoing.huntId === huntId) {
    rememberPendingScan(`#/q/${huntId}/${code.toUpperCase()}`);
    go('partie');
    return;
  }
  // La chasse de ce QR est-elle enregistrée sur ce téléphone ?
  const local = await getHunt(huntId).catch(() => null);
  let text, action;
  if (local && ongoing) {
    text = `Ce QR code appartient à la chasse « ${local.name} », mais la partie en cours sur ce téléphone est « ${ongoing.hunt.name} ».`;
    action = `<div class="stack"><button class="btn primary" id="switch">Lancer « ${esc(local.name)} »</button><a class="btn" href="#/partie">Revenir à la partie en cours</a></div>`;
  } else if (local) {
    text = `Ce QR code appartient à la chasse « ${local.name} ». Lance-la, puis scanne les indices depuis l'appli.`;
    action = `<a class="btn primary" href="#/depart/${local.id}">Lancer « ${esc(local.name)} »</a>`;
  } else {
    text = ongoing
      ? `Ce QR code appartient à une chasse qui n'est pas sur ce téléphone. La partie en cours est « ${ongoing.hunt.name} ».`
      : 'Ce QR code appartient à une chasse qui n\'est pas encore installée sur ce téléphone.';
    action = `<div class="card help-box">${FOREIGN_HELP}</div><a class="btn primary" href="#/jouer">Jouer</a>`;
  }
  app.innerHTML = `<div class="page">${empty('🔎', 'Un indice de chasse au trésor !', text, action)}</div>`;
  app.querySelector('#switch')?.addEventListener('click', () => { clearGame(); go('depart/' + local.id); });
}
