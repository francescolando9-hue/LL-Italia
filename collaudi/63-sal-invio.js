// Collaudo 63 — SAL, «Invia al fornitore» (0.63.2; contratto con il lanciatore
// del SAL del 10/12/2026 10:27). Funzione vera del SAL (funzioni/src/sal.js) su
// liste finte con DATI INVENTATI (funzioni/collaudi/liste-sal-finte.js):
// Alfa n. 1 con gli indirizzi (dominio .invalid) e mai mandato, Alfa n. 2 già
// inviato, Beta n. 1 senza indirizzo.
//
// PREVISIONE, riscritta con i testi del Designer (10/12/2026 10:46) e gli
// stati del §3 dello schizzo:
//   1  senza le colonne: niente colonna, niente blocco, niente richiesta;
//   2  colonna «Invio»: «Da inviare» + «Invia al fornitore», «Inviato il
//      21/11/2026», «Manca l'indirizzo»; nessun «Manda» a video;
//   3  anteprima: Da, A, Cc, oggetto, allegato «PDF del SAL n. 1 di SNZ2.2»,
//      testo senza importi; «Invia il PDF» verde pieno; la nota nel testo;
//   4  doppio tocco su «Invia il PDF»: rotellina (stato 3), poi «Parte …
//      · Annulla» senza secondi (stato 4, dalla 0.65.1); nessuna richiesta; «Annulla» →
//      «Invio annullato: il PDF non è partito.» (stato 7); la nota resta;
//   5  di nuovo: UNA richiesta InviaSal / Nuova con la nota; «Parte ….» (0.65.1)
//      e «Invia al fornitore» spento; in tabella «◷ Parte …»;
//   6  scrittura negata: «PDF non inviato: riprova tra poco.», motivo nel title;
//   7  Beta: spento, «Manca l'indirizzo di Beta Prova srl: invia il PDF a mano.»;
//   8  Alfa 2: «✓ Inviato a Alfa Prova srl il 21/11/2026 alle 10:30.», «Invia di
//      nuovo» contornato, avviso nell'anteprima, seconda richiesta;
//   9  errore del lanciatore: la stessa frase sola, motivo nel title, «Riprova»;
//  10  chi lavora non vede niente; 11 a 390 niente di lato, comandi ≥ 44, il
//      pulsante in riga alto 56; nessun errore in console oltre al 502 voluto.
//
// COSA CAMBIA DALLA 0.65.1, SECONDA PARTE (percorso unico del SAL): le pagine
// #/sal/emessi e #/sal/emesso restano; «Pronti da inviare» si dice «Da
// inviare» (punto 2: «Da inviare · 2»); senza indirizzo (punto 7) la frase del
// Designer «Manca l'indirizzo email del fornitore. Si aggiunge nella scheda del
// fornitore, in Fornitori › Beta Prova srl.» al posto di «… invia il PDF a mano.».
// Dalle correzioni del Designer dell'11/12/2026 12:15 (punto A) lo Storico ›
// Emessi si legge e basta: Alfa 1 (senza conteggio, da inviare) resta in «Da
// inviare» con «▲ Da inviare» e nessun pulsante; si manda dalla sua scheda
// («Invia al fornitore»), e dopo l'errore in lista c'è «Non inviato» senza
// «Riprova».
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0632';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const ALFA1 = '202610151200SalProvaAlfa1';
const ALFA2 = '202611201200SalProvaAlfa2';
const BETA1 = '202612011200SalProvaBeta1';

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
];

module.exports = {
  nome: 'SAL: «Invia al fornitore» dai SAL emessi',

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
    // Dalla 0.65.0 un SAL nato prima del primo invio dell'app è della storia e
    // non si manda («Tutti inviati, data se c'è»): Alfa 1 qui nasce dopo
    // l'invio di Alfa 2 (21/11), così resta il SAL nuovo da mandare.
    for (const r of finte.dati.SalEmessiSalProva || []) if (r.Title === '202610151200SalProvaAlfa1') r.EmessoIl = '2026-11-25T15:00:00Z';
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    // Le colonne si rileggono ogni dieci minuti: l'orologio delle liste si sposta avanti.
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
    const invii = () => finte.dati.RichiesteGiroSalProva.filter(x => x.Tipo === 'InviaSal');
    const CARTELLA = path.join(__dirname, 'materiale', 'schermate0632-invio');
    const foto = async (t, nome) => {
      fs.mkdirSync(CARTELLA, { recursive: true });
      await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}.png`), fullPage: true });
    };

    const F = await dispositivo('F', 'Amministratore di prova');
    const V = await dispositivo('V', 'Validatore Uno', { opzioni: TELEFONO });
    const f = F.pagina;
    const v = V.pagina;

    // --- 1 Senza colonne -----------------------------------------------------------------
    registro.titolo('1 Senza le colonne dell\'invio: niente pulsante');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    const teste0 = await f.$$eval('#sal-tabella-emessi th', x => x.map(t => t.innerText.trim()));
    registro.controlla('nessuna colonna «Invio»', !teste0.includes('Invio'), teste0.join('|'));
    await vai(F, `#/sal/emesso?id=${ALFA1}`, '#sal-meta-emesso');
    registro.controlla('nessun blocco né pulsante nella scheda', (await conta(f, '#sal-invio')) === 0 && !/Invia al fornitore/.test(await testo(f, '#vista')));
    await vai(F, `#/sal/emesso?id=${ALFA1}&manda=1`, '#sal-meta-emesso');
    registro.controlla('neanche con &manda=1', (await conta(f, '#sal-anteprima')) === 0 && invii().length === 0);

    // --- 2 Con le colonne, tabella -------------------------------------------------------
    finte.stato.invio = true;
    avanti += 11 * 60 * 1000;
    registro.titolo('2 Con le colonne: la colonna «Invio» da PC');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    await foto(F, 'pc-1536-1-emessi');
    const cella = id => testo(f, `#sal-tabella-emessi tr[data-id="${id}"] td:last-child`);
    registro.controlla('Alfa 1 «▲ Da inviare», senza pulsante (Storico in sola lettura)', /^▲\s*Da inviare$/.test((await cella(ALFA1)).trim()) && (await conta(f, '#sal-tabella-emessi .btn')) === 0, await cella(ALFA1));
    registro.controlla('Alfa 2 «Inviato il 21/11/2026», senza pulsante', /Inviato il 21\/11\/2026/.test(await cella(ALFA2)) && (await conta(f, `tr[data-id="${ALFA2}"] .sal-manda-riga`)) === 0, await cella(ALFA2));
    registro.controlla('Beta «Manca l\'indirizzo», senza pulsante', /Manca l'indirizzo/.test(await cella(BETA1)) && (await conta(f, `tr[data-id="${BETA1}"] .sal-manda-riga`)) === 0, await cella(BETA1));
    registro.controlla('nessun «Manda» a video', !/Manda/.test(await testo(f, '#vista')));
    // 0.65.0 (punti 2 e 7): «Pronti da inviare» e «Emessi», ognuno col suo titolo.
    const parte = async id => f.evaluate(i => {
      const b = document.getElementById(i);
      return b ? { titolo: b.querySelector('.sal-parte-emessi').innerText.trim(), ids: [...b.querySelectorAll('tr[data-id]')].map(r => r.dataset.id) } : null;
    }, id);
    const pronti = await parte('sal-pronti-da-inviare');
    const inviati = await parte('sal-emessi-inviati');
    // Dalla 0.65.1 (seconda parte) «Pronti da inviare» si dice «Da inviare».
    registro.controlla('«Da inviare · 2» con Alfa 1 e Beta', pronti && pronti.titolo === 'Da inviare · 2' && pronti.ids.includes(ALFA1) && pronti.ids.includes(BETA1), JSON.stringify(pronti));
    registro.controlla('«Emessi» con Alfa 2 e i SAL della storia, senza «Invia»', inviati && /^Emessi · \d+$/.test(inviati.titolo) && inviati.ids.includes(ALFA2)
      && (await conta(f, '#sal-emessi-inviati .sal-manda-riga')) === 0, JSON.stringify(inviati));

    // --- 3 Anteprima ------------------------------------------------------------------------
    registro.titolo('3 Dalla tabella alla scheda, poi l\'anteprima (stato 2)');
    await f.click(`tr[data-id="${ALFA1}"] td:first-child a`);
    await f.waitForSelector('#sal-manda', { timeout: 15000 });
    registro.controlla('la riga porta alla scheda del SAL emesso', /emesso\?id=202610151200SalProvaAlfa1$/.test(await f.evaluate(() => location.hash)));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 15000 });
    await f.waitForTimeout(150);
    await foto(F, 'pc-1536-2-anteprima');
    registro.controlla('Da: «casella dell\'assistente (LL Italia)»', (await testo(f, '#sal-ant-da')).trim() === 'casella dell\'assistente (LL Italia)', await testo(f, '#sal-ant-da'));
    registro.controlla('A e Cc dagli indirizzi', (await testo(f, '#sal-ant-a')).trim() === 'ufficio@alfa-prova.invalid' && (await testo(f, '#sal-ant-cc')).trim() === 'amministrazione@alfa-prova.invalid');
    const oggetto = (await testo(f, '#sal-ant-oggetto')).trim();
    registro.controlla('oggetto del contratto', oggetto === 'SAL n. 1 del 15/10/2026 — cantiere SNZ2.2 — Alfa Prova srl', oggetto);
    registro.controlla('allegato «PDF del SAL n. 1 di SNZ2.2»', (await testo(f, '#sal-ant-allegato')).trim() === 'PDF del SAL n. 1 di SNZ2.2', await testo(f, '#sal-ant-allegato'));
    const corpo0 = await testo(f, '#sal-ant-testo');
    registro.controlla('testo del contratto, senza importi', /^Buongiorno,\n\nin allegato il SAL n\. 1 del 15\/10\/2026 per il cantiere SNZ2\.2\.\n\nCordiali saluti\nLL Italia$/.test(corpo0.trim()) && !/€|500|475/.test(corpo0), JSON.stringify(corpo0));
    registro.controlla('«Invia il PDF» verde pieno, «Nota per il fornitore (facoltativa)» con l\'esempio',
      (await f.$eval('#sal-ant-manda', b => b.classList.contains('btn-successo') && b.innerText.trim() === 'Invia il PDF'))
      && (await testo(f, 'label[for="sal-invio-nota"]')).trim() === 'Nota per il fornitore (facoltativa)'
      && (await f.$eval('#sal-invio-nota', t => t.placeholder)) === 'Va nel testo della mail');
    await f.fill('#sal-invio-nota', 'Nota di prova inventata.');
    const corpo1 = await testo(f, '#sal-ant-testo');
    registro.controlla('la nota entra nel testo prima dei saluti', /SNZ2\.2\.\n\nNota di prova inventata\.\n\nCordiali saluti/.test(corpo1), JSON.stringify(corpo1));

    // --- 4 Rotellina, «Invio richiesto» e Annulla ----------------------------------------------
    registro.titolo('4 «Invia il PDF»: rotellina, «Invio richiesto» con «Annulla» (stati 3, 4, 7)');
    // Il controllo della funzione si rallenta di 600 ms per vedere la rotellina.
    const rispondi = flow.stato.risposte;
    flow.stato.risposte = async (dati, n, url) => {
      if (url.startsWith('/sal') && dati && dati.azione === 'invia' && dati.parametri && dati.parametri.controlla) await new Promise(r => setTimeout(r, 600));
      return rispondi(dati, n, url);
    };
    await f.evaluate(() => { const b = document.querySelector('#sal-ant-manda'); b.click(); b.click(); });
    const rotellina = await aspetta(f, () => document.querySelector('#sal-ant-manda')?.getAttribute('aria-busy') === 'true' && document.querySelector('#sal-ant-chiudi')?.disabled, undefined, 3000);
    await foto(F, 'pc-1536-3-rotellina');
    registro.controlla('stato 3: rotellina su «Invia il PDF», che tiene il testo; «Chiudi» spento', rotellina);
    await f.waitForSelector('#sal-invio-annullabile', { timeout: 10000 });
    await foto(F, 'pc-1536-4-invio-richiesto');
    const rich = await testo(f, '#sal-invio-annullabile');
    registro.controlla('stato 4: «Parte … · Annulla», senza il numero dei secondi (0.65.1, punto 8)', /^Parte (entro un quarto d'ora|domani alle 7|alle 7)\s*·\s*Annulla$/.test(rich.replace(/\s+/g, ' ').trim()), rich);
    registro.controlla('prima dei 5 secondi nessuna richiesta', invii().length === 0);
    await f.waitForTimeout(1000);
    await f.click('#sal-invio-annulla');
    await f.waitForSelector('#sal-invio-avviso', { timeout: 5000 });
    await foto(F, 'pc-1536-7-annullato');
    registro.controlla('stato 7: «Invio annullato: il PDF non è partito.»', (await testo(f, '#sal-invio-avviso')).trim() === 'Invio annullato: il PDF non è partito.', await testo(f, '#sal-invio-avviso'));
    await f.waitForTimeout(5500);
    registro.controlla('dopo 6 secondi ancora nessuna richiesta', invii().length === 0);
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    registro.controlla('riaprendo, la nota scritta è ancora lì', (await f.$eval('#sal-invio-nota', t => t.value)) === 'Nota di prova inventata.' && /Nota di prova inventata/.test(await testo(f, '#sal-ant-testo')));

    // --- 5 Invio, doppio tocco ----------------------------------------------------------------
    registro.titolo('5 «Invia il PDF» con doppio tocco: una richiesta sola (stato 5)');
    await f.evaluate(() => { const b = document.querySelector('#sal-ant-manda'); b.click(); b.click(); });
    const fatto = await aspetta(f, () => document.querySelector('#sal-invio-stato')?.dataset.invio === 'aperta', undefined, 15000);
    await f.waitForTimeout(300);
    const r5 = invii();
    registro.controlla('una richiesta InviaSal / Nuova, Title del SAL, con la nota', fatto && r5.length === 1 && r5[0].Title === ALFA1 && r5[0].Stato === 'Nuova' && r5[0].Nota === 'Nota di prova inventata.',
      JSON.stringify(r5.map(x => ({ t: x.Title, s: x.Stato, n: x.Nota }))));
    registro.controlla('«Parte ….» (0.65.1) e «Invia al fornitore» spento',
      /^Parte (entro un quarto d'ora|domani alle 7|alle 7)\.$/.test(await testo(f, '#sal-invio-stato')) && (await f.$eval('#sal-manda', b => b.disabled && b.innerText.trim() === 'Invia al fornitore')), await testo(f, '#sal-invio'));
    await foto(F, 'pc-1536-5-in-corso');
    await vai(F, `#/sal/emesso?id=${ALFA1}`, '#sal-invio-stato');
    registro.controlla('ricaricando resta «Parte …»', (await f.$eval('#sal-invio-stato', x => x.dataset.invio)) === 'aperta');
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    registro.controlla('in tabella «◷ Parte …» (0.65.1), senza puntini, con l\'orologio', /^◷\s*Parte (entro un quarto d'ora|domani alle 7|alle 7)$/.test((await cella(ALFA1)).replace(/\s+/g, ' ').trim()), await cella(ALFA1));
    // Gli esiti col segno e la parola nel loro colore (Designer, 10/12/2026).
    // Nello Storico da PC «Inviato il …» è il caso normale: in app-testo-2 a
    // 14 px, senza segno e senza verde (Designer, 28/12/2026, «Mercury»; la
    // regola intera la conta 145-sal-emessi-aspetto.js).
    const toni = await f.$$eval('#sal-tabella-emessi tr[data-id] .sal-invio-breve', x => x.map(s => {
      const g = s.querySelector('.sal-invio-segno');
      return { c: s.className, segno: g ? g.textContent : '', colore: getComputedStyle(s).color, coloreSegno: g ? getComputedStyle(g).color : '', px: getComputedStyle(s).fontSize };
    }));
    const tono = t => toni.find(x => x.c.includes(`sal-invio-${t}`));
    const rgbVar = await f.evaluate(() => {
      const v = n => { const h = getComputedStyle(document.documentElement).getPropertyValue(n).trim(); const m = /^#?([0-9a-f]{6})$/i.exec(h); if (!m) return h; const k = parseInt(m[1], 16); return `rgb(${k >> 16}, ${(k >> 8) & 255}, ${k & 255})`; };
      return { testo2: v('--app-testo-2') };
    });
    registro.controlla('«Inviato»: senza segno, in app-testo-2 a 14 px; «Manca l\'indirizzo» ambra col triangolo, «Parte …» neutro con l\'orologio',
      tono('ok')?.segno === '' && tono('ok').colore === rgbVar.testo2 && tono('ok').px === '14px'
      && tono('attesa')?.segno === '▲' && tono('neutro')?.segno === '◷' && tono('attesa').colore !== tono('neutro').colore,
      `${JSON.stringify(toni)} ${JSON.stringify(rgbVar)}`);

    // --- 6 Errore della scrittura ------------------------------------------------------------------
    registro.titolo('6 La scrittura non riesce: «PDF non inviato: riprova tra poco.» (stato 6)');
    const salvate = finte.dati.RichiesteGiroSalProva.splice(0);
    flow.stato.risposte = async (dati, n, url) => {
      if (url.startsWith('/sal') && dati && dati.azione === 'invia' && dati.parametri && !dati.parametri.controlla) return { stato: 502, corpo: { esito: 'scrittura_negata', lista: 'richieste' } };
      return rispondi(dati, n, url);
    };
    await vai(F, `#/sal/emesso?id=${ALFA1}&manda=1`, '#sal-anteprima');
    await f.click('#sal-ant-manda');
    await f.waitForSelector('#sal-invio-avviso', { timeout: 15000 });
    await foto(F, 'pc-1536-6-non-inviato');
    registro.controlla('«PDF non inviato: riprova tra poco.», il motivo nel title e non a video',
      (await testo(f, '#sal-invio-avviso')).trim() === 'PDF non inviato: riprova tra poco.' && /scrittura_negata/.test(await f.$eval('#sal-invio-avviso', x => x.title)), await testo(f, '#sal-invio-avviso'));
    registro.controlla('l\'anteprima resta, con «Invia il PDF» acceso', !(await f.$eval('#sal-ant-manda', b => b.disabled)) && invii().length === 0);
    flow.stato.risposte = rispondi;
    finte.dati.RichiesteGiroSalProva.push(...salvate);

    // --- 7 Senza indirizzo ------------------------------------------------------------------------
    registro.titolo('7 Senza indirizzo: pulsante spento con la frase (stato 8)');
    await vai(F, `#/sal/emesso?id=${BETA1}`, '#sal-invio-stato');
    await foto(F, 'pc-1536-8-senza-indirizzo');
    registro.controlla('«Invia al fornitore» spento', await f.$eval('#sal-manda', b => b.disabled && b.innerText.trim() === 'Invia al fornitore'));
    // Dalla 0.65.1 (seconda parte) la frase dice dove si aggiunge l'indirizzo
    // (Francesco, 11/12/2026 13:4x: la colonna delle email della lista Fornitori).
    const senzaA = 'Manca l\'indirizzo email del fornitore: lo aggiunge l\'ufficio, nella lista Fornitori.';
    registro.controlla(`«${senzaA}»`, (await testo(f, '#sal-invio-stato')).trim() === senzaA, await testo(f, '#sal-invio-stato'));

    // --- 8 Già inviato -------------------------------------------------------------------------------
    registro.titolo('8 Già inviato: «Invia di nuovo»');
    await vai(F, `#/sal/emesso?id=${ALFA2}`, '#sal-invio-stato');
    await foto(F, 'pc-1536-9-inviato');
    const st8 = (await testo(f, '#sal-invio-stato')).trim();
    registro.controlla('«✓ Inviato a Alfa Prova srl il 21/11/2026 alle 10:30.»', /^✓ ?Inviato a Alfa Prova srl il 21\/11\/2026 alle 10:30\.$/.test(st8), st8);
    registro.controlla('«Invia di nuovo» contornato', await f.$eval('#sal-manda', b => b.innerText.trim() === 'Invia di nuovo' && b.classList.contains('btn-secondario')));
    await f.click('#sal-manda');
    await f.waitForSelector('#sal-anteprima', { timeout: 5000 });
    registro.controlla('l\'anteprima avvisa e il pulsante dice «Invia di nuovo»',
      (await testo(f, '#sal-ant-di-nuovo')).trim() === 'Questo SAL è già stato inviato il 21/11/2026: con «Invia di nuovo» il fornitore lo riceve una seconda volta.' && (await testo(f, '#sal-ant-manda')).trim() === 'Invia di nuovo',
      await testo(f, '#sal-ant-di-nuovo'));
    await foto(F, 'pc-1536-10-invia-di-nuovo');
    await f.click('#sal-ant-manda');
    await aspetta(f, () => document.querySelector('#sal-invio-stato')?.dataset.invio === 'aperta', undefined, 15000);
    const r8 = invii();
    registro.controlla('la seconda richiesta, per Alfa 2', r8.length === 2 && r8[1].Title === ALFA2 && r8[1].Stato === 'Nuova', JSON.stringify(r8.map(x => x.Title)));

    // --- 9 Errore dal lanciatore ----------------------------------------------------------------------
    registro.titolo('9 Il lanciatore risponde Errore: una frase sola e «Riprova»');
    const rigaAlfa1 = finte.dati.SalEmessiSalProva.find(x => x.Title === ALFA1);
    Object.assign(rigaAlfa1, { EsitoInvio: 'Errore', MotivoInvio: 'casella piena del destinatario (prova)' });
    Object.assign(r8[0], { Stato: 'Errore', Esito: 'non inviato (prova)' });
    await vai(F, `#/sal/emesso?id=${ALFA1}`, '#sal-invio-stato');
    await foto(F, 'pc-1536-11-errore-lanciatore');
    registro.controlla('«PDF non inviato: riprova tra poco.», il motivo nel title, «Riprova»',
      (await testo(f, '#sal-invio-stato')).trim() === 'PDF non inviato: riprova tra poco.' && /casella piena/.test(await f.$eval('#sal-invio-stato', x => x.title)) && (await testo(f, '#sal-manda')).trim() === 'Riprova',
      await testo(f, '#sal-invio'));

    // --- 9b PDF troppo grande: va mandato a mano (area SAL, 10/12/2026) ------------------------------
    registro.titolo('9b «PDF tra 3 e 25 MB: va mandato a mano»: il motivo così com\'è e «Copia il percorso»');
    Object.assign(rigaAlfa1, { MotivoInvio: 'PDF tra 3 e 25 MB: va mandato a mano' });
    await vai(F, `#/sal/emesso?id=${ALFA1}&manda=1`, '#sal-invio-stato');
    await foto(F, 'pc-1536-12-a-mano');
    registro.controlla('in rosso il motivo così com\'è, niente «Riprova», niente anteprima, «Copia il percorso»',
      (await testo(f, '#sal-invio-stato')).trim() === 'PDF tra 3 e 25 MB: va mandato a mano'
      && (await f.$eval('#sal-invio-stato', x => x.classList.contains('sal-invio-errore')))
      && (await conta(f, '#sal-invio #sal-manda')) === 0 && (await conta(f, '#sal-anteprima')) === 0
      && (await testo(f, '#sal-invio .sal-copia-percorso')).trim() === 'Copia il percorso',
      await testo(f, '#sal-invio'));
    await vai(F, '#/sal/emessi', '#sal-tabella-emessi tbody tr');
    registro.controlla('in tabella «Non inviato» senza «Riprova»', /Non inviato/.test(await cella(ALFA1)) && (await conta(f, `tr[data-id="${ALFA1}"] .sal-manda-riga`)) === 0, await cella(ALFA1));
    Object.assign(rigaAlfa1, { MotivoInvio: 'casella piena del destinatario (prova)' });

    // --- 9c Fonte del prezzo «UltimoCertificato» (area SAL, 10/12/2026) ------------------------------
    registro.titolo('9c Fonte del prezzo: «confronto con lo storico dei SAL» (0.65.0), senza il nome del file');
    const fonti = await f.evaluate(async () => {
      const m = await import('./modules/sal/index.js');
      return [
        m.fontePrezzoTesto('UltimoCertificato', 'SAL n. 3 del 20/11/2026 — 202611201200SalProvaAlfa3.pdf'),
        m.fontePrezzoTesto('UltimoCertificato', 'SAL n. 3 del 20/11/2026'),
        m.fontePrezzoTesto('SchedaFornitore', 'Scheda di prova'),
        m.fontePrezzoTesto('Contratto', ''),
      ];
    });
    registro.controlla('«confronto con lo storico dei SAL · SAL n. 3 del 20/11/2026», «contratto firmato», il resto come prima',
      fonti[0] === 'confronto con lo storico dei SAL · SAL n. 3 del 20/11/2026' && fonti[1] === fonti[0] && fonti[2] === 'scheda del fornitore · Scheda di prova' && fonti[3] === 'contratto firmato', JSON.stringify(fonti));

    // --- 10 Chi lavora --------------------------------------------------------------------------------------
    registro.titolo('10 Chi lavora nel SAL: niente invio');
    await vai(V, '#/sal/emessi', '#sal-corpo :is(#sal-vuoto, .sal-voce)');
    registro.controlla('nessun pulsante né stato d\'invio', (await conta(v, '.sal-invio-riga, .sal-manda-riga, #sal-invio')) === 0);

    // --- 11 Telefono --------------------------------------------------------------------------------------
    registro.titolo('11 A 390: lista e scheda');
    const P = await dispositivo('P', 'Amministratore di prova', { opzioni: TELEFONO });
    for (const [hash, sel, nome] of [
      ['#/sal/emessi', '#sal-lista-emessi .sal-voce', 'emessi'],
      [`#/sal/emesso?id=${ALFA1}&manda=1`, '#sal-anteprima', 'anteprima'],
      [`#/sal/emesso?id=${BETA1}`, '#sal-invio-stato', 'senza-indirizzo'],
    ]) {
      await vai(P, hash, sel);
      await foto(P, `telefono-390-${nome}`);
      const m = await P.pagina.evaluate(() => {
        const largo = document.documentElement.scrollWidth > window.innerWidth + 1;
        const piccoli = [...document.querySelectorAll('#vista a, #vista button, #vista select, #vista summary, #vista label:not(.sal-sec)')]
          .filter(x => x.offsetParent !== null)
          // Con la zona invisibile che un collegamento nel testo allarga (::after), come in 61 e 62.
          .map(x => { const r = x.getBoundingClientRect(); const z = getComputedStyle(x, '::after'); const piu = (a, b) => (z.position === 'absolute' ? Math.max(0, -(parseFloat(z[a]) || 0) - (parseFloat(z[b]) || 0)) : 0); return { n: (x.innerText || x.getAttribute('aria-label') || x.tagName).trim().slice(0, 30), w: Math.round(r.width + piu('left', 'right')), h: Math.round(r.height + piu('top', 'bottom')) }; })
          .filter(r => r.w < 44 || r.h < 44);
        return { largo, piccoli };
      });
      registro.controlla(`390 ${nome}: niente di lato, nessun comando sotto 44`, !m.largo && m.piccoli.length === 0, JSON.stringify(m.piccoli).slice(0, 200));
    }
    await vai(P, '#/sal/emessi', '#sal-lista-emessi .sal-voce');
    registro.controlla('in lista, Alfa 1 dopo l\'errore: «Non inviato», senza «Riprova» (lo Storico si legge e basta)',
      await P.pagina.$$eval('.sal-emesso-riga', (righe, id) => righe.some(r => r.querySelector(`[data-id="${id}"]`) && /Non inviato/.test(r.innerText) && !r.querySelector('.sal-manda-riga')), ALFA1));

    // --- Console -----------------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controlla('registro delle funzioni vuoto', registroFunzioni.length === 0, registroFunzioni.join(' | '));
    registro.controllaConsole(tutti.flatMap(x => x.errori), ['status of 502 (Bad Gateway)']);
    for (const x of tutti) await x.contesto.close();
  },
};
