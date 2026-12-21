// Collaudo 121 — Ritocchi della terza prova nel SAL (Designer, 19/12/2026): n. 62 (un nome solo, «Emesso»; rilettura
// ogni 30 secondi), 63 (frase senza indirizzo), 76 (SOLO prezzo a due decimali e pillola «Corretta»: i confronti della
// testata e «✓ Salvato» sono rimandati a dopo l'unione di 133 e guasti, decisione del Responsabile 20/12/2026),
// 77 (secondo livello dello Storico, niente piede «N SAL»), 80 (al telefono «Documenti del SAL» e «Il nostro SAL»
// chiusi), 79 (barra in fondo a 15 px in app-testo).
// DATI INVENTATI: un conteggio di «Fornitore Prova Ritocchi»: tre righe, prezzi 20,00 / 13,50 / 40,00, testata uguale
// alle righe, ricalcolato del giro più alto di 10 €. Correzioni accese (database finto).
//
// PREVISIONE, scritta prima del codice (secondo giro, 20/12):
//   1  a 1536: prezzo della riga 2 «13,50» nel campo (era «13,5»); l'avviso giallo e la riga «Per l'ufficio» NON
//      cambiano rispetto a main (le frasi di main per testata e ricalcolato; nessun «Il fornitore chiede… paghi…»);
//   2  tolta la riga 3 (800,00 €): nessuna riga «Il fornitore chiede…» né «Per l'ufficio»;
//   3  quantità della riga 1 a 12: pillola «Corretta» sulla riga e «Correzione salvata.» come su main (niente «✓ Salvato»);
//   4  Storico › Emessi: il secondo livello ha la voce scelta con fondo app-tenue e testo app-bordo-azione, la voce
//      «Conteggi · Emessi · Righe del registro» tutta e tre, nessun piede «N SAL»;
//   5  al telefono (360): «Documenti del SAL» e «Il nostro SAL» chiusi, in fondo alla pagina (sotto le righe);
//   6  barra in fondo: testo ≥ 15 px nel colore app-testo; la costante di rilettura è di 30 secondi.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');

const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';
const TOKEN = 'LLI-SEGN-collaudo-ritocchi';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TEL = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];
const FORNITORE = 'Fornitore Prova Ritocchi';
const CHIAVE = 'FornitoreProvaRitocchi/202612201400ConteggioRitocchi.xlsx|MAR';
const RIGHE = [['Tramezzo di prova', 10, 20], ['Fornitura di prova', 4, 13.5], ['Intonaco di prova', 20, 40]];

function aggiungiConteggio(dati) {
  const totale = RIGHE.reduce((s, r) => s + r[1] * r[2], 0);
  dati.ConteggiSalProva.push({
    ID: 7000, Title: CHIAVE, Fornitore: FORNITORE, Commessa: 'MAR', SerieSal: 'Serie di prova', NumeroSal: 1, Stato: 'Verificato', MotivoStato: '',
    PeriodoDa: '2026-11-01T12:00:00Z', PeriodoA: '2026-11-30T12:00:00Z', Arrivato: '2026-12-20T12:00:00Z', FileConteggio: 'Archivio/FornitoreProvaRitocchi/caso1.xlsx',
    BozzaSal: '', UltimoGiro: '2026-12-20T12:05:00Z', TotaleDichiarato: totale, TotaleRicalcolato: totale + 10, RigheVerdi: RIGHE.length, RigheGialle: 0, RigheRosse: 0,
  });
  RIGHE.forEach(([lav, q, p], i) => dati.RigheConteggiSalProva.push({
    ID: 7001 + i, Title: `${CHIAVE}|${i + 1}`, ChiaveConteggio: CHIAVE, VoceFornitore: `Voce di prova ${i + 1}: ${lav}`, VoceDizionario: lav,
    Fase: 'Murature', Attivita: 'Tramezzi', Lavorazione: lav, Posizione: '', Scala: '1', Piano: 'P1', Unita: `1.0${i + 1}`, UM: 'm²',
    QuantitaDichiarata: q, QuantitaGiaContabilizzata: 0, QuantitaProgetto: null, FonteQuantita: '', PrezzoDichiarato: p, PrezzoRiferimento: p,
    FontePrezzo: 'SchedaFornitore', DocumentoPrezzo: 'Scheda di prova', ImportoDichiarato: q * p, ImportoRicalcolato: q * p, Esito: 'Verde', MotivoEsito: '', RigaSospesa: '',
  }));
}

module.exports = {
  nome: 'Ritocchi della terza prova nel SAL (n. 62, 63, 76, 77, 79, 80)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const { creaDatabaseCorrezioni } = await imp('src/correzioni-sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const dbMod = await imp('collaudi/database-sal-finto.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();

    const dati = finteMod.datiSalInventati();
    aggiungiConteggio(dati);
    const finte = finteMod.creaListeSalFinte({ dati });
    finte.stato.pagamento = true;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, decisioniImporto: true });
    const registroFunzioni = [];
    const accesa = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    const sal = accesa;
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (d, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(d, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(d);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(d, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const t = await nuovoTelefono(browser, PC);
    await t.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segn);
    const impronta = await t.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Dispositivo di prova ritocchi', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    await identita.dispositivi.sposta(await identita.dispositivo(impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
    await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    const f = t.pagina;
    const testo = sel => f.$eval(sel, e => e.innerText.replace(/[\u00a0\u202f]/g, ' ').trim()).catch(() => '');
    const scatta = async (nome, sel) => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const [tema, T] of [['light', 'Chiaro'], ['dark', 'Scuro']]) {
        await f.emulateMedia({ colorScheme: tema });
        await f.evaluate(() => { const x = document.querySelector('#sal-chiede-paghi, #sal-per-ufficio'); if (x) x.scrollIntoView({ block: 'center' }); });
        await f.waitForTimeout(200);
        const el = sel ? await f.$(sel) : null;
        await (el || f).screenshot({ path: path.join(SCHERMATE, `AppRitocchiSal${nome}1536${T}${TIMBRO}Claude.png`), ...(el ? {} : { fullPage: true }) });
      }
      await f.emulateMedia({ colorScheme: 'light' });
    };
    const apriPagina = async () => {
      await f.goto(`${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(CHIAVE)}`);
      await f.reload();
      await f.waitForSelector('#sal-tabella', { timeout: 20000 });
      await f.waitForTimeout(200);
    };

    registro.titolo('1 Prezzo a due decimali, i confronti della testata come su main');
    await apriPagina();
    const prezzi = await f.$$eval('input[data-campo="prezzo"]', x => x.map(i => i.value));
    registro.controlla('prezzi nei campi «20,00», «13,50», «40,00»', prezzi.join('|') === '20,00|13,50|40,00', prezzi.join('|'));
    registro.controlla('nessuna riga «Il fornitore chiede… paghi…» e nessun «Per l\'ufficio» (rimandati)', !(await f.$('#sal-chiede-paghi')) && !(await f.$('#sal-per-ufficio')));
    await scatta('Tavola1Prezzo', null);

    registro.titolo('2 Riga tolta: nessuna riga nuova sopra il totale');
    await f.click(`tr[data-chiave-riga="${CHIAVE}|3"] .sal-tc-togli`);
    await f.waitForTimeout(1500);
    registro.controlla('dopo aver tolto la riga 3 niente «Il fornitore chiede…» né «Per l\'ufficio»', !(await f.$('#sal-chiede-paghi')) && !(await f.$('#sal-per-ufficio')));

    registro.titolo('3 Quantità corretta: pillola «Corretta» e frase di main');
    const k1 = `${CHIAVE}|1`;
    await f.fill(`input[data-chiave="${k1}"][data-campo="quantita"]`, '12');
    await f.press(`input[data-chiave="${k1}"][data-campo="quantita"]`, 'Enter');
    await f.waitForSelector(`tr[data-chiave-riga="${k1}"] [data-segno]`, { timeout: 15000 }).catch(() => {});
    await f.waitForTimeout(600);
    const segni = await f.$$eval(`tr[data-chiave-riga="${k1}"] [data-segno]`, x => x.map(s => s.innerText.trim())).catch(() => []);
    const esitoTesto = await f.$eval('#sal-esito', x => x.innerText.trim()).catch(() => '');
    registro.controlla('pillola «Corretta» sulla riga; «Correzione salvata.» come su main', segni.includes('Corretta') && /Correzione salvata\./.test(esitoTesto), `${segni.join(',')} | ${esitoTesto}`);

    registro.titolo('4 Barra in fondo: 15 px in app-testo');
    const barra = await f.evaluate(() => {
      const b = document.querySelector('#sal-barra'); if (!b) return null;
      const s = b.querySelector('.sal-sec, .sal-df-attesa, .sal-barra-sinistra > span'); if (!s) return { s: false };
      const colore = getComputedStyle(s).color;
      const t = document.createElement('span'); t.style.color = 'var(--app-testo)'; document.body.appendChild(t);
      const atteso = getComputedStyle(t).color; t.remove();
      return { px: parseFloat(getComputedStyle(s).fontSize), colore, atteso };
    });
    registro.controlla('testo della barra ≥ 15 px e nel colore app-testo', Boolean(barra) && barra.px >= 15 && barra.colore === barra.atteso, JSON.stringify(barra));
    const costante = await f.evaluate(async () => (await import('./modules/sal/pagina.js')).SECONDI_RILETTURA);
    registro.controlla('la rilettura al passo 4 è ogni 30 secondi', costante === 30, String(costante));

    registro.titolo('5 Storico: secondo livello e niente piede «N SAL»');
    await f.goto(`${app.indirizzo}/index.html#/sal/emessi`);
    await f.reload();
    await f.waitForSelector('.sal-sotto-schede', { timeout: 20000 });
    await f.waitForTimeout(300);
    const sotto = await f.evaluate(() => {
      const nav = document.querySelector('.sal-sotto-schede'); const a = [...nav.querySelectorAll('a')];
      const sc = nav.querySelector('[aria-current="page"]');
      const prova = v => { const t = document.createElement('span'); t.style.color = `var(${v})`; t.style.backgroundColor = `var(${v})`; document.body.appendChild(t); const r = getComputedStyle(t); const o = { c: r.color }; t.remove(); return o.c; };
      const cs = getComputedStyle(sc);
      return { voci: a.map(x => x.innerText.trim()).join('|'), sfondo: cs.backgroundColor, testo: cs.color, tenue: prova('--app-tenue'), azione: prova('--app-bordo-azione'), alte: a.every(x => x.getBoundingClientRect().height >= 56), peso: cs.fontWeight };
    });
    registro.controlla('«Conteggi · Emessi · Righe del registro», alte 56', sotto.voci === 'Conteggi|Emessi|Righe del registro' && sotto.alte, JSON.stringify(sotto));
    registro.controlla('voce scelta: fondo app-tenue, testo app-bordo-azione, semibold', sotto.sfondo === sotto.tenue && sotto.testo === sotto.azione && Number(sotto.peso) >= 600, JSON.stringify(sotto));
    registro.controlla('nessun piede «N SAL» sotto gli emessi', !(await f.$('.sal-piede-libero')) || !/^\d+ (di \d+ )?SAL$/.test(await testo('.sal-piede-libero')), await testo('.sal-piede-libero'));
    await scatta('Tavola3StoricoEmessi', null);

    registro.titolo('6 Al telefono: «Documenti del SAL» e «Il nostro SAL» chiusi, in fondo');
    await t.contesto.close();
    const tt = await nuovoTelefono(browser, TEL);
    await tt.pagina.goto(app.indirizzo + '/index.html');
    await aiuto.attendiInstallazione(tt.pagina);
    await tt.pagina.evaluate(s => {
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
    }, segn);
    const imp2 = await tt.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'Telefono di prova ritocchi', tipo: 'telefono', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    await identita.dispositivi.sposta(await identita.dispositivo(imp2), 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi('Amministratore di prova') });
    await tt.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
    await tt.pagina.goto(`${app.indirizzo}/index.html#/sal/scheda?chiave=${encodeURIComponent(CHIAVE)}`);
    await tt.pagina.reload();
    await tt.pagina.waitForSelector('#sal-documenti', { timeout: 20000, state: 'attached' });
    await tt.pagina.waitForTimeout(300);
    const tel = await tt.pagina.evaluate(() => {
      const d = document.querySelector('#sal-documenti'); const n = document.querySelector('#sal-nostro-blocco'); const r = document.querySelector('#sal-righe');
      return { docChiuso: d && d.tagName === 'DETAILS' && !d.open, nostroChiuso: n && !n.open, doc: d && d.getBoundingClientRect().top, nostro: n && n.getBoundingClientRect().top, righe: r && r.getBoundingClientRect().top, scorrimento: document.documentElement.scrollWidth - innerWidth };
    });
    registro.controlla('«Documenti del SAL» e «Il nostro SAL» chiusi, sotto le righe, nessuno scorrimento di lato', Boolean(tel.docChiuso) && Boolean(tel.nostroChiuso) && tel.doc > tel.righe && tel.nostro > tel.righe && tel.scorrimento <= 0, JSON.stringify(tel));
    if (SCHERMATE) {
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const [tema, T] of [['light', 'Chiaro'], ['dark', 'Scuro']]) {
        await tt.pagina.emulateMedia({ colorScheme: tema });
        await tt.pagina.waitForTimeout(200);
        await tt.pagina.screenshot({ path: path.join(SCHERMATE, `AppRitocchiSalTavola4Telefono360${T}${TIMBRO}Claude.png`), fullPage: true });
      }
    }
    await tt.contesto.close();

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(t.errori, []);
  },
};
