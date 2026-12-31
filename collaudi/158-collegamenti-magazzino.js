// Collaudo 158 — I collegamenti del Magazzino: fornitore e ordine, solo per chiave.
// Fonte: richiesta di Francesco del 29/12/2026 («dovrebbe essere tutto collegato»). Banco e dati inventati:
// banco-arrivato.js. Il numero della bolla in «Arrivato» lo prova il 157.
//
// PREVISIONE, scritta prima di girarlo (sul codice di 6e2c283 i casi 1–5 falliscono):
//   1  «Arrivato» da PC: Alfa (41), Beta (42) e Gamma (43) portano a `fornitori?fornitore=<numero>`;
//      Delta, che non ha numero, resta testo (2 righe). Il tocco su Alfa apre il suo blocco, solo quello,
//      e lo porta in vista. Al telefono il fornitore è testo (Designer, 30/12) e la riga col collegamento della
//      bolla è alta come quella senza;
//   2  «Bolle»: da PC il fornitore è un collegamento nella colonna, senza aprire la riga; al telefono lo è
//      nella bolla aperta («Da Alfa Laterizi srl ›»);
//   3  «Ordini aperti» da PC: il fornitore nel titolo dell'ordine è un collegamento; l'ordine senza
//      fornitore resta «Fornitore non indicato»;
//   4  «Per fornitore»: l'ordine di Gamma porta a `ordini?ordine=601`, aperto e in vista anche al telefono,
//      dove è l'ultimo dell'elenco; l'ordine evaso di Beta non c'è;
//   5  nessun collegamento morto: ognuno di quelli delle quattro viste apre ciò che dice;
//   6  un numero che non c'è (`?fornitore=999`) lascia l'elenco com'è, tutto chiuso;
//   7  funzioni di prima (nessuna chiave): nessun collegamento sul fornitore, i nomi restano;
//   8  a 1536, 390 e 360: niente di lato; al tocco i collegamenti sono larghi almeno 44 e alti almeno 56, da PC alti 44;
//      nessun comando ne copre un altro; nessun errore in console.
//   9  «Indietro» (30/12/2026; sul codice di e4e164f fallisce): da ogni vista si torna al collegamento da cui
//      si è partiti, alla stessa altezza dello schermo, con lo stesso filtro, ordinamento, ricerca e riga
//      aperta; anche dopo due passi; chi entra dalla linguetta trova invece la vista com'è di solito.
const { creaBanco, PC, TELEFONO, STRETTO } = require('./banco-arrivato');

module.exports = {
  nome: 'Magazzino: fornitore e ordine si aprono, solo per chiave',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { stato, vai } = banco;
    const M = '#/magazzino/MNG';
    const via = id => `${M}/fornitori?fornitore=${id}`;
    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const T = await banco.dispositivo('T', STRETTO);
    const pronte = {
      arrivato: 'a[data-apre-bolla], #mg-bolle-non-lette', fornitori: '.mg-pf-blocco, .mg-pf-pc', bolle: '.mg-bolla-dentro .mg-sottoriga + .mg-sottoriga, .mg-bolla-dentro .mg-arr-articoli', ordini: '.mg-legami, .mg-ordini-pc',
    };
    const apri = (t, vista, coda = '') => vai(t, `${M}/${vista}${coda}`, pronte[vista]);
    const inVista = (p, sel) => p.$eval(sel, x => { const r = x.getBoundingClientRect(); return r.top >= -1 && r.top < window.innerHeight - 40; }).catch(() => false);
    const tocca = (p, sel) => p.click(sel, { timeout: 3000 }).then(() => true, () => false);
    // Da PC (30/12/2026) «Per fornitore» è una tabella con una riga aperta; al telefono restano i blocchi.
    const APERTO = '.mg-pf-blocco[open], tr.mg-tr-fornitore.mg-aperta';
    const blocchi = p => p.$$eval('.mg-pf-blocco, tr.mg-tr-fornitore', x => ({ tutti: x.length, aperti: x.filter(d => d.open || d.classList.contains('mg-aperta')).map(d => d.dataset.fornitore) }));
    const apriRiga = async (p, nome) => {
      await p.click(`tr.mg-tr-fornitore[data-fornitore^="${nome}"] > td:nth-child(2)`);
      await p.waitForTimeout(150);
    };

    registro.titolo('1 «Arrivato»: dal fornitore al suo blocco');
    for (const [dove, t] of [['PC', F]]) {
      const p = t.pagina;
      await apri(t, 'arrivato');
      const vie = await p.$$eval('[data-carico]', x => Object.fromEntries(x.map(r => [r.dataset.carico, (r.querySelector('.mg-vai-fornitore') || { getAttribute: () => '' }).getAttribute('href')])));
      registro.controlla(`${dove}: Alfa, Beta e Gamma per numero, Delta testo`, vie[1] === via(41) && vie[3] === via(42) && vie[5] === via(43) && vie[6] === '' && vie[7] === '', JSON.stringify(vie));
      const delta = await p.$eval('[data-carico="6"]', r => r.innerText);
      registro.controlla(`${dove}: il nome di Delta si legge, senza freccia`, /Delta Elettroforniture spa(?! ›)/.test(delta), delta.replace(/\s+/g, ' '));
      const toccato = await tocca(p, '[data-carico="1"] .mg-vai-fornitore');
      await p.waitForSelector(APERTO, { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(200);
      const b = await blocchi(p);
      registro.controlla(`${dove}: si apre Alfa e solo Alfa, in vista`, toccato && b.aperti.join() === 'Alfa Laterizi srl' && b.tutti > 4 && await inVista(p, APERTO), JSON.stringify(b));
    }

    const f = F.pagina;
    const l = L.pagina;
    for (const [largo, t] of [[390, L], [360, T]]) {
      await apri(t, 'arrivato');
      const x = await t.pagina.$$eval('.mg-riga[data-carico]', r => ({ alte: r.map(y => Math.round(y.getBoundingClientRect().height)), nomi: r.filter(y => /Alfa|Beta|Gamma|Delta/.test(y.innerText)).length, vie: document.querySelectorAll('.mg-vai-fornitore').length }));
      // La prima ha una riga di testo in più, «fase da confermare».
      registro.controlla(`${largo}: il fornitore è testo, e le righe sono alte uguali`, x.nomi === 5 && x.vie === 0 && x.alte.length === 5 && x.alte.slice(1).every(y => Math.abs(y - x.alte[4]) <= 1), JSON.stringify(x));
    }

    registro.titolo('2 «Bolle»: il fornitore');
    await apri(F, 'bolle', '?bolla=501');
    const colonna = await f.$$eval('tr.mg-tr-bolla', x => Object.fromEntries(x.map(r => { const a = r.children[1].querySelector('a'); return [r.dataset.bolla, a && `${a.getAttribute('href')} ${a.innerText.replace(/\u00a0/g, ' ')}`]; })));
    registro.controlla('PC: ogni bolla porta al suo fornitore', colonna[501] === `${via(41)} Alfa Laterizi ›` && colonna[504] === `${via(43)} Gamma Idraulica ›` && colonna[505] === `${via(45)} Epsilon Trasporti ›`, JSON.stringify(colonna));
    registro.controlla('PC: il tocco porta a Gamma', await tocca(f, 'tr[data-bolla="504"] .mg-vai-fornitore') && await f.waitForSelector(APERTO, { timeout: 8000 }).then(() => true, () => false) && (await blocchi(f)).aperti.join() === 'Gamma Idraulica srl');
    await apri(L, 'bolle', '?bolla=501');
    const da = await l.$eval('.mg-bolla-da', x => ({ testo: x.innerText.replace(/\s+/g, ' ').trim(), via: (x.querySelector('a') || { getAttribute: () => '' }).getAttribute('href') }));
    registro.controlla('telefono: «Da Alfa Laterizi srl ›» nella bolla aperta', da.testo === 'Da Alfa Laterizi srl ›' && da.via === via(41), JSON.stringify(da));

    registro.titolo('3 «Ordini aperti» da PC: il fornitore nel titolo');
    await apri(F, 'ordini', '?ordine=602');
    // Da PC (30/12/2026) gli ordini sono una tabella: il fornitore è nella sua cella, senza forma societaria.
    const titolo = () => f.$eval('tr.mg-tr-ordine.mg-aperta > td:nth-child(2)', x => ({ testo: x.innerText.replace(/\u00a0/g, ' ').trim(), via: (x.querySelector('a') || { getAttribute: () => '' }).getAttribute('href') }));
    const conChiave = await titolo();
    registro.controlla('Alfa si apre', conChiave.testo === 'Alfa Laterizi ›' && conChiave.via === via(41), JSON.stringify(conChiave));
    await apri(F, 'ordini', '?ordine=604');
    const senza = await titolo();
    registro.controlla('senza fornitore: testo', senza.testo === 'Fornitore non indicato' && senza.via === '', JSON.stringify(senza));

    registro.titolo('4 «Per fornitore»: dall\'ordine alla sua pagina');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await apri(t, 'fornitori', '?fornitore=43');
      const suoi = dove === 'PC' ? '.mg-pf-ord a.mg-vai-ordine' : '.mg-pf-blocco[open] .mg-pf-ordine a.mg-vai-ordine';
      const o = await p.$$eval(suoi, x => x.map(a => `${a.getAttribute('href')} ${a.innerText.trim()}`));
      registro.controlla(`${dove}: l'ordine di Gamma è un collegamento`, o.length === 1 && o[0].startsWith(`${M}/ordini?ordine=601 Ordine del `) && /Ordine del 02\/11(\/2026)? · n\. ORD2026110201 ›$/.test(o[0]), o.join());
      // Gli ordini aperti sono 11: al telefono stanno tutti nella pagina, da PC si aprono le righe una per una.
      let tutti = (await p.$$('.mg-pf-ordine a.mg-vai-ordine')).length;
      let evasi = (await p.$$('a[href$="ordine=603"]')).length;
      if (dove === 'PC') {
        const visti = new Set();
        // Il tocco su una riga già aperta la chiude: si tocca solo se è chiusa.
        const apriSeChiusa = async nome => { if (!await p.$(`.mg-bol-dentro[data-fornitore^="${nome}"]`)) await apriRiga(p, nome); };
        for (const nome of await p.$$eval('tr.mg-tr-fornitore', x => x.map(r => r.dataset.fornitore))) {
          await apriSeChiusa(nome);
          for (const h of await p.$$eval('.mg-pf-ord a.mg-vai-ordine', x => x.map(a => a.getAttribute('href')))) visti.add(h);
        }
        tutti = visti.size;
        evasi = [...visti].filter(h => h.endsWith('ordine=603')).length;
        await apriSeChiusa('Gamma');
      }
      registro.controlla(`${dove}: l'ordine evaso non c'è`, evasi === 0 && tutti === 11, `${evasi} · ${tutti}`);
      const toccato = await tocca(p, suoi);
      await p.waitForSelector('.mg-legami, .mg-ordini-pc', { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(200);
      const su = dove === 'PC' ? 'tr.mg-tr-ordine.mg-aperta' : '.mg-riga-ordine.mg-aperta';
      const testo = await p.$eval(su, x => x.innerText.replace(/\s+/g, ' ')).catch(() => '');
      registro.controlla(`${dove}: si apre l'ordine di Gamma, in vista`, toccato && (dove === 'PC' ? testo.includes('Gamma Idraulica') : testo.startsWith('Gamma Idraulica srl')) && await inVista(p, su), testo);
    }

    registro.titolo('5 Nessun collegamento morto');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      const vie = new Set();
      for (const [vista, coda] of [['arrivato', ''], ['fornitori', ''], ['bolle', '?bolla=501'], ['ordini', '?ordine=602']]) {
        await apri(t, vista, coda);
        const raccogli = async () => { for (const h of await p.$$eval('#mg-corpo a[href]', x => x.map(a => a.getAttribute('href')))) vie.add(h); };
        await raccogli();
        if (dove === 'PC' && vista === 'fornitori') {
          for (const nome of await p.$$eval('tr.mg-tr-fornitore', x => x.map(r => r.dataset.fornitore))) {
            await apriRiga(p, nome);
            await raccogli();
          }
        }
      }
      const morti = [];
      for (const h of vie) {
        const [, vista, chiave, id] = /^#\/magazzino\/MNG\/(\w+)\?(\w+)=(\d+)$/.exec(h) || [];
        // Le due linguette di «Arrivato» (30/12/2026) non hanno un numero: si apre la vista che dicono.
        const linguetta = { [`${M}/arrivato`]: '#mg-corpo [data-carico]', [`${M}/arrivato?per=materiale`]: '#mg-materiali, .mg-mat-info' }[h];
        if (linguetta) {
          await p.evaluate(x => { location.hash = '#/home'; location.hash = x; }, h);
          const aperta = await p.waitForSelector(linguetta, { timeout: 5000 }).then(() => true, () => false);
          if (!aperta || !await p.$(`.mg-linguetta[aria-current="page"][href="${h}"]`)) morti.push(h);
          continue;
        }
        const atteso = { bolla: `.mg-aperta[data-bolla="${id}"]`, ordine: `.mg-riga-ordine.mg-aperta[data-ordine="${id}"], tr.mg-tr-ordine.mg-aperta[data-ordine="${id}"]`, fornitore: APERTO }[chiave];
        if (!vista) { morti.push(h); continue; }
        await p.evaluate(x => { location.hash = '#/home'; location.hash = x; }, h);
        if (!await p.waitForSelector(atteso, { timeout: 5000 }).then(() => true, () => false)) morti.push(h);
      }
      registro.controlla(`${dove}: ${vie.size} indirizzi diversi, tutti aprono la loro cosa`, vie.size >= (dove === 'PC' ? 18 : 17) && morti.length === 0, `morti: ${morti.join(' ')}`);
    }

    registro.titolo('6 Un numero che non c\'è');
    await apri(F, 'fornitori', '?fornitore=999');
    const nessuno = await blocchi(f);
    registro.controlla('l\'elenco resta, tutto chiuso', nessuno.tutti > 4 && nessuno.aperti.length === 0, JSON.stringify(nessuno));

    registro.titolo('8 Misure');
    for (const [largo, t, alto] of [[1536, F, 44], [390, L, 56], [360, T, 56]]) {
      const p = t.pagina;
      for (const [vista, coda] of [['arrivato', ''], ['fornitori', largo === 1536 ? '?fornitore=43' : ''], ['bolle', '?bolla=501'], ['ordini', '?ordine=602']]) {
        await apri(t, vista, coda);
        if (vista === 'fornitori') await p.evaluate(() => document.querySelectorAll('.mg-pf-blocco, .mg-pf-bolle').forEach(d => { d.open = true; }));
        const m = await p.evaluate(minimo => {
          const visti = [...document.querySelectorAll('#mg-corpo a, #mg-corpo button, #mg-corpo summary')].filter(x => x.offsetParent !== null)
            .map(x => ({ x, r: x.getBoundingClientRect() })).filter(({ r }) => r.width > 0);
          const nome = ({ x }) => x.innerText.replace(/\s+/g, ' ').trim().slice(0, 30);
          const coperti = [];
          visti.forEach((a, i) => visti.slice(i + 1).forEach(b => {
            if (a.x.contains(b.x) || b.x.contains(a.x)) return;
            const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
            const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
            if (w > 1 && h > 1) coperti.push(`${nome(a)} / ${nome(b)}: ${Math.round(h)}`);
          }));
          // Fra un collegamento nuovo e un altro comando, al tocco, almeno 8 px (regola del Designer, 30/12).
          const nuovo = v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a, .mg-pf-ord a');
          const vicini = [];
          if (minimo === 56) visti.forEach((a, i) => visti.slice(i + 1).forEach(b => {
            if (!(nuovo(a) || nuovo(b)) || a.x.contains(b.x) || b.x.contains(a.x)) return;
            const w = Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right);
            const h = Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom);
            if (Math.max(w, h) < 7.5) vicini.push(`${nome(a)} / ${nome(b)}: ${Math.max(w, h).toFixed(1)}`);
          }));
          // Il testo di un collegamento nuovo non sta sopra un altro testo, anche su due righe.
          const testi = [];
          const giro = document.createTreeWalker(document.querySelector('#mg-corpo'), NodeFilter.SHOW_TEXT);
          while (giro.nextNode()) {
            const n = giro.currentNode;
            if (!n.data.trim() || n.parentElement.offsetParent === null) continue;
            const g = document.createRange();
            g.selectNodeContents(n);
            testi.push({ n, suo: n.parentElement.closest('.mg-vai-fornitore, .mg-pf-ordine-testa a, .mg-pf-ord a'), r: [...g.getClientRects()] });
          }
          const sopra = [];
          for (const a of testi.filter(t => t.suo)) for (const b of testi) {
            if (b.suo === a.suo) continue;
            if (a.r.some(x => b.r.some(y => Math.min(x.right, y.right) - Math.max(x.left, y.left) > 2 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3))) sopra.push(`${a.n.data.trim().slice(0, 30)} / ${b.n.data.trim().slice(0, 30)}`);
          }
          return {
            sopra: sopra.slice(0, 6),
            vicini: vicini.slice(0, 6),
            righe: [...document.querySelectorAll('.mg-riga[data-carico]')].map(r => Math.round(r.getBoundingClientRect().height)),
            largo: document.documentElement.scrollWidth > window.innerWidth + 1,
            nuovi: visti.filter(v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a, .mg-pf-ord a')).length,
            piccoli: visti.filter(v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a, .mg-pf-ord a') && (v.r.width < 44 || v.r.height < minimo)).map(nome),
            coperti: coperti.slice(0, 4),
          };
        }, alto);
        const nuovi = ['ordini', 'arrivato'].includes(vista) && largo < 1024 ? m.nuovi === 0 : m.nuovi > 0;
        registro.controlla(`${largo} ${vista}: niente di lato, comandi ≥ 44 × ${alto}, nessuno coperto, 8 px fra due al tocco, nessun testo sopra un altro`, !m.largo && nuovi && m.piccoli.length === 0 && m.coperti.length === 0 && m.vicini.length === 0 && m.sopra.length === 0, JSON.stringify(m));
      }
    }

    registro.titolo('9 «Indietro» riporta alla riga di partenza');
    // Va e torna: `scarto` è di quanto si è spostato il collegamento toccato, null se non c'è più.
    const vaiETorna = async (p, sel, arrivo, passi = null) => {
      const da = await p.evaluate(s => {
        const a = document.querySelector(s);
        if (!a) return null;
        a.scrollIntoView({ block: 'center' });
        return { href: a.getAttribute('href'), y: a.getBoundingClientRect().top, riga: (a.closest('[data-carico]') || { dataset: {} }).dataset.carico || '' };
      }, sel);
      if (!da) return { scarto: null, perche: `manca ${sel}` };
      await p.click(sel);
      if (!await p.waitForSelector(arrivo, { timeout: 8000 }).then(() => true, () => false)) return { scarto: null, perche: `non arriva a ${arrivo}` };
      await p.waitForTimeout(300);
      if (passi) await passi();
      await p.evaluate(() => history.back());
      await p.waitForTimeout(900);
      return p.evaluate(x => {
        const a = [...document.querySelectorAll('#mg-corpo a[href]')].find(n => n.getAttribute('href') === x.href && ((n.closest('[data-carico]') || { dataset: {} }).dataset.carico || '') === x.riga && n.offsetParent !== null);
        return { scarto: a ? Math.round(a.getBoundingClientRect().top - x.y) : null };
      }, da);
    };
    const fermo = r => r.scarto !== null && Math.abs(r.scarto) <= 2;
    for (const [dove, t, pc] of [['PC', F, true], ['telefono', L, false]]) {
      const p = t.pagina;
      const ordine = () => p.$eval('th.mg-attiva', x => `${x.innerText.replace(/\s+/g, ' ').trim()} ${x.getAttribute('aria-sort')}`).catch(() => '');
      const aperta = sel => p.$$eval(sel, x => x.map(r => r.dataset.bolla || r.dataset.ordine || r.dataset.fornitore).join()).catch(() => '');

      await apri(t, 'arrivato');
      if (pc) await p.click('.mg-ordina[data-chiave="fornitore"]');
      const suo = await ordine();
      let r;
      if (pc) r = await vaiETorna(p, '[data-carico="5"] .mg-vai-fornitore', APERTO);
      if (pc) registro.controlla(`${dove}: «Arrivato», dal fornitore`, fermo(r) && await ordine() === suo && (!pc || /ascending/.test(suo)), JSON.stringify({ ...r, ordine: await ordine() }));
      r = await vaiETorna(p, '[data-carico="5"] a[data-apre-bolla]', '.mg-bolla-dentro');
      registro.controlla(`${dove}: «Arrivato», dalla bolla`, fermo(r) && await ordine() === suo, JSON.stringify({ ...r, ordine: await ordine() }));
      r = await vaiETorna(p, '[data-carico="5"] a[data-apre-bolla]', '.mg-bolla-dentro .mg-sottoriga, .mg-bolla-dentro .mg-arr-articoli', async () => {
        await p.waitForSelector('.mg-vai-fornitore', { timeout: 8000 }).catch(() => {});
        await p.click('.mg-vai-fornitore');
        await p.waitForSelector(APERTO, { timeout: 8000 }).catch(() => {});
        await p.evaluate(() => history.back());
        await p.waitForTimeout(900);
      });
      registro.controlla(`${dove}: «Arrivato», due passi avanti e due indietro`, fermo(r) && await ordine() === suo, JSON.stringify(r));
      await p.click('.mg-segmento[href$="/bolle"]');
      await p.waitForSelector('#mg-giorno');
      await p.click('.mg-segmento[href$="/arrivato"]');
      await p.waitForSelector('[data-carico]');
      await p.waitForTimeout(500);
      registro.controlla(`${dove}: dalla linguetta «Arrivato» si apre come sempre`, !pc || /Arrivato il/.test(await ordine()), await ordine());

      await apri(t, 'fornitori');
      await p.fill('#mg-pf-cerca', 'omega');
      // Il nome trovato non apre la riga da sé.
      if (pc) await apriRiga(p, 'Omega');
      r = await vaiETorna(p, pc ? '.mg-pf-ord[data-ordine="611"] a' : '.mg-pf-ordine[data-ordine="611"] a', pc ? '.mg-ordini-pc' : '.mg-legami');
      const cercato = await p.$eval('#mg-pf-cerca', x => x.value).catch(() => '');
      registro.controlla(`${dove}: «Per fornitore» con una ricerca, dall'ordine`, fermo(r) && cercato === 'omega' && (await blocchi(p)).tutti === 1, JSON.stringify({ ...r, cercato }));
      await apri(t, 'fornitori');
      if (pc) await apriRiga(p, 'Gamma');
      else await p.evaluate(() => { const b = document.querySelector('.mg-pf-blocco[data-fornitore^="Gamma"]'); b.open = true; b.querySelector('.mg-pf-bolle').open = true; });
      await p.waitForTimeout(200);
      r = await vaiETorna(p, pc ? '.mg-bol-dentro[data-fornitore^="Gamma"] a.mg-pf-bolla' : '.mg-pf-blocco[data-fornitore^="Gamma"] a.mg-pf-bolla', '.mg-bolla-dentro');
      registro.controlla(`${dove}: «Per fornitore», dalla bolla nel blocco aperto`, fermo(r) && (await blocchi(p)).aperti.join() === 'Gamma Idraulica srl', JSON.stringify({ ...r, ...await blocchi(p) }));

      await vai(t, `${M}/bolle`, '#mg-giorno');
      await p.selectOption('#mg-giorno', 'tutte');
      await p.waitForSelector('.mg-tr-bolla, .mg-riga-bolla');
      await p.waitForTimeout(400);
      if (pc) await p.click('.mg-ordina[data-chiave="fornitoreTesto"]');
      await p.click(pc ? 'tr[data-bolla="504"] td:first-child' : '.mg-riga-bolla[data-bolla="504"]');
      const ordineBolle = await ordine();
      r = await vaiETorna(p, pc ? 'tr[data-bolla="504"] .mg-vai-fornitore' : '.mg-bolla-da .mg-vai-fornitore', APERTO);
      const giorno = await p.$eval('#mg-giorno', x => x.value);
      registro.controlla(`${dove}: «Bolle» con «Tutte» e una bolla aperta`, fermo(r) && giorno === 'tutte' && await ordine() === ordineBolle && await aperta('.mg-aperta[data-bolla]') === '504', JSON.stringify({ ...r, giorno, ordine: await ordine(), aperta: await aperta('.mg-aperta[data-bolla]') }));

      await apri(t, 'ordini', '?ordine=602');
      // Da PC (30/12/2026) si apre la riga della tabella e il collegamento è il fornitore in riga.
      const scelto = pc ? 'tr.mg-tr-ordine.mg-aperta' : '.mg-riga-ordine.mg-aperta';
      await p.click(pc ? 'tr.mg-tr-ordine[data-ordine="601"] > td:nth-child(4)' : '.mg-riga-ordine[data-ordine="601"]');
      await p.waitForSelector(pc ? 'tr.mg-arr-dentro[data-dentro="601"]' : '.mg-legami');
      r = await vaiETorna(p, pc ? 'tr.mg-tr-ordine[data-ordine="601"] .mg-vai-fornitore' : '.mg-legami a', pc ? APERTO : '.mg-bolla-dentro');
      registro.controlla(`${dove}: «Ordini aperti», l'ordine scelto dopo resta aperto`, fermo(r) && await aperta(scelto) === '601', JSON.stringify({ ...r, aperto: await aperta(scelto) }));
    }

    registro.titolo('7 Funzioni di prima: niente chiave, niente collegamento');
    stato.senzaChiave = true;
    await apri(F, 'arrivato');
    const prima = await f.$$eval('[data-carico]', x => ({ righe: x.length, nomi: x.filter(r => /Alfa|Beta|Gamma|Delta/.test(r.innerText)).length, vie: document.querySelectorAll('.mg-vai-fornitore').length }));
    registro.controlla('«Arrivato»: 5 righe col nome, nessun collegamento', prima.righe === 5 && prima.nomi === 5 && prima.vie === 0, JSON.stringify(prima));
    await apri(F, 'ordini', '?ordine=602');
    registro.controlla('«Ordini aperti»: il titolo resta testo', (await titolo()).testo === 'Alfa Laterizi');
    stato.senzaChiave = false;

    registro.titolo('Console');
    registro.controllaConsole([F, L, T].flatMap(x => x.errori));
    for (const x of [F, L, T]) await x.contesto.close();
  },
};
