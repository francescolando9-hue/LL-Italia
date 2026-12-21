// Collaudo 124 — Ritocchi della terza prova, pezzo E: Segnalazioni, esterni, visore, QR dei moduli (0.73.0).
// Fonti: Designer, 19/12/2026 16:29 (n. 25, 26, 44, 66, 72, 73, 74, 78) e 13:36 (n. 73).
// (La parte Persone e inviti — n. 22, 34, 68, 69 — è nel collaudo 51, che usa le funzioni dell'accesso.)
// DATI INVENTATI: Mario Rossi (amministra, riceve i to do), Operaio Esterno (non riceve i to do).
//
// PREVISIONE, scritta prima di girarlo (sul codice di 6d9bba7 i casi 1–7 falliscono):
//   1  Chi è esterno: `esterno()` dice false per Mario (ha la casella `todo` e amministra) e true per
//      Operaio Esterno (registrato, senza `todo`, non amministra). Un dispositivo non registrato: false.
//   2  Elenco da PC (1536, Mario) con una segnalazione passata da lui a Operaio Esterno, titolo di 40
//      caratteri: «Tocca a te» e «Passate da te» sulla stessa riga, larghi uguali (±1 px), alti 56, e
//      «Nuova segnalazione» sotto a tutta larghezza; il titolo va a capo (white-space normale), senza
//      puntini e senza scorrere di lato; ogni parte della seconda riga ha il suo «·» e sta su una riga
//      sola (nessuna parte spezzata in due righe); i menù dei filtri portano il nome intero nel title.
//   3  Nella nuova segnalazione non c'è «Scrivi l'alloggio, non il nome del cliente.»; il segnaposto di
//      «Cosa c'è» è «Per esempio: il condizionatore non parte. Niente nomi di clienti.».
//   4  Scheda al telefono (390, Operaio Esterno): niente «Torna alle segnalazioni» in fondo (c'è «Torna a
//      MAR…» nella barra della scheda), «Storia · N passaggi» (mai «passi»).
//   5  Righe rifiutate (righeRifiutati): per Mario il to do rifiutato ha la sua riga; per l'esterno no, e
//      il passaggio rifiutato resta; il bottone dice «Ho visto»; il titolo da PC dice «Non inviati · N»;
//      la frase del to do senza cronoprogramma dice «cronoprogramma» e «Avvisa Francesco Lando, ufficio.».
//   6  Visore (apriVisore con tre foto di prova): al telefono tre pallini da 8 px, 8 px fra loro, il primo
//      bianco pieno e gli altri al 40 %; nella barra «Passaggio 1 · Elena Conti · 14/12», «1 di 3» e ✕;
//      il visore copre tutto lo schermo (0,0 → 390×844); passando alla seconda foto il pallino attivo è il
//      secondo; da PC i pallini non si vedono e ci sono le frecce.
//   7  didascalieDeiPassaggi: storia con apertura di Elena Conti del 14/12 e 3 foto → tre volte
//      «Passaggio 1 · Elena Conti · 14/12»; due passaggi (2 + 1 foto) → «Passaggio 1…» ×2, «Passaggio 2…»;
//      numero di foto diverso dai nomi → nessuna didascalia (resta la comune).
//   8  «Configura un altro telefono» (n. 72): Mario (moduli Bolle e Segnalazioni, tutti e due
//      configurati) dice «Bolle e Segnalazioni»; Operaio Esterno (solo Segnalazioni, anche Bolle
//      configurata sul telefono) dice «Segnalazioni» e il QR non contiene la chiave `b`.
//   9  0 errori in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0730';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };
const MARIO = 'Mario Rossi';
const ESTERNO = 'Operaio Esterno';
const PERSONE = [
  { nome: MARIO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'bolle'], ruoli: ['apre', 'riceve', 'coordina', 'amministra', 'todo', 'firma'] },
  { nome: ESTERNO, ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];
const TITOLO = 'Macchia scura sul soffitto del bagno'; // 36 caratteri
const SCHERMATE = process.env.SCHERMATE || '';
const TIMBRO = process.env.TIMBRO || '';

module.exports = {
  nome: 'Ritocchi 0.73.0 (pezzo E): esterni, elenco da PC, visore con pallini, QR dei soli moduli della persona',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const iniziali = await identita.elencoPersone();
    const idDi = nome => iniziali.find(p => p.nome === nome).id;
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];
    const testo = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, sel);

    async function dispositivo(nome, opzioni, extra = {}) {
      const t = await nuovoTelefono(browser, opzioni);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n, e }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
        for (const [k, v] of Object.entries(e)) localStorage.setItem(k, JSON.stringify(v));
      }, { s: segn, n: nome, e: extra });
      const impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'pc', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      const riga = await identita.dispositivo(impronta);
      await identita.dispositivi.sposta(riga, 'abilitati', { Abilitato: new Date().toISOString(), Persona: idDi(nome) });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      await t.pagina.reload();
      return t;
    }
    const BOLLE = { endpoint: 'http://127.0.0.1:9/bolle-prova?api-version=2024-10-01', token: 'BOLLE-PROVA-0730', conservaUltime: 20 };
    const M = await dispositivo(MARIO, PC, { 'llitalia.bolle': BOLLE });
    const E = await dispositivo(ESTERNO, TELEFONO, { 'llitalia.bolle': BOLLE });
    const m = M.pagina;
    const e = E.pagina;
    const errori = [];
    for (const p of [m, e]) p.on('console', x => { if (x.type() === 'error' && !/Failed to load resource/.test(x.text())) errori.push(x.text()); });
    for (const p of [m, e]) p.on('pageerror', x => errori.push(String(x)));

    // --- 1 Chi è esterno ------------------------------------------------------------
    const esterni = await Promise.all([m, e].map(p => p.evaluate(async () => (await import('./core/accesso.js')).esterno())));
    registro.controlla('1: esterno() è false per Mario (casella «todo», amministra) e true per Operaio Esterno', esterni[0] === false && esterni[1] === true, JSON.stringify(esterni));
    const nonRegistrato = await (async () => {
      const t = await nuovoTelefono(browser, TELEFONO);
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      return t.pagina.evaluate(async () => (await import('./core/accesso.js')).esterno());
    })();
    registro.controlla('1: un dispositivo non registrato non è esterno (non si sa chi sia)', nonRegistrato === false, String(nonRegistrato));

    // --- una segnalazione passata da Mario a Operaio Esterno ----------------------------
    const passo = (p, campi) => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'x', testo: 'Prova', commessa: 'MAR', ambito: 'Alloggio', piano: '', unita: '1A', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-0730', versioneApp: '0.73.0', foto: [], ...c,
      }, 'segnalazioni');
      const r = await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
      return { stato: r.status };
    }, campi);
    const aperto = await passo(m, { idClient: 'cli-0730-001', idSegnalazione: 'seg-0730', azione: 'apertura', titolo: TITOLO, passaA: ESTERNO });
    registro.controlla('2: apertura firmata da Mario e passata a Operaio Esterno accettata (HTTP 200)', aperto.stato === 200, JSON.stringify(aperto));
    const aggiorna = async p => {
      await p.waitForSelector('#aggiorna', { timeout: 15000 });
      await p.click('#aggiorna');
      await aiuto.attendi(p, () => /aggiornato/.test((document.querySelector('#segn-lettura') || {}).innerText || ''), 'elenco letto', 20000);
      await p.waitForTimeout(250);
    };
    await m.goto(`${app.indirizzo}/index.html#/segnalazioni`);
    await aggiorna(m);

    // --- 2 Elenco da PC --------------------------------------------------------------
    const el = await m.evaluate(() => {
      const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
      const titolo = document.querySelector('.segn-tocca .segn-titolo');
      const cs = titolo ? getComputedStyle(titolo) : null;
      const parti = [...document.querySelectorAll('.segn-tocca .segn-meta .segn-parte')];
      return {
        tocca: r('#pc-tocca'), passate: r('#pc-passate'), nuova: r('#nuova'),
        titolo: titolo ? { testo: titolo.textContent, bianco: cs.whiteSpace, puntini: cs.textOverflow, scorre: titolo.scrollWidth > titolo.clientWidth + 1 } : null,
        parti: parti.map(p => ({ t: p.textContent.trim(), righe: new Set([...p.getClientRects()].map(x => Math.round(x.top))).size, nowrap: getComputedStyle(p).whiteSpace })),
        titoliMenu: [...document.querySelectorAll('.pc-filtri select')].map(s => s.title),
        selezioni: [...document.querySelectorAll('.pc-filtri select')].map(s => s.options[s.selectedIndex] ? s.options[s.selectedIndex].text : ''),
      };
    });
    registro.controlla('2: «Tocca a te» e «Passate da te» sulla stessa riga, larghi uguali (±1), alti 56',
      el.tocca && el.passate && el.tocca.y === el.passate.y && Math.abs(el.tocca.w - el.passate.w) <= 1 && el.tocca.h === 56 && el.passate.h === 56, JSON.stringify([el.tocca, el.passate]));
    registro.controlla('2: «Nuova segnalazione» sotto, a tutta larghezza (larga come le due insieme più 8 px)',
      el.nuova && el.nuova.y > el.tocca.y && Math.abs(el.nuova.w - (el.tocca.w + el.passate.w + 8)) <= 2, JSON.stringify(el.nuova));
    registro.controlla('2: il titolo a capo, senza puntini né scorrimento di lato',
      el.titolo && el.titolo.bianco === 'normal' && el.titolo.puntini !== 'ellipsis' && !el.titolo.scorre && el.titolo.testo === TITOLO, JSON.stringify(el.titolo));
    registro.controlla('2: ogni parte della seconda riga su una riga sola, con «·» all\'inizio dalla seconda in poi',
      el.parti.length >= 2 && el.parti.every(p => p.righe === 1 && p.nowrap === 'nowrap') && el.parti.slice(1).every(p => p.t.startsWith('·')), JSON.stringify(el.parti));
    registro.controlla('2: i menù dei filtri portano il nome intero nel title (uguale alla voce scelta)',
      el.titoliMenu.length === 4 && el.titoliMenu.every((t, i) => t === el.selezioni[i] && t.length > 0), JSON.stringify([el.titoliMenu, el.selezioni]));

    // --- 3 Nuova segnalazione ---------------------------------------------------------
    await m.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
    await m.waitForSelector('#testo', { timeout: 15000 });
    const nuova = await m.evaluate(() => ({
      frase: [...document.querySelectorAll('p')].some(p => p.textContent.trim() === 'Scrivi l\'alloggio, non il nome del cliente.'),
      segnaposto: document.querySelector('#testo').placeholder,
    }));
    registro.controlla('3: niente «Scrivi l\'alloggio, non il nome del cliente.»; segnaposto «Per esempio: il condizionatore non parte. Niente nomi di clienti.»',
      !nuova.frase && nuova.segnaposto === 'Per esempio: il condizionatore non parte. Niente nomi di clienti.', JSON.stringify(nuova));

    // --- 4 Scheda al telefono ---------------------------------------------------------
    await e.goto(`${app.indirizzo}/index.html#/segnalazioni`);
    await aggiorna(e);
    await e.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=seg-0730&t=1`);
    await e.waitForSelector('#segn-titolo-scheda', { timeout: 15000 });
    await e.waitForTimeout(600);
    const scheda = await e.evaluate(() => ({
      torna: [...document.querySelectorAll('a.btn')].map(a => a.textContent.trim()),
      storia: (document.querySelector('#segn-interventi summary h2') || {}).textContent || '',
      todoVisibile: Boolean(document.querySelector('#segn-todo-scheda') && !document.querySelector('#segn-todo-scheda').classList.contains('nascosto')),
    }));
    registro.controlla('4: nessun «Torna alle segnalazioni» in fondo alla scheda; c\'è «Torna a …»',
      !scheda.torna.includes('Torna alle segnalazioni') && scheda.torna.some(t => /^Torna a /.test(t)), JSON.stringify(scheda.torna));
    registro.controlla('4: «Storia · 1 passaggio» (mai «passi»); la scheda dei to do non si vede a un esterno',
      scheda.storia === 'Storia · 1 passaggio' && !scheda.todoVisibile, JSON.stringify(scheda));

    // --- 5 Righe rifiutate -----------------------------------------------------------
    const rifiutate = async p => p.evaluate(async () => {
      const { righeRifiutati } = await import('./modules/segnalazioni/index.js');
      const { RIFIUTI_DEFINITIVI } = await import('./modules/segnalazioni/invio.js');
      const passo = { id: 'p1', idClient: 'p1', azione: 'passaggio', passaA: 'Mario Rossi', commessa: 'MAR', esitoServer: 'gia_chiusa', stato: 'inviata' };
      const todo = { id: 't1', azione: 'todo', idPasso: 'p1', passaA: 'Mario Rossi', commessa: 'MAR', esitoServer: 'todo_non_previsto', stato: 'inviata', destinatario: 'Mario Rossi' };
      const righe = righeRifiutati([passo, todo], [passo, todo]);
      return { n: righe.length, html: righe.join(' ').replace(/\s+/g, ' '), frase: RIFIUTI_DEFINITIVI.todo_non_previsto };
    });
    const rM = await rifiutate(m);
    const rE = await rifiutate(e);
    registro.controlla('5: per Mario una riga per il passaggio rifiutato con «Con il passaggio non parte il to do.»; «Ho visto», niente «Togli la riga»',
      rM.n >= 1 && /Ho visto/.test(rM.html) && !/Togli la riga/.test(rM.html) && /Con il passaggio non parte il to do/.test(rM.html), rM.html.slice(0, 240));
    registro.controlla('5: per l\'esterno il passaggio resta e la frase non parla di to do',
      rE.n >= 1 && /Ho visto/.test(rE.html) && !/to do/i.test(rE.html.replace(/data-togli="[^"]*"/g, '')), rE.html.slice(0, 240));
    registro.controlla('5: la frase «cronoprogramma» e «Avvisa Francesco Lando, ufficio.»',
      rM.frase === 'To do non creato: il cantiere non ha ancora un cronoprogramma. Avvisa Francesco Lando, ufficio.', rM.frase);

    // --- 6 Visore --------------------------------------------------------------------
    const pezzo = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const visore = async p => p.evaluate(async b64 => {
      const { apriVisore } = await import('./core/foto-vista.js');
      const blob = () => { const r = atob(b64); const a = new Uint8Array(r.length); for (let i = 0; i < r.length; i += 1) a[i] = r.charCodeAt(i); return new Blob([a], { type: 'image/png' }); };
      apriVisore([1, 2, 3].map(() => ({ blob: blob(), didascalia: 'Passaggio 1 · Elena Conti · 14/12' })), 0, 'comune');
      await new Promise(r => setTimeout(r, 400));
      const dot = () => [...document.querySelectorAll('.segn-intera-pallino')];
      const stato = () => ({
        n: dot().length,
        attivo: dot().findIndex(d => d.classList.contains('segn-intera-pallino-attivo')),
        misure: dot().map(d => { const b = d.getBoundingClientRect(); return [Math.round(b.width), Math.round(b.height)]; }),
        distanze: dot().slice(1).map((d, i) => Math.round(d.getBoundingClientRect().left - dot()[i].getBoundingClientRect().right)),
        colori: dot().map(d => getComputedStyle(d).backgroundColor),
        visibili: dot().every(d => d.offsetParent !== null),
        titolo: document.querySelector('#intera-titolo').textContent,
        posizione: document.querySelector('#intera-posizione').textContent,
        chiudi: Boolean(document.querySelector('#intera-chiudi')),
        riquadro: (() => { const b = document.querySelector('#segn-intera').getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })(),
        frecce: ['#intera-prima', '#intera-dopo'].map(s => { const x = document.querySelector(s); return x ? getComputedStyle(x).display !== 'none' : false; }),
      });
      const prima = stato();
      document.querySelector('#intera-dopo').click();
      await new Promise(r => setTimeout(r, 300));
      const dopo = stato();
      return { prima, dopo };
    }, pezzo);
    const vE = await visore(e);
    registro.controlla('6: al telefono tre pallini 8 px, 8 px fra loro, il primo bianco pieno, gli altri bianchi al 40 %',
      vE.prima.n === 3 && vE.prima.misure.every(x => x[0] === 8 && x[1] === 8) && vE.prima.distanze.every(x => x === 8) && vE.prima.visibili
      && vE.prima.colori[0] === 'rgb(255, 255, 255)' && vE.prima.colori[1] === 'rgba(255, 255, 255, 0.4)' && vE.prima.colori[2] === 'rgba(255, 255, 255, 0.4)', JSON.stringify(vE.prima));
    registro.controlla('6: la barra dice «Passaggio 1 · Elena Conti · 14/12», «1 di 3» e c\'è la ✕',
      vE.prima.titolo === 'Passaggio 1 · Elena Conti · 14/12' && vE.prima.posizione === '1 di 3' && vE.prima.chiudi, `${vE.prima.titolo} | ${vE.prima.posizione}`);
    registro.controlla('6: il visore copre tutto lo schermo (0,0 · 390×844) e non ha frecce a schermo',
      JSON.stringify(vE.prima.riquadro) === JSON.stringify([0, 0, 390, 844]) && vE.prima.frecce.every(f => !f), JSON.stringify([vE.prima.riquadro, vE.prima.frecce]));
    registro.controlla('6: alla seconda foto il pallino attivo è il secondo e «2 di 3»', vE.dopo.attivo === 1 && vE.dopo.posizione === '2 di 3', JSON.stringify([vE.dopo.attivo, vE.dopo.posizione]));
    const vM = await visore(m);
    registro.controlla('6: da PC i pallini non si vedono e ci sono le frecce', !vM.prima.visibili && vM.prima.frecce.every(Boolean), JSON.stringify([vM.prima.visibili, vM.prima.frecce]));
    await m.evaluate(async () => (await import('./core/foto-vista.js')).chiudiIntera());
    await e.evaluate(async () => (await import('./core/foto-vista.js')).chiudiIntera());

    // --- 7 Didascalie dei passaggi ---------------------------------------------------
    const dida = await e.evaluate(async () => {
      const { didascalieDeiPassaggi } = await import('./modules/segnalazioni/index.js');
      const ap = { azione: 'apertura', operatore: 'Elena Conti', data: '20261214101010', idClient: 'a' };
      const pa = { azione: 'passaggio', operatore: 'Mario Rossi', data: '20261215090000', idClient: 'b' };
      const foto = id => ({ azione: 'foto', idPasso: id, operatore: 'x', data: '20261214101011' });
      return {
        una: didascalieDeiPassaggi({ interventi: [ap, foto('a'), foto('a'), foto('a')] }, 3),
        due: didascalieDeiPassaggi({ interventi: [ap, foto('a'), foto('a'), pa, foto('b')] }, 3),
        diverso: didascalieDeiPassaggi({ interventi: [ap, foto('a')] }, 3),
      };
    });
    registro.controlla('7: una apertura con 3 foto → «Passaggio 1 · Elena Conti · 14/12» ×3',
      dida.una.length === 3 && dida.una.every(x => x === 'Passaggio 1 · Elena Conti · 14/12'), JSON.stringify(dida.una));
    registro.controlla('7: due passaggi (2 + 1 foto) → Passaggio 1 ×2, Passaggio 2 ×1',
      JSON.stringify(dida.due) === JSON.stringify(['Passaggio 1 · Elena Conti · 14/12', 'Passaggio 1 · Elena Conti · 14/12', 'Passaggio 2 · Mario Rossi · 15/12']), JSON.stringify(dida.due));
    registro.controlla('7: numero di foto diverso dai nomi → nessuna didascalia (resta la comune)', dida.diverso.length === 0, JSON.stringify(dida.diverso));

    // --- 8 Configura un altro telefono -----------------------------------------------
    const qr = async p => {
      await p.goto(`${app.indirizzo}/index.html#/impostazioni`);
      await p.waitForSelector('#configura-altro', { timeout: 15000 });
      const frase = await testo(p, '#configura-altro p');
      await p.click('#qr-completo');
      await p.waitForSelector('#moduli-nel-qr', { timeout: 15000 });
      const nelQr = await testo(p, '#moduli-nel-qr');
      return { frase, nelQr };
    };
    const qM = await qr(m);
    const qE = await qr(e);
    registro.controlla('8: Mario (Bolle e Segnalazioni): «si configurano insieme Bolle e Segnalazioni»; nel QR «Bolle, Segnalazioni»',
      /si configurano insieme Bolle e Segnalazioni\./.test(qM.frase) && /Bolle/.test(qM.nelQr) && /Segnalazioni/.test(qM.nelQr), JSON.stringify(qM.frase) + ' | ' + qM.nelQr);
    registro.controlla('8: Operaio Esterno (solo Segnalazioni): «si configurano insieme Segnalazioni.»; nel QR solo Segnalazioni',
      /si configurano insieme Segnalazioni\./.test(qE.frase) && qE.nelQr === 'Segnalazioni', JSON.stringify(qE.frase) + ' | ' + qE.nelQr);

    // --- Tavole -----------------------------------------------------------------------
    if (SCHERMATE) {
      fs.mkdirSync(SCHERMATE, { recursive: true });
      const nomeFile = n => path.join(SCHERMATE, `App${n}${TIMBRO}Claude.png`);
      const tema = async (p, x) => { await p.evaluate(v => window.temaApp.imposta(v), x); await p.waitForTimeout(250); };
      const due = async (p, nome, prepara) => {
        for (const x of ['chiaro', 'scuro']) {
          await tema(p, x);
          if (prepara) await prepara();
          await p.screenshot({ path: nomeFile(nome + (x === 'scuro' ? 'Scuro' : 'Chiaro')) });
        }
        await tema(p, 'chiaro');
      };
      await m.goto(`${app.indirizzo}/index.html#/segnalazioni`);
      await aggiorna(m);
      await due(m, 'SegnalazioniElencoPc1536');
      await qr(m);
      await due(m, 'ImpostazioniConfiguraAltroTelefonoPc1536');
      for (const w of [390, 360]) {
        await e.setViewportSize({ width: w, height: 800 });
        await e.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=seg-0730&t=1`);
        await e.waitForSelector('#segn-titolo-scheda', { timeout: 15000 });
        await e.waitForTimeout(500);
        await due(e, 'SegnalazioneSchedaTelefono' + w);
      }
      await e.evaluate(async b64 => {
        const { apriVisore } = await import('./core/foto-vista.js');
        const r = atob(b64); const a = new Uint8Array(r.length); for (let i = 0; i < r.length; i += 1) a[i] = r.charCodeAt(i);
        apriVisore([1, 2, 3].map(() => ({ blob: new Blob([a], { type: 'image/png' }), didascalia: 'Passaggio 1 · Elena Conti · 14/12' })), 1, 'comune');
      }, pezzo);
      await e.waitForTimeout(500);
      await due(e, 'VisoreFotoPallini360');
    }

    registro.controlla('9: nessun errore in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
