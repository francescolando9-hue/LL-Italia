// La 0.54.0 da PC: Home senza tessere dei moduli e Stato fatture a tabella
// (layout B). Passaggio di sviluppo del 06/12/2026 20:15; master grafico,
// capitolo «App di cantiere», blocco «Da PC».
//
// PREVISIONE, scritta prima di girarlo:
//  Home da PC (1536, 1920, 2560; chiaro e scuro):
//   - nessuna tessera e nessun titolo «Moduli»; una colonna sola, centrata
//     (margini uguali a ±2 px), larga non più di 72 ch; dalla 0.63.0 (§11, il
//     riepilogo) da 1600 px due colonne da 72 ch, centrate: «Tocca a te» a
//     sinistra, «Aperte nei tuoi cantieri» a destra, in cima;
//   - con 5 segnalazioni mie: «Tocca a te» con tutte e 5 le righe, alto quanto
//     il suo contenuto (non quanto la finestra); sotto, «Aperte nei tuoi
//     cantieri» con 3 righe — MAR 2 aperte, MNG 3 aperte, SNZ2.1 1 aperta —
//     alte almeno 56, che portano a #/segnalazioni/cantiere?c=…;
//   - il clic su MNG apre l'elenco filtrato su MNG;
//   - senza segnalazioni mie: «Niente tocca a te» con la spunta app-ok, alto
//     meno di 100 px, senza link; sotto «Aperte nei tuoi cantieri» con 2 righe;
//   - senza Segnalazioni configurate: la riga «Scegli un modulo dalla barra a
//     sinistra.», niente riquadri;
//   - telefono 390: le tessere ci sono ancora, «Aperte nei tuoi cantieri» no.
//  Stato fatture da PC (risposte della funzione finte, intercettate):
//   - fascia: «Cantiere: tutti ▾» e «Stato: tutti ▾» alti 56, il campo
//     «Fornitore», «Cerca» pieno; sotto la riga del cantiere principale;
//   - Invio nel campo con 2 lettere: la frase delle 3 lettere, nessuna
//     richiesta; con «Alfa»: una richiesta `cerca` con fornitore Alfa;
//   - 3 righe, «3 fatture» e «Sono le prime 3: restringi la ricerca.», «Le fatture si aprono solo dalla
//     rete dell'ufficio.»; 6 intestazioni più la colonna azione da 186 px;
//     «Data ↓» (aria-sort descending), le altre ↕; righe alte 64;
//     importo allineato a destra, cifre tabellari;
//   - la fattura senza copia non ha niente nella colonna azione; le altre
//     hanno «Apri la fattura» col loro indirizzo, in una pagina nuova;
//   - «Altre»: 4 righe; la riga senza valori dice «—» in Numero, Data,
//     Importo, Stato e Pagata il, e sta in fondo in ogni ordinamento;
//   - Fornitore: Alfa, Beta, Delta, Gamma (↓, ascending); un secondo clic non
//     cambia niente e nessun ↑ (master: solo ↕ e ↓); Importo: 4.180,50 /
//     1.250,00 / -142,80 / —; nessuna richiesta in più per ordinare (2 `cerca`);
//   - righe da 64 (65 col filo), pulsante centrato con ≥ 4 px sopra e sotto,
//     ≥ 8 px fra intestazione e primo pulsante; colonna attiva su app-tenue;
//     nota: una frase ≤ 72 ch, 15 px; «Cantiere: …» largo quanto la voce;
//     un Fornitore lungo resta entro 34 ch;
//   - stringendo a 900 px coi risultati: righe ancora lì, nessuna richiesta;
//   - soglia: 1023 pagina del telefono, 1024 pagina da PC;
//   - Home: la riga «Scegli un modulo» non compare mai mentre il modulo legge;
//   - nessuno scorrimento orizzontale a 1536, 1920, 2560, chiaro e scuro;
//   - telefono 390: la ricerca del telefono (niente tabella).
//
// Dalla 0.65.0 la Home è PER AREE (master DESIGN.md, «Home per aree»): una
// colonna sola, larga 704 px e centrata a ogni larghezza; «Che toccano a te»
// e «Aperte nei tuoi cantieri» nella scheda «Segnalazioni», tre righe per
// parte e poi «Altre N segnalazioni»; «Niente tocca a te» solo se nessuna area
// ha niente; al telefono le stesse aree sopra le tessere.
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

// Fatture inventate, nell'ordine in cui le manda la funzione (data, la più recente prima).
const URL_FATTURA = n => `https://esempio.invalid/fatture/prova-${n}.pdf`;
const PRIMA_PAGINA = [
  { fornitore: 'Alfa Laterizi Srl', numero: '156/A', data: '2026-11-18', commessa: 'MNG', commesse: 'MNG', totale: 4180.5, stato: 'Pagata', pagataIl: '2026-11-30', scadenza: '', fattura: URL_FATTURA(156) },
  { fornitore: 'Beta Impianti Srl', numero: '9/A', data: '2026-11-14', commessa: 'MNG', commesse: 'MNG', totale: -142.8, stato: 'Scaduta', pagataIl: '', scadenza: '', fattura: '' },
  { fornitore: 'Gamma Serramenti Snc', numero: '12/B', data: '2026-11-10', commessa: 'MNG', commesse: 'MNG', totale: 1250, stato: 'Da pagare', pagataIl: '', scadenza: '', fattura: URL_FATTURA(12) },
];
const SECONDA_PAGINA = [
  { fornitore: 'Delta Noleggi Spa', numero: '', data: '', commessa: 'MNG', commesse: 'MNG', totale: null, stato: '', pagataIl: '', scadenza: '', fattura: URL_FATTURA(7) },
];
const STATI = ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata', 'Fuori da Matrix', 'Chiedere a Contabilità', 'Nota di credito'];

async function apri(browser, app, { larghezza, altezza, tema = 'chiaro', elenco = ELENCO(), telefono = false, segnalazioni = true, fatture = false }) {
  const opzioni = telefono ? { viewport: { width: larghezza, height: altezza } }
    : { viewport: { width: larghezza, height: altezza }, isMobile: false, hasTouch: false };
  const t = await nuovoTelefono(browser, opzioni);
  t.richieste = [];
  if (fatture) {
    // La funzione dello Stato fatture, finta: risponde a `stato` e a `cerca`.
    // Solo l'indirizzo della funzione: `**/stato-fatture**` prenderebbe anche i
    // file del modulo (/modules/stato-fatture/…).
    await t.contesto.route(u => u.port === '18999' && u.pathname === '/stato-fatture', async rotta => {
      const corpo = JSON.parse(rotta.request().postData() || '{}');
      t.richieste.push({ azione: corpo.azione, parametri: corpo.parametri });
      let risposta = { esito: 'inatteso' };
      if (corpo.azione === 'stato') risposta = { esito: 'ok', abilitato: true, amministratore: false, partizione: 'abilitati', nome: IO, codice: '', stati: STATI };
      if (corpo.azione === 'cerca') {
        risposta = corpo.parametri && corpo.parametri.continua
          ? { esito: 'ok', righe: SECONDA_PAGINA, continua: '', nota: 'Lista di prova.', aggiornata: '02/12/2026 21:00' }
          : { esito: 'ok', righe: PRIMA_PAGINA, continua: 'Paged=TRUE&p_ID=3', nota: 'Lista di prova.', aggiornata: '02/12/2026 21:00' };
      }
      await rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(risposta) });
    });
    // L'elenco delle Segnalazioni, riletto all'avvio: vuoto e senza errori.
    // Dalla 0.57.0 l'avvio chiede anche chi è il dispositivo: qui non è registrato.
    await t.contesto.route(u => u.port === '18999' && u.pathname === '/accesso', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', registrato: false, abilitato: true, amministra: false, persona: null, moduli: [], ruoli: [], statoFatture: true, soloRegistrati: false }) }));
    await t.contesto.route(u => u.port === '18999' && u.pathname === '/segnalazioni-elenco', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', modalita: 'elenco', segnalazioni: elenco }) }));
  } else {
    await t.contesto.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false });
    });
  }
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(async ({ io, elenco: e, tema: th, segn, fatt }) => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: io }));
    if (segn) {
      // Con la funzione finta un porto che Chromium non blocca (il 9 lo blocca
      // prima che Playwright possa intercettare); senza, il 9 va bene: è spento.
      const base = fatt ? 'http://127.0.0.1:18999' : 'http://127.0.0.1:9';
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify({
        endpoint: `${base}/segnalazioni-ricevitore`, endpointElenco: `${base}/segnalazioni-elenco`, token: 'PROVA',
      }));
      localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: e }));
    }
    localStorage.setItem('llitalia.tema', th === 'scuro' ? 'scuro' : 'chiaro');
    if (fatt) {
      localStorage.setItem('llitalia.statoFatture', JSON.stringify({ chiesto: true, abilitato: true }));
      // La chiave del telefono, creata come la crea «Chiedi l'accesso».
      const { chiaveTelefono } = await import('/core/chiave-telefono.js');
      await chiaveTelefono({ crea: true });
    }
  }, { io: IO, elenco, tema, segn: segnalazioni, fatt: fatture });
  await t.pagina.reload();
  return t;
}

const scorrimentoOrizzontale = pagina => pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const coloreDi = (pagina, gettone) => pagina.evaluate(g => { const s = document.createElement('i'); s.style.color = `var(${g})`; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; }, gettone);

module.exports = {
  nome: 'Da PC 0.54.0: Home senza tessere, «Aperte nei tuoi cantieri», Stato fatture a tabella',

  async esegui({ browser, app, registro }) {
    const errori = [];
    const chiudi = [];
    try {
      // --- Home da PC con «Tocca a te» -------------------------------------------------
      for (const [larghezza, altezza] of [[1536, 864], [1920, 1080], [2560, 1440]]) {
        for (const tema of ['chiaro', 'scuro']) {
          registro.titolo(`Home da PC ${larghezza}×${altezza}, ${tema}, con «Tocca a te»`);
          const t = await apri(browser, app, { larghezza, altezza, tema });
          chiudi.push(t);
          const p = t.pagina;
          // Dal primo istante (prima che il modulo abbia letto) la riga
          // «Scegli un modulo» non deve mai vedersi (revisore, 0.54.0).
          await t.contesto.addInitScript(() => {
            window.__vistaRiga = false;
            document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
              const r = document.querySelector('#home-pc-vuota');
              if (r && getComputedStyle(r).display !== 'none') window.__vistaRiga = true;
            }).observe(document.body, { childList: true, subtree: true, attributes: true }));
          });
          await p.goto(app.indirizzo + '/index.html#/home');
          await p.reload();
          await p.waitForSelector('#tocca-a-te');
          registro.controlla('la riga «Scegli un modulo» non compare mai, nemmeno mentre il modulo legge', await p.evaluate(() => window.__vistaRiga === false));
          await p.waitForSelector('#aperte-nei-cantieri');
          const m = await p.evaluate(() => {
            // Dalla 0.65.0 una colonna sola, larga 704 px, centrata.
            const home = document.querySelector('.home-aree');
            const due = false;
            const col = home.querySelector('.area-scheda:not([hidden])').getBoundingClientRect(); // dalla 0.77.0 il contenitore è a due colonne: si misura la scheda
            const fuori = col;
            const destra = col;
            const vista = document.querySelector('#vista').getBoundingClientRect();
            const sonda = document.createElement('div');
            sonda.style.width = '72ch';
            document.querySelector('.home-aree').appendChild(sonda);
            const settantadue = sonda.getBoundingClientRect().width;
            sonda.remove();
            const tocca = document.querySelector('#tocca-a-te');
            const contenuto = [...tocca.children].reduce((s, e) => s + e.getBoundingClientRect().height, 0);
            const aperte = [...document.querySelectorAll('#aperte-nei-cantieri a.segn-aperte-riga')].map(a => ({
              nome: a.querySelector('.segn-aperte-nome').textContent.trim(), numero: a.querySelector('.segn-aperte-numero').textContent.trim(),
              href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height),
            }));
            return {
              tessere: document.querySelectorAll('#vista .tessera, #vista .griglia-moduli').length,
              titoloModuli: [...document.querySelectorAll('#vista h2')].some(h => h.textContent.trim() === 'Moduli'),
              larghezza: Math.round(col.width), settantadue: Math.ceil(settantadue),
              due, larghezzaDestra: Math.round(destra.width),
              margini: [Math.round(fuori.left - vista.left), Math.round(vista.right - fuori.right)],
              righe: tocca.querySelectorAll('a.segn-riga').length,
              altre: tocca.querySelector('.rie-altri') ? tocca.querySelector('.rie-altri').textContent.replace(/\s+/g, ' ').trim() : '',
              stessaScheda: tocca.closest('.area-scheda') === document.querySelector('#aperte-nei-cantieri').closest('.area-scheda') && tocca.closest('.area-scheda').dataset.area === 'segnalazioni',
              altezzaTocca: Math.round(tocca.getBoundingClientRect().height), contenuto: Math.round(contenuto),
              sottoTocca: document.querySelector('#aperte-nei-cantieri').getBoundingClientRect().top >= tocca.getBoundingClientRect().bottom,
              aDestra: document.querySelector('#aperte-nei-cantieri').getBoundingClientRect().left >= tocca.getBoundingClientRect().right
                && Math.abs(document.querySelector('#aperte-nei-cantieri').getBoundingClientRect().top - tocca.getBoundingClientRect().top) <= 2,
              aperte,
              vuota: getComputedStyle(document.querySelector('#home-pc-vuota')).display,
            };
          });
          registro.dice('home', m);
          registro.controlla('nessuna tessera e nessun titolo «Moduli»', m.tessere === 0 && !m.titoloModuli);
          registro.controlla('una colonna larga 704 px, centrata', Math.abs(m.larghezza - 704) <= 2 && Math.abs(m.margini[0] - m.margini[1]) <= 2,
            `${m.larghezza} px, margini ${m.margini}`);
          registro.controlla('«Che toccano a te»: 3 righe su 5 e «Altre 2 segnalazioni», alto quanto il contenuto', m.righe === 3 && /^Altre 2 segnalazioni\s*›$/.test(m.altre) && Math.abs(m.altezzaTocca - m.contenuto) <= 3, `${m.righe} «${m.altre}» ${m.altezzaTocca} contro ${m.contenuto}`);
          registro.controlla('«Aperte nei tuoi cantieri» sta sotto, nella stessa scheda «Segnalazioni»', m.sottoTocca && m.stessaScheda);
          const atteso = 'MAR - Caselle Torinese:2 aperte|MNG - via Monginevro 181:3 aperte|SNZ2.1 - via Eva Mameli Calvino 7:1 aperta';
          const letto = m.aperte.map(a => `${a.nome}:${a.numero}`).join('|');
          registro.controlla('«Aperte nei tuoi cantieri»: MAR 2, MNG 3, SNZ2.1 1', /^MAR[^:]*:2 aperte\|MNG[^:]*:3 aperte\|SNZ2\.1[^:]*:1 aperta$/.test(letto), `${letto} (atteso del tipo ${atteso})`);
          registro.controlla('ogni riga alta almeno 56 e porta all’elenco filtrato sul cantiere', m.aperte.every(a => a.h >= 56) && m.aperte.map(a => a.href).join(',') === '#/segnalazioni/cantiere?c=MAR,#/segnalazioni/cantiere?c=MNG,#/segnalazioni/cantiere?c=SNZ2.1', m.aperte.map(a => `${a.h}:${a.href}`).join(','));
          registro.controlla('la riga «Scegli un modulo» non si vede', m.vuota === 'none');
          registro.controlla('nessuno scorrimento orizzontale', (await scorrimentoOrizzontale(p)) <= 0);
          if (larghezza === 1920 && tema === 'chiaro') {
            await p.click('#aperte-nei-cantieri a[data-commessa="MNG"]');
            await p.waitForSelector('#pc-gruppi');
            await p.waitForTimeout(300);
            const gruppi = await p.$$eval('#pc-gruppi .segn-tocca-cantiere', e => e.map(x => x.dataset.commessa));
            registro.controlla('il clic su MNG apre l’elenco filtrato su MNG', gruppi.join(',') === 'MNG' && (await p.evaluate(() => location.hash)) === '#/segnalazioni/cantiere?c=MNG', gruppi.join(','));
          }
          errori.push(...t.errori);
          await t.contesto.close();
        }
      }

      // --- Home da PC senza niente che tocchi a te ---------------------------------------
      registro.titolo('Home da PC: niente che tocchi a te, ma aperte nei tuoi cantieri');
      {
        const t = await apri(browser, app, { larghezza: 1920, altezza: 1080, elenco: [segnalazione('MNG', '7B', 'Di un altro', 3, { toccaA: ALTRO }), segnalazione('MAR', '2A', 'Anche questa di un altro', 1, { toccaA: ALTRO })] });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('#aperte-nei-cantieri');
        await t.pagina.waitForTimeout(600);
        const a = await t.pagina.evaluate(() => ({
          niente: document.querySelectorAll('#tocca-a-te-vuoto').length, tocca: document.querySelectorAll('#tocca-a-te').length,
          aperte: [...document.querySelectorAll('#aperte-nei-cantieri a.segn-aperte-riga')].map(x => x.dataset.commessa).join(','),
          riassunto: document.querySelector('.area-scheda[data-area="segnalazioni"] .area-riassunto').textContent.trim(),
        }));
        registro.controlla('la scheda «Segnalazioni» con «Aperte nei tuoi cantieri» (MAR, MNG); niente «Niente tocca a te»: un\'area ha qualcosa',
          a.niente === 0 && a.tocca === 0 && a.aperte === 'MAR,MNG' && a.riassunto === '2 aperte nei tuoi cantieri', JSON.stringify(a));
        errori.push(...t.errori);
        await t.contesto.close();
      }
      registro.titolo('Home da PC senza niente: «Niente tocca a te»');
      {
        const t = await apri(browser, app, { larghezza: 1920, altezza: 1080, elenco: [] });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('#tocca-a-te-vuoto');
        const n = await t.pagina.evaluate(() => {
          const r = document.querySelector('#tocca-a-te-vuoto');
          return {
            titolo: r.querySelector('h2').textContent.trim(), altezza: Math.round(r.getBoundingClientRect().height),
            link: r.querySelectorAll('a').length, spunta: getComputedStyle(r.querySelector('svg')).color,
            tocca: document.querySelectorAll('#tocca-a-te').length,
            aperte: [...document.querySelectorAll('#aperte-nei-cantieri a.segn-aperte-riga')].map(a => a.dataset.commessa).join(','),
          };
        });
        registro.dice('niente', n);
        registro.controlla('«Niente tocca a te», senza «Tocca a te» e senza link', n.titolo === 'Niente tocca a te' && n.tocca === 0 && n.link === 0, JSON.stringify(n));
        registro.controlla('il riquadro è piccolo: alto quanto il contenuto (meno di 100 px)', n.altezza < 100, String(n.altezza));
        registro.controlla('la spunta è del colore app-ok', n.spunta === (await coloreDi(t.pagina, '--app-ok')), n.spunta);
        registro.controlla('nessuna scheda d\'area accesa', n.aperte === '' && (await t.pagina.$$('.area-scheda:not([hidden])')).length === 0, n.aperte);
        errori.push(...t.errori);
        await t.contesto.close();
      }

      registro.titolo('Home da PC senza Segnalazioni configurate');
      {
        const t = await apri(browser, app, { larghezza: 1920, altezza: 1080, segnalazioni: false });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('.home-aree');
        await t.pagina.waitForTimeout(400);
        const v = await t.pagina.evaluate(() => ({
          riga: getComputedStyle(document.querySelector('#home-pc-vuota')).display, testo: document.querySelector('#home-pc-vuota').textContent.trim(),
          riquadri: document.querySelectorAll('.home-aree .in-cima > section, .area-scheda:not([hidden])').length, tessere: document.querySelectorAll('#vista .tessera').length,
        }));
        registro.controlla('la riga «Scegli un modulo dalla barra a sinistra.», nessun riquadro e nessuna tessera', v.riga !== 'none' && v.testo === 'Scegli un modulo dalla barra a sinistra.' && v.riquadri === 0 && v.tessere === 0, JSON.stringify(v));
        errori.push(...t.errori);
        await t.contesto.close();
      }

      // Dalla 0.66.5 (Francesco, 15/12/2026) al telefono «Solo i moduli, a tessere».
      registro.titolo('Telefono 390: solo le tessere, nessuna scheda d\'area');
      {
        const t = await apri(browser, app, { larghezza: 390, altezza: 844, telefono: true });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/home');
        await t.pagina.waitForSelector('.griglia-moduli');
        await t.pagina.waitForTimeout(800);
        const v = await t.pagina.evaluate(() => ({ tessere: document.querySelectorAll('.griglia-moduli .tessera').length, aree: document.querySelectorAll('.home-aree, .area-scheda, #aperte-nei-cantieri, #tocca-a-te, #tocca-a-te-vuoto').length }));
        registro.controlla('390: le tessere ci sono, e nessuna scheda d\'area né riquadro sopra', v.tessere >= 3 && v.aree === 0, JSON.stringify(v));
        errori.push(...t.errori);
        await t.contesto.close();
      }

      // --- Stato fatture da PC ----------------------------------------------------------
      registro.titolo('Stato fatture da PC, 1920: fascia, Invio, tabella, ordinamento, «—», niente pulsante senza copia');
      {
        const t = await apri(browser, app, { larghezza: 1920, altezza: 1080, fatture: true });
        chiudi.push(t);
        const p = t.pagina;
        await p.goto(app.indirizzo + '/index.html#/stato-fatture');
        await p.waitForSelector('#sf-modulo .sf-pc-fila', { timeout: 15000 })
          .catch(async e => { registro.dice('a video', await p.innerText('#vista')); registro.dice('richieste', t.richieste); registro.dice('console', t.errori); throw e; });
        const fascia = await p.evaluate(() => ({
          chip: [...document.querySelectorAll('.sf-pc-chip')].map(c => ({ testo: c.querySelector('select').selectedOptions[0].textContent.trim(), segno: c.querySelector('.sf-pc-giu').textContent.trim(), h: Math.round(c.querySelector('select').getBoundingClientRect().height) })),
          fornitore: document.querySelector('#sf-fornitore').getAttribute('placeholder'),
          cerca: document.querySelector('#sf-cerca').classList.contains('btn-primario') && Math.round(document.querySelector('#sf-cerca').getBoundingClientRect().height),
          nota: Boolean(document.querySelector('#sf-principale:not(.nascosto)')),
          tabella: Boolean(document.querySelector('#sf-risultati:not(.nascosto)')),
        }));
        registro.dice('fascia', fascia);
        registro.controlla('«Cantiere: tutti ▾» e «Stato: tutti ▾», alti 56', fascia.chip.length === 2 && fascia.chip[0].testo === 'Cantiere: tutti' && fascia.chip[1].testo === 'Stato: tutti' && fascia.chip.every(c => c.segno === '▾' && c.h >= 56), JSON.stringify(fascia.chip));
        registro.controlla('il campo «Fornitore» e «Cerca» pieno blu alto 56', /^Fornitore/.test(fascia.fornitore) && fascia.cerca >= 56);
        // Dalla 0.83.0 la frase sul cantiere principale sta sopra i risultati, solo quando la ricerca ha guardato lì (collaudo 175).
        registro.controlla('nessun risultato prima di cercare, e niente frase sul cantiere principale', !fascia.nota && !fascia.tabella);
        // 0.58.1: il menù «Stato» ha sei scelte, in quest'ordine (Francesco,
        // 08/12/2026, «Quattro più note credito»). La funzione finta manda
        // ancora 8 valori, come un server non aggiornato: l'app mostra le sue
        // scelte e basta, e «Scaduta, autorizzata» sta dentro «Scaduta».
        const menuPc = await p.$$eval('#sf-stato option', o => o.map(x => [x.value, x.textContent.trim()]));
        registro.dice('menù Stato da PC', JSON.stringify(menuPc));
        registro.controlla('0.58.1 PC: il menù Stato ha le 6 scelte nell’ordine (tutti, Da pagare, Autorizzata, Scaduta, Pagata, Nota di credito)', JSON.stringify(menuPc) === JSON.stringify([
          ['', 'Stato: tutti'], ['Da pagare', 'Stato: Da pagare'], ['Autorizzata, ancora da pagare', 'Stato: Autorizzata, ancora da pagare'],
          ['Scaduta', 'Stato: Scaduta'], ['Pagata', 'Stato: Pagata'], ['Nota di credito', 'Stato: Nota di credito'],
        ]), JSON.stringify(menuPc));
        // Dalla 0.58.0 il fornitore si trova da qualsiasi pezzo del nome: il
        // testo d'esempio non dice più «le prime lettere» (Responsabile, 08/12/2026).
        const esempioPc = await p.getAttribute('#sf-fornitore', 'placeholder');
        registro.controlla('0.58.1 PC: il campo Fornitore dice «Fornitore: almeno 3 lettere del nome»', esempioPc === 'Fornitore: almeno 3 lettere del nome', esempioPc);

        await p.fill('#sf-fornitore', 'Al');
        await p.press('#sf-fornitore', 'Enter');
        await p.waitForTimeout(300);
        registro.controlla('Invio con 2 lettere: la frase delle 3 lettere, nessuna richiesta', /almeno 3 lettere/.test(await p.textContent('#sf-esito')) && t.richieste.filter(r => r.azione === 'cerca').length === 0);
        await p.fill('#sf-fornitore', 'Alfa');
        await p.press('#sf-fornitore', 'Enter');
        await p.waitForSelector('#sf-elenco tr', { timeout: 10000 });
        const cerche = t.richieste.filter(r => r.azione === 'cerca');
        registro.controlla('Invio con «Alfa»: una richiesta `cerca` col fornitore', cerche.length === 1 && cerche[0].parametri.fornitore === 'Alfa', JSON.stringify(cerche));

        const leggi = () => p.evaluate(() => {
          const th = [...document.querySelectorAll('#sf-intestazioni th')];
          return {
            conta: document.querySelector('#sf-conta').textContent.trim(),
            prime: (document.querySelector('#sf-prime:not(.nascosto)') || { textContent: '' }).textContent.trim(),
            ufficio: document.querySelector('#sf-solo-ufficio').textContent.trim(),
            intestazioni: th.map(x => x.textContent.replace(/\s+/g, ' ').trim()),
            sort: th.map(x => x.getAttribute('aria-sort') || ''),
            azione: Math.round(th[6].getBoundingClientRect().width),
            righe: [...document.querySelectorAll('#sf-elenco tr')].map(tr => ({
              celle: [...tr.children].slice(0, 6).map(td => { const k = td.cloneNode(true); k.querySelectorAll('.sf-pc-sotto').forEach(x => x.remove()); return k.textContent.replace(/\s+/g, ' ').trim(); }),
              pulsante: tr.children[6].querySelector('a') ? { testo: tr.children[6].textContent.trim(), href: tr.children[6].querySelector('a').getAttribute('href'), target: tr.children[6].querySelector('a').getAttribute('target'), h: Math.round(tr.children[6].querySelector('a').getBoundingClientRect().height) } : null,
              vuotaAzione: tr.children[6].innerHTML.trim() === '',
              h: Math.round(tr.getBoundingClientRect().height),
            })),
            importo: (() => { const td = document.querySelector('#sf-elenco td.sf-col-totale'); const s = getComputedStyle(td); return { allinea: s.textAlign, cifre: s.fontVariantNumeric }; })(),
          };
        });
        let tab = await leggi();
        registro.dice('tabella', tab);
        registro.controlla('«3 fatture» e sotto «Sono le prime 3: restringi la ricerca.» (SF11), e la riga dell’ufficio', tab.conta === '3 fatture' && tab.prime === 'Sono le prime 3: restringi la ricerca.' &&tab.ufficio === 'Le fatture si aprono solo dalla rete dell\'ufficio.', tab.conta);
        registro.controlla('intestazioni Fornitore ↕, Numero ↕, Data ↓, Importo € ↕ (P10), Stato ↕, Pagata il ↕ e la colonna azione', tab.intestazioni.join('|') === 'Fornitore ↕|Numero ↕|Data ↓|Importo € ↕|Stato ↕|Pagata il ↕|', tab.intestazioni.join('|'));
        registro.controlla('«Data» ordinata (aria-sort descending), le altre no', tab.sort.join(',') === ',,descending,,,,', tab.sort.join(','));
        registro.controlla('colonna azione da 186 px', Math.abs(tab.azione - 186) <= 1, String(tab.azione));
        registro.controlla('righe da 64 (65 col filo), col pulsante e senza', tab.righe.every(r => r.h >= 64 && r.h <= 65), tab.righe.map(r => r.h).join(','));
        // Correzione del Designer (06/12, blocca): almeno 8 px fra due cose da
        // toccare. Ogni «Apri la fattura» ha almeno 4 px sopra e sotto dentro la
        // sua riga (quindi ≥ 8 fra due righe vicine), e fra l'intestazione e il
        // primo pulsante restano almeno 8 px.
        const spazi = await p.evaluate(() => {
          const intest = document.querySelector('#sf-intestazioni .sf-ordina').getBoundingClientRect();
          const pulsanti = [...document.querySelectorAll('#sf-elenco tr')].map(tr => {
            const a = tr.querySelector('.sf-apri'); if (!a) return null;
            const r = tr.getBoundingClientRect(); const b = a.getBoundingClientRect();
            return { sopra: Math.round(b.top - r.top), sotto: Math.round(r.bottom - b.bottom), top: b.top, fondo: b.bottom };
          }).filter(Boolean);
          // Spazio vero fra due pulsanti in righe vicine, misurato da bordo a bordo
          // sulla pagina (si aggiunge in fondo una riga col pulsante sotto la prima,
          // perché nei dati di prova Alfa e Gamma non sono vicine), senza arrotondare.
          const primaRiga = document.querySelector('#sf-elenco tr');
          const copia = primaRiga.cloneNode(true); primaRiga.after(copia);
          const a1 = primaRiga.querySelector('.sf-apri').getBoundingClientRect(); const a2 = copia.querySelector('.sf-apri').getBoundingClientRect();
          const vicine = a2.top - a1.bottom; copia.remove();
          return { pulsanti, vicine, primo: pulsanti.length ? Math.round(pulsanti[0].top - intest.bottom) : null };
        });
        registro.controlla('fra i pulsanti di due righe vicine almeno 8 px (misurati da bordo a bordo)', spazi.vicine >= 8, String(spazi.vicine));
        registro.controlla('ogni «Apri la fattura» ha almeno 4 px sopra e sotto nella riga (8 fra due righe vicine)', spazi.pulsanti.length >= 1 && spazi.pulsanti.every(x => x.sopra >= 4 && x.sotto >= 4), JSON.stringify(spazi.pulsanti));
        registro.controlla('fra l’intestazione e il primo «Apri la fattura» almeno 8 px', spazi.primo !== null && spazi.primo >= 8, String(spazi.primo));
        // Correzione 4: la colonna attiva ha il fondo app-tenue, le altre nessuno.
        const fondi = await p.evaluate(() => {
          const sonda = document.createElement('div'); sonda.style.background = 'var(--app-tenue)'; document.body.appendChild(sonda);
          const tenue = getComputedStyle(sonda).backgroundColor; sonda.remove();
          return { tenue, th: [...document.querySelectorAll('#sf-intestazioni th')].slice(0, 6).map(x => getComputedStyle(x).backgroundColor) };
        });
        registro.controlla('intestazione della colonna attiva (Data) col fondo app-tenue, le altre senza fondo', fondi.th[2] === fondi.tenue && fondi.th.filter((x, i) => i !== 2).every(x => x === 'rgba(0, 0, 0, 0)'), JSON.stringify(fondi));
        // Correzione 3: la nota sotto la tabella, una frase sola, ≤ 72 ch, 15 px, app-testo-2.
        const nota = await p.evaluate(() => {
          const n = document.querySelector('#sf-aggiornata'); const s = getComputedStyle(n);
          const sonda = document.createElement('div'); sonda.style.color = 'var(--app-testo-2)'; document.body.appendChild(sonda);
          const testo2 = getComputedStyle(sonda).color; sonda.remove();
          return { testo: n.textContent.trim(), html: n.innerHTML, corpo: s.fontSize, colore: s.color, testo2 };
        });
        registro.controlla('nota: «Stato dei pagamenti aggiornato il 02/12/2026 alle 21:00.», una riga sola, ≤ 72 caratteri, 15 px in app-testo-2', nota.testo === 'Stato dei pagamenti aggiornato il 02/12/2026 alle 21:00.' && !/<br/i.test(nota.html) && nota.testo.length <= 72 && nota.corpo === '15px' && nota.colore === nota.testo2, JSON.stringify(nota));
        const frasi = await p.evaluate(async () => {
          const m = await import('/modules/stato-fatture/da-pc.js');
          return [m.fraseAggiornata(''), m.fraseAggiornata(null), m.fraseAggiornata('02/12/2026 21:00'), m.fraseAggiornata('ieri sera, più o meno a cena con gli amici del cantiere')];
        });
        registro.controlla('fraseAggiornata: vuota e nulla → «non indicata»; «GG/MM/AAAA HH:MM» → «… alle HH:MM.»; altra forma mostrata com’è, entro 72', frasi[0] === 'Data dell\'aggiornamento non indicata dalla lista.' && frasi[1] === frasi[0] && frasi[2] === 'Stato dei pagamenti aggiornato il 02/12/2026 alle 21:00.' && frasi[3].startsWith('Stato dei pagamenti aggiornato: ieri sera') && frasi.every(f => f.length <= 72), JSON.stringify(frasi));
        const fornitore = await p.evaluate(() => {
          const s = document.createElement('span'); s.style.cssText = 'display:block;width:34ch;font-weight:700';
          document.querySelector('#sf-elenco td.sf-col-fornitore').appendChild(s);
          const tetto = s.getBoundingClientRect().width; s.remove();
          const lungo = document.querySelector('#sf-elenco .sf-fornitore-testo');
          lungo.textContent = 'Fornitore dal nome molto lungo per provare il tetto della colonna Srl';
          const largo = lungo.getBoundingClientRect().width;
          return { tetto: Math.ceil(tetto), largo: Math.round(largo) };
        });
        registro.controlla('Fornitore: un nome lungo resta entro 34 ch e va a capo', fornitore.largo <= fornitore.tetto, JSON.stringify(fornitore));
        registro.controlla('importo centrato (Tabella Centrata Rule, 19/12/2026; prima a destra), cifre tabellari', tab.importo.allinea === 'center' && /tabular-nums/.test(tab.importo.cifre), JSON.stringify(tab.importo));
        const beta = tab.righe.find(r => r.celle[0] === 'Beta Impianti Srl');
        const alfa = tab.righe.find(r => r.celle[0] === 'Alfa Laterizi Srl');
        registro.controlla('la fattura senza copia leggibile non ha niente nella colonna azione', beta && beta.pulsante === null && beta.vuotaAzione);
        registro.controlla('«Apri la fattura» apre l’indirizzo della colonna Fattura in una pagina nuova, alto 56', alfa && alfa.pulsante && alfa.pulsante.testo === 'Apri la fattura' && alfa.pulsante.href === 'https://esempio.invalid/fatture/prova-156.pdf' && alfa.pulsante.target === '_blank' && alfa.pulsante.h >= 56, JSON.stringify(alfa && alfa.pulsante));
        registro.controlla('Alfa: 18/11/2026, 4.180,50 (colonna «Importo €», P10), Pagata, pagata il 30/11/2026', alfa && alfa.celle.join('|') === 'Alfa Laterizi Srl|156/A|18/11/2026|4.180,50|Pagata|30/11/2026', alfa && alfa.celle.join('|'));

        await p.click('#sf-altre');
        await p.waitForFunction(() => document.querySelectorAll('#sf-elenco tr').length === 4);
        tab = await leggi();
        const delta = tab.righe[3];
        registro.controlla('«Altre»: 4 righe, «4 fatture», senza «Altre»', tab.righe.length === 4 && tab.conta === '4 fatture' && (await p.$$('#sf-altre')).length === 0, tab.conta);
        registro.controlla('la riga senza valori dice «—» in Numero, Data, Importo, Stato, Pagata il, e sta in fondo', delta.celle.join('|') === 'Delta Noleggi Spa|—|—|—|—|—', delta.celle.join('|'));

        const ordina = async colonna => { await p.click(`.sf-ordina[data-colonna="${colonna}"]`); await p.waitForTimeout(150); return leggi(); };
        tab = await ordina('fornitore');
        registro.controlla('Fornitore: Alfa, Beta, Delta, Gamma; «Fornitore ↓», ascending', tab.righe.map(r => r.celle[0].split(' ')[0]).join(',') === 'Alfa,Beta,Delta,Gamma' && tab.intestazioni[0] === 'Fornitore ↓' && tab.sort[0] === 'ascending' && tab.intestazioni[2] === 'Data ↕', `${tab.righe.map(r => r.celle[0]).join(',')} ${tab.intestazioni.join('|')}`);
        registro.controlla('il fuoco resta sull’intestazione cliccata', await p.evaluate(() => document.activeElement && document.activeElement.dataset.colonna) === 'fornitore');
        tab = await ordina('fornitore');
        registro.controlla('un secondo clic sulla colonna ordinata non cambia niente (master: solo ↕ e ↓)', tab.righe.map(r => r.celle[0].split(' ')[0]).join(',') === 'Alfa,Beta,Delta,Gamma' && tab.intestazioni[0] === 'Fornitore ↓' && !tab.intestazioni.some(x => x.includes('↑')), tab.intestazioni.join('|'));
        tab = await ordina('totale');
        registro.controlla('Importo: 4.180,50 / 1.250,00 / -142,80 / — senza «€» nelle celle (P10), vuoto in fondo, «Importo € ↓» descending', tab.righe.map(r => r.celle[3]).join(' / ') === '4.180,50 / 1.250,00 / -142,80 / —' && tab.sort[3] === 'descending', tab.righe.map(r => r.celle[3]).join(' / '));
        tab = await ordina('pagataIl');
        registro.controlla('Pagata il: Alfa in testa, le altre senza data dopo nell’ordine d’arrivo', tab.righe[0].celle[0] === 'Alfa Laterizi Srl' && tab.righe.slice(1).every(r => r.celle[5] === '—'), tab.righe.map(r => r.celle[5]).join(','));
        tab = await ordina('data');
        registro.controlla('Data: di nuovo l’ordine della funzione (Alfa, Beta, Gamma, Delta)', tab.righe.map(r => r.celle[0].split(' ')[0]).join(',') === 'Alfa,Beta,Gamma,Delta', tab.righe.map(r => r.celle[0]).join(','));
        registro.controlla('ordinare non fa richieste: 2 `cerca` in tutto', t.richieste.filter(r => r.azione === 'cerca').length === 2, String(t.richieste.filter(r => r.azione === 'cerca').length));

        // Correzione 2: l'etichetta del cantiere si allarga fino al testo intero,
        // al massimo 40 ch; con «tutti» è più stretta (non fissa).
        const chip = await p.evaluate(() => {
          const sel = document.querySelector('#sf-cantiere');
          const misura = testo => {
            const s = document.createElement('span'); const st = getComputedStyle(sel);
            s.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${st.font};font-weight:${st.fontWeight}`;
            s.textContent = testo; document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w;
          };
          const s40 = document.createElement('span'); s40.style.cssText = `position:absolute;visibility:hidden;width:40ch;font:${getComputedStyle(sel).font}`;
          document.body.appendChild(s40); const quaranta = s40.getBoundingClientRect().width; s40.remove();
          // Spazio per il testo = larghezza meno imbottitura (16 + 40) e bordo (2 + 2).
          const st = getComputedStyle(sel);
          const fuori = parseFloat(st.paddingLeft) + parseFloat(st.paddingRight) + parseFloat(st.borderLeftWidth) + parseFloat(st.borderRightWidth);
          const prova = valore => { sel.value = valore; const w = sel.getBoundingClientRect().width; return { w: Math.round(w), spazio: Math.round(w - fuori) }; };
          const tutti = prova('');
          const voci = [...sel.options].filter(o => o.value);
          // Una voce che sta sotto i 40 ch (deve leggersi intera) e la più lunga (tocca il tetto).
          const corta = voci.find(o => misura(o.textContent) < quaranta - 20);
          const lunga = voci.reduce((a, o) => (o.textContent.length > a.textContent.length ? o : a));
          const c = { ...prova(corta.value), testo: Math.round(misura(corta.textContent)), voce: corta.textContent };
          const l = { ...prova(lunga.value), testo: Math.round(misura(lunga.textContent)), voce: lunga.textContent };
          sel.value = '';
          return { fuori, quaranta: Math.round(quaranta), tutti, corta: c, lunga: l };
        });
        registro.controlla('«Cantiere: …» largo quanto la voce scelta: più stretto con «tutti», una voce sotto i 40 ch si legge intera, la più lunga si ferma al tetto dei 40 ch', chip.tutti.w < chip.corta.w && chip.corta.spazio >= chip.corta.testo && chip.lunga.spazio <= chip.quaranta + 1 && chip.lunga.spazio >= Math.min(chip.lunga.testo, chip.quaranta) - 1, JSON.stringify(chip));

        // La finestra si stringe sotto i 1024 coi risultati aperti: niente ridisegno,
        // niente richieste, le righe restano (revisore, 0.54.0).
        const prima = t.richieste.length;
        await p.setViewportSize({ width: 900, height: 1080 });
        await p.waitForTimeout(600);
        const stretta = await p.evaluate(() => ({ righe: document.querySelectorAll('#sf-elenco tr').length, orizz: document.documentElement.scrollWidth - window.innerWidth }));
        registro.controlla('stringendo a 900 px coi risultati: 4 righe ancora lì, nessuna richiesta, nessuno scorrimento della pagina', stretta.righe === 4 && t.richieste.length === prima && stretta.orizz <= 0, JSON.stringify({ ...stretta, richieste: t.richieste.length - prima }));
        errori.push(...t.errori);
        await t.contesto.close();
      }

      for (const [larghezza, altezza] of [[1536, 864], [1920, 1080], [2560, 1440]]) {
        for (const tema of ['chiaro', 'scuro']) {
          const t = await apri(browser, app, { larghezza, altezza, tema, fatture: true });
          chiudi.push(t);
          const p = t.pagina;
          await p.goto(app.indirizzo + '/index.html#/stato-fatture');
          await p.waitForSelector('#sf-cantiere', { timeout: 15000 });
          await p.selectOption('#sf-cantiere', 'MNG');
          await p.click('#sf-cerca');
          await p.waitForSelector('#sf-elenco tr', { timeout: 10000 });
          const m = await p.evaluate(() => ({
            orizz: document.documentElement.scrollWidth - window.innerWidth,
            tabella: Math.round(document.querySelector('#sf-tabella').getBoundingClientRect().right),
            vista: Math.round(document.querySelector('#vista').getBoundingClientRect().right),
            attiva: getComputedStyle(document.querySelector('#sf-intestazioni th[aria-sort]')).backgroundColor,
            altra: getComputedStyle(document.querySelector('#sf-intestazioni th:not([aria-sort])')).backgroundColor,
          }));
          registro.controlla(`Stato fatture ${larghezza}, ${tema}: nessuno scorrimento orizzontale, la tabella sta nella vista`, m.orizz <= 0 && m.tabella <= m.vista, JSON.stringify(m));
          // Master, 06/12: solo la colonna attiva ha il fondo app-tenue — in scuro
          // l'etichetta da sola si distingueva poco.
          registro.controlla(`Stato fatture ${larghezza}, ${tema}: la colonna attiva sul fondo app-tenue, le altre senza`, m.attiva === (await coloreDi(p, '--app-tenue')) && m.altra === 'rgba(0, 0, 0, 0)', `${m.attiva} / ${m.altra}`);
          errori.push(...t.errori);
          await t.contesto.close();
        }
      }

      // La soglia è ripetuta nei fogli di stile: si prova sulla pagina, ai due lati.
      registro.titolo('Stato fatture: soglia a 1023/1024 px');
      for (const [larghezza, pc] of [[1023, false], [1024, true]]) {
        const t = await apri(browser, app, { larghezza, altezza: 800, fatture: true });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
        await t.pagina.waitForSelector('#sf-cantiere', { timeout: 15000 });
        const v = await t.pagina.evaluate(() => ({ pc: Boolean(document.querySelector('.sf-pc')), barra: getComputedStyle(document.querySelector('.barra-moduli')).display !== 'none' }));
        registro.controlla(`a ${larghezza} px ${pc ? 'la pagina da PC, con la barra' : 'la pagina del telefono, senza barra'}`, v.pc === pc && v.barra === pc, JSON.stringify(v));
        errori.push(...t.errori);
        await t.contesto.close();
      }

      registro.titolo('Telefono 390: lo Stato fatture non cambia');
      {
        const t = await apri(browser, app, { larghezza: 390, altezza: 844, telefono: true, fatture: true });
        chiudi.push(t);
        await t.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
        await t.pagina.waitForSelector('#sf-cantiere', { timeout: 15000 });
        const v = await t.pagina.evaluate(() => ({ pc: document.querySelectorAll('.sf-pc, .sf-tabella').length, campo: Boolean(document.querySelector('.campo #sf-cantiere')) }));
        registro.controlla('390: la ricerca del telefono, senza tabella', v.pc === 0 && v.campo, JSON.stringify(v));
        const menuTel = await t.pagina.$$eval('#sf-stato option', o => o.map(x => [x.value, x.textContent.trim()]));
        registro.controlla('0.58.1 telefono: il menù Stato ha le 6 scelte nell’ordine, anche se il server ne manda 8', JSON.stringify(menuTel) === JSON.stringify([
          ['', 'Tutti gli stati'], ['Da pagare', 'Da pagare'], ['Autorizzata, ancora da pagare', 'Autorizzata, ancora da pagare'],
          ['Scaduta', 'Scaduta'], ['Pagata', 'Pagata'], ['Nota di credito', 'Nota di credito'],
        ]), JSON.stringify(menuTel));
        const esempioTel = await t.pagina.getAttribute('#sf-fornitore', 'placeholder');
        registro.controlla('0.58.1 telefono: il campo Fornitore dice «Almeno 3 lettere del nome»', esempioTel === 'Almeno 3 lettere del nome', esempioTel);
        // Il testo d'esempio deve stare tutto nel campo, anche a 360: «Una parte
        // del nome, almeno 3 lettere» a 390 restava tagliato (schermate 0.58.1).
        const sta = [];
        for (const [w, h] of [[390, 844], [360, 800]]) {
          await t.pagina.setViewportSize({ width: w, height: h });
          await t.pagina.waitForTimeout(200);
          sta.push(await t.pagina.$eval('#sf-fornitore', i => {
            const st = getComputedStyle(i);
            const c = document.createElement('canvas').getContext('2d');
            c.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
            const testo = Math.ceil(c.measureText(i.placeholder).width);
            const posto = Math.floor(i.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight));
            return { w: window.innerWidth, testo, posto };
          }));
        }
        await t.pagina.setViewportSize({ width: 390, height: 844 });
        registro.controlla('0.58.1 telefono: il testo d’esempio del Fornitore sta tutto nel campo a 390 e a 360', sta.every(x => x.testo <= x.posto), JSON.stringify(sta));
        await t.pagina.selectOption('#sf-cantiere', 'MNG');
        await t.pagina.click('#sf-cerca');
        await t.pagina.waitForSelector('#sf-elenco .sf-riga', { timeout: 10000 });
        registro.controlla('390: i risultati a schede come nella 0.52.0', (await t.pagina.$$('#sf-elenco .sf-riga')).length === 3);
        errori.push(...t.errori);
        await t.contesto.close();
      }

      registro.controllaConsole(errori);
    } finally {
      for (const t of chiudi) { try { await t.contesto.close(); } catch { /* già chiuso */ } }
    }
  },
};
