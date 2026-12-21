// Collaudo 92 — la logica del SAL della 0.65.1, prima parte (consegna del
// 10/12/2026 23:43, punti 1–8; §2bis della revisione dell'usabilità del SAL).
// Funzioni VERE (identità, accesso, SAL, giri) su liste finte con DATI
// INVENTATI: i conteggi del collaudo 91 (prova d'uso) più due nuovi, «Mu»
// (tutte le righe validate, una «Da rivedere») ed «Epsilon» con la bozza vera
// (tutte le righe validate «Va bene»), e un SAL «Gamma 2» con l'invio già
// programmato.
//
// Per i punti 1, 2, 3 e 7 il collaudo FALLISCE sulla 0.65.0 (055949e) e passa
// sulla 0.65.1: è scritto per questo (il ritorno dello Sviluppo riporta i due
// esiti).
//
// Cosa cambia dalla 0.65.1, seconda parte («percorso unico del SAL», consegna
// dell'11/12/2026): #/sal è «Da fare» (un SAL per riga, al suo passo da 1 a 4,
// filtri «Tocca a te» e «Tutti», sotto «Conteggi da sistemare»); l'elenco dei
// conteggi è lo Storico (#/sal/storico); la scheda del conteggio è la pagina
// del SAL (fascia dei passi, un elenco solo di righe, tre pulsanti di decisione
// per riga, barra in fondo). Non esistono più: le celle del riepilogo coi «per
// te», l'avviso dei Conteggi, i gruppi «Da approvare» / «Serve una tua
// verifica» / «Bozze pronte», la pillola dello stato nella scheda, «Va bene ·
// si paga …» e il riepilogo «Pronti da inviare». Ogni punto prova la stessa
// cosa col suo equivalente nuovo; dove l'equivalente non c'è lo dice un
// commento. L'avviso della testata è giallo per disegno (importi.js).
// Un conteggio con una lavorazione non trovata (Lambda, Theta: riga 2 con
// LAV99999) sta in «Conteggi da sistemare», ma la sua pagina si apre e le sue
// righe si decidono.
//
// PREVISIONE:
//   1  «Approvato» solo se nessuna riga ferma la bozza: Mu (6 validate, la 5
//      «Da rivedere») nello Storico è «Da approvare», non «Approvato»; nella
//      sua pagina la fascia è al passo 1, la barra dice «Decise 5 di 6 ·
//      manca la riga 5» e la riga 5 «Da rivedere: va decisa di nuovo»; in Da
//      fare Mu è al passo 1 con «1 da verificare»; dopo «Pago il dichiarato»
//      sulla riga 5 nello Storico diventa «Approvato» e in Da fare passa al 2;
//   2  bozza pronta solo dopo l'approvazione: Iota (BozzaPronta del giro, 0
//      righe validate su 6) in Da fare è al passo 1, non al 4, e nella sua
//      pagina la fascia è al passo 1, senza «La bozza che parte»; Epsilon
//      (BozzaPronta, tutte «Va bene») è al passo 4, «bozza pronta»;
//   3  un SAL non sta in due stati: in Da fare ogni riga dice il suo passo e
//      una sola parola; nessuna riga al passo 2 dice «da verificare»; Theta
//      (righe gialle 3 e 5 decise) dice «Solo da verificare · 1» (la riga 2,
//      lavorazione non trovata), non 3; Theta e Lambda stanno in «Conteggi da
//      sistemare» con «Lavorazione da scegliere: riga 2»;
//   4  importi: la pagina di Lambda (testata 1.000 / 980 €, righe 3.535 /
//      3.455 €) ha l'avviso giallo «La testata non coincide con le righe.»
//      coi quattro numeri; Mu (testata uguale alle righe) no; nelle «Righe del
//      registro» la riga 3 di Lambda vale 435,00 € (ricalcolato);
//   5  i pulsanti dicono quanto si paga: «Pago il dichiarato · 465,00 €» (riga
//      3); con l'impostazione spenta niente «Pago il riferimento» (11/12 12:15);
//   6  «Va bene per le N righe che tornano» non prende la riga 2 di Lambda
//      («Lavorazione non trovata»): 3 righe, non 4, con «Esclusa la riga 2:
//      lavorazione non trovata.»; la riga 2 è «Da verificare»; dopo il clic la
//      riga 2 resta senza validazione;
//   7  un numero solo «per te»: Home («SAL che toccano a te · N»), menu e
//      «✓ Tocca a te · N» di Da fare sono lo stesso N, e sotto il filtro ci sono
//      N righe, tutte che toccano a te;
//   8  stato dell'invio: Gamma 2 (programmato) nei SAL emessi non è fra gli
//      «Emessi» (solo i partiti, 11/12 12:15) e dice «Parte …», senza pulsanti; mandando Gamma 1 il testo è
//      «Parte … · Annulla», senza numeri;
//   9  nessun errore in console, registro delle funzioni vuoto.
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0651-logica';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] }];

const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';
const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
const CHIAVE_ETA = 'FornitoreProvaEta/202612090800ConteggioProva7.xlsx|SNZ2.1';
const CHIAVE_THETA = 'FornitoreProvaTheta/202612090830ConteggioProva8.xlsx|BRU';
const CHIAVE_IOTA = 'FornitoreProvaIota/202612090900ConteggioProva9.xlsx|SNU';
const CHIAVE_KAPPA = 'FornitoreProvaKappa/202612090930ConteggioProva10.xlsx|TN1';
const CHIAVE_LAMBDA = 'FornitoreProvaLambda/202612091000ConteggioProva11.xlsx|MNG';
const CHIAVE_MU = 'FornitoreProvaMu/202612091030ConteggioProva12.xlsx|MAR';
const GAMMA1 = '202612051200SalProvaGamma1';
const GAMMA2 = '202612061200SalProvaGamma2';

module.exports = {
  nome: 'Logica del SAL della 0.65.1 (stati, bozza, importi, «Va bene», numero per te, invio)',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaListeSal } = await imp('src/liste-sal.js');
    const { creaSal } = await imp('src/sal.js');
    const finteMod = await imp('collaudi/liste-sal-finte.js');
    const { creaListeGiri } = await imp('src/liste-giri.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaListaGiriFinta, corseDiProva, ORA_COLLAUDO } = await imp('collaudi/lista-giri-finta.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const sito = 'https://esempio.sharepoint.invalid/sites/prova';

    // --- I dati: quelli del collaudo 91, più Mu, Epsilon validato e Gamma 2 ------------------
    const finte = finteMod.creaListeSalFinte();
    const { CHIAVE_A, CHIAVE_B } = finteMod;
    const conteggi = finte.dati.ConteggiSalProva;
    const righe = finte.dati.RigheConteggiSalProva;
    const modelloA = conteggi.find(x => x.Title === CHIAVE_A);
    const modelloB = conteggi.find(x => x.Title === CHIAVE_B);
    let id = 9000;
    const aggiungi = (chiave, da, campi, extraRighe = () => ({})) => {
      const modello = da === CHIAVE_A ? modelloA : modelloB;
      conteggi.push({ ...modello, ID: id++, Title: chiave, ...campi });
      for (const r of righe.filter(x => x.ChiaveConteggio === da)) {
        const n = Number(String(r.Title).split('|').pop());
        righe.push({ ...r, ID: id++, Title: `${chiave}|${n}`, ChiaveConteggio: chiave, ...extraRighe(n) });
      }
    };
    const lavorazioni = n => (n === 1 ? { Lavorazione: 'LAV01240', MotivoEsito: 'Prezzo da scheda senza listino: confrontato col SAL precedente.' }
      : n === 2 ? { Lavorazione: 'LAV99999', FontePrezzo: 'Contratto', DocumentoPrezzo: 'ListiniConcordati L1-0099 — listino di riferimento MNG' } : {});
    aggiungi(CHIAVE_ARRIVATO, CHIAVE_B, { Fornitore: 'Fornitore Prova Delta', Commessa: 'MAR', Stato: 'Arrivato', RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0 });
    aggiungi(CHIAVE_BOZZA, CHIAVE_B, { Fornitore: 'Fornitore Prova Epsilon', Commessa: 'TN1', Stato: 'BozzaPronta', NumeroSal: 2, BozzaSal: 'Archivio/Bozze/BozzaProvaEpsilon2.xlsx' });
    aggiungi(CHIAVE_ZETA, CHIAVE_B, { Fornitore: 'Fornitore Prova Zeta', Commessa: 'MAR', Stato: 'Sostituito' });
    aggiungi(CHIAVE_ETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Eta', Commessa: 'SNZ2.1', Stato: 'Girato', NumeroSal: 4 });
    aggiungi(CHIAVE_THETA, CHIAVE_A, { Fornitore: 'Fornitore Prova Theta', Commessa: 'BRU', Stato: 'Verificato', NumeroSal: 5, RigheGialle: 3 }, lavorazioni);
    righe.push({ ...righe.find(x => x.Title === `${CHIAVE_THETA}|5`), ID: id++, Title: `${CHIAVE_THETA}|7`, VoceFornitore: 'Voce di prova numero 7', RigaSospesa: 'RS-PROVA-009' });
    aggiungi(CHIAVE_IOTA, CHIAVE_A, { Fornitore: 'Fornitore Prova Iota', Commessa: 'SNU', Stato: 'BozzaPronta', NumeroSal: 6, BozzaSal: 'Archivio/Bozze/BozzaProvaIota6.xlsx' });
    aggiungi(CHIAVE_KAPPA, CHIAVE_B, { Fornitore: 'Fornitore Prova Kappa', Commessa: 'TN1', Stato: 'Validato', NumeroSal: 7 });
    aggiungi(CHIAVE_LAMBDA, CHIAVE_A, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'MNG', Stato: 'Verificato', NumeroSal: 8 }, lavorazioni);
    // Mu: le righe di A con la testata uguale alle righe (3.535 dichiarato, 3.455 ricalcolato).
    aggiungi(CHIAVE_MU, CHIAVE_A, { Fornitore: 'Fornitore Prova Mu', Commessa: 'MAR', Stato: 'Verificato', NumeroSal: 9, TotaleDichiarato: 3535, TotaleRicalcolato: 3455 });

    // L'invio acceso (collaudo 63). Gamma 1 da mandare; Gamma 2 con l'invio già
    // programmato (richiesta InviaSal «Nuova», chiesta adesso: una richiesta
    // vecchia dice «Chiesta il …: il giro non l'ha ancora presa», N2).
    finte.stato.invio = true;
    const salGamma = (titolo, numero, giorno) => ({
      ID: id++, Title: titolo, Fornitore: 'Fornitore Prova Gamma', Commessa: 'MAR', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: numero,
      DataSal: `2026-12-0${giorno}T12:00:00Z`, PeriodoDa: '', PeriodoA: '', ImportoSal: 1250, Credito: 1187.5, Ritenuta: 62.5,
      PercorsoPdf: `Archivio/SL/${titolo}.pdf`, EmessoIl: `2026-12-0${giorno}T15:00:00Z`, ChiaveConteggio: '', UltimoGiro: '2026-12-09T19:00:00Z',
      InvioNome: 'Gamma Prova srl', InvioA: 'A: ufficio@gamma-prova.invalid',
    });
    finte.dati.SalEmessiSalProva.push(salGamma(GAMMA1, 1, 5), salGamma(GAMMA2, 2, 6));
    finte.dati.RichiesteGiroSalProva.push({
      ID: id++, Title: GAMMA2, Tipo: 'InviaSal', RichiestaDa: 'Amministratore di prova', Richiesta: new Date().toISOString(), Stato: 'Nuova', Esito: '',
    });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const valida = (chiave, n, esito, quando = '2026-12-10T09:00:00Z') => finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${chiave}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
      Esito: esito, Nota: esito === 'Da rivedere' ? 'misura da chiedere' : '', Quando: quando, GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
    });
    valida(CHIAVE_THETA, 3, 'Va bene');
    valida(CHIAVE_THETA, 5, 'Va bene');
    valida(CHIAVE_ETA, 3, 'Da rivedere');
    for (const n of [1, 2, 3, 4, 6]) valida(CHIAVE_MU, n, 'Va bene');
    valida(CHIAVE_MU, 5, 'Da rivedere');
    for (const n of [1, 2, 3]) valida(CHIAVE_BOZZA, n, 'Va bene');

    const liste = creaListeSal({ sito, chiama: finte.chiama, ora: () => Date.now() });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const giri = creaGiri({
      identita, token: TOKEN, ora: () => ORA_COLLAUDO,
      liste: creaListeGiri({ sito, chiama: (...a) => creaListaGiriFinta({ righe: corseDiProva() }).chiama(...a) }),
    });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/giri')) return giri.gestisci(dati);
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, persona, opzioni) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Amministratore di prova' }));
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
      await t.pagina.reload();
      return t;
    }
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const vai = async (p, hash, sel) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(sel, { timeout: 20000 });
      await p.waitForTimeout(500);
    };
    const statoInElenco = (p, chiave) => p.$eval(`#sal-tabella tr[data-chiave="${chiave}"] [data-stato-app]`, x => ({ id: x.dataset.statoApp, t: x.innerText.trim() })).catch(() => ({ id: '', t: '' }));
    // Le righe di «Da fare» (da PC, filtro «Tutti»): chiave, passo e testo.
    const righeDaFare = p => p.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => ({
      chiave: r.dataset.sal, passo: Number(r.dataset.passo), te: r.dataset.toccaATe === 'true', testo: r.innerText.replace(/\s+/g, ' ').trim(),
      parola: ((r.querySelector('.sal-df-parola, .sal-df-avviso') || {}).dataset || {}).passoParola || (r.querySelector('.sal-df-parola') || {}).innerText || '',
    })));
    const daFareTutti = async p => {
      await vai(p, '#/sal?filtro=tutti', '#sal-da-fare');
      return righeDaFare(p);
    };
    const fascia = p => p.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));

    const F = await dispositivo('F', 'Amministratore di prova', PC);
    const f = F.pagina;

    // --- 7 Un numero solo «per te» ---------------------------------------------------------
    // Dalla 0.65.1 (seconda parte) le celle del riepilogo e l'avviso dei
    // Conteggi non ci sono più: il numero «per te» è il filtro «✓ Tocca a te · N»
    // di Da fare, e le righe sotto il filtro sono quelle che toccano a te.
    registro.titolo('7 Un numero solo «per te»: Home, menu, «Tocca a te» di Da fare');
    await vai(f, '#/home', '#sal-tocca .rie-conta');
    await f.waitForFunction(() => Boolean(document.querySelector('#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero')), null, { timeout: 15000 }).catch(() => {});
    const nHome = parseInt(await testo(f, '#sal-tocca .rie-conta'), 10);
    const nMenu = parseInt(await testo(f, '#barra-moduli .voce-moduli[data-modulo="sal"] .voce-numero'), 10);
    await vai(f, '#/sal', '#sal-da-fare');
    const filtroTe = spazi(await testo(f, '[data-filtro="te"]'));
    const nDaFare = parseInt((/^✓ Tocca a te · (\d+)$/.exec(filtroTe) || [])[1], 10);
    const sottoFiltro = await righeDaFare(f);
    registro.dice('numeri per te', JSON.stringify({ nHome, nMenu, filtroTe, righe: sottoFiltro.length }));
    registro.controlla('Home «SAL che toccano a te», menu e «✓ Tocca a te» di Da fare danno lo stesso numero',
      Number.isFinite(nHome) && nHome > 0 && nHome === nMenu && nMenu === nDaFare, `Home ${nHome}, menu ${nMenu}, Da fare «${filtroTe}»`);
    registro.controlla('sotto «Tocca a te» lo stesso numero di righe, tutte che toccano a te', sottoFiltro.length === nDaFare && sottoFiltro.every(r => r.te),
      sottoFiltro.map(r => `${r.chiave.split('/')[0]}#${r.passo}${r.te ? '' : ' (non te)'}`).join(' | '));

    // --- 1 «Approvato» solo senza righe «Da rivedere» ----------------------------------------
    registro.titolo('1 «Approvato» solo se nessuna riga ferma la bozza');
    await vai(f, '#/sal/storico', '#sal-tabella tbody tr');
    const mu = await statoInElenco(f, CHIAVE_MU);
    registro.controlla('Mu (6 validate, la 5 «Da rivedere») nello Storico è «Da approvare», non «Approvato»', mu.id === 'da-approvare' && mu.t === 'Da approvare', JSON.stringify(mu));
    // La pillola dello stato nella scheda non c'è più: lo dicono la fascia e la barra.
    await vai(f, scheda(CHIAVE_MU), '#sal-fascia');
    const fasciaMu = await fascia(f);
    registro.controlla('nella pagina di Mu la fascia è al passo 1, non oltre', fasciaMu === 'adesso,dopo,dopo,dopo', fasciaMu);
    const barraMu = spazi(await testo(f, '#sal-barra'));
    registro.controlla('la barra dice perché è ferma: «Decise 5 di 6 · manca la riga 5»', /Decise 5 di 6/.test(barraMu) && /manca la riga 5/.test(barraMu), barraMu);
    const decisione5 = spazi(await testo(f, '#sal-riga-5 .sal-rt-sommario [data-decisione]'));
    registro.controlla('la riga 5: «Da rivedere: va decisa di nuovo»', decisione5.endsWith('Da rivedere: va decisa di nuovo'), decisione5);

    // --- 4 Importi: testata e righe ---------------------------------------------------------
    registro.titolo('4 Importi: un totale solo e l\'avviso quando testata e righe non coincidono');
    registro.controlla('Mu (testata uguale alle righe): nessun avviso', !(await f.$('#sal-testata-diversa')));
    await vai(f, scheda(CHIAVE_LAMBDA), '#sal-righe-elenco');
    const avvisoLambda = spazi(await testo(f, '#sal-testata-diversa'));
    // Dalla 0.65.1 (seconda parte) l'avviso è giallo (importi.js, schizzo del Designer).
    // Dal n. 76 (0.72.3) la fascia gialla porta solo il confronto del fornitore (1.000 / 3.535); quello del giro (980 / 3.455) sta in «Per l'ufficio».
    // Chiuso, il riquadro non dà innerText: si legge textContent.
    const puff = spazi(await f.$eval('#sal-per-ufficio', x => x.textContent).catch(() => ''));
    registro.controlla('Lambda (testata 1.000 / 980 €, righe 3.535 / 3.455 €): fascia gialla coi due numeri del fornitore, il giro in «Per l\'ufficio»',
      /La testata non coincide con le righe\./.test(avvisoLambda) && /1\.000,00/.test(avvisoLambda) && /3\.535,00/.test(avvisoLambda) && !/980,00|3\.455,00/.test(avvisoLambda)
      && /980,00/.test(puff) && /3\.455,00/.test(puff)
      && await f.$eval('#sal-testata-diversa', x => x.classList.contains('avviso-attenzione')).catch(() => false), avvisoLambda);

    // --- 5 I pulsanti dicono quanto si paga ----------------------------------------------------
    // «Va bene · si paga …» non c'è più: la riga ha «Pago il dichiarato · N €» e
    // «Pago il riferimento · N €».
    registro.titolo('5 «Pago il dichiarato · …» e «Pago il riferimento · …»');
    // Con SAL_DECISIONI_IMPORTO spenta «Pago il riferimento» non c'è, nemmeno
    // spento (Designer, 11/12/2026 12:15, decisione 4).
    const dich3 = spazi(await testo(f, '#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]'));
    const rif3 = await f.$('#sal-riga-3 .sal-paga[data-pagamento="riferimento"]');
    registro.controlla('riga 3 (465,00 dichiarati): «Pago il dichiarato · 465,00 €», e niente «Pago il riferimento» (impostazione spenta)',
      dich3 === 'Pago il dichiarato · 465,00 €' && !rif3, `${dich3} | ${Boolean(rif3)}`);

    // --- 6 La lavorazione non trovata non «torna» --------------------------------------------
    registro.titolo('6 «Va bene per le N righe» senza la «Lavorazione non trovata»');
    const pill2 = await f.$eval('#sal-riga-2 .sal-rt-sommario [data-controllo]', x => ({ c: x.dataset.controllo, t: x.innerText.replace(/\s+/g, ' ').trim() })).catch(() => ({}));
    registro.controlla('la riga 2 (LAV99999) non è «Torna»: è «Da verificare»', pill2.c === 'Giallo' && /Da verificare$/.test(pill2.t || ''), JSON.stringify(pill2));
    const tutteVerdi = spazi(await testo(f, '#sal-tutte-verdi'));
    const escluse = spazi(await testo(f, '#sal-verdi-escluse'));
    registro.controlla('«Va bene per le 3 righe che tornano · …» (1, 4, 6), non 4, con «Esclusa la riga 2: lavorazione non trovata.»',
      /^Va bene per le 3 righe che tornano · /.test(tutteVerdi) && escluse === 'Esclusa la riga 2: lavorazione non trovata.', `${tutteVerdi} | ${escluse}`);

    // --- 3 Un SAL in un solo stato ------------------------------------------------------------
    // I gruppi del riepilogo non ci sono più: in Da fare ogni SAL è a un passo solo.
    registro.titolo('3 Un SAL non sta in due stati');
    await vai(f, scheda(CHIAVE_THETA), '#sal-righe-elenco');
    const filtroTheta = spazi(await testo(f, '[data-filtro-righe="verifica"]'));
    const righeTheta = await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
    registro.controlla('Theta (gialle 3 e 5 decise): «Solo da verificare · 1» (la riga 2), non 3', filtroTheta === '✓ Solo da verificare · 1' && righeTheta === '2', `${filtroTheta} | ${righeTheta}`);
    const tutti1 = await daFareTutti(f);
    const parolaGiusta = tutti1.filter(r => !r.parola.startsWith(`${r.passo} · `));
    registro.controlla('in Da fare ogni riga dice il suo passo, una parola sola', tutti1.length > 0 && parolaGiusta.length === 0, tutti1.map(r => `${r.passo} «${r.parola}»`).join(' | '));
    const passo2 = tutti1.filter(r => r.passo === 2);
    registro.controlla('nessuna riga al passo 2 dice «da verificare»', passo2.every(r => !/da verificare/i.test(r.testo)), passo2.map(r => r.testo.slice(0, 120)).join(' | '));
    const rMu = tutti1.find(r => r.chiave === CHIAVE_MU) || {};
    registro.controlla('Mu al passo 1 con «1 da verificare» (la riga «Da rivedere»)', rMu.passo === 1 && rMu.parola === '1 · Verifica righe: 1 da verificare', JSON.stringify(rMu));
    const passo1 = tutti1.filter(r => r.passo === 1 && r.te);
    registro.controlla('ogni SAL al passo 1 che tocca a te dice quante righe verificare', passo1.length > 0 && passo1.every(r => /: \d+ (da verificare|che tornano? da confermare)$/.test(r.parola)), passo1.map(r => r.parola).join(' | '));
    const sistemare = await f.$$eval('#sal-da-sistemare [data-sistemare]', x => x.map(r => ({ chiave: r.dataset.sistemare, testo: r.innerText.replace(/\s+/g, ' ').trim() })));
    const sisLav = sistemare.filter(s => s.chiave === CHIAVE_THETA || s.chiave === CHIAVE_LAMBDA);
    registro.controlla('Theta e Lambda in «Conteggi da sistemare» con «Lavorazione da scegliere: riga 2», non in Da fare',
      sisLav.length === 2 && sisLav.every(s => /Lavorazione da scegliere: riga 2/.test(s.testo)) && !tutti1.some(r => r.chiave === CHIAVE_THETA || r.chiave === CHIAVE_LAMBDA),
      sistemare.map(s => `${s.chiave.split('/')[0]}: ${s.testo.slice(0, 80)}`).join(' | '));

    // --- 2 Bozza pronta solo dopo l'approvazione ----------------------------------------------
    // Le «Bozze pronte da emettere» del riepilogo non ci sono più: il passo 4 di Da fare.
    registro.titolo('2 Bozza pronta solo dopo l\'approvazione');
    const rIota = tutti1.find(r => r.chiave === CHIAVE_IOTA) || {};
    const rEps = tutti1.find(r => r.chiave === CHIAVE_BOZZA) || {};
    registro.controlla('Iota (0 righe validate su 6) in Da fare è al passo 1, non al 4', rIota.passo === 1 && /^1 · Verifica righe/.test(rIota.parola), JSON.stringify(rIota));
    registro.controlla('Epsilon (tutte «Va bene») è al passo 4, «bozza pronta»', rEps.passo === 4 && rEps.parola === '4 · Invia: bozza pronta', JSON.stringify(rEps));
    await vai(f, scheda(CHIAVE_IOTA), '#sal-fascia');
    const fasciaIota = await fascia(f);
    registro.controlla('la pagina di Iota: fascia al passo 1, niente «La bozza che parte»', fasciaIota === 'adesso,dopo,dopo,dopo' && !(await f.$('#sal-bozza-che-parte')), fasciaIota);

    // --- 8 Stato dell'invio ---------------------------------------------------------------------
    // Il riepilogo «Pronti da inviare» di #/sal non c'è più (Gamma 1 e 2 non hanno
    // conteggio: non sono in Da fare); restano i SAL emessi e il SAL emesso.
    // Dalle correzioni del Designer dell'11/12/2026 12:15 (punto A) fra gli
    // «Emessi» solo i SAL partiti: Gamma 2, programmato e senza conteggio, sta
    // nella parte dei non partiti con «◷ Parte …», senza pulsanti.
    registro.titolo('8 Un SAL programmato non è fra gli «Emessi» (non è partito)');
    await vai(f, '#/sal/emessi', '#sal-tabella-emessi');
    const inPronti = await f.$$eval('#sal-pronti-da-inviare tr[data-id]', x => x.map(t => t.dataset.id));
    const inEmessi = await f.$$eval('#sal-emessi-inviati tr[data-id]', x => x.map(t => t.dataset.id));
    const rigaG2 = spazi(await testo(f, `#sal-pronti-da-inviare tr[data-id="${GAMMA2}"] [data-invio]`));
    registro.controlla('SAL emessi: Gamma 2 non fra gli «Emessi», con «◷ Parte …» e nessun pulsante',
      inPronti.includes(GAMMA2) && !inEmessi.includes(GAMMA2) && /^(◷ )?Parte (domani alle 7|alle 7|entro un quarto d'ora)$/.test(rigaG2)
        && (await f.$$('#sal-tabella-emessi .btn')).length === 0, `${inPronti.join(',')} | ${inEmessi.join(',')} | ${rigaG2}`);
    await vai(f, `#/sal/emesso?id=${GAMMA1}&manda=1`, '#sal-ant-manda');
    await f.click('#sal-ant-manda');
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 10000 });
    const annullabile = spazi(await testo(f, '#sal-invio-annullabile'));
    registro.controlla('mandando Gamma 1: «Parte … · Annulla», senza il numero dei secondi',
      /^Parte (domani alle 7|alle 7|entro un quarto d'ora) · Annulla$/.test(annullabile), annullabile);
    await f.click('#sal-invio-annulla');
    await f.waitForSelector('#sal-invio-avviso', { timeout: 5000 }).catch(() => {});
    registro.controlla('«Annulla»: niente è scritto', !finte.dati.RichiesteGiroSalProva.some(r => r.Title === GAMMA1), spazi(await testo(f, '#sal-invio-avviso')));

    // --- 4 bis L'importo della riga nelle «Righe del registro» ---------------------------------
    // «Serve una tua verifica» è nello Storico › «Righe del registro» (#/sal/sospese).
    registro.titolo('4 bis L\'importo che si paga anche nelle «Righe del registro»');
    await vai(f, '#/sal/sospese', '.sal-voce-sospesa');
    const rigaLambda3 = spazi(await testo(f, `[data-riga-conteggio="${CHIAVE_LAMBDA}|3"] .sal-importo`));
    registro.controlla('riga 3 di Lambda: 435,00 € (ricalcolato, come «Pago il riferimento» e «Il nostro SAL»), non 465,00', rigaLambda3 === '435,00 €', rigaLambda3);

    // --- 6 bis e 1 bis: le scritture -------------------------------------------------------------
    registro.titolo('6 bis «Va bene per le 3 righe» lascia la riga 2; 1 bis Mu approvato dopo la decisione');
    await vai(f, scheda(CHIAVE_LAMBDA), '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    await f.waitForFunction(() => /righe che tornano: pago il dichiarato/.test((document.querySelector('#sal-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const esitoLambda = spazi(await testo(f, '#sal-esito'));
    registro.controlla('l\'esito: «3 righe che tornano: pago il dichiarato.»', esitoLambda === '3 righe che tornano: pago il dichiarato.', esitoLambda);
    const validateLambda = finte.dati.ValidazioniSalProva.filter(v => String(v.ChiaveRiga).startsWith(`${CHIAVE_LAMBDA}|`)).map(v => Number(String(v.ChiaveRiga).split('|').pop())).sort();
    registro.controlla('validate le righe 1, 4 e 6; la riga 2 no', validateLambda.join(',') === '1,4,6', validateLambda.join(','));
    await vai(f, scheda(CHIAVE_MU), '#sal-riga-5 .sal-paga[data-pagamento="dichiarato"]');
    await f.click('#sal-riga-5 .sal-paga[data-pagamento="dichiarato"]');
    await f.waitForFunction(() => /Riga 5: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''), null, { timeout: 15000 }).catch(() => {});
    const esitoMu = spazi(await testo(f, '#sal-esito'));
    registro.controlla('l\'esito: «Riga 5: pago il dichiarato.»', esitoMu === 'Riga 5: pago il dichiarato.', esitoMu);
    await vai(f, '#/sal/storico', '#sal-tabella tbody tr');
    const muDopo = await statoInElenco(f, CHIAVE_MU);
    registro.controlla('dopo «Pago il dichiarato» sulla riga 5 Mu nello Storico è «Approvato»', muDopo.id === 'approvato', JSON.stringify(muDopo));
    const tutti2 = await daFareTutti(f);
    const muDopoDf = tutti2.find(r => r.chiave === CHIAVE_MU) || {};
    registro.controlla('e in Da fare Mu passa al passo 2, «righe tutte decise»', muDopoDf.passo === 2 && muDopoDf.parola === '2 · Approva: righe tutte decise', JSON.stringify(muDopoDf));

    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
