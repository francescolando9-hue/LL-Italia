// La Home da PC come riepilogo della persona (0.63.0, consegna §11).
//
// Il flow finto risponde con le funzioni VERE (identita, accesso, regole delle
// segnalazioni, stato-fatture con la validazione) su tabelle, archivio e liste
// in memoria. Persone, fornitori e segnalazioni inventati.
//
// PREVISIONE, scritta prima di girarlo (sulla 0.63.0 di partenza la Home da PC
// ha solo «Tocca a te» e «Aperte nei tuoi cantieri», in una colonna: rosso):
//  1  Capo Prova (supervisiona, con molte cose) a 1920: due colonne. A sinistra
//     «Segnalazioni che toccano a te» con 8 righe su 11 e «Vedi tutte» che apre l'elenco
//     filtrato su «Tocca a te», poi «Fatture da verificare» con la fattura girata
//     a sé; a destra «Segnalazioni che hai passato» (1, «tocca a Operaio Uno»),
//     «Fatture che hai girato» (2, «girata a Operaio Uno») e «Aperte nei tuoi
//     cantieri». Niente «Niente tocca a te»;
//  1b «Vedi tutte» delle segnalazioni passate porta a `passate=me`: l'elenco ha
//     solo quelle, «Passate da te» acceso; «Tocca a te» lo spegne;
//  2  Operaio Uno (valida, non supervisiona): «Tocca a te» con la sua
//     segnalazione e «Fatture da verificare» con le sue 2; niente «Fatture che
//     hai girato» (non supervisiona) e il server gli ha dato solo le sue girate;
//     il clic su una fattura apre la sua scheda;
//  3  Operaio Uno passa la segnalazione a Operaio Due: in Home di Uno compare
//     fra le «Segnalazioni che hai passato» («tocca a Operaio Due»); in Home di
//     Capo Prova non c'è più (l'ultimo passo non è suo);
//  4  Operaio Tre (niente): «Niente tocca a te» e «Aperte nei tuoi cantieri»,
//     nessun altro riquadro;
//  5  telefono 390 di Capo Prova: le tessere come prima, nessun riquadro del
//     riepilogo e nessuna richiesta `da-validare` partita dalla Home;
//  6  schermate a 1920 e 1536, chiaro e scuro, «molte cose» e «niente»: testi
//     ≥ 4,5:1, niente sotto i 14 px, nessuno scorrimento orizzontale;
//  7  0 errori in console.
//
// Dalla 0.65.0 la Home è PER AREE (master DESIGN.md, «Home per aree»): le stesse
// persone e gli stessi dati, ma ogni riquadro sta nella scheda della sua area,
// al massimo tre righe per parte e poi «Altri N …›», titoli che non ripetono
// l'area, e al telefono le stesse aree sopra le tessere. PREVISIONE 0.65.0:
//  1  Capo Prova: scheda «Segnalazioni» (Che toccano a te · 11 con 3 righe e
//     «Altre 8 segnalazioni», Che hai passato · 1, Aperte nei tuoi cantieri),
//     poi scheda «Fatture» (Da verificare · 1, Che hai girato · 2); riassunti
//     «11 toccano a te · 1 passata da te · 12 aperte nei tuoi cantieri» e
//     «1 da verificare · 2 girate da te» (0.65.1: «Da verificare» ovunque);
//  4  Operaio Tre: solo la scheda «Segnalazioni» con «Aperte nei tuoi
//     cantieri»; niente «Niente tocca a te» (un'area ha qualcosa);
//  5  telefono: le stesse schede sopra le tessere.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-0630-home';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate0630-home');
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'stato-fatture', 'validazione-fatture'], ruoli: ['apre', 'riceve', 'coordina', 'amministra'] },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'validazione-fatture'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Due', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Tre', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

module.exports = {
  nome: 'Home da PC come riepilogo: «Tocca a te», «Hai girato tu», filtri del server, telefono invariato',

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
    // Le copie nella raccolta del sito, come nel collaudo 53: aprendo la scheda
    // il PDF arriva (una fattura senza copia darebbe un 404 voluto in console).
    for (const r of finta.righe) if (r.Fattura) r.Fattura = r.Fattura.replace('http://server-di-prova.invalid/fatture/', `${sito}/CopieLeggibiliFatture/`);
    const vfinta = creaListaValidazioniFinta();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const sf = sfMod.creaStatoFatture({
      identita, lista: creaListaStatoFatture({ sito, chiama: finta.chiama }), validazioni: creaListaValidazioni({ sito, chiama: vfinta.chiama }),
      copie: creaLettoreCopie({ sito, chiama: async () => ({ byte: new Uint8Array(Buffer.from('%PDF-1.4\n%%EOF')) }) }), token: TOKEN, registra: () => {},
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    // Le richieste `da-validare` contate per impronta, con le persone delle righe
    // che il server ha dato: la riservatezza si guarda sulla risposta vera.
    const daValidare = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/stato-fatture')) {
        const esito = await sf.gestisci(dati);
        if (esito.binario) return { stato: esito.stato, binario: Buffer.from(esito.binario), tipo: esito.tipo };
        if (dati && dati.azione === 'da-validare') {
          let corpo = {};
          try { corpo = typeof esito.corpo === 'string' ? JSON.parse(esito.corpo) : (esito.corpo || esito.body || {}); } catch { corpo = {}; }
          daValidare.push({ impronta: dati.impronta, idPersone: [...new Set(((corpo && corpo.righe) || []).map(r => r.idPersona))] });
        }
        return esito;
      }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      // Il riquadro «Giri» (0.64.0) ha il suo collaudo, l'86: qui risponde
      // «non_amministra» senza errore HTTP, e il riquadro non compare.
      if (url.startsWith('/giri')) return { stato: 200, corpo: { esito: 'non_amministra' } };
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const iniziali = await identita.elencoPersone();
    const idDi = nome => iniziali.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];

    async function dispositivo(nome, opzioni, { amministra = false } = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      t.mancanti = [];
      t.pagina.on('response', r => { if (r.status() === 404) t.mancanti.push(`${nome}: ${r.url().replace(app.indirizzo, '')}`); });
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segn, n: nome });
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
      if (amministra) identita.scorta.add(impronta);
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      t.impronta = impronta;
      return t;
    }
    // Un passo costruito a mano e firmato come lo firma l'app.
    const passoFirmato = (p, campi) => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'Segnalazione di prova', testo: 'Prova', commessa: 'MNG', ambito: 'Alloggio', piano: 'P1', unita: '1A', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0630-home', versioneApp: '0.63.0', foto: [], ...c,
      }, 'segnalazioni');
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      let esito = '';
      try { esito = (await r.json()).esito || ''; } catch { esito = ''; }
      return { stato: r.status, esito };
    }, campi);
    const chiamaSf = (t, azione, parametri) => t.pagina.evaluate(async ([a, p]) => {
      const s = await import('./modules/stato-fatture/servizio.js');
      try { return { esito: 'ok', r: await s.chiama(a, p) }; } catch (e) { return { esito: e.caso }; }
    }, [azione, parametri]);
    // La Home ha finito quando le zone hanno risposto: la riga «Scegli un modulo»
    // o «Niente tocca a te» o un riquadro c'è, e il modulo Segnalazioni ha riletto.
    const apriHome = async (t, attesi = []) => {
      await t.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await t.pagina.reload();
      await t.pagina.waitForSelector('.home-aree', { timeout: 20000 });
      for (const sel of attesi) await t.pagina.waitForSelector(sel, { timeout: 20000 });
      await t.pagina.waitForTimeout(600);
    };
    const leggiHome = t => t.pagina.evaluate(() => {
      const riq = sel => {
        const s = document.querySelector(sel);
        if (!s) return null;
        return {
          titolo: (s.querySelector('h2') || {}).textContent ? s.querySelector('h2').textContent.replace(/\s+/g, ' ').trim() : '',
          righe: [...s.querySelectorAll('.rie-riga, a.segn-riga')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
          tutte: s.querySelector('.rie-tutte') ? { testo: s.querySelector('.rie-tutte').textContent.trim(), href: s.querySelector('.rie-tutte').getAttribute('href') } : null,
          area: s.closest('.area-scheda') ? s.closest('.area-scheda').dataset.area : '',
        };
      };
      return {
        aree: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(a => ({
          area: a.dataset.area, etichetta: a.querySelector('.area-etichetta').textContent.trim(), riassunto: a.querySelector('.area-riassunto').textContent.trim(),
          parti: [...a.querySelectorAll('.in-cima > section')].map(x => x.id),
        })),
        tocca: riq('#tocca-a-te'), fatture: riq('#fatture-da-validare'), passate: riq('#segnalazioni-passate'), girate: riq('#fatture-girate'),
        cantieri: riq('#aperte-nei-cantieri'), niente: riq('#tocca-a-te-vuoto'),
      };
    });
    const attendi = async (cond, ms = 15000) => {
      const fine = Date.now() + ms;
      while (Date.now() < fine) {
        if (await cond()) return true;
        await new Promise(r => setTimeout(r, 200));
      }
      return Boolean(await cond());
    };
    async function guarda(t, nome, larghezza, altezza) {
      await t.pagina.setViewportSize({ width: larghezza, height: altezza });
      await t.pagina.waitForTimeout(300);
      for (const tema of ['chiaro', 'scuro']) {
        await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await t.pagina.waitForTimeout(200);
        const tx = await t.pagina.evaluate(SCANSIONE_TESTI);
        const largo = await t.pagina.evaluate(l => Math.max(document.documentElement.scrollWidth, window.innerWidth) - l, larghezza);
        const dove = `${nome} a ${larghezza}, tema ${tema}`;
        registro.controlla(`${dove}: ogni testo (${tx.misurati}) ≥ 4,5:1 (3:1 se grande)`, tx.misurati > 0 && tx.guasti.length === 0, tx.guasti.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.rapporto}`).join(' | '));
        registro.controlla(`${dove}: nessun testo sotto i 14 px`, tx.piccoli.length === 0, tx.piccoli.slice(0, 5).map(g => `${g.el} «${g.testo}» ${g.px}`).join(' | '));
        registro.controlla(`${dove}: nessuno scorrimento orizzontale`, largo <= 0, `${largo} px in più`);
        fs.mkdirSync(CARTELLA, { recursive: true });
        await t.pagina.screenshot({ path: path.join(CARTELLA, `${nome}-${larghezza}-${tema}.png`), fullPage: true });
      }
      await t.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }

    try {
      // --- I dati: segnalazioni e giri, tutti inventati -----------------------------
      const C = await dispositivo('Capo Prova', PC, { amministra: true });
      const U = await dispositivo('Operaio Uno', PC);
      // Una segnalazione aperta da Capo e passata a Operaio Uno; undici a Capo.
      const prima = await passoFirmato(C.pagina, { azione: 'apertura', idClient: 'cli-home-1', idSegnalazione: 'seg-home-uno', operatore: 'Capo Prova', passaA: 'Operaio Uno', titolo: 'Piastrella da sostituire' });
      registro.controlla('aperta e passata a Operaio Uno', prima.stato === 200, JSON.stringify(prima));
      for (let i = 1; i <= 11; i += 1) {
        await passoFirmato(C.pagina, {
          azione: 'apertura', idClient: `cli-home-c${i}`, idSegnalazione: `seg-home-c${i}`, operatore: 'Capo Prova', passaA: 'Capo Prova',
          titolo: `Verifica numero ${i}`, commessa: i % 2 ? 'MAR' : 'MNG', unita: `${i}B`,
        });
      }
      // I giri delle fatture: due a Operaio Uno, una a Capo stesso.
      const [f1, f2, f3] = [finta.righe[3000], finta.righe[3002], finta.righe[3004]];
      const gira = (riga, persona, n) => chiamaSf(C, 'gira', { chiave: riga.Chiave, persona: idDi(persona), idEvento: uuid(n), nota: '' });
      const giri = [await gira(f1, 'Operaio Uno', 1), await gira(f2, 'Operaio Uno', 2), await gira(f3, 'Capo Prova', 3)];
      registro.controlla('tre giri accettati dal server', giri.every(g => g.esito === 'ok'), JSON.stringify(giri.map(g => g.esito)));

      // --- 1 Capo Prova, con molte cose -----------------------------------------------
      registro.titolo('1 Capo Prova a 1920: le schede «Segnalazioni» e «Fatture», tre righe per parte');
      await apriHome(C, ['#tocca-a-te', '#fatture-da-validare', '#fatture-girate', '#segnalazioni-passate', '#aperte-nei-cantieri']);
      const c1 = await leggiHome(C);
      registro.dice('Capo', c1);
      registro.controlla('due schede, in ordine: Segnalazioni, Fatture', c1.aree.map(a => a.area).join(',') === 'segnalazioni,fatture', JSON.stringify(c1.aree));
      const [aS, aF] = c1.aree;
      registro.controlla('scheda Segnalazioni: Che toccano a te, Che hai passato, Aperte nei tuoi cantieri', aS && aS.parti.join(',') === 'tocca-a-te,segnalazioni-passate,aperte-nei-cantieri', aS && aS.parti.join(','));
      registro.controlla('scheda Fatture: Da verificare, Che hai girato', aF && aF.parti.join(',') === 'fatture-da-validare,fatture-girate', aF && aF.parti.join(','));
      registro.controlla('riassunto Segnalazioni «11 toccano a te · 1 passata da te · 12 aperte nei tuoi cantieri»', aS && aS.riassunto === '11 toccano a te · 1 passata da te · 12 aperte nei tuoi cantieri', aS && aS.riassunto);
      registro.controlla('riassunto Fatture «1 da verificare · 2 girate da te»', aF && aF.riassunto === '1 da verificare · 2 girate da te', aF && aF.riassunto);
      registro.controlla('«Che toccano a te · 11» con 3 righe e «Altre 8 segnalazioni» verso l\'elenco filtrato',
        c1.tocca && c1.tocca.titolo === 'Che toccano a te · 11' && c1.tocca.righe.length === 3 && c1.tocca.tutte && /^Altre 8 segnalazioni\s*›$/.test(c1.tocca.tutte.testo) && c1.tocca.tutte.href === '#/segnalazioni/cantiere?c=&tocca=me', JSON.stringify(c1.tocca && [c1.tocca.titolo, c1.tocca.righe.length, c1.tocca.tutte]));
      registro.controlla('«Da verificare · 1»: quella girata a sé', c1.fatture && c1.fatture.titolo === 'Da verificare · 1' && c1.fatture.righe.length === 1 && c1.fatture.righe[0].startsWith(f3.Title), JSON.stringify(c1.fatture));
      registro.controlla('«Che hai passato · 1», «tocca a Operaio Uno»',
        c1.passate && c1.passate.titolo === 'Che hai passato · 1' && /Piastrella da sostituire.*tocca a Operaio Uno/.test(c1.passate.righe[0] || ''), JSON.stringify(c1.passate));
      registro.controlla('«Che hai girato · 2», tutte e due «girata a Operaio Uno», con «da oggi»',
        c1.girate && c1.girate.titolo === 'Che hai girato · 2' && c1.girate.righe.every(r => /girata a Operaio Uno/.test(r) && /da oggi/.test(r)), JSON.stringify(c1.girate));
      registro.controlla('«Aperte nei tuoi cantieri · 12» con 2 cantieri', c1.cantieri && c1.cantieri.titolo === 'Aperte nei tuoi cantieri · 12', JSON.stringify(c1.cantieri));
      registro.controlla('niente «Niente tocca a te»', !c1.niente);
      // Ritocchi del Designer (09/12/2026): freccia all'altezza dell'età in tutte e
      // due le colonne; in «Aperte nei tuoi cantieri» un rientro solo col titolo.
      const misure = await C.pagina.evaluate(() => {
        const centro = e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
        const scarti = [...document.querySelectorAll('.home-aree a.segn-riga, .home-aree .rie-riga')].map(r => {
          const f = r.querySelector('.segn-freccia, .rie-freccia');
          const a = r.querySelector('.segn-attesa, .rie-attesa');
          return f && a ? Math.round(Math.abs(centro(f) - centro(a))) : null;
        }).filter(x => x !== null);
        const box = document.querySelector('#aperte-nei-cantieri');
        const titolo = box.querySelector('h2').getBoundingClientRect().left;
        const nomi = [...box.querySelectorAll('.segn-aperte-nome')].map(n => Math.round(n.getBoundingClientRect().left - titolo));
        const tocca = document.querySelector('#tocca-a-te');
        const letto = tocca.querySelector('.segn-letto');
        const rLetto = document.createRange();
        rLetto.selectNodeContents(letto);
        return { scarti, nomi, letto: Math.round(rLetto.getBoundingClientRect().left - tocca.querySelector('h2').getBoundingClientRect().left) };
      });
      registro.controlla(`freccia e «da oggi» alla stessa altezza in ${misure.scarti.length} righe (scarto ≤ 2 px)`, misure.scarti.length > 0 && misure.scarti.every(x => x <= 2), misure.scarti.join(','));
      registro.controlla('nomi dei cantieri e «Elenco aggiornato» allineati al titolo del riquadro (±1 px)', misure.nomi.length > 0 && misure.nomi.every(x => Math.abs(x) <= 1) && Math.abs(misure.letto) <= 1, JSON.stringify(misure));
      await guarda(C, '01-molte-cose', 1920, 1080);
      await guarda(C, '01-molte-cose', 1536, 864);
      await C.pagina.setViewportSize({ width: 1920, height: 1080 });
      await C.pagina.click('#tocca-a-te-tutte');
      await C.pagina.waitForSelector('#pc-gruppi', { timeout: 15000 });
      await C.pagina.waitForTimeout(300);
      const filtrate = await C.pagina.$$eval('#pc-gruppi a.segn-riga', l => l.length);
      registro.controlla('«Altre 8 segnalazioni» apre l\'elenco con «Tocca a te» acceso: 11 righe', filtrate === 11 && (await C.pagina.getAttribute('#pc-tocca', 'aria-pressed')) === 'true', String(filtrate));

      registro.titolo("1b «Vedi tutte» delle segnalazioni passate: l'elenco filtrato su «Passate da te»");
      const tutteHref = await C.pagina.evaluate(async () => {
        const m = await import('./modules/segnalazioni/index.js');
        const finte = Array.from({ length: 9 }, (_, i) => ({ idSegnalazione: `f${i}`, stato: 'Aperta', titolo: `F${i}`, commessa: 'MNG', ambito: 'Alloggio', unita: '1A', toccaA: 'Altro', apertaIl: '' }));
        const d = document.createElement('div');
        d.innerHTML = m.riquadroPassateDaTe(finte);
        const a = d.querySelector('.rie-tutte');
        return a ? `${a.textContent.trim()} ${a.getAttribute('href')}` : '';
      });
      registro.controlla('con 9 passate: «Altre 6 segnalazioni ›» verso #/segnalazioni/cantiere?c=&passate=me', /^Altre 6 segnalazioni\s*› #\/segnalazioni\/cantiere\?c=&passate=me$/.test(tutteHref), tutteHref);
      await C.pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/cantiere?c=&passate=me`);
      await C.pagina.waitForSelector('#pc-passate', { timeout: 15000 });
      await C.pagina.waitForTimeout(300);
      const filtroPassate = await C.pagina.evaluate(() => ({
        righe: [...document.querySelectorAll('#pc-gruppi a.segn-riga .segn-titolo')].map(t => t.textContent.trim()),
        passate: document.querySelector('#pc-passate').getAttribute('aria-pressed'),
        testo: document.querySelector('#pc-passate').innerText.replace(/\s+/g, ' ').trim(),
        tocca: document.querySelector('#pc-tocca').getAttribute('aria-pressed'),
      }));
      registro.controlla("l'elenco ha la sola segnalazione passata, «Passate da te» acceso, «Tocca a te» spento",
        filtroPassate.righe.join(',') === 'Piastrella da sostituire' && filtroPassate.passate === 'true' && /^✓?\s*Passate da te 1$/.test(filtroPassate.testo) && filtroPassate.tocca === 'false', JSON.stringify(filtroPassate));
      await C.pagina.click('#pc-tocca');
      await C.pagina.waitForTimeout(300);
      const dopoTocca = await C.pagina.evaluate(() => ({
        righe: document.querySelectorAll('#pc-gruppi a.segn-riga').length,
        passate: document.querySelector('#pc-passate').getAttribute('aria-pressed'),
      }));
      registro.controlla('«Tocca a te» spegne «Passate da te»: 11 righe', dopoTocca.righe === 11 && dopoTocca.passate === 'false', JSON.stringify(dopoTocca));

      // --- 2 Operaio Uno ------------------------------------------------------------
      registro.titolo('2 Operaio Uno: la sua segnalazione, le sue 2 fatture, niente «Che hai girato»');
      await apriHome(U, ['#tocca-a-te', '#fatture-da-validare']);
      // Una richiesta per ogni apertura della Home (le due zone delle fatture ne
      // fanno una sola): si conta su un caricamento solo.
      const richiestePrima = daValidare.length;
      await U.pagina.reload();
      await U.pagina.waitForSelector('#fatture-da-validare', { timeout: 20000 });
      await U.pagina.waitForTimeout(600);
      const u1 = await leggiHome(U);
      registro.dice('Uno', u1);
      registro.controlla('«Tocca a te» con la segnalazione passata da Capo Prova', u1.tocca && u1.tocca.righe.length === 1 && /Piastrella da sostituire/.test(u1.tocca.righe[0]), JSON.stringify(u1.tocca));
      registro.controlla('«Da verificare · 2», girate da Capo Prova', u1.fatture && u1.fatture.titolo === 'Da verificare · 2' && u1.fatture.righe.every(r => /girata da Capo Prova/.test(r)), JSON.stringify(u1.fatture));
      registro.controlla('niente «Fatture che hai girato» e niente «Segnalazioni che hai passato»', !u1.girate && !u1.passate);
      const suoi = daValidare.slice(richiestePrima).filter(x => x.impronta === U.impronta);
      registro.controlla('una sola richiesta `da-validare` per la Home, e il server gli ha dato solo le sue girate',
        suoi.length === 1 && suoi[0].idPersone.length === 1 && suoi[0].idPersone[0] === idDi('Operaio Uno'), JSON.stringify(suoi));
      await U.pagina.click('#fatture-da-validare a.rie-riga');
      await U.pagina.waitForSelector('#sf-scheda-fornitore', { timeout: 20000 });
      const fornitore = (await U.pagina.innerText('#sf-scheda-fornitore')).trim();
      registro.controlla('il clic sulla fattura apre la sua scheda', /^#\/stato-fatture\/scheda(\?id=\d+)?$/.test(await U.pagina.evaluate(() => location.hash)) && [f1.Title, f2.Title].includes(fornitore), fornitore);

      // --- 3 Uno passa la segnalazione a Due ------------------------------------------
      registro.titolo('3 Operaio Uno passa la segnalazione a Operaio Due: chi l\'ha passata per ultimo');
      const passo = await passoFirmato(U.pagina, { azione: 'passaggio', idClient: 'cli-home-passa', idSegnalazione: 'seg-home-uno', operatore: 'Operaio Uno', passaA: 'Operaio Due', testo: 'Passo a te' });
      registro.controlla('passaggio accettato', passo.stato === 200, JSON.stringify(passo));
      await apriHome(U, ['#segnalazioni-passate']);
      const u2 = await leggiHome(U);
      registro.controlla('in Home di Uno: «Che hai passato · 1», «tocca a Operaio Due»; niente più in «Che toccano a te»',
        u2.passate && u2.passate.titolo === 'Che hai passato · 1' && /tocca a Operaio Due/.test(u2.passate.righe[0] || '') && !u2.tocca, JSON.stringify([u2.passate, u2.tocca]));
      // La Home di Capo rilegge l'elenco solo dopo un minuto: si ricarica la pagina.
      await C.pagina.evaluate(() => sessionStorage.clear());
      const c3ok = await attendi(async () => {
        await apriHome(C, ['#aperte-nei-cantieri']);
        return !(await C.pagina.$('#segnalazioni-passate'));
      }, 20000);
      registro.controlla('in Home di Capo Prova la segnalazione non è più fra quelle passate da lui', c3ok);

      // --- 4 Operaio Tre, con niente --------------------------------------------------
      registro.titolo('4 Operaio Tre: la sola scheda «Segnalazioni», con «Aperte nei tuoi cantieri»');
      const T = await dispositivo('Operaio Tre', PC);
      await apriHome(T, ['#aperte-nei-cantieri']);
      const t1 = await leggiHome(T);
      registro.dice('Tre', t1);
      registro.controlla('una scheda sola, Segnalazioni, con «Aperte nei tuoi cantieri»; niente «Niente tocca a te» (un\'area ha qualcosa)',
        !t1.niente && t1.aree.length === 1 && t1.cantieri && t1.cantieri.area === 'segnalazioni'
        && !t1.tocca && !t1.fatture && !t1.passate && !t1.girate, JSON.stringify(t1));
      await guarda(T, '02-niente', 1920, 1080);
      await guarda(T, '02-niente', 1536, 864);

      // --- 5 Telefono -------------------------------------------------------------------
      // Dalla 0.66.5 (Francesco, 15/12/2026) al telefono «Solo i moduli, a tessere»:
      // nessuna scheda d'area, nessun riquadro e nessuna richiesta dalla Home.
      registro.titolo('5 Telefono 390 di Capo Prova: solo le tessere, nessuna richiesta dalla Home');
      const CT = await dispositivo('Capo Prova', TELEFONO, { amministra: true });
      const primaTel = daValidare.filter(x => x.impronta === CT.impronta).length;
      await CT.pagina.goto(`${app.indirizzo}/index.html#/home`);
      await CT.pagina.reload();
      await CT.pagina.waitForSelector('.griglia-moduli .tessera', { timeout: 20000 });
      await CT.pagina.waitForTimeout(2000);
      const tel = await CT.pagina.evaluate(() => ({
        aree: [...document.querySelectorAll('.area-scheda:not([hidden])')].map(a => a.dataset.area).join(','),
        sopra: (() => { const a = document.querySelector('.area-scheda:not([hidden])'); const g = document.querySelector('.griglia-moduli'); return Boolean(a && g && a.getBoundingClientRect().bottom <= g.getBoundingClientRect().top); })(),
        tessere: document.querySelectorAll('.griglia-moduli .tessera').length,
        riepilogo: document.querySelectorAll('#fatture-da-validare, #fatture-girate, #segnalazioni-passate, #aperte-nei-cantieri, #tocca-a-te-vuoto').length,
        tocca: document.querySelectorAll('#tocca-a-te').length,
      }));
      const richiesteTel = daValidare.filter(x => x.impronta === CT.impronta).length - primaTel;
      registro.controlla('390: solo le tessere, nessuna scheda d\'area né riquadro', tel.aree === '' && tel.tessere >= 2 && tel.tocca === 0 && tel.riepilogo === 0, JSON.stringify(tel));
      registro.controlla('390: nessuna richiesta `da-validare` dalla Home', richiesteTel === 0, String(richiesteTel));
      await guarda(CT, '03-telefono', 360, 780);

      // --- 6 Console ----------------------------------------------------------------------
      const errori = tutti.flatMap(t => t.errori || []);
      registro.controlla('nessun errore in console', errori.length === 0, `${errori.slice(0, 5).join(' | ')} ${tutti.flatMap(t => t.mancanti).join(' | ')}`);
    } finally {
      for (const t of tutti) await t.contesto.close().catch(() => {});
    }
  },
};
