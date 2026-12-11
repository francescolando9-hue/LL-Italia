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
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0641';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';
const CHIAVE_ARRIVATO = 'FornitoreProvaDelta/202612100700ConteggioProva4.xlsx|MAR';
const CHIAVE_BOZZA = 'FornitoreProvaEpsilon/202612080900ConteggioProva5.xlsx|TN1';

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

module.exports = {
  nome: 'SAL: la pagina del SAL come centro («Riepilogo»)',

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
    const F = await dispositivo('F', 'Amministratore di prova');
    const f = F.pagina;

    // --- 1 La testa e il giro ----------------------------------------------------------------
    // L'invio acceso da subito (colonne lette dopo dieci minuti), per le schermate.
    finte.stato.invio = true;
    avanti += 11 * 60 * 1000;
    registro.titolo('1 Da PC #/sal è il riepilogo');
    await vai(F, '#/sal', '#sal-giro');
    const schede = await f.$$eval('.sal-schede a', x => x.map(a => `${a.innerText.trim()}${a.getAttribute('aria-current') ? '*' : ''}`));
    registro.controlla('segmenti «Riepilogo* · Conteggi · Serve una tua verifica · SAL emessi»', schede.join('|') === 'Riepilogo*|Conteggi|Serve una tua verifica|SAL emessi', schede.join('|'));
    registro.controlla('niente «Indietro»', (await conta(f, '#indietro')) === 0);
    const celle = await f.$$eval('.sal-cella', x => x.map(c => `${c.dataset.cella}=${c.querySelector('b').innerText}`));
    // Arrivato → Nuovo; Alfa (2 gialle) e il Sospeso → verifica; Beta (tutte verdi, non validate) → da approvare; l'Emesso e la bozza (tutte «Va bene») → approvato.
    registro.controlla('celle: Nuovo 1, Serve una tua verifica 2, Da approvare 1, Approvato 2', celle.join(',') === 'nuovo=1,verifica=2,da-approvare=1,approvato=2', celle.join(','));
    const nomiCelle = await f.$$eval('.sal-cella', x => x.map(c => `${c.querySelector('.sal-cella-nome').innerText.trim()}>${c.getAttribute('href')}`));
    registro.controlla('i nomi degli stati e il filtro di ciascuno', nomiCelle.join('|') === ['Nuovo>#/sal/conteggi?stato=nuovo', 'Serve una tua verifica>#/sal/conteggi?stato=verifica',
      'Da approvare>#/sal/conteggi?stato=da-approvare', 'Approvato>#/sal/conteggi?stato=approvato'].join('|'), nomiCelle.join('|'));
    registro.controlla('«aggiornato oggi alle 07:42»', /aggiornato oggi alle 07:42/.test(await testo(f, '#sal-giro-quando')), await testo(f, '#sal-giro-quando'));
    registro.controlla('le cifre «Serve una tua verifica» e «Da approvare» in colore d\'azione, «Nuovo» e «Approvato» no',
      (await conta(f, '[data-cella="verifica"] .sal-cifra-azione')) === 1 && (await conta(f, '[data-cella="da-approvare"] .sal-cifra-azione')) === 1
      && (await conta(f, '[data-cella="nuovo"] .sal-cifra-azione')) === 0 && (await conta(f, '[data-cella="approvato"] .sal-cifra-azione')) === 0);

    // --- 2 Da fare per te ----------------------------------------------------------------------
    registro.titolo('2 «Da fare per te»');
    registro.controlla('«Da fare per te · 4»', (await testo(f, '#sal-da-fare-titolo')).trim() === 'Da fare per te · 4', await testo(f, '#sal-da-fare-titolo'));
    // Dalla 0.65.0 all'ingresso tutti chiusi; Alfa si apre con la linguetta.
    registro.controlla('«Serve una tua verifica · 2» (Alfa e il Sospeso) e «Da approvare · 1» (Beta), tutti chiusi all\'ingresso',
      (await testo(f, '#sal-centro-verifica')).trim() === 'Serve una tua verifica · 2' && (await testo(f, '#sal-centro-da-approvare')).trim() === 'Da approvare · 1'
      && (await conta(f, '.sal-aperto')) === 0 && (await conta(f, `#sal-gruppo-verifica [data-linguetta="${CHIAVE_A}"][aria-expanded="false"]`)) === 1
      && (await conta(f, `#sal-gruppo-verifica [data-sospeso="${CHIAVE_SOSPESO}"]`)) === 1
      && (await conta(f, `#sal-gruppo-da-approvare [data-linguetta="${CHIAVE_B}"][aria-expanded="false"]`)) === 1 && (await conta(f, '#sal-gruppo-da-approvare [data-linguetta]')) === 1,
      `${await testo(f, '#sal-centro-verifica')} | ${await testo(f, '#sal-centro-da-approvare')}`);
    await f.click(`[data-linguetta="${CHIAVE_A}"]`);
    await f.waitForSelector(`.sal-aperto[data-chiave="${CHIAVE_A}"]`, { timeout: 15000 });
    registro.controlla('Alfa aperto con la linguetta; Beta chiuso, una riga sola', (await conta(f, `[data-sal="${CHIAVE_B}"] .sal-aperto`)) === 0
      && (await conta(f, `[data-linguetta="${CHIAVE_B}"]`)) === 1);
    const pillolaA = await f.$eval(`.sal-aperto[data-chiave="${CHIAVE_A}"] [data-stato-app]`, x => ({ t: x.innerText.trim(), app: x.dataset.statoApp, c: x.className })).catch(() => null);
    registro.controlla('nel dettaglio di Alfa la pillola «Serve una tua verifica», in giallo', Boolean(pillolaA) && pillolaA.t === 'Serve una tua verifica' && pillolaA.app === 'verifica' && /sal-c-giallo/.test(pillolaA.c), JSON.stringify(pillolaA));
    registro.controlla('«Da verificare · 2» con due righe validabili', /Da verificare · 2/.test(await testo(f, '#sal-centro-da-rivedere-0')) && (await conta(f, '.sal-riga-centro .sal-scelta')) === 6);
    const campi = await f.$$eval('.sal-riga-centro[data-riga="3"] [data-campo]', x => x.map(c => c.dataset.campo));
    registro.controlla('nessun «N/D» a video', !/N\/D/.test(await testo(f, '#sal-da-fare')));
    registro.controlla('la riga dice motivo, fonte del prezzo, quantità e prezzo', ['motivo', 'fonte', 'quantita'].every(c => campi.includes(c)), campi.join(','));
    registro.controlla('«Tutte le altre righe · 4» e «Va bene per le 4 righe che tornano»', /Tutte le altre righe · 4/.test(await testo(f, '.sal-altre-centro'))
      && (await testo(f, '.sal-centro-verdi')).trim() === 'Va bene per le 4 righe che tornano');
    registro.controlla('«Bozze pronte da emettere · 1» con «Apri la bozza» sul «nostro SAL»', /Bozze pronte da emettere · 1/.test(await testo(f, '#sal-centro-bozze'))
      && (await f.$eval(`[data-bozza="${CHIAVE_BOZZA}"] a`, a => a.getAttribute('href'))).endsWith('&vista=nostro'));
    const motivoS = await f.$eval('[data-motivo-sospeso]', x => ({ t: x.innerText.trim(), title: x.title }));
    registro.controlla('il motivo del Sospeso: «Il foglio non dice il cantiere.», il testo del giro nel title', motivoS.t === 'Il foglio non dice il cantiere.' && /commessa/.test(motivoS.title), JSON.stringify(motivoS));
    registro.controlla('il Sospeso, fra «Serve una tua verifica»: «Decisione: da prendere» e «Apri la decisione»',
      /Decisione: da prendere/.test(await testo(f, `[data-sospeso="${CHIAVE_SOSPESO}"]`)) && /Apri la decisione/.test(await testo(f, `[data-sospeso="${CHIAVE_SOSPESO}"]`)));

    // --- 3 Validare dal riepilogo ----------------------------------------------------------------
    registro.titolo('3 Validare dal riepilogo');
    const prima = validazioni().length;
    await f.click('.sal-riga-centro[data-riga="5"] .sal-scelta[data-esito="Non va bene"]');
    await f.waitForTimeout(300);
    registro.controlla('«Non va bene» senza nota: niente scritto, la nota chiede cosa non torna',
      validazioni().length === prima && (await f.$eval('#sal-nota-centro-0-5', t => t.getAttribute('aria-invalid') === 'true' && t.placeholder === 'Scrivi cosa non torna')));
    await f.fill('#sal-nota-centro-0-3', 'Chiedere la misura al fornitore');
    await f.click('.sal-riga-centro[data-riga="3"] .sal-scelta[data-esito="Da rivedere"]');
    await f.click('.sal-riga-centro[data-riga="3"] .sal-scelta[data-esito="Da rivedere"]').catch(() => {});
    const scritta = await aspetta(f, () => /Riga 3 segnata «Da rivedere»/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    const v3 = validazioni().filter(x => /\|3$|Riga 3|#3/.test(String(x.ChiaveRiga)) || String(x.ChiaveRiga).endsWith('3'));
    registro.controlla('«Da rivedere» con la nota: UNA validazione, con la nota, e la frase', scritta && validazioni().length === prima + 1 && validazioni().at(-1).Nota === 'Chiedere la misura al fornitore',
      JSON.stringify(validazioni().at(-1) || {}).slice(0, 160));
    registro.controlla('la riga resta fra le da rivedere, col pulsante pieno e «Ultima validazione»',
      (await conta(f, '.sal-riga-centro[data-riga="3"] .btn-esito-pieno[data-esito="Da rivedere"]')) === 1 && /Ultima validazione: Da rivedere · /.test(await testo(f, '.sal-riga-centro[data-riga="3"]')), String(v3.length));
    registro.titolo('3b Misure e schermate a 1536 e 1920, chiaro e scuro');
    for (const larghezza of [1536, 1920]) {
      for (const tema of ['chiaro', 'scuro']) {
        await f.setViewportSize({ width: larghezza, height: 864 });
        await vai(F, `#/sal?aperto=${encodeURIComponent(CHIAVE_A)}`, '.sal-aperto .sal-riga-centro');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(200);
        const m = await f.evaluate(() => {
          const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
          const piccoli = [...document.querySelectorAll('#sal-corpo *')]
            .filter(x => x.offsetParent !== null && x.childNodes.length && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
            .map(x => ({ t: x.innerText.trim().slice(0, 30), px: parseFloat(getComputedStyle(x).fontSize) }))
            .filter(x => x.px < 14);
          return { largo, piccoli };
        });
        registro.controlla(`${larghezza} ${tema}: niente di lato, nessun testo sotto 14 px`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
        await fotoIntera(F, `pc-${larghezza}-${tema}-riepilogo`, larghezza);
        await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_BOZZA)}&vista=nostro`, '#sal-nostro');
        await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
        await f.waitForTimeout(150);
        await fotoIntera(F, `pc-${larghezza}-${tema}-bozza`, larghezza);
      }
    }
    await f.setViewportSize({ width: 1536, height: 864 });
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));
    await vai(F, `#/sal?aperto=${encodeURIComponent(CHIAVE_A)}`, '.sal-centro-verdi');
    await f.click('.sal-centro-verdi');
    const verdi = await aspetta(f, () => /4 righe che tornano segnate «Va bene»/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Va bene per le 4 righe che tornano»: quattro validazioni', verdi && validazioni().length === prima + 5, String(validazioni().length - prima));
    await f.click('.sal-riga-centro[data-riga="5"] .sal-scelta[data-esito="Va bene"]');
    const ok5 = await aspetta(f, () => /Riga 5 segnata «Va bene»/.test((document.querySelector('#sal-esito') || {}).innerText || ''));
    registro.controlla('«Va bene» sulla riga 5: scritta, e la riga esce dalle da rivedere', ok5 && validazioni().length === prima + 6 && (await conta(f, '.sal-riga-centro[data-riga="5"]')) === 0);

    // --- 4 Emessi e documenti --------------------------------------------------------------------
    // Dalla 0.65.0 «Documenti» segue l'ultimo SAL aperto in «Da fare per te», non gli emessi.
    registro.titolo('4 «Pronti da inviare» e «Documenti»');
    // Alfa è già tutto validato (sezione 3): resta Beta. Alfa n. 1 diventa il PDF del
    // conteggio di Beta, mandato il 16/10 (dati inventati).
    const alfa1 = finte.dati.SalEmessiSalProva.find(x => x.Title === '202610151200SalProvaAlfa1');
    Object.assign(alfa1, { ChiaveConteggio: CHIAVE_B, InviatoIl: '2026-10-16T08:00:00Z' });
    await vai(F, '#/sal', '#sal-emessi-recenti');
    // 0.65.0 (Designer, 10/12/2026 19:15, punto 1): solo i SAL non mandati; dei
    // tre emessi Alfa n. 1 e n. 2 sono partiti, resta Beta.
    registro.controlla('«Pronti da inviare · 1»', (await testo(f, '#sal-emessi-titolo')).trim() === 'Pronti da inviare · 1', await testo(f, '#sal-emessi-titolo'));
    const cantieri = await f.$$eval('#sal-emessi-recenti .sal-emessi-cantiere .sal-gruppo-titolo', x => x.map(h => h.innerText.trim()));
    registro.controlla('raggruppati per cantiere', cantieri.length === 1, cantieri.join(' | '));
    const nelRiquadro = await f.$$eval('#sal-emessi-recenti [data-emesso]', x => x.map(d => d.dataset.emesso).join(','));
    registro.controlla('dentro solo Beta: niente inviati', nelRiquadro === BETA1 && !/Inviato/.test(await testo(f, '#sal-emessi-recenti')), nelRiquadro);
    registro.controlla('senza SAL aperto: «Apri un SAL per vedere i suoi documenti.»', (await testo(f, '#sal-documenti-vuoto')).trim() === 'Apri un SAL per vedere i suoi documenti.');
    // Dalla 0.65.0 («Tutti inviati, data se c'è»): i SAL nati prima del primo
    // invio dell'app sono della storia, «Inviato», e non si propone di mandarli.
    registro.controlla('un SAL pronto porta alla sua scheda', (await f.$eval(`[data-emesso="${BETA1}"] a.sal-emesso-scegli`, a => a.getAttribute('href'))) === `#/sal/emesso?id=${BETA1}`);
    await f.click(`[data-linguetta="${CHIAVE_B}"]`);
    await f.waitForSelector('#sal-documenti [data-documento="pdf"]', { timeout: 15000 });
    const docs = await f.$$eval('#sal-documenti [data-documento]', x => x.map(d => d.dataset.documento));
    registro.controlla('aperto Beta: «Documenti del SAL n. 1 · Fornitore Prova Beta · MNG», PDF, conteggio, il nostro SAL, mail',
      (await testo(f, '#sal-documenti-titolo')).trim() === 'Documenti del SAL n. 1 · Fornitore Prova Beta · MNG' && docs.join(',') === 'pdf,conteggio,bozza,mail', `${await testo(f, '#sal-documenti-titolo')} ${docs.join(',')}`);
    const cert = await testo(f, '[data-documento="pdf"]');
    registro.controlla('il PDF: «creato il 15/10/2026», mai «emesso il»; il certificato con importo, ritenuta, da pagare', /creato il 15\/10\/2026/.test(cert) && !/emesso il/.test(cert)
      && /Contiene il certificato di pagamento/.test(cert) && /importo\sdel\sSAL\s500,00\s€\s·\sritenuta\s25,00\s€\s·\sda\spagare\s475,00\s€/.test(cert), cert);
    registro.controlla('il PDF: «Copia il percorso» e la riga che dice come aprirlo', (await conta(f, '[data-documento="pdf"] .sal-copia-percorso')) === 1
      && /copia il percorso e incollalo in Esplora file/.test(cert));
    registro.controlla('«Il nostro SAL» senza file: «Non ancora creato», senza pulsante', /Non ancora creato/.test(await testo(f, '[data-documento="bozza"]'))
      && (await conta(f, '[data-documento="bozza"] .btn')) === 0);
    registro.controlla('quarta riga: «Mail al fornitore · inviata il 16/10/2026», senza pulsante', /Mail al fornitore · inviata il 16\/10\/2026/.test(await testo(f, '[data-documento="mail"]'))
      && (await conta(f, '[data-documento="mail"] .btn')) === 0);
    registro.controlla('l\'ultimo aperto ha il filo blu', (await f.$eval(`[data-sal="${CHIAVE_B}"]`, x => x.classList.contains('sal-ultimo') && getComputedStyle(x).borderLeftWidth === '4px')));
    await f.click(`[data-linguetta="${CHIAVE_B}"]`);
    await aspetta(f, () => document.querySelector('#sal-documenti-vuoto'));
    registro.controlla('chiuso Beta: «Documenti» torna vuoto; l\'indirizzo non ricorda più niente', (await conta(f, '#sal-documenti-vuoto')) === 1
      && (await f.evaluate(() => location.hash)) === '#/sal', await f.evaluate(() => location.hash));
    const senzaRitenuta = await f.evaluate(async () => (await import('./modules/sal/centro.js')).numeriCertificato({ credito: 100, ritenuta: null, importo: null }, n => `${n} €`));
    registro.controlla('ritenuta e importo vuoti: non si scrivono, mai uno zero', senzaRitenuta.replace(/\s/g, ' ') === 'da pagare 100 €', senzaRitenuta);
    registro.controlla('«Vedi tutti i SAL emessi» senza sottolineatura, verso #/sal/emessi', (await testo(f, '#sal-vedi-emessi')).trim() === 'Vedi tutti i SAL emessi'
      && (await f.$eval('#sal-vedi-emessi', a => getComputedStyle(a).textDecorationLine === 'none' && a.getAttribute('href') === '#/sal/emessi')));
    registro.controlla('Alfa n. 2, inviato, non è nel riquadro', (await conta(f, `.sal-emesso-recente[data-emesso="${ALFA2}"]`)) === 0);
    registro.controlla('Beta: «Manca l\'indirizzo»', /Manca l'indirizzo/.test(await testo(f, `.sal-emesso-recente[data-emesso="${BETA1}"]`)));

    // --- 5 Bozza e Gira a… -------------------------------------------------------------------
    registro.titolo('5 «Apri la bozza» e «Gira a…»');
    await f.click(`[data-bozza="${CHIAVE_BOZZA}"] a`);
    await f.waitForSelector('#sal-nostro, #sal-nostro-vuoto', { timeout: 15000 });
    registro.controlla('«Apri la bozza» apre «Il nostro SAL»', (await f.$eval('.sal-vista-righe [data-vista="nostro"]', b => b.getAttribute('aria-pressed'))) === 'true');
    await vai(F, `#/sal?aperto=${encodeURIComponent(CHIAVE_B)}`, '.sal-centro-gira');
    await f.click('.sal-centro-gira');
    const gira = await aspetta(f, () => document.querySelector('#sal-gira input[type="checkbox"]') || /Nessun'altra persona/.test((document.querySelector('#sal-gira') || {}).innerText || ''));
    registro.controlla('«Gira a…» apre la scheda con le persone già lette', gira && (await f.evaluate(() => location.hash)).includes('gira=1'));

    // --- 6 L'elenco ------------------------------------------------------------------------------
    registro.titolo('6 #/sal/conteggi e #/sal?stato=… sono l\'elenco');
    await vai(F, '#/sal/conteggi', '#sal-tabella tbody tr');
    registro.controlla('#/sal/conteggi: elenco, «Conteggi» scelto, niente «Indietro»', (await conta(f, '#indietro')) === 0
      && (await f.$eval('.sal-schede a[aria-current]', a => a.innerText.trim())) === 'Conteggi');
    await f.selectOption('#sal-filtro-stato', 'verifica');
    registro.controlla('il filtro resta sotto #/sal/conteggi', (await f.evaluate(() => location.hash)) === '#/sal/conteggi?stato=verifica', await f.evaluate(() => location.hash));
    await vai(F, '#/sal?stato=verifica', '#sal-tabella tbody tr');
    registro.controlla('#/sal?stato=verifica (il link della Home): elenco, filtro «Serve una tua verifica»', (await conta(f, '#sal-giro')) === 0
      && (await f.$eval('#sal-filtro-stato', s => s.value)) === 'verifica', await f.$eval('#sal-filtro-stato', s => s.value));
    await vai(F, '#/sal?stato=da-validare', '#sal-tabella tbody tr');
    registro.controlla('#/sal?stato=da-validare (collegamenti di prima): elenco, filtro «Tutti»', (await conta(f, '#sal-giro')) === 0
      && (await f.$eval('#sal-filtro-stato', s => s.value)) === '', await f.$eval('#sal-filtro-stato', s => s.value));

    // --- 7 Telefono ---------------------------------------------------------------------------
    registro.titolo('7 Al telefono #/sal resta l\'elenco');
    const V = await dispositivo('V', 'Validatore Uno', { opzioni: TELEFONO });
    // Al Validatore si gira Beta, per vedere il punto 8.
    const id = identita;
    void id;
    await vai(V, '#/sal', '#sal-vuoto, #sal-lista');
    const schedeT = await V.pagina.$$eval('.sal-schede a', x => x.map(a => a.innerText.trim()));
    registro.controlla('niente riepilogo e niente «Riepilogo»', (await conta(V.pagina, '#sal-giro')) === 0 && !schedeT.includes('Riepilogo'), schedeT.join('|'));

    // --- 8 Chi lavora da PC ---------------------------------------------------------------------
    registro.titolo('8 Chi lavora vede solo ciò che è girato a lui');
    const W = await dispositivo('W', 'Validatore Uno');
    await vai(W, '#/sal', '#sal-da-fare');
    registro.controlla('nessun conteggio girato: «Niente da fare per te nel SAL.», senza «Gira a…»',
      /Niente da fare per te nel SAL\./.test(await testo(W.pagina, '#sal-da-fare')) && (await conta(W.pagina, '.sal-centro-gira')) === 0, await testo(W.pagina, '#sal-da-fare'));

    // --- 9 Misure, colori, schermate --------------------------------------------------------------
    registro.titolo('9 «Va bene» pieno nei due temi');
    // «Va bene» pieno: in chiaro verde pieno con la scritta bianca, in scuro verde con la scritta scura.
    await f.setViewportSize({ width: 1536, height: 864 });
    await vai(F, `#/sal/scheda?chiave=${encodeURIComponent(CHIAVE_A)}`, '#sal-corpo .sal-riga');
    const colori = [];
    for (const tema of ['chiaro', 'scuro']) {
      await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
      await f.waitForTimeout(100);
      colori.push(await f.$eval('.btn-esito-ok.btn-esito-pieno', b => {
        const s = getComputedStyle(b);
        const v = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
        return { fondo: s.backgroundColor, testo: s.color, verdePieno: v('--app-verde-pieno'), ok: v('--app-ok') };
      }).catch(() => null));
    }
    const rgb = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return h; const n = parseInt(m[1], 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
    registro.controlla('«Va bene» pieno in chiaro: verde pieno, scritta bianca', colori[0] && colori[0].fondo === rgb(colori[0].verdePieno) && colori[0].testo === 'rgb(255, 255, 255)', JSON.stringify(colori[0]));
    registro.controlla('«Va bene» pieno in scuro: verde, scritta scura', colori[1] && colori[1].fondo === rgb(colori[1].ok) && colori[1].testo !== 'rgb(255, 255, 255)', JSON.stringify(colori[1]));
    // Gli esiti non scelti restano contornati, col fondo della scheda, nei due temi.
    for (const tema of ['chiaro', 'scuro']) {
      await f.evaluate(t => window.temaApp && window.temaApp.imposta(t), tema);
      await f.waitForTimeout(100);
      const n = await f.$$eval('.sal-azioni-esito .sal-scelta:not(.btn-esito-pieno)', bb => {
        const scheda = getComputedStyle(document.documentElement).getPropertyValue('--app-scheda').trim();
        const m = /^#?([0-9a-f]{6})$/i.exec(scheda); const v = m ? parseInt(m[1], 16) : 0;
        const atteso = `rgb(${v >> 16}, ${(v >> 8) & 255}, ${v & 255})`;
        return bb.filter(b => getComputedStyle(b).backgroundColor !== atteso).map(b => `${b.dataset.esito}:${getComputedStyle(b).backgroundColor}`);
      });
      registro.controlla(`${tema}: gli esiti non scelti hanno il fondo della scheda`, n.length === 0, n.slice(0, 4).join(' '));
    }
    await f.evaluate(() => window.temaApp && window.temaApp.imposta('chiaro'));

    // --- Console -----------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), []);
    for (const x of tutti) await x.contesto.close();
  },
};
