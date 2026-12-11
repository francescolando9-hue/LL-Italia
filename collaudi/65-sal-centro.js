// Collaudo 65 — SAL, la pagina come centro: «Riepilogo» (0.64.1). Funzione vera
// del SAL (funzioni/src/sal.js) su liste finte con DATI INVENTATI
// (funzioni/collaudi/liste-sal-finte.js), più un conteggio «Arrivato» e uno
// «Bozza pronta» aggiunti qui.
//
// PREVISIONE (schizzo del Designer del 10/12/2026 10:32, correzioni delle 10:35):
//   1  da PC #/sal è il riepilogo: segmenti «Riepilogo · Conteggi · Serve una
//      tua verifica · SAL emessi» con «Riepilogo» scelto, niente «Indietro»;
//      «Giro dei conteggi · tutti i fornitori» con le quattro celle degli stati (0.65.1: Nuovo 1,
//      Serve una tua verifica 2, Da approvare 1, Approvato 2: la bozza è approvata) e l'ora dell'ultimo giro;
//   2  «Da fare per te · 4»: «Serve una tua verifica · 2» (Alfa, che si apre con
//      «Da verificare · 2», e il Sospeso con «Decisione: da prendere» e «Apri la
//      decisione»), «Da approvare · 1» (Beta, chiuso), Bozze pronte da emettere · 1;
//   3  nel riepilogo «Va bene» su una riga scrive UNA validazione; «Non va bene»
//      senza nota non scrive e chiede cosa non torna; «Va bene per le 4 righe
//      che tornano» scrive quattro validazioni;
//   4  «Pronti da inviare · 1» (0.65.0: solo i non mandati, Beta), per cantiere;
//      gli inviati non ci sono; in fondo «Vedi tutti i SAL emessi»; toccando un
//      SAL cambia «Documenti»; «Copia il percorso» c'è sul PDF;
//   5  «Apri la bozza» apre la scheda su «Il nostro SAL»; «Gira a…» apre la
//      scheda con le persone già lette;
//   6  #/sal/conteggi e #/sal?stato=… sono l'elenco, senza «Indietro»; le celle
//      portano al filtro del loro stato; i collegamenti di prima (?stato=da-validare)
//      portano a «Tutti»;
//   7  al telefono #/sal resta l'elenco, senza «Riepilogo»;
//   8  chi lavora vede solo ciò che è girato a lui;
//   9  testi secondari mai sotto 14 px; «Va bene» pieno: in chiaro verde pieno con
//      la scritta bianca, in scuro verde con la scritta scura; niente di lato a
//      1536 e 1920; schermate chiaro e scuro; nessun errore in console.
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL): il
// riepilogo non c'è più; #/sal è «Da fare» (dafare.js) e ogni SAL ha la sua
// pagina (pagina.js). Punto per punto:
//   1  linguette «Da fare · Storico» con «Da fare» scelta, niente «Indietro».
//      Le quattro celle non ci sono più: gli stessi numeri (Nuovo 1, Serve una
//      tua verifica 2, Da approvare 1, Approvato 2) li dà il filtro «Stato»
//      dello Storico, che tiene ?stato=… nell'indirizzo. L'ora dell'ultimo giro
//      e le cifre in colore d'azione sono tolte con le celle: l'Arrivato, in
//      Da fare, dice «1 · Verifica righe: le controlla il giro» e tocca al giro;
//      «Te» si vede solo sulle righe che toccano a te;
//   2  «Da fare per te · 4» → «✓ Tocca a te · 3» (perTe: Alfa, Beta, la bozza
//      di Epsilon; il Sospeso non conta) e «Tutti · 4» (anche l'Arrivato). Alfa
//      «1 · Verifica righe: 2 da verificare»; la bozza «4 · Invia: bozza pronta»
//      con «Controlla e invia» (era «Bozze pronte da emettere» con «Apri la
//      bozza»); il Sospeso sta in «Conteggi da sistemare» col motivo in parole
//      e «Scegli il cantiere» (era «Decisione: da prendere» e «Apri la
//      decisione»). Il dettaglio di Alfa (righe da verificare, campi, «Va bene
//      per le 4») si guarda nella sua pagina: filtro «✓ Solo da verificare · 2»,
//      pillola gialla «Da verificare», «Va bene per le 4 righe che tornano ·
//      2.195,00 €»;
//   3  si decide nella pagina del SAL. «Non va bene» e «Da rivedere» non si
//      offrono più (scelta di Francesco dell'11/12): al loro posto «Pago il
//      dichiarato» con la nota, UNA validazione «Va bene» con la nota, e la
//      riga esce da «Solo da verificare»; «Va bene per le 4» quattro; la riga 5
//      una; in tutto 6;
//   4  «Pronti da inviare» è «Da inviare» in Storico › Emessi: solo Beta, con
//      «Manca l'indirizzo»; gli inviati fra gli «Emessi». Il raggruppamento per
//      cantiere e «Vedi tutti i SAL emessi» sono tolti col riepilogo (lo
//      Storico ha il filtro del cantiere e la sotto-scheda «Emessi»).
//      «Documenti» sta nella pagina di ogni SAL (non segue più l'ultimo
//      aperto): nella pagina di Beta il PDF, il conteggio, il nostro SAL («Non
//      ancora creato: nasce al passo 3») e la mail; filo blu e «chiuso Beta»
//      tolti;
//   5  la bozza: dalla riga di Da fare «Controlla e invia» apre la pagina di
//      Epsilon al passo 4, con «La bozza che parte» e «Il nostro SAL» da aprire
//      (era &vista=nostro); «Gira a…» sta nella pagina del SAL (&gira=1 la apre
//      con le persone già lette);
//   6  #/sal/conteggi e #/sal?stato=… portano allo Storico (#/sal/storico);
//   7  al telefono #/sal è «Da fare», senza riepilogo;
//   8  chi lavora senza giri: «Niente che tocchi a te nel SAL.»;
//   9  «Va bene» pieno non c'è più: la decisione presa si vede nel pulsante
//      scelto (in chiaro blu d'azione con la scritta bianca, in scuro blu con
//      la scritta scura) e nel quadratino verde della colonna «La tua
//      decisione» (in chiaro verde pieno con la scritta bianca, in scuro verde
//      con la scritta scura); il pulsante non scelto e acceso col fondo della
//      scheda (riga 1 di Beta); con SAL_DECISIONI_IMPORTO spenta «Pago il
//      riferimento» e «Non la pago» non ci sono (dall'11/12/2026 12:15).
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0641';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const spazi = t => String(t || '').replace(/\s+/g, ' ').trim();
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';
const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

module.exports = {
  nome: 'SAL: da «Riepilogo» a «Da fare» e la pagina del SAL',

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
    const { CHIAVE_A, CHIAVE_B, CHIAVE_SOSPESO } = finteMod;
    // Due conteggi in più: uno appena arrivato e uno con la bozza pronta.
    const giroOggi = new Date(); giroOggi.setHours(7, 42, 0, 0);
    const conteggiFinti = finte.dati.ConteggiSalProva;
    const modello = conteggiFinti.find(x => x.Title === CHIAVE_B);
    conteggiFinti.push({
      ...modello, ID: 901, Title: CHIAVE_ARRIVATO, Fornitore: 'Fornitore Prova Delta', Commessa: 'MAR', Stato: 'Arrivato', NumeroSal: 1,
      RigheVerdi: 0, RigheGialle: 0, RigheRosse: 0, UltimoGiro: giroOggi.toISOString(),
    });
    conteggiFinti.push({
      ...modello, ID: 902, Title: CHIAVE_BOZZA, Fornitore: 'Fornitore Prova Epsilon', Commessa: 'TN1', Stato: 'BozzaPronta', NumeroSal: 2,
      TotaleDichiarato: 2000, TotaleRicalcolato: 2000, BozzaSal: 'Archivio/Bozze/BozzaProvaEpsilon2.xlsx',
    });
    // Le righe della bozza: quelle di Beta, col nuovo conteggio.
    for (const r of finte.dati.RigheConteggiSalProva.filter(x => x.ChiaveConteggio === CHIAVE_B)) {
      finte.dati.RigheConteggiSalProva.push({ ...r, ID: r.ID + 1000, Title: r.Title.replace(CHIAVE_B, CHIAVE_BOZZA), ChiaveConteggio: CHIAVE_BOZZA });
    }
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    let avanti = 0;
    const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => Date.now() + avanti });
    const sal = creaSal({ identita, liste, token: TOKEN });
    const registroFunzioni = [];
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/sal')) return sal.gestisci(dati, { registra: (p, e) => registroFunzioni.push(`${p}: ${e && e.message}`) });
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/magazzino')) return { stato: 200, corpo: { esito: 'ok', cantieri: [], bolle: [], ordini: [], carichi: [], letto: new Date().toISOString() } };
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const idDi = nome => persone.find(p => p.nome === nome).id;
    // 0.65.1, punto 2: la bozza è pronta solo se il conteggio è approvato, quindi le righe
    // della bozza hanno tutte «Va bene».
    for (const r of finte.dati.RigheConteggiSalProva.filter(x => x.ChiaveConteggio === CHIAVE_BOZZA)) {
      const n = String(r.Title).split('|').pop();
      finte.dati.ValidazioniSalProva.push({
        ID: 9000 + Number(n), Title: `evento-prova-bozza-${n}`, ChiaveRiga: `${CHIAVE_BOZZA}|${n}`, IdPersona: idDi('Amministratore di prova'), Persona: 'Amministratore di prova',
        Esito: 'Va bene', Nota: '', Quando: '2026-12-09T09:00:00Z', GiratoDa: '', GiratoIl: '', Dispositivo: 'collaudo',
      });
    }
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
    const validazioni = () => finte.dati.ValidazioniSalProva.filter(x => x.Esito);
    const scheda = chiave => `#/sal/scheda?chiave=${encodeURIComponent(chiave)}`;
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0641-centro');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };

    // La vista scorre dentro: la finestra si allunga fino in fondo al contenuto.
    const fotoIntera = async (t, nome, larghezza) => {
      const alto = await t.pagina.evaluate(() => Math.ceil(document.querySelector('#sal-corpo').getBoundingClientRect().bottom + 40));
      await t.pagina.setViewportSize({ width: larghezza, height: Math.max(864, alto) });
      await t.pagina.waitForTimeout(150);
      await foto(t, nome);
      await t.pagina.setViewportSize({ width: larghezza, height: 864 });
    };
    const misure = p => p.evaluate(() => {
      const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
      const piccoli = [...document.querySelectorAll('#sal-corpo *')]
        .filter(x => x.offsetParent !== null && x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
        .map(x => ({ t: x.innerText.trim().slice(0, 30), px: parseFloat(getComputedStyle(x).fontSize) }))
        .filter(x => x.px < 14);
      return { largo, piccoli };
    });
    // Apre una riga della pagina del SAL (col filtro «Tutte» se serve).
    const apriRiga = async (p, n) => {
      if (!(await p.$(`#sal-riga-${n}`))) {
        await p.click('[data-filtro-righe="tutte"]').catch(() => {});
        await p.waitForSelector(`#sal-riga-${n}`, { timeout: 5000 }).catch(() => {});
      }
      if (!(await p.$(`#sal-riga-${n} .sal-rt-dettaglio`))) {
        await p.click(`#sal-riga-${n} .sal-rt-sommario`);
        await p.waitForSelector(`#sal-riga-${n} .sal-rt-dettaglio`, { timeout: 5000 }).catch(() => {});
      }
    };
    const rigaDf = (p, chiave) => p.$eval(`#sal-da-fare [data-sal="${chiave}"]`, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => '');
    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;

    // --- 1 La testa e gli stati ----------------------------------------------------------------
    // L'invio acceso da subito (colonne lette dopo dieci minuti), per le schermate.
    finte.stato.invio = true;
    avanti += 11 * 60 * 1000;
    registro.titolo('1 Da PC #/sal è «Da fare»; gli stati nello Storico');
    await vai(F, '#/sal', '#sal-da-fare');
    const schede = await f.$$eval('.sal-schede a', x => x.map(a => `${a.innerText.trim()}${a.getAttribute('aria-current') ? '*' : ''}`));
    registro.controlla('linguette «Da fare* · Storico», senza sotto-schede', schede.join('|') === 'Da fare*|Storico' && (await conta(f, '.sal-sotto-schede')) === 0, schede.join('|'));
    registro.controlla('niente «Indietro»', (await conta(f, '#indietro')) === 0);
    // L'Arrivato: tocca al giro, senza pulsante (prima: la cella «Nuovo» e l'ora del giro).
    const rigaArrivato = await rigaDf(f, CHIAVE_ARRIVATO);
    registro.controlla('l\'Arrivato non tocca a te: non c\'è con «Tocca a te»', rigaArrivato === '' && (await conta(f, '[data-tocca-a-te="false"]')) === 0, rigaArrivato);
    await f.click('[data-filtro="tutti"]');
    await f.waitForTimeout(200);
    const rigaArr2 = await rigaDf(f, CHIAVE_ARRIVATO);
    registro.controlla('con «Tutti» l\'Arrivato: «1 · Verifica righe: le controlla il giro», «Giro dei SAL», «Le controlla il giro», senza pulsante',
      /1 · Verifica righe: le controlla il giro/.test(rigaArr2) && /Giro dei SAL/.test(rigaArr2) && /Le controlla il giro/.test(rigaArr2)
      && (await conta(f, `#sal-da-fare [data-sal="${CHIAVE_ARRIVATO}"] .sal-df-azione`)) === 0, rigaArr2);
    // «Te» si distingue solo dove tocca a te (prima: le cifre in colore d'azione).
    const tocchi = await f.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => `${r.dataset.toccaATe}:${Boolean(r.querySelector('.sal-df-te'))}`));
    registro.controlla('«Te» in evidenza solo sulle righe che toccano a te', tocchi.length === 4 && tocchi.every(t => t === 'true:true' || t === 'false:false'), tocchi.join(','));
    // Le quattro celle non ci sono più: gli stessi numeri dal filtro «Stato» dello Storico.
    // Arrivato → Nuovo; Alfa (2 gialle) e il Sospeso → verifica; Beta (tutte verdi, non validate) → da approvare; l'Emesso e la bozza (tutte «Va bene») → approvato.
    const perStato = {};
    for (const s of ['nuovo', 'verifica', 'da-approvare', 'approvato']) {
      await vai(F, `#/sal/storico?stato=${s}`, '#sal-tabella tbody tr, #sal-vuoto');
      perStato[s] = { n: await conta(f, '#sal-tabella tbody tr'), hash: await f.evaluate(() => location.hash), nome: await f.$eval('#sal-filtro-stato', x => x.options[x.selectedIndex].text).catch(() => '') };
    }
    registro.controlla('Storico per stato: Nuovo 1, Serve una tua verifica 2, Da approvare 1, Approvato 2',
      ['nuovo=1', 'verifica=2', 'da-approvare=1', 'approvato=2'].every(x => { const [k, v] = x.split('='); return perStato[k].n === Number(v); }), JSON.stringify(perStato));
    registro.controlla('i nomi degli stati e il filtro di ciascuno nell\'indirizzo', ['nuovo>Nuovo', 'verifica>Serve una tua verifica', 'da-approvare>Da approvare', 'approvato>Approvato']
      .every(x => { const [k, nome] = x.split('>'); return perStato[k].nome === nome && perStato[k].hash === `#/sal/storico?stato=${k}`; }), JSON.stringify(perStato));

    // --- 2 Tocca a te --------------------------------------------------------------------------
    registro.titolo('2 «Tocca a te»');
    await vai(F, '#/sal', '#sal-da-fare');
    const filtroTe = spazi(await testo(f, '[data-filtro="te"]'));
    const filtroTutti = spazi(await testo(f, '[data-filtro="tutti"]'));
    const righeTe = await f.$$eval('#sal-df-tabella tr[data-sal]', x => x.map(r => `${r.dataset.sal}#${r.dataset.passo}`).sort());
    registro.controlla('«✓ Tocca a te · 3» acceso (Alfa e Beta al passo 1, la bozza al passo 4), «Tutti · 4»',
      filtroTe === '✓ Tocca a te · 3' && filtroTutti === 'Tutti · 4' && righeTe.join('|') === [`${CHIAVE_A}#1`, `${CHIAVE_B}#1`, `${CHIAVE_BOZZA}#4`].sort().join('|'), `${filtroTe} | ${filtroTutti} | ${righeTe.join(' | ')}`);
    const rigaA = await rigaDf(f, CHIAVE_A);
    registro.controlla('Alfa: «1 · Verifica righe: 2 da verificare», «Verifica le righe»', /1 · Verifica righe: 2 da verificare/.test(rigaA) && /Verifica le righe/.test(rigaA), rigaA);
    registro.controlla('nessun «N/D» a video', !/N\/D/.test(await testo(f, '#sal-corpo')));
    const rigaBozza = await rigaDf(f, CHIAVE_BOZZA);
    registro.controlla('la bozza: «4 · Invia: bozza pronta» con «Controlla e invia» verso la sua pagina', /4 · Invia: bozza pronta/.test(rigaBozza) && /Controlla e invia/.test(rigaBozza)
      && (await f.$eval(`#sal-da-fare [data-sal="${CHIAVE_BOZZA}"] .sal-df-azione`, a => a.getAttribute('href')).catch(() => '')) === scheda(CHIAVE_BOZZA), rigaBozza);
    const motivoS = await f.$eval(`#sal-da-sistemare [data-sistemare="${CHIAVE_SOSPESO}"] [data-motivo]`, x => ({ t: x.innerText.trim(), title: x.title })).catch(() => null);
    registro.controlla('il motivo del Sospeso, in «Conteggi da sistemare»: «Il foglio non dice il cantiere.», il testo del giro nel title',
      Boolean(motivoS) && motivoS.t === 'Il foglio non dice il cantiere.' && /commessa/.test(motivoS.title), JSON.stringify(motivoS));
    const rigaS = spazi(await testo(f, `#sal-da-sistemare [data-sistemare="${CHIAVE_SOSPESO}"]`));
    registro.controlla('il Sospeso: fuori dalla tabella, tocca a te, «Scegli il cantiere»', /Te/.test(rigaS) && /Scegli il cantiere/.test(rigaS)
      && (await conta(f, `#sal-df-tabella [data-sal="${CHIAVE_SOSPESO}"]`)) === 0, rigaS);
    // Il dettaglio di Alfa sta nella sua pagina.
    await f.click(`#sal-da-fare [data-sal="${CHIAVE_A}"] .sal-df-azione`);
    await f.waitForSelector('#sal-fascia', { timeout: 15000 }).catch(() => {});
    const viste = await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
    registro.controlla('la pagina di Alfa: «✓ Solo da verificare · 2» con le righe 3 e 5, «Tutte · 6»', spazi(await testo(f, '[data-filtro-righe="verifica"]')) === '✓ Solo da verificare · 2'
      && spazi(await testo(f, '[data-filtro-righe="tutte"]')) === 'Tutte · 6' && viste === '3,5', viste);
    const pillola3 = await f.$eval('#sal-riga-3 [data-controllo]', x => ({ t: x.innerText.replace(/\s+/g, ' ').trim(), c: x.className })).catch(() => null);
    registro.controlla('la riga 3: la pillola «Da verificare», in giallo', Boolean(pillola3) && /Da verificare$/.test(pillola3.t) && /sal-c-giallo/.test(pillola3.c), JSON.stringify(pillola3));
    const confronti3 = await f.$$eval('#sal-riga-3 [data-confronto]', x => x.map(c => c.dataset.confronto).join(','));
    const fal3 = spazi(await testo(f, '#sal-riga-3 [data-fase-riga]'));
    registro.controlla('la riga dice motivo, fonte del prezzo, quantità e prezzo', confronti3 === 'importo,prezzo,quantita' && /prezzo sopra il riferimento/.test(fal3)
      && spazi(await testo(f, '#sal-riga-3 [data-confronto="prezzo"] .sal-sec')).length > 1, `${confronti3} | ${fal3}`);
    registro.controlla('nessun «N/D» nella pagina', !/N\/D/.test(await testo(f, '#sal-corpo')));
    registro.controlla('«Va bene per le 4 righe che tornano · 2.195,00 €»', spazi(await testo(f, '#sal-tutte-verdi')) === 'Va bene per le 4 righe che tornano · 2.195,00 €', await testo(f, '#sal-tutte-verdi'));

    // --- 3 Decidere nella pagina del SAL --------------------------------------------------------
    registro.titolo('3 Decidere nella pagina del SAL');
    const prima = validazioni().length;
    // «Non va bene» e «Da rivedere» non si offrono più (Francesco, 11/12/2026): i tre «Pago …».
    const comandi3 = await f.$$eval('#sal-riga-3 .sal-paga', x => x.map(b => b.dataset.pagamento).join(','));
    // Con SAL_DECISIONI_IMPORTO spenta solo «Pago il dichiarato» (Designer, 11/12/2026 12:15, decisione 4).
    registro.controlla('riga 3: solo «Pago il dichiarato» (impostazione spenta); niente «Non va bene» né «Da rivedere»',
      comandi3 === 'dichiarato' && !/Non va bene|Da rivedere/.test(await testo(f, '#sal-riga-3 .sal-pagamenti')), comandi3);
    await f.fill('#sal-nota-3', 'Chiedere la misura al fornitore');
    await f.click('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]');
    await f.click('#sal-riga-3 .sal-paga[data-pagamento="dichiarato"]').catch(() => {});
    const scritta = await aspetta(f, () => /Riga 3: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Pago il dichiarato» con la nota: UNA validazione «Va bene», con la nota, e la frase', scritta && validazioni().length === prima + 1
      && validazioni().at(-1).Esito === 'Va bene' && validazioni().at(-1).Nota === 'Chiedere la misura al fornitore', JSON.stringify(validazioni().at(-1) || {}).slice(0, 160));
    await f.waitForTimeout(300);
    const vistePoi = await f.$$eval('#sal-righe-elenco .sal-rt-riga', x => x.map(r => r.dataset.riga).join(','));
    await apriRiga(f, 3);
    const decisa3 = spazi(await testo(f, '#sal-riga-3 .sal-rt-decisione'));
    const ultima3 = spazi(await testo(f, '#sal-riga-3 [data-validazione]'));
    registro.controlla('la riga esce da «Solo da verificare»; con «Tutte» dice «✓ Pago …» e «Ultima decisione: … (tu)» con la nota',
      vistePoi === '5' && /^✓ ?Pago /.test(decisa3) && /Ultima decisione: Pago .* · Amministratore di prova \(tu\) · /.test(ultima3) && /Chiedere la misura al fornitore/.test(ultima3), `${vistePoi} | ${decisa3} | ${ultima3}`);

    registro.titolo('3b Misure e schermate a 1536 e 1920, chiaro e scuro');
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        await f.setViewportSize({ width: larghezza, height: 864 });
        await vai(F, '#/sal?filtro=tutti', '#sal-df-tabella');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(200);
        const m = await misure(f);
        registro.controlla(`${larghezza} ${tema}, Da fare: niente di lato, nessun testo sotto 14 px`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-da-fare`, larghezza);
        await vai(F, scheda(CHIAVE_A), '.sal-rt-riga');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(200);
        const mp = await misure(f);
        registro.controlla(`${larghezza} ${tema}, pagina di Alfa: niente di lato, nessun testo sotto 14 px`, !mp.largo && mp.piccoli.length === 0, JSON.stringify(mp.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-pagina-alfa`, larghezza);
        await vai(F, scheda(CHIAVE_BOZZA), '#sal-nostro-blocco');
        await f.click('#sal-nostro-blocco > summary');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(150);
        await fotoIntera(F, `pc-${larghezza}-${tema}-bozza`, larghezza);
      }
    }
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    await vai(F, scheda(CHIAVE_A), '#sal-tutte-verdi');
    await f.click('#sal-tutte-verdi');
    const verdi = await aspetta(f, () => /4 righe che tornano: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Va bene per le 4 righe che tornano»: quattro validazioni', verdi && validazioni().length === prima + 5, String(validazioni().length - prima));
    await f.waitForSelector('#sal-riga-5 .sal-paga[data-pagamento="dichiarato"]', { timeout: 15000 }).catch(() => {});
    await f.click('#sal-riga-5 .sal-paga[data-pagamento="dichiarato"]');
    const ok5 = await aspetta(f, () => /Riga 5: pago il dichiarato\./.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    await f.waitForTimeout(300);
    registro.controlla('«Pago il dichiarato» sulla riga 5: scritta, e la riga esce da «Solo da verificare»', ok5 && validazioni().length === prima + 6 && (await conta(f, '#sal-riga-5')) === 0
      && (await conta(f, '#sal-niente-da-verificare')) === 1);

    // --- 4 Da inviare e documenti ----------------------------------------------------------------
    // Dalla 0.65.1 (seconda parte) «Da inviare» sta in Storico › Emessi e
    // «Documenti» nella pagina di ogni SAL.
    registro.titolo('4 «Da inviare» e «Documenti»');
    // Alfa n. 1 diventa il PDF del conteggio di Beta, mandato il 16/10 (dati inventati).
    const alfa1 = finte.dati.SalEmessiSalProva.find(x => x.Title === '202610151200SalProvaAlfa1');
    Object.assign(alfa1, { ChiaveConteggio: CHIAVE_B, InviatoIl: '2026-10-16T08:00:00Z' });
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi');
    // Solo i SAL non mandati: dei tre emessi Alfa n. 1 e n. 2 sono partiti, resta Beta.
    registro.controlla('«Da inviare · 1»', spazi(await testo(f, '#sal-pronti-da-inviare .sal-parte-emessi')) === 'Da inviare · 1', await testo(f, '#sal-pronti-da-inviare .sal-parte-emessi'));
    const nelRiquadro = await f.$$eval('#sal-pronti-da-inviare tr[data-id]', x => x.map(d => d.dataset.id).join(','));
    registro.controlla('dentro solo Beta: niente inviati', nelRiquadro === BETA1 && !/Inviato/.test(await testo(f, '#sal-pronti-da-inviare')), nelRiquadro);
    registro.controlla('Alfa n. 2, inviato, sta fra gli «Emessi»', (await conta(f, `#sal-pronti-da-inviare [data-id="${ALFA2}"]`)) === 0 && (await conta(f, `#sal-emessi-inviati [data-id="${ALFA2}"]`)) === 1);
    registro.controlla('un SAL da inviare porta alla sua scheda', (await f.$eval(`#sal-pronti-da-inviare tr[data-id="${BETA1}"] td a`, a => a.getAttribute('href')).catch(() => '')) === `#/sal/emesso?id=${BETA1}`);
    registro.controlla('Beta: «Manca l\'indirizzo»', /Manca l'indirizzo/.test(await testo(f, `#sal-pronti-da-inviare tr[data-id="${BETA1}"]`)), await testo(f, `#sal-pronti-da-inviare tr[data-id="${BETA1}"]`));
    registro.controlla('lo Storico ha la sotto-scheda «Emessi», scelta', spazi(await testo(f, '.sal-sotto-schede a[aria-current="page"]')) === 'Emessi'
      && (await f.$eval('.sal-sotto-schede a[data-scheda="emessi"]', a => a.getAttribute('href')).catch(() => '')) === '#/sal/emessi');
    await vai(F, scheda(CHIAVE_B), '#sal-documenti [data-documento="pdf"]');
    const docs = await f.$$eval('#sal-documenti [data-documento]', x => x.map(d => d.dataset.documento));
    registro.controlla('pagina di Beta: «Documenti del SAL n. 1 · Fornitore Prova Beta · MNG», PDF, conteggio, il nostro SAL, mail',
      (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 1 · Fornitore Prova Beta · MNG' && docs.join(',') === 'pdf,conteggio,bozza,mail', `${await testo(f, '#sal-documenti-titolo')} ${docs.join(',')}`);
    const cert = await testo(f, '[data-documento="pdf"]');
    registro.controlla('il PDF: «creato il 15/10/2026», mai «emesso il»; il certificato con importo, ritenuta, da pagare', /creato il 15\/10\/2026/.test(cert) && !/emesso il/.test(cert)
      && /Contiene il certificato di pagamento/.test(cert) && /importo\sdel\sSAL\s500,00\s€\s·\sritenuta\s25,00\s€\s·\sda\spagare\s475,00\s€/.test(cert), cert);
    // Alfa n. 1 qui è «Inviato» della storia (nessun EsitoInvio): niente «Apri il PDF».
    registro.controlla('il PDF: «Copia il percorso» e la riga che dice come aprirlo', (await conta(f, '[data-documento="pdf"] .sal-copia-percorso')) === 1
      && /copia il percorso e incollalo in Esplora file/.test(cert));
    registro.controlla('«Il nostro SAL» senza file: «Non ancora creato: nasce al passo 3», senza pulsante', /Non ancora creato: nasce al passo 3/.test(await testo(f, '[data-documento="bozza"]'))
      && (await conta(f, '[data-documento="bozza"] .btn')) === 0);
    registro.controlla('quarta riga: «Mail al fornitore · inviata il 16/10/2026», senza pulsante', /Mail al fornitore · inviata il 16\/10\/2026/.test(await testo(f, '[data-documento="mail"]'))
      && (await conta(f, '[data-documento="mail"] .btn')) === 0);
    const senzaRitenuta = await f.evaluate(async () => (await import('./modules/sal/centro.js')).numeriCertificato({ credito: 100, ritenuta: null, importo: null }, n => `${n} €`));
    registro.controlla('ritenuta e importo vuoti: non si scrivono, mai uno zero', senzaRitenuta.replace(/\s/g, ' ') === 'da pagare 100 €', senzaRitenuta);

    // --- 5 Bozza e Gira a… -------------------------------------------------------------------
    registro.titolo('5 La bozza e «Gira a…»');
    await vai(F, '#/sal', '#sal-da-fare');
    await f.click(`#sal-da-fare [data-sal="${CHIAVE_BOZZA}"] .sal-df-azione`);
    await f.waitForSelector('#sal-fascia', { timeout: 15000 }).catch(() => {});
    const fasciaBozza = await f.$$eval('#sal-fascia [data-passo]', x => x.map(l => l.dataset.stato).join(','));
    registro.controlla('«Controlla e invia» apre la pagina della bozza al passo 4, con «La bozza che parte»', fasciaBozza === 'fatto,fatto,fatto,adesso' && (await conta(f, '#sal-bozza-che-parte')) === 1, fasciaBozza);
    await f.click('#sal-nostro-blocco > summary');
    await f.waitForSelector('#sal-nostro', { timeout: 5000 }).catch(() => {});
    registro.controlla('«Il nostro SAL» si apre nella stessa pagina, con le righe', (await f.$eval('#sal-nostro-blocco', d => d.open).catch(() => false)) && (await conta(f, '#sal-nostro tr[data-nostro-riga]')) === 3);
    await vai(F, `${scheda(CHIAVE_B)}&gira=1`, '#sal-gira');
    const gira = await aspetta(f, () => document.querySelector('#sal-gira input[type="checkbox"]') || /Nessun'altra persona/.test((document.querySelector('#sal-gira') || {}).innerText || ''));
    registro.controlla('«Gira a…» (&gira=1) apre la pagina con le persone già lette', gira && (await f.evaluate(() => location.hash)).includes('gira=1')
      && /Validatore Uno/.test(await testo(f, '#sal-gira')), await testo(f, '#sal-gira'));

    // --- 6 Lo Storico ------------------------------------------------------------------------------
    registro.titolo('6 #/sal/conteggi e #/sal?stato=… portano allo Storico');
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    registro.controlla('#/sal/conteggi: Storico › Conteggi, niente «Indietro»', (await conta(f, '#indietro')) === 0
      && (await f.evaluate(() => location.hash)) === '#/sal/storico'
      && (await f.$eval('.sal-schede a[aria-current]', a => a.innerText.trim())) === 'Storico' && (await f.$eval('.sal-sotto-schede a[aria-current]', a => a.innerText.trim())) === 'Conteggi');
    await f.selectOption('#sal-filtro-stato', 'verifica');
    registro.controlla('il filtro resta sotto #/sal/storico', (await f.evaluate(() => location.hash)) === '#/sal/storico?stato=verifica', await f.evaluate(() => location.hash));
    await vai(F, '#/sal?stato=verifica', '#sal-tabella tbody tr');
    registro.controlla('#/sal?stato=verifica (il link della Home): Storico, filtro «Serve una tua verifica»', (await conta(f, '#sal-da-fare')) === 0
      && (await f.$eval('#sal-filtro-stato', s => s.value)) === 'verifica' && (await f.evaluate(() => location.hash)) === '#/sal/storico?stato=verifica', await f.$eval('#sal-filtro-stato', s => s.value));
    await vai(F, '#/sal?stato=da-validare', '#sal-tabella tbody tr');
    registro.controlla('#/sal?stato=da-validare (collegamenti di prima): Storico, filtro «Tutti»', (await conta(f, '#sal-da-fare')) === 0
      && (await f.$eval('#sal-filtro-stato', s => s.value)) === '', await f.$eval('#sal-filtro-stato', s => s.value));

    // --- 7 Telefono ---------------------------------------------------------------------------
    registro.titolo('7 Al telefono #/sal è «Da fare»');
    const V = await dispositivo('V', 'Validatore Uno', { opzioni: TELEFONO });
    await vai(V, '#/sal', '#sal-df-vuoto, #sal-df-lista');
    const schedeT = await V.pagina.$$eval('.sal-schede a', x => x.map(a => a.innerText.trim()));
    registro.controlla('niente riepilogo: «Da fare · Storico»', (await conta(V.pagina, '#sal-giro')) === 0 && schedeT.join('|') === 'Da fare|Storico', schedeT.join('|'));

    // --- 8 Chi lavora da PC ---------------------------------------------------------------------
    registro.titolo('8 Chi lavora vede solo ciò che è girato a lui');
    const W = await dispositivo('W', 'Validatore Uno');
    await vai(W, '#/sal', '#sal-da-fare');
    registro.controlla('nessun conteggio girato: «Niente che tocchi a te nel SAL.», senza «Gira a…»',
      (await testo(W.pagina, '#sal-df-vuoto')).trim() === 'Niente che tocchi a te nel SAL.' && (await conta(W.pagina, '#sal-apri-gira, .sal-centro-gira')) === 0, await testo(W.pagina, '#sal-da-fare'));
    await W.pagina.click('[data-filtro="tutti"]');
    await W.pagina.waitForTimeout(200);
    registro.controlla('e con «Tutti»: «Nessun SAL in corso.»', (await testo(W.pagina, '#sal-df-vuoto')).trim() === 'Nessun SAL in corso.', await testo(W.pagina, '#sal-df-vuoto'));

    // --- 9 Colori della decisione nei due temi ---------------------------------------------------
    registro.titolo('9 La decisione presa nei due temi');
    // Dalla 0.65.1 (seconda parte) «Va bene» pieno non c'è più: la decisione
    // presa è il pulsante scelto e il quadratino verde nella colonna «La tua decisione».
    await f.setViewportSize({ width: 1536, height: 864 });
    await vai(F, scheda(CHIAVE_A), '#sal-corpo .sal-rt-riga, #sal-niente-da-verificare');
    await apriRiga(f, 5);
    const rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return h; const n = parseInt(m[1], 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    const colori = [];
    for (const tema of ['chiaro', 'scuro']) {
      await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
      await f.waitForTimeout(100);
      colori.push(await f.evaluate(() => {
        const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
        const b = document.querySelector('#sal-riga-5 .sal-paga-scelta');
        const q = document.querySelector('#sal-riga-5 .sal-decisione-ok .sal-quadro');
        const sb = b && getComputedStyle(b); const sq = q && getComputedStyle(q);
        return {
          scelta: b ? { fondo: sb.backgroundColor, testo: sb.color, pagamento: b.dataset.pagamento } : null, quadro: q ? { fondo: sq.backgroundColor, testo: sq.color } : null,
          azione: v('--app-azione'), bordoAzione: v('--app-bordo-azione'), pagina: v('--app-pagina'), verdePieno: v('--app-verde-pieno'), ok: v('--app-ok'),
        };
      }).catch(() => null));
    }
    const [c0, c1] = colori;
    registro.controlla('in chiaro: il pulsante scelto («Pago il dichiarato») blu d\'azione con la scritta bianca; il quadratino verde pieno, scritta bianca',
      Boolean(c0 && c0.scelta && c0.quadro) && c0.scelta.pagamento === 'dichiarato' && c0.scelta.fondo === rgb(c0.azione) && c0.scelta.testo === 'rgb(255, 255, 255)'
      && c0.quadro.fondo === rgb(c0.verdePieno) && c0.quadro.testo === 'rgb(255, 255, 255)', JSON.stringify(c0));
    registro.controlla('in scuro: il pulsante scelto blu con la scritta scura; il quadratino verde, scritta scura',
      Boolean(c1 && c1.scelta && c1.quadro) && c1.scelta.fondo === rgb(c1.bordoAzione) && c1.scelta.testo === rgb(c1.pagina) && c1.scelta.testo !== 'rgb(255, 255, 255)'
      && c1.quadro.fondo === rgb(c1.ok) && c1.quadro.testo !== 'rgb(255, 255, 255)', JSON.stringify(c1));
    // Con l'impostazione SAL_DECISIONI_IMPORTO spenta (come oggi) «Pago il
    // riferimento» e «Non la pago» non ci sono, nemmeno spenti (Designer,
    // 11/12/2026 12:15, decisione 4).
    registro.controlla('riga 5: niente «Pago il riferimento» né «Non la pago in questo SAL» (impostazione spenta)',
      (await f.$$eval('#sal-riga-5 .sal-paga:not(.sal-paga-scelta), #sal-riga-5 .sal-paga[disabled]', bb => bb.length)) === 0);
    // Il pulsante non scelto e acceso resta contornato, col fondo della scheda, nei
    // due temi: la riga 1 di Beta, non ancora decisa.
    await vai(F, scheda(CHIAVE_B), '.sal-rt-riga, #sal-niente-da-verificare');
    await apriRiga(f, 1);
    for (const tema of ['chiaro', 'scuro']) {
      await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
      await f.waitForTimeout(100);
      const n = await f.$$eval('#sal-riga-1 .sal-paga:not(.sal-paga-scelta):not([disabled])', bb => {
        const scheda = getComputedStyle(document.documentElement).getPropertyValue('--app-scheda').trim();
        const m = /^#?([0-9a-f]{6})$/i.exec(scheda); const v = m ? parseInt(m[1], 16) : 0;
        const atteso = `rgb(${v >> 16}, ${(v >> 8) & 255}, ${v & 255})`;
        return { quanti: bb.length, diversi: bb.filter(b => getComputedStyle(b).backgroundColor !== atteso).map(b => `${b.dataset.pagamento}:${getComputedStyle(b).backgroundColor}/${atteso}`) };
      });
      registro.controlla(`${tema}: il pulsante non scelto e acceso («Pago il dichiarato») ha il fondo della scheda`, n.quanti === 1 && n.diversi.length === 0, `${n.quanti} | ${n.diversi.slice(0, 4).join(' ')}`);
    }
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));

    // --- Console -----------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
