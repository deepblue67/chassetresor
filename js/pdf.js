// PDF des QR codes, fabriqué directement par l'appli.
// Sur iPhone, l'appli installée ne peut pas utiliser la commande d'impression du navigateur :
// le PDF passe alors par le menu de partage (Imprimer, Enregistrer dans Fichiers, Mail…).
import { qrMatrix } from './qr.js';
import { theme } from './themes.js';
import { qrSteps, stepQrText, rewardMap, VALIDATIONS } from './hunt.js';

let loading;
function loadJsPDF() {
  if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/jspdf.umd.min.js';
      s.onload = () => resolve(window.jspdf.jsPDF);
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return loading;
}

// Les polices standard du PDF ne connaissent que l'alphabet latin : on retire émojis et symboles
const WIN = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ']);
const clean = s => [...String(s ?? '')]
  .filter(c => c.charCodeAt(0) <= 0xff || WIN.has(c))
  .join('').replace(/\s+/g, ' ').trim();

const rgb = hex => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
};
const INK = [29, 43, 83];

function drawQr(doc, text, x, y, size, ecc) {
  const m = qrMatrix(text, ecc);
  if (!m) return false;
  const cell = size / m.n;
  doc.setFillColor(0, 0, 0);
  for (let r = 0; r < m.n; r++) {
    let c = 0;
    while (c < m.n) {
      if (!m.dark(r, c)) { c++; continue; }
      const c0 = c;
      while (c < m.n && m.dark(r, c)) c++;
      // léger chevauchement pour éviter les fines lignes blanches à l'écran
      doc.rect(x + c0 * cell, y + r * cell, (c - c0) * cell + 0.02, cell + 0.02, 'F');
    }
  }
  return true;
}

function centered(doc, text, cx, y) {
  doc.text(text, cx, y, { align: 'center' });
}

const PAGE_W = 210, PAGE_H = 297, MARGIN = 10;

function organizerSheet(doc, h) {
  const rw = rewardMap(h);
  let y = MARGIN + 8;
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(18);
  doc.text(clean(h.name), MARGIN, y);
  y += 7;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(90, 100, 130);
  doc.text('Fiche organisateur, à garder pour toi.', MARGIN, y);
  y += 8;
  const cols = [
    { t: 'Étape', w: 14 }, { t: 'Indice', w: 72 }, { t: 'Validation', w: 22 },
    { t: 'Cachette', w: 46 }, { t: 'Code', w: 18 }, { t: 'Gain', w: 18 },
  ];
  const lineH = 4.2;
  const header = () => {
    doc.setDrawColor(...INK); doc.setLineWidth(0.2);
    let x = MARGIN;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    // dans un PDF, la couleur du texte et celle du remplissage se partagent : on les remet à chaque case
    cols.forEach(c => {
      doc.setFillColor(232, 236, 250); doc.rect(x, y, c.w, 7, 'FD');
      doc.setTextColor(...INK); doc.text(c.t, x + 1.5, y + 4.8);
      x += c.w;
    });
    y += 7;
  };
  header();
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
  h.steps.forEach((s, i) => {
    const isQr = s.validate === 'qr' || s.validate === 'gpsqr';
    const cells = [
      String(i + 1),
      clean(s.title ? `${s.title} : ${s.clue}` : s.clue),
      clean(VALIDATIONS[s.validate]?.label.replace(/ \(.*\)/, '') || ''),
      clean(s.hide || (s.validate === 'gps' ? 'GPS' : '')),
      isQr ? s.code : '',
      (rw[s.id] || []).map(r => r.ch).join(' ') || 'étoile',
    ].map((t, k) => doc.splitTextToSize(t, cols[k].w - 3));
    const rowH = Math.max(...cells.map(c => c.length)) * lineH + 3;
    if (y + rowH > PAGE_H - MARGIN - 30) { doc.addPage(); y = MARGIN + 4; header(); doc.setFont('helvetica', 'normal'); doc.setFontSize(9); }
    let x = MARGIN;
    cells.forEach((c, k) => {
      doc.setDrawColor(...INK); doc.rect(x, y, cols[k].w, rowH, 'S');
      doc.setFont('helvetica', k === 4 ? 'bold' : 'normal');
      doc.text(c, x + 1.5, y + 4.5);
      x += cols[k].w;
    });
    y += rowH;
  });
  y += 8;
  doc.setFontSize(11); doc.setFont('helvetica', 'normal');
  if (h.lock.type !== 'aucun') {
    const label = h.lock.type === 'code' ? 'Code du cadenas' : 'Mot mystère';
    const note = h.lock.type === 'code' ? (h.lock.real ? ' (règle ton vrai cadenas sur ce code)' : ' (cadenas dans l\'appli)') : '';
    doc.text(`${label} : `, MARGIN, y);
    const w = doc.getTextWidth(`${label} : `);
    doc.setFont('helvetica', 'bold'); doc.text(clean(h.lock.value), MARGIN + w, y);
    const w2 = doc.getTextWidth(clean(h.lock.value));
    doc.setFont('helvetica', 'normal'); doc.text(note, MARGIN + w + w2, y);
    y += 7;
  }
  if (h.finale) {
    const lines = doc.splitTextToSize(`Le coffre : ${clean(h.finale)}`, PAGE_W - 2 * MARGIN);
    doc.text(lines, MARGIN, y);
    y += lines.length * 5 + 3;
  }
  doc.setFontSize(9); doc.setTextColor(90, 100, 130);
  doc.text(doc.splitTextToSize('Découpe les cartes, cache-les, et garde cette fiche. Si un QR code est abîmé, les joueurs peuvent taper le code écrit dessous.', PAGE_W - 2 * MARGIN), MARGIN, y);
}

function startPage(doc, h, startUrl, tc) {
  const cx = PAGE_W / 2;
  doc.setDrawColor(...INK); doc.setLineWidth(0.8);
  doc.roundedRect(MARGIN + 10, MARGIN + 10, PAGE_W - 2 * MARGIN - 20, 230, 6, 6, 'S');
  doc.setFillColor(...tc);
  doc.roundedRect(MARGIN + 16, MARGIN + 16, PAGE_W - 2 * MARGIN - 32, 14, 4, 4, 'FD');
  doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(15);
  centered(doc, clean(h.name), cx, MARGIN + 25.5);
  const size = 130;
  drawQr(doc, startUrl, cx - size / 2, MARGIN + 40, size, 'L');
  let y = MARGIN + 40 + size + 12;
  doc.setFontSize(16); centered(doc, 'Carte de départ : installe la chasse sur le téléphone', cx, y);
  y += 9;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(12);
  centered(doc, 'Dans l\'appli Chasse au trésor : Jouer, puis Scanner la chasse,', cx, y);
  centered(doc, 'et scanne ce QR code. Ne cache pas cette carte !', cx, y + 6);
  doc.setFontSize(9); doc.setTextColor(90, 100, 130);
  centered(doc, 'Elle installe la chasse telle qu\'elle était au moment de l\'impression.', cx, y + 16);
}

function card(doc, h, s, n, x, y, w, hgt, { big, hide, tc }) {
  doc.setDrawColor(...INK); doc.setLineWidth(0.4);
  doc.setLineDashPattern([2.2, 1.6], 0);
  doc.roundedRect(x, y, w, hgt, 4, 4, 'S');
  doc.setLineDashPattern([], 0);
  // bandeau
  doc.setFillColor(...tc); doc.setLineWidth(0.35);
  doc.roundedRect(x + 3, y + 3, w - 6, 9, 3, 3, 'FD');
  doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
  const name = doc.splitTextToSize(clean(h.name), w - 22)[0];
  doc.text(name, x + 6, y + 9);
  doc.setFillColor(255, 255, 255);
  doc.circle(x + w - 9, y + 7.5, 3.3, 'FD');
  doc.setFontSize(8.5); centered(doc, String(n), x + w - 9, y + 8.9);
  // QR (un peu plus petit quand la cachette est écrite en bas de la carte)
  const qs = big ? (hide ? 80 : 86) : (hide ? 46 : 54);
  const qy = y + 16;
  drawQr(doc, stepQrText(h, s), x + (w - qs) / 2, qy, qs, 'Q');
  // code de secours
  const cy = qy + qs + (hide ? 7 : 8);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(big ? 12 : 10);
  const label = 'Code secret : ';
  doc.setCharSpace(0);
  const lw = doc.getTextWidth(label);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(big ? 18 : 14); doc.setCharSpace(1.2);
  const cw = doc.getTextWidth(s.code) + 1.2 * (s.code.length - 1);
  const start = x + (w - lw - cw) / 2;
  doc.setCharSpace(0); doc.setFont('helvetica', 'normal'); doc.setFontSize(big ? 12 : 10);
  doc.text(label, start, cy);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(big ? 18 : 14); doc.setCharSpace(1.2);
  doc.text(s.code, start + lw, cy);
  doc.setCharSpace(0);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(90, 100, 130);
  if (!hide) centered(doc, 'Scanne-moi avec l\'appli Chasse au trésor', x + w / 2, cy + 6);
  if (hide) {
    doc.setDrawColor(150, 150, 150); doc.setLineDashPattern([1, 1], 0);
    doc.line(x + 4, y + hgt - 8, x + w - 4, y + hgt - 8);
    doc.setLineDashPattern([], 0);
    doc.setTextColor(...INK); doc.setFontSize(8); doc.setFont('helvetica', 'normal');
    centered(doc, doc.splitTextToSize(`Étape ${n} : ${clean(s.hide) || 'cachette à définir'}`, w - 8)[0], x + w / 2, y + hgt - 3.5);
  }
  doc.setTextColor(...INK);
}

/**
 * opts : sheet (fiche organisateur), start (carte de départ, avec startUrl), hide (cachette sous chaque QR), big (4 par page)
 */
export async function buildQrPdf(h, opts) {
  const JsPDF = await loadJsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: `QR codes : ${clean(h.name)}`, creator: 'Chasse au trésor' });
  const th = theme(h.theme);
  const tc = rgb(th.id === 'espions' ? th.colors.accent : th.colors.bg);
  let first = true;
  const newPage = () => { if (!first) doc.addPage(); first = false; };

  if (opts.sheet) { newPage(); organizerSheet(doc, h); }
  if (opts.start && opts.startUrl) { newPage(); startPage(doc, h, opts.startUrl, tc); }

  const steps = qrSteps(h);
  const cols = 2, rows = opts.big ? 2 : 3, gap = 8;
  const w = (PAGE_W - 2 * MARGIN - gap) / cols;
  const hgt = (PAGE_H - 2 * MARGIN - gap * (rows - 1)) / rows;
  steps.forEach((s, i) => {
    const k = i % (cols * rows);
    if (k === 0) newPage();
    const x = MARGIN + (k % cols) * (w + gap);
    const y = MARGIN + Math.floor(k / cols) * (hgt + gap);
    card(doc, h, s, h.steps.indexOf(s) + 1, x, y, w, hgt, { big: opts.big, hide: opts.hide, tc });
  });
  return doc.output('blob');
}
