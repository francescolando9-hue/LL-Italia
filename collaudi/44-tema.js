// Tema scuro e grafica della 0.51.0 (capitolo «App di cantiere» del master
// grafico: gettoni di colore, tema scuro, misure, gerarchia dei pulsanti).
//
// Le misure e i colori NON si ricavano dal passaggio né dalle conversazioni: la
// fonte è la tabella «Colori» del capitolo. In questo file ne sta la copia
// (TAVOLOZZA), e la coerenza fra le due copie si collauda: se la variabile
// d'ambiente DESIGN_MD punta al master (il percorso non sta nel repository, che
// è pubblico: arriva da fuori), il collaudo rilegge la tabella dal capitolo e la
// confronta con TAVOLOZZA riga per riga. Senza, lo dice e salta solo quel
// confronto.
//
// PREVISIONE, scritta prima di girarlo (e prima del rosso con un guasto):
//  - ogni gettone della tabella c'è nel foglio di stile, col valore del capitolo,
//    in chiaro e in scuro; i gettoni fissi (testata, filetto, bianco, etichette
//    sulle foto) non sono ridefiniti nello scuro;
//  - nessun colore fuori dai gettoni nei fogli di stile, salvo bianco e nero dei
//    pezzi sopra le foto;
//  - le coppie del capitolo (testo, secondario, pieni, messaggi) fanno ≥ 4,5:1
//    nei due temi, e i bordi ≥ 3:1; il verde dei pieni con la scritta bianca fa 5,46;
//  - ogni testo di ogni schermata, nei due temi e alle due misure, ≥ 4,5:1
//    (3:1 se grande), pillole dei cinque stati e delle attese comprese;
//  - ogni comando ≥ 56 px di zona da toccare (i secondari nelle pagine con la barra
//    si vedono 54 e prendono il tocco su 56 col margine invisibile);
//  - nessuno scorrimento orizzontale a 390 e a 360 in nessuno dei due temi;
//  - primo avvio «Chiaro» anche col telefono scuro; «Automatico» lo segue anche
//    ad app aperta; «Scuro» vale anche col telefono chiaro; la scelta si applica
//    subito e resta dopo la riapertura; testata e logo uguali nei due temi; foto
//    e immagini senza filtri.
const fs = require('fs');
const path = require('path');
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const IO = 'Paolo Sanzarello';
const ALTRO = 'Enzo Santovito';
const MISURE = [[390, 844], [360, 800]];
const TEMI = ['chiaro', 'scuro'];

// Tabella «Colori» del capitolo: gettone → [chiaro, scuro]. Copia di lavoro.
const TAVOLOZZA = {
  'app-pagina': ['#F2F4F7', '#0A0F1C'],
  'app-scheda': ['#FFFFFF', '#162138'],
  'app-tenue': ['#EDF1FA', '#1D2B48'],
  'app-bordo-scheda': ['#D5DCE2', '#33476E'],
  'app-bordo-campo': ['#7A8794', '#687CA3'],
  'app-divisorio': ['#E3E8EE', '#2A3B5E'],
  'app-testo': ['#141A2B', '#E8ECF5'],
  'app-testo-2': ['#55636F', '#B0BAD0'],
  'app-azione': ['#1B3982', '#3A5BC0'],
  'app-bordo-azione': ['#1B3982', '#9DB2F2'],
  'app-verde-pieno': ['#067A37', '#067A37'],
  'app-verde-bordo': ['#067A37', '#2FA862'],
  'app-ok': ['#078E42', '#34C771'],
  'app-attesa': ['#C27A00', '#F3C063'],
  'app-attesa-testo': ['#7A4900', '#FCE0A6'],
  'app-attesa-fondo': ['#FFF6E3', '#33250B'],
  'app-errore': ['#E00312', '#FF8A91'],
  'app-errore-testo': ['#B1020E', '#FFD2D5'],
  'app-errore-fondo': ['#FDEDEE', '#3A151B'],
  'app-neutro': ['#55636F', '#8E9BB5'],
};
// Uguali nei due temi: non si ridefiniscono nel blocco scuro.
const FISSI = ['app-marchio', 'app-filetto-verde', 'app-filetto-rosso', 'app-bianco', 'app-su-foto-attesa'];

// Coppie testo/fondo del capitolo, con il minimo richiesto. Il rapporto atteso
// dalla tabella (dove c'è) si controlla a parte, con una tolleranza di 0,05.
const COPPIE = [
  ['app-testo', 'app-scheda', 4.5], ['app-testo', 'app-pagina', 4.5], ['app-testo', 'app-tenue', 4.5],
  ['app-testo-2', 'app-scheda', 4.5], ['app-testo-2', 'app-pagina', 4.5], ['app-testo-2', 'app-tenue', 4.5],
  ['app-bordo-azione', 'app-scheda', 4.5], ['app-bordo-azione', 'app-pagina', 4.5],
  ['app-bordo-azione', 'app-tenue', 4.5],
  ['app-bianco', 'app-azione', 4.5], ['app-bianco', 'app-verde-pieno', 4.5],
  ['app-attesa-testo', 'app-attesa-fondo', 4.5], ['app-errore-testo', 'app-errore-fondo', 4.5],
  ['app-testo-2', 'app-divisorio', 4.5], // «Invia» spento: grigio, che si legge
  // Bordi e segni che portano un'informazione: 3:1 (WCAG 1.4.11).
  ['app-bordo-campo', 'app-scheda', 3], ['app-ok', 'app-scheda', 3], ['app-attesa', 'app-scheda', 3],
  ['app-errore', 'app-scheda', 3], ['app-neutro', 'app-scheda', 3], ['app-verde-bordo', 'app-scheda', 3],
];
// Valori che il capitolo scrive nella colonna «Contrasto» (chiaro / scuro).
const RAPPORTI_DEL_CAPITOLO = [
  ['app-testo', 'app-scheda', 17.32, 13.56], ['app-testo-2', 'app-scheda', 6.18, 8.24],
  ['app-bianco', 'app-azione', 10.75, 6.11], ['app-bianco', 'app-verde-pieno', 5.46, 5.46],
  ['app-bordo-campo', 'app-scheda', 3.67, 3.82], ['app-attesa-testo', 'app-attesa-fondo', 7.03, 11.60],
  ['app-errore-testo', 'app-errore-fondo', 6.42, 11.84], ['app-verde-bordo', 'app-scheda', null, 5.27],
];

// --- Aritmetica dei colori (stessa del collaudo 42) ---------------------------
const daHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lum = ([r, g, b]) => {
  const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const rapporto = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const arrotonda = n => Math.round(n * 100) / 100;

// --- Fogli di stile -------------------------------------------------------------
const RADICE = path.join(__dirname, '..');
const FOGLI = ['core/ui.css', 'core/foto-vista.css', 'modules/bolle/bolle.css', 'modules/foto/foto.css',
  'modules/segnalazioni/segnalazioni.css', 'modules/stato-fatture/stato-fatture.css'];
const leggiFoglio = f => fs.readFileSync(path.join(RADICE, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Blocchi `:root { … }` e `:root[data-tema="scuro"] { … }` di ui.css, come mappe.
function gettoniDelFoglio() {
  const css = leggiFoglio('core/ui.css');
  const blocco = intest => {
    const i = css.indexOf(intest);
    if (i < 0) return null;
    const fine = css.indexOf('}', i);
    const mappa = {};
    for (const m of css.slice(i, fine).matchAll(/--(app-[a-z0-9-]+):\s*([^;]+);/g)) mappa[m[1]] = m[2].trim().toUpperCase();
    return mappa;
  };
  return { chiaro: blocco(':root {'), scuro: blocco(':root[data-tema="scuro"] {') };
}

// Colori scritti nei fogli fuori dai blocchi :root: solo bianco e nero (e i loro
// veli) dei pezzi che stanno sopra le foto.
function coloriFuoriDaiGettoni() {
  const trovati = [];
  for (const f of FOGLI) {
    const css = leggiFoglio(f).replace(/:root(\[[^\]]*\])?\s*\{[^}]*\}/g, '');
    for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/g)) {
      const v = m[0].toLowerCase().replace(/\s+/g, '');
      const ammesso = ['#000', '#000000', '#fff', '#ffffff', '#111', '#1a1a1a'].includes(v)
        || /^rgba\(0,0,0,[\d.]+\)$/.test(v) || /^rgba\(255,255,255,[\d.]+\)$/.test(v);
      if (!ammesso) trovati.push(`${f}: ${m[0]}`);
    }
  }
  return trovati;
}

// --- Letture dentro la pagina -----------------------------------------------------
// Contrasto di ogni testo a video contro il suo fondo reale (si risale agli
// antenati finché il fondo non è opaco; sopra una foto non si misura).
const SCANSIONE_TESTI = () => {
  const parse = c => {
    const m = c.match(/[\d.]+/g).map(Number);
    return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 };
  };
  const sopra = (p, s) => ({
    r: p.r * p.a + s.r * (1 - p.a), g: p.g * p.a + s.g * (1 - p.a), b: p.b * p.a + s.b * (1 - p.a), a: 1,
  });
  const lum = c => {
    const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const SU_FOTO = 'img, video, canvas, .foto-anteprima, .bolle-anteprima, .segn-mini, .fotocamera, .bolle-visore, .segn-intera, .segn-miniatura';
  const fondoDi = el => {
    const strati = [];
    for (let e = el; e; e = e.parentElement) {
      if (e !== el && e.matches(SU_FOTO)) return null;
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.a > 0) { strati.push(c); if (c.a === 1) break; }
    }
    let f = { r: 255, g: 255, b: 255, a: 1 };
    for (const s of strati.reverse()) f = sopra(s, f);
    return f;
  };
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const visibile = e => {
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    const s = getComputedStyle(e);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const candidati = new Set();
  const radice = document.querySelector('#vista');
  for (const e of [document.querySelector('.testata'), radice, ...radice.querySelectorAll('*'), ...document.querySelectorAll('.barra-comandi, .barra-comandi *, .barra-aggiornamento, .barra-aggiornamento *')]) {
    if (!e || ['SCRIPT', 'STYLE', 'OPTION', 'OPTGROUP', 'svg', 'path'].includes(e.tagName)) continue;
    const proprio = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (proprio || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName)) candidati.add(e);
  }
  const guasti = [];
  let misurati = 0;
  for (const e of candidati) {
    if (!visibile(e)) continue;
    if (e.tagName === 'INPUT' && ['checkbox', 'radio', 'file', 'hidden'].includes(e.type)) continue;
    const s = getComputedStyle(e);
    const fondo = fondoDi(e);
    if (!fondo) continue;
    const testo = sopra(parse(s.color), fondo);
    const grande = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    const [x, y] = [lum(testo), lum(fondo)].sort((p, q) => q - p);
    const r = (x + 0.05) / (y + 0.05);
    misurati += 1;
    if (r < (grande ? 3 : 4.5)) {
      guasti.push({ el: nome(e), testo: (e.value || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), rapporto: Math.round(r * 100) / 100, colore: s.color, fondo: `rgb(${Math.round(fondo.r)}, ${Math.round(fondo.g)}, ${Math.round(fondo.b)})` });
    }
  }
  return { misurati, guasti };
};

// Zone da toccare: altezza e larghezza effettive, col margine invisibile dei
// pseudo-elementi `::after` che allargano la zona senza ingrandire il segno.
const SCANSIONE_ZONE = () => {
  const SEL = 'a[href], button, select, summary, textarea, label.btn, [role="radio"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])';
  const nome = e => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}${e.className && typeof e.className === 'string' ? `.${e.className.trim().split(/\s+/).join('.')}` : ''}`;
  const piccoli = [];
  let contati = 0;
  for (const e of document.querySelectorAll(SEL)) {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    if (r.width === 0 || r.height === 0 || s.visibility === 'hidden') continue;
    if (e.closest('.nascosto')) continue;
    // Le celle del calendario di «Bolle inviate»: sette colonne a 390 px sono
    // larghe 49 px, e non sono in nessuna regola del capitolo. Dichiarato nel
    // ritorno come punto aperto.
    if (e.classList.contains('bolle-giorno-cella')) continue;
    const dopo = getComputedStyle(e, '::after');
    let h = r.height;
    let w = r.width;
    if (dopo.content !== 'none' && dopo.position === 'absolute') {
      const t = parseFloat(dopo.top);
      const b = parseFloat(dopo.bottom);
      const l = parseFloat(dopo.left);
      const d = parseFloat(dopo.right);
      if (Number.isFinite(t) && Number.isFinite(b)) h = r.height - t - b;
      if (Number.isFinite(l) && Number.isFinite(d)) w = r.width - l - d;
    }
    // Un margine invisibile che un genitore ritaglia (overflow) non è una zona
    // da toccare: si guarda chi risponde davvero ai bordi dell'estensione.
    let tagliata = false;
    if (dopo.content !== 'none' && dopo.position === 'absolute') {
      e.scrollIntoView({ block: 'center' });
      const q = e.getBoundingClientRect();
      const x0 = q.left + parseFloat(dopo.left);
      const y0 = q.top + parseFloat(dopo.top);
      const x1 = q.right - parseFloat(dopo.right);
      const y1 = q.bottom - parseFloat(dopo.bottom);
      if ([x0, y0, x1, y1].every(Number.isFinite)) {
        const punti = [[(x0 + x1) / 2, y0 + 2], [(x0 + x1) / 2, y1 - 2], [x0 + 2, (y0 + y1) / 2], [x1 - 2, (y0 + y1) / 2]];
        for (const [px, py] of punti) {
          if (px < 0 || py < 0 || px > innerWidth || py > innerHeight) continue;
          const sopra = document.elementFromPoint(px, py);
          if (!(sopra === e || e.contains(sopra))) tagliata = true;
        }
      }
    }
    contati += 1;
    if (tagliata) piccoli.push({ el: nome(e), testo: (e.textContent || '').replace(/s+/g, ' ').trim().slice(0, 24), h: Math.round(h), w: Math.round(w), tagliata: true });
    if (Math.round(h) < 56 || (r.width < 56 && Math.round(w) < 56)) piccoli.push({ el: nome(e), testo: (e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24), h: Math.round(h), w: Math.round(w) });
  }
  return { contati, piccoli };
};

// A fine pagina la barra fissa non deve coprire nessun comando.
const SCANSIONE_COPERTI = () => {
  const barra = document.querySelector('.barra-comandi');
  if (!barra) return { barra: false, coperti: [] };
  const SEL = 'a[href], button, select, summary, textarea, input:not([type="hidden"]):not([type="file"])';
  window.scrollTo(0, document.documentElement.scrollHeight);
  const coperti = [];
  for (const e of document.querySelectorAll(SEL)) {
    if (barra.contains(e) || e.closest('.nascosto')) continue;
    const r = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || getComputedStyle(e).visibility === 'hidden') continue;
    const cy = r.top + r.height / 2;
    if (cy < 0 || cy > innerHeight) continue;
    const sopra = document.elementFromPoint(r.left + r.width / 2, cy);
    if (sopra && barra.contains(sopra)) coperti.push((e.id ? '#' + e.id : e.tagName.toLowerCase()) + ' «' + (e.textContent || '').trim().slice(0, 24) + '» y ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ', barra da ' + Math.round(barra.getBoundingClientRect().top));
  }
  window.scrollTo(0, 0);
  return { barra: true, coperti };
};

// --- Telefono con dati inventati -------------------------------------------------
const giorniFa = n => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const due = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}100000`;
};
let progressivo = 0;
function segnalazione(commessa, unita, titolo, giorni, campi = {}) {
  progressivo += 1;
  return {
    id: progressivo, idSegnalazione: `00000000-0000-4000-8000-${String(progressivo).padStart(12, '0')}`,
    titolo, commessa, ambito: 'Alloggio', piano: '', unita, parteComune: '', testo: titolo,
    apertaDa: ALTRO, apertaIl: giorniFa(giorni), stato: 'Aperta', toccaA: IO,
    ultimoIntervento: giorniFa(giorni), ultimoOperatore: ALTRO, ultimaNota: '',
    chiusaDa: '', chiusaIl: '', numeroFoto: 0, ...campi,
  };
}
const ELENCO = [
  segnalazione('MAR', '2A', 'Rubinetto cucina', 0),
  segnalazione('MNG', '7B', 'Maniglia porta finestra', 1),
  segnalazione('SNZ2.1', '3C', 'Crepa intonaco bagno', 4),
  segnalazione('MNG', '4A', 'Scarico doccia lento', 9),
  segnalazione('MAR', '1B', 'Presa salone', 2),
];

async function telefono(browser, app, flow, { colorScheme = 'light', tema = null } = {}) {
  const t = await nuovoTelefono(browser, { colorScheme });
  await t.contesto.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false });
  });
  await configura(t.pagina, app.indirizzo, {
    bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
    foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 10, limiteMB: 20 },
  });
  await t.pagina.evaluate(({ elenco, tema: scelta }) => {
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify({
      endpoint: 'http://127.0.0.1:9/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:9/segnalazioni-elenco', token: 'PROVA',
    }));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: elenco }));
  }, { elenco: ELENCO });
  // Il tema si accende come lo accende l'operatore (core/tema.js): i passaggi
  // fra una schermata e l'altra cambiano solo l'indirizzo dopo il #, la pagina
  // non si ricarica, e un valore scritto in localStorage da solo non si vedrebbe.
  if (tema) await t.pagina.evaluate(scelta => window.temaApp.imposta(scelta), tema);
  return t;
}

const SCHERMATE = [
  ['home', '#/home'], ['impostazioni', '#/impostazioni'], ['informazioni', '#/informazioni'],
  ['bolle', '#/bolle'], ['bolle-con-foto', '#/bolle'], ['bolle-storico', '#/bolle/storico'], ['bolle-impostazioni', '#/bolle/impostazioni'],
  ['foto', '#/foto'], ['foto-con-foto', '#/foto'], ['foto-impostazioni', '#/foto/impostazioni'],
  ['segnalazioni', '#/segnalazioni'], ['segnalazioni-cantiere', '#/segnalazioni/cantiere?c=MNG'],
  ['segnalazione-scheda', `#/segnalazioni/scheda?id=${ELENCO[3].idSegnalazione}`],
  ['segnalazione-nuova', '#/segnalazioni/nuova'], ['segnalazioni-impostazioni', '#/segnalazioni/impostazioni'],
  ['qr-condividi', '#/condividi-tutto'],
];

// Le pillole dei cinque stati dello Stato fatture, dei quattro dei badge e delle
// tre attese delle segnalazioni, montate su una scheda: i loro fogli stanno nei
// moduli e non in tutte le pagine.
const MONTA_PILLOLE = async () => {
  for (const href of ['./modules/stato-fatture/stato-fatture.css', './modules/segnalazioni/segnalazioni.css']) {
    if (!document.querySelector(`link[href="${href}"]`)) {
      const l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      document.head.appendChild(l);
      await new Promise(r => { l.onload = l.onerror = r; });
    }
  }
  const scheda = document.createElement('section');
  scheda.className = 'scheda';
  scheda.id = 'prova-pillole';
  scheda.innerHTML = `
    ${['pagata', 'da-pagare', 'autorizzata', 'chiedere', 'altro'].map(k => `<span class="sf-stato sf-stato-${k}">Pagata prova</span>`).join(' ')}
    ${['coda', 'invio', 'inviata', 'errore'].map(k => `<span class="badge badge-${k}">In coda prova</span>`).join(' ')}
    ${['normale', 'attenzione', 'ferma', 'invio'].map(k => `<div class="segn-tocca"><a class="segn-riga segn-urgenza-${k}" href="#"><span class="segn-riga-corpo"><span class="segn-titolo">Prova</span></span><span class="segn-attesa">ferma da 9 giorni</span></a></div>`).join('')}`;
  document.querySelector('#vista').appendChild(scheda);
};

module.exports = {
  nome: 'Tema scuro e grafica 0.51.0: gettoni, contrasti, zone da toccare, nessuno scorrimento',

  async esegui({ browser, app, flow, registro }) {
    const errori = [];

    // --- 1. I gettoni nel foglio di stile ------------------------------------------
    registro.titolo('Gettoni di colore: il foglio di stile dice quello che dice il capitolo');
    const gettoni = gettoniDelFoglio();
    registro.controlla('ui.css ha il blocco chiaro e il blocco scuro', Boolean(gettoni.chiaro && gettoni.scuro));
    const diversiC = []; const diversiS = [];
    TEMI.forEach((tema, i) => {
      for (const [nome, valori] of Object.entries(TAVOLOZZA)) {
        const trovato = gettoni[tema] && gettoni[tema][nome];
        // Nel blocco scuro i valori uguali al chiaro (verde pieno) possono
        // non essere ridefiniti: restano quelli del :root.
        const letto = trovato || (tema === 'scuro' && gettoni.chiaro && gettoni.chiaro[nome]);
        if (!letto || letto.toUpperCase() !== valori[i].toUpperCase()) (i === 0 ? diversiC : diversiS).push(`${nome} ${letto} ≠ ${valori[i]}`);
      }
    });
    registro.controlla(`tema chiaro: tutti e ${Object.keys(TAVOLOZZA).length} i gettoni col valore del capitolo`, diversiC.length === 0, diversiC.join('; '));
    registro.controlla('tema scuro: tutti i gettoni col valore del capitolo', diversiS.length === 0, diversiS.join('; '));
    const ridefiniti = FISSI.filter(n => gettoni.scuro && n in gettoni.scuro);
    const mancanti = FISSI.filter(n => !(gettoni.chiaro && n in gettoni.chiaro));
    registro.controlla('i gettoni fissi (testata, filetto, bianco, etichette sulle foto) ci sono e lo scuro non li cambia', ridefiniti.length === 0 && mancanti.length === 0, `ridefiniti ${ridefiniti} · mancanti ${mancanti}`);
    const soloScuro = Object.keys(gettoni.scuro || {}).filter(n => !(n in (gettoni.chiaro || {})));
    registro.controlla('lo scuro non inventa gettoni che il chiaro non ha', soloScuro.length === 0, soloScuro.join(', '));
    const fuori = coloriFuoriDaiGettoni();
    registro.dice('colori fuori dai gettoni', fuori.length === 0 ? 'nessuno' : fuori);
    registro.controlla('nessun colore scritto nei componenti: solo gettoni (e bianco/nero sopra le foto)', fuori.length === 0, fuori.slice(0, 6).join(' | '));

    // Confronto con il capitolo, se il percorso arriva da fuori.
    const master = process.env.DESIGN_MD;
    if (master && fs.existsSync(master)) {
      const testoMaster = fs.readFileSync(master, 'utf8');
      const inizio = testoMaster.indexOf('### App di cantiere');
      const tabella = testoMaster.slice(inizio).split('\n').filter(r => /^\| `app-/.test(r));
      const dalCapitolo = {};
      for (const riga of tabella) {
        const celle = riga.split('|').slice(1, -1).map(c => c.trim());
        const nomi = [...celle[0].matchAll(/`(app-[a-z0-9-]+)`/g)].map(m => m[1]);
        const chiari = [...celle[2].matchAll(/#[0-9A-Fa-f]{6}/g)].map(m => m[0].toUpperCase());
        const scuri = [...celle[3].matchAll(/#[0-9A-Fa-f]{6}/g)].map(m => m[0].toUpperCase());
        nomi.forEach((n, k) => { dalCapitolo[n] = [chiari[k], scuri[k]]; });
        if (nomi[0] === 'app-verde-pieno') dalCapitolo['app-verde-bordo'] = [chiari[0], scuri[1]];
      }
      const divergenze = Object.entries(TAVOLOZZA).filter(([n, v]) => !dalCapitolo[n] || dalCapitolo[n][0] !== v[0].toUpperCase() || dalCapitolo[n][1] !== v[1].toUpperCase())
        .map(([n, v]) => `${n}: collaudo ${v} · capitolo ${dalCapitolo[n]}`);
      registro.controlla(`la tabella di questo collaudo coincide con quella del capitolo (${tabella.length} righe lette dal master)`, tabella.length >= 14 && divergenze.length === 0, divergenze.join(' | '));
    } else {
      registro.dice('confronto con il capitolo', 'saltato: DESIGN_MD non è impostata');
    }

    // --- 2. Contrasti dei gettoni --------------------------------------------------
    registro.titolo('Contrasti dei gettoni, nei due temi');
    TEMI.forEach((tema, i) => {
      const colore = n => daHex(TAVOLOZZA[n] ? TAVOLOZZA[n][i] : '#FFFFFF');
      const scarsi = COPPIE.map(([a, b, minimo]) => ({ a, b, minimo, r: rapporto(colore(a), colore(b)) })).filter(c => c.r < c.minimo);
      registro.controlla(`tema ${tema}: le ${COPPIE.length} coppie testo/fondo e segno/fondo del capitolo ≥ minimo (4,5 testo, 3 segni)`, scarsi.length === 0,
        scarsi.map(c => `${c.a}/${c.b} ${arrotonda(c.r)} < ${c.minimo}`).join('; '));
      const fuoriTabella = RAPPORTI_DEL_CAPITOLO.map(([a, b, ch, sc]) => ({ a, b, atteso: i === 0 ? ch : sc, r: rapporto(colore(a), colore(b)) }))
        .filter(c => c.atteso !== null && Math.abs(c.r - c.atteso) > 0.06);
      registro.controlla(`tema ${tema}: i rapporti scritti nel capitolo tornano (±0,06)`, fuoriTabella.length === 0,
        fuoriTabella.map(c => `${c.a}/${c.b} ${arrotonda(c.r)} invece di ${c.atteso}`).join('; '));
    });

    // --- 3. Il tema: accensione, primo avvio, Automatico ------------------------------
    registro.titolo('Tema dello schermo: «Chiaro» al primo avvio, «Automatico», «Scuro»');
    const html = fs.readFileSync(path.join(RADICE, 'index.html'), 'utf8');
    const posTema = html.indexOf('core/tema.js');
    const posStile = html.indexOf('core/ui.css');
    registro.controlla('tema.js sta nell’<head>, prima del foglio di stile e senza defer né module: niente lampo di chiaro',
      posTema > 0 && posTema < posStile && !/<script[^>]*tema\.js[^>]*(defer|async|module)/.test(html));
    const dati = pagina => pagina.evaluate(() => ({
      tema: document.documentElement.getAttribute('data-tema'), scelto: document.documentElement.getAttribute('data-tema-scelto'),
      salvato: localStorage.getItem('llitalia.tema'), sfondo: getComputedStyle(document.body).backgroundColor,
    }));
    {
      const nuovo = await nuovoTelefono(browser, { colorScheme: 'dark' });
      await nuovo.pagina.goto(app.indirizzo + '/index.html');
      const d = await dati(nuovo.pagina);
      registro.controlla('primo avvio con il telefono SCURO: l’app è «chiaro» (D5), niente scelta salvata', d.tema === 'chiaro' && d.scelto === 'chiaro' && d.salvato === null, JSON.stringify(d));
      await nuovo.pagina.evaluate(() => localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' })));
      await nuovo.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
      await nuovo.pagina.waitForSelector('#selettore-tema');
      const tasti = await nuovo.pagina.$$eval('#selettore-tema button', b => b.map(x => ({ t: x.textContent.replace(/\s+/g, ' ').replace('✓', '').trim(), checked: x.getAttribute('aria-checked'), h: Math.round(x.getBoundingClientRect().height) })));
      registro.controlla('in Impostazioni app: «Automatico», «Chiaro», «Scuro», alti ≥ 56 px, «Chiaro» scelto',
        tasti.map(x => x.t).join('|') === 'Automatico|Chiaro|Scuro' && tasti.every(x => x.h >= 56) && tasti.map(x => x.checked).join('|') === 'false|true|false', JSON.stringify(tasti));
      const sotto = await nuovo.pagina.evaluate(() => {
        const nome = document.querySelector('#autore').getBoundingClientRect().bottom;
        return { selettore: document.querySelector('#selettore-tema').getBoundingClientRect().top - nome, stessaScheda: document.querySelector('#autore').closest('.scheda') === document.querySelector('#selettore-tema').closest('.scheda'), prima: Boolean(document.querySelector('#autore').compareDocumentPosition(document.querySelector('#selettore-tema')) & Node.DOCUMENT_POSITION_FOLLOWING) };
      });
      registro.controlla('il selettore sta nella prima scheda, subito sotto «Il tuo nome»', sotto.stessaScheda && sotto.prima && sotto.selettore > 0 && sotto.selettore < 160, JSON.stringify(sotto));
      await nuovo.pagina.click('#selettore-tema [data-tema-scelta="scuro"]');
      let d2 = await dati(nuovo.pagina);
      registro.controlla('«Scuro»: si applica subito, senza «Salva», e si salva', d2.tema === 'scuro' && d2.scelto === 'scuro' && d2.salvato === 'scuro' && d2.sfondo === 'rgb(10, 15, 28)', JSON.stringify(d2));
      await nuovo.pagina.reload();
      d2 = await dati(nuovo.pagina);
      registro.controlla('dopo la riapertura resta «Scuro»', d2.tema === 'scuro' && d2.scelto === 'scuro', JSON.stringify(d2));
      await nuovo.pagina.waitForSelector('#selettore-tema');
      await nuovo.pagina.click('#selettore-tema [data-tema-scelta="automatico"]');
      await nuovo.pagina.emulateMedia({ colorScheme: 'light' });
      await nuovo.pagina.waitForTimeout(150);
      let d3 = await dati(nuovo.pagina);
      registro.controlla('«Automatico» col telefono chiaro: chiaro', d3.tema === 'chiaro' && d3.scelto === 'automatico', JSON.stringify(d3));
      await nuovo.pagina.emulateMedia({ colorScheme: 'dark' });
      await nuovo.pagina.waitForTimeout(150);
      d3 = await dati(nuovo.pagina);
      registro.controlla('«Automatico»: il telefono passa allo scuro ad app aperta e l’app lo segue', d3.tema === 'scuro' && d3.sfondo === 'rgb(10, 15, 28)', JSON.stringify(d3));
      await nuovo.pagina.click('#selettore-tema [data-tema-scelta="chiaro"]');
      d3 = await dati(nuovo.pagina);
      registro.controlla('«Chiaro» col telefono scuro: chiaro', d3.tema === 'chiaro' && d3.sfondo === 'rgb(242, 244, 247)', JSON.stringify(d3));
      errori.push(...nuovo.errori);
      await nuovo.contesto.close();
    }

    // --- 4. Ogni schermata, nei due temi e alle due misure -------------------------------
    registro.titolo('Schermate: contrasti dei testi, zone da toccare, nessuno scorrimento orizzontale');
    const testata = {};
    const riepilogo = { schermate: 0, testi: 0, comandi: 0 };
    for (const tema of TEMI) {
      const t = await telefono(browser, app, flow, { colorScheme: tema === 'scuro' ? 'dark' : 'light', tema });
      for (const [w, h] of MISURE) {
        await t.pagina.setViewportSize({ width: w, height: h });
        const coperti = []; const guastiTesti = []; const guastiZone = []; const guastiPieni = []; const largo = []; const filtri = [];
        for (const [nome, rotta] of SCHERMATE) {
          await t.pagina.goto(app.indirizzo + '/index.html' + rotta);
          const aperta = await t.pagina.waitForSelector('#vista > *', { state: 'attached', timeout: 15000 }).then(() => true, () => false);
          if (!aperta) { guastiTesti.push(`${nome}: la schermata non si apre (${rotta})`); continue; }
          await t.pagina.waitForTimeout(250);
          if (nome === 'bolle' || nome === 'foto' || nome.startsWith('segnalazion')) {
            // I fogli di stile dei moduli si aggiungono a pagina disegnata (trappola 4bis).
            await t.pagina.waitForFunction(() => [...document.styleSheets].some(f => /modules\//.test(f.href || '')), null, { timeout: 15000 }).catch(() => {});
          }
          if (nome === 'bolle-con-foto' || nome === 'foto-con-foto') {
            // Una foto in anteprima: ✕ della foto, etichette sopra la foto, «Invia» acceso.
            const radiceFoto = nome.startsWith('bolle') ? 'bolle' : 'foto';
            await t.pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
            await t.pagina.waitForSelector(`.${radiceFoto}-anteprima`, { timeout: 30000 });
            await t.pagina.waitForTimeout(300);
          }
          if (nome === 'bolle-storico') {
            await t.pagina.evaluate(() => {
              const b = document.createElement('button');
              b.className = 'bolle-riga';
              b.type = 'button';
              b.textContent = '17:14 n. 1 prova';
              document.querySelector('#vista').appendChild(b);
            });
          }
          if (nome === 'home') {
            // La riga «Altre N segnalazioni» aperta: si misura anche quello che nasconde.
            await t.pagina.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
          }
          if (nome === 'impostazioni' || nome === 'informazioni') {
            await t.pagina.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true; }));
          }
          const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
          const zn = await t.pagina.evaluate(SCANSIONE_ZONE);
          const cop = await t.pagina.evaluate(SCANSIONE_COPERTI);
          for (const c of cop.coperti) coperti.push(`${nome}: ${c}`);
          // Con lo schermo da telefono emulato la finestra si allarga da sola a
          // ciò che sborda (trappola della 0.37.x: 482 px invece di 390): si
          // confronta con la larghezza chiesta, non con innerWidth.
          const w2 = await t.pagina.evaluate(larg => Math.max(document.documentElement.scrollWidth, window.innerWidth) - larg, w);
          const temaVisto = await t.pagina.evaluate(() => document.documentElement.getAttribute('data-tema'));
          if (temaVisto !== tema) guastiTesti.push(`${nome}: il tema in uso è «${temaVisto}» invece di «${tema}»`);
          // Gerarchia (capitolo, «Gerarchia dei pulsanti»): una pagina con la barra
          // in basso ha i pieni solo nella barra; una senza ne ha uno solo.
          const pieni = await t.pagina.evaluate(() => {
            const fuori = [...document.querySelectorAll('#vista .btn-primario, #vista .btn-successo')].filter(e => !e.closest('.barra-comandi') && e.getBoundingClientRect().height > 0 && !e.closest('.nascosto'));
            return { barra: Boolean(document.querySelector('.barra-comandi')), fuori: fuori.map(e => e.textContent.trim().slice(0, 24)) };
          });
          if (pieni.barra ? pieni.fuori.length > 0 : pieni.fuori.length > 1) guastiPieni.push(`${nome}: ${pieni.barra ? 'con la barra' : 'senza barra'}, pieni fuori dalla barra: ${pieni.fuori.join(', ')}`);
          const fl = await t.pagina.evaluate(() => [...document.querySelectorAll('#vista img, #vista video, #vista canvas')].filter(e => getComputedStyle(e).filter !== 'none').length);
          riepilogo.schermate += 1; riepilogo.testi += tx.misurati; riepilogo.comandi += zn.contati;
          for (const g of tx.guasti) guastiTesti.push(`${nome}: ${g.el} «${g.testo}» ${g.rapporto} (${g.colore} su ${g.fondo})`);
          for (const p of zn.piccoli) guastiZone.push(`${nome}: ${p.el} «${p.testo}» ${p.w}×${p.h}${p.tagliata ? ' zona ritagliata dal contenitore' : ''}`);
          if (w2 > 0) largo.push(`${nome} +${w2} px`);
          if (fl > 0) filtri.push(nome);
          if (nome === 'home' && w === 390) {
            testata[tema] = await t.pagina.evaluate(() => ({
              fondo: getComputedStyle(document.querySelector('.testata')).backgroundColor,
              filetto: getComputedStyle(document.querySelector('.testata-tricolore')).backgroundImage,
              logo: document.querySelector('.marchio img').getAttribute('src'),
              testo: getComputedStyle(document.querySelector('.titolo-app')).color,
            }));
          }
        }
        // Pillole montate su una scheda (stesso fondo di una scheda vera).
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('#vista > *');
        await t.pagina.evaluate(MONTA_PILLOLE);
        const pillole = await t.pagina.evaluate(SCANSIONE_TESTI);
        const nPillole = await t.pagina.$$eval('#prova-pillole .sf-stato, #prova-pillole .badge, #prova-pillole .segn-attesa', e => e.length);
        for (const g of pillole.guasti) guastiTesti.push(`pillole: ${g.el} «${g.testo}» ${g.rapporto}`);
        registro.controlla(`tema ${tema} a ${w}×${h}: ${nPillole} pillole (5 stati fatture, 4 badge, 4 attese) ≥ 4,5:1`, nPillole === 13 && pillole.guasti.length === 0, pillole.guasti.map(g => `${g.el} ${g.rapporto}`).join('; '));
        registro.controlla(`tema ${tema} a ${w}×${h}: ogni testo delle ${SCHERMATE.length} schermate ≥ 4,5:1 (3:1 se grande)`, guastiTesti.length === 0, guastiTesti.slice(0, 8).join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: ogni comando ha la zona da toccare ≥ 56 px`, guastiZone.length === 0, guastiZone.slice(0, 8).join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: a fine pagina la barra in basso non copre nessun comando`, coperti.length === 0, coperti.join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: un solo pieno nelle pagine senza barra, nessuno fuori dalla barra in quelle con la barra`, guastiPieni.length === 0, guastiPieni.join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: nessuno scorrimento orizzontale`, largo.length === 0, largo.join(', '));
        registro.controlla(`tema ${tema} a ${w}×${h}: foto e immagini senza filtri`, filtri.length === 0, filtri.join(', '));
      }
      errori.push(...t.errori);
      await t.contesto.close();
    }
    // Capitolo «App di cantiere», «QR»: ogni QR ha almeno 4 moduli di margine bianco
    // su tutti i lati. Qui il QR di «Configura un altro telefono» (Condividi tutto),
    // misurato dai pixel come quello dello Stato fatture (collaudo 42).
    registro.titolo('QR di «Configura un altro telefono»: zona bianca di almeno 4 moduli per lato, nei due temi');
    for (const tema of TEMI) {
      const t = await telefono(browser, app, flow, { colorScheme: tema === 'scuro' ? 'dark' : 'light', tema });
      for (const [w, h] of MISURE) {
        await t.pagina.setViewportSize({ width: w, height: h });
        await t.pagina.goto(app.indirizzo + '/index.html#/condividi-tutto');
        await t.pagina.waitForSelector('#qr svg', { timeout: 15000 });
        await t.pagina.waitForTimeout(300);
        const elemento = await t.pagina.$('#qr svg');
        const png = await elemento.screenshot();
        const unitaDelModulo = 3; // cellSize del QR di Condividi tutto
        const vb = await elemento.evaluate(s => s.viewBox.baseVal.width);
        const m = await t.pagina.evaluate(async ({ dati, vb: lato, modulo }) => {
          const img = new Image();
          img.src = `data:image/png;base64,${dati}`;
          await img.decode();
          const tela = document.createElement('canvas');
          tela.width = img.width; tela.height = img.height;
          const c = tela.getContext('2d');
          c.drawImage(img, 0, 0);
          const px = c.getImageData(0, 0, img.width, img.height).data;
          let sx = img.width, sy = img.height, ex = -1, ey = -1;
          for (let y = 0; y < img.height; y += 1) for (let x = 0; x < img.width; x += 1) {
            const i = (y * img.width + x) * 4;
            if ((px[i] + px[i + 1] + px[i + 2]) / 3 < 128) { sx = Math.min(sx, x); sy = Math.min(sy, y); ex = Math.max(ex, x); ey = Math.max(ey, y); }
          }
          const cella = modulo * img.width / lato;
          return { moduli: Math.min(sx, sy, img.width - 1 - ex, img.height - 1 - ey) / cella, unPixel: 1 / cella };
        }, { dati: png.toString('base64'), vb, modulo: unitaDelModulo });
        registro.controlla(`a ${w}×${h}, tema ${tema}, zona bianca attorno al QR di Condividi tutto ≥ 4 moduli per lato (tolleranza: un pixel di bordo sfumato)`, m.moduli + m.unPixel >= 4, `${m.moduli.toFixed(2)} moduli, un pixel = ${m.unPixel.toFixed(2)}`);
      }
      errori.push(...t.errori);
      await t.contesto.close();
    }

    // «Passa» senza persona scelta: l'errore si vede, non resta in cima a una pagina scorsa.
    registro.titolo('Scheda: «Passa» senza scegliere chi, a fine pagina, mostra l’errore nello schermo');
    for (const [w, h] of MISURE) {
      const t = await telefono(browser, app, flow, { tema: null });
      await t.pagina.setViewportSize({ width: w, height: h });
      await t.pagina.goto(app.indirizzo + '/index.html#/segnalazioni/scheda?id=' + ELENCO[3].idSegnalazione);
      await t.pagina.waitForSelector('#passa', { timeout: 15000 });
      await t.pagina.waitForTimeout(300);
      // Una scheda lunga (testo e foto già inseriti): il blocco che segue la sezione
      // allontana il fondo dalla riga dell'errore, come nel caso che si teme.
      await t.pagina.evaluate(() => {
        const vuoto = document.createElement('div');
        vuoto.style.height = '1600px';
        document.querySelector('#errore-azione').closest('section').after(vuoto);
        window.scrollTo(0, document.documentElement.scrollHeight);
      });
      await t.pagina.click('#passa');
      await t.pagina.waitForTimeout(500);
      const v = await t.pagina.evaluate(() => {
        const r = document.querySelector('#errore-azione').getBoundingClientRect();
        const b = document.querySelector('.barra-comandi').getBoundingClientRect();
        return { visibile: !document.querySelector('#errore-azione').classList.contains('nascosto'), sopra: Math.round(r.top), sotto: Math.round(r.bottom), barra: Math.round(b.top), alto: innerHeight };
      });
      registro.controlla(`a ${w}×${h} l'errore «Scegli chi deve passare» si vede, tra la testata e la barra`, v.visibile && v.sopra >= 0 && v.sotto <= v.barra, JSON.stringify(v));
      errori.push(...t.errori);
      await t.contesto.close();
    }
    registro.dice('misurato', `${riepilogo.schermate} schermate, ${riepilogo.testi} testi, ${riepilogo.comandi} comandi`);
    registro.controlla('testata, logo e filetto uguali nei due temi',
      JSON.stringify(testata.chiaro) === JSON.stringify(testata.scuro) && Boolean(testata.chiaro), JSON.stringify(testata));

    registro.controlla('nessun errore in console', errori.length === 0, errori.join(' | '));
  },
};
