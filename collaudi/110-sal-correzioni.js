// Collaudo 110 — SAL rifatto: le righe si correggono nell'app (decisione di Francesco del
// 17/12/2026). Funzione vera del SAL su liste finte e database finto delle correzioni
// (funzioni/collaudi/database-sal-finto.js, regole lette da funzioni/strumenti/SalDatabase.sql).
// DATI INVENTATI: conteggio A (SNZ2.2, Verificato, 6 righe: quantità 10·n, prezzo dichiarato
// 12,5+n, riferimento un euro meno sulle gialle 3 e 5); decisioni dell'importo accese, come in
// esercizio; «Amministratore di prova» supervisiona il SAL.
//
// PREVISIONE, scritta prima di girarlo (sul codice di main c54f542 non c'è la tabella: i casi
// da 2 in poi falliscono):
//   1  correzioni spente: la pagina di A è quella di oggi (elenco a schede, nessuna tabella
//      `#sal-tabella`), totale 3.455,00 €;
//   2  accese: la tabella ha 6 righe, totale 3.455,00 €, «Va bene così per le 6 righe non
//      ancora toccate»;
//   3  quantità della riga 3 a 25 (Invio): «Correzione salvata.» in alto e sotto la voce della riga 3,
//      importo 362,50 €, segno «corretta», totale 3.382,50 €; la barra tiene «Prossima riga da
//      decidere» e non ha ancora la frase dello script (Designer 18/12, punto 4); la posizione
//      vuota ha il segnaposto «posizione»;
//   4  «Aggiungi una riga» ha fase, attività e lavorazione, etichetta «Lavorazione» senza «LAV»;
//      (Piatto doccia di prova, cad, 2 × 50, fase Finiture, attività Bagni): riga «+» da 100,00 €
//      con fase e attività scritte, totale 3.482,50 €;
//   5  «Dividi» la riga 2 (20 m²): con 12 + 6 «Le parti fanno 18 su 20.» e
//      «Dividi la riga» spento; con 12 + 8 «Le parti fanno 20 su 20.» e acceso; dopo, righe
//      2.1 e 2.2 da 174,00 e 116,00 €, la 2 non c'è più, totale invariato;
//   6  «Togli» la riga 6: barrato l'importo che aveva, 1.110,00 € (60 × 18,50), totale 2.372,50 €;
//   7  «Va bene così per le 3 righe non ancora toccate»: barra «Righe tutte decise · 8 di 8» (passo 2, dalla 0.71.2: guasto n. 48) e, al posto di
//      «Approva», la frase della bozza fatta dallo script; nessun «Va bene» rimasto;
//   8  il database finto ha 4 correzioni (quantità, aggiunta, divisione, tolta), nessuna
//      scritta con INSERT diretto; ValidazioniSal ha 3 «Va bene» (righe 1, 4 e 5);
//   9  al telefono (390) una scheda per riga: né la pagina né la tabella scorrono di lato, i
//      pulsanti della riga sono alti almeno 56;
//      il dichiarato sta sulla riga dell'etichetta: riga 3 «Da pagare» con «dichiarata 30 m²»
//      e «Prezzo» con «dichiarato 15,50 €», sulla stessa altezza; la colonna a parte non si vede;
//  10  (19/12/2026, Designer) senza correzioni, a «Righe tutte decise · 6 di 6», «Approva» c'è; al tocco «✓ Approvato»
//      (che sparisce dopo 3 secondi), la fascia va a «3 Bozza», «Approva» sparisce e la barra dice «Bozza in
//      preparazione: il PDF compare qui.», senza «Claude», «generatore» né tempi; nel database finto 1 evento
//      `bozza` (valori vuoti), 0 richieste PreparaBozza; ricaricando si è ancora al passo 3 e non c'è un secondo
//      evento; «Da fare»: riga «3 · Bozza», «Bozza in preparazione», nessun pulsante. Al caso 7 la frase delle righe
//      corrette è «Righe decise: la bozza si prepara da sola, senza approvare.»;
//  11  registro delle funzioni vuoto, nessun errore in console.
const path = require('path');
const { pathToFileURL } = require('url');
const fs = require('fs');
const { nuovoTelefono } = require('./aiuto');
// Con SCHERMATE=<cartella> il collaudo salva anche le schermate per il Designer (pagina intera, chiaro e scuro).
const SCHERMATE = process.env.SCHERMATE || '';

const TOKEN = 'LLI-SEGN-collaudo-correzioni';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

module.exports = {
  nome: 'SAL rifatto: le righe si correggono nell\'app',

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
    const { CHIAVE_A } = finteMod;

    const finte = finteMod.creaListeSalFinte();
    finte.stato.pagamento = true;
    const db = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, decisioniImporto: true });
    const registroFunzioni = [];
    const spenta = creaSal({ identita, liste, token: TOKEN });
    const accesa = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db.interroga }) });
    let sal = spenta;
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];
    async function dispositivo(nome, persona, { opzioni = PC } = {}) {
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
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(persona) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const scheda = `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`;
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    // Gli importi escono con lo spazio indivisibile prima di «€»: si confrontano a spazi normali.
    const testo = (p, sel) => p.$eval(sel, e => e.innerText.replace(/\u00a0/g, ' ').trim()).catch(() => '');
    const aspetta = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => false);
    const totale = p => testo(p, '#sal-da-pagare');
    const riga = (p, k) => p.$eval(`tr[data-chiave-riga="${k}"]`, x => ({ importo: x.querySelector('[data-importo]').innerText.replace(/\u00a0/g, ' ').trim(), segni: [...x.querySelectorAll('[data-segno]')].map(s => s.dataset.segno) })).catch(() => null);
    const aspettaTotale = (p, atteso) => aspetta(p, t => ((document.querySelector('#sal-da-pagare') || {}).innerText || '').replace(/\u00a0/g, ' ') === t, atteso);

    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;
    // Pagina intera: la vista scorre dentro, quindi si allunga la finestra fino in fondo al contenuto.
    const scatta = async (t, nome, larghezza) => {
      if (!SCHERMATE) return;
      fs.mkdirSync(SCHERMATE, { recursive: true });
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp && window.temaApp.imposta(x), tema);
        const alto = await t.pagina.evaluate(() => Math.ceil(document.querySelector('#sal-corpo').getBoundingClientRect().bottom + 80));
        const altoFin = larghezza < 768 ? 844 : 864;
        await t.pagina.setViewportSize({ width: larghezza, height: Math.max(altoFin, alto) });
        await t.pagina.waitForTimeout(200);
        await t.pagina.screenshot({ path: require('path').join(SCHERMATE, `${nome}${larghezza}${tema === 'chiaro' ? 'Chiaro' : 'Scuro'}.png`), fullPage: true });
        await t.pagina.setViewportSize({ width: larghezza, height: altoFin });
      }
      await t.pagina.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    };

    registro.titolo('1 Correzioni spente: la pagina di oggi');
    await vai(F, scheda, '#sal-righe');
    registro.controlla('nessuna tabella delle correzioni, elenco a schede, totale 3.455,00 €',
      !(await f.$('#sal-tabella')) && (await f.$$eval('.sal-rt-riga', x => x.length)) > 0 && (await totale(f)) === '3.455,00 €', await totale(f));

    registro.titolo('2 Correzioni accese: la tabella');
    sal = accesa;
    await vai(F, scheda, '#sal-tabella tbody tr');
    const n0 = await f.$$eval('#sal-tabella tbody tr.sal-tc-riga', x => x.length);
    registro.controlla('6 righe, totale 3.455,00 €, «Va bene così per le 6 righe non ancora toccate»',
      n0 === 6 && (await totale(f)) === '3.455,00 €' && (await testo(f, '#sal-tc-va-bene-tutte')) === 'Va bene così per le 6 righe non ancora toccate', `${n0} ${await totale(f)}`);

    // Designer 20/12/2026: dove «Togli» e «Dividi» restano (passi 1 e 2) sono alti almeno 56 px. Previsione: sul codice di 4338e2c sono 36.
    const altezze = await f.$$eval('.sal-tc-azioni .btn', x => x.map(b => Math.round(b.getBoundingClientRect().height)));
    registro.controlla('«Togli», «Dividi» e gli altri pulsanti di riga sono alti almeno 56 px', altezze.length > 0 && altezze.every(h => h >= 55), altezze.join(','));
    await scatta(F, 'TabellaAperta', 1536);

    registro.titolo('3 Quantità corretta nella riga');
    await f.fill(`input[data-chiave="${CHIAVE_A}|3"][data-campo="quantita"]`, '25');
    await f.press(`input[data-chiave="${CHIAVE_A}|3"][data-campo="quantita"]`, 'Enter');
    await aspettaTotale(f, '3.382,50 €');
    const r3 = await riga(f, `${CHIAVE_A}|3`);
    const vicino = await f.$eval(`tr[data-chiave-riga="${CHIAVE_A}|3"] .sal-tc-salvata`, x => x.innerText.trim()).catch(() => '');
    registro.controlla('barra a metà: «Prossima riga da decidere», niente frase dello script; la scala vuota ha il segnaposto «scala» (0.72.0)',
      Boolean(await f.$('#sal-prossima')) && !(await f.$('#sal-bozza-da-script'))
      && (await f.$eval(`input[data-chiave="${CHIAVE_A}|1"][data-campo="scala"]`, x => x.placeholder)) === '', await testo(f, '#sal-barra'));
    registro.controlla('«Correzione salvata.» solo in alto (non sotto la voce), riga 3 a 362,50 € «corretta», totale 3.382,50 €',
      vicino === '' && (await testo(f, '#sal-esito')) === 'Correzione salvata.' && r3 && r3.importo === '362,50 €' && r3.segni.includes('Corretta') && (await totale(f)) === '3.382,50 €', `${JSON.stringify(r3)} ${await totale(f)}`);

    await scatta(F, 'QuantitaCorretta', 1536);
    // Tavola a viewport con l'avviso grigio «Correzione salvata.» in vista (richiesta del Responsabile, 21/12).
    if (SCHERMATE) {
      await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
      await f.evaluate(() => { const x = document.querySelector('#sal-esito'); if (x) x.scrollIntoView({ block: 'center' }); });
      await f.waitForTimeout(300);
      await f.screenshot({ path: require('path').join(SCHERMATE, 'AvvisoCorrezioneSalvata1536Chiaro.png') });
    }

    registro.titolo('4 Una riga aggiunta');
    await f.click('#sal-tc-aggiungi');
    await f.fill('#sal-tc-aggiungi-modulo [name=voce]', 'Piatto doccia di prova');
    await f.fill('#sal-tc-aggiungi-modulo [name=um]', 'cad');
    await f.fill('#sal-tc-aggiungi-modulo [name=quantita]', '2');
    await f.fill('#sal-tc-aggiungi-modulo [name=prezzo]', '50');
    const etichette = await f.$$eval('#sal-tc-aggiungi-modulo label', x => x.map(l => l.firstChild.textContent.trim()));
    registro.controlla('«Aggiungi» ha fase, attività e lavorazione, senza «LAV» a vista',
      ['Fase', 'Attività', 'Lavorazione'].every(t => etichette.includes(t)) && !etichette.some(t => /LAV/.test(t)), etichette.join(', '));
    await f.fill('#sal-tc-aggiungi-modulo [name=fase]', 'Finiture');
    await f.fill('#sal-tc-aggiungi-modulo [name=attivita]', 'Bagni');
    await scatta(F, 'AggiungiAperto', 1536);
    await f.click('#sal-tc-aggiungi-modulo [type=submit]');
    await aspettaTotale(f, '3.482,50 €');
    const aggiunta = await f.$$eval('tr.sal-tc-riga', x => x.filter(r => r.querySelector('td').innerText.trim() === '+').map(r => r.querySelector('[data-importo]').innerText.replace(/\u00a0/g, ' ').trim()));
    const faAggiunta = await f.$$eval('tr.sal-tc-riga', x => x.filter(r => r.querySelector('td').innerText.trim() === '+').map(r => ['fase', 'attivita'].map(c => r.querySelector(`[data-campo="${c}"]`).value).join('/')));
    registro.controlla('riga «+» da 100,00 € con Finiture/Bagni, totale 3.482,50 €', aggiunta.join() === '100,00 €' && faAggiunta.join() === 'Finiture/Bagni' && (await totale(f)) === '3.482,50 €', `${aggiunta} ${faAggiunta} ${await totale(f)}`);

    registro.titolo('5 Una riga divisa in due');
    await f.click(`.sal-tc-dividi[data-chiave="${CHIAVE_A}|2"]`);
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="1"] [name=quantita]', '12');
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="1"] [name=scala]', '1');
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="1"] [name=piano]', 'P1');
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=quantita]', '6');
    const manca = await testo(f, '#sal-tc-somma');
    const spento = await f.$eval('.sal-tc-modulo-dividi [type=submit]', x => x.disabled);
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=quantita]', '8');
    const torna = await testo(f, '#sal-tc-somma');
    const acceso = !(await f.$eval('.sal-tc-modulo-dividi [type=submit]', x => x.disabled));
    registro.controlla('«Le parti fanno 18 su 20.» spento, poi «Le parti fanno 20 su 20.» acceso',
      manca === 'Le parti fanno 18 su 20.' && spento && torna === 'Le parti fanno 20 su 20.' && acceso, `${manca} ${spento} | ${torna} ${acceso}`);
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=scala]', '1');
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=piano]', 'P2');
    await scatta(F, 'DividiAperto', 1536);
    await f.click('.sal-tc-modulo-dividi [type=submit]');
    await aspetta(f, k => Boolean(document.querySelector(`tr[data-chiave-riga="${k}/1"]`)), `${CHIAVE_A}|2`);
    const p1 = await riga(f, `${CHIAVE_A}|2/1`);
    const p2 = await riga(f, `${CHIAVE_A}|2/2`);
    registro.controlla('righe 2.1 e 2.2 da 174,00 e 116,00 €, la 2 non c\'è più, totale 3.482,50 €',
      p1 && p2 && p1.importo === '174,00 €' && p2.importo === '116,00 €' && !(await f.$(`tr[data-chiave-riga="${CHIAVE_A}|2"]`)) && (await totale(f)) === '3.482,50 €', `${JSON.stringify([p1, p2])} ${await totale(f)}`);
    // Dalla 0.72.0 le parti portano scala e piano nelle loro colonne.
    const codiciParti = await f.$$eval('tr.sal-tc-riga', x => x.filter(r => /\/[12]$/.test(r.dataset.chiaveRiga)).map(r => ['scala', 'piano'].map(c => r.querySelector(`[data-campo="${c}"]`).value).join('·')));
    registro.controlla('le parti hanno Scala e Piano nelle colonne: 1·P1 e 1·P2', codiciParti.join(',') === '1·P1,1·P2', codiciParti.join(','));

    registro.titolo('6 Una riga tolta');
    await f.click(`.sal-tc-togli[data-chiave="${CHIAVE_A}|6"]`);
    await aspettaTotale(f, '2.372,50 €');
    const r6 = await riga(f, `${CHIAVE_A}|6`);
    registro.controlla('riga 6 barrata a 1.110,00 € «tolta da questo SAL», totale 2.372,50 €',
      r6 && r6.importo === '1.110,00 €' && r6.segni.includes('tolta da questo SAL') && (await totale(f)) === '2.372,50 €', `${JSON.stringify(r6)} ${await totale(f)}`);

    registro.titolo('7 Va bene per il resto');
    const daToccare = await testo(f, '#sal-tc-va-bene-tutte');
    await f.click('#sal-tc-va-bene-tutte');
    await aspetta(f, () => /Righe tutte decise/.test((document.querySelector('#sal-barra') || {}).innerText || ''));
    registro.controlla('«Va bene così per le 3 righe…», poi «Righe tutte decise · 8 di 8» (passo 2), la frase «Righe decise: la bozza si prepara da sola, senza approvare.» al posto di «Approva», nessun «Va bene» rimasto',
      (await testo(f, '#sal-bozza-da-script')) === 'Righe decise: la bozza si prepara da sola, senza approvare.'
      && daToccare === 'Va bene così per le 3 righe non ancora toccate' && /Righe tutte decise/.test(await testo(f, '#sal-barra')) && /8 di 8/.test(await testo(f, '#sal-barra')) && Boolean(await f.$('#sal-bozza-da-script'))
      && !(await f.$('#sal-approva')) && (await f.$$eval('.sal-tc-va-bene', x => x.length)) === 0 && (await totale(f)) === '2.372,50 €', `${daToccare} | ${await testo(f, '#sal-barra')}`);

    await scatta(F, 'TutteDecise', 1536);

    registro.titolo('8 Cosa è scritto');
    const tipi = db.dati.map(x => x.Tipo).join(',');
    const vaBene = finte.dati.ValidazioniSalProva.filter(x => x.Esito === 'Va bene').length;
    registro.controlla('4 correzioni (quantita, aggiungi, dividi, togli) solo con la procedura; 3 «Va bene» nelle validazioni',
      tipi === 'quantita,aggiungi,dividi,togli' && db.stato.richieste.every(x => !/^\s*INSERT/i.test(x.testo)) && vaBene === 3, `${tipi} | ${vaBene}`);

    registro.titolo('9 Al telefono');
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO });
    await vai(T, scheda, '#sal-tabella tbody tr');
    const larghezza = await T.pagina.evaluate(() => document.documentElement.scrollWidth);
    const scorre = await T.pagina.$eval('.sal-tc-scorri', x => x.scrollWidth - x.clientWidth);
    const bassi = await T.pagina.$$eval('.sal-tc-azioni .btn', x => x.filter(b => b.getBoundingClientRect().height < 55.5).length);
    const pulsanti = await T.pagina.$$eval('.sal-tc-azioni .btn', x => x.length);
    const etich = await T.pagina.$eval(`tr[data-chiave-riga="${CHIAVE_A}|3"]`, tr => {
      const leggi = sel => { const x = tr.querySelector(sel); const b = x.querySelector('b'); const d = x.querySelector('.sal-tc-dich-tel');
        return { testo: `${b.innerText.trim()}|${d.innerText.replace(/\u00a0/g, ' ').trim()}`, stessaRiga: Math.abs(b.getBoundingClientRect().top - d.getBoundingClientRect().top) < 4 && d.getBoundingClientRect().left > b.getBoundingClientRect().right }; };
      return { q: leggi('.sal-tc-qta .sal-tc-etichetta-tel'), p: leggi('.sal-tc-prz .sal-tc-etichetta-tel'), nascoste: [...tr.querySelectorAll('td.sal-tc-dich')].every(td => getComputedStyle(td).display === 'none') };
    });
    registro.controlla('al telefono «Da pagare … dichiarata 30 m²» e «Prezzo … dichiarato 15,50 €» sulla riga dell\'etichetta',
      etich.q.testo === 'Da pagare|dichiarata 30 m²' && etich.p.testo === 'Prezzo|dichiarato 15,50 €' && etich.q.stessaRiga && etich.p.stessaRiga && etich.nascoste, JSON.stringify(etich));
    const pc = await f.$eval('.sal-tc-etichetta-tel', x => getComputedStyle(x).display);
    registro.controlla('da PC l\'etichetta del telefono non si vede', pc === 'none', pc);
    await scatta(T, 'Telefono', 390);
    registro.controlla('una scheda per riga: pagina e tabella larghe 390, pulsanti alti 56',
      larghezza <= 390 && scorre <= 0 && pulsanti > 0 && bassi === 0, `pagina ${larghezza}, scorre ${scorre}, pulsanti ${pulsanti}, bassi ${bassi}`);

    // Dal 19/12/2026 («Tutto dal generatore»): senza correzioni «Approva» scrive il segnale `bozza`; la pagina passa
    // al passo 3 «Bozza», stabile (anche ricaricando), senza pulsante e senza ora (Designer, 19/12/2026).
    registro.titolo('10 Senza correzioni: «Approva» scrive il segnale e la pagina va al passo 3');
    const db2 = dbMod.creaDatabaseSalFinto({ adesso: () => new Date() });
    sal = creaSal({ identita, liste, token: TOKEN, correzioni: creaDatabaseCorrezioni({ interroga: db2.interroga }) });
    await vai(F, scheda, '#sal-tabella tbody tr');
    if (await f.$('#sal-tc-va-bene-tutte')) await f.click('#sal-tc-va-bene-tutte');
    await aspetta(f, () => /Righe tutte decise/.test((document.querySelector('#sal-barra') || {}).innerText || ''));
    registro.controlla('«Righe tutte decise · 6 di 6» e «Approva» presente, senza la frase delle righe corrette',
      /Righe tutte decise\s+6 di 6/.test(await testo(f, '#sal-barra')) && Boolean(await f.$('#sal-approva')) && !(await f.$('#sal-bozza-da-script')), await testo(f, '#sal-barra'));
    await f.click('#sal-approva');
    await aspetta(f, () => /Bozza in preparazione/.test((document.querySelector('#sal-barra') || {}).innerText || ''));
    const conferma = await testo(f, '#sal-esito');
    const passo3 = await f.$eval('li[data-passo="3"]', x => x.dataset.stato).catch(() => '');
    registro.controlla('al tocco «✓ Approvato», fascia a «3 Bozza», «Approva» sparito, barra «Bozza in preparazione: il PDF compare qui.»',
      conferma === '✓ Approvato' && passo3 === 'adesso' && !(await f.$('#sal-approva')) && (await testo(f, '#sal-barra-quando')) === 'Bozza in preparazione: il PDF compare qui.',
      `${conferma} | ${passo3} | ${await testo(f, '#sal-barra')}`);
    await scatta(F, 'PaginaSegnaleScritto', 1536);
    const confermaSparita = await aspetta(f, () => !document.querySelector('#sal-esito'), null, 6000);
    registro.controlla('«✓ Approvato» sparisce da solo dopo 3 secondi (non resta)', confermaSparita, String(confermaSparita));
    const testiBarra = await testo(f, '#sal-barra');
    registro.controlla('nella pagina niente «Claude», «generatore» né tempi («minuti», «quarto d\'ora»)', !/claude|generatore|minut|quarto d/i.test(await testo(f, '#sal-corpo')), testiBarra);
    const segnali = db2.dati.filter(x => x.Tipo === 'bozza');
    const richiesteBozza = finte.dati.RichiesteGiroSalProva.filter(x => x.Tipo === 'PreparaBozza');
    registro.controlla('1 segnale `bozza` sul conteggio (valori vuoti), scritto con la procedura, nessuna richiesta PreparaBozza',
      segnali.length === 1 && segnali[0].ChiaveConteggio === CHIAVE_A && segnali[0].Valori === '{}' && richiesteBozza.length === 0 && db2.stato.richieste.every(x => !/^\s*INSERT/i.test(x.testo)),
      `${segnali.length} | ${richiesteBozza.length}`);
    // Stato stabile: ricaricando la pagina si è ancora al passo 3, senza pulsante; nessun secondo evento possibile.
    await vai(F, scheda, '#sal-barra');
    registro.controlla('ricaricando: ancora al passo 3, senza «Approva», e nessun secondo segnale',
      (await f.$eval('li[data-passo="3"]', x => x.dataset.stato)) === 'adesso' && !(await f.$('#sal-approva')) && db2.dati.filter(x => x.Tipo === 'bozza').length === 1, String(db2.dati.length));
    // Il motivo del giro (ConteggiSal.MotivoStato), 0.72.1 (Designer 19/12/2026 19:34; contratto del SAL, commit 7cc3c54).
    // PREVISIONE, scritta prima: vuoto → nessuna frase nella fascia; con una frase del contratto la pagina mostra la frase intera
    // come primo avviso DENTRO la testata (dopo la fascia dei passi, prima del totale), mai come riquadro a sé; passo 3 resta «adesso»;
    // «SAL in PDF» e «Il nostro SAL»: «Bozza ferma» (correggi, ripristina, ufficio, fuori contratto) o «In coda» (da rifare), mai «In preparazione»;
    // barra a destra: «Tocca a te» / «Tocca all'ufficio» / «In coda dal GG/MM alle hh:mm»; «Da fare»: parola «3 · Bozza ferma» con ▲, tocca
    // Te / Ufficio / Giro dei SAL, pulsante «Correggi la riga 3» che porta alla riga 3 (solo per correggi), «Apri il SAL» per le righe indicate
    // e per il fuori contratto, nessun pulsante per ufficio e coda; tocca a te conta solo per correggi e ripristina; mai «Claude» né «generatore».
    registro.controlla('motivo vuoto: nessuna frase nella fascia del passo 3', !(await f.$('#sal-bozza-motivo-giro')), '');
    // «Documenti del SAL» al passo 3, finché il PDF non c'è: «In preparazione» (Designer, 19/12/2026, punto A).
    const docPasso3 = [await testo(f, '[data-documento="pdf"]'), await testo(f, '[data-documento="bozza"]')];
    registro.controlla('«Documenti del SAL» al passo 3 senza motivo: «SAL in PDF» e «Il nostro SAL» dicono «In preparazione», non «Non ancora creato»',
      docPasso3.every(x => /In preparazione/.test(x) && !/Non ancora creato/.test(x)), docPasso3.join(' | '));
    const MOTIVI = [
      { nome: 'Correggi', frase: 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 3.', stato: 'correggi', doc: 'Bozza ferma', barra: 'Tocca a te', parola: '3 · Bozza ferma', tocca: 'Te', bottone: 'Correggi la riga 3', riga: '3', conta: true },
      { nome: 'RigheIndicate', frase: 'Bozza ferma: le parti non fanno la quantità. Correggi le righe indicate.', stato: 'correggi', doc: 'Bozza ferma', barra: 'Tocca a te', parola: '3 · Bozza ferma', tocca: 'Te', bottone: 'Apri il SAL', riga: '', conta: true },
      { nome: 'Ripristina', frase: 'Bozza ferma: la riga è divisa due volte. Ripristina la riga 5.', stato: 'ripristina', doc: 'Bozza ferma', barra: 'Tocca a te', parola: '3 · Bozza ferma', tocca: 'Te', bottone: 'Ripristina la riga 5', riga: '5', conta: true },
      { nome: 'Ufficio', frase: 'Bozza ferma: il PDF non si è fatto. Ci pensa l\'ufficio.', stato: 'ufficio', doc: 'Bozza ferma', barra: 'Tocca all\'ufficio', parola: '3 · Bozza ferma', tocca: 'Ufficio', bottone: '', riga: '', conta: false },
      { nome: 'Coda', frase: 'Bozza da rifare: una riga è cambiata dopo il controllo. In coda dal 20/12 alle 09:15.', stato: 'coda', doc: 'In coda', barra: 'In coda dal 20/12 alle 09:15', parola: '3 · Bozza', tocca: 'Giro dei SAL', bottone: '', riga: '', conta: false },
      { nome: 'FuoriContratto', frase: 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 3 e si rifà da sola.', stato: 'fuori', doc: 'Bozza ferma', barra: 'Tocca all\'ufficio', parola: '3 · Bozza ferma', tocca: 'Ufficio', bottone: 'Apri il SAL', riga: '', conta: false },
    ];
    for (const m of MOTIVI) {
      finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A).MotivoStato = m.frase;
      await vai(F, scheda, '#sal-barra');
      const avviso = await f.$eval('#sal-bozza-motivo-giro', x => ({
        testo: x.querySelector('b').innerText.trim(), dentroTestata: Boolean(x.closest('.sal-pagina-testa')),
        dopoFascia: Boolean(x.previousElementSibling && x.previousElementSibling.id === 'sal-fascia'), classe: x.className, stato: x.dataset.bozza,
      })).catch(() => null);
      registro.controlla(`motivo «${m.nome}»: la frase così com'è, primo avviso dentro la testata sotto la fascia, ${m.stato === 'coda' ? 'grigio' : 'in ambra'}`,
        avviso && avviso.testo === m.frase && avviso.dentroTestata && avviso.dopoFascia && avviso.stato === m.stato
        && (m.stato === 'coda' ? /avviso-info/.test(avviso.classe) : /avviso-attenzione/.test(avviso.classe)), JSON.stringify(avviso));
      const docs = [await testo(f, '[data-documento="pdf"]'), await testo(f, '[data-documento="bozza"]')];
      registro.controlla(`motivo «${m.nome}»: i documenti dicono «${m.doc}», non «In preparazione» né «Non ancora creato»`,
        docs.every(x => x.includes(m.doc) && !/In preparazione|Non ancora creato/.test(x)), docs.join(' | '));
      registro.controlla(`motivo «${m.nome}»: barra a destra «${m.barra}», passo 3 «adesso», niente riquadro a sé, niente «Claude» né «generatore»`,
        (await testo(f, '#sal-barra-quando')) === m.barra && (await f.$eval('li[data-passo="3"]', x => x.dataset.stato)) === 'adesso'
        && (await f.$$eval('#sal-bozza-motivo-giro', x => x.length)) === 1 && !/claude|generatore/i.test(await testo(f, '#sal-corpo')), await testo(f, '#sal-barra'));
      if (m.nome === 'Ufficio') {
        // 0.72.1, Designer 20/12/2026, punti 3 e 4 (previsione scritta prima, sul codice di 1a9d306 i due controlli falliscono):
        // «Righe del SAL» a bozza ferma con «Ci pensa l'ufficio» (sola lettura): ogni riga ha in «Fase · attività · lavorazione» un valore solo, centrato,
        // «Fase › Attività › Lavorazione» (due «›», nessun campo, «—» per ciò che manca); «N.» e «Voce del fornitore» sono centrati,
        // intestazione e dati: il testo di «N.» sta a meno di 6 px dal centro della sua colonna.
        const colonne = await f.$$eval('#sal-tabella tbody tr.sal-tc-riga', righe => righe.map(r => {
          const c = r.querySelector('td.sal-tc-codifica');
          const t = c.innerText.replace(/\s+/g, ' ').trim();
          return { t, campi: c.querySelectorAll('input').length, allinea: getComputedStyle(c).textAlign, separatori: (t.match(/›/g) || []).length };
        }));
        registro.controlla('«Righe del SAL» a bozza ferma: «Fase › Attività › Lavorazione» come valore unico centrato, senza campi, in ogni riga',
          colonne.length === 6 && colonne.every(x => x.separatori === 2 && x.campi === 0 && x.allinea === 'center'), JSON.stringify(colonne));
        const centri = await f.$eval('#sal-tabella', tab => {
          const medio = (el, testo) => {
            const rg = document.createRange(); rg.selectNodeContents(testo || el);
            const a = rg.getBoundingClientRect(); const b = el.getBoundingClientRect();
            return Math.abs((a.left + a.right) / 2 - (b.left + b.right) / 2);
          };
          const th = [...tab.querySelectorAll('thead th')]; const td = tab.querySelector('tbody tr.sal-tc-riga').children;
          return {
            thN: getComputedStyle(th[0]).textAlign, thVoce: getComputedStyle(th[1]).textAlign, tdN: getComputedStyle(td[0]).textAlign, tdVoce: getComputedStyle(td[1]).textAlign,
            scartoN: Math.round(medio(td[0])), scartoThN: Math.round(medio(th[0])), larghezzaN: Math.round(td[0].getBoundingClientRect().width),
          };
        });
        registro.controlla('«N.» e «Voce del fornitore» centrati (intestazione e dati); «N.» visibilmente al centro della sua colonna (scarto sotto 6 px)',
          centri.thN === 'center' && centri.thVoce === 'center' && centri.tdN === 'center' && centri.tdVoce === 'center' && centri.scartoN < 6 && centri.scartoThN < 6, JSON.stringify(centri));
        await scatta(F, 'RigheDelSalSolaLettura', 1536);
      }
      if (['Correggi', 'Ufficio', 'Coda'].includes(m.nome)) await scatta(F, `Pagina${m.nome === 'Correggi' ? 'FermaCorreggi' : m.nome === 'Ufficio' ? 'FermaUfficio' : 'DaRifareInCoda'}`, 1536);
      await vai(F, '#/sal?filtro=tutti', `tr[data-sal="${CHIAVE_A}"]`);
      const riga = await f.$eval(`tr[data-sal="${CHIAVE_A}"]`, x => ({
        passo: x.dataset.passo, parola: (x.querySelector('.sal-df-parola') || {}).innerText, tocca: (x.querySelector('.sal-df-tocca') || {}).innerText,
        bottoni: [...x.querySelectorAll('button, a.btn')].map(b => ({ t: b.innerText.trim(), h: b.getAttribute('href') || '' })),
        comando: ((x.querySelector('.sal-df-comando') || {}).innerText || '').trim(), attenzione: Boolean(x.querySelector('.sal-df-attenzione')), teDati: x.dataset.toccaATe,
      })).catch(() => null);
      const attesoBottoni = m.bottone ? [m.bottone] : [];
      registro.controlla(`«Da fare» (${m.nome}): «${m.parola}»${m.stato === 'coda' ? '' : ' con ▲'}, tocca a ${m.tocca}, ${m.bottone ? `pulsante «${m.bottone}»${m.riga ? ' che porta alla riga ' + m.riga : ''}` : 'nessun pulsante'}`,
        riga && riga.passo === '3' && riga.parola === (m.stato === 'coda' ? m.parola : `▲ ${m.parola}`) && riga.tocca === m.tocca && riga.attenzione === (m.stato !== 'coda')
        && JSON.stringify(riga.bottoni.map(b => b.t)) === JSON.stringify(attesoBottoni)
        && (!m.riga || riga.bottoni[0].h.includes('riga=' + m.riga)) && (m.bottone || riga.comando === (m.stato === 'ufficio' ? 'Bozza ferma' : 'Bozza in preparazione')), JSON.stringify(riga));
      const conteggio = await f.$eval('.sal-filtro-btn[data-filtro="te"]', x => x.innerText).catch(() => '');
      registro.controlla(`«Da fare» (${m.nome}): «Tocca a te» ${m.conta ? 'conta questo SAL' : 'non lo conta'}`, riga && riga.teDati === String(m.conta) && (m.conta ? /· [1-9]/.test(conteggio) : true), `${conteggio} | ${riga && riga.teDati}`);
      if (m.nome === 'Correggi') await scatta(F, 'DaFareFerma', 1536);
      if (m.nome === 'Correggi') {
        // «Correggi la riga 3» porta alla pagina con la riga 3 messa in vista (una volta sola).
        await f.click(`tr[data-sal="${CHIAVE_A}"] a.sal-df-azione`);
        await aspetta(f, () => Boolean(document.querySelector('tr[data-riga="3"].sal-riga-chiesta')));
        registro.controlla('«Correggi la riga 3»: la pagina del SAL evidenzia la riga 3', Boolean(await f.$('tr[data-riga="3"].sal-riga-chiesta')), '');
      }
    }
    // 0.72.1, correzione della riga a bozza ferma (ritorno del SAL del 20/12/2026, strada 1; Responsabile App, B1–B4).
    // PREVISIONE, scritta prima (sul codice di 4338e2c B1 e B2 falliscono: si apriva tutta la tabella, con «Togli», «Dividi» e «Aggiungi una riga»;
    // Designer 20/12/2026, 14:45: al passo 3 si apre SOLO la riga N):
    //  B1 con «Correggi la riga 3.» e chi supervisiona: i campi (8: scala, piano, alloggio, fase, attività, lavorazione, quantità, prezzo) sono tutti nella riga 3, le altre
    //     cinque righe sono a sola lettura col valore unico; nessun «Togli», «Dividi», «Va bene» né «Aggiungi una riga»;
    //     con «Ripristina la riga 5.»: nessun campo, un solo pulsante «Ripristina la riga 5» sulla riga 5, alto almeno 56 px;
    //     con «Correggi le righe indicate.» (il giro non dice quali): nessuna riga aperta; ufficio, coda, fuori contratto: tutto spento;
    //  B2 il pulsante «Correggi la riga 3» (o «Ripristina la riga 5») sta a destra della frase; al tocco la riga è evidenziata e, per «Correggi», il suo primo campo ha il fuoco;
    //  B3 scrivere la quantità della riga 3 salva una correzione normale `quantita` sulla riga 3: nessun segnale `bozza` in più, nessuna validazione in più,
    //     stato del conteggio invariato (nessun gesto della tabella scrive una validazione);
    //  B4 subito dopo la fascia dice «Correzione salvata: la bozza si rifà da sola.» in grigio, ed è l'UNICA volta che «Correzione salvata» compare (niente fascia in testa,
    //     niente verde nella riga, niente «Modifiche»); barra «In coda», nessun pulsante né campo; «Da fare»: «3 · Bozza», Giro dei SAL, non conta in «Tocca a te»;
    //     quando il giro ripassa (UltimoGiro dopo la correzione) con la stessa frase torna «ferma» col pulsante.
    const contA = finte.dati.ConteggiSalProva.find(x => x.Title === CHIAVE_A);
    const FERMA3 = 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 3.';
    const campiAperti = () => f.$$eval('#sal-tabella input.sal-cella', x => x.filter(i => !i.disabled).map(i => (i.closest('tr') || {}).dataset.riga));
    registro.titolo('Correzione a bozza ferma');
    for (const [nome, frase, attesi] of [['Correggi', FERMA3, { campi: 8, riga: '3', ripristina: 0 }], ['Ripristina', 'Bozza ferma: la riga è divisa due volte. Ripristina la riga 5.', { campi: 0, riga: '5', ripristina: 1 }],
      ['Dividi', 'Bozza ferma: le parti non fanno la quantità della riga. Correggi la riga 3.', { campi: 8, riga: '3', ripristina: 0, dividi: 1 }],
      ['RigheIndicate', 'Bozza ferma: le parti non fanno la quantità. Correggi le righe indicate.', { campi: 0, riga: '', ripristina: 0 }],
      ['Ufficio', 'Bozza ferma: il PDF non si è fatto. Ci pensa l\'ufficio.', { campi: 0, riga: '', ripristina: 0 }], ['Coda', 'Bozza da rifare: una riga è cambiata dopo il controllo. In coda dal 20/12 alle 09:15.', { campi: 0, riga: '', ripristina: 0 }],
      ['FuoriContratto', 'Bozza ferma: la riga è senza quantità o prezzo. Correggi la riga 3 e si rifà da sola.', { campi: 0, riga: '', ripristina: 0 }]]) {
      contA.MotivoStato = frase;
      await vai(F, scheda, '#sal-barra');
      const aperti = await campiAperti();
      const comandi = await f.$eval('#sal-tabella', t => ({
        togli: t.querySelectorAll('.sal-tc-togli').length, dividi: t.querySelectorAll('.sal-tc-dividi').length, dividiRiga: [...t.querySelectorAll('.sal-tc-dividi')].map(b => ({ riga: b.closest('tr').dataset.riga, h: Math.round(b.getBoundingClientRect().height) })), vaBene: t.querySelectorAll('.sal-tc-va-bene').length,
        ripristina: [...t.querySelectorAll('.sal-tc-ripristina')].map(b => ({ t: b.innerText.trim(), riga: b.closest('tr').dataset.riga, h: Math.round(b.getBoundingClientRect().height) })),
        percorsi: t.querySelectorAll('td.sal-tc-percorso').length,
      }));
      const aggiungi = await f.$$eval('#sal-tc-aggiungi, #sal-tc-va-bene-tutte', x => x.length);
      registro.controlla(`B1 «${nome}»: al passo 3 ${attesi.campi ? 'i campi sono solo nella riga ' + attesi.riga : attesi.ripristina ? 'nessun campo e il solo pulsante «Ripristina la riga ' + attesi.riga + '»' : 'nessuna riga si apre'}; niente «Togli», «Va bene», «Aggiungi una riga»${attesi.dividi ? ' e «Dividi» solo sulla riga ' + attesi.riga + ' (56 px)' : ' né «Dividi»'}`,
        (await f.$eval('li[data-passo="3"]', x => x.dataset.stato)) === 'adesso' && aperti.length === attesi.campi && aperti.every(x => x === attesi.riga)
        && comandi.togli === 0 && comandi.dividi === (attesi.dividi || 0) && (!attesi.dividi || (comandi.dividiRiga[0].riga === attesi.riga && comandi.dividiRiga[0].h >= 55)) && comandi.vaBene === 0 && aggiungi === 0 && comandi.ripristina.length === attesi.ripristina
        && (!attesi.ripristina || (comandi.ripristina[0].t === 'Ripristina la riga ' + attesi.riga && comandi.ripristina[0].riga === attesi.riga && comandi.ripristina[0].h >= 55))
        && comandi.percorsi === 6 - (attesi.campi ? 1 : 0), JSON.stringify({ aperti, comandi, aggiungi }));
      const bott = await f.$eval('#sal-bozza-vai-riga', b => {
        const av = b.closest('.avviso').getBoundingClientRect(); const fr = b.closest('.avviso').querySelector('b').getBoundingClientRect(); const r = b.getBoundingClientRect();
        return { t: b.innerText.trim(), secondario: b.classList.contains('btn-secondario'), aDestra: r.left > fr.right - 1, stessaFascia: r.top >= av.top - 1 && r.bottom <= av.bottom + 1 };
      }).catch(() => null);
      const conPulsante = nome === 'Correggi' || nome === 'Dividi' || nome === 'Ripristina';
      registro.controlla(`B2 «${nome}»: ${conPulsante ? 'pulsante secondario a destra della frase, nella fascia' : 'nessun pulsante di riga'}`,
        conPulsante ? bott && bott.t === (nome === 'Ripristina' ? 'Ripristina la riga 5' : 'Correggi la riga 3') && bott.secondario && bott.aDestra && bott.stessaFascia : bott === null, JSON.stringify(bott));
      if (conPulsante) {
        await f.click('#sal-bozza-vai-riga');
        const evid = await aspetta(f, k => Boolean(document.querySelector(`tr[data-riga="${k}"].sal-riga-chiesta`)), attesi.riga);
        const fuoco = await f.evaluate(k => { const i = document.querySelector(`tr[data-riga="${k}"] input.sal-cella`); return Boolean(i) && document.activeElement === i; }, attesi.riga);
        registro.controlla(`B2 «${nome}»: al tocco la riga ${attesi.riga} è evidenziata${nome !== 'Ripristina' ? ' e il suo primo campo ha il fuoco' : ''}`, evid && (nome !== 'Ripristina' ? fuoco : true), `${evid} ${fuoco}`);
        if (nome === 'Dividi') {
          await f.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(x => { if (x.scrollTop) x.scrollTop = 0; }); });
          await scatta(F, 'FermaDividi', 1536);
          await f.click('.sal-tc-dividi');
          const parti = await aspetta(f, () => document.querySelectorAll('.sal-tc-modulo-dividi .sal-tc-parte').length === 2);
          registro.controlla('Dividi sulla riga 3: si apre il modulo con due parti e «Dividi la riga» spento finché le parti non tornano', parti && await f.$eval('.sal-tc-modulo-dividi [type=submit]', x => x.disabled), '');
          await scatta(F, 'FermaDividiAperto', 1536);
        }
      }
    }
    // B3 e B4 sul caso «Correggi la riga 3».
    contA.MotivoStato = FERMA3;
    await vai(F, `${scheda}&riga=3`, '#sal-barra');
    await aspetta(f, () => Boolean(document.querySelector('tr[data-riga="3"].sal-riga-chiesta')));
    await f.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(x => { if (x.scrollTop) x.scrollTop = 0; }); }); // la tavola parte dall'alto: si vedono la frase e il pulsante
    await scatta(F, 'FermaCampiAccesi', 1536);
    const prima = { eventi: db2.dati.length, bozze: db2.dati.filter(x => x.Tipo === 'bozza').length, validazioni: finte.dati.ValidazioniSalProva.length, stato: contA.Stato };
    const campoQ = `tr[data-chiave-riga="${CHIAVE_A}|3"] input[data-campo="quantita"]`;
    await f.fill(campoQ, '25');
    await f.press(campoQ, 'Enter');
    await aspetta(f, () => Boolean(document.querySelector('#sal-bozza-motivo-giro[data-bozza="coda"]')));
    const dopo = { eventi: db2.dati.length, bozze: db2.dati.filter(x => x.Tipo === 'bozza').length, validazioni: finte.dati.ValidazioniSalProva.length, stato: contA.Stato };
    const nuova = db2.dati.filter(x => x.Tipo === 'quantita');
    registro.controlla('B3 la correzione è una `quantita` normale sulla riga 3; nessun segnale `bozza` in più, nessuna validazione in più, stato del conteggio invariato',
      dopo.eventi === prima.eventi + 1 && nuova.length === 1 && nuova[0].ChiaveRiga === `${CHIAVE_A}|3` && dopo.bozze === prima.bozze && dopo.validazioni === prima.validazioni && dopo.stato === prima.stato
      && db2.stato.richieste.every(x => !/^\s*INSERT/i.test(x.testo)), JSON.stringify({ prima, dopo }));
    const coda = await f.$eval('#sal-bozza-motivo-giro', x => ({ testo: x.innerText.replace(/^[○▲]\s*/, '').trim(), info: /avviso-info/.test(x.className), bottone: Boolean(x.querySelector('button')) }));
    registro.controlla('B4 dopo la correzione: «Correzione salvata: la bozza si rifà da sola.» in grigio, barra «In coda», nessun pulsante né campo, passo 3 ancora «adesso»',
      coda.testo === 'Correzione salvata: la bozza si rifà da sola.' && coda.info && !coda.bottone && (await testo(f, '#sal-barra-quando')) === 'In coda' && (await campiAperti()).length === 0
      && (await f.$eval('li[data-passo="3"]', x => x.dataset.stato)) === 'adesso' && !/claude|generatore/i.test(await testo(f, '#sal-corpo')), JSON.stringify(coda));
    await f.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(x => { if (x.scrollTop) x.scrollTop = 0; }); }); // la tavola parte dall'alto: si vedono la frase e il pulsante
    const volte = await f.evaluate(() => ({ testo: (document.querySelector('#sal-corpo').innerText.match(/Correzione salvata/g) || []).length, esito: Boolean(document.querySelector('#sal-esito')), verde: Boolean(document.querySelector('.sal-tc-salvata')), modifiche: /Modifiche:/.test(document.querySelector('#sal-corpo').innerText) }));
    registro.controlla('B4 «Correzione salvata» compare una volta sola (l\'avviso grigio): niente fascia in testa, niente verde nella riga, niente «Modifiche»', volte.testo === 1 && !volte.esito && !volte.verde && !volte.modifiche, JSON.stringify(volte));
    await scatta(F, 'DopoCorrezioneInCoda', 1536);
    await vai(F, '#/sal?filtro=tutti', `tr[data-sal="${CHIAVE_A}"]`);
    const rigaCoda = await f.$eval(`tr[data-sal="${CHIAVE_A}"]`, x => ({
      parola: (x.querySelector('.sal-df-parola') || {}).innerText, tocca: (x.querySelector('.sal-df-tocca') || {}).innerText, bottoni: x.querySelectorAll('button, a.btn').length, teDati: x.dataset.toccaATe,
    })).catch(() => null);
    registro.controlla('B4 «Da fare» dopo la correzione: «3 · Bozza», tocca al Giro dei SAL, nessun pulsante, non conta in «Tocca a te»',
      rigaCoda && rigaCoda.parola === '3 · Bozza' && rigaCoda.tocca === 'Giro dei SAL' && rigaCoda.bottoni === 0 && rigaCoda.teDati === 'false', JSON.stringify(rigaCoda));
    // Il giro ripassa dopo la correzione e scrive ancora la stessa frase: torna ferma, col pulsante.
    contA.UltimoGiro = new Date(Date.now() + 3600000).toISOString();
    await vai(F, scheda, '#sal-barra');
    registro.controlla('B4 il giro ripassa dopo la correzione con la stessa frase: torna «ferma», col pulsante «Correggi la riga 3»',
      (await f.$eval('#sal-bozza-motivo-giro', x => x.dataset.bozza)) === 'correggi' && (await testo(f, '#sal-bozza-vai-riga')) === 'Correggi la riga 3', await testo(f, '#sal-bozza-motivo-giro'));
    // Riga già divisa (la 2, divisa qui) con «le parti non fanno la quantità della riga»: «Dividi» sulla parte 1, il modulo si apre con le parti salvate (12 e 8, scala e piano).
    const FRASE2 = 'Bozza ferma: le parti non fanno la quantità della riga. Correggi la riga 2.';
    contA.MotivoStato = FRASE2;
    // Prima la riga 2 si divide dall'app (12 + 8); poi il giro ripassa con la stessa frase e la riga è già divisa.
    await vai(F, scheda, '#sal-barra');
    await f.click(`.sal-tc-dividi[data-chiave="${CHIAVE_A}|2"]`);
    for (const [n, q, sc, pi] of [[1, '12', '1', 'P1'], [2, '8', '1', 'P2']]) for (const [c, v] of [['quantita', q], ['scala', sc], ['piano', pi]]) await f.fill(`.sal-tc-modulo-dividi .sal-tc-parte[data-parte="${n}"] [name=${c}]`, v);
    await f.click('.sal-tc-modulo-dividi [type=submit]');
    await aspetta(f, () => Boolean(document.querySelector('#sal-bozza-motivo-giro[data-bozza="coda"]')));
    contA.UltimoGiro = new Date(Date.now() + 7200000).toISOString();
    await vai(F, scheda, '#sal-barra');
    const aperteDiv = await f.$$eval('#sal-tabella input.sal-cella', x => x.filter(i => !i.disabled).map(i => i.closest('tr').dataset.chiaveRiga.split('|').pop()));
    const dividiDiv = await f.$$eval('.sal-tc-dividi', x => x.map(b => ({ riga: b.closest('tr').dataset.chiaveRiga.split('|').pop(), h: Math.round(b.getBoundingClientRect().height) })));
    registro.titolo('Dividi su una riga già divisa');
    registro.controlla('C1 campi solo nelle parti della riga 2; un solo «Dividi» (56 px) sulla parte 2/1', aperteDiv.length > 0 && aperteDiv.every(x => /^2\/[12]$/.test(x)) && dividiDiv.length === 1 && dividiDiv[0].riga === '2/1' && dividiDiv[0].h >= 55, JSON.stringify({ aperteDiv, dividiDiv }));
    await f.click('.sal-tc-dividi');
    await aspetta(f, () => document.querySelectorAll('.sal-tc-modulo-dividi .sal-tc-parte').length >= 2);
    const salvateModulo = await f.$$eval('.sal-tc-modulo-dividi .sal-tc-parte', x => x.map(p => ['quantita', 'scala', 'piano'].map(c => p.querySelector('[name=' + c + ']').value).join('·')));
    registro.controlla('C2 il modulo si apre con le parti salvate: 12·1·P1 e 8·1·P2', salvateModulo.join(',') === '12·1·P1,8·1·P2', salvateModulo.join(','));
    const segnaposti = await f.$$eval('.sal-tc-modulo-dividi input[name=scala], .sal-tc-modulo-dividi input[name=piano], .sal-tc-modulo-dividi input[name=unita]', x => x.filter(i => i.placeholder).length);
    registro.controlla('C3 niente segnaposto in scala, piano e alloggio del modulo', segnaposti === 0, String(segnaposti));
    const somma = async () => f.$eval('#sal-tc-somma', x => ({ t: x.innerText.trim(), torna: x.dataset.torna, size: getComputedStyle(x).fontSize, colore: getComputedStyle(x).color, fondo: getComputedStyle(x).backgroundColor, spento: document.querySelector('.sal-tc-modulo-dividi [type=submit]').disabled }));
    const s20 = await somma();
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=quantita]', '5');
    const s17 = await somma();
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=quantita]', '');
    const s1 = await somma();
    registro.controlla('C4 sotto le parti: «Le parti fanno 20 su 20.» (acceso), «Le parti fanno 17 su 20.» (spento, ambra con fondo), «Servono almeno due parti.» (spento); 15 px',
      s20.t === 'Le parti fanno 20 su 20.' && !s20.spento && s20.torna === 'si' && s17.t === 'Le parti fanno 17 su 20.' && s17.spento && s17.fondo !== 'rgba(0, 0, 0, 0)' && s17.colore !== s20.colore
      && s1.t === 'Servono almeno due parti.' && s1.spento && s20.size === '15px', JSON.stringify({ s20, s17, s1 }));
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="2"] [name=quantita]', '5');
    await f.fill('.sal-tc-modulo-dividi .sal-tc-parte[data-parte="1"] [name=quantita]', '15');
    const eventiPrima = db2.dati.filter(x => ['ripristina', 'dividi'].includes(x.Tipo)).length;
    await f.click('.sal-tc-modulo-dividi [type=submit]');
    await aspetta(f, () => Boolean(document.querySelector('#sal-bozza-motivo-giro[data-bozza="coda"]')));
    const nuoveDiv = db2.dati.filter(x => ['ripristina', 'dividi'].includes(x.Tipo)).slice(eventiPrima).map(x => x.Tipo);
    registro.controlla('C5 «Dividi la riga» su una riga già divisa scrive «ripristina» e poi «dividi»; la bozza va «in coda»', nuoveDiv.join() === 'ripristina,dividi', nuoveDiv.join());
    await scatta(F, 'DividiParti', 1536);
    contA.UltimoGiro = '2026-12-09T18:58:00Z';
    contA.UltimoGiro = '2026-12-09T18:58:00Z';
    contA.MotivoStato = '';
    // «Da fare» senza motivo: la riga è a «3 · Bozza», nessun pulsante, «Passo successivo» dice «Bozza in preparazione» (senza ripetere il giro), senza ora.
    await vai(F, '#/sal?filtro=tutti', `tr[data-sal="${CHIAVE_A}"]`);
    const rigaDaFare = await f.$eval(`tr[data-sal="${CHIAVE_A}"]`, x => ({
      passo: x.dataset.passo, parola: (x.querySelector('.sal-df-parola') || {}).innerText, tocca: (x.querySelector('.sal-df-tocca') || {}).innerText,
      bottoni: x.querySelectorAll('button, a.btn').length, comando: (x.querySelector('.sal-df-comando') || {}).innerText,
    })).catch(() => null);
    registro.controlla('«Da fare» senza motivo: riga a «3 · Bozza», «Tocca a» Giro dei SAL, «Passo successivo» «Bozza in preparazione», nessun pulsante',
      rigaDaFare && rigaDaFare.passo === '3' && rigaDaFare.parola === '3 · Bozza' && rigaDaFare.tocca === 'Giro dei SAL' && rigaDaFare.bottoni === 0 && rigaDaFare.comando.trim() === 'Bozza in preparazione', JSON.stringify(rigaDaFare));
    await scatta(F, 'DaFareBozza', 1536);
    await vai(T, scheda, '#sal-barra');
    await scatta(T, 'PaginaSegnaleScritto', 390);

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    // I due 409 sono le risposte `bozza_da_script` ai due tocchi su «Approva» (caso 10): per l'app sono un esito buono, il browser le conta fra gli errori di rete.
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 409 (Conflict)']);
    for (const x of tutti) await x.contesto.close();
  },
};
