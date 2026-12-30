// 80 — Ritocchi della 0.63.2, dentro la 0.64.0 (parte C).
//
// Rimandati dall'usabilità della 0.63.1 (ritorno del 10/12/2026 01:13):
//   1  pulsanti affiancati tutti della stessa misura: la regola comune
//      «.btn + .btn» (8 px sopra) non vale dentro un gruppo flex o grid, dove la
//      distanza la fa il gap. Corretta nel core (`.gruppo-pulsanti`): su ogni
//      pagina provata nessun pulsante in un gruppo ha margine sopra, e quelli
//      sulla stessa riga hanno la stessa altezza (Francesco, 10/12);
//   2  scheda fattura al telefono: niente «Torna ai risultati» / «Torna
//      all'elenco», c'è «Indietro», che riporta alle stesse righe;
//   3  validazione fatture: sugli esiti non scelti il quadratino d'esito prima
//      della parola; sul pieno della scelta no;
//   4  Gestione (P1): il nome in «Cosa cambia coi livelli nuovi» è una riga da
//      toccare alta 56 con la freccia, non testo sottolineato, e apre la persona;
//   5  Magazzino (M1): dalla bolla all'ordine e ritorno, con un tocco, al
//      telefono e da PC; i legami passano dai carichi (chiave della foto) e dal
//      fornitore; senza carichi o senza lettura, il dettaglio lo dice.
//
// Numeri attesi dai dati inventati (funzioni/collaudi/liste-magazzino-finte.js,
// commessa CED): 5 bolle, 6 carichi, 3 ordini aperti (Alfa, Beta, Gamma) e uno
// evaso (Delta). La bolla più vecchia ha due carichi (Alfa e Beta) e quindi due
// ordini; quella di Delta nessun ordine aperto; le altre tre uno: 5 legami. Ognuno dei tre ordini aperti ha
// almeno una bolla del suo fornitore.
//
// Dati finti dal banco di collaudo dell'usabilità (collaudi/banco-usabilita.js).

const { creaBanco, preparaDispositivo } = require('./banco-usabilita');

const PORTA = (Number(process.env.COLLAUDI_PORTA) || 8123) + 10;
const TEL = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false };

// I pulsanti dentro un contenitore flex o grid: margine sopra e altezze sulla
// stessa riga. Restituisce quante coppie ha visto e quelle sbagliate.
function misuraGruppi() {
  const visibile = b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const sbagliati = [];
  let coppie = 0;
  let gruppi = 0;
  const genitori = new Set([...document.querySelectorAll('#vista .btn + .btn')].map(b => b.parentElement));
  for (const g of genitori) {
    const d = getComputedStyle(g).display;
    if (!/flex|grid/.test(d)) continue;
    const tasti = [...g.children].filter(x => x.classList.contains('btn') && visibile(x));
    if (tasti.length < 2) continue;
    gruppi += 1;
    for (let i = 1; i < tasti.length; i += 1) {
      coppie += 1;
      const prima = tasti[i - 1].getBoundingClientRect();
      const ora = tasti[i].getBoundingClientRect();
      const margine = parseFloat(getComputedStyle(tasti[i]).marginTop) || 0;
      const stessaRiga = Math.abs(prima.top - ora.top) < 30 || Math.abs(prima.bottom - ora.bottom) < 30;
      if (margine !== 0 || (stessaRiga && (Math.abs(prima.height - ora.height) > 1 || Math.abs(prima.top - ora.top) > 1))) {
        sbagliati.push(`${g.className || g.tagName}: «${tasti[i].innerText.trim().slice(0, 30)}» margine ${margine}, alto ${Math.round(ora.height)} contro ${Math.round(prima.height)}, sfalsato ${Math.round(ora.top - prima.top)}`);
      }
    }
  }
  return { gruppi, coppie, sbagliati };
}

module.exports = {
  nome: 'Ritocchi 0.64.0: pulsanti affiancati uguali, fattura senza doppione, quadratino, nomi della Gestione, bolla ↔ ordine',

  async esegui({ browser, registro, aiuto }) {
    // Con le decisioni dell'importo accese: i tre pulsanti della riga del SAL
    // (spenta, dall'11/12/2026 c'è solo «Pago il dichiarato»).
    const banco = await creaBanco({ porta: PORTA, decisioniImporto: true });
    const base = banco.app.indirizzo;
    const tutti = [];
    const nuovo = async (opzioni, tema = 'chiaro') => {
      const t = await aiuto.nuovoTelefono(browser, { ...opzioni, colorScheme: tema === 'scuro' ? 'dark' : 'light' });
      tutti.push(t);
      await preparaDispositivo(t.pagina, base, { tema, segnalazione: false });
      return t;
    };
    const vai = async (p, hash, selettore) => {
      await p.goto(`${base}/index.html${hash}`);
      // Dalla 0.66.7 (proposta 3A del Designer, 15/12/2026) le Bolle del
      // Magazzino si aprono su «Ultimi 7 giorni», contati dal giorno vero: le
      // bolle del banco sono ferme all'01–05/12, quindi qui si sceglie «Tutte»
      // (sostituisce l'apertura su tutte le bolle della 0.64.0).
      if (/^#\/magazzino\/[^/]+\/bolle$/.test(hash)) {
        await p.waitForSelector('#mg-giorno', { timeout: 20000 });
        await p.selectOption('#mg-giorno', 'tutte');
      }
      if (selettore) await p.waitForSelector(selettore, { timeout: 20000 });
      else await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.waitForTimeout(700);
    };
    // Il conteggio del SAL con le righe da validare, con la prima riga aperta.
    // Dalla 0.65.1 (seconda parte) l'elenco è nello Storico e la decisione di
    // una riga sono i tre pulsanti «Cosa paghi per questa riga?» (.sal-pagamenti)
    // nella pagina del SAL, dove le righe da verificare si aprono da sole.
    const salConEsiti = async p => {
      await vai(p, '#/sal/storico', 'main a[href*="#/sal/scheda"]');
      const schede = await p.$$eval('main a[href*="#/sal/scheda"]', a => [...new Set(a.map(x => x.getAttribute('href')))]);
      for (const href of schede) {
        await vai(p, href);
        if (await p.$('.sal-pagamenti')) {
          await p.waitForTimeout(300);
          return true;
        }
      }
      return false;
    };
    const apriScheda = async p => {
      await vai(p, '#/stato-fatture?cantiere=CED', '.sf-riga, .sf-pc-riga');
      const righe = await p.$$eval('#sf-elenco .sf-riga, #sf-elenco .sf-pc-riga, .sf-riga, .sf-pc-riga', x => x.length);
      await p.click('main .sf-apri-scheda, main .sf-riga-tocca');
      await p.waitForSelector('#sf-scelte', { timeout: 20000 });
      await p.waitForTimeout(500);
      return righe;
    };

    try {
      // --- 1 Pulsanti affiancati -----------------------------------------------------------
      for (const [nomeVista, opzioni] of [['telefono 390', TEL], ['PC 1920', PC]]) {
        registro.titolo(`1 Pulsanti affiancati della stessa misura, ${nomeVista}`);
        const t = await nuovo(opzioni);
        const p = t.pagina;
        let coppie = 0;
        const sal = await salConEsiti(p);
        registro.controlla('c\'è un conteggio del SAL con le righe da validare', sal);
        for (const [nome, prepara] of [
          ['SAL, scheda del conteggio', async () => {}],
          ['Stato fatture, scheda', async () => { await apriScheda(p); }],
          ['Gestione', async () => { await vai(p, '#/gestione', '#g-cosa-cambia'); }],
          ['Gestione, una persona aperta', async () => { await p.click('#g-cosa-cambia .g-nome-invito'); await p.waitForTimeout(600); }],
        ]) {
          await prepara();
          const m = await p.evaluate(misuraGruppi);
          coppie += m.coppie;
          registro.controlla(`${nome}: ${m.gruppi} gruppi, ${m.coppie} coppie di pulsanti, nessuno spostato né più basso`, m.sbagliati.length === 0, m.sbagliati.slice(0, 4).join(' | '));
        }
        // I tre esiti del SAL: stessa altezza e stessa riga (il caso di Francesco).
        await salConEsiti(p);
        const esiti = await p.$eval('.sal-pagamenti', g => [...g.querySelectorAll('.btn')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), parseFloat(getComputedStyle(b).marginTop)]; }));
        // Dalla 0.65.1 (seconda parte) i pulsanti dicono anche l'importo («Pago il
        // dichiarato · 465,00 €»): al telefono stanno uno sotto l'altro, come
        // nelle tavole a 360 del Designer; da PC sulla stessa riga.
        const inFila = nomeVista.startsWith('PC') ? esiti.every(e => e[0] === esiti[0][0]) : esiti.every((e, i) => i === 0 || e[0] > esiti[i - 1][0]);
        registro.controlla(`SAL: i tre pulsanti della riga alti uguali, senza margine sopra; ${nomeVista.startsWith('PC') ? 'sulla stessa riga' : 'uno sotto l\'altro'}`, esiti.length === 3 && esiti.every(e => e[1] === esiti[0][1] && e[2] === 0) && inFila, JSON.stringify(esiti));
        // Fuori da un gruppo la regola resta: due pulsanti uno sotto l'altro a 8 px.
        const pila = await p.evaluate(() => {
          const g = document.createElement('div');
          g.innerHTML = '<button class="btn btn-secondario">Uno</button><button class="btn btn-secondario">Due</button>';
          document.querySelector('#vista').append(g);
          const m = parseFloat(getComputedStyle(g.children[1]).marginTop);
          g.className = 'gruppo-pulsanti';
          const dentro = parseFloat(getComputedStyle(g.children[1]).marginTop);
          g.remove();
          return { fuori: m, dentro };
        });
        registro.controlla('fuori da un gruppo il secondo pulsante sta 8 px sotto; dentro `.gruppo-pulsanti` 0', pila.fuori === 8 && pila.dentro === 0, JSON.stringify(pila));
        registro.controlla(`coppie viste in tutto (${nomeVista})`, coppie >= 4, String(coppie));
        await t.contesto.close();
      }

      // --- 2 e 3 Scheda fattura e quadratino ------------------------------------------------
      registro.titolo('2 Scheda fattura al telefono: un solo modo di tornare; 3 il quadratino');
      const T = await nuovo(TEL);
      const t = T.pagina;
      const righe = await apriScheda(t);
      registro.controlla('niente «Torna ai risultati» né «Torna all\'elenco»; «Indietro» c\'è, uno solo',
        !(await t.$('#sf-torna')) && !/Torna ai risultati|Torna all'elenco/.test(await t.innerText('#vista')) && (await t.$$('#indietro')).length === 1);
      const quadri = async () => t.$$eval('#sf-scelte [role="radio"]', x => x.map(b => {
        const q = b.querySelector('.sf-quadro');
        return { esito: b.dataset.esito, parola: b.innerText.trim(), quadro: Boolean(q && q.getBoundingClientRect().width === 16), classe: q ? q.getAttribute('class') : '' };
      }));
      const primaScelta = await quadri();
      registro.controlla('prima di scegliere: i tre esiti col quadratino da 16 nel loro colore, la parola uguale',
        primaScelta.length === 3 && primaScelta.every(x => x.quadro && x.parola === x.esito) && /va-bene/.test(primaScelta[0].classe) && /da-rivedere/.test(primaScelta[1].classe) && /non-va-bene/.test(primaScelta[2].classe), JSON.stringify(primaScelta));
      await t.click('#sf-scelte [data-esito="Da rivedere"]');
      const dopoScelta = await quadri();
      registro.controlla('scelto «Da rivedere»: lui senza quadratino (è pieno), gli altri due col quadratino',
        !dopoScelta[1].quadro && dopoScelta[0].quadro && dopoScelta[2].quadro, JSON.stringify(dopoScelta.map(x => x.quadro)));
      await t.click('#indietro');
      await t.waitForSelector('.sf-riga, .sf-pc-riga', { timeout: 20000 });
      await t.waitForTimeout(500);
      const tornate = await t.$$eval('#sf-elenco .sf-riga, #sf-elenco .sf-pc-riga, .sf-riga, .sf-pc-riga', x => x.length);
      registro.controlla(`«Indietro» riporta ai risultati: le stesse ${righe} righe`, righe > 0 && tornate === righe && /#\/stato-fatture\?cantiere=/.test(t.url()), `${tornate}, ${t.url()}`);

      // --- 4 Gestione ------------------------------------------------------------------------
      registro.titolo('4 Gestione: il nome è una riga da toccare');
      await vai(t, '#/gestione', '#g-cosa-cambia');
      const nomi = await t.$$eval('#g-cosa-cambia .g-nome-invito', x => x.map(b => {
        const s = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        const riga = b.closest('.g-riga').getBoundingClientRect();
        return { testo: b.innerText.trim(), sottolineato: /underline/.test(s.textDecorationLine), alto: Math.round(r.height), largo: Math.round(r.width) >= Math.round(riga.width) - 2, freccia: getComputedStyle(b, '::after').content };
      }));
      registro.controlla('2 nomi, non sottolineati, alti 56, a tutta riga, con la freccia ›',
        nomi.length === 2 && nomi.every(n => !n.sottolineato && n.alto >= 56 && n.largo && /›/.test(n.freccia)), JSON.stringify(nomi));
      const chi = nomi.length ? nomi[0].testo : '';
      await t.click('#g-cosa-cambia .g-nome-invito');
      await t.waitForTimeout(600);
      const aperta = await t.evaluate(() => {
        const p = document.querySelector('.g-persona .g-scheda-persona, .g-persona[open], .g-persona .g-persona-aperta');
        const tutte = [...document.querySelectorAll('.g-persona')].filter(x => x.querySelector('input, select, [data-salva], .g-interruttore, button.btn'));
        return tutte.map(x => x.dataset.persona).length || Boolean(p);
      });
      registro.controlla(`il tocco su «${chi}» apre la persona`, Boolean(aperta), String(aperta));

      // --- 5 Magazzino: bolla ↔ ordine --------------------------------------------------------
      registro.titolo('5 Magazzino al telefono: dalla bolla all\'ordine e ritorno, con un tocco');
      await vai(t, '#/magazzino/CED/bolle', '.mg-riga-bolla');
      const nBolle = await t.$$eval('.mg-riga-bolla', x => x.length);
      registro.controlla('5 bolle, ognuna una riga da toccare (pulsante chiuso)', nBolle === 5 && (await t.$$eval('.mg-riga-bolla[aria-expanded="false"]', x => x.length)) === 5, String(nBolle));
      // La più vecchia è in fondo: due carichi, Alfa e Beta, due ordini.
      await t.waitForFunction(() => true);
      await t.click('.mg-riga-bolla >> nth=-1');
      await t.waitForSelector('.mg-bolla-dentro .mg-vai-ordine', { timeout: 15000 }).catch(() => {});
      const dentro = await t.evaluate(() => {
        const d = document.querySelector('.mg-bolla-dentro');
        return d ? { testo: d.innerText.replace(/\s+/g, ' '), ordini: [...d.querySelectorAll('.mg-vai-ordine')].map(a => a.getAttribute('href')), alto: Math.round(d.querySelector('.mg-vai-ordine')?.getBoundingClientRect().height || 0) } : null;
      });
      registro.controlla('la bolla aperta dice da chi e cosa, e due ordini aperti da toccare (alti ≥ 56)',
        dentro && /Da (Alfa Laterizi srl ›, Beta Edilizia srl ›|Beta Edilizia srl ›, Alfa Laterizi srl ›)/.test(dentro.testo) && dentro.ordini.length === 2 && dentro.alto >= 56 && dentro.ordini.every(h => /#\/magazzino\/CED\/ordini\?ordine=\d+$/.test(h)), JSON.stringify(dentro));
      const versoOrdine = dentro && dentro.ordini[0];
      await t.click('.mg-bolla-dentro .mg-vai-ordine');
      await t.waitForSelector('.mg-riga-ordine[aria-expanded="true"]', { timeout: 15000 }).catch(() => {});
      const idOrdine = versoOrdine ? versoOrdine.split('=')[1] : '';
      const ordine = await t.evaluate(() => {
        const r = document.querySelector('.mg-riga-ordine[aria-expanded="true"]');
        return { aperto: r ? r.dataset.ordine : '', segmento: document.querySelector('.mg-segmento[aria-current="page"]')?.textContent.trim() };
      });
      registro.controlla('un tocco: «Ordini aperti» con quell\'ordine aperto', ordine.aperto === idOrdine && ordine.segmento === 'Ordini aperti', JSON.stringify({ ...ordine, idOrdine }));
      await t.waitForSelector('.mg-sotto-righe .mg-vai-bolla', { timeout: 15000 }).catch(() => {});
      const bolleOrdine = await t.$$eval('.mg-sotto-righe .mg-vai-bolla', x => x.map(a => a.getAttribute('href')));
      registro.controlla('nell\'ordine, le bolle del fornitore da toccare', bolleOrdine.length >= 1 && bolleOrdine.every(h => /#\/magazzino\/CED\/bolle\?bolla=\d+$/.test(h)), JSON.stringify(bolleOrdine));
      const versoBolla = bolleOrdine[0] || '';
      await t.click('.mg-sotto-righe .mg-vai-bolla');
      await t.waitForSelector('.mg-riga-bolla[aria-expanded="true"]', { timeout: 15000 }).catch(() => {});
      const ritorno = await t.evaluate(() => {
        const r = document.querySelector('.mg-riga-bolla[aria-expanded="true"]');
        return { aperta: r ? r.dataset.bolla : '', evidenza: r ? r.classList.contains('mg-evidenza') : false };
      });
      registro.controlla('e ritorno: «Bolle» con quella bolla aperta e in evidenza', ritorno.aperta === versoBolla.split('=')[1] && ritorno.evidenza, JSON.stringify({ ...ritorno, versoBolla }));
      // Indietro della shell: torna all'ordine.
      await t.goBack();
      await t.waitForSelector('.mg-riga-ordine[aria-expanded="true"]', { timeout: 15000 }).catch(() => {});
      registro.controlla('il tasto indietro torna all\'ordine', /ordini\?ordine=/.test(t.url()));
      // La bolla di Delta: nessun ordine aperto con quel fornitore.
      await vai(t, '#/magazzino/CED/bolle', '.mg-riga-bolla');
      const delta = await t.evaluate(async () => {
        const tasti = [...document.querySelectorAll('.mg-riga-bolla')];
        for (const b of tasti) {
          b.click();
          await new Promise(r => setTimeout(r, 900));
          const d = document.querySelector('.mg-bolla-dentro');
          if (d && /Delta/.test(d.innerText)) return d.innerText.replace(/\s+/g, ' ');
        }
        return '';
      });
      registro.controlla('la bolla di Delta: «Nessun ordine aperto con Delta Elettroforniture spa.»', /Nessun ordine aperto con Delta Elettroforniture spa\./.test(delta), delta);

      // Senza carichi e senza lettura: il dettaglio lo dice.
      registro.titolo('5 bis Magazzino: senza carichi, e quando le altre parti non si leggono');
      const originale = banco.flow.stato.risposte;
      const senza = async (modo) => {
        let toccate = 0;
        banco.flow.stato.risposte = async (d, n, url) => {
          const esito = await originale(d, n, url);
          if (!String(url).startsWith('/magazzino') || !d || d.azione !== 'arrivato') return esito;
          toccate += 1;
          if (modo === 'rotto') return { stato: 500, corpo: '{}' };
          const j = JSON.parse(esito.corpo);
          j.carichi = [];
          return { stato: esito.stato, corpo: JSON.stringify(j) };
        };
        // Dalla Home: `goto` sullo stesso indirizzo non ricarica la vista.
        await vai(t, '#/home');
        await vai(t, '#/magazzino/CED/bolle', '.mg-riga-bolla');
        await t.click('.mg-riga-bolla');
        await t.waitForTimeout(1200);
        const x = await t.$eval('.mg-bolla-dentro', d => d.innerText.trim()).catch(() => '');
        banco.flow.stato.risposte = originale;
        return toccate ? x : `(nessuna lettura dei carichi intercettata) ${x}`;
      };
      const vuota = await senza('vuoto');
      registro.controlla('senza carichi: «Questa bolla non ha ancora righe in magazzino: l\'ordine si vede quando è stata lavorata.»',
        vuota === 'Questa bolla non ha ancora righe in magazzino: l\'ordine si vede quando è stata lavorata.', vuota);
      const rotta = await senza('rotto');
      registro.controlla('lettura dei carichi non riuscita: le bolle restano, e il dettaglio lo dice',
        rotta === 'L\'ordine non si può cercare adesso: riprova riaprendo la pagina.' && (await t.$$eval('.mg-riga-bolla', x => x.length)) === 5, rotta);

      // Da PC.
      registro.titolo('5 ter Magazzino da PC: l\'ordine nella riga aperta, le bolle nell\'ordine');
      const P = await nuovo(PC);
      const p = P.pagina;
      await vai(p, '#/magazzino/CED/bolle', '.mg-tabella tbody tr');
      // Dal 30/12/2026 gli ordini non sono più una colonna: stanno nella riga aperta, una alla volta.
      await p.waitForFunction(() => !/…/.test(document.querySelector('.mg-tabella')?.innerText || '…'), null, { timeout: 15000 }).catch(() => {});
      const ids = await p.$$eval('tr.mg-tr-bolla', x => x.map(r => r.dataset.bolla));
      const colonna = [];
      for (const id of ids) {
        await p.click(`tr.mg-tr-bolla[data-bolla="${id}"] > td:nth-child(5)`);
        colonna.push(await p.$$eval('tr.mg-tr-dentro .mg-vai-ordine', x => x.length));
      }
      registro.controlla('ordini aperti del fornitore nella riga aperta, dalla bolla più recente: 1, 0, 1, 1, 2 (Delta nessuno; la più vecchia Alfa e Beta)',
        JSON.stringify(colonna) === '[1,0,1,1,2]', JSON.stringify(colonna));
      await p.click(`tr.mg-tr-bolla[data-bolla="${ids[0]}"] > td:nth-child(5)`);
      const link = await p.$eval('tr.mg-tr-dentro .mg-vai-ordine', a => a.getAttribute('href'));
      await p.click('tr.mg-tr-dentro .mg-vai-ordine');
      // Da PC (30/12/2026) gli ordini sono una tabella: le bolle stanno nella riga aperta.
      await p.waitForSelector('.mg-ordini-pc tr.mg-arr-dentro a.mg-vai-bolla', { timeout: 15000 }).catch(() => {});
      const pcOrdine = await p.evaluate(() => ({
        aperto: document.querySelector('.mg-ordini-pc tr.mg-tr-ordine[aria-current="true"]')?.dataset.ordine,
        bolle: document.querySelectorAll('.mg-ordini-pc tr.mg-arr-dentro a.mg-vai-bolla').length,
      }));
      registro.controlla('un tocco: la riga dell\'ordine aperta, con le bolle del fornitore', pcOrdine.aperto === link.split('=')[1] && pcOrdine.bolle >= 1, JSON.stringify(pcOrdine));
      await p.click('.mg-ordini-pc tr.mg-arr-dentro a.mg-vai-bolla');
      await p.waitForSelector('tr.mg-tr-bolla.mg-evidenza', { timeout: 15000 }).catch(() => {});
      registro.controlla('e ritorno: la bolla in evidenza nella tabella', (await p.$$('tr.mg-tr-bolla.mg-evidenza')).length === 1);

      const errori = tutti.flatMap(x => x.errori).filter(x => !/Failed to load resource/.test(x));
      registro.controlla('nessun errore in console', errori.length === 0, errori.slice(0, 5).join(' | '));
    } finally {
      for (const x of tutti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
