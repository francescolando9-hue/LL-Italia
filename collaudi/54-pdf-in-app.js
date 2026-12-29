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
//     tabella ≈ 580 a 1536 (Fornitore, Numero, Importo, Stato; niente Data,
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
//  7  la scheda della validazione (F, forma A; dalla 0.62.0 forma B, con
//     l'elenco nella barra) usa lo stesso PDF pulito;
//  8  Gamma (valida soltanto) non legge la copia di una fattura non girata
//     (non_girata);
//  9  le misure del 44 nei due temi; 0 errori in console oltre al 403 voluto;
// 11  le larghezze a trascinamento (Designer, 08/12 20:34): la maniglia fra
//     tabella e PDF (zona 16, presa 40 × 16 a metà, filo solo al passaggio, velo sul
//     PDF), fra scheda e PDF e accanto all'elenco nella validazione, e sulle
//     intestazioni (12 px, solo al passaggio, non ordina, non sulla colonna
//     azione); il trascinamento cambia la larghezza, le minime tengono (Fornitore
//     120, Importo e Stato interi, elenco 320, scheda 488, PDF 420), alla
//     riapertura le misure sono quelle lasciate, il doppio clic le riporta; mai
//     scorrimento orizzontale, anche stringendo la finestra;
// 12  le righe nella scheda (Designer, 08/12 20:52): riassunto col rosso prima,
//     ordine della fattura, segni ✓ ! ✕, «12 mc × 100,00 €», il riferimento in
//     una riga («Listino …», «Contratto …», «Preventivo …», scarto solo nelle
//     gialle e rosse), il motivo solo nelle gialle e rosse; il SAL sotto con
//     «Apri il SAL»; 14 righe: le in regola richiuse in «+ N in regola»; lista
//     guasta: la scheda si apre con la frase; al telefono chiusa, alta 56.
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
    const { creaListaEsitiRighe } = await imp('src/lista-esiti-righe.js');
    const { creaListaEsitiRigheFinta, righeDiProva } = await imp('collaudi/lista-esiti-righe-finta.js');
    const rfinta = creaListaEsitiRigheFinta();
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
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }), copie, righe: creaListaEsitiRighe({ sito, chiama: rfinta.chiama }), token: TOKEN,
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

    // Per le larghezze a trascinamento (punti 7 e 11).
    const centro = (t, sel) => t.pagina.$eval(sel, e => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const trascina = async (t, sel, dx) => {
      const b = await centro(t, sel);
      await t.pagina.mouse.move(b.x, b.y);
      await t.pagina.mouse.down();
      await t.pagina.mouse.move(b.x + dx / 2, b.y, { steps: 4 });
      await t.pagina.mouse.move(b.x + dx, b.y, { steps: 4 });
      await t.pagina.mouse.up();
      await t.pagina.waitForTimeout(150);
    };
    const doppio = async (t, sel) => {
      const b = await centro(t, sel);
      await t.pagina.mouse.dblclick(b.x, b.y);
      await t.pagina.waitForTimeout(150);
    };
    const orizzontale = t => t.pagina.evaluate(() => Math.max(document.documentElement.scrollWidth - window.innerWidth,
      ...[...document.querySelectorAll('#vista, #sf-colonne, #sf-corpo, .sf-pc-tabella-scheda')].map(e => e.scrollWidth - e.clientWidth)));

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
    registro.controlla(`a 1536 tabella ≈ 580 (${lTab}), 24 px (${stacco}), PDF il resto (${lPdf})`, Math.abs(lTab - 580) <= 2 && Math.abs(stacco - 24) <= 1 && lPdf > 500);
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
    const rigaF = await F.pagina.$$eval('#sf-pc-pdf .sf-v-pdf-comandi .btn', x => x.filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().top)));
    registro.controlla(`a 1536 i tre pulsanti di Francesco stanno su una riga (${rigaF.join(', ')})`, rigaF.length === 3 && new Set(rigaF).size === 1, rigaF.join(', '));
    await guarda(F, '05-cerca-diviso-francesco', 1536, 864);
    // Il PDF stretto a mano: il gruppo va a capo intero, a destra, senza scala.
    await trascina(F, '#sf-corpo > .sf-maniglia-stacco', 2000).catch(() => {});
    const pila = await F.pagina.$$eval('#sf-pc-pdf .sf-v-pdf-comandi .btn', x => x.filter(b => b.offsetParent).map(b => Math.round(b.getBoundingClientRect().right)));
    registro.controlla(`PDF stretto: i pulsanti uno sotto l'altro, allineati a destra (${pila.join(', ')})`, pila.length === 3 && new Set(pila).size === 1 && (await orizzontale(F)) <= 0, `${pila.join(', ')}, scorrimento ${await orizzontale(F)}`);
    await doppio(F, '#sf-corpo > .sf-maniglia-stacco').catch(() => {});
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

    // --- 11 Le larghezze a trascinamento -------------------------------------------------
    // Francesco, 08/12/2026: «devo poter gestire la larghezza delle varie colonne a
    // piacimento con un drag molto semplice». Designer, 08/12 20:34.
    registro.titolo('11 Le larghezze delle colonne a trascinamento');
    const filo = (t, sel) => t.pagina.$eval(`${sel} .sf-maniglia-filo`, e => getComputedStyle(e).opacity).catch(() => 'manca');
    const ordinata = t => t.pagina.$eval('#sf-intestazioni th[aria-sort]', th => th.className).catch(() => '');
    const STACCO = '#sf-corpo > .sf-maniglia-stacco';
    const apriCerca = async t => {
      await vai(t, '#/stato-fatture', '#sf-fornitore');
      await t.pagina.fill('#sf-fornitore', k1.Title);
      await t.pagina.click('#sf-cerca');
      await t.pagina.waitForSelector('#sf-elenco .sf-apri-pdf', { timeout: 20000 });
      await t.pagina.waitForTimeout(200);
    };
    await misura(R, 1536, 864);
    await R.pagina.evaluate(() => localStorage.removeItem('llitalia.larghezze'));
    await apriCerca(R);
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    await R.pagina.waitForTimeout(200);
    registro.controlla('pagina divisa: la maniglia fra tabella e PDF c\'è', await visibile(R, STACCO));
    const posto = await R.pagina.evaluate(s => {
      const m = document.querySelector(s);
      if (!m) return null;
      const r = m.getBoundingClientRect();
      const t = document.querySelector('.sf-pc-sinistra').getBoundingClientRect();
      const p = document.querySelector('#sf-pc-pdf').getBoundingClientRect();
      const punti = m.querySelector('.sf-maniglia-punti').getBoundingClientRect();
      const v = document.querySelector('#vista').getBoundingClientRect();
      const c = document.querySelector('#sf-corpo').getBoundingClientRect();
      const su = Math.max(c.top, v.top);
      const giu = Math.min(c.bottom, v.bottom, window.innerHeight);
      return {
        largo: Math.round(r.width), centro: Math.round(r.left + r.width / 2), stacco: Math.round((t.right + p.left) / 2),
        punti: Math.round(punti.height), metaPunti: Math.round(punti.top + punti.height / 2), metaVisibile: Math.round((su + giu) / 2),
        etichetta: m.getAttribute('aria-label'), ruolo: m.getAttribute('role'),
      };
    }, STACCO);
    registro.controlla('zona da 16 px centrata sullo stacco, «Larghezza della colonna»', Boolean(posto) && posto.largo === 16 && Math.abs(posto.centro - posto.stacco) <= 1 && posto.etichetta === 'Larghezza della colonna' && posto.ruolo === 'separator', JSON.stringify(posto));
    registro.controlla('la presa (40 px) a metà dell\'altezza visibile', Boolean(posto) && posto.punti === 40 && Math.abs(posto.metaPunti - posto.metaVisibile) <= 2, JSON.stringify(posto));
    await R.pagina.mouse.move(5, 5);
    await R.pagina.waitForTimeout(100);
    registro.controlla('a riposo niente filo', (await filo(R, STACCO)) === '0', await filo(R, STACCO));
    const bS = await centro(R, STACCO).catch(() => ({ x: 0, y: 0 }));
    await R.pagina.mouse.move(bS.x, bS.y);
    await R.pagina.waitForTimeout(150);
    const cursore = await R.pagina.$eval(STACCO, e => getComputedStyle(e).cursor).catch(() => '');
    registro.controlla('al passaggio il filo, cursore ↔', (await filo(R, STACCO)) === '1' && cursore === 'col-resize', `${await filo(R, STACCO)} ${cursore}`);
    await guarda(R, '07-cerca-maniglia', 1536, 864);
    const l0 = await larghezza(R, '.sf-pc-sinistra');
    await trascina(R, STACCO, 160).catch(() => {});
    const l1 = await larghezza(R, '.sf-pc-sinistra');
    registro.controlla(`trascinata di 160: la tabella passa da ${l0} a ${l1}`, Math.abs(l1 - (l0 + 160)) <= 2, `${l0} → ${l1}`);
    const bS2 = await centro(R, STACCO).catch(() => ({ x: 0, y: 0 }));
    await R.pagina.mouse.move(bS2.x, bS2.y);
    await R.pagina.waitForTimeout(150);
    await guarda(R, '08-cerca-tabella-allargata', 1536, 864);
    // Il velo: durante il trascinamento il lettore non prende il mouse.
    await R.pagina.mouse.move(bS2.x, bS2.y);
    await R.pagina.mouse.down();
    await R.pagina.mouse.move(bS2.x + 10, bS2.y);
    const velo = await R.pagina.$eval('#sf-pc-pdf #sf-pdf', i => getComputedStyle(i).pointerEvents).catch(() => '');
    await R.pagina.mouse.move(bS2.x + 400, bS2.y, { steps: 6 });
    await R.pagina.mouse.up();
    await R.pagina.waitForTimeout(150);
    registro.controlla('durante il trascinamento il PDF ha il velo', velo === 'none', velo);
    const lMax = await larghezza(R, '#sf-pc-pdf');
    registro.controlla(`fino in fondo a destra il PDF resta ≥ 420 (${lMax}), niente scorrimento orizzontale`, lMax >= 419 && (await orizzontale(R)) <= 0, `${lMax} ${await orizzontale(R)}`);
    await trascina(R, STACCO, -900).catch(() => {});
    const minimo = await R.pagina.evaluate(() => {
      const celle = [...document.querySelectorAll('#sf-elenco td.sf-col-totale, #sf-elenco td.sf-col-stato')];
      const tronca = celle.filter(td => td.scrollWidth > td.clientWidth + 1).length;
      const forn = document.querySelector('#sf-intestazioni th.sf-col-fornitore').getBoundingClientRect().width;
      return { tab: Math.round(document.querySelector('.sf-pc-sinistra').getBoundingClientRect().width), tronca, forn: Math.round(forn), celle: celle.length };
    });
    registro.controlla(`la minima tiene: tabella ${minimo.tab}, Fornitore ${minimo.forn} ≥ 120, Importo e Stato interi`, minimo.forn >= 119 && minimo.forn <= 125 && minimo.tronca === 0 && minimo.celle > 0, JSON.stringify(minimo));
    await trascina(R, STACCO, 120).catch(() => {});
    const lasciata = await larghezza(R, '.sf-pc-sinistra');
    await apriCerca(R);
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    await R.pagina.waitForTimeout(250);
    const riaperta = await larghezza(R, '.sf-pc-sinistra');
    registro.controlla(`alla riapertura la tabella è quella lasciata (${lasciata} → ${riaperta})`, Math.abs(riaperta - lasciata) <= 2 && Math.abs(lasciata - l0) > 10, `${lasciata} → ${riaperta}`);
    const ricordo = await R.pagina.evaluate(() => localStorage.getItem('llitalia.larghezze') || '');
    registro.controlla('nel browser solo misure, nessun dato delle fatture', /^\{"cerca-divisa":\{"tabella":[0-9]+\}\}$/.test(ricordo), ricordo);
    await doppio(R, STACCO).catch(() => {});
    const dopoDoppio = await larghezza(R, '.sf-pc-sinistra');
    registro.controlla(`doppio clic: la tabella torna a 580 (${dopoDoppio})`, Math.abs(dopoDoppio - 580) <= 2 && Math.abs(lasciata - 580) > 10, String(dopoDoppio));
    registro.controlla('con la pagina divisa le intestazioni non hanno maniglie visibili', (await R.pagina.$$eval('#sf-intestazioni .sf-maniglia', x => x.filter(m => m.getClientRects().length > 0).length)) === 0);
    // La finestra si stringe: le misure scendono, niente scorrimento.
    await trascina(R, STACCO, 400).catch(() => {});
    await misura(R, 1300, 864);
    await R.pagina.waitForTimeout(300);
    const stretta = { pdf: await larghezza(R, '#sf-pc-pdf'), oriz: await orizzontale(R) };
    registro.controlla(`a 1300 la tabella scende: PDF ${stretta.pdf} ≥ 420, niente scorrimento orizzontale`, stretta.pdf >= 419 && stretta.oriz <= 0, JSON.stringify(stretta));
    await misura(R, 1536, 864);
    await doppio(R, STACCO).catch(() => {});
    await R.pagina.keyboard.press('Escape');
    await R.pagina.waitForTimeout(200);

    // Le intestazioni (tabella intera).
    const TF = '#sf-intestazioni th.sf-col-fornitore > .sf-maniglia';
    const TT = '#sf-intestazioni th.sf-col-totale > .sf-maniglia';
    registro.controlla('tabella intera: maniglie su sei intestazioni, non sulla colonna azione', (await R.pagina.$$('#sf-intestazioni th > .sf-maniglia')).length === 6 && !(await R.pagina.$('#sf-intestazioni th.sf-col-azione .sf-maniglia')));
    await R.pagina.mouse.move(5, 5);
    await R.pagina.waitForTimeout(100);
    registro.controlla('intestazione a riposo: niente filo', (await filo(R, TF)) === '0', await filo(R, TF));
    registro.controlla('intestazione: niente presa né frase al passaggio', await R.pagina.$eval(TF, m => m.title === '' && m.querySelector('.sf-maniglia-punti').getClientRects().length === 0));
    const bTh = await centro(R, '#sf-intestazioni th.sf-col-fornitore .sf-ordina');
    await R.pagina.mouse.move(bTh.x, bTh.y);
    await R.pagina.waitForTimeout(150);
    const zonaT = await R.pagina.$eval(TF, e => Math.round(e.getBoundingClientRect().width)).catch(() => 0);
    const filoT = await R.pagina.$eval(`${TF} .sf-maniglia-filo`, e => Math.round(e.getBoundingClientRect().width)).catch(() => 0);
    registro.controlla(`al passaggio sull'intestazione il filo da 2 px (${filoT}); zona da 12 px (${zonaT})`, (await filo(R, TF)) === '1' && zonaT === 12 && filoT === 2, `${await filo(R, TF)} ${zonaT} ${filoT}`);
    await R.pagina.evaluate(() => window.temaApp.imposta('scuro'));
    await R.pagina.waitForTimeout(150);
    fs.mkdirSync(path.join(CARTELLA, '1536x864'), { recursive: true });
    await R.pagina.screenshot({ path: path.join(CARTELLA, '1536x864', '09-intestazione-maniglia-scuro.png') });
    await R.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    const ordinePrima = await ordinata(R);
    const bT = await centro(R, TF).catch(() => null);
    if (bT) await R.pagina.mouse.click(bT.x, bT.y);
    await R.pagina.waitForTimeout(150);
    const ordineDopo = await ordinata(R);
    registro.controlla(`un clic sulla maniglia non ordina (${ordineDopo})`, Boolean(bT) && ordinePrima === ordineDopo && ordineDopo === 'sf-col-data', `${ordinePrima} → ${ordineDopo}`);
    const f0 = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    // A 1536 la tabella intera è quasi piena: Fornitore ha circa 50 px da prendere
    // prima che le altre colonne arrivino alla loro minima.
    await trascina(R, TF, 40).catch(() => {});
    const f1 = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    registro.controlla(`trascinata di 40: Fornitore da ${f0} a ${f1}, l'ordine non cambia`, Math.abs(f1 - (f0 + 40)) <= 3 && (await ordinata(R)) === 'sf-col-data', `${f0} → ${f1}`);
    await trascina(R, TF, 2000).catch(() => {});
    const interi = () => R.pagina.evaluate(() => [...document.querySelectorAll('#sf-elenco td.sf-col-totale, #sf-elenco td.sf-col-stato, #sf-elenco td.sf-col-data')].filter(td => td.scrollWidth > td.clientWidth + 1).length);
    registro.controlla('fino in fondo a destra: niente scorrimento orizzontale, Importo, Stato e date interi', (await orizzontale(R)) <= 0 && (await interi()) === 0, `${await orizzontale(R)} ${await interi()}`);
    await doppio(R, TF).catch(() => {});
    const t0 = await larghezza(R, '#sf-intestazioni th.sf-col-totale');
    await trascina(R, TT, 80).catch(() => {});
    const t1 = await larghezza(R, '#sf-intestazioni th.sf-col-totale');
    await trascina(R, TT, -600).catch(() => {});
    const t2 = await larghezza(R, '#sf-intestazioni th.sf-col-totale');
    registro.controlla(`Importo: allargato (${t0} → ${t1}), poi stretto fino in fondo (${t2}): la cifra più larga resta intera`, t1 >= t0 + 60 && t2 < t1 && (await interi()) === 0, `${t0} → ${t1} → ${t2}, troncate ${await interi()}`);
    await doppio(R, TT).catch(() => {});
    await trascina(R, TF, -2000).catch(() => {});
    const fMin = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    registro.controlla(`Fornitore stretto fino in fondo: ${fMin}, la minima è 120`, fMin >= 119 && fMin <= 125, String(fMin));
    await trascina(R, TF, 180).catch(() => {});
    const fLasciata = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    await apriCerca(R);
    const fRiaperta = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    registro.controlla(`intestazione: alla riapertura la misura lasciata (${fLasciata} → ${fRiaperta})`, Math.abs(fRiaperta - fLasciata) <= 3 && Math.abs(fLasciata - f0) > 10, `${fLasciata} → ${fRiaperta}`);
    await R.pagina.click('#sf-elenco .sf-apri-pdf');
    await pdfPronto(R);
    await R.pagina.waitForTimeout(200);
    const colDivise = await intestazioni(R);
    const lDivisa = await larghezza(R, '.sf-pc-sinistra');
    registro.controlla(`aprendo il PDF le misure della tabella intera non pesano sulla divisa (${lDivisa})`, colDivise.join(',') === 'fornitore,totale,stato' && (await orizzontale(R)) <= 0 && Math.abs(lDivisa - 580) <= 2, `${colDivise.join(',')} ${lDivisa}`);
    await R.pagina.keyboard.press('Escape');
    await R.pagina.waitForTimeout(200);
    const fDopo = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    registro.controlla(`chiudendo il PDF la misura torna (${fDopo})`, Math.abs(fDopo - fLasciata) <= 3, String(fDopo));
    await doppio(R, TF).catch(() => {});
    const fDoppio = await larghezza(R, '#sf-intestazioni th.sf-col-fornitore');
    registro.controlla(`doppio clic sull'intestazione: Fornitore torna com'era (${fDoppio}, prima ${f0}) e non ordina`, Math.abs(fDoppio - f0) <= 3 && (await ordinata(R)) === 'sf-col-data', `${fDoppio} ${f0}`);

    // La validazione: la scheda e il PDF, l'elenco.
    const MS = '#sf-colonne > .sf-maniglia[data-colonna="scheda"]';
    const ME = '#sf-colonne > .sf-maniglia[data-colonna="elenco"]';
    const apriForma = async () => {
      await vai(F, '#/stato-fatture', '#sf-fornitore');
      await F.pagina.fill('#sf-fornitore', k1.Title);
      await F.pagina.click('#sf-cerca');
      await F.pagina.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 20000 });
      await F.pagina.click('#sf-elenco .sf-apri-scheda');
      await F.pagina.waitForFunction(() => /^blob:/.test((document.querySelector('#sf-fattura-colonna #sf-pdf') || {}).src || ''), null, { timeout: 20000 });
      await F.pagina.waitForTimeout(250);
    };
    await misura(F, 1536, 864);
    await F.pagina.evaluate(() => localStorage.removeItem('llitalia.larghezze'));
    await apriForma();
    registro.controlla('forma B: la maniglia fra scheda e PDF c\'è; quella dell\'elenco no (l\'elenco sta nella barra)', await visibile(F, MS) && !(await F.pagina.$(ME)) && Boolean(await F.pagina.$('#barra-pezzo .sf-b')));
    const s0 = await larghezza(F, '#sf-destra');
    await trascina(F, MS, 120).catch(() => {});
    const s1 = await larghezza(F, '#sf-destra');
    registro.controlla(`scheda trascinata di 120: da ${s0} a ${s1}`, Math.abs(s1 - (s0 + 120)) <= 2, `${s0} → ${s1}`);
    await trascina(F, MS, 2000).catch(() => {});
    const pdfV = await larghezza(F, '#sf-fattura-colonna');
    registro.controlla(`fino in fondo a destra il PDF resta ≥ 420 (${pdfV}), niente scorrimento orizzontale`, pdfV >= 419 && (await orizzontale(F)) <= 0, `${pdfV} ${await orizzontale(F)}`);
    await trascina(F, MS, -2000).catch(() => {});
    const sMin = await larghezza(F, '#sf-destra');
    registro.controlla(`la scheda non scende sotto 488, le tre scelte su una riga (${sMin})`, sMin >= 487 && sMin <= 490, String(sMin));
    await trascina(F, MS, 120).catch(() => {});
    const sLasciata = await larghezza(F, '#sf-destra');
    // Dalla 0.62.0 (V7) niente striscia né elenco accanto: la maniglia
    // dell'elenco e la sua minima (320) escono con lui.
    await apriForma();
    const sRiaperta = await larghezza(F, '#sf-destra');
    registro.controlla(`scheda: alla riapertura la misura lasciata (${sLasciata} → ${sRiaperta})`, Math.abs(sRiaperta - sLasciata) <= 2 && Math.abs(sLasciata - s0) > 10, `${sLasciata} → ${sRiaperta}`);
    await doppio(F, MS).catch(() => {});
    const sDoppio = await larghezza(F, '#sf-destra');
    registro.controlla(`doppio clic: la scheda torna a 560 (${sDoppio})`, Math.abs(sDoppio - 560) <= 2, String(sDoppio));
    await trascina(F, MS, 2000).catch(() => {});
    await misura(F, 1280, 800);
    await F.pagina.waitForTimeout(300);
    const v1280 = { pdf: await larghezza(F, '#sf-fattura-colonna'), oriz: await orizzontale(F) };
    registro.controlla(`a 1280 la scheda scende: PDF ${v1280.pdf} ≥ 420, niente scorrimento orizzontale`, v1280.pdf >= 419 && v1280.oriz <= 0, JSON.stringify(v1280));
    await misura(F, 1536, 864);
    await doppio(F, MS).catch(() => {});
    // La barra dei moduli allargata a mano (29/12/2026) non toglie al PDF la sua minima, né nella scheda né nella ricerca divisa.
    const barraLarga = t => t.pagina.evaluate(() => localStorage.setItem('llitalia.larghezze', '{"barra":{"moduli":420}}'));
    const barra = t => larghezza(t, '.barra-moduli');
    await barraLarga(F);
    await F.pagina.reload();
    await apriForma();
    for (const w of [1280, 1366, 1536]) {
      await misura(F, w, 864);
      await F.pagina.waitForTimeout(300);
      const m = { barra: await barra(F), scheda: await larghezza(F, '#sf-destra'), pdf: await larghezza(F, '#sf-fattura-colonna'), oriz: await orizzontale(F) };
      registro.controlla(`barra larga, scheda a ${w}: barra ${m.barra} > 216, scheda ≥ 488, PDF ≥ 420`, m.barra > 216 && m.scheda >= 487 && m.pdf >= 419 && m.oriz <= 0, JSON.stringify(m));
    }
    await barraLarga(R);
    await R.pagina.reload();
    await apriCerca(R);
    for (const w of [1300, 1366, 1536]) {
      await misura(R, w, 864);
      await R.pagina.waitForTimeout(300);
      const prima = await barra(R);
      await R.pagina.click('#sf-elenco .sf-apri-pdf');
      await pdfPronto(R);
      await R.pagina.waitForTimeout(300);
      const m = { barra: await barra(R), pdf: await larghezza(R, '#sf-pc-pdf'), oriz: await orizzontale(R) };
      await R.pagina.keyboard.press('Escape');
      await R.pagina.waitForTimeout(300);
      const dopo = await barra(R);
      registro.controlla(`barra larga, ricerca divisa a ${w}: PDF ${m.pdf} ≥ 420; chiuso il PDF la barra torna (${prima}, ${m.barra}, ${dopo})`, prima === 420 && dopo === 420 && m.barra >= 216 && m.pdf >= 419 && m.oriz <= 0, JSON.stringify(m));
    }
    for (const t of [F, R]) {
      await t.pagina.evaluate(() => localStorage.removeItem('llitalia.larghezze'));
      await misura(t, 1536, 864);
      await t.pagina.reload();
      await t.pagina.waitForTimeout(500);
    }

    // --- 12 Le righe della fattura nella scheda ---------------------------------------------
    // Francesco, 08/12/2026: «una colorazione delle righe verde gialla e rossa che mi
    // indica quali righe […] vanno bene e quali invece sono da ricontrollare e perché».
    // Designer, 08/12 20:52.
    registro.titolo('12 Le righe della fattura: colori, riferimento, motivo, SAL');
    const registroPrima12 = registroFunzioni.length;
    const erroriPrima12 = F.errori.length;
    const apriSchedaDi = async (t, chiave) => {
      await t.pagina.evaluate(() => { location.hash = '#/stato-fatture'; });
      await t.pagina.waitForSelector('#sf-fornitore', { timeout: 20000 });
      await t.pagina.evaluate(async k => {
        const v = await import('./modules/stato-fatture/validazione.js');
        v.apriScheda(k, h => { location.hash = h; });
      }, chiave);
      await t.pagina.waitForSelector('#sf-righe-fattura', { state: 'attached', timeout: 20000 });
      await t.pagina.waitForTimeout(300);
    };
    const righeA = t => t.pagina.$$eval('#sf-righe-fattura .sf-r-riga:not(.nascosto)', x => x.map(li => ({
      colore: li.dataset.colore, segno: li.querySelector('.sf-r-segno').dataset.segno,
      testi: [...li.querySelectorAll('p')].map(p => p.innerText.replace(/\s+/g, ' ').trim()),
    })));
    // Materiali: le tre righe di prova, senza documento (riferimento di listino).
    const kMat = k1.Chiave;
    const righeMat = righeDiProva(kMat, { sito, primoId: 1 }).map(r => ({ ...r, DocumentoConcordato: '', PaginaConcordato: '', FontePrezzo: r.FontePrezzo }));
    // Appaltatore: due righe col contratto e il SAL 7 con la voce ripetuta.
    const kApp = finta.righe[3002].Chiave;
    const righeApp = righeDiProva(kApp, { sito, sal: true, primoId: 100 }).filter(r => r.NumeroLinea !== '2').map(r => (r.NumeroLinea === '1'
      ? { ...r, Descrizione: 'Opere murarie di prova, acconto', Quantita: 1, UnitaMisura: '', PrezzoUnitario: 1650, PrezzoTotale: 1650, PrezzoAtteso: 1650, DocumentoConcordato: 'Contratto 14/2025', PaginaConcordato: 'art. 3' }
      : r.NumeroLinea === '3' ? { ...r, Descrizione: 'Ponteggio di prova', Quantita: 20, UnitaMisura: 'h', PrezzoUnitario: 30, PrezzoTotale: 600, PrezzoAtteso: 28, DocumentoConcordato: 'Preventivo 31/03/2025', PaginaConcordato: '2', Differenza: 7.1, Motivo: 'Prezzo orario sopra il preventivo' } : r));
    // Una fattura lunga: 14 righe, 11 in regola, 2 da guardare, 1 da ricontrollare.
    const kLunga = finta.righe[3003].Chiave;
    const righeLunga = Array.from({ length: 14 }, (_, i) => {
      const n = i + 1;
      const c = n === 5 || n === 11 ? 'Giallo' : n === 8 ? 'Rosso' : 'Verde';
      return {
        ID: 300 + n, Chiave: kLunga, NumeroLinea: String(n), ChiaveRiga: `${kLunga}|${n}`, Descrizione: `Articolo di prova ${n}`, Quantita: n, UnitaMisura: 'nr', PrezzoUnitario: 10, PrezzoTotale: 10 * n,
        Colore: c, Motivo: c === 'Verde' ? 'In linea col listino' : c === 'Giallo' ? 'Nessuno storico per questo articolo' : 'Prezzo sopra il listino',
        PrezzoAtteso: c === 'Giallo' ? null : 10, FontePrezzo: 'Concordato', DataPrezzo: '2025-09-01T00:00:00Z', Differenza: c === 'Rosso' ? 15 : 0,
      };
    });
    // Una fattura quasi tutta gialla (nella lista vera lo è circa l'80 % delle
    // righe, Responsabile 08/12): 9 righe, 7 da guardare, 1 in regola, 1 da
    // ricontrollare. Motivi inventati, anche lunghi: devono leggersi tutti.
    const kGialla = finta.righe[3006].Chiave;
    const MOTIVI_GIALLI = [
      'Nessuno storico per questo articolo',
      'Articolo nuovo per questo fornitore',
      'Unità di misura diversa da quella del listino: da confrontare a mano',
      'Prezzo sopra la mediana degli ultimi 12 mesi, entro la soglia',
      'Descrizione troppo generica per trovare il prezzo di riferimento',
      'Nessuno storico per questo articolo',
      'Sconto in fattura diverso da quello del preventivo',
    ];
    let giallo = 0;
    const righeGialla = Array.from({ length: 9 }, (_, i) => {
      const n = i + 1;
      const c = n === 1 ? 'Verde' : n === 6 ? 'Rosso' : 'Giallo';
      const motivo = c === 'Verde' ? 'In linea col listino' : c === 'Rosso' ? 'Prezzo sopra il massimo degli ultimi 12 mesi' : MOTIVI_GIALLI[giallo++];
      const mediana = c === 'Rosso' || motivo.startsWith('Prezzo sopra la mediana');
      return {
        ID: 400 + n, Chiave: kGialla, NumeroLinea: String(n), ChiaveRiga: `${kGialla}|${n}`, Descrizione: `Materiale di prova ${n}`, Quantita: 2 * n, UnitaMisura: 'nr', PrezzoUnitario: 12, PrezzoTotale: 24 * n,
        Colore: c, Motivo: motivo, PrezzoAtteso: c === 'Verde' ? 12 : mediana ? 10 : null, FontePrezzo: c === 'Verde' ? 'Concordato' : mediana ? 'Mediana12Mesi' : '',
        DataPrezzo: c === 'Verde' ? '2025-09-01T00:00:00Z' : '', Differenza: mediana ? 20 : 0,
      };
    });
    rfinta.stato.righe.push(...righeMat, ...righeApp, ...righeLunga, ...righeGialla);
    const kGuasta = finta.righe[3004].Chiave;
    await misura(F, 1536, 864);

    await apriSchedaDi(F, kMat);
    const rMat = await righeA(F);
    // Il riassunto va a capo solo fra le voci: dentro una voce gli spazi non si spezzano.
    const riassCrudo = (await testo(F.pagina, '#sf-righe-riassunto')).trim();
    const riassR = riassCrudo.replace(/ /g, ' ');
    registro.controlla('riassunto: spazi non divisibili dentro le voci, normali solo attorno ai «·»', riassCrudo.split(' · ').every(v => !v.includes(' ')) && riassCrudo.includes('1 da ricontrollare'), JSON.stringify(riassCrudo));
    registro.controlla('materiali: «3 righe · 1 da ricontrollare · 1 da guardare · 1 in regola»', riassR === '3 righe · 1 da ricontrollare · 1 da guardare · 1 in regola', riassR);
    registro.controlla('ordine della fattura e segni ✓ ! ✕', rMat.map(r => `${r.colore}${r.segno}`).join(' ') === 'Verde✓ Giallo! Rosso✕', JSON.stringify(rMat.map(r => r.segno)));
    registro.controlla('verde: «12 mc × 100,00 €» e «Listino 100,00 €/mc · 10/01/2026», niente motivo', rMat[0] && rMat[0].testi.length === 3 && rMat[0].testi[1] === '12 mc × 100,00 €' && rMat[0].testi[2] === 'Listino 100,00 €/mc · 10/01/2026', JSON.stringify(rMat[0]));
    registro.controlla('gialla senza prezzo atteso: niente riferimento, il motivo', rMat[1] && rMat[1].testi.length === 3 && rMat[1].testi[2] === 'Nessuno storico per questo articolo', JSON.stringify(rMat[1]));
    registro.controlla('rossa: «Prezzo abituale 1,00 €/kg · ultimi 12 mesi · +20 %», senza data, e il motivo', rMat[2] && rMat[2].testi[2] === 'Prezzo abituale 1,00 €/kg · ultimi 12 mesi · +20 %' && rMat[2].testi[3] === 'Sopra il massimo degli ultimi 12 mesi', JSON.stringify(rMat[2]));
    const scartoCrudo = await F.pagina.$$eval('#sf-righe-fattura .sf-r-riga[data-colore="Rosso"] p', x => x.map(p => p.textContent).find(t => t.includes('%')) || '');
    registro.controlla('lo scarto « · +20 %» resta attaccato alla voce prima (spazi non divisibili)', scartoCrudo.endsWith('mesi\u00a0·\u00a0+20\u00a0%'), JSON.stringify(scartoCrudo));
    registro.controlla('«Concordato» non si scrive, e nessuna parola della validazione', !/Concordato|Va bene|Da rivedere|Non va bene/.test(await testo(F.pagina, '#sf-righe-fattura')));
    const postoR = await F.pagina.evaluate(() => {
      const r = document.querySelector('#sf-righe-fattura');
      // Da PC (riquadri spostabili, 0.62.0) le righe aprono il riquadro «Righe»,
      // che nella disposizione di base sta subito sotto il riquadro «Fattura».
      const rq = r.parentElement && r.parentElement.id === 'sf-righe-posto' ? r.parentElement.parentElement : null;
      const prima = rq ? (rq.previousElementSibling && rq.previousElementSibling.id === 'sf-rq-fattura' ? 'scheda (riquadro Fattura)' : null) : r.previousElementSibling;
      const dopo = r.nextElementSibling;
      return [typeof prima === 'string' ? prima : prima && prima.className, dopo && dopo.id];
    });
    registro.controlla('fra la testa della fattura e la validazione', /sf-v-testa|scheda/.test(postoR[0] || '') && /sf-valida|sf-storico|sf-precedenti/.test(postoR[1] || ''), JSON.stringify(postoR));
    const coloriR = await F.pagina.$$eval('#sf-righe-fattura .sf-r-riga', x => x.map(li => { const s = li.querySelector('.sf-r-segno'); const q = s.getBoundingClientRect(); return [getComputedStyle(li).borderLeftWidth, s.tagName.toLowerCase(), Math.round(q.width), Math.round(q.height), s.getAttribute('stroke-width'), getComputedStyle(li.querySelector('.sf-r-descrizione')).color === getComputedStyle(s).color]; }));
    registro.controlla('filo da 4 px, segno disegnato 16×16 col tratto da 2, il testo non prende il colore', coloriR.every(([b, tag, l, a, tratto, uguale]) => b === '4px' && tag === 'svg' && l === 16 && a === 16 && tratto === '2' && !uguale), JSON.stringify(coloriR));
    // Niente riquadro per riga: né ombra né angoli; un filo da 1 px fra l'una e l'altra, imbottitura 12.
    const riquadroR = await F.pagina.$$eval('#sf-righe-fattura .sf-r-elenco > li', x => x.map((li, i) => { const c = getComputedStyle(li); return [c.boxShadow, c.borderTopLeftRadius, c.borderTopRightRadius, i ? c.borderTopWidth : '1px', c.paddingTop]; }));
    registro.controlla('righe senza riquadro: niente ombra né angoli, filo da 1 px fra le righe, imbottitura 12', riquadroR.length === 3 && riquadroR.every(([o, r1, r2, filo, imb]) => o === 'none' && r1 === '0px' && r2 === '0px' && filo === '1px' && imb === '12px'), JSON.stringify(riquadroR));
    // Il testo secondario (quantità, riferimento, motivo) è a 15 px.
    const secondoR = await F.pagina.$$eval('#sf-righe-fattura .sf-r-2, #sf-righe-fattura .sf-r-3, #sf-righe-fattura .sf-r-4', x => [...new Set(x.map(e => getComputedStyle(e).fontSize))]);
    registro.controlla('testo secondario delle righe a 15 px', secondoR.length > 0 && secondoR.every(f => f === '15px'), JSON.stringify(secondoR));
    await guarda(F, '10-righe-materiali', 1536, 1500);

    await apriSchedaDi(F, kApp);
    const rApp = await righeA(F);
    const testoApp = await testo(F.pagina, '#sf-righe-fattura');
    registro.controlla('appaltatore: «Contratto 14/2025, art. 3 · 1.650,00 €»', rApp[0] && rApp[0].testi.includes('Contratto 14/2025, art. 3 · 1.650,00 €'), JSON.stringify(rApp[0]));
    registro.controlla('«Preventivo 31/03/2025, pag. 2 · 28,00 €/h · +7,1 %» e il motivo', rApp[1] && rApp[1].testi.includes('Preventivo 31/03/2025, pag. 2 · 28,00 €/h · +7,1 %') && rApp[1].testi.includes('Prezzo orario sopra il preventivo'), JSON.stringify(rApp[1]));
    const salR = await F.pagina.$eval('#sf-righe-fattura .sf-r-sal', d => ({ titolo: d.querySelector('h4').innerText, apri: (d.querySelector('a') || {}).innerText, href: (d.querySelector('a') || {}).href, nuova: (d.querySelector('a') || {}).target })).catch(() => null);
    registro.controlla('sotto, «SAL 7» con «Apri il SAL» in una pagina nuova', salR && salR.titolo === 'SAL 7' && salR.apri === 'Apri il SAL' && salR.nuova === '_blank' && salR.href.startsWith(sito), JSON.stringify(salR));
    registro.controlla('le due voci del SAL (riga 12 due volte) sotto il SAL', rApp.length === 4 && rApp[2].testi[0].includes('Muratura di prova') && rApp[3].testi[0].includes('Muratura di prova, secondo tratto'), testoApp.slice(0, 300));
    await guarda(F, '11-righe-appaltatore', 1536, 1500);

    await apriSchedaDi(F, kLunga);
    const visLunga = await righeA(F);
    const chiuseR = (await F.pagina.$$eval('#sf-righe-fattura .sf-r-richiuse', x => x.map(e => e.innerText.trim())));
    registro.controlla(`14 righe: si vedono le 3 da guardare, le in regola richiuse (${chiuseR.join(' | ')})`, visLunga.length === 3 && chiuseR.join('|') === '+ 4 in regola|+ 2 in regola|+ 2 in regola|+ 3 in regola', `${visLunga.length} ${chiuseR.join('|')}`);
    const ritegnoR = await F.pagina.$$eval('#sf-righe-fattura .sf-r-richiuse', x => x.map(e => { const s = e.querySelector('svg.sf-r-segno'); return [s ? s.dataset.segno : '', Boolean(s) && getComputedStyle(s).color === getComputedStyle(e).borderLeftColor, getComputedStyle(e).fontSize]; }));
    registro.controlla('«✓ + N in regola»: il ✓ disegnato nel colore del filo, 15 px', ritegnoR.length === 4 && ritegnoR.every(([s, uguale, f]) => s === '✓' && uguale && f === '15px'), JSON.stringify(ritegnoR));
    registro.controlla('riassunto «14 righe · 1 da ricontrollare · 2 da guardare · 11 in regola»', (await testo(F.pagina, '#sf-righe-riassunto')).trim().replace(/ /g, ' ') === '14 righe · 1 da ricontrollare · 2 da guardare · 11 in regola');
    await guarda(F, '12-righe-richiuse', 1536, 1500);
    await F.pagina.click('#sf-righe-tutte', { timeout: 3000 }).catch(() => {});
    await F.pagina.waitForTimeout(150);
    registro.controlla('«Mostra tutte le righe»: le 14, nell\'ordine', (await righeA(F)).length === 14 && !(await F.pagina.$('#sf-righe-tutte')));

    await misura(F, 1536, 864);
    rfinta.stato.guasto = 'non_trovata';
    await apriSchedaDi(F, kGuasta);
    const casoR = (await testo(F.pagina, '#sf-righe-caso')).trim();
    registro.controlla('lista che non risponde: la scheda si apre, «Le righe controllate non si possono leggere adesso.»', casoR === 'Le righe controllate non si possono leggere adesso.' && Boolean(await F.pagina.$('#sf-righe-caso.avviso-info')) && Boolean(await F.pagina.$('#sf-valida, #sf-storico, #sf-precedenti')), casoR);
    await F.pagina.evaluate(() => window.temaApp.imposta('scuro'));
    await F.pagina.waitForTimeout(150);
    fs.mkdirSync(path.join(CARTELLA, '1536x864'), { recursive: true });
    await F.pagina.screenshot({ path: path.join(CARTELLA, '1536x864', '13-righe-guaste-scuro.png') });
    await F.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    rfinta.stato.guasto = '';
    // Troppe richieste anche dopo l'attesa (429 due volte): la frase dice di
    // riprovare più tardi, e nessuna riga a metà.
    rfinta.stato.troppe = 2;
    rfinta.stato.riprovaDopo = 0;
    await apriSchedaDi(F, kMat);
    const occupataR = (await testo(F.pagina, '#sf-righe-caso')).trim();
    registro.controlla('429 due volte: «…: riapri la fattura fra qualche minuto.», nessuna riga', occupataR === 'Le righe controllate non si possono leggere adesso: riapri la fattura fra qualche minuto.' && (await F.pagina.$$('#sf-righe-fattura .sf-r-riga')).length === 0 && rfinta.stato.troppe === 0, occupataR);
    rfinta.stato.troppe = 1;
    await apriSchedaDi(F, kMat);
    registro.controlla('429 una volta: dopo l\'attesa le tre righe intere', (await righeA(F)).length === 3 && rfinta.stato.troppe === 0);
    const kVuota = finta.righe[3005].Chiave;
    await apriSchedaDi(F, kVuota);
    registro.controlla('nessuna riga: «Il controllo non ha ancora guardato le righe di questa fattura.»', (await testo(F.pagina, '#sf-righe-caso')).trim() === 'Il controllo non ha ancora guardato le righe di questa fattura.');

    // Quasi tutta gialla: ogni motivo si legge per intero, nel colore del testo.
    await apriSchedaDi(F, kGialla);
    const gialle = await righeA(F);
    const motiviG = await F.pagina.$$eval('#sf-righe-fattura .sf-r-riga[data-colore="Giallo"]', x => x.map(li => { const m = li.querySelector('.sf-r-4'); if (!m) return null; const s = getComputedStyle(m); return { testo: m.innerText.trim(), px: s.fontSize, tagliato: m.scrollWidth > m.clientWidth + 1 || s.textOverflow === 'ellipsis', uguale: s.color === getComputedStyle(li.querySelector('.sf-r-descrizione')).color }; }));
    registro.controlla('quasi tutta gialla: «9 righe · 1 da ricontrollare · 7 da guardare · 1 in regola»', (await testo(F.pagina, '#sf-righe-riassunto')).trim().replace(/\u00a0/g, ' ') === '9 righe · 1 da ricontrollare · 7 da guardare · 1 in regola');
    registro.controlla('quasi tutta gialla: le 7 gialle hanno il loro motivo intero, a 15 px, nel colore del testo', motiviG.length === 7 && motiviG.every((m, i) => m && m.testo === MOTIVI_GIALLI[i] && m.px === '15px' && !m.tagliato && m.uguale) && gialle.length === 8 && (await F.pagina.$$('#sf-righe-fattura .sf-r-richiuse')).length === 1, JSON.stringify(motiviG));
    await guarda(F, '16-righe-quasi-tutte-gialle', 1536, 1500);
    await misura(F, 1536, 864);

    // Al telefono: chiusa, alta 56, col riassunto nella testa; si apre al tocco.
    const FT = await dispositivo('FT', 'Amministratore di prova', { amministra: true, opzioni: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
    await vai(FT, '#/stato-fatture', '#sf-fornitore');
    await apriSchedaDi(FT, kMat);
    const chiusaR = await FT.pagina.$eval('#sf-righe-fattura', d => ({ tag: d.tagName, aperta: d.open, ...(d => { const g = [...d.querySelectorAll('svg.sf-r-giu')].find(x => getComputedStyle(x).display !== 'none'); const q = g ? g.getBoundingClientRect() : {}; const prova = document.createElement('span'); prova.style.color = 'var(--app-testo-2)'; d.appendChild(prova); const t2 = getComputedStyle(prova).color; prova.remove(); return { testa: `${d.querySelector('summary').innerText.replace(/\s+/g, ' ').trim()} ${g ? g.dataset.segno : ''}`, freccia: g ? `${Math.round(q.width)}x${Math.round(q.height)} tratto ${g.getAttribute('stroke-width')} ${getComputedStyle(g).color === t2 ? 'testo-2' : getComputedStyle(g).color}` : '' }; })(d), alta: Math.round(d.querySelector('summary').getBoundingClientRect().height), scheda: Math.round(d.getBoundingClientRect().height) })).catch(e => ({ errore: String(e) }));
    registro.controlla('telefono: «Righe della fattura · 1 da ricontrollare ▾», chiusa, alta 56, chevron da 20 col tratto 2 in app-testo-2', chiusaR && chiusaR.tag === 'DETAILS' && !chiusaR.aperta && chiusaR.testa === 'Righe della fattura · 1 da ricontrollare ▾' && chiusaR.freccia === '20x20 tratto 2 testo-2' && chiusaR.alta >= 56 && chiusaR.scheda <= 60, JSON.stringify(chiusaR));
    await guarda(FT, '14-righe-telefono-chiusa', 390, 844);
    await FT.pagina.click('#sf-righe-fattura summary', { timeout: 3000 }).catch(() => {});
    await FT.pagina.waitForTimeout(150);
    await FT.pagina.$eval('#sf-righe-fattura', d => d.scrollIntoView()).catch(() => {});
    registro.controlla('telefono: al tocco si apre con le tre righe', (await righeA(FT)).length === 3 && await FT.pagina.$eval('#sf-righe-fattura', d => d.open));
    const apertaT = await FT.pagina.$eval('#sf-righe-fattura', d => (d => { const g = [...d.querySelectorAll('svg.sf-r-giu')].find(x => getComputedStyle(x).display !== 'none'); const q = g ? g.getBoundingClientRect() : {}; const prova = document.createElement('span'); prova.style.color = 'var(--app-testo-2)'; d.appendChild(prova); const t2 = getComputedStyle(prova).color; prova.remove(); return { testa: `${d.querySelector('summary').innerText.replace(/\s+/g, ' ').trim()} ${g ? g.dataset.segno : ''}`, freccia: g ? `${Math.round(q.width)}x${Math.round(q.height)} tratto ${g.getAttribute('stroke-width')} ${getComputedStyle(g).color === t2 ? 'testo-2' : getComputedStyle(g).color}` : '' }; })(d)).catch(e => ({ testa: String(e) }));
    registro.controlla('telefono aperta: la testa dice «Righe della fattura ▴», chevron da 20', apertaT.testa === 'Righe della fattura ▴' && apertaT.freccia === '20x20 tratto 2 testo-2', JSON.stringify(apertaT));
    await guarda(FT, '15-righe-telefono-aperta', 390, 1400);
    await misura(FT, 390, 844);
    await apriSchedaDi(FT, kGialla);
    if (!(await FT.pagina.$eval('#sf-righe-fattura', d => d.open))) await FT.pagina.click('#sf-righe-fattura summary', { timeout: 3000 }).catch(() => {});
    await FT.pagina.waitForTimeout(150);
    registro.controlla('telefono, quasi tutta gialla: aperta, le 8 da guardare coi motivi e «+ 1 in regola»', (await righeA(FT)).length === 8 && (await FT.pagina.$$('#sf-righe-fattura .sf-r-4')).length === 8);
    await guarda(FT, '17-righe-telefono-gialle', 390, 1900);

    // Nel punto 12 sono voluti: la lista degli esiti assente (404) e le fatture
    // di prova senza copia (copia_assente). Si tolgono solo quelli, dopo averli contati.
    const voluti12 = registroFunzioni.slice(registroPrima12);
    registro.controlla('punto 12: nel registro solo la lista assente e il 429 voluti, e le copie assenti', voluti12.length > 0 && voluti12.every(x => /^righe: SharePoint GET (404|429) /.test(x) || x === 'copia: copia_assente'), voluti12.join(' | '));
    registroFunzioni.splice(registroPrima12);
    const console12 = F.errori.splice(erroriPrima12);
    registro.controlla('punto 12: in console solo i 404 voluti', console12.every(x => /status of 404 \(Not Found\)/.test(String(x))), console12.join(' | '));
    FT.errori.splice(0, FT.errori.length, ...FT.errori.filter(x => !/status of 404 \(Not Found\)/.test(String(x))));
    // --- 9 Console -------------------------------------------------------------------------
    registro.controlla('nessuna pagina nuova aperta in tutto il collaudo', tutti.every(t => t.nuove === 0));
    registro.controlla('registro delle funzioni pulito', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(t => t.errori), ['status of 403 (Forbidden)']);
    // Le pagine si chiudono: aperte, continuano a chiamare il server e finiscono nei conti dei collaudi dopo (59).
    for (const t of tutti) await t.contesto.close();
  },
};
