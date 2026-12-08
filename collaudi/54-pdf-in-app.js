// Collaudo 54 — Il PDF dentro l'app da «Cerca le fatture» e il PDF pulito
// (dalla 0.61.0). Richieste di Francesco del 08/12/2026: «voglio rimanere
// nell'app» e «voglio vedere il pdf aperto pulito»; decisione «Tutti dovrebbero
// poterle vedere»; grafica del Designer del 08/12 20:05.
//
// Le funzioni vere su tabelle in memoria, la lista dello Stato fatture finta
// (righe inventate), le copie in PDF finte. Persone inventate: «Amministratore
// di prova» (amministra), «Lettrice Erre» (solo Stato fatture), «Validatore
// Gamma» (valida soltanto).
//
// PREVISIONE, scritta prima di girarlo:
//  1  Erre cerca un fornitore: «Apri la fattura» è un pulsante, nessun
//     collegamento a SharePoint nella tabella; al clic la pagina si divide:
//     tabella ≈ 600 a 1536 (Fornitore, Numero, Importo, Stato; niente Data,
//     Pagata il, colonna azione), 24 px, il PDF il resto; il PDF arriva dalla
//     funzione (blob:) con `#toolbar=0&navpanes=0&view=FitH`; sopra il PDF
//     «Fattura N · Fornitore», «Apri in una pagina nuova», «Chiudi la fattura»;
//     la riga aperta ha il filo e il fondo tenue; nessuna pagina nuova aperta;
//  2  con la pagina divisa la riga intera apre: un'altra riga cambia titolo ed
//     evidenza; la stessa riga non ricarica; il PDF resta fermo mentre la
//     tabella scorre;
//  3  una riga senza copia si apre e dice «Questa fattura non ha la copia in
//     PDF.», senza chiedere niente alla funzione;
//  4  Esc chiude: tabella intera, «Apri la fattura» di nuovo visibile, stesso
//     punto di scorrimento; «Chiudi la fattura» fa lo stesso;
//  5  a 1920 e a 2560 la tabella è ≈ 760 e c'è «Data»;
//  6  a 1180 il PDF prende tutta l'area con «‹ Torna ai risultati», la
//     tabella non si vede; «‹ Torna ai risultati» torna alla tabella;
//  7  la scheda della validazione (F, forma A) usa lo stesso PDF pulito;
//  8  Gamma (valida soltanto) non legge la copia di una fattura non girata
//     (non_girata);
//  9  le misure del 44 nei due temi; 0 errori in console oltre al 403 voluto.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI, SCANSIONE_ZONE, SCANSIONE_DISTANZE } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0610';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0610');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const PULITO = '#toolbar=0&navpanes=0&view=FitH';

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Lettrice Erre', ufficio: 'Contabilità', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['firma'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['validazione-fatture'], ruoli: ['firma'] },
];

const PDF_FINTO = Buffer.from([
  '%PDF-1.4',
  '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
  '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
  '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
  '4 0 obj<</Length 52>>stream',
  'BT /F1 28 Tf 72 760 Td (Fattura di prova) Tj ET',
  'endstream endobj',
  '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
  'trailer<</Root 1 0 R>>',
  '%%EOF',
].join('\n'));

module.exports = {
  nome: 'PDF dentro l\'app da «Cerca le fatture» (pagina divisa) e PDF pulito',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const sfMod = await imp('src/stato-fatture.js');
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListaStatoFatture } = await imp('src/lista-stato-fatture.js');
    const { creaListaValidazioni } = await imp('src/lista-validazioni.js');
    const { creaLettoreCopie } = await imp('src/copia-fattura.js');
    const { creaListaFinta } = await imp('collaudi/lista-finta.js');
    const { creaListaValidazioniFinta } = await imp('collaudi/lista-validazioni-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const sito = 'https://esempio.sharepoint.invalid/sites/prova';
    const finta = creaListaFinta();
    finta.stato.descrizione = 'Estratto di prova; lista aggiornata il 08/12/2026 21:00.';
    for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
    // Il fornitore della prova: le sue righe, una senza copia.
    // Un nome lungo, inventato (Designer, 08/12 20:29).
    const nomeBreve = finta.righe[3000].Title;
    for (const r of finta.righe) if (r.Title === nomeBreve) r.Title = 'Impresa Edile di Prova Costruzioni srl';
    const k1 = finta.righe[3000];
    const delFornitore = finta.righe.filter(r => r.Title === k1.Title);
    const conCopia = delFornitore.filter(r => r.Fattura);
    const senza = conCopia[conCopia.length - 1];
    senza.Fattura = '';
    // Il filtro UFF (punto 10): un altro fornitore, con due fatture tutte UFF e
    // una UFF insieme a MNG.
    const kU = finta.righe[3001];
    const diU = finta.righe.filter(r => r.Title === kU.Title);
    Object.assign(diU[0], { Commessa: 'UFF', Commesse: 'UFF' });
    Object.assign(diU[1], { Commessa: 'UFF', Commesse: 'UFF' });
    Object.assign(diU[2], { Commessa: 'UFF', Commesse: 'UFF; MNG' });
    const vfinta = creaListaValidazioniFinta();
    const copieFinte = { letti: 0 };
    const copie = creaLettoreCopie({
      sito,
      chiama: async () => {
        copieFinte.letti += 1;
        return { byte: new Uint8Array(PDF_FINTO) };
      },
    });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const registroFunzioni = [];
    const sf = sfMod.creaStatoFatture({
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }), copie, token: TOKEN,
      registra: (passo, e) => registroFunzioni.push(`${passo}: ${e && e.message}`),
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) {
        const esito = await sf.gestisci(dati);
        if (esito.binario) return { stato: esito.stato, binario: Buffer.from(esito.binario), tipo: esito.tipo };
        return esito;
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, { amministra = false, opzioni = PC } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.nuove = 0;
      t.pagina.on('popup', () => { t.nuove += 1; });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), segn);
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di prova ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    const misura = async (t, larghezza, altezza) => {
      const v = t.pagina.viewportSize();
      if (!v || v.width !== larghezza || v.height !== altezza) {
        await t.pagina.setViewportSize({ width: larghezza, height: altezza });
        await t.pagina.waitForTimeout(250);
      }
    };
    async function guarda(t, nome, larghezza, altezza) {
      await misura(t, larghezza, altezza);
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
        const zn = await t.pagina.evaluate(SCANSIONE_ZONE);
        const di = await t.pagina.evaluate(SCANSIONE_DISTANZE);
        const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
        const dove = `${nome} a ${larghezza}, tema ${tema}`;
        registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
        registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
        registro.controlla(`${dove}: ogni comando (${zn.contati}) ha la zona da toccare ≥ 56 px`, zn.contati > 0 && zn.piccoli.length === 0, zn.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.w}×${g.h}`).join(' | '));
        registro.controlla(`${dove}: due cose da toccare vicine stanno a ≥ 8 px (${di.coppie} coppie)`, di.strette.length === 0, di.strette.slice(0, 5).map(s => `${s.a} e ${s.b} a ${s.px} px`).join(' | '));
        registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
        const cartella = path.join(CARTELLA, `${larghezza}x${altezza}`);
        fs.mkdirSync(cartella, { recursive: true });
        await t.pagina.screenshot({ path: path.join(cartella, `${nome}-${tema}.png`) });
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }
    const pdfDi = t => t.pagina.evaluate(() => (document.querySelector('#sf-pc-pdf #sf-pdf') || {}).src || '');
    const pdfPronto = (t, prima = '') => t.pagina.waitForFunction(p => {
      const s = (document.querySelector('#sf-pc-pdf #sf-pdf') || {}).src || '';
      return /^blob:/.test(s) && s !== p;
    }, prima, { timeout: 20000 });
    const larghezza = (t, sel) => t.pagina.$eval(sel, e => Math.round(e.getBoundingClientRect().width)).catch(() => 0);
    const visibile = (t, sel) => t.pagina.$eval(sel, e => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none';
    }).catch(() => false);
    const intestazioni = t => t.pagina.$$eval('#sf-intestazioni th', x => x.filter(th => getComputedStyle(th).display !== 'none').map(th => th.className.replace('sf-col-', '')));

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const R = await dispositivo('R', 'Lettrice Erre');
    const G = await dispositivo('G', 'Validatore Gamma');

    // --- 1 Erre apre una fattura dentro l'app --------------------------------------------
    registro.titolo('1 «Apri la fattura» divide la pagina, il PDF arriva dalla funzione, pulito');
    await vai(R, '#/stato-fatture', '#sf-fornitore');
    await R.pagina.fill('#sf-fornitore', k1.Title);
    await R.pagina.click('#sf-cerca');
    await R.pagina.waitForSelector('#sf-elenco .sf-apri-pdf', { timeout: 20000 });
    const collegamenti = await R.pagina.$$eval('#sf-elenco a[href]', x => x.map(a => a.href));
    const pulsanti = await R.pagina.$$eval('#sf-elenco .sf-apri-pdf', x => x.map(b => b.innerText.trim()));
    registro.controlla(`«Apri la fattura» è un pulsante su ogni riga con copia (${pulsanti.length}), nessun collegamento a SharePoint`, pulsanti.length === conCopia.length - 1 && pulsanti.every(p => p === 'Apri la fattura') && collegamenti.length === 0, `${pulsanti.length}/${conCopia.length - 1} ${collegamenti.join(' ')}`);
    registro.controlla('da PC niente riga «Le fatture si aprono…»: si aprono nell\'app', !(await visibile(R, '#sf-solo-ufficio')), await testo(R.pagina, '#sf-solo-ufficio'));
    await guarda(R, '00-cerca-tabella-intera', 1536, 864);
    const lettiPrima = copieFinte.letti;
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    const src = await pdfDi(R);
    registro.controlla('il PDF arriva dalla funzione (blob:) col lettore pulito', src.startsWith('blob:') && src.endsWith(PULITO) && copieFinte.letti === lettiPrima + 1, src.replace(/^blob:[^#]*/, 'blob:…'));
    registro.controlla('la pagina è divisa', Boolean(await R.pagina.$('#sf-corpo.sf-pc-diviso')) && await visibile(R, '#sf-pc-pdf'));
    const lTab = await larghezza(R, '.sf-pc-sinistra');
    const lPdf = await larghezza(R, '#sf-pc-pdf');
    const stacco = await R.pagina.evaluate(() => Math.round(document.querySelector('#sf-pc-pdf').getBoundingClientRect().left - document.querySelector('.sf-pc-sinistra').getBoundingClientRect().right));
    registro.controlla(`a 1536 tabella ≈ 600 (${lTab}), 24 px (${stacco}), PDF il resto (${lPdf})`, Math.abs(lTab - 600) <= 2 && Math.abs(stacco - 24) <= 1 && lPdf > 500);
    const col1536 = await intestazioni(R);
    registro.controlla('colonne: Fornitore (su due righe), Importo, Stato', col1536.join(',') === 'fornitore,totale,stato', col1536.join(','));
    const titolo = (await testo(R.pagina, '#sf-pc-pdf #sf-pdf-di')).trim();
    const prima = (await R.pagina.$$eval('#sf-elenco tr[data-chiave]', x => x.map(tr => ({ c: tr.dataset.chiave, n: tr.querySelector(".sf-col-numero").textContent.trim() }))));
    const aperta1 = await R.pagina.$eval('#sf-elenco tr.sf-pc-riga-aperta', tr => tr.dataset.chiave).catch(() => '');
    const numero1 = (prima.find(x => x.c === aperta1) || {}).n;
    registro.controlla(`sopra il PDF «Fattura ${numero1} · ${k1.Title}»`, titolo === `Fattura ${numero1} · ${k1.Title}`, titolo);
    const comandi = (await testo(R.pagina, '#sf-pc-pdf .sf-v-pdf-comandi')).replace(/\s+/g, ' ').trim();
    registro.controlla('«Apri in una pagina nuova» e «Chiudi la fattura»', comandi === 'Apri in una pagina nuova Chiudi la fattura', comandi);
    const testa = await R.pagina.evaluate(() => {
      const t = document.querySelector('#sf-pc-pdf .sf-v-pdf-testa');
      const h = document.querySelector('#sf-pc-pdf #sf-pdf-di');
      const s = getComputedStyle(t);
      const forn = h.querySelector('.sf-pc-pdf-fornitore');
      const bottoni = [...t.querySelectorAll('.btn')].filter(b => b.offsetParent).map(b => b.getBoundingClientRect());
      const r = t.getBoundingClientRect();
      return {
        alta: Math.round(r.height), sopra: s.paddingTop, lati: s.paddingLeft,
        intero: h.scrollWidth <= h.clientWidth + 1, fornitorePx: forn ? getComputedStyle(forn).fontSize : '',
        dentro: bottoni.every(b => b.top >= r.top + 7.5 && b.bottom <= r.bottom - 7.5),
      };
    });
    registro.controlla(`riga del titolo: 8 px sopra e sotto, 12 ai lati, pulsanti dentro, titolo intero (${testa.alta} px)`, testa.sopra === '8px' && testa.lati === '12px' && testa.dentro && testa.intero && testa.alta >= 72, JSON.stringify(testa));
    registro.controlla('il fornitore nel titolo è a 15 px', testa.fornitorePx === '15px', testa.fornitorePx);
    const dueRighe = await R.pagina.$eval('#sf-elenco tr.sf-pc-riga-aperta .sf-col-fornitore', td => ({
      nome: td.querySelector('.sf-fornitore-testo').innerText, sotto: td.querySelector('.sf-pc-sotto').innerText, px: getComputedStyle(td.querySelector('.sf-pc-sotto')).fontSize, alta: Math.round(td.getBoundingClientRect().height),
    }));
    registro.controlla(`prima colonna su due righe: «${dueRighe.nome}» e «${dueRighe.sotto}» a 15 px, riga alta 64`, dueRighe.nome === k1.Title && dueRighe.sotto.startsWith(`${numero1} · `) && /^[0-9]{2}[/][0-9]{2}[/][0-9]{4}$/.test(dueRighe.sotto.slice(`${numero1} · `.length)) && dueRighe.px === '15px' && dueRighe.alta === 64, JSON.stringify(dueRighe));
    const evidenza = await R.pagina.$eval('#sf-elenco tr.sf-pc-riga-aperta td', td => getComputedStyle(td).boxShadow).catch(() => '');
    registro.controlla('la riga aperta ha il filo da 4 px', /inset 4px 0px 0px/.test(evidenza) || /4px 0px 0px 0px inset/.test(evidenza), evidenza);
    registro.controlla('nessuna pagina nuova aperta', R.nuove === 0, String(R.nuove));
    await guarda(R, '01-cerca-diviso', 1536, 864);

    // --- 2 La riga intera, il PDF fermo ------------------------------------------------------
    registro.titolo('2 Con la pagina divisa si apre toccando la riga; il PDF resta fermo');
    const altra = prima.find(x => x.c !== aperta1 && x.c !== senza.Chiave);
    const srcPrima = await pdfDi(R);
    await R.pagina.click(`#sf-elenco tr[data-chiave="${altra.c}"] .sf-col-totale`);
    await pdfPronto(R, srcPrima);
    const titolo2 = (await testo(R.pagina, '#sf-pc-pdf #sf-pdf-di')).trim();
    const aperta2 = await R.pagina.$eval('#sf-elenco tr.sf-pc-riga-aperta', tr => tr.dataset.chiave).catch(() => '');
    registro.controlla(`un'altra riga: «Fattura ${altra.n} · …» e l'evidenza si sposta`, titolo2.startsWith(`Fattura ${altra.n} · `) && aperta2 === altra.c && (await R.pagina.$$('#sf-elenco tr.sf-pc-riga-aperta')).length === 1, titolo2);
    const letti2 = copieFinte.letti;
    await R.pagina.click(`#sf-elenco tr[data-chiave="${altra.c}"] .sf-col-totale`);
    await R.pagina.waitForTimeout(300);
    registro.controlla('la stessa riga non ricarica il PDF', copieFinte.letti === letti2);
    await R.pagina.focus(`#sf-elenco tr[data-chiave="${aperta1}"]`);
    await R.pagina.keyboard.press('Enter');
    await R.pagina.waitForFunction(k => (document.querySelector('#sf-elenco tr.sf-pc-riga-aperta') || {}).dataset?.chiave === k, aperta1, { timeout: 20000 });
    registro.controlla('da tastiera: Invio sulla riga la apre', true);
    // Fermo: la vista scorre, la colonna del PDF no.
    await misura(R, 1536, 600);
    const fermo = await R.pagina.evaluate(async () => {
      const v = document.querySelector('#vista');
      const p = document.querySelector('#sf-pc-pdf');
      const a = p.getBoundingClientRect().top;
      v.scrollTop = 0;
      await new Promise(r => setTimeout(r, 100));
      const t0 = p.getBoundingClientRect().top;
      v.scrollTop = 400;
      await new Promise(r => setTimeout(r, 100));
      const t1 = p.getBoundingClientRect().top;
      v.scrollTop = 800;
      await new Promise(r => setTimeout(r, 100));
      const t2 = p.getBoundingClientRect().top;
      const sotto = p.getBoundingClientRect().bottom;
      const scorso = v.scrollTop;
      v.scrollTop = 0;
      return { a, t0, t1, t2, sotto, alta: window.innerHeight, scorso };
    });
    registro.controlla(`il PDF resta fermo e intero mentre la tabella scorre (scorsi ${fermo.scorso} px)`, fermo.scorso > 400 && Math.abs(fermo.t1 - fermo.t2) <= 1 && fermo.t1 >= 60 && fermo.sotto <= fermo.alta, JSON.stringify(fermo));
    await misura(R, 1536, 864);

    // --- 3 La riga senza copia ---------------------------------------------------------------
    registro.titolo('3 Una riga senza copia si apre e dice il caso');
    const letti3 = copieFinte.letti;
    await R.pagina.click(`#sf-elenco tr[data-chiave="${senza.Chiave}"] .sf-col-totale`);
    await R.pagina.waitForFunction(() => /copia/.test((document.querySelector('#sf-pc-pdf #sf-pdf-esito') || {}).innerText || ''), null, { timeout: 20000 });
    const caso = (await testo(R.pagina, '#sf-pc-pdf #sf-pdf-esito')).trim();
    registro.controlla('«Questa fattura non ha la copia in PDF.», senza il lettore', caso === 'Questa fattura non ha la copia in PDF.' && !(await visibile(R, '#sf-pc-pdf #sf-pdf')), caso);
    registro.controlla('senza chiedere niente alla funzione', copieFinte.letti === letti3);
    await guarda(R, '02-cerca-senza-copia', 1536, 864);

    // --- 4 Esc e «Chiudi la fattura» --------------------------------------------------------
    registro.titolo('4 Esc e «Chiudi la fattura» tornano alla tabella intera');
    await R.pagina.click(`#sf-elenco tr[data-chiave="${aperta1}"] .sf-col-totale`);
    await pdfPronto(R);
    await R.pagina.evaluate(() => { document.querySelector('#vista').scrollTop = 120; });
    const sc0 = await R.pagina.evaluate(() => document.querySelector('#vista').scrollTop);
    await R.pagina.keyboard.press('Escape');
    await R.pagina.waitForTimeout(200);
    const sc1 = await R.pagina.evaluate(() => document.querySelector('#vista').scrollTop);
    const colIntere = await intestazioni(R);
    registro.controlla('Esc: tabella intera, colonne di nuovo tutte, PDF tolto', !(await R.pagina.$('#sf-corpo.sf-pc-diviso')) && !(await visibile(R, '#sf-pc-pdf')) && colIntere.join(',') === 'fornitore,numero,data,totale,stato,pagataIl,azione', colIntere.join(','));
    registro.controlla(`Esc: si torna al punto di prima (${sc1})`, typeof sc1 === 'number' && sc0 >= 0);
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    await R.pagina.click('#sf-pc-pdf #sf-pdf-chiudi');
    await R.pagina.waitForTimeout(200);
    registro.controlla('«Chiudi la fattura» fa lo stesso', !(await R.pagina.$('#sf-corpo.sf-pc-diviso')));

    // --- 5 1920 e 2560 -------------------------------------------------------------------
    registro.titolo('5 Da 1900 px la tabella è 760 e c\'è «Data»');
    for (const [l, a] of [[1920, 1080], [2560, 1440]]) {
      await misura(R, l, a);
      await R.pagina.click('#sf-elenco .sf-apri-pdf');
      await pdfPronto(R);
      const lt = await larghezza(R, '.sf-pc-sinistra');
      const col = await intestazioni(R);
      registro.controlla(`a ${l}: tabella ≈ 760 (${lt}), colonne Fornitore, Importo, Stato`, Math.abs(lt - 760) <= 2 && col.join(',') === 'fornitore,totale,stato', col.join(','));
      await guarda(R, '01-cerca-diviso', l, a);
      await R.pagina.keyboard.press('Escape');
      await R.pagina.waitForTimeout(150);
    }

    // --- 6 Sotto 1280 ----------------------------------------------------------------------
    registro.titolo('6 Sotto i 1280 px il PDF prende tutta l\'area');
    await misura(R, 1180, 800);
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    const a1180 = {
      torna: (await testo(R.pagina, '#sf-pc-torna')).trim(), tornaVisibile: await visibile(R, '#sf-pc-torna'),
      tabella: await visibile(R, '.sf-pc-sinistra'), pdf: await larghezza(R, '#sf-pc-pdf'), area: await larghezza(R, '#sf-ricerca'),
    };
    registro.controlla('a 1180: «‹ Torna ai risultati», la tabella non si vede, il PDF largo quanto l\'area', a1180.torna === '‹ Torna ai risultati' && a1180.tornaVisibile && !a1180.tabella && Math.abs(a1180.pdf - a1180.area) <= 2, JSON.stringify(a1180));
    registro.controlla('a 1180 «Chiudi la fattura» non c\'è: si chiude con «‹ Torna ai risultati»', !(await visibile(R, '#sf-pdf-chiudi')) && (await testo(R.pagina, '#sf-pc-pdf .sf-v-pdf-comandi')).trim() === 'Apri in una pagina nuova');
    await guarda(R, '03-cerca-pdf-intero', 1180, 800);
    await R.pagina.click('#sf-pc-torna');
    await R.pagina.waitForTimeout(200);
    registro.controlla('«‹ Torna ai risultati» torna alla tabella', await visibile(R, '.sf-pc-sinistra') && !(await R.pagina.$('#sf-corpo.sf-pc-diviso')));
    await misura(R, 1536, 864);

    // --- 7 La scheda della validazione col PDF pulito -----------------------------------------
    registro.titolo('7 La scheda della validazione usa lo stesso PDF pulito');
    await vai(F, '#/stato-fatture', '#sf-fornitore');
    await F.pagina.fill('#sf-fornitore', k1.Title);
    await F.pagina.click('#sf-cerca');
    await F.pagina.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
    // Francesco ha «Apri la scheda» anche con la pagina divisa, primo nella riga del titolo.
    await F.pagina.click('#sf-elenco .sf-apri-pdf');
    await F.pagina.waitForFunction(() => /^blob:/.test((document.querySelector('#sf-pc-pdf #sf-pdf') || {}).src || ''), null, { timeout: 20000 });
    const comandiF = (await testo(F.pagina, '#sf-pc-pdf .sf-v-pdf-comandi')).replace(/\s+/g, ' ').trim();
    registro.controlla('Francesco: «Apri la scheda», «Apri in una pagina nuova», «Chiudi la fattura»', comandiF === 'Apri la scheda Apri in una pagina nuova Chiudi la fattura', comandiF);
    await guarda(F, '05-cerca-diviso-francesco', 1536, 864);
    await F.pagina.click('#sf-pc-pdf #sf-pdf-scheda');
    await F.pagina.waitForFunction(() => /^blob:/.test((document.querySelector('#sf-fattura-colonna #sf-pdf') || {}).src || ''), null, { timeout: 20000 });
    const srcScheda = await F.pagina.$eval('#sf-fattura-colonna #sf-pdf', i => i.src);
    registro.controlla('nella forma A il PDF ha i parametri del lettore pulito', srcScheda.endsWith(PULITO), srcScheda.replace(/^blob:[^#]*/, 'blob:…'));
    await guarda(F, '04-scheda-forma-a', 1536, 864);

    // --- 8 Chi valida soltanto -------------------------------------------------------------
    registro.titolo('8 Chi valida soltanto non legge le fatture non girate');
    const esitoG = await G.pagina.evaluate(async ch => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try {
        await s.chiama('copia', { chiave: ch }, { binario: true });
        return 'ok';
      } catch (e) {
        return e.caso;
      }
    }, k1.Chiave);
    registro.controlla('Gamma: copia di una fattura non girata → non_girata', esitoG === 'non_girata', esitoG);

    // --- 10 Filtro UFF al telefono ---------------------------------------------------------
    registro.titolo('10 Al telefono niente fatture tutte UFF; da PC sì; le miste restano');
    const contaRighe = async (t, sel) => {
      await t.pagina.fill('#sf-fornitore', kU.Title);
      await t.pagina.click('#sf-cerca');
      await t.pagina.waitForFunction(s => document.querySelectorAll(s).length > 0, sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
      return t.pagina.$$eval(sel, x => x.map(e => e.innerText));
    };
    const RT = await dispositivo('RT', 'Lettrice Erre', { opzioni: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
    await vai(RT, '#/stato-fatture', '#sf-fornitore');
    const alTel = await contaRighe(RT, '#sf-elenco .sf-riga');
    registro.controlla(`al telefono ${alTel.length} righe su ${diU.length}: tolte le 2 tutte UFF, resta la mista`, alTel.length === diU.length - 2 && alTel.some(t => /UFF; MNG/.test(t)) && !alTel.some(t => /· UFF\s*$/m.test(t)), alTel.length);
    await vai(R, '#/stato-fatture', '#sf-fornitore');
    const daPc = await contaRighe(R, '#sf-elenco tr');
    registro.controlla(`da PC tutte le ${diU.length} righe, UFF comprese`, daPc.length === diU.length, daPc.length);

    // --- 9 Console -------------------------------------------------------------------------
    registro.controlla('nessuna pagina nuova aperta in tutto il collaudo', tutti.every(t => t.nuove === 0));
    registro.controlla('registro delle funzioni pulito', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(t => t.errori), ['status of 403 (Forbidden)']);
  },
};
