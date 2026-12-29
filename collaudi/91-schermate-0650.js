// Collaudo 91 — le schermate della 0.65.0 per il Designer (10/12/2026).
// Funzioni VERE (identità, accesso, SAL, giri) su liste finte con DATI INVENTATI
// (funzioni/collaudi/liste-sal-finte.js, lista-giri-finta.js), più i conteggi
// del collaudo 90 (ogni stato del giro), un conteggio «Lambda» in «Serve una tua
// verifica» con le lavorazioni e le fonti del prezzo, l'invio acceso (63) e un
// SAL nuovo da mandare (Gamma).
//
// Schermate in collaudi/materiale/schermate0650/, nome
// `[larghezza]-[chiaro|scuro]-[pagina].png`: a 1536 e 1920 in chiaro e scuro,
// a 360 (telefono) solo in chiaro. Pagine (dalla 0.65.1, seconda parte): home,
// dafare (#/sal: tabella da PC, lista al telefono), storico, storico-superati,
// pagina-sal (la pagina del SAL di Lambda, righe 1 e 2 aperte),
// righe-registro, emessi, emesso-storia.
//
// Cosa cambia dalla 0.65.1, seconda parte («percorso unico del SAL»): il
// riepilogo da PC (#/sal con le celle, «Da fare per te», la fascia «Giro dei
// conteggi» coi «N per te», «Pronti da inviare» a destra e «Vedi tutti i SAL
// emessi») e il SAL aperto nel riepilogo (#/sal?aperto=…) non ci sono più:
// #/sal è «Da fare» (dafare.js) e la scheda del conteggio è la pagina del SAL
// (pagina.js). Le schermate «sal» e «sal-aperto» diventano «dafare» e
// «pagina-sal»; «conteggi» e «conteggi-superati» diventano «storico» e
// «storico-superati» (#/sal/conteggi porta allo Storico); «verifica» diventa
// «righe-registro» (lo Storico la chiama «Righe del registro»). I controlli
// del riepilogo senza un equivalente nella pagina nuova sono tolti, ognuno con
// un commento; quelli di contenuto ancora validi restano. «Pronti da inviare»
// si chiama «Da inviare» (registri.js, TESTI.prontiDaInviare).
//
// PREVISIONE:
//   1  ogni schermata è scritta (file non vuoto);
//   2  in nessuna di queste pagine un testo visibile contiene «sospes»
//      (innerText del body, maiuscole o minuscole);
//   3  i contenuti attesi ci sono: Home con l'area Giri da PC; Da fare con le
//      linguette «Da fare» e «Storico», «✓ Tocca a te» acceso, «Tutti» e i
//      «Conteggi da sistemare» con Lambda; Storico coi nomi degli stati; i
//      superati con «Superato da uno più nuovo»; la pagina di Lambda con
//      briciole e titolo, «Lavorazione da scegliere: riga 2», «Solo da
//      verificare · 3» (2, 3 e 5), «Contributo magazzino», «confronto con lo
//      storico dei SAL», «listino di riferimento MNG», «Lavorazione non trovata
//      (LAV99999)» e i «Documenti del SAL n. 8»; «Dal conteggio» e «Dal
//      registro»; «Da inviare» ed «Emessi»; Alfa 1 «Inviato, data non
//      registrata» senza pulsante;
//   4  correzioni del Designer (10/12/2026 19:15) che valgono ancora:
//      «Lavorazione non trovata (LAV99999)»; «Inviato …» col testo in
//      app-testo-2 a 15 px e la spunta in app-ok; al telefono i titoli «Da
//      inviare» ed «Emessi» allineati al nome del fornitore, 16 semibold, filo
//      sotto da bordo a bordo, numero in app-testo-2; in nessuna pagina del SAL
//      (e nell'area SAL della Home) «da guardare», «da decidere», «da
//      validare»;
//   5  nessun errore in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0650-schermate';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0650');
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true };
const ALTEZZE = { 1536: 864, 1920: 1080, 360: 780 };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const PERSONE = [{ nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'decisioni'], ruoli: ['amministra'] }];

const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';
const CHIAVE_ZETA = 'FornitoreProvaZeta/202612010900ConteggioProva6.xlsx|MAR';
const CHIAVE_ETA = 'FornitoreProvaEta/202612090800ConteggioProva7.xlsx|SNZ2.1';
const CHIAVE_THETA = 'FornitoreProvaTheta/202612090830ConteggioProva8.xlsx|BRU';
const CHIAVE_IOTA = 'FornitoreProvaIota/202612090900ConteggioProva9.xlsx|SNU';
const CHIAVE_KAPPA = 'FornitoreProvaKappa/202612090930ConteggioProva10.xlsx|TN1';
const CHIAVE_LAMBDA = 'FornitoreProvaLambda/202612091000ConteggioProva11.xlsx|MNG';
const ALFA1 = '202610151200SalProvaAlfa1';
const GAMMA1 = '202612051200SalProvaGamma1';

module.exports = {
  nome: 'Schermate per il Designer (Home, SAL: Da fare, Storico, pagina del SAL, righe del registro, emessi)',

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

    // --- I dati: quelli del collaudo 90 ------------------------------------------------------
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
    // Lambda: «Serve una tua verifica» (gialle 3 e 5 da decidere) con le lavorazioni
    // e le fonti del prezzo di Theta, per la scheda da fotografare.
    aggiungi(CHIAVE_LAMBDA, CHIAVE_A, { Fornitore: 'Fornitore Prova Lambda', Commessa: 'MNG', Stato: 'Verificato', NumeroSal: 8 }, lavorazioni);

    // L'invio acceso (collaudo 63). Alfa 1 resta com'è: nato prima del primo invio
    // (Alfa 2, 21/11) è della storia, «Inviato, data non registrata». Gamma 1 nasce
    // dopo, con l'indirizzo: è il SAL nuovo da mandare.
    finte.stato.invio = true;
    finte.dati.SalEmessiSalProva.push({
      ID: id++, Title: GAMMA1, Fornitore: 'Fornitore Prova Gamma', Commessa: 'MAR', SerieSal: 'Serie di prova', Genere: 'Lavori', NumeroSal: 1,
      DataSal: '2026-12-05T12:00:00Z', PeriodoDa: '', PeriodoA: '', ImportoSal: 1250, Credito: 1187.5, Ritenuta: 62.5,
      PercorsoPdf: `Archivio/SL/${GAMMA1}.pdf`, EmessoIl: '2026-12-05T15:00:00Z', ChiaveConteggio: '', UltimoGiro: '2026-12-09T19:00:00Z',
      InvioNome: 'Gamma Prova srl', InvioA: 'A: ufficio@gamma-prova.invalid',
    });

    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    const valida = (chiave, n, esito) => finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: `${chiave}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
      Esito: esito, Nota: esito === 'Da rivedere' ? 'misura da chiedere' : '', Quando: '2026-12-10T09:00:00Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
    });
    valida(CHIAVE_THETA, 3, 'Va bene');
    valida(CHIAVE_THETA, 5, 'Va bene');
    valida(CHIAVE_ETA, 3, 'Da rivedere');
    // 0.65.1: Eta («Girato») è girato a un'altra persona, così una cella ha «N per te»
    // diverso dal totale (prima lo faceva la regola di «per te», che contava Eta fuori).
    finte.dati.ValidazioniSalProva.push({
      ID: id++, Title: `evento-prova-${id}`, ChiaveRiga: CHIAVE_ETA, IdPersona: 'persona-prova-altra', Persona: 'Validatore di prova',
      Esito: '', Nota: '', Quando: '2026-12-10T08:00:00Z', GiratoDa: 'Amministratore di prova', GiratoIl: '2026-12-10T08:00:00Z', Dispositivo: 'collaudo',
    });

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
      // Chi ha il modulo Decisioni vede il riquadro dei Giri (collaudo 86; dalla 0.66.7 non basta amministrare).
      identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    // «Da verificare» ovunque (Francesco, 10/12/2026 alle 19:2x). In Home conta
    // solo l'area SAL: le altre aree hanno parole loro (Fatture «da validare»,
    // il riassunto scritto dai giri).
    const paroleVietate = (p, nome) => p.evaluate(home => {
      const dove = home ? document.querySelector('.area-scheda[data-area="sal"]') : document.querySelector('#vista');
      const t = dove ? dove.innerText : '';
      return (t.match(/[^\n]*\b(da guardare|da decidere|da validare)\b[^\n]*/gi) || []).map(x => x.trim().slice(0, 80));
    }, nome === 'home');
    const sospesoAVideo = p => p.evaluate(() => (document.body.innerText.match(/[^\n]*sospes[^\n]*/gi) || []).map(r => r.trim().slice(0, 80)));

    // Una pagina: tema, indirizzo, attesa, preparazione (clic), poi la schermata
    // intera. La vista da PC scorre dentro sé (collaudo 88): per la pagina intera
    // si allunga la finestra fino al fondo di #vista.
    const scritte = [];
    async function fotografa(t, { larghezza, tema, nome, hash, attesa, prepara, verifica }) {
      const p = t.pagina;
      const altezza = ALTEZZE[larghezza];
      await p.setViewportSize({ width: larghezza, height: altezza });
      await p.evaluate(x => window.temaApp.imposta(x), tema);
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.reload();
      await p.waitForSelector(attesa, { timeout: 20000 });
      await p.waitForTimeout(800);
      if (prepara) await prepara(p);
      const dove = `${nome} a ${larghezza}, ${tema}`;
      const temaInUso = await p.evaluate(() => document.documentElement.dataset.tema);
      registro.controlla(`${dove}: tema in uso «${tema}»`, temaInUso === tema, temaInUso);
      if (verifica) await verifica(p, dove);
      const vietate = await paroleVietate(p, nome);
      registro.controlla(`${dove}: niente «da guardare», «da decidere», «da validare» a video`, vietate.length === 0, vietate.join(' | '));
      const vSos = await sospesoAVideo(p);
      // Anche in Home: il riassunto SAL dice «N righe da decidere» (core/home.js, 0.65.0).
      registro.controlla(`${dove}: «sospes» non compare a video`, vSos.length === 0, vSos.join(' | '));
      const fondo = await p.evaluate(() => {
        const v = document.querySelector('#vista');
        return v ? Math.ceil(v.getBoundingClientRect().top + v.scrollHeight + 24) : 0;
      });
      if (fondo > altezza) {
        await p.setViewportSize({ width: larghezza, height: Math.min(fondo, 12000) });
        await p.waitForTimeout(400);
      }
      fs.mkdirSync(CARTELLA, { recursive: true });
      const file = path.join(CARTELLA, `${larghezza}-${tema}-${nome}.png`);
      if (fs.existsSync(file)) fs.writeFileSync(file, Buffer.alloc(0));
      await p.screenshot({ path: file, fullPage: true });
      const scritto = fs.existsSync(file) && fs.statSync(file).size > 5000;
      registro.controlla(`${dove}: schermata scritta (${path.basename(file)})`, scritto, scritto ? `${fs.statSync(file).size} byte` : 'mancante o vuota');
      scritte.push(file);
      await p.setViewportSize({ width: larghezza, height: altezza });
    }

    // --- Le pagine -------------------------------------------------------------------------------
    const contiene = (sel, parole) => async (p, dove) => {
      const tx = await testo(p, sel);
      for (const w of parole) registro.controlla(`${dove}: «${w}»`, tx.includes(w), tx.replace(/\s+/g, ' ').slice(0, 160));
    };
    // Nella pagina del SAL una riga si apre toccando il suo sommario (con «Tutte»
    // se il filtro «Solo da verificare» la nasconde).
    const apriRiga = n => async p => {
      if (!(await p.$(`#sal-riga-${n}`))) { await p.click('[data-filtro-righe="tutte"]').catch(() => {}); await p.waitForTimeout(200); }
      if (!(await p.$(`#sal-riga-${n} .sal-rt-dettaglio`))) { await p.click(`#sal-riga-${n} .sal-rt-sommario`).catch(() => {}); await p.waitForTimeout(200); }
    };
    // «Da fare»: le linguette, i filtri e Lambda fra i conteggi da sistemare (da
    // PC la tabella, al telefono la lista).
    const verificaDaFare = elenco => async (p, dove) => {
      await contiene('#vista', ['Da fare', 'Storico', 'Tocca a te', 'Tutti', 'Conteggi da sistemare'])(p, dove);
      const acceso = await p.$eval('[data-filtro="te"]', b => b.getAttribute('aria-pressed')).catch(() => '');
      const filtroTe = (await testo(p, '[data-filtro="te"]')).replace(/\s+/g, ' ').trim();
      registro.controlla(`${dove}: «✓ Tocca a te» acceso all'ingresso`, acceso === 'true' && /^✓ Tocca a te · \d+$/.test(filtroTe), filtroTe);
      const righeDf = await p.$$eval(`${elenco} [data-sal]`, x => x.length);
      registro.controlla(`${dove}: i SAL che toccano a te, uno per riga (${elenco})`, righeDf >= 1, String(righeDf));
      const lambda = (await testo(p, `#sal-da-sistemare [data-sistemare="${CHIAVE_LAMBDA}"]`)).replace(/\s+/g, ' ');
      registro.controlla(`${dove}: Lambda in «Conteggi da sistemare»: «Lavorazione da scegliere: riga 2»`, /Lavorazione da scegliere: riga 2/.test(lambda), lambda);
    };
    const PAGINE_PC = [
      {
        nome: 'home', hash: '#/home', attesa: '#riquadro-giri',
        verifica: async (p, dove) => {
          const aree = await p.$$eval('.area-scheda:not([hidden])', x => x.map(a => a.dataset.area));
          registro.controlla(`${dove}: aree a video con SAL e Giri`, aree.includes('giri') && aree.includes('sal'), aree.join(','));
        },
      },
      // Dalla 0.65.1 (seconda parte) #/sal è «Da fare». Tolti i controlli del
      // riepilogo che non ha più equivalente: celle e «N per te» delle celle,
      // SAL tutti chiusi all'ingresso, «Giro dei conteggi · tutti i fornitori»,
      // «Pronti da inviare · 2» a destra con Gamma e Beta 1 (SAL senza
      // conteggio: stanno solo nei SAL emessi, fotografati sotto) e «Vedi tutti
      // i SAL emessi». Il numero «per te» lo prova il collaudo 92.
      { nome: 'dafare', hash: '#/sal', attesa: '#sal-df-tabella', verifica: verificaDaFare('#sal-df-tabella') },
      // Il SAL aperto nel riepilogo (#/sal?aperto=…) non c'è più: Lambda si
      // fotografa nella sua pagina (pagina-sal, sotto). Tolti «Tutte le altre
      // righe · 4 · … non ancora validate» e il riassunto «! 2 da verificare»
      // della linguetta, che non hanno un equivalente.
      { nome: 'storico', hash: '#/sal/storico', attesa: '#sal-tabella tbody tr', verifica: contiene('#vista', ['Da fare', 'Storico', 'Conteggi', 'Serve una tua verifica', 'Da approvare', 'Nuovo', 'Approvato']) },
      { nome: 'storico-superati', hash: '#/sal/storico?superati=1', attesa: '#sal-tabella tbody tr',
        prepara: async p => {
          if (!(await p.$eval('#sal-filtro-superati', c => c.checked).catch(() => true))) {
            await p.check('#sal-filtro-superati');
            await p.waitForTimeout(500);
          }
        },
        verifica: contiene('#vista', ['Superato da uno più nuovo']) },
      // La pagina del SAL di Lambda: la pillola «Serve una tua verifica» della
      // scheda non c'è più (Lambda è fra i «Conteggi da sistemare»: lo dice
      // l'avviso in testa); «Da verificare · 2» è il filtro «Solo da verificare
      // · 3», che conta anche la riga 2 (lavorazione non trovata, 0.65.1 punto 6).
      { nome: 'pagina-sal', hash: scheda(CHIAVE_LAMBDA), attesa: '#sal-righe-elenco',
        prepara: async p => { await apriRiga(1)(p); await apriRiga(2)(p); },
        verifica: async (p, dove) => {
          const testa = `${(await testo(p, '.sal-briciole')).trim()} | ${(await testo(p, '#sal-titolo')).trim()}`.replace(/\s+/g, ' ');
          registro.controlla(`${dove}: briciole «SAL › Da fare › Fornitore Prova Lambda» e titolo col SAL n. 8`, /SAL › Da fare › Fornitore Prova Lambda/.test(testa) && /Fornitore Prova Lambda · MNG · SAL n\. 8/.test(testa), testa);
          const avviso = (await testo(p, '#sal-lavorazioni-da-scegliere')).replace(/\s+/g, ' ');
          registro.controlla(`${dove}: in testa «Lavorazione da scegliere: riga 2 · Tocca alle Fatture»`, /Lavorazione da scegliere: riga 2 · Tocca alle Fatture/.test(avviso), avviso);
          await contiene('#vista', ['Contributo magazzino', 'listino di riferimento MNG', 'Lavorazione non trovata (LAV99999)', 'Documenti del SAL n. 8'])(p, dove);
          // Il motivo del giro della riga 1 (verde: «Prezzo da scheda senza
          // listino: …», a video «confronto con lo storico dei SAL») stava nella
          // riga aperta della scheda; nella pagina nuova si legge solo per le
          // righe non verdi (pagina.js, voceHtml) e il dettaglio non ha più
          // «Motivo». Il controllo resta: se manca è da decidere se è voluto.
          const riga1 = (await testo(p, '#sal-riga-1')).replace(/\s+/g, ' ');
          registro.controlla(`${dove}: la riga 1 aperta (verde) dice il motivo del giro, «confronto con lo storico dei SAL»`, riga1.includes('confronto con lo storico dei SAL'), riga1.slice(0, 300));
          await p.click('[data-filtro-righe="verifica"]').catch(() => {});
          await p.waitForTimeout(200);
          const filtro = (await testo(p, '[data-filtro-righe="verifica"]')).replace(/\s+/g, ' ').trim();
          const daVer = await p.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
          registro.controlla(`${dove}: «✓ Solo da verificare · 3» con le righe 2, 3 e 5`, filtro === '✓ Solo da verificare · 3' && daVer === '2,3,5', `${filtro} | ${daVer}`);
          await apriRiga(1)(p);
        } },
      { nome: 'righe-registro', hash: '#/sal/sospese', attesa: '.sal-voce-sospesa', verifica: contiene('#vista', ['Righe del registro', 'Dal conteggio', 'Dal registro']) },
      { nome: 'emessi', hash: '#/sal/emessi', attesa: '#sal-pronti-da-inviare',
        verifica: async (p, dove) => { await contiene('#vista', ['Da inviare', 'Emessi', 'Inviato, data non registrata'])(p, dove); await inviatoGrigio(p, dove); } },
      { nome: 'emesso-storia', hash: `#/sal/emesso?id=${ALFA1}`, attesa: '#sal-meta-emesso',
        verifica: async (p, dove) => {
          await contiene('#vista', ['data non registrata'])(p, dove);
          registro.controlla(`${dove}: nessun pulsante d'invio`, (await p.$$('#sal-manda, .sal-manda-riga')).length === 0);
        } },
    ];
    // Al telefono: la Home senza Giri (sono per PC), l'elenco al posto del riepilogo.
    // «Inviato …»: il testo in app-testo-2 a 15 px, la spunta in app-ok (punto 3). Nella tabella da PC dello
    // Storico, invece, a 14 px e senza spunta: è il caso normale (Designer, 28/12/2026, «Mercury»).
    const inviatoGrigio = async (p, dove) => {
      const m = await p.evaluate(() => {
        const col = v => { const d = document.createElement('span'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
        return { testo2: col('--app-testo-2'), ok: col('--app-ok'), righe: [...document.querySelectorAll('.sal-invio-ok')].map(s => { const g = s.querySelector('.sal-invio-segno'); return { c: getComputedStyle(s).color, px: getComputedStyle(s).fontSize, tabella: !!s.closest('#sal-tabella-emessi'), segno: g ? getComputedStyle(g).color : '' }; }) };
      });
      registro.controlla(`${dove}: «Inviato …» in app-testo-2; in tabella 14 px senza spunta, altrove 15 px con la spunta in app-ok`, m.righe.length >= 1
        && m.righe.every(x => x.c === m.testo2 && (x.tabella ? x.px === '14px' && x.segno === '' : x.px === '15px' && x.segno === m.ok)), JSON.stringify(m).slice(0, 240));
    };
    // Al telefono i titoli delle parti allineati al nome del fornitore, col filo
    // da bordo a bordo, 16 semibold, il numero in app-testo-2 (punto 4).
    const titoliParti = async (p, dove) => {
      const m = await p.evaluate(() => {
        const col = v => { const d = document.createElement('span'); d.style.color = `var(${v})`; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; };
        const nome = document.querySelector('#sal-lista-emessi .sal-voce .sal-tit');
        const xNome = nome ? Math.round(nome.getBoundingClientRect().left) : -1;
        return { testo2: col('--app-testo-2'), xNome, titoli: [...document.querySelectorAll('#sal-lista-emessi h2.sal-parte-emessi')].map(h => {
          const r = document.createRange(); r.selectNodeContents(h); const xt = Math.round(r.getBoundingClientRect().left);
          const scheda = h.closest('.sal-scheda').getBoundingClientRect(); const b = h.getBoundingClientRect(); const cs = getComputedStyle(h);
          const conta = h.querySelector('.sal-parte-conta');
          return { t: h.innerText.trim(), xt, sinistra: Math.round(b.left - scheda.left), destra: Math.round(scheda.right - b.right), filo: cs.borderBottomWidth, px: cs.fontSize, peso: cs.fontWeight, conta: conta ? getComputedStyle(conta).color : '' };
        }) };
      });
      registro.controlla(`${dove}: «Da inviare» ed «Emessi» allineati al nome del fornitore, filo da bordo a bordo, 16 semibold, numero in app-testo-2`,
        m.titoli.length === 2 && /^Da inviare · \d+$/.test(m.titoli[0].t) && /^Emessi · \d+$/.test(m.titoli[1].t)
        && m.titoli.every(x => Math.abs(x.xt - m.xNome) <= 1 && x.sinistra <= 1 && x.destra <= 1 && x.filo === '1px' && x.px === '16px' && Number(x.peso) >= 600 && x.conta === m.testo2), JSON.stringify(m));
    };
    const PAGINE_TELEFONO = PAGINE_PC.map(x => {
      // Dalla 0.66.5 al telefono la Home ha solo le tessere (Francesco, 15/12/2026).
      if (x.nome === 'home') return { ...x, attesa: '.griglia-moduli .tessera', verifica: async (p, dove) => registro.controlla(`${dove}: solo le tessere, nessuna scheda d'area`, (await p.$$('.home-aree, .area-scheda')).length === 0) };
      // Al telefono «Da fare» è una lista (#sal-df-lista).
      if (x.nome === 'dafare') return { ...x, attesa: '#sal-df-lista', verifica: verificaDaFare('#sal-df-lista') };
      if (x.nome === 'storico' || x.nome === 'storico-superati') return { ...x, attesa: '#sal-corpo :is(.sal-voce, #sal-tabella tbody tr, #sal-vuoto)', prepara: x.nome === 'storico-superati' ? x.prepara : null };
      if (x.nome === 'emessi') {
        return { ...x, attesa: '#sal-corpo :is(#sal-lista-emessi .sal-voce, #sal-pronti-da-inviare)',
          verifica: async (p, dove) => { await contiene('#vista', ['Inviato, data non registrata'])(p, dove); await inviatoGrigio(p, dove); await titoliParti(p, dove); } };
      }
      return x;
    });

    registro.titolo('Da PC: 1536 e 1920, chiaro e scuro');
    const F = await dispositivo('F', 'Amministratore di prova', PC);
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        for (const pg of PAGINE_PC) await fotografa(F, { larghezza, tema, ...pg });
      }
    }

    registro.titolo('Telefono: 360, chiaro');
    const T = await dispositivo('T', 'Amministratore di prova', TELEFONO);
    for (const pg of PAGINE_TELEFONO) await fotografa(T, { larghezza: 360, tema: 'chiaro', ...pg });

    registro.dice('schermate', `${scritte.length} in ${CARTELLA}`);
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
