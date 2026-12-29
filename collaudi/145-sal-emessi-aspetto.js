// Collaudo 145 — SAL › Storico › «Emessi» da PC nell'aspetto di riferimento Mercury (scelta di Francesco Lando del
// 28/12/2026; specifica del Designer del 28/12/2026 20:20). Funzioni VERE (identità, accesso, SAL) su liste finte con
// DATI INVENTATI (funzioni/collaudi/liste-sal-finte.js più i SAL aggiunti qui).
//
// PREVISIONE, scritta prima di girarlo sul codice di 2afdd19 (rosso dal punto 1):
//   1  a 1366, 1536 e 1920, sotto le linguette: testi di tre misure (28, 16, 14); oltre al 400 un solo peso (600), sul
//      fornitore e sui titoli di gruppo; nessuna ombra, nessun riquadro dentro un riquadro, nessuno attorno alla
//      tabella; nessun pulsante pieno; sette colonne, nessuno scorrimento di lato; importi con cifre tabulari; nessuna
//      scritta oltre alle parole di prima, ai tre nomi dei totali e a «N SAL»;
//   2  tre riquadri «Importo», «Credito», «Ritenuta»: la somma delle righe mostrate, «N SAL» = i SAL che hanno
//      quell'importo (uno senza credito né ritenuta: si vede «—» in riga e N scende di uno); seguono i filtri; con
//      l'elenco troncato non ci sono;
//   3  riquadri, filtri, righe, intestazione ed etichette di stato nelle misure della specifica; area di lavoro
//      app-scheda, anche in scuro;
//   4  filtri alti 32 col solo mouse e 56 dove si tocca lo schermo;
//   5  telefono e altre viste come prima; nessun errore in console.
//   6  (aggiunto il 29/12/2026) due serie con lo stesso nome e genere diverso, Lavori n. 3 e Noleggio n. 1, stesso
//      fornitore e stesso cantiere: due righe, ognuna col suo numero, il suo genere e i suoi importi; i totali le sommano.
//      Atteso verde senza toccare il codice: una riga per SAL, per chiave.
//   7  (Designer, 29/12/2026 09:23; rosso su 2c22b8a) quando i SAL sommati sono meno dei mostrati «11 di 12 SAL», se no
//      «12 SAL»; fra le linguette e i totali 24 px; a 1366 si va a capo prima di «alle», mai fra «alle» e l'ora.
// Con SCHERMATE=<cartella> salva le tavole (FASE=Prima sul codice di prima: solo 1536 chiaro; poi Dopo: 1536 chiaro e
// scuro, 1920 e 1366 chiaro). Con MISURE=<file> scrive le misure delle altre viste, da confrontare fra due copie.
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-145-emessi';
const pcLargo = (w, h, tocco = false) => ({ viewport: { width: w, height: h }, isMobile: false, hasTouch: tocco });
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
const FASE = process.env.FASE || 'Dopo';
const TIMBRO = process.env.TIMBRO || '';
const LUNGO = 'Impresa di Costruzioni e Ristrutturazioni Edili dei Fratelli Prova e Figli Società Cooperativa';

// I SAL oltre ai tre delle liste finte: [titolo, fornitore, commessa, n, data, importo, credito, ritenuta, altro].
const A = 'A: ufficio@prova.invalid';
const inviato = (quando) => ({ InvioNome: 'Prova srl', InvioA: A, InviatoIl: quando, InviatoA: A, EsitoInvio: 'Inviato' });
const AGGIUNTI = [
  ['202612221000SalProvaLungo1', LUNGO, 'SNZ2.2', 12, '2026-12-22', 128456.78, 122033.94, 6422.84, { PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', ...inviato('2026-12-22T11:00:00Z') }],
  ['202612201000SalProvaDelta1', 'Fornitore Prova Delta', 'MNG', 2, '2026-12-20', 1200.1, 1140.1, 60, { InvioNome: 'Delta Prova srl', InvioA: A, EsitoInvio: 'Errore', MotivoInvio: 'casella non raggiungibile (prova)' }],
  ['202612191000SalProvaEpsilon1', 'Fornitore Prova Epsilon', 'MAR', 1, '2026-12-19', 980.2, 931.19, 49.01, { InvioNome: 'Epsilon Prova srl', InvioA: A, PercorsoPdf: '' }],
  ['202612181000SalProvaZeta1', 'Fornitore Prova Zeta', 'MAR', 4, '2026-12-18', 4300, null, null, { Genere: '', ...inviato('2026-12-18T10:00:00Z') }],
  ['202612171000SalProvaEta1', 'Fornitore Prova Eta', 'SNZ2.2', 3, '2026-12-17', 0.3, 0.29, 0.01, inviato('2026-12-17T10:00:00Z')],
  ['202612161000SalProvaTheta1', 'Fornitore Prova Theta', 'MNG', 5, '2026-12-16', 15230, 14468.5, 761.5, { InvioNome: 'Theta Prova srl', InvioA: A }],
  ['202612151000SalProvaIota1', 'Fornitore Prova Iota', 'SNU', 1, '2026-12-15', 2100.55, 1995.52, 105.03, { PeriodoDa: '2026-11-15T12:00:00Z', PeriodoA: '2026-12-15T12:00:00Z', ...inviato('2026-12-15T10:00:00Z') }],
  ['202612141000SalProvaKappa1', 'Fornitore Prova Kappa', 'MNG', 7, '2026-12-14', 640, 608, 32, inviato('2026-12-14T10:00:00Z')],
  ['202612131000SalProvaLambda1', 'Fornitore Prova Lambda', 'MAR', 2, '2026-12-13', 7800.4, 7410.38, 390.02, inviato('2026-12-13T10:00:00Z')],
  // Due serie omonime («Serie di prova»), stesso fornitore e cantiere: cambiano il genere, il numero e gli importi.
  ['202612121000SalProvaOmega1', 'Fornitore Prova Omega', 'MNG', 3, '2026-12-12', 5000, 4750, 250, inviato('2026-12-12T10:00:00Z')],
  ['202612111000SalProvaOmega2', 'Fornitore Prova Omega', 'MNG', 1, '2026-12-11', 800, 760, 40, { Genere: 'Noleggio', ...inviato('2026-12-11T10:00:00Z') }],
];
function aggiungi(dati) {
  let id = 9000;
  for (const [titolo, fornitore, commessa, n, data, importo, credito, ritenuta, altro] of AGGIUNTI) {
    dati.SalEmessiSalProva.push({
      ID: id++, Title: titolo, Fornitore: fornitore, Commessa: commessa, SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: n,
      DataSal: `${data}T12:00:00Z`, PeriodoDa: '', PeriodoA: '', ImportoSal: importo, Credito: credito, Ritenuta: ritenuta, ChiaveConteggio: '',
      PercorsoPdf: `Archivio/SL/${titolo}.pdf`, EmessoIl: `${data}T15:00:00Z`, UltimoGiro: '2026-12-22T19:00:00Z', ...altro,
    });
  }
}

// --- Misure nella pagina -------------------------------------------------------------------
// Tutto ciò che sta sotto le linguette (#sal-corpo).
function sottoLeLinguette() {
  const radice = document.getElementById('sal-corpo');
  const visibile = el => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.display !== 'none' && s.visibility !== 'hidden';
  };
  const tutti = [...radice.querySelectorAll('*')].filter(el => el.tagName !== 'OPTION' && visibile(el));
  const testi = [];
  const scrivi = (el, t) => {
    const s = getComputedStyle(el);
    const forte = Boolean(el.closest('tr.sal-parte-emessi')) || Boolean(el.closest('tr[data-id] td:first-child a'));
    testi.push({ t, px: s.fontSize, peso: s.fontWeight, forte });
  };
  for (const el of tutti) {
    if (el.tagName === 'SELECT') { scrivi(el, el.options[el.selectedIndex] ? el.options[el.selectedIndex].text : ''); continue; }
    for (const n of el.childNodes) if (n.nodeType === 3 && n.nodeValue.trim()) scrivi(el, n.nodeValue.replace(/\s+/g, ' ').trim());
    for (const q of ['::before', '::after']) {
      const p = getComputedStyle(el, q);
      if (p.content !== 'none' && p.content !== 'normal' && p.content !== '""') testi.push({ t: p.content.replace(/^"|"$/g, ''), px: p.fontSize, peso: p.fontWeight, forte: false });
    }
  }
  const riquadro = el => ['Top', 'Right', 'Bottom', 'Left'].every(l => {
    const s = getComputedStyle(el);
    return parseFloat(s[`border${l}Width`]) > 0 && s[`border${l}Style`] !== 'none';
  });
  const riquadri = tutti.filter(riquadro);
  const annidati = riquadri.filter(el => riquadri.some(o => o !== el && o.contains(el))).map(el => el.className);
  const tabella = radice.querySelector('table');
  const attorno = [];
  for (let n = tabella && tabella.parentElement; n && n !== radice.parentElement; n = n.parentElement) if (riquadro(n)) attorno.push(n.className);
  const ombre = [radice, ...tutti].filter(el => getComputedStyle(el).boxShadow !== 'none').map(el => el.className);
  const prova = v => { const t = document.createElement('span'); t.style.backgroundColor = `var(${v})`; document.body.appendChild(t); const c = getComputedStyle(t).backgroundColor; t.remove(); return c; };
  const azioni = [prova('--app-azione'), prova('--app-verde-pieno'), prova('--app-bordo-azione')];
  const pieni = tutti.filter(el => (el.matches('button, a, .btn') && azioni.includes(getComputedStyle(el).backgroundColor)) || el.matches('.btn-primario, .btn-successo')).map(el => el.className);
  const colonne = tabella ? Math.max(...[...tabella.rows].map(r => [...r.cells].reduce((s, c) => s + (c.matches('[scope="rowgroup"]') ? 0 : 1), 0))) : 0;
  const lati = [...[radice.querySelector('.sal-tabella-scorre'), document.getElementById('vista'), document.documentElement].filter(Boolean)]
    .map(el => el.scrollWidth - el.clientWidth);
  const numeri = [...radice.querySelectorAll('td.sal-num, .sal-emessi-cifra')].filter(visibile)
    .filter(el => !/tabular-nums/.test(getComputedStyle(el).fontVariantNumeric)).length;
  const importi = radice.querySelectorAll('td.sal-num').length;
  return { testi, annidati, attorno, ombre, pieni, colonne, lati, numeri, importi };
}

// Le parole ammesse sotto le linguette (regola 7).
function ammessa(t, dati) {
  if (/^(Fornitore|Cantiere|SAL|Data|Importo|Credito|Ritenuta|Invio|Tutti)$/.test(t)) return true;
  if (/^(Da inviare|Emessi)( · \d+)?$/.test(t) || /^· \d+$/.test(t) || /^(\d+ di )?\d+ SAL$/.test(t)) return true;
  if (/^-?[\d.]+,\d\d\s€$/.test(t) || t === '—' || /^[▲×◷⌄]$/.test(t)) return true;
  if (/^(\d\d\/\d\d\/\d{4}|…)( – (\d\d\/\d\d\/\d{4}|…))?$/.test(t)) return true;
  if (/^(Da inviare|Manca l'indirizzo|Manca il PDF|Non inviato|Inviato il \d\d\/\d\d\/\d{4} alle \d\d:\d\d|Inviato, data non registrata|Parte .+)$/.test(t)) return true;
  // «SAL n. e serie» di prima.
  return /^SAL( n\. \d+)?( · .+)?$/.test(t) || dati.has(t);
}

const centesimi = t => (t === '—' || !t ? null : Math.round(Number(t.replace(/[^\d,-]/g, '').replace(',', '.')) * 100));

module.exports = {
  nome: 'SAL «Emessi» da PC: aspetto di riferimento, totali, tocco e mouse',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const datiSal = finteMod.datiSalInventati();
    aggiungi(datiSal);
    const finte = finteMod.creaListeSalFinte({ dati: datiSal });
    finte.stato.invio = true;
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const acc = creaAccesso({ identita, token: TOKEN });
    let troncato = false;
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/sal')) {
        const r = await sal.gestisci(d, { registra: () => {} });
        if (troncato && d && d.azione === 'emessi' && r.corpo) return { ...r, corpo: { ...r.corpo, troncato: true } };
        return r;
      }
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(250);
    };
    const EMESSI = '#/sal/emessi';
    const RIGHE = '#sal-tabella-emessi tr[data-id]';
    const righe = p => p.$$eval(RIGHE, x => x.map(tr => [...tr.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())));
    const numeriRighe = p => p.$$eval(RIGHE, x => x.map(tr => [...tr.querySelectorAll('td.sal-num')].map(c => c.innerText.trim())));
    const totali = p => p.$$eval('#sal-totali-emessi [data-totale]', x => x.map(b => ({
      nome: b.querySelector('.sal-emessi-nome').innerText.trim(), cifra: b.querySelector('.sal-emessi-cifra').innerText.trim(), quanti: b.querySelector('.sal-emessi-quanti').innerText.trim(),
    })));
    const tornano = async (p, titolo) => {
      const n = await numeriRighe(p);
      const t = await totali(p);
      const attesi = ['Importo', 'Credito', 'Ritenuta'].map((nome, i) => {
        const v = n.map(r => centesimi(r[i])).filter(x => x !== null);
        return { nome, c: v.length ? v.reduce((a, b) => a + b, 0) : null, q: v.length < n.length ? `${v.length} di ${n.length} SAL` : `${v.length} SAL` };
      });
      registro.controlla(`${titolo}: i tre totali sono la somma delle ${n.length} righe mostrate, con «N SAL»`,
        n.length > 0 && t.length === 3 && attesi.every((a, i) => t[i] && t[i].nome === a.nome && centesimi(t[i].cifra) === a.c && t[i].quanti === a.q),
        `${JSON.stringify(t)} attesi ${JSON.stringify(attesi)}`);
    };

    // Le tavole: la finestra si allunga quanto la pagina (la vista scorre dentro di sé).
    const tavola = async (t, w, h, scuro) => {
      const p = t.pagina;
      fs.mkdirSync(process.env.SCHERMATE, { recursive: true });
      await p.evaluate(q => window.temaApp.imposta(q), scuro ? 'scuro' : 'chiaro');
      const alto = await p.evaluate(() => Math.ceil(document.getElementById('vista').scrollHeight + 60));
      await p.setViewportSize({ width: w, height: Math.max(h, alto) });
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(process.env.SCHERMATE, `AppTavolaEmessiMercury${FASE}${w}${scuro ? 'Scuro' : 'Chiaro'}${TIMBRO}Claude.png`) });
      await p.setViewportSize({ width: w, height: h });
      await p.evaluate(() => window.temaApp.imposta('chiaro'));
    };

    const F = await dispositivo('F', pcLargo(1536, 864));
    const f = F.pagina;

    if (process.env.SCHERMATE) {
      await vai(F, EMESSI, RIGHE);
      await tavola(F, 1536, 864, false);
      if (FASE !== 'Prima') {
        await tavola(F, 1536, 864, true);
        for (const [w, h] of [[1920, 1080], [1366, 768]]) {
          await f.setViewportSize({ width: w, height: h });
          await vai(F, EMESSI, RIGHE);
          await tavola(F, w, h, false);
        }
        await f.setViewportSize({ width: 1536, height: 864 });
      }
    }

    // --- 1 Le sette regole, a tre larghezze -----------------------------------------------------
    for (const [w, h] of [[1366, 768], [1536, 864], [1920, 1080]]) {
      registro.titolo(`1 Le sette regole a ${w}`);
      await f.setViewportSize({ width: w, height: h });
      await vai(F, EMESSI, RIGHE);
      const m = await f.evaluate(sottoLeLinguette);
      const valori = new Set();
      for (const r of await righe(f)) r.forEach(c => valori.add(c));
      (await f.$$eval(`${RIGHE} td a, ${RIGHE} td span, ${RIGHE} td div, #sal-corpo option`, x => x.map(e => e.textContent.replace(/\s+/g, ' ').trim()))).forEach(c => valori.add(c));
      const misure = [...new Set(m.testi.map(x => x.px))].sort();
      registro.controlla('1. tre misure di testo: 28, 16, 14', misure.join(' ') === '14px 16px 28px', misure.join(' '));
      const pesi = [...new Set(m.testi.map(x => x.peso))].sort();
      const fuori = m.testi.filter(x => x.peso !== '400' && !x.forte);
      registro.controlla('2. oltre al 400 solo il 600, sul fornitore e sui titoli di gruppo', pesi.join(' ') === '400 600' && fuori.length === 0 && m.testi.filter(x => x.forte).every(x => x.peso === '600' || /^·/.test(x.t)),
        `pesi ${pesi.join(' ')}; fuori posto ${JSON.stringify(fuori.slice(0, 6))}`);
      registro.controlla('3. nessuna ombra, nessun riquadro dentro un riquadro, nessuno attorno alla tabella', m.ombre.length === 0 && m.annidati.length === 0 && m.attorno.length === 0,
        `ombre ${m.ombre.join(',')} annidati ${m.annidati.join(',')} attorno ${m.attorno.join(',')}`);
      registro.controlla('4. nessun pulsante pieno', m.pieni.length === 0, m.pieni.join(','));
      registro.controlla('5. sette colonne, nessuno scorrimento di lato', m.colonne === 7 && m.lati.every(x => x <= 0), `colonne ${m.colonne}, eccedenze ${m.lati.join(',')}`);
      registro.controlla('6. cifre tabulari su tutti gli importi', m.importi >= 36 && m.numeri === 0, `${m.numeri} senza, su ${m.importi} importi`);
      const spazi = await f.evaluate(() => {
        const linguette = document.querySelector('.sal-sotto-schede').getBoundingClientRect();
        const riga = (nodo, i) => { const r = document.createRange(); r.setStart(nodo, i); r.setEnd(nodo, i + 1); return Math.round(r.getBoundingClientRect().top); };
        const inviati = [...document.querySelectorAll('#sal-tabella-emessi .sal-invio-breve')].filter(x => /^Inviato il/.test(x.textContent.trim())).map(x => {
          const t = [...x.childNodes].find(n => n.nodeType === 3 && /alle/.test(n.data));
          const i = t.data.indexOf('alle');
          return { data: riga(t, i - 2), alle: riga(t, i), ora: riga(t, t.data.length - 1), prima: riga(t, 0) };
        });
        return { fra: Math.round(document.querySelector('#sal-totali-emessi').getBoundingClientRect().top - linguette.bottom), inviati };
      });
      registro.controlla('8. fra le linguette e i totali 24 px', spazi.fra === 24, `${spazi.fra}`);
      registro.controlla('9. «alle» e l\'ora stanno insieme, e la data intera sulla riga prima o sulla stessa',
        spazi.inviati.length >= 8 && spazi.inviati.every(x => x.alle === x.ora && x.prima === x.data) && (w !== 1366 || spazi.inviati.some(x => x.alle > x.data)), JSON.stringify(spazi.inviati.slice(0, 4)));
      const estranee = m.testi.map(x => x.t).filter(t => !ammessa(t, valori));
      registro.controlla('7. nessuna scritta nuova oltre ai tre nomi dei totali e a «N SAL»', estranee.length === 0 && m.testi.some(x => /^\d+ SAL$/.test(x.t)), estranee.slice(0, 8).join(' | '));
    }
    await f.setViewportSize({ width: 1536, height: 864 });

    // --- 2 I totali -----------------------------------------------------------------------------
    registro.titolo('2 I totali: somma delle righe, filtri, importo mancante, elenco troncato');
    await vai(F, EMESSI, RIGHE);
    const tutte = await numeriRighe(f);
    registro.controlla('almeno dodici SAL, con un fornitore dal nome lungo, uno da inviare e uno non inviato', tutte.length >= 12
      && (await righe(f)).some(r => r[0].startsWith(LUNGO)) && (await f.$$(`${RIGHE} [data-invio="mai"]`)).length >= 1 && (await f.$$(`${RIGHE} [data-invio="errore"]`)).length === 1, `${tutte.length} righe`);
    await tornano(f, 'tutti');
    const t0 = await totali(f);
    registro.controlla('un SAL senza credito né ritenuta: «—» nella sua riga, e quei due totali dicono «N di M SAL»',
      t0.length === 3 && t0[0].quanti === `${tutte.length} SAL` && t0[1].quanti === `${tutte.length - 1} di ${tutte.length} SAL` && t0[2].quanti === `${tutte.length - 1} di ${tutte.length} SAL` && tutte.some(r => r[1] === '—' && r[2] === '—'), JSON.stringify(t0));
    await f.selectOption('#sal-filtro-fornitore', 'Fornitore Prova Alfa');
    await f.waitForTimeout(200);
    await tornano(f, 'filtro sul fornitore');
    registro.controlla('col filtro il totale dell\'importo cambia', (await totali(f))[0]?.cifra !== t0[0]?.cifra);
    await f.selectOption('#sal-filtro-fornitore', 'Fornitore Prova Omega');
    await f.waitForTimeout(200);
    const omonime = await f.$$eval(RIGHE, x => x.map(tr => [tr.dataset.id, tr.cells[1].innerText, ...[...tr.querySelectorAll('td.sal-num')].map(c => c.innerText)]
      .map(v => v.replace(/\s+/g, ' ').trim()).join(' | ')));
    const attese = [
      '202612121000SalProvaOmega1 | SAL n. 3 · Serie di prova Lavori | 5.000,00 € | 4.750,00 € | 250,00 €',
      '202612111000SalProvaOmega2 | SAL n. 1 · Serie di prova Noleggio | 800,00 € | 760,00 € | 40,00 €',
    ];
    registro.controlla('due serie omonime, Lavori e Noleggio: due righe distinte, ognuna col suo numero, genere e importi',
      omonime.join(' ‖ ') === attese.join(' ‖ '), JSON.stringify(omonime));
    await tornano(f, 'le due serie omonime');
    await f.selectOption('#sal-filtro-fornitore', 'Fornitore Prova Zeta');
    await f.waitForTimeout(200);
    const tz = await totali(f);
    registro.controlla('se a nessuna riga mostrata c\'è l\'importo, il totale è «—» e «0 di 1 SAL», non zero', tz.length === 3 && tz[1].cifra === '—' && tz[1].quanti === '0 di 1 SAL' && tz[0].quanti === '1 SAL', JSON.stringify(tz));
    await f.selectOption('#sal-filtro-cantiere', 'MNG');
    await f.waitForTimeout(200);
    registro.controlla('nessuna riga: nessun totale', (await f.$$(RIGHE)).length === 0 && (await f.$$('#sal-totali-emessi')).length === 0 && (await f.$$('#sal-vuoto')).length === 1);
    await f.selectOption('#sal-filtro-fornitore', '');
    await f.selectOption('#sal-filtro-cantiere', '');
    troncato = true;
    await vai(F, EMESSI, RIGHE);
    registro.controlla('elenco troncato: nessun totale, e la frase di prima in fondo', (await f.$$('#sal-totali-emessi')).length === 0
      && /gli altri non si mostrano/.test(await f.$eval('#sal-corpo', x => x.innerText)));
    troncato = false;

    // --- 3 Le misure -----------------------------------------------------------------------------
    registro.titolo('3 Le misure della specifica, in chiaro e in scuro');
    for (const tema of ['chiaro', 'scuro']) {
      await vai(F, EMESSI, RIGHE);
      await f.evaluate(q => window.temaApp.imposta(q), tema);
      await f.waitForTimeout(250);
      const x = await f.evaluate(() => {
        const prova = (v, q) => { const t = document.createElement('span'); t.style[q] = `var(${v})`; document.body.appendChild(t); const c = getComputedStyle(t)[q]; t.remove(); return c; };
        const col = v => prova(v, 'backgroundColor');
        const cs = (s, q) => { const el = document.querySelector(s); if (!el) return null; const r = getComputedStyle(el, q); const g = el.getBoundingClientRect(); return { h: Math.round(g.height), px: r.fontSize, lh: r.lineHeight, peso: r.fontWeight, colore: r.color, fondo: r.backgroundColor, bordo: `${r.borderTopWidth} ${r.borderTopColor}`, sotto: `${r.borderBottomWidth} ${r.borderBottomColor}`, raggio: r.borderTopLeftRadius, imbottitura: `${r.paddingTop} ${r.paddingRight} ${r.paddingBottom} ${r.paddingLeft}`, allineato: r.textAlign }; };
        const scatole = [...document.querySelectorAll('#sal-totali-emessi [data-totale]')].map(b => b.getBoundingClientRect());
        return {
          gettoni: { scheda: col('--app-scheda'), pagina: col('--app-pagina'), testo: col('--app-testo'), testo2: col('--app-testo-2'), bordoScheda: col('--app-bordo-scheda'), bordoCampo: col('--app-bordo-campo'), divisorio: col('--app-divisorio'), attesaF: col('--app-attesa-fondo'), attesaT: col('--app-attesa-testo'), erroreF: col('--app-errore-fondo'), erroreT: col('--app-errore-testo') },
          tema: document.documentElement.dataset.tema,
          vista: cs('#vista'), box: cs('#sal-totali-emessi [data-totale]'), cifra: cs('.sal-emessi-cifra'), nome: cs('.sal-emessi-nome'), quanti: cs('.sal-emessi-quanti'),
          distanza: scatole.length === 3 ? [Math.round(scatole[1].left - scatole[0].right), Math.round(scatole[2].left - scatole[1].right)] : null,
          filtro: cs('.sal-emessi-pc .sal-filtro'), scelta: cs('.sal-emessi-pc .sal-filtro select'),
          filtriInRiga: [...document.querySelectorAll('.sal-filtro')].map(l => Math.round(l.getBoundingClientRect().top)),
          testa: cs('#sal-tabella-emessi thead th'),
          cella: cs('#sal-tabella-emessi tr[data-id] td'), gruppo: cs('#sal-tabella-emessi tr.sal-parte-emessi th'),
          altezze: [...document.querySelectorAll('#sal-tabella-emessi tr[data-id]')].map(r => Math.round(r.getBoundingClientRect().height)),
          attesa: cs('#sal-tabella-emessi .sal-invio-attesa'), errore: cs('#sal-tabella-emessi .sal-invio-errore'), inviato: cs('#sal-tabella-emessi .sal-invio-ok'),
          spunte: [...document.querySelectorAll('#sal-tabella-emessi [data-invio="inviato"] .sal-invio-segno')].length,
          righeSeconde: [...document.querySelectorAll('#sal-tabella-emessi .sal-emessi-sotto')].filter(s => s.textContent.trim() === '—').length,
          colonne: [...document.querySelectorAll('#sal-tabella-emessi thead th')].map(t => t.innerText.trim()),
          alfa2: (document.querySelector('#sal-tabella-emessi tr[data-id="202611201200SalProvaAlfa2"]') || {}).innerText || '',
          alfa2sotto: [...document.querySelectorAll('#sal-tabella-emessi tr[data-id="202611201200SalProvaAlfa2"] .sal-emessi-sotto')].map(s => s.textContent),
          sottoStile: cs('#sal-tabella-emessi .sal-emessi-sotto'),
        };
      });
      const g = x.gettoni;
      registro.controlla(`${tema}: il tema è quello e l'area di lavoro è app-scheda`, x.tema === tema && x.vista.fondo === g.scheda && g.scheda !== g.pagina, `${x.tema} ${x.vista.fondo}`);
      registro.controlla(`${tema}: riquadri alti uguali, bordo 1 app-bordo-scheda, raggio 14, spazio 20 e 24, distanza 24`,
        x.box && x.box.bordo === `1px ${g.bordoScheda}` && x.box.raggio === '14px' && x.box.imbottitura === '20px 24px 20px 24px' && String(x.distanza) === '24,24', `${JSON.stringify(x.box)} ${x.distanza}`);
      registro.controlla(`${tema}: numero 28/36 in app-testo, nome 16, «N SAL» 14 in app-testo-2`, x.cifra && x.cifra.px === '28px' && x.cifra.lh === '36px' && x.cifra.peso === '400' && x.cifra.colore === g.testo
        && x.nome.px === '16px' && x.nome.colore === g.testo && x.quanti.px === '14px' && x.quanti.colore === g.testo2, JSON.stringify([x.cifra, x.nome, x.quanti]));
      registro.controlla(`${tema}: i due filtri su una riga, alti 32, raggio 8, bordo 1 app-bordo-campo, testo 14`, x.filtro && x.filtro.h === 32 && x.filtro.raggio === '8px'
        && x.filtro.bordo === `1px ${g.bordoCampo}` && x.scelta.px === '14px' && x.filtriInRiga.length === 2 && x.filtriInRiga[0] === x.filtriInRiga[1], JSON.stringify([x.filtro, x.scelta, x.filtriInRiga]));
      registro.controlla(`${tema}: sette colonne, nell'ordine; il SAL di Alfa n. 2 coi dati su due righe`,
        x.colonne.join('|') === 'Fornitore|SAL|Data|Importo|Credito|Ritenuta|Invio' && x.alfa2sotto.join('|') === 'SNZ2.2 - Settimo Torinese|Lavori|01/11/2026 – 15/11/2026'
        && /SAL n\. 2 · Serie di prova/.test(x.alfa2) && /20\/11\/2026/.test(x.alfa2), `${x.colonne.join('|')} / ${x.alfa2sotto.join('|')}`);
      registro.controlla(`${tema}: intestazione 52, 14, peso 400, app-testo-2; seconda riga 14/20 in app-testo-2, mai «—»`,
        x.testa && x.testa.h >= 52 && x.testa.h <= 53 && x.testa.px === '14px' && x.testa.peso === '400' && x.testa.colore === g.testo2
        && x.sottoStile && x.sottoStile.px === '14px' && x.sottoStile.lh === '20px' && x.sottoStile.colore === g.testo2 && x.righeSeconde === 0, JSON.stringify([x.testa, x.sottoStile, x.righeSeconde]));
      registro.controlla(`${tema}: riga 16/24, spazio 10 sopra e sotto, filo 1 app-divisorio, alta circa 66; centrata`,
        x.cella && x.cella.px === '16px' && x.cella.lh === '24px' && /^10px \S+ 10px/.test(x.cella.imbottitura) && x.cella.sotto === `1px ${g.divisorio}` && x.cella.allineato === 'center'
        && x.altezze.filter(h => h >= 64 && h <= 67).length >= 8 && Math.min(...x.altezze) >= 64, `${JSON.stringify(x.cella)} altezze ${x.altezze.join(',')}`);
      registro.controlla(`${tema}: i titoli «Da inviare · N» ed «Emessi · N» a sinistra, semibold`, x.gruppo && x.gruppo.allineato === 'left' && x.gruppo.peso === '600' && x.gruppo.px === '16px', JSON.stringify(x.gruppo));
      const etichetta = (e, fondo, colore) => e && e.h === 24 && e.px === '14px' && e.raggio === '4px' && e.imbottitura === '0px 8px 0px 8px' && e.fondo === fondo && e.colore === colore && e.bordo.startsWith('0px');
      registro.controlla(`${tema}: «▲ …» etichetta alta 24 in attesa, «× Non inviato» in errore`, etichetta(x.attesa, g.attesaF, g.attesaT) && etichetta(x.errore, g.erroreF, g.erroreT), JSON.stringify([x.attesa, x.errore]));
      registro.controlla(`${tema}: mandato senza segno e senza verde, 14 in app-testo-2, senza fondo`, x.inviato && x.spunte === 0 && x.inviato.px === '14px' && x.inviato.colore === g.testo2 && /rgba\(0, 0, 0, 0\)/.test(x.inviato.fondo), `${x.spunte} ${JSON.stringify(x.inviato)}`);
    }
    await f.evaluate(() => window.temaApp.imposta('chiaro'));
    await f.click('#sal-tabella-emessi tr[data-id="202611201200SalProvaAlfa2"] td:nth-child(3)');
    await f.waitForSelector('#sal-meta-emesso', { timeout: 15000 });
    registro.controlla('la riga intera porta alla scheda, che torna sul fondo di prima', (await f.$$('.sal-emessi-pc')).length === 0);

    // --- 4 Tocco e mouse ---------------------------------------------------------------------------
    registro.titolo('4 Filtri: 32 col solo mouse, 56 dove si tocca lo schermo');
    await f.setViewportSize({ width: 1366, height: 768 });
    await vai(F, EMESSI, RIGHE);
    const misuraTocco = p => p.evaluate(() => ({ coarse: matchMedia('(any-pointer: coarse)').matches, alti: [...document.querySelectorAll('.sal-filtro')].map(l => Math.round(l.getBoundingClientRect().height)) }));
    const colMouse = await misuraTocco(f);
    registro.controlla('col mouse: nessun puntatore grosso, filtri alti 32', !colMouse.coarse && String(colMouse.alti) === '32,32', JSON.stringify(colMouse));
    const T = await dispositivo('T', pcLargo(1366, 768, true));
    await vai(T, EMESSI, RIGHE);
    const colTocco = await misuraTocco(T.pagina);
    registro.controlla('col tocco: puntatore grosso, filtri alti 56', colTocco.coarse && String(colTocco.alti) === '56,56', JSON.stringify(colTocco));

    // --- 5 Telefono e altre viste --------------------------------------------------------------------
    registro.titolo('5 Telefono e altre viste');
    const P = await dispositivo('P', TELEFONO);
    await vai(P, EMESSI, '#sal-lista-emessi .sal-voce');
    const tel = await P.pagina.evaluate(() => ({ classe: document.querySelectorAll('.sal-emessi-pc').length, totali: document.querySelectorAll('#sal-totali-emessi').length, filtro: Math.round(document.querySelector('.sal-filtro').getBoundingClientRect().height), scheda: getComputedStyle(document.querySelector('#sal-lista-emessi').closest('section')).borderTopWidth }));
    registro.controlla('al telefono: elenco di prima, niente totali né classe nuova, filtri alti 56', tel.classe === 0 && tel.totali === 0 && tel.filtro === 56 && tel.scheda === '1px', JSON.stringify(tel));
    await f.setViewportSize({ width: 1536, height: 864 });
    await vai(F, '#/sal/storico', '#sal-tabella tbody tr');
    const conteggi = await f.evaluate(() => { const th = document.querySelector('#sal-tabella th'); const s = getComputedStyle(th); return { classe: document.querySelectorAll('.sal-emessi-pc').length, th: `${s.fontSize} ${s.fontWeight}`, filtro: Math.round(document.querySelector('.sal-filtro').getBoundingClientRect().height) }; });
    registro.controlla('«Conteggi» da PC come prima: intestazione 15 semibold, filtri alti 56', conteggi.classe === 0 && conteggi.th === '15px 600' && conteggi.filtro === 56, JSON.stringify(conteggi));

    // Le misure di tutto ciò che non deve cambiare, da confrontare fra due copie.
    if (process.env.MISURE) {
      const dump = () => [...document.querySelectorAll('#vista, #vista *')].map(el => {
        const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
        return [el.tagName, String(el.className), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), s.fontSize, s.fontWeight, s.color, s.backgroundColor, s.borderTopWidth, s.borderTopColor, s.paddingTop, s.paddingLeft].join(' ');
      });
      const fuori = {};
      const scheda = `#/sal/scheda?chiave=${encodeURIComponent(finteMod.CHIAVE_A)}`;
      const emesso = '#/sal/emesso?id=202611201200SalProvaAlfa2';
      for (const [nome, t, hash, sel] of [
        ['telEmessi', P, EMESSI, '#sal-lista-emessi .sal-voce'], ['telConteggi', P, '#/sal/storico', '.sal-voce'], ['telDaFare', P, '#/sal', '#sal-da-fare'], ['telEmesso', P, emesso, '#sal-meta-emesso'],
        ['pcDaFare', F, '#/sal', '#sal-da-fare'], ['pcConteggi', F, '#/sal/storico', '#sal-tabella'], ['pcRighe', F, '#/sal/sospese', '.sal-voce-sospesa'], ['pcEmesso', F, emesso, '#sal-meta-emesso'], ['pcScheda', F, scheda, '#sal-fascia'],
      ]) {
        await vai(t, hash, sel);
        await t.pagina.waitForTimeout(600);
        fuori[nome] = await t.pagina.evaluate(dump);
      }
      fs.writeFileSync(process.env.MISURE, JSON.stringify(fuori, null, 1));
      registro.dice('misure scritte', `${Object.values(fuori).reduce((s, v) => s + v.length, 0)} elementi in ${Object.keys(fuori).length} viste`);
    }

    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
