// Collaudo 158 — I collegamenti del Magazzino: fornitore e ordine, solo per chiave.
// Fonte: richiesta di Francesco del 29/12/2026 («dovrebbe essere tutto collegato»). Banco e dati inventati:
// banco-arrivato.js. Il numero della bolla in «Arrivato» lo prova il 157.
//
// PREVISIONE, scritta prima di girarlo (sul codice di 6e2c283 i casi 1–5 falliscono):
//   1  «Arrivato», PC e telefono: Alfa (41), Beta (42) e Gamma (43) portano a `fornitori?fornitore=<numero>`;
//      Delta, che non ha numero, resta testo (2 righe). Il tocco su Alfa apre il suo blocco, solo quello,
//      e lo porta in vista;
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
      arrivato: 'a[data-apre-bolla], #mg-bolle-non-lette', fornitori: '.mg-pf-blocco', bolle: '.mg-bolla-dentro .mg-sottoriga + .mg-sottoriga', ordini: '.mg-legami',
    };
    const apri = (t, vista, coda = '') => vai(t, `${M}/${vista}${coda}`, pronte[vista]);
    const inVista = (p, sel) => p.$eval(sel, x => { const r = x.getBoundingClientRect(); return r.top >= -1 && r.top < window.innerHeight - 40; }).catch(() => false);
    const tocca = (p, sel) => p.click(sel, { timeout: 3000 }).then(() => true, () => false);
    const blocchi = p => p.$$eval('.mg-pf-blocco', x => ({ tutti: x.length, aperti: x.filter(d => d.open).map(d => d.dataset.fornitore) }));

    registro.titolo('1 «Arrivato»: dal fornitore al suo blocco');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await apri(t, 'arrivato');
      const vie = await p.$$eval('[data-carico]', x => Object.fromEntries(x.map(r => [r.dataset.carico, (r.querySelector('.mg-vai-fornitore') || { getAttribute: () => '' }).getAttribute('href')])));
      registro.controlla(`${dove}: Alfa, Beta e Gamma per numero, Delta testo`, vie[1] === via(41) && vie[3] === via(42) && vie[5] === via(43) && vie[6] === '' && vie[7] === '', JSON.stringify(vie));
      const delta = await p.$eval('[data-carico="6"]', r => r.innerText);
      registro.controlla(`${dove}: il nome di Delta si legge, senza freccia`, /Delta Elettroforniture spa(?! ›)/.test(delta), delta.replace(/\s+/g, ' '));
      const toccato = await tocca(p, '[data-carico="1"] .mg-vai-fornitore');
      await p.waitForSelector('.mg-pf-blocco[open]', { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(200);
      const b = await blocchi(p);
      registro.controlla(`${dove}: si apre Alfa e solo Alfa, in vista`, toccato && b.aperti.join() === 'Alfa Laterizi srl' && b.tutti > 4 && await inVista(p, '.mg-pf-blocco[open]'), JSON.stringify(b));
    }

    registro.titolo('2 «Bolle»: il fornitore');
    await apri(F, 'bolle', '?bolla=501');
    const f = F.pagina;
    const l = L.pagina;
    const colonna = await f.$$eval('tr.mg-tr-bolla', x => Object.fromEntries(x.map(r => { const a = r.children[1].querySelector('a'); return [r.dataset.bolla, a && `${a.getAttribute('href')} ${a.innerText}`]; })));
    registro.controlla('PC: ogni bolla porta al suo fornitore', colonna[501] === `${via(41)} Alfa Laterizi ›` && colonna[504] === `${via(43)} Gamma Idraulica ›` && colonna[505] === `${via(45)} Epsilon Trasporti ›`, JSON.stringify(colonna));
    registro.controlla('PC: il tocco porta a Gamma', await tocca(f, 'tr[data-bolla="504"] .mg-vai-fornitore') && await f.waitForSelector('.mg-pf-blocco[open]', { timeout: 8000 }).then(() => true, () => false) && (await blocchi(f)).aperti.join() === 'Gamma Idraulica srl');
    await apri(L, 'bolle', '?bolla=501');
    const da = await l.$eval('.mg-bolla-da', x => ({ testo: x.innerText.replace(/\s+/g, ' ').trim(), via: (x.querySelector('a') || { getAttribute: () => '' }).getAttribute('href') }));
    registro.controlla('telefono: «Da Alfa Laterizi srl ›» nella bolla aperta', da.testo === 'Da Alfa Laterizi srl ›' && da.via === via(41), JSON.stringify(da));

    registro.titolo('3 «Ordini aperti» da PC: il fornitore nel titolo');
    await apri(F, 'ordini', '?ordine=602');
    const titolo = () => f.$eval('#mg-ordine-titolo', x => ({ testo: x.innerText.trim(), via: (x.querySelector('a') || { getAttribute: () => '' }).getAttribute('href') }));
    const conChiave = await titolo();
    registro.controlla('Alfa si apre', conChiave.testo === 'Alfa Laterizi srl ›' && conChiave.via === via(41), JSON.stringify(conChiave));
    await apri(F, 'ordini', '?ordine=604');
    const senza = await titolo();
    registro.controlla('senza fornitore: testo', senza.testo === 'Fornitore non indicato' && senza.via === '', JSON.stringify(senza));

    registro.titolo('4 «Per fornitore»: dall\'ordine alla sua pagina');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await apri(t, 'fornitori', '?fornitore=43');
      const o = await p.$$eval('.mg-pf-blocco[open] .mg-pf-ordine a.mg-vai-ordine', x => x.map(a => `${a.getAttribute('href')} ${a.innerText}`));
      registro.controlla(`${dove}: l'ordine di Gamma è un collegamento`, o.join() === `${M}/ordini?ordine=601 Ordine del 02/11/2026 · n. ORD2026110201 ›`, o.join());
      registro.controlla(`${dove}: l'ordine evaso non c'è`, (await p.$$('a[href$="ordine=603"]')).length === 0 && (await p.$$('.mg-pf-ordine a.mg-vai-ordine')).length === 11);
      const toccato = await tocca(p, '.mg-pf-blocco[open] a.mg-vai-ordine');
      await p.waitForSelector('.mg-legami', { timeout: 8000 }).catch(() => {});
      await p.waitForTimeout(200);
      const su = dove === 'PC' ? '#mg-ordine-titolo' : '.mg-riga-ordine.mg-aperta';
      const testo = await p.$eval(su, x => x.innerText.replace(/\s+/g, ' ')).catch(() => '');
      registro.controlla(`${dove}: si apre l'ordine di Gamma, in vista`, toccato && testo.startsWith('Gamma Idraulica srl') && await inVista(p, su), testo);
    }

    registro.titolo('5 Nessun collegamento morto');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      const vie = new Set();
      for (const [vista, coda] of [['arrivato', ''], ['fornitori', ''], ['bolle', '?bolla=501'], ['ordini', '?ordine=602']]) {
        await apri(t, vista, coda);
        for (const h of await p.$$eval('#mg-corpo a[href]', x => x.map(a => a.getAttribute('href')))) vie.add(h);
      }
      const morti = [];
      for (const h of vie) {
        const [, vista, chiave, id] = /^#\/magazzino\/MNG\/(\w+)\?(\w+)=(\d+)$/.exec(h) || [];
        const atteso = { bolla: `.mg-aperta[data-bolla="${id}"]`, ordine: `.mg-riga-ordine.mg-aperta[data-ordine="${id}"]`, fornitore: '.mg-pf-blocco[open]' }[chiave];
        if (!vista) { morti.push(h); continue; }
        await p.evaluate(x => { location.hash = '#/home'; location.hash = x; }, h);
        if (!await p.waitForSelector(atteso, { timeout: 5000 }).then(() => true, () => false)) morti.push(h);
      }
      registro.controlla(`${dove}: ${vie.size} indirizzi diversi, tutti aprono la loro cosa`, vie.size >= 18 && morti.length === 0, `morti: ${morti.join(' ')}`);
    }

    registro.titolo('6 Un numero che non c\'è');
    await apri(F, 'fornitori', '?fornitore=999');
    const nessuno = await blocchi(f);
    registro.controlla('l\'elenco resta, tutto chiuso', nessuno.tutti > 4 && nessuno.aperti.length === 0, JSON.stringify(nessuno));

    registro.titolo('8 Misure');
    for (const [largo, t, alto] of [[1536, F, 44], [390, L, 56], [360, T, 56]]) {
      const p = t.pagina;
      for (const [vista, coda] of [['arrivato', ''], ['fornitori', ''], ['bolle', '?bolla=501'], ['ordini', '?ordine=602']]) {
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
          const nuovo = v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a');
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
            testi.push({ n, suo: n.parentElement.closest('.mg-vai-fornitore, .mg-pf-ordine-testa a'), r: [...g.getClientRects()] });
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
            nuovi: visti.filter(v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a')).length,
            piccoli: visti.filter(v => v.x.matches('.mg-vai-fornitore, .mg-pf-ordine-testa a') && (v.r.width < 44 || v.r.height < minimo)).map(nome),
            coperti: coperti.slice(0, 4),
          };
        }, alto);
        const nuovi = vista === 'ordini' && largo < 1024 ? m.nuovi === 0 : m.nuovi > 0;
        registro.controlla(`${largo} ${vista}: niente di lato, comandi ≥ 44 × ${alto}, nessuno coperto, 8 px fra due al tocco, nessun testo sopra un altro`, !m.largo && nuovi && m.piccoli.length === 0 && m.coperti.length === 0 && m.vicini.length === 0 && m.sopra.length === 0, JSON.stringify(m));
      }
    }

    registro.titolo('7 Funzioni di prima: niente chiave, niente collegamento');
    stato.senzaChiave = true;
    await apri(F, 'arrivato');
    const prima = await f.$$eval('[data-carico]', x => ({ righe: x.length, nomi: x.filter(r => /Alfa|Beta|Gamma|Delta/.test(r.innerText)).length, vie: document.querySelectorAll('.mg-vai-fornitore').length }));
    registro.controlla('«Arrivato»: 5 righe col nome, nessun collegamento', prima.righe === 5 && prima.nomi === 5 && prima.vie === 0, JSON.stringify(prima));
    await apri(F, 'ordini', '?ordine=602');
    registro.controlla('«Ordini aperti»: il titolo resta testo', (await titolo()).testo === 'Alfa Laterizi srl');
    stato.senzaChiave = false;

    registro.titolo('Console');
    registro.controllaConsole([F, L, T].flatMap(x => x.errori));
    for (const x of [F, L, T]) await x.contesto.close();
  },
};
