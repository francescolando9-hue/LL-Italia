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
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL):
//   1-2  l'elenco coi quattro nomi è lo Storico (#/sal/storico); l'avviso
//      «4 conteggi: serve una tua verifica.» non c'è più: ne fa le veci il
//      filtro ?stato=verifica, con gli stessi 4 conteggi (Alfa, Eta, Iota, il
//      Sospeso);
//   5a #/sal è «Da fare»: niente celle né gruppi coi quattro nomi; le parole
//      sono quelle dei passi («1 · Verifica righe: 2 da verificare»), il Sospeso
//      sta in «Conteggi da sistemare» col motivo in parole e Theta (riga 2 con
//      LAV99999) con «Lavorazione da scegliere: riga 2»; «sospes» mai a video;
//   3  la linguetta è «Righe del registro», sotto-scheda dello Storico; le
//      righe e le due fonti restano;
//   4  la pagina del SAL: le righe in article #sal-riga-N (sommario e
//      dettaglio, col filtro «Tutte» per le righe che tornano); la riga nel
//      registro dice «nel registro» e rimanda a «Storico › Righe del registro»;
//      al posto della pillola di Theta la pagina dice quello che dice Da fare:
//      «Lavorazione da scegliere: riga 2 · Tocca alle Fatture»; il motivo del
//      giro si legge solo accanto alle righe che non tornano, quindi il punto
//      11 si guarda sulla riga 5 (gialla), che ora ha lo stesso motivo;
//   5b il conteggio fermo: niente pillola; la sua pagina col resoconto in «Da
//      sistemare», senza fascia dei passi;
//   6  «N per te» è `percorso(...).totale` (passi.js): per chi supervisiona il
//      non girato e il girato a sé, non quello girato a un altro né il fermo
//      (sta in «Conteggi da sistemare»); per chi lavora coincide con «Tutti»;
//      la fascia «Giro dei conteggi» non c'è più: al suo posto i quattro passi.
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
      // Dalla 0.65.1 (seconda parte) il motivo del giro si legge solo sulle righe
      // che non tornano: «scheda senza listino» sta anche sulla riga 5 (gialla).
      n => (n === 1 ? { Lavorazione: 'LAV01240', MotivoEsito: 'Prezzo da scheda senza listino: confrontato col SAL precedente.' } : n === 2 ? { Lavorazione: 'LAV99999', FontePrezzo: 'Contratto', DocumentoPrezzo: 'ListiniConcordati L1-0099 — listino di riferimento MNG' }
        : n === 5 ? { MotivoEsito: 'Prezzo da scheda senza listino: confrontato col SAL precedente.' } : {}));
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
      ['Emesso', CHIAVE_EMESSO, '✓ Emesso', 'approvato'],
      ['Sospeso', CHIAVE_SOSPESO, 'Serve una tua verifica', 'verifica'],
    ];
    for (const [nome, chiave, parole, idStato] of attese) {
      const p = await pillola(chiave);
      registro.controlla(`${nome}: «${parole}»`, Boolean(p) && p.t.replace(/\s+/g, ' ') === parole && p.app === idStato, JSON.stringify(p));
    }
    registro.controlla('nessuna pillola «Validato» accanto ad «Approvato»', (await conta(f, '[data-pillola="validato"]')) === 0);
    // L'avviso «da guardare» non c'è più (0.65.1, seconda parte): lo stesso
    // numero lo dà il filtro «Serve una tua verifica» dello Storico.
    registro.controlla('nessun avviso «da guardare» in testa', (await conta(f, '#sal-avviso-da-guardare')) === 0);
    await vai(F, '#/sal/storico?stato=verifica', '#sal-tabella tbody tr');
    const daVerificare = await f.$$eval('#sal-tabella tbody tr', x => x.map(r => r.dataset.chiave).sort());
    registro.controlla('«Serve una tua verifica»: 4 conteggi (Alfa, Eta, Iota, il Sospeso)', daVerificare.join('|') === [CHIAVE_A, CHIAVE_ETA, CHIAVE_IOTA, CHIAVE_SOSPESO].sort().join('|'), daVerificare.join(' | '));
    await vai(F, '#/sal/storico', '#sal-tabella tbody tr');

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
    // Dalla 0.65.1 (seconda parte) #/sal è «Da fare»: celle e gruppi coi quattro
    // nomi non ci sono più; le parole sono quelle dei passi.
    registro.titolo('5a «Da fare» senza «sospeso»');
    await vai(F, '#/sal?filtro=tutti', '#sal-da-fare');
    await f.waitForSelector('#sal-da-sistemare', { timeout: 15000 }).catch(() => {});
    const vRiep = await sospesoAVideo(f);
    registro.controlla('Da fare (#/sal): «sospes» non compare a video', vRiep.length === 0, vRiep.join(' | '));
    const rigaAlfa = (await testo(f, `#sal-da-fare [data-sal="${CHIAVE_A}"]`)).replace(/\s+/g, ' ').trim();
    registro.controlla('Da fare usa le parole dei passi: Alfa «1 · Verifica righe: 2 da verificare»', /1 · Verifica righe: 2 da verificare/.test(rigaAlfa), rigaAlfa);
    const sistemare = await f.$$eval('#sal-da-sistemare [data-sistemare]', x => x.map(r => ({ k: r.dataset.sistemare, t: r.innerText.replace(/\s+/g, ' ').trim() })));
    const sSospeso = sistemare.find(x => x.k === CHIAVE_SOSPESO) || { t: '' };
    const sTheta = sistemare.find(x => x.k === CHIAVE_THETA) || { t: '' };
    registro.controlla('«Conteggi da sistemare»: il conteggio fermo col motivo in parole, Theta con «Lavorazione da scegliere: riga 2»',
      /Il foglio non dice il cantiere\./.test(sSospeso.t) && /Lavorazione da scegliere: riga 2/.test(sTheta.t), sistemare.map(x => x.t).join(' | '));

    // --- 3 La linguetta -----------------------------------------------------------------------------
    // Dalla 0.65.1 (seconda parte) «Righe del registro», sotto-scheda dello Storico.
    registro.titolo('3 «Righe del registro»: le due fonti');
    await vai(F, '#/sal/sospese', '.sal-voce-sospesa');
    const linguetta = (await testo(f, '.sal-sotto-schede a[data-scheda="sospese"]')).trim();
    registro.controlla('la linguetta si chiama «Righe del registro» ed è quella scelta, sotto «Storico»', linguetta === 'Righe del registro'
      && (await f.$eval('.sal-sotto-schede a[data-scheda="sospese"]', a => a.getAttribute('aria-current')).catch(() => '')) === 'page'
      && (await testo(f, '.sal-schede a[aria-current="page"]')).trim() === 'Storico', linguetta);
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
    // Dalla 0.65.1 (seconda parte) la pagina del SAL: le righe in article
    // #sal-riga-N; con «Tutte» anche quelle che tornano e quella nel registro.
    await vai(F, scheda(CHIAVE_THETA), '.sal-rt-riga');
    await f.click('[data-filtro-righe="tutte"]').catch(() => {});
    await aspetta(f, () => Boolean(document.querySelector('#sal-riga-7')));
    const apriRiga = async n => {
      if (!(await f.$(`#sal-riga-${n} .sal-rt-dettaglio`))) {
        await f.click(`#sal-riga-${n} .sal-rt-sommario`);
        await f.waitForSelector(`#sal-riga-${n} .sal-rt-dettaglio`, { timeout: 5000 }).catch(() => {});
      }
    };
    const fal1 = (await testo(f, '#sal-riga-1 [data-fase-riga]')).trim();
    const fal2 = (await testo(f, '#sal-riga-2 [data-fase-riga]')).trim();
    registro.controlla('riga 1 (LAV01240): «Contributo magazzino», senza il codice', /Contributo magazzino$/.test(fal1) && !/LAV01240/.test(fal1), fal1);
    // Dalla 0.65.1 (seconda parte) accanto a fase › attività › lavorazione c'è il
    // motivo del giro (« · …») sulle righe che non tornano: si guarda la parte prima.
    registro.controlla('riga 2 (LAV99999, fuori dal master): «Lavorazione non trovata (LAV99999)»', /› Lavorazione non trovata \(LAV99999\)$/.test(fal2.split(' · ')[0]), fal2);
    await apriRiga(1);
    const meta1 = await testo(f, '#sal-riga-1 [data-meta-riga]');
    registro.controlla('aperta, la riga 1 dice «Lavorazione: Contributo magazzino»', /Lavorazione: Contributo magazzino/.test(meta1) && !/LAV01240/.test(await f.evaluate(() => document.body.innerText)), meta1);
    const riga5 = await testo(f, '#sal-riga-5 [data-fase-riga]');
    registro.controlla('punto 11: «scheda senza listino» a schermo è «confronto con lo storico dei SAL» (riga 5), mai «senza listino» nella pagina',
      /confronto con lo storico dei SAL/.test(riga5) && !/senza listino/i.test(await f.evaluate(() => document.body.innerText)), riga5.replace(/\s+/g, ' ').slice(0, 200));
    await apriRiga(2);
    const riga2 = await testo(f, '#sal-riga-2');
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
    await apriRiga(7);
    const r7 = await testo(f, '#sal-riga-7');
    const decisione7 = (await testo(f, '#sal-riga-7 .sal-rt-decisione')).trim();
    registro.controlla('la riga 7 è «nel registro»: lo dice al posto della decisione, e la frase rimanda a «Storico › Righe del registro»',
      decisione7 === 'nel registro' && (await conta(f, '#sal-riga-7 .sal-paga')) === 0
      && /Questa riga è nel registro: si decide in Storico › Righe del registro\./.test(await testo(f, '#sal-riga-7 [data-nel-registro]')), r7.replace(/\s+/g, ' ').slice(0, 200));
    const vTheta = await sospesoAVideo(f);
    registro.controlla('pagina di Theta: «sospes» non compare a video', vTheta.length === 0, vTheta.join(' | '));
    // Dalla 0.65.1 (seconda parte) la pagina non ha la pillola dello stato: dice
    // quello che dice Da fare. Theta ha la riga 2 con la lavorazione non
    // trovata: tocca alle Fatture, fuori dal percorso, senza fascia.
    const daScegliere = (await testo(f, '#sal-lavorazioni-da-scegliere')).replace(/\s+/g, ' ').trim();
    registro.controlla('pagina di Theta: «Lavorazione da scegliere: riga 2 · Tocca alle Fatture», come in Da fare, senza fascia dei passi',
      /Lavorazione da scegliere: riga 2 · Tocca alle Fatture/.test(daScegliere) && (await conta(f, '#sal-fascia')) === 0
      && (await conta(f, '#sal-riga-2 [data-lavorazione-da-scegliere]')) === 1 && (await conta(f, '#sal-riga-2 .sal-paga')) === 0, daScegliere);

    // --- 5b Scheda del Sospeso -----------------------------------------------------------------------
    registro.titolo('5b La scheda del conteggio fermo');
    await vai(F, scheda(CHIAVE_SOSPESO), '#sal-motivo-stato');
    // Dalla 0.65.1 (seconda parte) niente pillola: la pagina del conteggio fermo
    // ha il resoconto in «Da sistemare», senza fascia dei passi.
    const daSistemare = (await testo(f, '#sal-da-sistemare-qui h3')).trim();
    registro.controlla('la pagina dice «Da sistemare», col resoconto, senza fascia', daSistemare === 'Da sistemare' && (await conta(f, '#sal-da-sistemare-qui #sal-motivo-stato')) === 1
      && (await conta(f, '#sal-fascia')) === 0, daSistemare);
    const vSospeso = await sospesoAVideo(f);
    registro.controlla('scheda del conteggio fermo: «sospes» non compare a video', vSospeso.length === 0, vSospeso.join(' | '));

    // --- 6 Le regole nuove -----------------------------------------------------------------------------
    registro.titolo('6 «N per te», «Pronti da inviare», «Da verificare»');
    const regoleNuove = await f.evaluate(async () => {
      const c = await import('./modules/sal/centro.js');
      const idx = await import('./modules/sal/index.js');
      const reg = await import('./modules/sal/registri.js');
      const passi = await import('./modules/sal/passi.js');
      // Tre conteggi «Serve una tua verifica» (gialle da decidere): uno non ancora
      // girato, uno girato a me, uno girato a un altro. Dati inventati.
      const base = { stato: 'Verificato', verdi: 2, gialle: 1, rosse: 0, daDecidere: 1, validato: false };
      const conteggi = [
        { ...base, chiave: 'k1', daGuardare: true, girati: [] },
        { ...base, chiave: 'k2', daGuardare: false, girati: [{ idPersona: 'io' }] },
        { ...base, chiave: 'k3', daGuardare: false, girati: [{ idPersona: 'altro', persona: 'Persona di prova' }] },
        // Un conteggio fermo in attesa di una decisione: dalla 0.65.1 (seconda
        // parte) sta in «Conteggi da sistemare» e non conta nel «per te».
        { ...base, chiave: 'k4', stato: 'Sospeso', daGuardare: false, girati: [{ idPersona: 'altro' }] },
      ];
      // Dalla 0.65.1 (seconda parte) il numero «per te» è `percorso(...).totale`
      // (passi.js); «tutti» sono i SAL di Da fare (filtro «Tutti»).
      const parti = sv => {
        const p = passi.percorso({ supervisiona: sv, conteggi }, { idPersona: 'io' });
        return { tutti: p.daFare.length, miei: p.totale, te: p.tocca.map(v => v.c.chiave).join(','), sistemare: p.sistemare.map(v => v.c.chiave).join(',') };
      };
      const sup = parti(true);
      const lav = parti(false);
      const sal = [
        { id: 'a', pdf: 'x.pdf', invio: { a: 'A: prova@esempio.invalid', esito: 'Inviato', inviatoIl: '2026-11-21T10:00:00Z' } },
        { id: 'b', pdf: 'y.pdf', invio: { a: 'A: prova@esempio.invalid' } },
        { id: 'c', pdf: 'z.pdf', invio: { a: '', storico: true } },
        { id: 'd', pdf: '', invio: { a: '' } },
      ];
      return {
        sup, lav,
        pronti: c.prontiDaInviare({ invioAttivo: true, sal }).map(x => x.id).join(','),
        postaNonLetta: c.prontiDaInviare({ invioAttivo: true, posta: { letta: false }, sal }).length,
        spento: c.prontiDaInviare({ invioAttivo: false, sal }).length,
        giallo: idx.PAROLE_ESITO.Giallo, registro: reg.TESTI.esitoRiga.Giallo, passi: passi.PASSI.join('|'), parolaPasso: passi.TESTI_PASSI.passo(1, passi.TESTI_PASSI.daVerificare(2)),
      };
    });
    registro.controlla('chi supervisiona: 3 in Da fare, «2 per te» (il non girato e il girato a sé; non quello girato ad altri; il fermo fra i da sistemare)',
      regoleNuove.sup.tutti === 3 && regoleNuove.sup.miei === 2 && regoleNuove.sup.te === 'k1,k2' && regoleNuove.sup.sistemare === 'k4', JSON.stringify(regoleNuove.sup));
    registro.controlla('chi lavora: il suo numero coincide con «Tutti»', regoleNuove.lav.tutti === regoleNuove.lav.miei && regoleNuove.lav.tutti === 3, JSON.stringify(regoleNuove.lav));
    // «Pronti da inviare» è «Da inviare» dalla 0.65.1 (seconda parte): la regola resta.
    registro.controlla('«Da inviare»: fuori l\'inviato e quello della storia; niente con la posta non letta o l\'invio spento',
      regoleNuove.pronti === 'b,d' && regoleNuove.postaNonLetta === 0 && regoleNuove.spento === 0, JSON.stringify(regoleNuove));
    // La fascia «Giro dei conteggi · tutti i fornitori» e la sezione «Da
    // verificare» del riepilogo non ci sono più: al loro posto i quattro passi e
    // la parola del passo 1.
    registro.controlla('«Da verificare» nella pillola e nel registro; i quattro passi; «1 · Verifica righe: 2 da verificare»',
      regoleNuove.giallo === 'Da verificare' && regoleNuove.registro === 'da verificare' && regoleNuove.passi === 'Verifica righe|Approva|Bozza|Invia'
      && regoleNuove.parolaPasso === '1 · Verifica righe: 2 da verificare', JSON.stringify(regoleNuove));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
