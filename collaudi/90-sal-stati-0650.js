// Collaudo 90 — SAL, gli stati a schermo della 0.65.0 (Francesco, 10/12/2026:
// «Nuovo, Serve una tua verifica, Da approvare, Approvato»; modules/sal/stati.js).
// Funzione vera del SAL (funzioni/src/sal.js) su liste finte con DATI INVENTATI
// (funzioni/collaudi/liste-sal-finte.js), più i conteggi aggiunti qui per avere
// ogni stato del giro.
//
// PREVISIONE:
//   1  nell'elenco da PC le pillole per ogni stato del giro: Arrivato «Nuovo»;
//      Verificato con gialle da decidere (Alfa) «Serve una tua verifica»;
//      Verificato tutte verdi (Beta) «Da approvare»; Verificato con le gialle
//      già tutte «Va bene» e una riga nel registro (Theta, `daDecidere: 0`) «Da
//      approvare»; Girato con una gialla «Da rivedere» e una senza validazione
//      (Eta) «Serve una tua verifica»; BozzaPronta con gialle da decidere (Iota)
//      «Serve una tua verifica», senza (Epsilon) «Da approvare»; Validato
//      (Kappa) ed Emesso «Approvato»; Sospeso «Serve una tua verifica»;
//   2  i superati: Zeta non c'è; con «Mostra anche i superati» compare
//      «Superato da uno più nuovo»; togliendo la spunta sparisce di nuovo;
//   3  «Serve una tua verifica» (#/sal/sospese): le righe dal conteggio (Alfa 3
//      e 5, Eta 5 (la 3 è «Da rivedere»: dalla 0.65.1 sta nella scheda, non qui), Iota 3 e 5; niente di Theta) con «Dal conteggio» e le
//      righe aperte del registro con «Dal registro», nei gruppi per fornitore; la
//      riga 3 di Alfa porta a `#/sal/scheda?chiave=…&riga=3` e la scheda si apre
//      con la riga 3 in vista;
//   4  le lavorazioni: nella scheda di Theta la riga 1 (LAV01240) dice «Contributo
//      magazzino», la riga 2 (LAV99999, che il master non ha) dice «Lavorazione
//      non trovata (LAV99999)» (Designer, 10/12/2026 19:15, punto 8);
//      la riga nel registro ha «Nel registro»; la fonte del prezzo, per
//      qualsiasi codice del registro (0.65.1), è solo la parte dopo «—»;
//   5  «sospeso»/«sospes» non compare in nessun testo visibile di elenco,
//      riepilogo, linguetta e scheda (innerText del body, maiuscole o minuscole);
//   6  le regole nuove (Designer, 10/12/2026 19:15; Francesco, 19:2x e 19:3x):
//      «N per te» conta, per chi supervisiona, i conteggi non ancora girati e
//      quelli girati a sé; per chi lavora coincide col totale (niente «per te»);
//      «Pronti da inviare» tiene fuori gli inviati e, con la posta non letta o
//      l'invio spento, non ha niente; le parole dell'esito giallo sono «Da
//      verificare» (pillola, registro, pallini);
//   7  nessun errore in console.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0650-stati';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';
const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
const CHIAVE_ETA = 'FornitoreProvaEta/202612090800ConteggioProva7.xlsx|SNZ2.1';
const CHIAVE_THETA = 'FornitoreProvaTheta/202612090830ConteggioProva8.xlsx|BRU';
const CHIAVE_IOTA = 'FornitoreProvaIota/202612090900ConteggioProva9.xlsx|SNU';
const CHIAVE_KAPPA = 'FornitoreProvaKappa/202612090930ConteggioProva10.xlsx|TN1';

module.exports = {
  nome: 'SAL: gli stati a schermo della 0.65.0 (Nuovo, Serve una tua verifica, Da approvare, Approvato)',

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

    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B, CHIAVE_SOSPESO, CHIAVE_EMESSO } = finteMod;
    const conteggi = finte.dati.ConteggiSalProva;
    const righe = finte.dati.RigheConteggiSalProva;
    const modelloA = conteggi.find(x => x.Title === CHIAVE_A);
    const modelloB = conteggi.find(x => x.Title === CHIAVE_B);
    let id = 9000;
    // Un conteggio in più, con le righe copiate da A (2 gialle: 3 e 5) o da B (3 verdi).
    const aggiungi = (chiave, da, campi, extraRighe = n => ({})) => {
      const modello = da === CHIAVE_A ? modelloA : modelloB;
      conteggi.push({ ...modello, ID: id++, Title: chiave, ...campi });
      for (const r of righe.filter(x => x.ChiaveConteggio === da)) {
        const n = Number(String(r.Title).split('|').pop());
        righe.push({ ...r, ID: id++, Title: `${chiave}|${n}`, ChiaveConteggio: chiave, ...extraRighe(n) });
      }
    };
    aggiungi(CHIAVE_ARRIVATO, CHIAVE_B, { Fornitore: 'Fornitore Prova Delta', Commessa: 'MAR', Stato: 'Arrivato', RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0 });
    aggiungi(CHIAVE_BOZZA, CHIAVE_B, { Fornitore: 'Fornitore Prova Epsilon', Commessa: 'TN1', Stato: 'BozzaPronta', NumeroSal: 2, BozzaSal: 'Archivio/Bozze/BozzaProvaEpsilon2.xlsx' });
    aggiungi(CHIAVE_ZETA, CHIAVE_B, { Fornitore: 'Fornitore Prova Zeta', Commessa: 'MAR', Stato: 'Sostituito' });
    aggiungi(CHIAVE_ETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Eta', Commessa: 'SNZ2.1', Stato: 'Girato', NumeroSal: 4 });
    // Theta: le lavorazioni col codice (riga 1 nel master, riga 2 no) e una settima
    // riga gialla nel registro, che fra le da decidere non conta.
    aggiungi(CHIAVE_THETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Theta', Commessa: 'BRU', Stato: 'Verificato', NumeroSal: 5, RigheGialle: 3 },
      n => (n === 1 ? { Lavorazione: 'LAV01240', MotivoEsito: 'Prezzo da scheda senza listino: confrontato col SAL precedente.' } : n === 2 ? { Lavorazione: 'LAV99999', FontePrezzo: 'Contratto', DocumentoPrezzo: 'ListiniConcordati L1-0099 — listino di riferimento MNG' } : {}));
    righe.push({ ...righe.find(x => x.Title === `${CHIAVE_THETA}|5`), ID: id++, Title: `${CHIAVE_THETA}|7`, VoceFornitore: 'Voce di prova numero 7', RigaSospesa: 'RS-PROVA-009' });
    aggiungi(CHIAVE_IOTA, CHIAVE_A, { Fornitore: 'Fornitore Prova Iota', Commessa: 'SNU', Stato: 'BozzaPronta', NumeroSal: 6, BozzaSal: 'Archivio/Bozze/BozzaProvaIota6.xlsx' });
    aggiungi(CHIAVE_KAPPA, CHIAVE_B, { Fornitore: 'Fornitore Prova Kappa', Commessa: 'TN1', Stato: 'Validato', NumeroSal: 7 });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    // Le validazioni già date (inventate): Theta 3 e 5 «Va bene»; Eta 3 «Da rivedere».
    const valida = (chiave, n, esito) => finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${chiave}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
      Esito: esito, Nota: esito === 'Da rivedere' ? 'misura da chiedere' : '', Quando: '2026-12-10T09:00:00Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
    });
    valida(CHIAVE_THETA, 3, 'Va bene');
    valida(CHIAVE_THETA, 5, 'Va bene');
    valida(CHIAVE_ETA, 3, 'Da rivedere');

    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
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
    const vai = async (t, hash, sel) => {
      await t.pagina.goto(`${app.indirizzo}/index.html${hash}`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(150);
    };
    const conta = (p, sel) => p.$$eval(sel, x => x.length).catch(() => 0);
    const aspetta = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout }).then(() => true).catch(() => false);
    // «sospes» in qualunque testo visibile della pagina.
    const sospesoAVideo = p => p.evaluate(() => (document.body.innerText.match(/[^\n]*sospes[^\n]*/gi) || []).map(r => r.trim().slice(0, 80)));
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;

    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;
    const pillola = chiave => f.$eval(`#sal-tabella tr[data-chiave="${chiave}"] [data-stato]`, x => ({ t: x.innerText.trim(), app: x.dataset.statoApp })).catch(() => null);

    // --- 1 Le pillole ---------------------------------------------------------------------------
    registro.titolo('1 I quattro nomi per ogni stato del giro');
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    const attese = [
      ['Arrivato', CHIAVE_ARRIVATO, 'Nuovo', 'nuovo'],
      ['Verificato con 2 gialle da decidere (Alfa)', CHIAVE_A, 'Serve una tua verifica', 'verifica'],
      ['Verificato tutte verdi (Beta)', CHIAVE_B, 'Da approvare', 'da-approvare'],
      ['Verificato con le gialle già tutte «Va bene» (Theta, daDecidere 0)', CHIAVE_THETA, 'Da approvare', 'da-approvare'],
      ['Girato con una gialla «Da rivedere» e una senza validazione (Eta)', CHIAVE_ETA, 'Serve una tua verifica', 'verifica'],
      ['BozzaPronta con gialle da decidere (Iota)', CHIAVE_IOTA, 'Serve una tua verifica', 'verifica'],
      ['BozzaPronta tutte verdi (Epsilon)', CHIAVE_BOZZA, 'Da approvare', 'da-approvare'],
      ['Validato (Kappa)', CHIAVE_KAPPA, 'Approvato', 'approvato'],
      ['Emesso', CHIAVE_EMESSO, 'Approvato', 'approvato'],
      ['Sospeso', CHIAVE_SOSPESO, 'Serve una tua verifica', 'verifica'],
    ];
    for (const [nome, chiave, parole, idStato] of attese) {
      const p = await pillola(chiave);
      registro.controlla(`${nome}: «${parole}»`, Boolean(p) && p.t === parole && p.app === idStato, JSON.stringify(p));
    }
    const avviso = await testo(f, '#sal-avviso-da-guardare');
    registro.controlla('l\'avviso in testa: «4 conteggi: serve una tua verifica.»', avviso.includes('4 conteggi: serve una tua verifica.'), avviso);
    registro.controlla('nessuna pillola «Validato» accanto ad «Approvato»', (await conta(f, '[data-pillola="validato"]')) === 0);

    // --- 2 I superati ---------------------------------------------------------------------------
    registro.titolo('2 I superati: nascosti, visibili con la spunta');
    registro.controlla('Zeta (Sostituito) non c\'è; «10 conteggi»', (await pillola(CHIAVE_ZETA)) === null && (await conta(f, '#sal-tabella tbody tr')) === 10
      && /^10 conteggi/.test((await testo(f, '.sal-piede')).trim()), await testo(f, '.sal-piede'));
    await f.check('#sal-filtro-superati');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella tbody tr').length === 11);
    const z = await pillola(CHIAVE_ZETA);
    registro.controlla('con «Mostra anche i superati» Zeta: «Superato da uno più nuovo», ?superati=1', Boolean(z) && z.t === 'Superato da uno più nuovo' && z.app === 'superato'
      && /superati=1/.test(await f.evaluate(() => location.hash)), JSON.stringify(z));
    const vElenco = await sospesoAVideo(f);
    registro.controlla('elenco coi superati: «sospes» non compare a video', vElenco.length === 0, vElenco.join(' | '));
    await f.uncheck('#sal-filtro-superati');
    await aspetta(f, () => document.querySelectorAll('#sal-tabella tbody tr').length === 10);
    registro.controlla('togliendo la spunta Zeta sparisce di nuovo', (await pillola(CHIAVE_ZETA)) === null && !/superati=1/.test(await f.evaluate(() => location.hash)));

    // --- 5a Riepilogo -------------------------------------------------------------------------------
    registro.titolo('5a Il riepilogo senza «sospeso»');
    await vai(F, '#/sal', '#sal-da-fare');
    const vRiep = await sospesoAVideo(f);
    registro.controlla('riepilogo (#/sal): «sospes» non compare a video', vRiep.length === 0, vRiep.join(' | '));
    registro.controlla('il riepilogo usa i nomi nuovi: celle e gruppi', (await testo(f, '[data-cella="verifica"]')).includes('Serve una tua verifica')
      && /^Serve una tua verifica · \d+$/.test((await testo(f, '#sal-centro-verifica')).trim()), await testo(f, '#sal-centro-verifica'));

    // --- 3 La linguetta -----------------------------------------------------------------------------
    registro.titolo('3 «Serve una tua verifica»: le due fonti');
    await vai(F, '#/sal/sospese', '.sal-voce-sospesa');
    const linguetta = (await testo(f, '.sal-schede a[data-scheda="sospese"]')).trim();
    registro.controlla('la linguetta si chiama «Serve una tua verifica» ed è quella scelta', linguetta === 'Serve una tua verifica'
      && (await f.$eval('.sal-schede a[data-scheda="sospese"]', a => a.getAttribute('aria-current'))) === 'page', linguetta);
    const daConteggio = await f.$$eval('.sal-voce-sospesa[data-fonte="conteggio"]', x => x.map(a => a.dataset.rigaConteggio).sort());
    // 0.65.1, punto 3: la riga 3 di Eta, «Da rivedere», non è più «da verificare»: sta nel gruppo «Da rivedere» della scheda.
    const atteseConteggio = [CHIAVE_A, CHIAVE_ETA, CHIAVE_IOTA].flatMap(k => [`${k}|3`, `${k}|5`]).filter(x => x !== `${CHIAVE_ETA}|3`).sort();
    registro.controlla('dal conteggio: Alfa 3 e 5, Eta 5 (non la «Da rivedere»), Iota 3 e 5; niente di Theta', daConteggio.join('|') === atteseConteggio.join('|'), daConteggio.join(' | '));
    const pillole = await f.$$eval('.sal-voce-sospesa', x => x.map(a => `${a.dataset.fonte}=${(a.querySelector('[data-fonte-pillola]') || {}).innerText || ''}`));
    registro.controlla('5 «Dal conteggio» e 3 «Dal registro», ognuna con la sua pillola', pillole.filter(p => p === 'conteggio=Dal conteggio').length === 5
      && pillole.filter(p => p === 'registro=Dal registro').length === 3 && pillole.length === 8, pillole.join(' | '));
    const alfa = await f.$$eval('.sal-gruppo[data-fornitore="Fornitore Prova Alfa"] .sal-voce-sospesa', x => x.map(a => a.dataset.fonte).sort().join(','));
    registro.controlla('nel gruppo di Alfa le due fonti insieme', alfa === 'conteggio,conteggio,registro', alfa);
    registro.controlla('il piede: «5 righe dai conteggi · 3 aperte nel registro»', (await testo(f, '#sal-sospese-piede')).trim().startsWith('5 righe dai conteggi · 3 aperte nel registro'), await testo(f, '#sal-sospese-piede'));
    const vLing = await sospesoAVideo(f);
    registro.controlla('linguetta: «sospes» non compare a video', vLing.length === 0, vLing.join(' | '));
    const hrefA3 = await f.$eval(`.sal-voce-sospesa[data-riga-conteggio="${CHIAVE_A}|3"]`, a => a.getAttribute('href')).catch(() => '');
    registro.controlla('la riga 3 di Alfa porta a #/sal/scheda?chiave=…&riga=3', hrefA3 === `${scheda(CHIAVE_A)}&riga=3`, hrefA3);
    await f.click(`.sal-voce-sospesa[data-riga-conteggio="${CHIAVE_A}|3"]`);
    await f.waitForSelector('#sal-riga-3', { timeout: 15000 });
    await f.waitForTimeout(300);
    const inVista = await f.$eval('#sal-riga-3', x => { const r = x.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; });
    registro.controlla('la scheda di Alfa si apre con la riga 3 in vista', inVista && (await f.evaluate(() => location.hash)) === `${scheda(CHIAVE_A)}&riga=3`, await f.evaluate(() => location.hash));
    const vSchedaA = await sospesoAVideo(f);
    registro.controlla('scheda di Alfa: «sospes» non compare a video', vSchedaA.length === 0, vSchedaA.join(' | '));

    // --- 4 Lavorazioni e riga nel registro -----------------------------------------------------------
    registro.titolo('4 I nomi delle lavorazioni; la riga nel registro');
    await vai(F, scheda(CHIAVE_THETA), '#sal-compatte');
    const fal1 = (await testo(f, '#sal-compatte [data-compatta="1"] [data-fase-riga]')).trim();
    const fal2 = (await testo(f, '#sal-compatte [data-compatta="2"] [data-fase-riga]')).trim();
    registro.controlla('riga 1 (LAV01240): «Contributo magazzino», senza il codice', /Contributo magazzino$/.test(fal1) && !/LAV01240/.test(fal1), fal1);
    registro.controlla('riga 2 (LAV99999, fuori dal master): «Lavorazione non trovata (LAV99999)»', /› Lavorazione non trovata \(LAV99999\)$/.test(fal2), fal2);
    await f.click('#sal-compatte [data-compatta="1"] > summary');
    const meta1 = await testo(f, '#sal-compatte [data-compatta="1"] [data-meta-riga]');
    registro.controlla('aperta, la riga 1 dice «Lavorazione: Contributo magazzino»', /Lavorazione: Contributo magazzino/.test(meta1) && !/LAV01240/.test(await f.evaluate(() => document.body.innerText)), meta1);
    const riga1 = await testo(f, '#sal-compatte [data-compatta="1"]');
    registro.controlla('punto 11: «scheda senza listino» a schermo è «confronto con lo storico dei SAL»', /confronto con lo storico dei SAL/.test(riga1) && !/senza listino/i.test(riga1), riga1.replace(/\s+/g, ' ').slice(0, 200));
    await f.click('#sal-compatte [data-compatta="2"] > summary');
    const riga2 = await testo(f, '#sal-compatte [data-compatta="2"]');
    registro.controlla('prezzo dal registro (giro D6): «listino di riferimento MNG», senza codice né «contratto firmato»', /listino di riferimento MNG/.test(riga2) && !/ListiniConcordati|L1-0099|contratto firmato/.test(riga2), riga2.replace(/\s+/g, ' ').slice(0, 240));
    // 0.65.1 (consegna, punto 9): qualsiasi codice del registro, non solo «L1-».
    const fontiReg = await f.evaluate(async () => {
      const m = await import('./modules/sal/index.js');
      return [
        m.fontePrezzoTesto('Contratto', 'ListiniConcordati R3-0011 — listino di riferimento SNU'),
        m.fontePrezzoTesto('ListinoFirmato', 'ListiniConcordati X12-7 – listino di prova'),
        m.fontePrezzoTesto('Contratto', 'PrezziConcordati 0072 — prezzi concordati di prova'),
        m.fontePrezzoTesto('Contratto', 'R3-0011 — listino di riferimento TN1'),
        m.fontePrezzoTesto('Contratto', 'ListiniConcordati R3-0011'),
        m.fontePrezzoTesto('Contratto', 'ListiniConcordati R3-0011 — R3-0011'),
        m.fontePrezzoTesto('UltimoCertificato', 'SAL n. 3 del 20/11/2026 — 202611201200SalProvaAlfa3.pdf'),
      ];
    });
    registro.controlla('fonte del prezzo: per ogni codice del registro solo il tipo di fonte, mai il codice; lo storico come prima',
      JSON.stringify(fontiReg.slice(0, 6)) === JSON.stringify(['listino di riferimento SNU', 'listino di prova', 'prezzi concordati di prova', 'listino di riferimento TN1', 'listino di riferimento', 'listino di riferimento'])
      && fontiReg.slice(0, 6).every(t => !/Concordati\s|R3-|X12-|0072|0011/.test(t))
      && fontiReg[6] === 'confronto con lo storico dei SAL · SAL n. 3 del 20/11/2026', JSON.stringify(fontiReg));
    await f.click('#sal-compatte [data-compatta="7"] > summary');
    const r7 = await testo(f, '#sal-compatte [data-compatta="7"]');
    registro.controlla('la riga 7 è «nel registro»: pillola «Nel registro» e la frase che rimanda a «Serve una tua verifica»',
      (await conta(f, '#sal-compatte [data-compatta="7"] [data-pillola="registro"]')) === 1 && /Questa riga è nel registro: si decide in «Serve una tua verifica»\./.test(r7), r7.replace(/\s+/g, ' ').slice(0, 200));
    const vTheta = await sospesoAVideo(f);
    registro.controlla('scheda di Theta: «sospes» non compare a video', vTheta.length === 0, vTheta.join(' | '));
    // Theta nell'elenco è «Da approvare» (la funzione dà daDecidere 0); la scheda
    // conta le righe da decidere dalle sue righe: dice lo stesso.
    const pTheta = await f.$eval('[data-stato]', x => x.innerText.trim()).catch(() => '');
    registro.controlla('pillola di Theta nella scheda: «Da approvare», come nell\'elenco', pTheta === 'Da approvare', pTheta);

    // --- 5b Scheda del Sospeso -----------------------------------------------------------------------
    registro.titolo('5b La scheda del conteggio fermo');
    await vai(F, scheda(CHIAVE_SOSPESO), '#sal-motivo-stato');
    const pS = await f.$eval('[data-stato]', x => x.innerText.trim()).catch(() => '');
    registro.controlla('la pillola «Serve una tua verifica»', pS === 'Serve una tua verifica', pS);
    const vSospeso = await sospesoAVideo(f);
    registro.controlla('scheda del conteggio fermo: «sospes» non compare a video', vSospeso.length === 0, vSospeso.join(' | '));

    // --- 6 Le regole nuove -----------------------------------------------------------------------------
    registro.titolo('6 «N per te», «Pronti da inviare», «Da verificare»');
    const regoleNuove = await f.evaluate(async () => {
      const c = await import('./modules/sal/centro.js');
      const idx = await import('./modules/sal/index.js');
      const reg = await import('./modules/sal/registri.js');
      // Tre conteggi «Serve una tua verifica» (gialle da decidere): uno non ancora
      // girato, uno girato a me, uno girato a un altro. Dati inventati.
      const base = { stato: 'Verificato', verdi: 2, gialle: 1, rosse: 0, daDecidere: 1, validato: false };
      const conteggi = [
        { ...base, chiave: 'k1', daGuardare: true, girati: [] },
        { ...base, chiave: 'k2', daGuardare: false, girati: [{ idPersona: 'io' }] },
        { ...base, chiave: 'k3', daGuardare: false, girati: [{ idPersona: 'altro' }] },
        // Un conteggio fermo in attesa di una decisione: sta nel gruppo «Serve una
        // tua verifica» di tutti, quindi conta anche nel «per te».
        { ...base, chiave: 'k4', stato: 'Sospeso', daGuardare: false, girati: [{ idPersona: 'altro' }] },
      ];
      const sup = c.partiDelCentro({ supervisiona: true, conteggi }, idx.STATI_LAVORABILI || ['Verificato', 'Girato', 'BozzaPronta'], 'io');
      const lav = c.partiDelCentro({ supervisiona: false, conteggi }, idx.STATI_LAVORABILI || ['Verificato', 'Girato', 'BozzaPronta'], 'io');
      const sal = [
        { id: 'a', pdf: 'x.pdf', invio: { a: 'A: prova@esempio.invalid', esito: 'Inviato', inviatoIl: '2026-11-21T10:00:00Z' } },
        { id: 'b', pdf: 'y.pdf', invio: { a: 'A: prova@esempio.invalid' } },
        { id: 'c', pdf: 'z.pdf', invio: { a: '', storico: true } },
        { id: 'd', pdf: '', invio: { a: '' } },
      ];
      return {
        sup: { tutti: sup.celle.verifica, miei: sup.celleMie.verifica }, lav: { tutti: lav.celle.verifica, miei: lav.celleMie.verifica },
        pronti: c.prontiDaInviare({ invioAttivo: true, sal }).map(x => x.id).join(','),
        postaNonLetta: c.prontiDaInviare({ invioAttivo: true, posta: { letta: false }, sal }).length,
        spento: c.prontiDaInviare({ invioAttivo: false, sal }).length,
        giallo: idx.PAROLE_ESITO.Giallo, registro: reg.TESTI.esitoRiga.Giallo, titolo: c.TESTI_CENTRO.giro, sezione: c.TESTI_CENTRO.daRivedere,
      };
    });
    registro.controlla('chi supervisiona: 4 di tutti, «3 per te» (il non girato, il girato a sé e il fermo, come il gruppo)', regoleNuove.sup.tutti === 4 && regoleNuove.sup.miei === 3, JSON.stringify(regoleNuove.sup));
    registro.controlla('chi lavora: il suo numero coincide col totale', regoleNuove.lav.tutti === regoleNuove.lav.miei, JSON.stringify(regoleNuove.lav));
    registro.controlla('«Pronti da inviare»: fuori l\'inviato e quello della storia; niente con la posta non letta o l\'invio spento',
      regoleNuove.pronti === 'b,d' && regoleNuove.postaNonLetta === 0 && regoleNuove.spento === 0, JSON.stringify(regoleNuove));
    registro.controlla('«Da verificare» nella pillola e nel registro; la sezione «Da verificare»; la fascia «Giro dei conteggi · tutti i fornitori»',
      regoleNuove.giallo === 'Da verificare' && regoleNuove.registro === 'da verificare' && regoleNuove.sezione === 'Da verificare' && regoleNuove.titolo === 'Giro dei conteggi · tutti i fornitori', JSON.stringify(regoleNuove));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
