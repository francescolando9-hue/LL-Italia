// Collaudo 146 — altezza di pulsanti, campi, menu e righe che si aprono da PC, in Giro fatture, SAL, Decisioni e
// Magazzino (decisione di Francesco Lando del 28/12/2026 14:47: «Con il mouse bastano 32; al telefono e sui PC con
// schermo a tocco restano 56»). DATI INVENTATI, funzioni vere su liste finte.
//
// Ogni pagina si apre due volte a 1366×768: col solo mouse (soglia 32) e con lo schermo a tocco (soglia 56; il
// browser risponde a `any-pointer: coarse`). Si misura ciò che prende il dito: il riquadro dell'elemento, o di più
// se un margine che non si vede prende il tocco; per una casella, la sua etichetta.
//
// PREVISIONE, scritta prima di girarlo sul codice di `lavoro-emessi-mercury`: col mouse verde (niente sotto 32),
// salvo ciò che il collaudo scopre; col tocco rosso nei quattro moduli (misure fra 32 e 48 in tabelle, filtri,
// menu a tendina); in testa al Giro fatture due pulsanti affiancati di altezza diversa.
// Con SCHERMATE=<cartella> salva una tavola per modulo e per modo (TIMBRO in coda al nome). Con ELENCO=1 stampa
// tutti gli elementi misurati.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const aiutoGlobale = require('./aiuto');
const { creaPagina } = require('./pagina-giro-fatture');
const { banco } = require('./64-decisioni');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const TOKEN = 'LLI-SEGN-collaudo-146-altezze';
const MODI = [
  { nome: 'mouse', titolo: 'col solo mouse', soglia: 32, hasTouch: false },
  { nome: 'tocco', titolo: 'con lo schermo a tocco', soglia: 56, hasTouch: true },
];
const pc = hasTouch => ({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch });
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'magazzino', 'bolle', 'sal'], ruoli: ['amministra'] }];

// Misura dentro la pagina: ogni cosa che si preme, si compila o si apre nell'area di lavoro.
function misuraAltezze() {
  const radice = document.querySelector('#vista');
  const visibile = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
      if (n.tagName === 'DETAILS' && !n.open && !el.closest('summary')) return false;
    }
    return true;
  };
  const SEL = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"], label';
  const scelti = new Set();
  const nomi = el => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : ''}`;
  for (const el of radice.querySelectorAll('*')) {
    // Righe e riquadri che si aprono: il più esterno col puntatore a mano.
    const mano = getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer';
    if (!mano && !el.matches(SEL)) continue;
    let bersaglio = el;
    if (el.matches('input[type="checkbox"], input[type="radio"]')) bersaglio = el.closest('label') || (el.id && radice.querySelector(`label[for="${el.id}"]`)) || el;
    // Un'etichetta di un campo di testo o di un menu non si preme per sé: conta il campo.
    if (el.tagName === 'LABEL' && !el.querySelector('input[type="checkbox"], input[type="radio"]') && !(el.control && /checkbox|radio/.test(el.control.type))) continue;
    if (!visibile(bersaglio) || bersaglio.disabled) continue;
    scelti.add(bersaglio);
  }
  const esito = [];
  for (const el of scelti) {
    // Un collegamento dentro una riga che si apre, o dentro un testo, non è il bersaglio: lo è la riga; il testo è testo.
    if (el.tagName === 'A' && !el.classList.contains('btn') && getComputedStyle(el).display.startsWith('inline')) {
      const riga = el.closest('tr[data-id], tr[data-sal], tr[data-href], li[data-href]');
      if (riga && riga !== el) { scelti.add(riga); continue; }
      if (getComputedStyle(el).display === 'inline') { esito.push({ chi: nomi(el), testo: el.innerText.trim().slice(0, 30), h: Math.round(el.getBoundingClientRect().height), collegamento: true }); continue; }
    }
  }
  for (const el of scelti) {
    if (el.tagName === 'A' && !el.classList.contains('btn') && getComputedStyle(el).display.startsWith('inline')
      && (getComputedStyle(el).display === 'inline' || el.closest('tr[data-id], tr[data-sal], tr[data-href]'))) continue;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    const r = el.getBoundingClientRect();
    const x = r.left + Math.min(r.width / 2, 24), y = r.top + r.height / 2;
    const suo = q => { const t = document.elementFromPoint(x, q); return !!t && (t === el || el.contains(t)); };
    let su = 0, giu = 0;
    if (suo(y)) { while (su < 40 && suo(y - su - 1)) su += 1; while (giu < 40 && suo(y + giu + 1)) giu += 1; }
    const h = Math.max(Math.round(r.height), su + giu + 1 > r.height + 1.5 ? su + giu + 1 : 0);
    esito.push({ chi: nomi(el), testo: (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 30), h });
  }
  // Pulsanti, campi e menu della stessa riga: stessa altezza.
  const diversi = [];
  const gruppi = new Map();
  for (const el of scelti) {
    if (!el.matches('.btn, select, input:not([type="checkbox"]):not([type="radio"]), .segmenti > a, .segmenti > button')) continue;
    const g = el.closest('.gf-pulsanti, .gruppo-pulsanti, .sal-comandi, .segmenti, .sal-filtri, .mg-filtri, .gf-filtri, .dec-comandi') || el.parentElement;
    (gruppi.get(g) || gruppi.set(g, []).get(g)).push(el);
  }
  for (const [g, lista] of gruppi) {
    for (let i = 0; i < lista.length; i += 1) {
      for (let j = i + 1; j < lista.length; j += 1) {
        const a = lista[i].getBoundingClientRect(), b = lista[j].getBoundingClientRect();
        const stessaRiga = Math.abs((a.top + a.height / 2) - (b.top + b.height / 2)) < Math.min(a.height, b.height) / 2;
        if (stessaRiga && Math.abs(a.height - b.height) > 1.5) diversi.push(`${nomi(g)}: «${(lista[i].innerText || lista[i].tagName).trim().slice(0, 20)}» ${Math.round(a.height)} e «${(lista[j].innerText || lista[j].tagName).trim().slice(0, 20)}» ${Math.round(b.height)}`);
      }
    }
  }
  // La misura scorre per arrivare a ogni elemento: si torna all'inizio, di lato compreso, prima della tavola.
  document.querySelectorAll('#vista, #vista *').forEach(n => { if (n.scrollTop) n.scrollTop = 0; if (n.scrollLeft) n.scrollLeft = 0; });
  window.scrollTo(0, 0);
  return { esito, diversi, coarse: matchMedia('(any-pointer: coarse)').matches };
}

module.exports = {
  nome: 'Altezze da PC in Giro fatture, SAL, Decisioni, Magazzino: 32 col mouse, 56 a tocco',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);

    // Una pagina aperta: quanti elementi, quali sotto la soglia, quali della stessa riga sono diversi.
    const misura = async (p, titolo, modo, minimo = 1) => {
      const x = await p.evaluate(misuraAltezze);
      const veri = x.esito.filter(e => !e.collegamento);
      const sotto = veri.filter(e => e.h < modo.soglia);
      const conta = new Map();
      for (const e of sotto) { const k = `${e.chi} ${e.h}`; conta.set(k, { n: (conta.get(k)?.n || 0) + 1, testo: e.testo }); }
      const collegamenti = x.esito.filter(e => e.collegamento);
      if (process.env.ELENCO) registro.dice(`${titolo} ${modo.nome}`, veri.map(e => `${e.chi}=${e.h}`).join(' · '));
      if (collegamenti.length) registro.dice(`${titolo}: collegamenti di testo, non contati`, collegamenti.map(e => `«${e.testo}» ${e.h}`).join(' · '));
      registro.controlla(`${titolo}: ${veri.length} elementi, nessuno sotto ${modo.soglia}`, x.coarse === modo.hasTouch && veri.length >= minimo && sotto.length === 0,
        `coarse ${x.coarse}; ${sotto.length} sotto: ${[...conta].map(([k, v]) => `${k} ×${v.n} «${v.testo}»`).join(' | ')}`);
      registro.controlla(`${titolo}: sulla stessa riga stessa altezza`, x.diversi.length === 0, [...new Set(x.diversi)].slice(0, 6).join(' | '));
    };
    // La tavola: la pagina intera a 1366 (la shell scorre dentro, quindi si allunga la finestra).
    const tavola = async (p, modulo, modo) => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      const alto = await p.evaluate(() => { const v = document.querySelector('#vista'); return Math.ceil(Math.max(v.scrollHeight + v.getBoundingClientRect().top, document.documentElement.scrollHeight)) + 4; });
      await p.setViewportSize({ width: 1366, height: Math.min(2400, Math.max(768, alto)) });
      await p.waitForTimeout(350);
      await p.screenshot({ path: path.join(SCHERMATE, `AppTavolaPulsantiPc${modulo}${modo.nome === 'mouse' ? 'Mouse' : 'Tocco'}1366Chiaro${TIMBRO}Claude.png`) });
      await p.setViewportSize({ width: 1366, height: 768 });
      await p.waitForTimeout(200);
    };

    // --- SAL e Magazzino: un banco solo -------------------------------------------------------
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const { creaDatabaseCorrezioni } = await imp('src/correzioni-sal.js');
    const { creaListeMagazzino } = await imp('src/liste-magazzino.js');
    const { creaMagazzino } = await imp('src/magazzino.js');
    const salFinte = await imp('collaudi/liste-sal-finte.js');
    const magFinte = await imp('collaudi/liste-magazzino-finte.js');
    const dbMod = await imp('collaudi/database-sal-finto.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const finteSal = salFinte.creaListeSalFinte({ dati: salFinte.datiSalInventati() });
    finteSal.stato.pagamento = true;
    const { CHIAVE_A } = salFinte;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const liste = creaListeSal({ sito, chiama: finteSal.chiama, decisioniImporto: true });
    const spenta = creaSal({ identita, liste, token: TOKEN });
    const accesa = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    let sal = spenta;
    const finteMag = magFinte.creaListeMagazzinoFinte({ dati: magFinte.datiInventati() });
    const mag = creaMagazzino({ identita, liste: creaListeMagazzino({ sito, chiama: finteMag.chiama, attendi: async () => {} }), token: TOKEN });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      const log = { registra: () => {} };
      if (url.startsWith('/sal')) return sal.gestisci(d, log);
      if (url.startsWith('/magazzino')) return mag.gestisci(d, log);
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };

    for (const modo of MODI) {
      const t = await nuovoTelefono(browser, pc(modo.hasTouch));
      const f = t.pagina;
      await f.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(f);
      await f.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await f.evaluate(async () => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova altezze', tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      });
      await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
      identita.scorta.add(impronta);
      await f.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      const vai = async (hash, sel) => {
        await f.goto(`${app.indirizzo}/index.html${hash}`);
        await f.reload();
        await f.waitForSelector(sel, { timeout: 20000 });
        await f.waitForTimeout(300);
      };
      const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
      const n = modo.titolo;
      sal = spenta;

      registro.titolo(`SAL, ${n}`);
      await vai('#/sal?filtro=tutti', '#sal-df-tabella');
      await misura(f, '«Da fare»', modo, 4);
      await tavola(f, 'Sal', modo);
      await vai('#/sal/storico', '#sal-tabella tbody tr');
      await misura(f, '«Conteggi»', modo, 4);
      await vai('#/sal/emessi', '#sal-tabella-emessi');
      await misura(f, '«Emessi»', modo, 4);
      const emesso = await f.$eval('#sal-tabella-emessi tr[data-id] a[href]', a => a.getAttribute('href'));
      await vai(emesso, '#sal-meta-emesso');
      await misura(f, 'scheda del SAL emesso', modo, 2);
      await vai('#/sal/sospese', '.sal-vista .segmenti');
      await f.waitForTimeout(600);
      await misura(f, '«Righe del registro»', modo, 4);
      await vai(scheda(CHIAVE_A), '[data-filtro-righe="tutte"]');
      await f.click('[data-filtro-righe="tutte"]');
      await f.waitForSelector('.sal-rt-sommario', { timeout: 5000 });
      await f.click('.sal-rt-sommario');
      await f.waitForTimeout(300);
      await f.evaluate(() => document.querySelectorAll('#vista details').forEach(d => { d.open = true; }));
      await f.waitForTimeout(300);
      await misura(f, 'pagina del conteggio, riga aperta', modo, 6);
      sal = accesa;
      await vai(scheda(CHIAVE_A), '#sal-tabella');
      await misura(f, 'pagina del conteggio, correzioni accese', modo, 6);
      sal = spenta;

      registro.titolo(`Magazzino, ${n}`);
      await vai('#/magazzino/MNG/bolle', '#mg-giorno');
      await f.selectOption('#mg-giorno', 'tutte');
      await f.waitForSelector('.mg-tabella tbody tr', { timeout: 10000 });
      await f.waitForTimeout(300);
      await misura(f, 'bolle', modo, 4);
      await tavola(f, 'Magazzino', modo);
      await vai('#/magazzino/MNG/ordini', '.mg-due .mg-tabella tbody tr');
      await misura(f, 'ordini aperti', modo, 4);
      await vai('#/magazzino/MNG/arrivato', '.mg-tabella tbody tr');
      await misura(f, 'arrivato', modo, 4);
      await vai('#/magazzino/MNG/fornitori', '.mg-pf-blocco');
      await f.evaluate(() => document.querySelectorAll('.mg-pf-blocco').forEach(d => { d.open = true; }));
      await f.waitForTimeout(250);
      await misura(f, 'per fornitore', modo, 4);
      registro.controlla(`SAL e Magazzino, ${n}: nessun errore in console`, t.errori.length === 0, t.errori.slice(0, 3).join(' | '));
      await t.contesto.close();
    }

    // --- Giro fatture -------------------------------------------------------------------------
    const { conPagina } = creaPagina({ browser, registro, porta: aiutoGlobale.PORTA_APP + 68 }); // +68 app, +69 funzioni
    for (const modo of MODI) {
      const finestra = { width: 1366, height: 768, hasTouch: modo.hasTouch };
      const n = modo.titolo;
      registro.titolo(`Giro fatture, ${n}`);
      await conPagina(async ({ p, premi }) => {
        await premi('.gf-riga');
        await p.waitForSelector('.gf-righe', { timeout: 15000 });
        await p.waitForTimeout(400);
        await misura(p, 'elenco e scheda', modo, 8);
        await tavola(p, 'GiroFatture', modo);
        await p.click('#gf-chiudi');
        await p.waitForSelector('.gf-riepilogo', { timeout: 15000 });
        await p.waitForTimeout(300);
        await misura(p, 'riepilogo prima di chiudere', modo, 2);
      }, finestra);
      await conPagina(async ({ p }) => {
        await p.goto(`${p.url().split('#')[0]}#/da-pagare`);
        await p.waitForSelector('.dp-elenco tbody tr', { timeout: 15000 });
        await p.waitForTimeout(400);
        await misura(p, '«Da pagare»', modo, 4);
      }, finestra);
    }

    // --- Decisioni ----------------------------------------------------------------------------
    const dec = await banco({ browser, app, flow, aiuto });
    for (const modo of MODI) {
      registro.titolo(`Decisioni, ${modo.titolo}`);
      const t = await dec.dispositivo(modo.nome, 'Anna Prova', { opzioni: pc(modo.hasTouch) });
      await dec.vai(t, '#/decisioni', '#dec-aperte .dec-riga');
      await misura(t.pagina, 'elenco', modo, 4);
      await dec.vai(t, '#/decisioni/scheda?id=1', '#dec-opzioni');
      await t.pagina.click('.dec-opzione[data-n="0"]').catch(() => {});
      await t.pagina.waitForTimeout(200);
      await misura(t.pagina, 'scheda di una decisione', modo, 4);
      await tavola(t.pagina, 'Decisioni', modo);
      await dec.vai(t, '#/decisioni/storico', '#dec-storico-elenco');
      await misura(t.pagina, 'storico', modo, 2);
      await t.contesto.close();
    }
  },
};
