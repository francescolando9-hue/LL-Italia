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
const { nuovoTelefono, configura, materiale, scegliFase } = require('./aiuto');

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
  'app-distruttivo': ['#B1020E', '#FF8A91'],
};
// Uguali nei due temi: non si ridefiniscono nel blocco scuro.
const FISSI = ['app-marchio', 'app-filetto-verde', 'app-filetto-rosso', 'app-bianco', 'app-su-foto-attesa',
  'app-su-nero-testo', 'app-su-nero-testo-2', 'app-su-nero-fondo', 'app-su-nero-bordo', 'app-su-nero-azione', 'app-su-nero-ok', 'app-su-nero-errore'];

// Coppie testo/fondo del capitolo, con il minimo richiesto. Il rapporto atteso
// dalla tabella (dove c'è) si controlla a parte, con una tolleranza di 0,05.
const COPPIE = [
  ['app-testo', 'app-scheda', 4.5], ['app-testo', 'app-pagina', 4.5], ['app-testo', 'app-tenue', 4.5],
  ['app-testo-2', 'app-scheda', 4.5], ['app-testo-2', 'app-pagina', 4.5], ['app-testo-2', 'app-tenue', 4.5],
  ['app-bordo-azione', 'app-scheda', 4.5], ['app-bordo-azione', 'app-pagina', 4.5],
  ['app-bordo-azione', 'app-tenue', 4.5], ['app-distruttivo', 'app-scheda', 4.5],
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
  ['app-distruttivo', 'app-scheda', 7.28, 7.10],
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
  'modules/segnalazioni/segnalazioni.css', 'modules/stato-fatture/stato-fatture.css', 'modules/riunione/riunione.css'];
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
// Le scansioni dei testi, delle zone e delle distanze stanno in scansioni.js: le usa anche il collaudo 42 per le pagine dello Stato fatture.
const { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE } = require('./scansioni');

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
    ${['pagata', 'da-pagare', 'autorizzata', 'scaduta', 'scaduta-autorizzata', 'chiedere', 'altro'].map(k => `<span class="sf-stato sf-stato-${k}">${['pagata', 'da-pagare', 'autorizzata', 'scaduta', 'scaduta-autorizzata'].includes(k) ? '<svg class="sf-segno" viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="currentColor"/></svg>' : ''}Pagata prova</span>`).join(' ')}
    ${['coda', 'invio', 'inviata', 'errore'].map(k => `<span class="badge badge-${k}">In coda prova</span>`).join(' ')}
    ${['normale', 'attenzione', 'ferma', 'invio'].map(k => `<div class="segn-tocca"><a class="segn-riga segn-urgenza-${k}" href="#"><span class="segn-riga-dati"><span class="segn-riga-corpo"><span class="segn-titolo">Un titolo abbastanza lungo da occupare la riga</span><span class="segn-meta tenue">alloggio 7B · Paolo Sanzarello</span></span><span class="segn-attesa">ferma da 9 giorni</span></span><span class="segn-freccia" aria-hidden="true">›</span></a></div>`).join('')}`;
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
      // La voce scelta non è un pieno (fondo tenue, bordo d'azione) e ogni nome,
      // «Automatico» compreso, entra nel suo tasto insieme alla ✓, a 390 e a 360.
      for (const [w, h] of MISURE) {
        await nuovo.pagina.setViewportSize({ width: w, height: h });
        const voci = await nuovo.pagina.evaluate(() => {
          const sonda = document.createElement('div');
          document.body.appendChild(sonda);
          const fuori = [];
          for (const v of ['automatico', 'chiaro', 'scuro']) {
            document.querySelector(`[data-tema-scelta="${v}"]`).click();
            sonda.style.cssText = 'background: var(--app-tenue); border: 2px solid var(--app-bordo-azione)';
            const att = getComputedStyle(sonda);
            const b = document.querySelector(`[data-tema-scelta="${v}"]`);
            const s = getComputedStyle(b);
            const intervallo = document.createRange();
            intervallo.selectNodeContents(b);
            const dentro = intervallo.getBoundingClientRect();
            const tasto = b.getBoundingClientRect();
            fuori.push({
              v, scelto: b.getAttribute('aria-checked') === 'true', tenue: s.backgroundColor === att.backgroundColor, bordo: s.borderTopColor === att.borderTopColor,
              entra: dentro.left >= tasto.left + 1 && dentro.right <= tasto.right - 1 && b.scrollWidth <= b.clientWidth, h: Math.round(tasto.height),
            });
          }
          sonda.remove();
          return fuori;
        });
        registro.controlla(`a ${w}×${h} la voce scelta del tema è tenue col bordo d'azione, non piena, e il nome entra nel tasto con la ✓ (${voci.length} voci provate)`,
          voci.length === 3 && voci.every(x => x.scelto && x.tenue && x.bordo && x.entra && x.h >= 56), JSON.stringify(voci.filter(x => !(x.scelto && x.tenue && x.bordo && x.entra && x.h >= 56))));
      }
      await nuovo.pagina.setViewportSize({ width: 390, height: 844 });
      await nuovo.pagina.click('#selettore-tema [data-tema-scelta="chiaro"]');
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
        const piccoliTesti = []; const stretti = []; const guastiInvia = []; const guastiTendine = [];
        let nomiVisti = 0; const guastiNomi = [];
        let coppie = 0; let esempi = 0; let celleCalendario = 0; let altezzaCella = []; let inviaVisti = 0;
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
            // Una foto in anteprima, con il cantiere scelto (e per le foto la fase):
            // ✕ della foto, etichette sopra la foto, «Invia» ACCESO.
            const radiceFoto = nome.startsWith('bolle') ? 'bolle' : 'foto';
            await t.pagina.selectOption(radiceFoto === 'bolle' ? '#cantiere' : '#commessa', 'MNG');
            if (radiceFoto === 'foto') await scegliFase(t.pagina, 'Bonifica');
            await t.pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
            await t.pagina.waitForSelector(`.${radiceFoto}-anteprima`, { timeout: 30000 });
            await t.pagina.waitForTimeout(300);
            // Dalla 0.66.7 (4A, Francesco 15/12/2026) con 2 o più bozze in Bolle «Invia»
            // resta spento finché non si risponde «una bolla / 2 bolle»; le bozze del
            // giro di prima restano, quindi al secondo giro le foto sono 2: si risponde.
            if (radiceFoto === 'bolle' && await t.pagina.$('[data-scelta="una"]')) {
              await t.pagina.click('[data-scelta="una"]');
              await t.pagina.waitForTimeout(200);
            }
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
          const di = await t.pagina.evaluate(SCANSIONE_DISTANZE);
          for (const p of tx.piccoli) piccoliTesti.push(`${nome}: ${p.el} «${p.testo}» ${p.px} px`);
          for (const s of di.strette) stretti.push(`${nome}: ${s.a} e ${s.b} a ${s.px} px`);
          coppie += di.coppie; esempi += tx.esempi;
          if (nome === 'bolle-storico') {
            const celle = zn.tutti.filter(c => /bolle-giorno-cella/.test(c.el));
            celleCalendario += celle.length;
            altezzaCella = celle.filter(c => c.h !== 56).map(c => `${c.testo}: ${c.w}×${c.h}`);
          }
          if (nome === 'bolle-con-foto' || nome === 'foto-con-foto') {
            // «Invia» ACCESO: verde pieno con la scritta bianca, ≥ 5,4:1 (il 5,01:1 della
            // pagina senza cantiere è lo SPENTO, e va bene così).
            const inv = await t.pagina.evaluate(() => { const b = document.querySelector('#invia'); const s = getComputedStyle(b); return { spento: b.disabled, fondo: s.backgroundColor, testo: s.color }; });
            const mis = tx.tutti.find(x => /^button#invia/.test(x.el));
            inviaVisti += 1;
            if (inv.spento) guastiInvia.push(`${nome}: «Invia» è ancora spento col cantiere scelto`);
            else if (inv.fondo !== 'rgb(6, 122, 55)' || inv.testo !== 'rgb(255, 255, 255)') guastiInvia.push(`${nome}: «Invia» acceso è ${inv.testo} su ${inv.fondo}, non bianco su verde pieno`);
            else if (!mis || mis.r < 5.4) guastiInvia.push(`${nome}: «Invia» acceso fa ${mis ? mis.r : 'nessuna misura'}:1`);
          }
          if (nome === 'home' || nome === 'segnalazioni' || nome === 'segnalazioni-cantiere') {
            // Il nome della persona non si spezza: «da <nome>» sta su una riga sola (un
            // elemento in linea spezzato su due righe ha due rettangoli).
            const nn = await t.pagina.evaluate(() => [...document.querySelectorAll('.segn-riga .segn-nome')].map(n => ({ v: n.textContent.trim(), righe: n.getClientRects().length, nowrap: getComputedStyle(n).whiteSpace === 'nowrap' })));
            nomiVisti += nn.length;
            for (const x of nn) if (x.righe !== 1 || !x.nowrap) guastiNomi.push(`${nome}: «${x.v}» su ${x.righe} righe${x.nowrap ? '' : ', e può spezzarsi (white-space non nowrap)'}`);
          }
          if (nome === 'informazioni') {
            // Un valore che non entra in metà riga sta sotto il nome, a tutta riga e a sinistra.
            const lunghi = await t.pagina.evaluate(() => [...document.querySelectorAll('#vista .info-elenco dd')].filter(d => d.textContent.trim().length > 14).map(d => {
              const dt = d.previousElementSibling;
              const a = d.getBoundingClientRect();
              const b = dt.getBoundingClientRect();
              return { v: d.textContent.trim().slice(0, 30), sotto: a.top >= b.bottom - 1, asinistra: a.left <= b.left + 1 };
            }));
            registro.dice(`Informazioni a ${w}×${h}, tema ${tema}`, `${lunghi.length} valori lunghi`);
            if (lunghi.length < 2 || lunghi.some(x => !x.sotto || !x.asinistra)) guastiTendine.push(`informazioni: valori lunghi non sotto il nome: ${JSON.stringify(lunghi.filter(x => !x.sotto || !x.asinistra))}`);
          }
          if (nome === 'segnalazione-scheda') {
            // Dalla 0.66.7 (proposta 1A del Designer, 15/12/2026) la storia
            // (`segn-interventi`) è aperta all'ingresso, e «Foto» c'è solo se ci sono
            // foto: sostituisce «To do e Interventi a tendina chiusa» e «dati su tre
            // colonne» della 0.51.1. Il To do resta chiuso; i dati brevi restano su
            // una riga sola. Per leggere il ▾ che ruota, le tendine si chiudono e si
            // aspetta la fine della transizione, poi si rimettono com'erano.
            const aperteAllIngresso = await t.pagina.evaluate(async () => {
              const a = [...document.querySelectorAll('details.scheda')].filter(d => d.open).map(d => d.id);
              document.querySelectorAll('details.scheda').forEach(d => { d.open = false; });
              await new Promise(r => setTimeout(r, 300));
              return a;
            });
            const sc = await t.pagina.evaluate(() => ({
              tendine: [...document.querySelectorAll('details.scheda')].map(d => ({ id: d.id, aperta: d.open })),
              colonne: [...document.querySelectorAll('.segn-dati > div:not(.segn-dati-largo)')].map(d => Math.round(d.getBoundingClientRect().top)),
              dati: [...document.querySelectorAll('.segn-dati dt')].map(e => e.textContent.trim()),
            }));
            // Le tendine hanno il segno ▾ a destra, che ruota da aperte, e restano da 56 px.
            const seg = await t.pagina.evaluate(() => {
              const f = [];
              for (const d of document.querySelectorAll('details.scheda')) {
                if (d.classList.contains('nascosto')) continue;
                const s = d.querySelector('summary');
                const rit = d.open;
                const letti = [];
                for (const aperta of [false, true]) {
                  d.open = aperta;
                  const dopo = getComputedStyle(s, '::after');
                  letti.push({ contenuto: dopo.content, trasformazione: dopo.transform });
                }
                d.open = rit;
                const r = s.getBoundingClientRect();
                f.push({ id: d.id, segno: letti[0].contenuto, ruota: letti[0].trasformazione !== letti[1].trasformazione, h: Math.round(r.height) });
              }
              return f;
            });
            if (seg.length < 1 || seg.some(x => !/▾/.test(x.segno) || !x.ruota || x.h < 56)) guastiTendine.push(`tendine senza ▾ che ruota o sotto 56 px: ${JSON.stringify(seg)}`);
            if (!sc.tendine.some(d => d.id === 'segn-interventi') || aperteAllIngresso.join() !== 'segn-interventi') guastiTendine.push(`tendine: storia aperta, To do chiuso? ${JSON.stringify({ tendine: sc.tendine, aperteAllIngresso })}`);
            if (sc.colonne.length < 2 || sc.colonne.length > 3 || new Set(sc.colonne).size !== 1) guastiTendine.push(`i dati brevi non stanno su una riga: ${JSON.stringify(sc)}`);
            await t.pagina.evaluate(ids => document.querySelectorAll('details.scheda').forEach(d => { d.open = ids.includes(d.id); }), aperteAllIngresso);
          }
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
        // La freccia › delle righe con la pillola: un elemento vero, a destra sulla prima riga.
        const frecce = await t.pagina.evaluate(() => [...document.querySelectorAll('#prova-pillole .segn-riga')].map(riga => {
          const f = riga.querySelector('.segn-freccia');
          const r = riga.getBoundingClientRect();
          const q = f ? f.getBoundingClientRect() : null;
          return { c: riga.className.replace('segn-riga ', ''), vera: Boolean(f), primaRiga: q ? q.top - r.top < 30 : false, adestra: q ? (r.right - parseFloat(getComputedStyle(riga).paddingRight)) - q.right < 12 : false, pseudo: getComputedStyle(riga, '::after').content !== 'none' };
        }));
        registro.controlla(`tema ${tema} a ${w}×${h}: la freccia › è un elemento vero, a destra sulla prima riga (${frecce.length} righe con la pillola)`, frecce.length === 4 && frecce.every(x => x.vera && x.primaRiga && x.adestra && !x.pseudo), JSON.stringify(frecce.filter(x => !(x.vera && x.primaRiga && x.adestra && !x.pseudo))));
        const nPillole = await t.pagina.$$eval('#prova-pillole .sf-stato, #prova-pillole .badge, #prova-pillole .segn-attesa', e => e.length);
        for (const g of pillole.guasti) guastiTesti.push(`pillole: ${g.el} «${g.testo}» ${g.rapporto}`);
        registro.controlla(`tema ${tema} a ${w}×${h}: ${nPillole} pillole (7 stati fatture, 4 badge, 4 attese) ≥ 4,5:1`, nPillole === 15 && pillole.guasti.length === 0, pillole.guasti.map(g => `${g.el} ${g.rapporto}`).join('; '));
        // 0.52.0: il segno degli stati delle fatture (capitolo, *Stati delle
        // fatture*) ha il colore del bordo e almeno 3:1 sul fondo, in tutti e due i temi.
        const segni = await t.pagina.evaluate(() => {
          const rgb = c => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
          const lum = c => {
            const [r, g, b] = rgb(c).map(v => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          };
          const fondo = el => {
            for (let e = el; e; e = e.parentElement) {
              const c = getComputedStyle(e).backgroundColor;
              if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
            }
            return 'rgb(255, 255, 255)';
          };
          return [...document.querySelectorAll('#prova-pillole .sf-segno')].map(s => {
            const p = s.closest('.sf-stato');
            const colore = getComputedStyle(s).color;
            const [a, b] = [lum(colore), lum(fondo(p))].sort((x, y) => y - x);
            return { classe: p.className.replace('sf-stato ', ''), colore, bordo: getComputedStyle(p).borderTopColor, rapporto: Math.round((a + 0.05) / (b + 0.05) * 100) / 100, alto: Math.round(s.getBoundingClientRect().height) };
          });
        });
        registro.controlla(`tema ${tema} a ${w}×${h}: il segno dei 5 stati delle fatture ha il colore del bordo, 14 px, ≥ 3:1 sul fondo`, segni.length === 5 && segni.every(x => x.colore === x.bordo && x.rapporto >= 3 && x.alto === 14), JSON.stringify(segni));
        registro.controlla(`tema ${tema} a ${w}×${h}: ogni testo delle ${SCHERMATE.length} schermate ≥ 4,5:1 (3:1 se grande)`, guastiTesti.length === 0, guastiTesti.slice(0, 8).join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: il nome nelle righe con la pillola non si spezza (${nomiVisti} nomi guardati)`, nomiVisti > 0 && guastiNomi.length === 0, guastiNomi.join(' | ') || 'nessun nome in un .segn-nome');
        registro.controlla(`tema ${tema} a ${w}×${h}: nessun testo sotto i 14 px`, piccoliTesti.length === 0, piccoliTesti.slice(0, 8).join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: due cose da toccare vicine stanno a ≥ 8 px (${coppie} coppie guardate)`, coppie > 0 && stretti.length === 0, stretti.slice(0, 8).join(' | '));
        registro.controlla(`tema ${tema} a ${w}×${h}: il testo d'esempio dei campi (${esempi} campi) ≥ 4,5:1`, esempi > 0, `nessun campo con testo d'esempio guardato`);
        registro.controlla(`tema ${tema} a ${w}×${h}: «Invia» ACCESO col cantiere scelto, in Bolle e in Foto: verde pieno, bianco, ≥ 5,4:1`, inviaVisti === 2 && guastiInvia.length === 0, guastiInvia.join(' | ') || `visti ${inviaVisti}`);
        registro.controlla(`tema ${tema} a ${w}×${h}: le ${celleCalendario} celle del calendario di «Bolle inviate» sono alte 56 px (non escluse)`, celleCalendario >= 28 && altezzaCella.length === 0, altezzaCella.slice(0, 6).join(' | ') || `${celleCalendario} celle`);
        registro.controlla(`tema ${tema} a ${w}×${h}: scheda della segnalazione (dati brevi su una riga, storia aperta e To do a tendina chiusa) e valori lunghi di Informazioni sotto il nome`, guastiTendine.length === 0, guastiTendine.join(' | '));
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
