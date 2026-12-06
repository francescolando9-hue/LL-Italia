// La versione da PC dell'app (0.53.0): guscio con la barra laterale dei moduli,
// Home (alternativa A) e Segnalazioni (alternativa B) sopra i 1024 px; sotto,
// niente cambia. Specifica: blocco «Da PC» del capitolo «App di cantiere».
//
// PREVISIONE, scritta prima di girarlo:
//  - soglia: a 1023 px la barra laterale non si vede e la Home è quella del
//    telefono; a 1024 la barra c'è;
//  - barra laterale: 216 px a 1536, 248 a 1920, 272 a 2560; voci alte almeno
//    56; ordine Home, Segnalazioni, filo, Bolle, Foto cantiere (Stato fatture
//    non c'è: il dispositivo non è abilitato); il numero «Tocca a te» sulla
//    voce Segnalazioni; in fondo il nome dell'operatore;
//  - elenco delle Segnalazioni: 390 px a 1536, 460 a 1920, 500 a 2560;
//  - Home da PC con 5 segnalazioni che toccano a te: «Tocca a te» a sinistra
//    con TUTTE e 5 le righe e nessuna riga «Altre N», tessere in due colonne a
//    destra, la scheda alta quanto la finestra; senza segnalazioni la colonna
//    sinistra non c'è;
//  - Segnalazioni da PC: elenco a sinistra con i quattro filtri, scheda aperta
//    a destra con l'elenco ancora a vista, «Passa» e «Risolto, chiudi» e «Torna
//    a [cantiere]» in una barra dentro la scheda (non fissa sulla finestra),
//    divisa in contesto e lavorazione a 1920;
//  - «Nuova segnalazione»: pannello largo 560 px che entra da destra, si chiude
//    con Esc, e l'elenco resta dietro;
//  - tastiera: il fuoco si vede, 2 px; zone da toccare alte almeno 56;
//  - nessuno scorrimento orizzontale a 1536, 1920, 2560, chiaro e scuro; righe
//    di testo non oltre 72 caratteri;
//  - telefono 390: nessuna barra laterale, Home e Segnalazioni com'erano.
const { nuovoTelefono } = require('./aiuto');

const IO = 'Paolo Sanzarello';
const ALTRO = 'Enzo Santovito';

function giorniFa(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const due = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}100000`;
}

let progressivo = 0;
function segnalazione(commessa, unita, titolo, giorni, campi = {}) {
  progressivo += 1;
  return {
    id: progressivo, idSegnalazione: `00000000-0000-4000-8000-${String(progressivo).padStart(12, '0')}`,
    titolo, commessa, ambito: 'Alloggio', piano: '', unita, parteComune: '', testo: titolo,
    apertaDa: ALTRO, apertaIl: giorniFa(giorni), stato: 'Aperta', toccaA: IO,
    ultimoIntervento: giorniFa(giorni), ultimoOperatore: ALTRO, ultimaNota: '',
    chiusaDa: '', chiusaIl: '', numeroFoto: 0, ...campi,
  };
}

const ELENCO = () => [
  segnalazione('MAR', '2A', 'Rubinetto cucina', 0),
  segnalazione('MNG', '7B', 'Maniglia porta finestra', 1),
  segnalazione('SNZ2.1', '3C', 'Crepa intonaco bagno', 4),
  segnalazione('MNG', '4A', 'Scarico doccia lento', 9),
  segnalazione('MAR', '1B', 'Presa salone', 2),
  segnalazione('MNG', '5C', 'Di un altro', 12, { toccaA: ALTRO }),
  segnalazione('MAR', '6D', 'Già chiusa', 15, { stato: 'Chiusa', chiusaDa: IO, chiusaIl: giorniFa(1) }),
];

async function apri(browser, app, { larghezza, altezza, tema = 'chiaro', elenco = ELENCO(), telefono = false }) {
  const opzioni = telefono ? { viewport: { width: larghezza, height: altezza } }
    : { viewport: { width: larghezza, height: altezza }, isMobile: false, hasTouch: false };
  const t = await nuovoTelefono(browser, opzioni);
  await t.contesto.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false });
  });
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(({ io, elenco: e, tema: th }) => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: io }));
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify({
      endpoint: 'http://127.0.0.1:9/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:9/segnalazioni-elenco', token: 'PROVA',
    }));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: e }));
    localStorage.setItem('llitalia.tema', th === 'scuro' ? 'scuro' : 'chiaro');
  }, { io: IO, elenco, tema });
  // Il tema e il nome si leggono all'apertura della pagina: si ricarica.
  await t.pagina.reload();
  return t;
}

const larghezzaDi = (pagina, sel) => pagina.$eval(sel, e => Math.round(e.getBoundingClientRect().width));
const visibile = (pagina, sel) => pagina.$eval(sel, e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).catch(() => false);
const scorrimentoOrizzontale = pagina => pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

module.exports = {
  nome: 'Da PC: guscio, Home e Segnalazioni sopra i 1024 px; il telefono non cambia',

  async esegui({ browser, app, registro }) {
    const errori = [];
    const chiudi = [];
    try {
      // --- Soglia ---------------------------------------------------------------
      registro.titolo('Soglia: 1023 px telefono, 1024 px guscio');
      for (const [larghezza, haBarra] of [[1023, false], [1024, true]]) {
        const t = await apri(browser, app, { larghezza, altezza: 800 });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('.griglia-moduli');
        await t.pagina.waitForTimeout(300);
        registro.controlla(`a ${larghezza} px la barra laterale ${haBarra ? 'c’è' : 'non si vede'}`,
          (await visibile(t.pagina, '.barra-moduli')) === haBarra);
        registro.controlla(`a ${larghezza} px la Home ${haBarra ? 'è quella da PC' : 'è quella del telefono'}`,
          (await t.pagina.$('.home-pc') !== null) === haBarra);
        errori.push(...t.errori);
        await t.contesto.close();
      }

      // --- Misure per larghezza ---------------------------------------------------
      for (const [larghezza, altezza, barra, elenco] of [[1536, 864, 216, 390], [1920, 1080, 248, 460], [2560, 1440, 272, 500]]) {
        for (const tema of ['chiaro', 'scuro']) {
          registro.titolo(`${larghezza}×${altezza}, tema ${tema}`);
          const t = await apri(browser, app, { larghezza, altezza, tema });
          chiudi.push(t);
          const p = t.pagina;
          await p.goto(app.indirizzo + '/index.html#/home');
          await p.waitForSelector('#tocca-a-te');
          registro.controlla('il tema è quello chiesto',
            (await p.evaluate(() => document.documentElement.dataset.tema || 'chiaro')) === (tema === 'scuro' ? 'scuro' : 'chiaro'));

          if (tema === 'chiaro') {
            registro.controlla(`barra laterale larga ${barra} px`, (await larghezzaDi(p, '.barra-moduli')) === barra, String(await larghezzaDi(p, '.barra-moduli')));
            const voci = await p.$$eval('.barra-moduli .voce-moduli', vs => vs.map(v => ({
              testo: v.querySelector('.voce-titolo').textContent.trim(), h: Math.round(v.getBoundingClientRect().height),
              numero: (v.querySelector('.voce-numero') || { textContent: '' }).textContent.trim(),
            })));
            registro.dice('voci', voci);
            registro.controlla('voci nell’ordine Home, Segnalazioni, Bolle, Foto cantiere (Stato fatture non c’è)',
              voci.map(v => v.testo).join('|') === 'Home|Segnalazioni|Bolle|Foto cantiere', voci.map(v => v.testo).join('|'));
            registro.controlla('ogni voce alta almeno 56 px', voci.every(v => v.h >= 56));
            registro.controlla('sulla voce Segnalazioni il numero «Tocca a te» (5)', voci[1].numero === '5', voci[1].numero);
            registro.controlla('in fondo il nome di chi usa l’app', (await p.textContent('.barra-operatore')).trim() === IO);
            registro.controlla('voce Home aperta (aria-current)', (await p.$eval('.voce-moduli[aria-current="page"] .voce-titolo', e => e.textContent.trim())) === 'Home');
          }

          // Home
          const home = await p.evaluate(() => {
            const r = document.querySelector('#tocca-a-te');
            const tess = [...document.querySelectorAll('.griglia-moduli .tessera')].map(e => e.getBoundingClientRect());
            const colonne = new Set(tess.map(b => Math.round(b.left))).size;
            const vista = document.querySelector('#vista').getBoundingClientRect();
            const scheda = r.getBoundingClientRect();
            return {
              righe: r.querySelectorAll('a.segn-riga').length,
              altre: Boolean(document.querySelector('.segn-altre')),
              colonne,
              tessere: tess.length,
              aSinistra: scheda.right <= tess[0].left,
              altezzaScheda: Math.round(scheda.height),
              altezzaVista: Math.round(vista.height),
              doppiaColonna: getComputedStyle(document.querySelector('.home-pc')).gridTemplateColumns.split(' ').length,
            };
          });
          registro.dice('home', home);
          registro.controlla('«Tocca a te» mostra tutte e 5 le segnalazioni, senza «Altre N»', home.righe === 5 && !home.altre, `${home.righe} righe, altre: ${home.altre}`);
          registro.controlla('«Tocca a te» sta a sinistra e le tessere in due colonne', home.aSinistra && home.colonne === 2 && home.doppiaColonna === 2);
          registro.controlla('la scheda «Tocca a te» è alta quanto lo spazio sotto la testata', Math.abs(home.altezzaScheda - (home.altezzaVista - 48)) <= 2, `${home.altezzaScheda} contro ${home.altezzaVista - 48}`);
          registro.controlla('nessuno scorrimento orizzontale in Home', (await scorrimentoOrizzontale(p)) <= 0);

          // Segnalazioni: elenco
          await p.goto(app.indirizzo + '/index.html#/segnalazioni');
          await p.waitForSelector('#pc-gruppi');
          registro.controlla(`elenco largo ${elenco} px`, Math.abs((await larghezzaDi(p, '#pc-elenco')) - elenco) <= 1, String(await larghezzaDi(p, '#pc-elenco')));
          const lista = await p.evaluate(() => ({
            righe: document.querySelectorAll('#pc-gruppi a.segn-riga').length,
            gruppi: [...document.querySelectorAll('#pc-gruppi .segn-tocca-cantiere')].map(g => g.dataset.commessa).join(','),
            filtri: [...document.querySelectorAll('.pc-filtri select')].map(s => ({ id: s.id, h: Math.round(s.getBoundingClientRect().height), x: Math.round(s.getBoundingClientRect().left), y: Math.round(s.getBoundingClientRect().top) })),
            nuova: Math.round(document.querySelector('#nuova').getBoundingClientRect().height),
            tocca: Math.round(document.querySelector('#pc-tocca').getBoundingClientRect().height),
          }));
          registro.dice('elenco', lista);
          registro.controlla('l’elenco mostra le 6 aperte (5 mie + 1 di un altro) raggruppate per cantiere: la chiusa non c’è finché non si sceglie «chiuse»', lista.righe === 6, String(lista.righe));
          registro.controlla('quattro filtri in griglia 2×2, alti 56', lista.filtri.length === 4 && lista.filtri.every(f => f.h >= 56)
            && new Set(lista.filtri.map(f => f.x)).size === 2 && new Set(lista.filtri.map(f => f.y)).size === 2, JSON.stringify(lista.filtri));
          registro.controlla('«Tocca a te» e «Nuova segnalazione» alti almeno 56', lista.tocca >= 56 && lista.nuova >= 56, `${lista.tocca} / ${lista.nuova}`);
          registro.controlla('nessuno scorrimento orizzontale in Segnalazioni', (await scorrimentoOrizzontale(p)) <= 0);
          errori.push(...t.errori);
          await t.contesto.close();
        }
      }

      // --- Segnalazioni: scheda, filtri, pannello, tastiera (1920, chiaro) --------
      registro.titolo('1920: scheda a destra, filtri, pannello «Nuova segnalazione», tastiera');
      const t = await apri(browser, app, { larghezza: 1920, altezza: 1080 });
      chiudi.push(t);
      const p = t.pagina;
      await p.goto(app.indirizzo + '/index.html#/segnalazioni');
      await p.waitForSelector('#pc-gruppi');
      await p.click('#pc-gruppi a.segn-riga >> text=Scarico doccia lento');
      await p.waitForSelector('#pc-scheda #segn-azioni');
      const scheda = await p.evaluate(() => {
        const b = s => document.querySelector(s).getBoundingClientRect();
        const barra = document.querySelector('#pc-scheda .barra-comandi');
        const elenco = b('#pc-elenco');
        const contesto = b('.pc-contesto');
        const lavorazione = b('.pc-lavorazione');
        const testo = document.querySelector('.segn-testo-pieno');
        const sonda = document.createElement('div');
        sonda.style.width = '72ch';
        testo.parentElement.appendChild(sonda);
        const settantadue = sonda.getBoundingClientRect().width;
        sonda.remove();
        return {
          elencoAncora: elenco.width > 0 && document.querySelectorAll('#pc-gruppi a.segn-riga').length === 6,
          selezionata: document.querySelector('#pc-gruppi a[aria-current="true"] .segn-titolo').textContent.trim(),
          barraDentro: Boolean(barra) && barra.closest('#pc-scheda') !== null,
          barraPosizione: getComputedStyle(barra).position,
          bottoni: [...barra.querySelectorAll('.btn')].map(x => x.textContent.trim().replace(/\s+/g, ' ')),
          tornaASinistra: barra.querySelector('#torna-cantiere').getBoundingClientRect().left < barra.querySelector('#passa').getBoundingClientRect().left,
          bassoBarra: Math.round(barra.getBoundingClientRect().bottom),
          altezzaFinestra: window.innerHeight,
          affiancati: contesto.right <= lavorazione.left + 1 && Math.abs(contesto.top - lavorazione.top) < 4,
          larghContesto: Math.round(contesto.width),
          larghLavorazione: Math.round(lavorazione.width),
          testoMax: Math.round(testo.getBoundingClientRect().width) <= Math.ceil(settantadue),
          piccoli: [...document.querySelectorAll('#pc-scheda .btn, #pc-scheda summary')].filter(x => x.getBoundingClientRect().height > 0 && x.getBoundingClientRect().height < 54).map(x => `${x.id || x.className}:${Math.round(x.getBoundingClientRect().height)}`),
        };
      });
      registro.dice('scheda', scheda);
      registro.controlla('aperta la scheda, l’elenco resta a vista con la riga scelta segnata', scheda.elencoAncora && scheda.selezionata === 'Scarico doccia lento', scheda.selezionata);
      registro.controlla('la barra d’azione sta dentro la scheda, non fissa sulla finestra', scheda.barraDentro && scheda.barraPosizione === 'sticky', scheda.barraPosizione);
      registro.controlla('«Torna a …» a sinistra, poi «Passa» e «Risolto, chiudi»',
        scheda.tornaASinistra && /^Torna a MNG/.test(scheda.bottoni[0]) && scheda.bottoni[1] === 'Passa' && scheda.bottoni[2] === 'Risolto, chiudi', scheda.bottoni.join(' | '));
      registro.controlla('la barra è in fondo allo spazio visibile', scheda.bassoBarra <= scheda.altezzaFinestra, `${scheda.bassoBarra}/${scheda.altezzaFinestra}`);
      registro.controlla('a 1920 contesto e lavorazione sono affiancati (32–46 ch e 38–64 ch)', scheda.affiancati, `${scheda.larghContesto} + ${scheda.larghLavorazione}`);
      registro.controlla('la riga di testo non supera 72 caratteri', scheda.testoMax);
      registro.controlla('tutti i pulsanti e le tendine della scheda alti almeno 54 a vista (+1 px di tocco sopra e sotto, come sul telefono: 56 di zona)', scheda.piccoli.length === 0, scheda.piccoli.join(', '));
      registro.controlla('nella scheda non c’è «Torna alle segnalazioni»: l’elenco è già lì',
        (await p.$$('#pc-scheda a[href="#/segnalazioni"]')).length === 0);

      // Filtri
      await p.selectOption('#pc-f-commessa', 'MAR');
      await p.waitForTimeout(250);
      let righe = await p.$$eval('#pc-gruppi a.segn-riga .segn-titolo', e => e.map(x => x.textContent.trim()));
      registro.controlla('filtro cantiere MAR: 2 righe aperte', righe.length === 2, righe.join(' | '));
      await p.selectOption('#pc-f-stato', 'Chiusa');
      await p.waitForTimeout(250);
      righe = await p.$$eval('#pc-gruppi a.segn-riga .segn-titolo', e => e.map(x => x.textContent.trim()));
      registro.controlla('stato «chiuse»: solo «Già chiusa», con la pillola «chiusa»',
        righe.length === 1 && righe[0] === 'Già chiusa' && (await p.textContent('#pc-gruppi .segn-attesa')).trim() === 'chiusa', righe.join(' | '));
      await p.selectOption('#pc-f-stato', 'Aperta');
      await p.waitForTimeout(250);
      await p.selectOption('#pc-f-commessa', '');
      await p.waitForTimeout(250);
      await p.click('#pc-tocca');
      await p.waitForTimeout(250);
      righe = await p.$$eval('#pc-gruppi a.segn-riga .segn-titolo', e => e.map(x => x.textContent.trim()));
      registro.controlla('«Tocca a te» filtra le 5 mie', righe.length === 5 && !righe.includes('Di un altro'), righe.join(' | '));
      registro.controlla('i filtri restano dopo aver aperto una scheda',
        await p.evaluate(() => document.querySelector('#pc-tocca').getAttribute('aria-pressed')) === 'true');
      await p.click('#pc-tocca');
      await p.waitForTimeout(250);

      // Torna a [cantiere]
      await p.click('#pc-gruppi a.segn-riga >> text=Scarico doccia lento');
      await p.waitForSelector('#torna-cantiere');
      await p.click('#torna-cantiere');
      await p.waitForFunction(() => location.hash.includes('/cantiere'));
      await p.waitForTimeout(300);
      righe = await p.$$eval('#pc-gruppi .segn-tocca-cantiere', e => e.map(x => x.dataset.commessa));
      registro.controlla('«Torna a MNG» filtra l’elenco su MNG, la scheda si svuota', righe.join(',') === 'MNG' && (await p.$$('#pc-scheda #segn-azioni')).length === 0, righe.join(','));

      // Pannello (pagina ricaricata: i filtri ripartono)
      await p.goto(app.indirizzo + '/index.html#/segnalazioni');
      await p.reload();
      await p.waitForSelector('#nuova');
      await p.click('#nuova');
      await p.waitForSelector('#pc-pannello #commessa');
      await p.waitForTimeout(250);
      const pannello = await p.evaluate(() => {
        const b = document.querySelector('#pc-pannello').getBoundingClientRect();
        return {
          larghezza: Math.round(b.width), aDestra: Math.round(window.innerWidth - b.right), elencoDietro: document.querySelectorAll('#pc-gruppi a.segn-riga').length,
          ombra: getComputedStyle(document.querySelector('#pc-pannello')).boxShadow,
          fuoco: document.activeElement && document.activeElement.id,
        };
      });
      registro.dice('pannello', pannello);
      registro.controlla('pannello largo 560 px, a filo con il bordo destro', pannello.larghezza === 560 && pannello.aDestra === 0, `${pannello.larghezza} / ${pannello.aDestra}`);
      registro.controlla('senza ombra, con l’elenco ancora dietro', pannello.ombra === 'none' && pannello.elencoDietro === 6, pannello.ombra);
      registro.controlla('il fuoco entra nel primo campo', pannello.fuoco === 'commessa', pannello.fuoco);
      // Con il fuoco sul menù (qui è `commessa`) Esc serve al menù: il pannello resta.
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      registro.controlla('Esc con il fuoco su un menù non chiude il pannello (revisione)', (await p.$('#pc-pannello')) !== null);
      // Con qualcosa scritto, Esc fuori dai campi non butta la bozza.
      await p.fill('#titolo', 'Bozza a metà');
      await p.evaluate(() => document.activeElement.blur());
      await p.keyboard.press('Escape');
      await p.waitForTimeout(300);
      registro.controlla('Esc con una bozza scritta non chiude il pannello (revisione)', (await p.$('#pc-pannello')) !== null && (await p.inputValue('#titolo')) === 'Bozza a metà');
      await p.fill('#titolo', '');
      await p.evaluate(() => document.activeElement.blur());
      await p.keyboard.press('Escape');
      const chiusoConEsc = await p.waitForSelector('#pc-pannello', { state: 'detached', timeout: 3000 }).then(() => true, () => false);
      registro.controlla('Esc chiude il pannello', chiusoConEsc);
      if (!chiusoConEsc) await p.goto(app.indirizzo + '/index.html#/segnalazioni');
      await p.click('#nuova');
      await p.waitForSelector('#pc-pannello #commessa');
      await p.click('#pc-pannello #annulla');
      const chiusoConAnnulla = await p.waitForSelector('#pc-pannello', { state: 'detached', timeout: 3000 }).then(() => true, () => false);
      registro.controlla('«Annulla» chiude il pannello', chiusoConAnnulla);

      // Tastiera
      await p.focus('#pc-tocca');
      await p.keyboard.press('Tab');
      const fuoco = await p.evaluate(() => {
        const s = getComputedStyle(document.activeElement);
        return { larghezza: s.outlineWidth, stile: s.outlineStyle, colore: s.outlineColor };
      });
      const bordoAzione = await p.evaluate(() => {
        const sonda = document.createElement('i');
        sonda.style.color = 'var(--app-bordo-azione)';
        document.body.appendChild(sonda);
        const c = getComputedStyle(sonda).color;
        sonda.remove();
        return c;
      });
      registro.controlla('il fuoco da tastiera: contorno 2 px nel colore d’azione', fuoco.larghezza === '2px' && fuoco.stile === 'solid' && fuoco.colore === bordoAzione, JSON.stringify({ fuoco, bordoAzione }));

      // Barra: la voce Segnalazioni è aperta e sotto ci sono i cantieri
      const sotto = await p.$$eval('.barra-sotto .voce-cantiere', vs => vs.map(v => `${v.querySelector('.voce-cantiere-nome').textContent.trim()}: ${v.querySelector('.voce-cantiere-nota').textContent.trim()}`));
      registro.dice('sotto la voce Segnalazioni', sotto);
      registro.controlla('sotto Segnalazioni «Aperte per cantiere»: 3 cantieri, con «N aperte · N toccano a te»',
        sotto.length === 3 && sotto.some(s => /^MNG.*: 3 aperte · 2 toccano a te$/.test(s)), sotto.join(' | '));
      errori.push(...t.errori);
      await t.contesto.close();

      // --- Home senza segnalazioni -------------------------------------------------
      registro.titolo('Home da PC senza niente che tocchi a te: il riquadro «Niente tocca a te» resta (correzione 5 del Designer)');
      const vuota = await apri(browser, app, { larghezza: 1920, altezza: 1080, elenco: [segnalazione('MNG', '7B', 'Di un altro', 3, { toccaA: ALTRO }), segnalazione('MAR', '2A', 'Anche questa di un altro', 1, { toccaA: ALTRO })] });
      chiudi.push(vuota);
      await vuota.pagina.goto(app.indirizzo + '/index.html#/home');
      await vuota.pagina.waitForSelector('#tocca-a-te-vuoto');
      const niente = await vuota.pagina.evaluate(() => {
        const r = document.querySelector('#tocca-a-te-vuoto').getBoundingClientRect();
        const tess = [...document.querySelectorAll('.griglia-moduli .tessera')].map(e => e.getBoundingClientRect());
        const vista = document.querySelector('#vista').getBoundingClientRect();
        const link = document.querySelector('#tocca-a-te-vuoto a');
        const spunta = document.querySelector('#tocca-a-te-vuoto svg');
        return {
          titolo: document.querySelector('#tocca-a-te-vuoto h2').textContent.trim(),
          link: link.textContent.replace(/\s+/g, ' ').trim(), href: link.getAttribute('href'), altezzaLink: Math.round(link.getBoundingClientRect().height),
          spunta: Boolean(spunta) && getComputedStyle(spunta).color,
          colonna: !document.querySelector('.home-pc').classList.contains('senza-tocca'),
          aSinistra: r.right <= tess[0].left,
          altezza: Math.round(r.height), altezzaVista: Math.round(vista.height),
          tocca: document.querySelectorAll('#tocca-a-te').length,
        };
      });
      const okColore = await vuota.pagina.evaluate(() => { const s = document.createElement('i'); s.style.color = 'var(--app-ok)'; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; });
      registro.dice('niente', niente);
      registro.controlla('la colonna c’è e dice «Niente tocca a te», senza banda «Tocca a te»', niente.colonna && niente.titolo === 'Niente tocca a te' && niente.tocca === 0, JSON.stringify(niente));
      registro.controlla('sotto, «2 segnalazioni aperte nei tuoi cantieri» che porta all’elenco, alto almeno 56', niente.link.startsWith('2 segnalazioni aperte nei tuoi cantieri') && niente.href === '#/segnalazioni' && niente.altezzaLink >= 56, niente.link);
      registro.controlla('la spunta è del colore app-ok', niente.spunta === okColore, `${niente.spunta} contro ${okColore}`);
      registro.controlla('il riquadro sta a sinistra delle tessere ed è alto quanto «Tocca a te»', niente.aSinistra && Math.abs(niente.altezza - (niente.altezzaVista - 48)) <= 2, `${niente.altezza} contro ${niente.altezzaVista - 48}`);
      registro.controlla('la voce Segnalazioni non ha numero', (await vuota.pagina.$$('.voce-moduli[data-modulo="segnalazioni"] .voce-numero')).length === 0);
      await vuota.pagina.click('#tocca-a-te-vuoto a');
      await vuota.pagina.waitForSelector('#pc-gruppi');
      registro.controlla('il link porta all’elenco', (await vuota.pagina.evaluate(() => location.hash)) === '#/segnalazioni');
      errori.push(...vuota.errori);
      await vuota.contesto.close();

      // --- Correzioni del Designer (06/12/2026), 1–7 -----------------------------------
      for (const [larghezza, altezza] of [[1536, 864], [1920, 1080], [2560, 1440]]) {
        registro.titolo(`Correzioni del Designer a ${larghezza}×${altezza}`);
        const c = await apri(browser, app, { larghezza, altezza });
        chiudi.push(c);
        const q = c.pagina;
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.waitForSelector('#pc-gruppi');

        // 1. «Tocca a te» come filtro alto 56, allineato a «Nuova segnalazione», acceso col menù «a te»
        const prima = await q.evaluate(() => {
          const t = document.querySelector('#pc-tocca').getBoundingClientRect();
          const n = document.querySelector('#nuova').getBoundingClientRect();
          return { h: Math.round(t.height), dall: Math.abs(t.top - n.top), dalB: Math.abs(t.bottom - n.bottom), premuto: document.querySelector('#pc-tocca').getAttribute('aria-pressed') };
        });
        registro.controlla('1: «Tocca a te» alto 56 e allineato a «Nuova segnalazione» (stesso bordo alto e basso)', prima.h >= 56 && prima.dall <= 1 && prima.dalB <= 1 && prima.premuto === 'false', JSON.stringify(prima));
        const misura = () => q.evaluate(() => {
          const b = document.querySelector('#pc-tocca');
          const s = getComputedStyle(b);
          return { bordo: s.borderTopWidth, fondo: s.backgroundColor, testa: getComputedStyle(document.querySelector('.pc-elenco-testa')).backgroundColor, scheda: (() => { const i = document.createElement('i'); i.style.color = 'var(--app-scheda)'; document.body.appendChild(i); const c = getComputedStyle(i).color; i.remove(); return c; })(), spunta: Boolean(b.querySelector('.pc-tocca-spunta')), testo: b.textContent.trim(), h: Math.round(b.getBoundingClientRect().height) };
        });
        const spento = await misura();
        registro.controlla('1 (ritocco): spento: bordo 1 px, fondo della scheda, niente spunta', spento.bordo === '1px' && spento.fondo === spento.scheda && !spento.spunta && !spento.testo.startsWith('✓'), JSON.stringify(spento));
        await q.click('#pc-tocca');
        await q.waitForTimeout(250);
        const accesoMisure = await misura();
        registro.controlla('1 (ritocco): acceso: bordo 2 px, fondo della scheda diverso da quello della testa, spunta prima del testo, stessa altezza',
          accesoMisure.bordo === '2px' && accesoMisure.fondo === accesoMisure.scheda && accesoMisure.fondo !== accesoMisure.testa && accesoMisure.spunta && accesoMisure.testo.startsWith('✓') && accesoMisure.h === spento.h, JSON.stringify(accesoMisure));
        const acceso = await q.evaluate(() => {
          const b = document.querySelector('#pc-tocca');
          const s = getComputedStyle(b);
          const sel = document.querySelector('#pc-f-tocca');
          const sonda = document.createElement('i'); sonda.style.color = 'var(--app-bordo-azione)'; document.body.appendChild(sonda);
          const azione = getComputedStyle(sonda).color; sonda.remove();
          return { premuto: b.getAttribute('aria-pressed'), bordo: s.borderTopWidth, colore: s.borderTopColor, azione, menu: sel.selectedOptions[0].textContent.trim() };
        });
        registro.controlla('1: acceso: aria-pressed, filo blu da 2 px e il menù dice «A chi tocca: a te»',
          acceso.premuto === 'true' && acceso.bordo === '2px' && acceso.colore === acceso.azione && acceso.menu === 'A chi tocca: a te', JSON.stringify(acceso));
        await q.click('#pc-tocca');
        await q.waitForTimeout(250);

        // 4. scheda vuota
        registro.controlla('4: la scheda vuota dice «Scegli una segnalazione dall’elenco»', (await q.textContent('#pc-scheda h2')).trim() === 'Scegli una segnalazione dall’elenco' || (await q.textContent('#pc-scheda h2')).trim() === "Scegli una segnalazione dall'elenco");

        // 5. barra laterale: nomi dei cantieri su una riga coi puntini, nome intero nel suggerimento
        const cantieri = await q.$$eval('.voce-cantiere', vs => vs.map(v => {
          const n = v.querySelector('.voce-cantiere-nome');
          const riga = parseFloat(getComputedStyle(n).lineHeight) || n.getBoundingClientRect().height;
          return { testo: n.textContent.trim(), titolo: v.getAttribute('title'), righe: Math.round(n.getBoundingClientRect().height / riga), puntini: getComputedStyle(n).textOverflow === 'ellipsis' && getComputedStyle(n).whiteSpace === 'nowrap' };
        }));
        registro.controlla('5: ogni nome di cantiere sta su una riga coi puntini e il nome intero è nel suggerimento',
          cantieri.length === 3 && cantieri.every(x => x.righe === 1 && x.puntini && x.titolo === x.testo), JSON.stringify(cantieri.map(x => [x.righe, x.puntini])));

        // 2. riga aperta: filo blu da 4 px e fondo più deciso
        await q.click('#pc-gruppi a.segn-riga >> text=Scarico doccia lento');
        await q.waitForSelector('#pc-scheda #segn-azioni');
        await q.waitForTimeout(250);
        const riga = await q.evaluate(() => {
          const a = document.querySelector('#pc-gruppi a[aria-current="true"]');
          const filo = getComputedStyle(a, '::before');
          const altra = [...document.querySelectorAll('#pc-gruppi a.segn-riga')].find(x => x !== a);
          const sonda = document.createElement('i'); sonda.style.color = 'var(--app-bordo-azione)'; document.body.appendChild(sonda);
          const azione = getComputedStyle(sonda).color; sonda.remove();
          return { filo: filo.backgroundColor, larghezza: filo.width, azione, fondo: getComputedStyle(a).backgroundColor, fondoAltra: getComputedStyle(altra).backgroundColor };
        });
        registro.controlla('2: la riga aperta ha il filo blu da 4 px e un fondo diverso dalle altre',
          riga.filo === riga.azione && riga.larghezza === '4px' && riga.fondo !== riga.fondoAltra, JSON.stringify(riga));

        // 3. barra d'azione larga quanto il contenuto
        const barra = await q.evaluate(() => {
          const corpo = document.querySelector('.pc-corpo').getBoundingClientRect();
          const bar = document.querySelector('#pc-scheda .barra-comandi').getBoundingClientRect();
          const ultimo = document.querySelector('#chiudi').getBoundingClientRect();
          return { corpoDx: Math.round(corpo.right), barraDx: Math.round(bar.right), pulsanteDx: Math.round(ultimo.right), corpoSx: Math.round(corpo.left), barraSx: Math.round(bar.left) };
        });
        registro.controlla('3: la barra d’azione finisce dove finisce il contenuto (nessun pulsante oltre la colonna)',
          barra.pulsanteDx <= barra.corpoDx + 1 && Math.abs(barra.barraDx - barra.corpoDx) <= 1 && barra.barraSx === barra.corpoSx, JSON.stringify(barra));

        // 6. «Aggiorna l'elenco» dentro lo scorrimento, intero
        await q.setViewportSize({ width: larghezza, height: Math.min(altezza, 700) });
        await q.waitForTimeout(250);
        const scorre = await q.evaluate(() => {
          const pane = document.querySelector('#pc-elenco');
          pane.scrollTop = pane.scrollHeight;
          const p = pane.getBoundingClientRect();
          const b = document.querySelector('#aggiorna').getBoundingClientRect();
          const l = document.querySelector('#segn-lettura').getBoundingClientRect();
          return { scorreve: pane.scrollHeight > pane.clientHeight, paneBasso: Math.round(p.bottom), finestra: window.innerHeight, bottoneBasso: Math.round(b.bottom), bottoneAlto: Math.round(b.top), notaBasso: Math.round(l.bottom) };
        });
        registro.controlla('6: l’elenco scorre dentro la finestra e in fondo «Aggiorna l’elenco» c’è intero, con la nota sopra',
          scorre.scorreve && scorre.paneBasso <= scorre.finestra && scorre.bottoneBasso <= scorre.paneBasso && scorre.notaBasso <= scorre.bottoneAlto, JSON.stringify(scorre));
        await q.setViewportSize({ width: larghezza, height: altezza });

        // 7. pannello: Annulla e Invia fissi in fondo; a 1536 la scheda di mezzo non c'è
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.reload();
        await q.waitForSelector('#nuova');
        await q.click('#nuova');
        await q.waitForSelector('#pc-pannello #commessa');
        await q.waitForTimeout(250);
        const pann = await q.evaluate(() => {
          const p = document.querySelector('#pc-pannello').getBoundingClientRect();
          const inv = document.querySelector('#invia-segnalazione').getBoundingClientRect();
          const ann = document.querySelector('#annulla').getBoundingClientRect();
          const corpo = document.querySelector('#pc-nuova > .scheda');
          return {
            invioBasso: Math.round(inv.bottom), annullaBasso: Math.round(ann.bottom), pannelloBasso: Math.round(p.bottom), finestra: window.innerHeight,
            invioAlto: Math.round(inv.height), annullaAlto: Math.round(ann.height), invioTop: Math.round(inv.top), annullaTop: Math.round(ann.top), invioBottom: Math.round(inv.bottom), corpoScorre: corpo.scrollHeight > corpo.clientHeight,
            scheda: getComputedStyle(document.querySelector('#pc-scheda')).display,
          };
        });
        registro.dice('pannello', pann);
        registro.controlla('7: «Invia» e «Annulla» sono in fondo al pannello, a vista senza scorrere, alti almeno 56',
          pann.invioBasso <= pann.finestra && pann.annullaBasso <= pann.finestra && pann.invioBasso >= pann.pannelloBasso - 24 && pann.invioAlto >= 56, JSON.stringify(pann));
        registro.controlla('7 (ritocco): «Annulla» e «Invia» alti tutti e due 56 e allineati sopra e sotto', pann.invioAlto === 56 && pann.annullaAlto === 56 && pann.invioTop === pann.annullaTop && pann.annullaBasso === pann.invioBasso, JSON.stringify(pann));
        registro.controlla(`7: a ${larghezza} ${larghezza < 1620 ? 'la scheda di mezzo non c’è' : 'la scheda di mezzo c’è'}`, (pann.scheda === 'none') === (larghezza < 1620), pann.scheda);
        await q.click('#invia-segnalazione');
        await q.waitForTimeout(300);
        registro.controlla('7: «Invia» in fondo al pannello fa partire il modulo (senza cantiere dice che manca)',
          (await q.$eval('#errore-nuova', e => !e.classList.contains('nascosto') && /cantiere/i.test(e.textContent))));
        // Notifiche da PC: permesso negato → la frase parla del browser, non del telefono
        const frasePc = await q.evaluate(async () => {
          Object.defineProperty(Notification, 'permission', { configurable: true, get: () => 'denied' });
          const m = await import('/modules/segnalazioni/notifiche.js');
          return m.sezioneNotifiche('Mario Rossi');
        });
        registro.controlla('3 (ritocco): da PC, permesso negato: «impostazioni del browser (lucchetto accanto all’indirizzo, Notifiche)»',
          /impostazioni del browser: riattivale lì [(]lucchetto accanto all(’|&#39;|')indirizzo, Notifiche[)], poi premi di nuovo/.test(frasePc) && !/del telefono/.test(frasePc), frasePc.replace(/[ \n]+/g, ' ').slice(0, 300));
        errori.push(...c.errori);
        await c.contesto.close();
      }

      // --- Bolle e Foto restano a 640, centrate nello spazio che resta ------------
      registro.titolo('Bolle e Foto: colonna di 640 px centrata accanto alla barra');
      const colonna = await apri(browser, app, { larghezza: 1920, altezza: 1080 });
      chiudi.push(colonna);
      for (const rotta of ['#/bolle', '#/foto']) {
        // Si arriva da una pagina larga, nella stessa finestra: la vista deve tornare a colonna.
        await colonna.pagina.goto(app.indirizzo + '/index.html#/segnalazioni');
        await colonna.pagina.waitForSelector('#pc-gruppi');
        await colonna.pagina.goto(app.indirizzo + `/index.html${rotta}`);
        await colonna.pagina.waitForSelector('.vista');
        await colonna.pagina.waitForTimeout(300);
        const m = await colonna.pagina.evaluate(() => {
          const v = document.querySelector('#vista').getBoundingClientRect();
          const barra = document.querySelector('.barra-moduli').getBoundingClientRect();
          return { larghezza: Math.round(v.width), sinistra: Math.round(v.left - barra.right), destra: Math.round(window.innerWidth - v.right) };
        });
        registro.controlla(`${rotta}: colonna di 640 px, centrata a destra della barra`, m.larghezza === 640 && Math.abs(m.sinistra - m.destra) <= 1, JSON.stringify(m));
        registro.controlla(`${rotta}: nessuno scorrimento orizzontale`, (await scorrimentoOrizzontale(colonna.pagina)) <= 0);
      }
      errori.push(...colonna.errori);
      await colonna.contesto.close();

      // --- Il telefono non cambia ---------------------------------------------------
      registro.titolo('Telefono 390 e 360: nessuna barra, Home e Segnalazioni come prima');
      for (const larghezza of [390, 360]) {
        const tel = await apri(browser, app, { larghezza, altezza: 844, telefono: true });
        chiudi.push(tel);
        const q = tel.pagina;
        await q.goto(app.indirizzo + '/index.html#/home');
        await q.waitForSelector('#tocca-a-te');
        const m = await q.evaluate(() => ({
          barra: getComputedStyle(document.querySelector('.barra-moduli')).display,
          pc: Boolean(document.querySelector('.home-pc')),
          altre: Boolean(document.querySelector('.segn-altre')),
          vista: Math.round(document.querySelector('#vista').getBoundingClientRect().width),
          colonne: new Set([...document.querySelectorAll('.griglia-moduli .tessera')].map(e => Math.round(e.getBoundingClientRect().left))).size,
        }));
        registro.controlla(`${larghezza}: barra nascosta, niente Home da PC, «Altre N» c’è, tessere in una colonna`, m.barra === 'none' && !m.pc && m.altre && m.colonne === 1, JSON.stringify(m));
        registro.controlla(`${larghezza}: nessuno scorrimento orizzontale`, (await scorrimentoOrizzontale(q)) <= 0);
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.waitForSelector('#segn-cantieri');
        registro.controlla(`${larghezza}: Segnalazioni a una colonna, col pulsante a tutta larghezza e nessun pannello`,
          (await q.$$('.pc-segn')).length === 0 && (await larghezzaDi(q, '#nuova')) >= larghezza - 40);
        errori.push(...tel.errori);
        await tel.contesto.close();
      }

      // --- Passaggio di soglia a finestra aperta ------------------------------------
      // --- Correzioni dopo la revisione del codice ---------------------------------------
      registro.titolo('Revisione: ascoltatori di Esc, fuoco della barra, Stato fatture, menù, bozze ai 1024 px');
      {
        const r = await apri(browser, app, { larghezza: 1400, altezza: 900 });
        chiudi.push(r);
        const q = r.pagina;
        // Conta gli ascoltatori di keydown aperti sul documento
        await q.addInitScript(() => {});
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.waitForSelector('#nuova');
        await q.evaluate(() => {
          window.__keydown = 0;
          const aggiungi = document.addEventListener.bind(document);
          const togli = document.removeEventListener.bind(document);
          document.addEventListener = (tipo, f, o) => { if (tipo === 'keydown') window.__keydown += 1; return aggiungi(tipo, f, o); };
          document.removeEventListener = (tipo, f, o) => { if (tipo === 'keydown') window.__keydown -= 1; return togli(tipo, f, o); };
        });
        for (let i = 0; i < 3; i++) {
          await q.click('#nuova');
          await q.waitForSelector('#pc-pannello #commessa');
          await q.click('#pc-pannello #annulla');
          await q.waitForSelector('#pc-pannello', { state: 'detached' });
        }
        await q.waitForTimeout(200);
        registro.controlla('Esc: dopo tre entrate e uscite dal pannello non resta nessun ascoltatore', (await q.evaluate(() => window.__keydown)) === 0, String(await q.evaluate(() => window.__keydown)));

        // Il fuoco della barra sopravvive alla navigazione da tastiera
        await q.focus('.voce-moduli[href="#/home"]');
        await q.keyboard.press('Enter');
        await q.waitForSelector('.home-pc');
        await q.waitForTimeout(500);
        const fuocoBarra = await q.evaluate(() => ({ dentro: document.querySelector('#barra-moduli').contains(document.activeElement), href: document.activeElement.getAttribute && document.activeElement.getAttribute('href') }));
        registro.controlla('barra: dopo Invio su «Home» il fuoco resta sulla voce', fuocoBarra.dentro && fuocoBarra.href === '#/home', JSON.stringify(fuocoBarra));

        // Stato fatture compare nella barra appena il dispositivo è abilitato, senza ricaricare
        const senza = await q.$$eval('.voce-moduli', vs => vs.map(v => v.getAttribute('href')));
        await q.evaluate(() => localStorage.setItem('llitalia.statoFatture', JSON.stringify({ abilitato: true, chiesto: true })));
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.waitForSelector('#pc-gruppi');
        await q.waitForTimeout(400);
        const con = await q.$$eval('.voce-moduli', vs => vs.map(v => v.getAttribute('href')));
        registro.controlla('barra: «Stato fatture» compare appena il dispositivo è abilitato, senza ricaricare', !senza.includes('#/stato-fatture') && con.includes('#/stato-fatture'), JSON.stringify({ senza, con }));
        await q.evaluate(() => localStorage.removeItem('llitalia.statoFatture'));

        // Un menù aperto non si chiude per una rilettura dell'elenco
        await q.goto(app.indirizzo + '/index.html#/segnalazioni');
        await q.waitForSelector('#pc-gruppi');
        await q.focus('#pc-f-alloggio');
        await q.evaluate(() => { document.querySelector('#pc-f-alloggio').__vivo = true; });
        // Un passo in errore che si riprova avvisa la vista come ogni cambio della coda.
        await q.evaluate(async autore => {
          const coda = await import('/modules/segnalazioni/coda.js');
          const invio = await import('/modules/segnalazioni/invio.js');
          await coda.accoda({ azione: 'apertura', autore, commessa: 'MNG', titolo: 'Prova', testo: 'Prova', ambito: 'alloggio', piano: '1', unita: 'A' });
          const record = (await coda.elenca())[0];
          record.stato = 'errore';
          await coda.aggiorna(record);
          await invio.riprova(record.id);
        }, IO);
        await q.waitForTimeout(800);
        const menuVivo = await q.evaluate(() => ({ vivo: document.querySelector('#pc-f-alloggio').__vivo === true, fuoco: document.activeElement.id }));
        registro.controlla('menù: una rilettura dell’elenco non ricostruisce il menù che ha il fuoco', menuVivo.vivo && menuVivo.fuoco === 'pc-f-alloggio', JSON.stringify(menuVivo));
        // I testi da PC non parlano di telefono (revisione): notifiche e microfono
        const testi = await q.evaluate(async () => {
          const n = await import('/modules/segnalazioni/notifiche.js');
          const d = await import('/modules/segnalazioni/dettatura.js');
          return [n.fraseDi('negate'), n.fraseDi('attive'), n.fraseDi('non_supportate'), n.fraseDi('iphone_senza_home'), n.fraseDi('iscrizione_rifiutata'), d.fraseMicrofonoNegato()];
        });
        registro.controlla('testi da PC: notifiche e microfono non parlano di telefono, iPhone o Android', testi.every(t => !/telefon|iPhone|Android|schermata Home/i.test(t)), testi.join(' | '));
        const telefoni = await q.evaluate(async () => {
          const n = await import('/modules/segnalazioni/notifiche.js');
          return n.FRASI_NOTIFICHE;
        });
        registro.controlla('testi del telefono: restano quelli di prima', /impostazioni del telefono/.test(telefoni.negate) && /su questo telefono/.test(telefoni.attive) && /iPhone/.test(telefoni.iphone_senza_home));

        // Appena il menù perde il fuoco l'elenco si aggiorna: il passo in coda compare.
        await q.evaluate(() => document.activeElement.blur());
        const comparsa = await q.waitForSelector('#segn-coda', { timeout: 3000 }).then(() => true, () => false);
        registro.controlla('menù: perso il fuoco, l’elenco si aggiorna col passo in coda', comparsa);
        errori.push(...r.errori);
        await r.contesto.close();

        // La bozza non si perde passando i 1024 px
        const b = await apri(browser, app, { larghezza: 1100, altezza: 900 });
        chiudi.push(b);
        const w = b.pagina;
        await w.goto(app.indirizzo + '/index.html#/segnalazioni');
        await w.waitForSelector('#pc-gruppi a.segn-riga');
        await w.click('#pc-tocca'); await w.waitForTimeout(300); await w.click('#pc-gruppi a.segn-riga');
        await w.waitForSelector('#a-testo');
        await w.fill('#a-testo', 'Testo a metà della scheda');
        await w.setViewportSize({ width: 900, height: 900 });
        await w.waitForTimeout(600);
        registro.controlla('bozza: scendendo sotto i 1024 px il testo scritto nella scheda resta', (await w.inputValue('#a-testo').catch(() => '')) === 'Testo a metà della scheda');
        await w.goto(app.indirizzo + '/index.html#/segnalazioni/nuova');
        await w.waitForSelector('#titolo');
        await w.fill('#titolo', 'Titolo a metà');
        await w.setViewportSize({ width: 1300, height: 900 });
        await w.waitForTimeout(600);
        registro.controlla('bozza: allargando la finestra il titolo scritto in «Nuova segnalazione» resta', (await w.inputValue('#titolo').catch(() => '')) === 'Titolo a metà');
        errori.push(...b.errori);
        await b.contesto.close();
      }

      registro.titolo('Allargando la finestra la vista si ridisegna');
      const sposta = await apri(browser, app, { larghezza: 800, altezza: 900 });
      chiudi.push(sposta);
      await sposta.pagina.goto(app.indirizzo + '/index.html#/segnalazioni');
      await sposta.pagina.waitForSelector('#segn-cantieri');
      await sposta.pagina.setViewportSize({ width: 1400, height: 900 });
      await sposta.pagina.waitForSelector('#pc-gruppi');
      registro.controlla('da 800 a 1400 px compare l’elenco da PC', (await sposta.pagina.$$('#segn-cantieri')).length === 0);
      await sposta.pagina.setViewportSize({ width: 800, height: 900 });
      await sposta.pagina.waitForSelector('#segn-cantieri');
      registro.controlla('e tornando a 800 px torna la pagina del telefono', (await sposta.pagina.$$('.pc-segn')).length === 0);
      errori.push(...sposta.errori);
      await sposta.contesto.close();

      registro.controllaConsole(errori);
    } finally {
      for (const t of chiudi) { try { await t.contesto.close(); } catch { /* già chiuso */ } }
    }
  },
};
