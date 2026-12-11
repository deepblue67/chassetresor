import { topbar } from '../ui.js';
import { listHunts, saveHunt } from '../store.js';
import { esc, pickFile, toast } from '../util.js';
import { openScanner } from '../qr.js';
import { sanitize, parseStepCode, huntDates } from '../hunt.js';
import { theme } from '../themes.js';
import { instantiate } from '../templates.js';
import { go } from '../app.js';
import { foreignHuntDialog } from '../game.js';
import { AGES } from '../hunt.js';

export default async function playEntry(app) {
  const all = (await listHunts()).filter(h => !h.demo);
  const hunts = all.filter(h => h.steps.length);

  app.innerHTML = `
    ${topbar({ title: 'Jouer', back: '#/' })}
    <div class="page">
      <div class="stack">
        <button class="btn big primary" id="scan"><span class="btn-emoji">📷</span><span class="btn-text">Scanner la chasse<small>Le QR de partage de l'organisateur, ou un QR d'indice imprimé</small></span></button>
        <button class="btn big" id="file"><span class="btn-emoji">📂</span><span class="btn-text">Ouvrir un fichier de chasse<small>Reçu par message ou par mail</small></span></button>
        <button class="btn big" id="demo"><span class="btn-emoji">✨</span><span class="btn-text">Essayer la démo<small>4 étapes, rien à cacher, 5 minutes</small></span></button>
      </div>

      ${hunts.length ? `
        <h2 class="section-title">Chasses sur ce téléphone</h2>
        <div class="hunt-list">
          ${hunts.map(h => `
            <a class="hunt-card" href="#/depart/${h.id}" style="--tc:${theme(h.theme).colors.bg}">
              <span class="hunt-emoji">${theme(h.theme).emoji}</span>
              <span class="hunt-info"><b>${esc(h.name)}</b><small>${h.steps.length} étape${h.steps.length > 1 ? 's' : ''}, ${AGES[h.age]}</small>${huntDates(h) ? `<small>${esc(huntDates(h))}</small>` : ''}</span>
              <span class="hunt-go">▶</span>
            </a>`).join('')}
        </div>` : ''}
    </div>`;

  app.querySelector('#scan').onclick = async () => {
    let stepHunt = null, foreign = false;
    const text = await openScanner({
      title: 'Scanne la chasse',
      manual: false,
      accept: t => {
        if (t.includes('#/i/')) return true;
        const p = parseStepCode(t);
        if (p?.huntId) {
          stepHunt = all.find(h => h.id === p.huntId);
          if (!stepHunt) foreign = true;
          return true;
        }
        return 'Ce QR code n\'est pas une chasse au trésor.';
      },
    });
    if (!text) return;
    if (foreign) { foreignHuntDialog(null); return; }
    if (stepHunt) { toast(`Ce QR appartient à « ${stepHunt.name} »`); go('depart/' + stepHunt.id); return; }
    location.hash = '#/i/' + text.split('#/i/')[1];
  };

  app.querySelector('#file').onclick = async () => {
    const f = await pickFile('.json,.chasse,application/json');
    if (!f) return;
    try {
      const h = sanitize(JSON.parse(await f.text()));
      if (!h.steps.length) throw new Error('vide');
      await saveHunt(h);
      toast('Chasse ajoutée !');
      go('depart/' + h.id);
    } catch {
      toast('Ce fichier n\'est pas une chasse au trésor.', 'bad');
    }
  };

  app.querySelector('#demo').onclick = async () => {
    const h = instantiate('demo');
    h.id = 'DEMO';
    h.demo = true;
    await saveHunt(h);
    go('depart/DEMO');
  };
}
