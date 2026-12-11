// Collaudo 56 — Stato fatture: correzioni della prova «a occhi nuovi»
// (0.62.0, parte A; ritorno della prova dell'08/12/2026, rilievi 58, 59, 61, 63).
//
// Stesso banco del collaudo 53: le funzioni vere su tabelle in memoria, la
// lista dello Stato fatture finta (righe inventate), la lista delle
// validazioni finta e un PDF inventato. Persone inventate: «Amministratore di
// prova» (amministra) e «Validatore Gamma».
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.61.0 i casi marcati
// «nuovo» falliscono):
//  58  F da PC cerca un fornitore e apre la scheda: la linguetta corrente resta
//      «Cerca le fatture» (nuovo) e c'è «‹ Torna ai risultati» (nuovo);
//  59  dalla scheda l'indietro del browser riporta ai risultati: il campo
//      Fornitore ha ancora il nome e la tabella ha le stesse righe (nuovo); lo
//      stesso con «Torna ai risultati»; al telefono l'indietro ritrova i
//      risultati (nuovo); ricaricando la pagina si riparte dal modulo vuoto;
//  61  F sceglie «Da rivedere», scrive una nota e gira la fattura a G: dopo il
//      giro scelta e nota sono ancora lì (nuovo); «Valida di nuovo» ha «Annulla»
//      (nuovo), che richiude senza un salvataggio nuovo;
//  63  G valida l'unica fattura da fare: la barra sopra la scheda dice «0 da
//      fare» come la striscia (nuovo: diceva «1 di 1 da fare»);
//  67  gestionale, «Aggiungi» a nome vuoto: «Scrivi il nome.» (nuovo: tornava
//      «payload_incompleto, HTTP 400» dal server), nessuna persona nuova;
//   0  nessun errore in console oltre ai rifiuti voluti.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'validazione-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Gamma', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'validazione-fatture'], ruoli: ['firma'] },
];

module.exports = {
  nome: 'Stato fatture: la scheda aperta dalla ricerca e il ritorno ai risultati',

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
    for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
    const vfinta = creaListaValidazioniFinta();
    const copie = creaLettoreCopie({ sito, chiama: async () => ({ byte: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF')) }) });
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const sf = sfMod.creaStatoFatture({
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }), copie, token: TOKEN,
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

    async function dispositivo(nome, persona, { opzioni = PC, amministra = false } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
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
    const contaRighe = p => p.$$eval('#sf-elenco .sf-apri-scheda', x => x.length).catch(() => 0);
    const attendiRighe = p => p.waitForSelector('#sf-elenco .sf-apri-scheda', { timeout: 8000 }).then(() => true).catch(() => false);
    const k1 = finta.righe[3000];

    const F = await dispositivo('F', 'Amministratore di prova', { amministra: true });
    const f = F.pagina;

    // --- 58 La linguetta resta «Cerca le fatture» -----------------------------------------
    registro.titolo('58 Da PC: la scheda aperta dalla ricerca resta sotto «Cerca le fatture»');
    await vai(F, '#/stato-fatture', '#sf-fornitore');
    await f.fill('#sf-fornitore', k1.Title);
    await f.click('#sf-cerca');
    await attendiRighe(f);
    const prima = await contaRighe(f);
    registro.dice('righe trovate', prima);
    await f.click('#sf-elenco .sf-apri-scheda');
    await f.waitForSelector('#sf-scheda-fornitore', { timeout: 20000 });
    const corrente = (await testo(f, '.sf-schede [aria-current="page"]')).replace(/✓/g, '').trim();
    registro.controlla('la linguetta corrente è «Cerca le fatture»', corrente === 'Cerca le fatture', corrente);
    // Dalla 0.62.0 (V8, deciso alle 23:38): da PC «‹ Torna ai risultati» non
    // c'è; i risultati sono nella barra, accanto, e la linguetta riporta alla ricerca.
    registro.controlla('da PC niente «‹ Torna ai risultati»: i risultati sono nella barra', !(await f.$('#sf-torna')) && (await f.$$eval('#barra-pezzo .sf-b-riga', x => x.length)) === prima, String(await f.$$eval('#barra-pezzo .sf-b-riga', x => x.length)));

    // --- 59 Indietro ritrova la ricerca --------------------------------------------------------
    registro.titolo('59 Dalla scheda, indietro e «Torna ai risultati» ritrovano la ricerca');
    await f.goBack();
    const tornate = await attendiRighe(f);
    const campo = await f.$eval('#sf-fornitore', e => e.value).catch(() => '');
    registro.controlla(`indietro del browser: Fornitore ancora «${k1.Title}» e le stesse ${prima} righe`, tornate && campo === k1.Title && (await contaRighe(f)) === prima, `campo «${campo}», righe ${await contaRighe(f)}`);
    // Sul codice di prima i risultati non tornano: si rifà la ricerca a mano per
    // arrivare comunque ai casi dopo.
    if (!tornate) {
      await vai(F, '#/stato-fatture', '#sf-fornitore');
      await f.fill('#sf-fornitore', k1.Title);
      await f.click('#sf-cerca');
      await attendiRighe(f);
    }
    await f.click('#sf-elenco .sf-apri-scheda');
    await f.waitForSelector('#sf-scheda-fornitore', { timeout: 20000 });
    // La linguetta «Cerca le fatture» riporta alla ricerca fatta (V8).
    await f.click('.sf-schede a[href="#/stato-fatture"]');
    const ancora = await attendiRighe(f);
    registro.controlla('la linguetta «Cerca le fatture»: le stesse righe', ancora && (await contaRighe(f)) === prima, String(await contaRighe(f)));
    // Sulla ricerca, poi si ricarica: si riparte dal modulo vuoto.
    await f.goto(`${app.indirizzo}/index.html#/stato-fatture`);
    await f.reload();
    await f.waitForSelector('#sf-fornitore', { timeout: 20000 });
    await f.waitForTimeout(500);
    registro.controlla('ricaricando la pagina si riparte dal modulo vuoto', (await f.$eval('#sf-fornitore', e => e.value)) === '' && (await contaRighe(f)) === 0);

    // Al telefono.
    const T = await dispositivo('T', 'Amministratore di prova', { opzioni: TELEFONO, amministra: true });
    const t = T.pagina;
    await vai(T, '#/stato-fatture', '#sf-fornitore');
    await t.fill('#sf-fornitore', k1.Title);
    await t.click('#sf-cerca');
    await attendiRighe(t);
    const primaT = await contaRighe(t);
    await t.click('#sf-elenco .sf-apri-scheda');
    await t.waitForSelector('#sf-scheda-fattura', { timeout: 20000 });
    await t.goBack();
    const tornateT = await attendiRighe(t);
    registro.controlla(`telefono: indietro ritrova le stesse ${primaT} righe`, tornateT && (await contaRighe(t)) === primaT && primaT > 0, String(await contaRighe(t)));

    // --- 61 La bozza della validazione resta dopo «Gira a…» ----------------------------------
    registro.titolo('61 F sceglie «Da rivedere» e scrive la nota, poi gira: la bozza resta');
    await vai(F, '#/stato-fatture', '#sf-fornitore');
    await f.fill('#sf-fornitore', k1.Title);
    await f.click('#sf-cerca');
    await attendiRighe(f);
    await f.click('#sf-elenco .sf-apri-scheda');
    await f.waitForSelector('#sf-valida [data-esito="Da rivedere"]', { timeout: 20000 });
    const NOTA = 'Bozza di prova: manca il trasporto.';
    await f.click('#sf-valida [data-esito="Da rivedere"]');
    await f.fill('#sf-valida-nota', NOTA);
    await f.click('#sf-gira-apri');
    await f.waitForSelector('#sf-gira-persona:not([disabled])', { timeout: 20000 });
    await f.selectOption('#sf-gira-persona', idDi('Validatore Gamma'));
    await f.click('#sf-gira-invia');
    await f.waitForFunction(() => /Girata a Validatore Gamma\./.test((document.querySelector('#sf-gira-fatto') || {}).innerText || ''), null, { timeout: 20000 });
    const bozza = await f.evaluate(() => ({
      esito: (document.querySelector('#sf-valida [role="radio"][aria-checked="true"]') || {}).dataset?.esito || '',
      nota: (document.querySelector('#sf-valida-nota') || {}).value || '',
    }));
    registro.controlla('dopo il giro: scelta «Da rivedere» e la nota ancora lì', bozza.esito === 'Da rivedere' && bozza.nota === NOTA, JSON.stringify(bozza));
    // «Valida di nuovo» ha «Annulla». (Sul codice di prima la scelta è persa: la si rifà.)
    if (!bozza.esito) await f.click('#sf-valida [data-esito="Da rivedere"]');
    await f.click('#sf-valida-invia');
    await f.waitForSelector('#sf-valida-di-nuovo', { timeout: 20000 });
    await f.click('#sf-valida-di-nuovo');
    registro.controlla('«Valida di nuovo» mostra «Annulla»', Boolean(await f.$('#sf-valida-annulla')));
    if (await f.$('#sf-valida-annulla')) {
      await f.click('#sf-valida-annulla');
      registro.controlla('«Annulla» richiude: torna «Valida di nuovo», senza un salvataggio nuovo', Boolean(await f.$('#sf-valida-di-nuovo')) && !/Validazione salvata/.test(await testo(f, '#sf-valida-fatto')), await testo(f, '#sf-valida-fatto'));
    }

    // --- 63 Contatori dopo la validazione ---------------------------------------------------
    registro.titolo('63 G valida: la barra sopra la scheda e la striscia dicono lo stesso numero');
    const G = await dispositivo('G', 'Validatore Gamma');
    const g = G.pagina;
    await vai(G, '#/stato-fatture', '#sf-da-validare');
    await g.waitForSelector('#sf-elenco button.sf-v-riga', { timeout: 20000 });
    await g.click('#sf-elenco button.sf-v-riga');
    await g.waitForSelector('#sf-valida [data-esito="Va bene"]', { timeout: 20000 });
    // Dalla 0.62.0 (V7) la striscia esce: il numero da fare lo dice la testa
    // dell'elenco nella barra, «Girate · N da fare» / «Da verificare · N da fare».
    registro.dice('prima', `${await testo(g, '#sf-posizione')} | ${await testo(g, '#barra-pezzo .sf-b-titolo')}`);
    await g.click('#sf-valida [data-esito="Va bene"]');
    await g.click('#sf-valida-invia');
    await g.waitForSelector('#sf-valida-di-nuovo', { timeout: 20000 });
    await g.waitForTimeout(300);
    const posizione = (await testo(g, '#sf-posizione')).trim();
    const testaElenco = (await testo(g, '#barra-pezzo .sf-b-titolo')).replace(/\s+/g, ' ').trim();
    const nElenco = (testaElenco.match(/· (\d+) da fare/) || [])[1];
    registro.controlla(`sopra la scheda «${posizione}» e nella barra «${testaElenco}»: stesso numero da fare`, nElenco !== undefined && posizione === `${nElenco} da fare`, `${posizione} | ${testaElenco}`);

    // --- 67 Gestionale: «Aggiungi» a nome vuoto -------------------------------------------
    registro.titolo('67 Gestionale: «Aggiungi» a nome vuoto dice «Scrivi il nome.» senza andare al server');
    await vai(F, '#/gestione', '#g-aggiungi');
    await f.click('#g-aggiungi');
    await f.waitForSelector('#g-aggiungi-conferma');
    const richiestePrima = persone.length;
    await f.click('#g-aggiungi-conferma');
    await f.waitForTimeout(800);
    const esito67 = (await testo(f, '#g-esito-aggiungi')).trim();
    registro.controlla('a video «Scrivi il nome.», senza codici', esito67 === 'Scrivi il nome.', esito67);
    registro.controlla('nessuna persona nuova', (await identita.elencoPersone()).length === richiestePrima);

    // --- 68, 69, 73 Gestionale: le differenze dette, il registro senza gergo ------------------
    registro.titolo('68, 69, 73 Gestionale: Persona e Servizio, moduli e ruoli, il registro in chiaro');
    const tipo68 = (await testo(f, '#g-tipo-aiuto')).trim();
    registro.controlla('sotto «Tipo» la differenza fra Persona e Uso condiviso', /^Persona: chi usa l'app col proprio nome\. Uso condiviso: un dispositivo di tutti/.test(tipo68), `«${tipo68}»`);
    // Francesco, 08/12/2026 23:40: «Persona / Uso condiviso», segno «condiviso»; nei dati resta 'servizio'.
    const tipi68 = await f.$$eval('#g-form-aggiungi [data-tipo]', l => l.map(b => `${b.dataset.tipo}=${b.textContent.trim()}`));
    registro.controlla('le due scelte: «Persona» e «Uso condiviso», col valore «servizio» nei dati', tipi68.join() === 'persona=Persona,servizio=Uso condiviso', tipi68.join());
    const segno68 = await f.evaluate(async () => (await import('./core/gestione.js')).testaPersona?.({ firma: 'Telefono di prova', tipo: 'servizio', attiva: true, moduli: [], ruoli: [], dispositivi: [] }) || '');
    registro.controlla('il segno accanto al nome è «condiviso»', /badge">condiviso</.test(segno68) && !/servizio</.test(segno68), segno68);
    await f.click('.g-voce[data-apri]');
    // Dalla 0.63.0 (testi del Designer, 09/12/2026 19:05): «Moduli e livelli» senza
    // frase in testa, «Altri permessi»; ogni modulo acceso ha la sua riga sotto.
    await f.waitForSelector('.g-persona .g-sezione h3', { timeout: 5000 }).catch(() => {});
    const sezioni69 = await f.$$eval('.g-persona .g-sezione', l => l.map(s => ({ titolo: s.querySelector('h3').textContent, aiuto: Boolean(s.querySelector(':scope > p')) })));
    const righe69 = await f.$$eval('.g-riga-modulo', l => l.map(r => ({ acceso: r.querySelector('input').checked, riga: (r.querySelector('.g-serve') || {}).textContent || '' })));
    registro.controlla('«Moduli e livelli» senza frase in testa e «Altri permessi»',
      sezioni69[0] && sezioni69[0].titolo === 'Moduli e livelli' && !sezioni69[0].aiuto && sezioni69[1] && sezioni69[1].titolo === 'Altri permessi', JSON.stringify(sezioni69));
    registro.controlla('ogni modulo acceso ha la riga che dice cosa permette, quelli spenti no',
      righe69.length > 0 && righe69.every(r => (r.acceso ? r.riga.length > 0 : r.riga === '')), JSON.stringify(righe69));
    const righe73 = await f.evaluate(async () => {
      const g = await import('./core/gestione.js');
      return [
        g.rigaRegistro({ quando: '', chi: '', azione: 'persona', oggetto: 'Operaio Prova', dettaglio: 'apre sì, bolle spento' }),
        g.rigaRegistro({ quando: '', chi: '', azione: 'invito usato', oggetto: 'PC di prova', dettaglio: 'a Mario Rossi' }),
        g.rigaRegistro({ quando: '', chi: '', azione: 'persona', oggetto: 'Operaio Prova', dettaglio: 'segnalazioni supervisiona, sal tolto, todo sì, livelli nuovi' }),
      ];
    });
    registro.controlla('«Operaio Prova: «Apre segnalazioni» acceso, modulo Bolle spento» e «PC di prova, registrato con l\'invito di Mario Rossi»',
      righe73[0] === 'Operaio Prova: «Apre segnalazioni» acceso, modulo Bolle spento' && righe73[1] === 'PC di prova, registrato con l\'invito di Mario Rossi', righe73.join(' | '));
    registro.controlla('righe coi livelli: «voce: valore» (Designer, 09/12/2026 19:05)',
      righe73[2] === 'Operaio Prova: Segnalazioni: Supervisiona, SAL: tolto, Riceve i to do: sì, Salvata coi livelli nuovi', righe73[2]);

    // --- Console ---------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 403 (Forbidden)']);
    for (const x of tutti) await x.contesto.close();
  },
};
