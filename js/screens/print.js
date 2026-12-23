// Planche de QR codes : PDF fabriqué par l'appli (marche aussi sur iPhone), ou impression du navigateur sur ordinateur.
import { topbar, toggle, empty } from '../ui.js';
import { getHunt, saveHunt } from '../store.js';
import { esc, download, slug, toast } from '../util.js';
import { buildQrPdf } from '../pdf.js';
import { isStandalone } from '../app.js';
import { theme } from '../themes.js';
import { qrSteps, stepQrText, rewardMap, VALIDATIONS, packHunt, shareLink } from '../hunt.js';
import { qrSvg } from '../qr.js';

export default async function print(app, { id }) {
  const h = await getHunt(id);
  if (!h) { app.innerHTML = `<div class="page">${empty('🧐', 'Chasse introuvable', '', '<a class="btn primary" href="#/org">Retour</a>')}</div>`; return; }
  const th = theme(h.theme);
  const steps = qrSteps(h);
  const opts = { hide: false, sheet: true, big: false, start: true };
  // QR de partage (sans les photos, pour rester lisible une fois imprimé)
  const startUrl = shareLink(await packHunt(h, { photos: false }));
  const startSvg = qrSvg(startUrl, { ecc: 'L', margin: 2 });
  // Sur iPhone, l'appli installée ne sait pas imprimer : on ne propose alors que le PDF
  const iosApp = /iphone|ipad|ipod/i.test(navigator.userAgent) && isStandalone();

  app.innerHTML = `
    ${topbar({ title: 'Imprimer les QR codes', back: `#/edit/${h.id}` })}
    <div class="page print-controls no-print">
      ${steps.length ? `
        <div class="card">
          <p>${steps.length} QR code${steps.length > 1 ? 's' : ''} à découper et cacher.</p>
          ${toggle('optSheet', 'Fiche organisateur en première page', opts.sheet, 'Où cacher chaque QR, et le code du trésor.')}
          ${startSvg ? toggle('optStart', 'Carte de départ', opts.start, 'Un grand QR qui installe la chasse sur le téléphone des joueurs. Indispensable si la chasse a été préparée sur un ordinateur.') : ''}
          ${toggle('optHide', 'Écrire la cachette sous chaque QR', opts.hide, 'Pratique pour ne pas se tromper. À découper avant de cacher.')}
          ${toggle('optBig', 'Grand format (4 par page)', opts.big)}
          <button class="btn big primary" id="doPdf" disabled><span class="btn-emoji">📄</span><span class="btn-text" id="pdfLabel">Préparation du PDF…</span></button>
          <p class="help">Sur téléphone, le PDF s'ouvre dans le menu de partage : choisis <b>Imprimer</b>, <b>Enregistrer dans Fichiers</b>, ou envoie-le-toi par mail pour l'imprimer sur l'ordinateur.</p>
          ${iosApp ? '' : '<button class="btn small" id="doPrint">🖨️ Imprimer depuis le navigateur</button>'}
        </div>` : empty('📍', 'Pas de QR code à imprimer', 'Toutes les étapes de cette chasse se valident par GPS ou par bouton.')}
    </div>
    <div class="print-area" id="area"></div>`;

  const rw = rewardMap(h);
  function draw() {
    const sheet = opts.sheet ? `
      <section class="print-sheet">
        <h1>${th.emoji} ${esc(h.name)}</h1>
        <p class="sheet-sub">Fiche organisateur, à garder pour toi.</p>
        <table>
          <thead><tr><th>Étape</th><th>Indice</th><th>Validation</th><th>Cachette</th><th>Code</th><th>Récompense</th></tr></thead>
          <tbody>${h.steps.map((s, i) => `
            <tr><td>${i + 1}</td><td>${esc(s.title || s.clue).slice(0, 80)}</td><td>${VALIDATIONS[s.validate].emoji}</td><td>${esc(s.hide || (s.validate === 'gps' ? 'GPS' : '—'))}</td><td class="mono">${s.validate === 'qr' || s.validate === 'gpsqr' ? s.code : ''}</td><td>${(rw[s.id] || []).map(r => esc(r.ch)).join(' ') || '⭐'}</td></tr>`).join('')}
          </tbody>
        </table>
        ${h.lock.type !== 'aucun' ? `<p class="sheet-code">${h.lock.type === 'code' ? 'Code du cadenas' : 'Mot mystère'} : <b>${esc(h.lock.value)}</b>${h.lock.type === 'code' ? (h.lock.real ? ' (règle ton vrai cadenas sur ce code)' : ' (cadenas dans l\'appli)') : ''}</p>` : ''}
        ${h.finale ? `<p><b>Le coffre :</b> ${esc(h.finale)}</p>` : ''}
        <p class="sheet-tip">✂️ Découpe les cartes, cache-les, et garde cette fiche. Si un QR est abîmé, les enfants peuvent taper le code écrit dessous.</p>
      </section>` : '';
    const cards = steps.map(s => {
      const n = h.steps.indexOf(s) + 1;
      return `
        <div class="qr-card" style="--tc:${th.id === 'espions' ? th.colors.accent : th.colors.bg}">
          <div class="qr-card-head"><span>${th.emoji}</span><b>${esc(h.name)}</b><span class="qr-n">${n}</span></div>
          ${qrSvg(stepQrText(h, s), { ecc: 'Q', margin: 2 })}
          <div class="qr-code-txt">Code secret : <b>${s.code}</b></div>
          <div class="qr-card-foot">Scanne-moi avec l'appli Chasse au trésor</div>
          ${opts.hide ? `<div class="qr-hide">✂ Étape ${n} : ${esc(s.hide || 'cachette à définir')}</div>` : ''}
        </div>`;
    }).join('');
    const startCard = opts.start && startSvg ? `
        <div class="qr-card start-card" style="--tc:${th.id === 'espions' ? th.colors.accent : th.colors.bg}">
          <div class="qr-card-head"><span>${th.emoji}</span><b>${esc(h.name)}</b><span class="qr-n">▶</span></div>
          ${startSvg}
          <div class="start-steps"><b>Carte de départ : installe la chasse sur le téléphone</b><br>Dans l'appli Chasse au trésor : <b>Jouer, puis Scanner la chasse</b>, et scanne ce QR. Ne la cache pas !</div>
        </div>` : '';
    app.querySelector('#area').innerHTML = sheet + `<section class="qr-grid ${opts.big ? 'big' : ''}">${startCard}${cards}</section>`;
  }
  if (!steps.length) return;
  // Le PDF est préparé à l'avance : sur iPhone, le menu de partage doit s'ouvrir dès le toucher
  let pdfFile = null, pdfToken = 0;
  const btn = app.querySelector('#doPdf'), label = app.querySelector('#pdfLabel');
  const fileName = `qr-codes-${slug(h.name)}.pdf`;
  async function preparePdf() {
    const token = ++pdfToken;
    pdfFile = null;
    btn.disabled = true;
    label.textContent = 'Préparation du PDF…';
    try {
      const blob = await buildQrPdf(h, { ...opts, startUrl: opts.start && startSvg ? startUrl : null });
      if (token !== pdfToken) return;
      pdfFile = new File([blob], fileName, { type: 'application/pdf' });
      btn.disabled = false;
      label.innerHTML = 'Ouvrir le PDF<small>Pour l\'imprimer, l\'enregistrer ou l\'envoyer</small>';
    } catch (e) {
      console.error(e);
      if (token === pdfToken) label.textContent = 'Le PDF n\'a pas pu être créé';
    }
  }
  const markPrinted = () => { h.printedAt = Date.now(); saveHunt(h); };
  btn.onclick = async () => {
    if (!pdfFile) return;
    markPrinted();
    if (navigator.canShare?.({ files: [pdfFile] })) {
      try { await navigator.share({ files: [pdfFile], title: `QR codes : ${h.name}` }); } catch { /* fermé sans choisir */ }
      return;
    }
    download(fileName, pdfFile);
    toast('PDF enregistré');
  };
  const changed = () => { draw(); preparePdf(); };
  app.querySelector('#optSheet').onchange = e => { opts.sheet = e.target.checked; changed(); };
  app.querySelector('#optHide').onchange = e => { opts.hide = e.target.checked; changed(); };
  app.querySelector('#optBig').onchange = e => { opts.big = e.target.checked; changed(); };
  app.querySelector('#optStart')?.addEventListener('change', e => { opts.start = e.target.checked; changed(); });
  app.querySelector('#doPrint')?.addEventListener('click', () => { markPrinted(); window.print(); });
  draw();
  preparePdf();
}
