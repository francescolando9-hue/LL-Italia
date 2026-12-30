// Collaudo 157 — «Arrivato» senza prestazioni né noleggi, e dal numero si apre la bolla.
// Fonte: due richieste di Francesco del 29/12/2026, e una del 30/12/2026 («togli solo i noli»). Banco e dati inventati: banco-arrivato.js.
//
// PREVISIONE, scritta prima di girarlo (sul codice di cfde6fc falliscono i casi 1–8):
//   (dal 30/12/2026 da PC una riga per bolla: nel caso 4 la frase va sotto i collegamenti anche
//   da PC, e nel caso 8 le righe sono 6, con 9 articoli)
//   1  da PC «Arrivato» di MNG ha 5 righe su 9: Materiale (3), Minuto e quella senza Natura;
//      le tre Prestazione e il Nolo no. Al telefono le stesse 5;
//   2  l'elenco si vede mentre le bolle si leggono, coi numeri come testo; poi i numeri si aprono
//      e le righe non si spostano, nemmeno al telefono, dove al tocco un collegamento è alto 56;
//   3  n. 100 di Alfa e n. 100 di Gamma portano a due bolle diverse (501 e 504); n. 105 ha due
//      collegamenti (502 e 503), la seconda foto ha solo una Prestazione; n. 77 «senza foto»;
//      n. 88 «foto non trovata», senza collegamento; nessun indirizzo
//      di SharePoint; dopo un riordino i collegamenti restano;
//   4  bolle tagliate: n. 88 «foto non trovata fra le più recenti», anche in «Per fornitore»; foto
//      mancanti della n. 105: una «un'altra foto non trovata», due «altre 2 foto non trovate», col
//      numero vero, e con l'elenco tagliato anche «fra le più recenti». Al telefono la frase sta su una
//      riga sua, subito sotto i collegamenti: la riga cresce di 39 (61 se la frase va a capo). Al PC di 0,
//      e di 43 con l'elenco tagliato, dove la frase lunga va sotto;
//      bolle non lette: le 5 righe restano, nessun collegamento, una frase sola lo dice;
//   5  il tocco apre la bolla nella vista «Bolle» del Magazzino, in evidenza e aperta, con TUTTE
//      le righe, trasporto compreso; «Apri la foto» la mostra nel visore;
//   6  SNZ2.2, solo un trasporto: la frase dice che ci sono solo trasporti, lavorazioni o noleggi,
//      e le bolle non si leggono; MAR, solo un noleggio: la stessa frase, a PC e al telefono, e in «Per
//      fornitore» Zeta resta, col motivo (sul codice di af37546 il noleggio si vede: rosso);
//   7  «Per fornitore»: Alfa 1 materiale; Epsilon resta, senza materiali e con la sua bolla che si
//      apre; Delta: 2 materiali senza il noleggio, n. 77 «senza foto»;
//      si cerca: chi ha solo noleggi si trova per nome, a PC e al telefono; il noleggio no, e la frase
//      parla solo dei materiali. In «Arrivato» da PC il noleggio, e il numero di una bolla di sole
//      prestazioni, danno «Nessun materiale arrivato con …», mai «Nessuna bolla»: la bolla c'è;
//   8  carichi dalla lista (niente Natura): 9 articoli, noleggio compreso, come prima;
//   9  a 390 e a 360: niente di lato, comandi larghi almeno 44 e alti almeno 56; con l'elenco
//      tagliato la frase (n. 88) va a capo intera dopo «·» e ha sopra e sotto lo stesso spazio di
//      quella su una riga (n. 77); nessun errore in console.
const { creaBanco, PC, TELEFONO, STRETTO } = require('./banco-arrivato');

module.exports = {
  nome: '«Arrivato» senza prestazioni né noleggi, e dal numero si apre la bolla',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { stato, vai } = banco;
    const ARRIVATO = '#/magazzino/MNG/arrivato';
    const collegati = p => p.waitForSelector('a[data-apre-bolla], #mg-bolle-non-lette', { timeout: 8000 }).catch(() => {});
    const articoli = p => p.$$eval('[data-carico]', x => x.map(r => (r.querySelector('.mg-arr-nome, .mg-tit') || r).textContent.trim()));
    const numeri = p => p.$$eval('[data-carico]', x => Object.fromEntries(x.map(r => {
      const n = r.querySelector('[data-num-bolla]');
      return [r.dataset.carico, n ? { testo: n.innerText.replace(/\s+/g, ' ').trim(), vie: [...n.querySelectorAll('a')].map(a => a.getAttribute('href')) } : null];
    })));
    const posizioni = p => p.$$eval('[data-carico]', x => x.map(r => Math.round(r.getBoundingClientRect().top)).join(','));
    const via = id => `#/magazzino/MNG/bolle?bolla=${id}`;
    const VISIBILI = ['Blocchi cellulari 30 cm', 'Tasselli e viti', 'Tubo multistrato 20 mm', 'Scatole da incasso', 'Cavo unipolare 2,5 mm²'];

    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const T = await banco.dispositivo('T', STRETTO);
    const f = F.pagina;
    const l = L.pagina;

    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      registro.titolo(`1 e 2 ${dove}: solo i materiali, subito; poi i numeri si aprono`);
      stato.bolle = 'ferme';
      await vai(t, ARRIVATO, '[data-carico]');
      const visti = await articoli(p);
      registro.controlla('5 righe su 9, senza trasporto, taglio, pompaggio e noleggio', visti.join('|') === VISIBILI.join('|'), visti.join('|'));
      const prima = await numeri(p);
      const y = await posizioni(p);
      registro.controlla('mentre le bolle si leggono i numeri sono testo', Boolean(prima[1]) && Object.values(prima).every(n => n && n.vie.length === 0) && /n\. 100$/.test(prima[1].testo), JSON.stringify(prima[1]));
      registro.controlla('«senza foto» si sa già dalla chiave', Boolean(prima[6]) && prima[6].testo.endsWith('n. 77 · senza foto'), JSON.stringify(prima[6]));
      stato.bolle = '';
      if (stato.apriBolle) stato.apriBolle();
      await collegati(p);
      const dopoY = await posizioni(p);
      registro.controlla('le righe non si spostano quando arrivano i collegamenti', y === dopoY, `${y} → ${dopoY}`);

      registro.titolo(`3 ${dove}: ogni numero porta alla sua bolla`);
      const n = await numeri(p);
      registro.controlla('stesso numero, due fornitori, due bolle', Boolean(n[1] && n[5]) && n[1].vie.join() === via(501) && n[5].vie.join() === via(504), JSON.stringify([n[1], n[5]]));
      registro.controlla('due foto: due collegamenti, «foto 1» e «foto 2»', Boolean(n[3]) && n[3].vie.join() === [via(502), via(503)].join() && /n\. 105 · foto 1 › foto 2 ›$/.test(n[3].testo), JSON.stringify(n[3]));
      registro.controlla('chiave senza bolla: la frase, nessun collegamento e niente «senza foto»', Boolean(n[7]) && n[7].vie.length === 0 && n[7].testo.endsWith('n. 88 · foto non trovata'), JSON.stringify(n[7]));
      registro.controlla('«senza foto»: nessun collegamento', Boolean(n[6]) && n[6].vie.length === 0 && n[6].testo.endsWith('senza foto'), JSON.stringify(n[6]));
      const html = await p.$eval('#mg-corpo', x => x.innerHTML);
      registro.controlla('nessun indirizzo di SharePoint', html.includes('data-apre-bolla') && !/sharepoint|BolleInArrivo/i.test(html));
    }
    await f.click('.mg-ordina[data-chiave="fornitore"]').catch(() => {});
    const riordinati = await numeri(f);
    registro.controlla('dopo un riordino i collegamenti restano', (await f.$$('a[data-apre-bolla]')).length === 4 && riordinati[3].vie.length === 2);

    registro.titolo('4 Bolle tagliate, bolle non lette');
    stato.bolle = 'troncate';
    await vai(F, ARRIVATO, '[data-carico]');
    await collegati(f);
    const tagliate = await numeri(f);
    registro.controlla('elenco tagliato: «foto non trovata fra le più recenti»', Boolean(tagliate[7]) && tagliate[7].testo === 'n. 88 · foto non trovata fra le più recenti', JSON.stringify(tagliate[7]));
    await vai(F, '#/magazzino/MNG/fornitori', '.mg-pf-pc');
    await f.click('tr.mg-tr-fornitore[data-fornitore^="Delta"] > td:nth-child(2)');
    const delta = await f.$$eval('.mg-pf-bolla', x => x.map(b => b.textContent.replace(/\s+/g, ' ').trim()).filter(t => t.includes('n. 88')).join());
    registro.controlla('e lo stesso in «Per fornitore»', /foto non trovata fra le più recenti$/.test(delta), delta);
    stato.bolle = '';
    const riga105 = p => p.$eval('[data-carico="3"]', r => {
      const frase = r.querySelector('[data-num-bolla] > a ~ span');
      const testo = document.createRange();
      if (frase) testo.selectNodeContents(frase);
      const vie = [...r.querySelectorAll('[data-num-bolla] > a')].map(a => a.getBoundingClientRect().bottom);
      return { alta: r.getBoundingClientRect().height, righe: frase ? new Set([...testo.getClientRects()].map(x => Math.round(x.top))).size : 0,
        stacco: frase ? Math.round(testo.getBoundingClientRect().top - Math.max(...vie)) : null };
    });
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      stato.bolle = '';
      stato.mancanti = 0;
      await vai(t, ARRIVATO, '[data-carico]');
      await collegati(p);
      const { alta } = await riga105(p);
      for (const [bolle, quante, attesa] of [['', 1, 'un\'altra foto non trovata'], ['', 2, 'altre 2 foto non trovate'],
        ['troncate', 1, 'un\'altra foto non trovata fra le più recenti'], ['troncate', 2, 'altre 2 foto non trovate fra le più recenti']]) {
        stato.bolle = bolle;
        stato.mancanti = quante;
        await vai(t, ARRIVATO, '[data-carico]');
        await collegati(p);
        const perse = (await numeri(p))[3];
        registro.controlla(`${dove}, foto mancanti ${quante}${bolle ? ', elenco tagliato' : ''}: «${attesa}», e le due trovate si aprono`,
          Boolean(perse) && perse.vie.length === 2 && perse.testo === `${dove === 'PC' ? '' : 'bolla '}n. 105 · foto 1 › foto 2 › ${attesa}`, JSON.stringify(perse));
        const m = await riga105(p);
        const cresce = Math.round(m.alta - alta);
        registro.controlla(`${dove}: ${dove === 'PC' ? (bolle ? 'la frase lunga va sotto su due righe, la riga cresce di 51' : 'la frase va sotto i collegamenti, la riga cresce di 29') : 'la frase sta subito sotto i collegamenti e la riga cresce solo di quella'}`,
          dove === 'PC' ? Math.abs(cresce - (bolle ? 51 : 29)) <= 1 : m.righe >= 1 && m.righe <= 2 && Math.abs(m.stacco) <= 2 && Math.abs(cresce - (17 + 22 * m.righe)) <= 1, JSON.stringify({ ...m, cresce }));
      }
    }
    stato.mancanti = 0;
    stato.bolle = 'guaste';
    await vai(F, ARRIVATO, '[data-carico]');
    await collegati(f);
    const guaste = await numeri(f);
    const frase = await f.$eval('#mg-bolle-non-lette', x => x.innerText.trim()).catch(() => '');
    registro.controlla('bolle non lette: 5 righe, nessun collegamento, nessuna frase di troppo sulle righe',
      Object.keys(guaste).length === 5 && Object.values(guaste).every(n => n && n.vie.length === 0) && guaste[7].testo === 'n. 88' && guaste[1].testo === 'n. 100', JSON.stringify(guaste));
    registro.controlla('e una frase sola lo dice', frase === 'Le bolle non si leggono adesso: per aprirle dal numero riapri la pagina.', frase);
    stato.bolle = '';

    registro.titolo('5 Dal numero alla bolla, con tutte le righe e la foto');
    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await vai(t, ARRIVATO, '[data-carico]');
      await collegati(p);
      const cliccato = await p.click('[data-carico="1"] a[data-apre-bolla]', { timeout: 3000 }).then(() => true, () => false);
      await p.waitForFunction(() => /Trasporto in cantiere/.test((document.querySelector('.mg-bolla-dentro') || {}).innerText || ''), null, { timeout: 8000 }).catch(() => {});
      const b = await p.evaluate(() => ({
        hash: location.hash, evidenza: [...document.querySelectorAll('.mg-evidenza')].map(x => x.dataset.bolla).join(), dentro: (document.querySelector('.mg-bolla-dentro') || {}).innerText || '',
      }));
      registro.controlla(`${dove}: la bolla 501 è aperta e in evidenza`, cliccato && b.hash === via(501) && b.evidenza === '501', JSON.stringify(b).slice(0, 200));
      registro.controlla(`${dove}: nel dettaglio anche il trasporto`, /Blocchi cellulari/.test(b.dentro) && /Trasporto in cantiere/.test(b.dentro), b.dentro.replace(/\s+/g, ' '));
      stato.scaricati.length = 0;
      await p.click('.mg-foto-bolla', { timeout: 3000 }).catch(() => {});
      await p.waitForFunction(() => { const i = document.querySelector('#segn-intera img.segn-intera-foto'); return i && i.naturalWidth > 0; }, null, { timeout: 8000 }).catch(() => {});
      registro.controlla(`${dove}: la foto è quella della bolla`, stato.scaricati.join() === '/sites/prova/BolleInArrivo/foto-alfa.jpg' && Boolean(await p.$('#segn-intera img.segn-intera-foto')), stato.scaricati.join());
      await p.click('#intera-chiudi').catch(() => {});
    }

    registro.titolo('6 Un cantiere con soli trasporti, uno con soli noleggi');
    const SOLO = 'Nessun materiale arrivato in questo cantiere: finora solo trasporti, lavorazioni o noleggi.';
    await vai(F, '#/home', '#barra-moduli');
    stato.azioni.length = 0;
    await vai(F, '#/magazzino/SNZ2.2/arrivato', '.mg-vuoto, [data-carico]');
    const vuoto = await f.$eval('.mg-vuoto-frase', x => x.innerText.trim()).catch(() => '');
    registro.controlla('la frase è vera', vuoto === SOLO, vuoto);
    registro.controlla('e le bolle non si leggono', stato.azioni.includes('arrivato') && !stato.azioni.includes('bolle') && vuoto !== '', stato.azioni.join());

    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await vai(t, '#/home', '#vista');
      stato.azioni.length = 0;
      await vai(t, '#/magazzino/MAR/arrivato', '.mg-vuoto, [data-carico]');
      const noli = await p.$eval('.mg-vuoto-frase', x => x.innerText.trim()).catch(() => '');
      registro.controlla(`${dove}, solo un noleggio: la stessa frase, e le bolle non si leggono`, noli === SOLO && !stato.azioni.includes('bolle'), `${noli} ${stato.azioni.join()}`);
      await vai(t, '#/magazzino/MAR/fornitori', '[data-fornitore], .mg-pf-blocco');
      if (dove === 'PC') await p.click('tr.mg-tr-fornitore > td:nth-child(2)');
      const zeta = await p.$eval('#mg-corpo', x => x.textContent.replace(/\s+/g, ' ').trim());
      registro.controlla(`${dove}, «Per fornitore»: Zeta resta, col motivo e senza la piattaforma`,
        /Zeta Sollevamenti/.test(zeta) && zeta.includes('Nessun materiale: solo trasporti, lavorazioni o noleggi') && !/Piattaforma|risulta arrivato/.test(zeta), zeta.slice(0, 300));
    }

    registro.titolo('7 «Per fornitore»');
    await vai(F, '#/magazzino/MNG/fornitori', '.mg-pf-pc');
    // Da PC (30/12/2026) una riga aperta alla volta: si aprono una dopo l'altra.
    const blocchi = {};
    for (const nome of await f.$$eval('tr.mg-tr-fornitore', x => x.map(r => r.dataset.fornitore))) {
      await f.click(`tr.mg-tr-fornitore[data-fornitore="${nome}"] > td:nth-child(2)`);
      blocchi[nome.split(' ')[0]] = await f.$eval(`tr.mg-tr-fornitore[data-fornitore="${nome}"]`, r => {
        const b = r.nextElementSibling;
        return {
          quanti: r.cells[1].textContent.trim(), materiali: b.querySelectorAll('[data-materiale]').length,
          frase: b.querySelector('.mg-pf-sez-materiali').textContent.replace(/\s+/g, ' ').trim(),
          vie: [...b.querySelectorAll('a.mg-pf-bolla')].map(a => a.getAttribute('href')).join(), bolle: [...b.querySelectorAll('.mg-pf-bolla')].map(a => a.textContent.replace(/\s+/g, ' ').trim()).join(' | '),
        };
      });
    }
    registro.controlla('Alfa: 1 materiale arrivato', blocchi.Alfa.materiali === 1 && blocchi.Alfa.quanti === '1', JSON.stringify(blocchi.Alfa));
    registro.controlla('Epsilon: nessun materiale, detto col motivo, e la sua bolla si apre',
      Boolean(blocchi.Epsilon) && blocchi.Epsilon.materiali === 0 && blocchi.Epsilon.quanti === '—' && blocchi.Epsilon.frase === 'Nessun materiale: solo trasporti, lavorazioni o noleggi.' && blocchi.Epsilon.vie === via(505), JSON.stringify(blocchi.Epsilon));
    registro.controlla('Beta: le due foto della bolla, tutte e due da aprire', blocchi.Beta.vie.split(',').sort().join() === [via(502), via(503)].join(), blocchi.Beta.vie);
    registro.controlla('Delta: 2 materiali, il noleggio no', blocchi.Delta.materiali === 2 && blocchi.Delta.quanti === '2', JSON.stringify(blocchi.Delta));
    registro.controlla('Delta: n. 77 «senza foto», n. 88 «non trovata»', blocchi.Delta.vie === '' && /n\. 77 · 03\/12(\/2026)?\s?senza foto/.test(blocchi.Delta.bolle) && /n\. 88 · 02\/12(\/2026)?\s?foto non trovata/.test(blocchi.Delta.bolle), blocchi.Delta.bolle);
    const somma = Object.values(blocchi).reduce((s, b) => s + b.materiali, 0);
    registro.controlla('i materiali dei blocchi sono quanti le righe di «Arrivato»: 5', somma === 5, String(somma));

    for (const [dove, t] of [['PC', F], ['telefono', L]]) {
      const p = t.pagina;
      await vai(t, '#/magazzino/MAR/fornitori', '#mg-pf-cerca');
      const cerca = async v => { await p.fill('#mg-pf-cerca', v); await p.waitForTimeout(150); return p.$eval('#mg-pf-blocchi', x => x.textContent.replace(/\s+/g, ' ').trim()); };
      const perNome = await cerca('zeta');
      registro.controlla(`${dove}: chi ha solo noleggi si trova per nome`, /Zeta Sollevamenti/.test(perNome) && !/Nessun fornitore/.test(perNome), perNome.slice(0, 200));
      const perNolo = await cerca('piattaforma');
      registro.controlla(`${dove}: il noleggio cercato non si trova, e la frase parla di fornitori e materiali`, perNolo === 'Nessun fornitore o materiale con «piattaforma».', perNolo.slice(0, 200));
    }
    await vai(F, ARRIVATO, '#mg-arr-cerca');
    for (const v of ['trabattello', '300']) {
      await f.fill('#mg-arr-cerca', v);
      const niente = await f.$eval('.mg-arr-niente', x => x.textContent.trim()).catch(() => '');
      registro.controlla(`«Arrivato», si cerca «${v}»: nessun materiale, non «nessuna bolla»`, niente === `Nessun materiale arrivato con «${v}».`, niente);
    }

    registro.titolo('8 Dalla lista, senza Natura: come prima');
    stato.archivio = 'lista';
    await vai(F, ARRIVATO, '[data-carico]');
    await collegati(f);
    // Da PC una riga per bolla (30/12/2026): 6 bolle per i 9 carichi, le due foto della n. 105 insieme.
    const otto = await f.$$eval('tr.mg-arr-riga', x => x.map(r => 1 + Number((r.textContent.match(/\+ (\d+) artic/) || [0, 0])[1])));
    registro.controlla('6 bolle con 9 articoli, coi collegamenti', otto.length === 6 && otto.reduce((a, b) => a + b, 0) === 9 && (await f.$$('a[data-apre-bolla]')).length >= 5, JSON.stringify(otto));
    stato.archivio = 'database';

    registro.titolo('9 Telefono: misure');
    for (const [t, larghezza] of [[L, 390], [T, 360]]) {
      await vai(t, ARRIVATO, '[data-carico]');
      await collegati(t.pagina);
      const m = await t.pagina.evaluate(() => ({
        largo: document.documentElement.scrollWidth > window.innerWidth + 1,
        vie: document.querySelectorAll('#vista a[data-apre-bolla]').length,
        piccoli: [...document.querySelectorAll('#vista a, #vista button, #vista select')].filter(x => x.offsetParent !== null)
          .map(x => { const r = x.getBoundingClientRect(); return { n: x.innerText.trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(r => r.w < 44 || r.h < 56),
        tagliati: [...document.querySelectorAll('.mg-num-bolla, .mg-num-bolla > *')].filter(x => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).display !== 'inline').length,
      }));
      registro.controlla(`${larghezza}: niente di lato né tagliato, 4 collegamenti, nessun comando sotto 44 × 56`, !m.largo && m.vie === 4 && m.piccoli.length === 0 && m.tagliati === 0, JSON.stringify(m));
      stato.bolle = 'troncate';
      await vai(t, ARRIVATO, '[data-carico]');
      await collegati(t.pagina);
      const spazi = await t.pagina.evaluate(() => [6, 7].map(id => {
        const riga = document.querySelector(`[data-carico="${id}"]`);
        const numero = riga && riga.querySelector('[data-num-bolla]');
        if (!numero) return null;
        const testo = document.createRange();
        testo.selectNodeContents(numero.querySelector('span'));
        const r = testo.getBoundingClientRect();
        const righe = [...testo.getClientRects()].filter(x => x.width > 1);
        const frase = numero.querySelector('.mg-num-frase');
        return { righe: new Set(righe.map(x => Math.round(x.top))).size, intera: Boolean(frase) && frase.getClientRects().length === 1 && frase.getBoundingClientRect().height < 30,
          sopra: Math.round((r.top - numero.previousElementSibling.getBoundingClientRect().bottom) * 10) / 10, sotto: Math.round((riga.getBoundingClientRect().bottom - r.bottom) * 10) / 10 };
      }));
      const [una, due] = spazi;
      registro.controlla(`${larghezza}: la frase su due righe ha lo stesso spazio di quella su una`,
        Boolean(una && due) && una.righe === 1 && due.righe === 2 && due.intera && Math.abs(una.sopra - due.sopra) <= 1 && Math.abs(una.sotto - due.sotto) <= 1, JSON.stringify(spazi));
    }

    stato.bolle = '';

    registro.titolo('Console');
    // Il 502 delle bolle è voluto (caso 4): il browser lo scrive da sé.
    registro.controllaConsole([F, L, T].flatMap(x => x.errori), ['502']);
    for (const x of [F, L, T]) await x.contesto.close();
  },
};
