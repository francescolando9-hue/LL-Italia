// Collaudo 174 — «Arrivato › Per materiale»: quanto è arrivato di ogni materiale, e con quali bolle?
// Fonte: richiesta di Francesco del 30/12/2026, decisioni e tavole del Designer (`202612301446`).
// Banco: banco-arrivato.js; la risposta di `materiali` è quella vera, su righe INVENTATE.
//
// MNG: COLLA di Alfa in sacchi (20 + 5,5 + 10, bolle 100, 100 e 90) e in bancali (1); RETE di Beta;
// GUAINA di Alfa, una riga su due senza quantità; SEC, minuto; Sabbia senza codice, di Beta; un nolo.
//
// PREVISIONE, scritta prima di girarlo:
//   1  da «Arrivato» si passa a «Per materiale» e ritorno; la frase in testa è nelle due viste;
//   2  da PC: Materiale 4, minuto 1, senza codice 1; COLLA «35,5 sacchi», 2 consegne; una consegna sola
//      ha la bolla già sulla riga; aperta, la bolla 100 è scritta una volta per due righe; niente nolo;
//   3  filtro Murature: COLLA «30 sacchi», la frase, «3 di 6 materiali»; si toglie da solo;
//   4  ricerca senza risultato: la frase e «Togli la ricerca»;
//   5  dalla bolla si torna indietro: filtro e riga aperta come prima;
//   6  al telefono: fase e fornitore dietro «Filtri», «Filtri · 1»; un avviso sulla riga chiusa, tutti
//      su quella aperta; comandi alti almeno 56; niente di lato a 390 e a 360; la descrizione si legge
//      intera anche a riga chiusa: due lastre diverse solo per lo spessore si distinguono senza aprire;
//      da PC, con una descrizione lunga aperta, nessuna parola delle consegne si spezza, e il riquadro
//      «non disponibili» è staccato dalle linguette (difetti visti nelle schermate del 30/12);
//      numero e unità non si staccano («13 mm»), né la misura («1200 × 3000 mm»), anche a 1024; da PC la consegna sola senza foto sta su due righe al
//      più, nessuna col punto in fondo;
//   7  funzioni di prima (400) e carichi sulla lista (409): la frase, e «Per data» si apre;
//   8  da PC a 1024 e a 1920 niente di lato; chiaro e scuro; nessun errore in console.
const path = require('path');
const { pathToFileURL } = require('url');
const { creaBanco, PC, TELEFONO, STRETTO } = require('./banco-arrivato');

const RIGHE = [
  { Id: 1, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 20, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-20', Fase: 'Murature', IdClient: 'foto-alfa' },
  { Id: 2, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 5.5, Unita: 'sacco', Bolla: '100', Giorno: '2026-12-20', Fase: 'Impianti', IdClient: 'foto-alfa', Proposto: true },
  { Id: 3, Articolo: 'Colla per blocchi, sacco da 25 kg', Codice: 'COLLA', Quantita: 10, Unita: 'sacco', Bolla: '90', Giorno: '2026-11-24', Fase: 'Murature', IdClient: 'foto-gamma' },
  { Id: 4, Articolo: 'Colla per blocchi', Codice: 'COLLA', Quantita: 1, Unita: 'bancale', Bolla: '101', Giorno: '2026-12-21', Fase: 'Impianti', IdClient: 'foto-beta-1' },
  { Id: 5, Articolo: 'Rete inventata per intonaco esterno, rotolo da 1200 × 3000 mm', Codice: 'RETE', Quantita: 150, Unita: 'm²', Bolla: '105', Fase: 'Impianti', Fornitore: 'BETA' },
  { Id: 6, Articolo: 'Guaina', Codice: 'GUAINA', Quantita: 12, Unita: 'pz', Bolla: '110', Fase: 'Murature' },
  { Id: 7, Articolo: 'Guaina', Codice: 'GUAINA', Quantita: null, Unita: 'pz', Bolla: '110', Fase: 'Murature', Proposto: true },
  { Id: 8, Articolo: 'Secchi', Codice: 'SEC', Quantita: 20, Unita: 'pz', Natura: 'Minuto', Fase: 'Impianti' },
  { Id: 9, Articolo: 'Sabbia lavata', Codice: null, Quantita: 12, Unita: 'm³', Bolla: '300', Fase: 'Murature', IdClient: 'foto-epsilon', Proposto: true, Fornitore: 'BETA' },
  { Id: 10, Articolo: 'Trabattello', Codice: 'NOLO1', Quantita: 3, Unita: 'giorni', Natura: 'Nolo' },
];

// Diverse solo in fondo al nome: col codice e senza.
const LASTRA = 'Lastra inventata in cartongesso idrorepellente per ambienti umidi, bordo assottigliato, 1200 × 3000 mm, spessore';
const LASTRE = [['L13', 13], ['L15', 15], [null, 18], [null, 20]].map(([Codice, mm], i) => (
  { Id: 21 + i, Articolo: `${LASTRA} ${mm} mm`, Codice, Quantita: 1240.5, Unita: 'm²', Bolla: `B/${mm}`, Fase: 'Murature', Fornitore: 'BETA' }));

module.exports = {
  nome: '«Arrivato › Per materiale»: quanto è arrivato di ogni materiale, e con quali bolle?',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { vai } = banco;
    const imp = f => import(pathToFileURL(path.join(__dirname, '..', 'funzioni', f)).href);
    const { vistaMateriali } = await imp('src/magazzino.js');
    const { righeDalDatabase } = await imp('collaudi/magazzino-materiali-righe.js');
    const somme = vistaMateriali(await righeDalDatabase(RIGHE));
    const soloLastre = vistaMateriali(await righeDalDatabase(LASTRE));
    let inVista = somme;
    let rifiuto = null;
    const altro = flow.stato.risposte;
    let perData = null;
    let ordiniData = [];
    flow.stato.risposte = async (d, n, url) => (perData && url.startsWith('/magazzino') && d && ['arrivato', 'ordini'].includes(d.azione)
      ? { stato: 200, corpo: { esito: 'ok', commessa: 'MNG', troncato: false, letto: new Date().toISOString(), ...(d.azione === 'ordini' ? { ordini: ordiniData } : { carichi: perData }) } }
      : url.startsWith('/magazzino') && d && d.azione === 'materiali'
      ? rifiuto || { stato: 200, corpo: { esito: 'ok', commessa: 'MNG', letto: new Date().toISOString(), ...inVista } } : altro(d, n, url));

    const VISTA = '#/magazzino/MNG/arrivato?per=materiale';
    const VOCE = '[data-materiale]';
    const testo = (p, sel) => p.$eval(sel, x => x.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
    const collegati = p => p.waitForSelector('a[data-apre-bolla]', { timeout: 8000 }).catch(() => {});
    const diLato = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const FRASE = 'È il materiale arrivato, non la giacenza: usato, reso e spostato non sono tolti.';
    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const T = await banco.dispositivo('T', STRETTO);
    const f = F.pagina;
    const l = L.pagina;

    registro.titolo('1 Le due viste');
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-linguetta');
    const inData = await testo(f, '#mg-scritta-arrivato');
    await f.click('.mg-linguetta:nth-child(2)');
    await f.waitForSelector(VOCE, { timeout: 20000 });
    registro.controlla('si passa a «Per materiale», con la stessa frase', inData === FRASE && (await testo(f, '#mg-scritta-arrivato')) === FRASE && (await testo(f, '.mg-linguetta[aria-current]')) === 'Per materiale', inData);

    registro.titolo('2 Da PC');
    await collegati(f);
    const teste = await f.$$eval('.mg-scheda-testa h2', x => x.map(h => h.textContent.replace(/\s+/g, ' ').trim()));
    registro.controlla('tre schede coi loro numeri', teste.join('|') === 'Materiale · 4|Materiale minuto · 1|Senza codice · 1', teste.join('|'));
    const righe = () => f.$$eval('tr[data-materiale]', x => x.map(r => [...r.cells].map(c => c.innerText.replace(/\s+/g, ' ').trim())));
    const sacchi = (await righe()).find(r => /^[\d.,]+ sacchi/.test(r[3])) || [];
    registro.controlla('COLLA: 35,5 sacchi in 2 consegne, coi due avvisi', /^35,5 sacchi fase da confermare su 1 riga anche in bancali, su un'altra riga$/.test(sacchi[3]) && sacchi[4] === '2 consegne', sacchi.join(' | '));
    const bancale = (await righe()).find(r => r[3].startsWith('1 bancale')) || [];
    registro.controlla('una consegna sola: la bolla è già sulla riga', /^1 · n\. 101 ›$/.test(bancale[4] || ''), bancale.join(' | '));
    registro.controlla('il nolo non c\'è', !/Trabattello/.test(await testo(f, '#mg-corpo')));
    await f.click('tr[data-materiale="m3"] > td:first-child');
    const dentro = await f.$$eval('.mg-mat-righe tbody tr', x => x.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    registro.controlla('aperta: tre righe, la bolla 100 scritta una volta', dentro.length === 3 && dentro.filter(r => r.includes('n. 100')).length === 1 && /sacco da 25 kg/.test(dentro[2]), dentro.join(' | '));
    const troncati = await f.$$eval('.mg-materiali td', x => x.filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent.trim()));
    registro.controlla('niente esce dalla sua colonna', troncati.length === 0, troncati.join(' | '));

    registro.titolo('3 Il filtro della fase');
    await f.selectOption('#mg-mat-fase', 'Murature');
    const filtrata = (await righe()).find(r => /^[\d.,]+ sacchi/.test(r[3])) || [];
    registro.controlla('COLLA di Murature: 30 sacchi, 2 consegne, nessun avviso', filtrata[3] === '30 sacchi' && filtrata[4] === '2 consegne', filtrata.join(' | '));
    registro.controlla('la frase e il conto', /quantità, consegne e date contano le sue righe\.$/.test(await testo(f, '.mg-mat-frase')) && (await testo(f, '.mg-mat-conto')) === '3 di 6 materiali', await testo(f, '#mg-mat-accesi'));

    registro.titolo('5 Alla bolla e ritorno');
    await f.click('.mg-mat-righe a[data-apre-bolla]');
    await f.waitForSelector('.mg-bolla-dentro', { timeout: 8000 }).catch(() => {});
    await f.goBack();
    await f.waitForSelector(VOCE, { timeout: 20000 });
    registro.controlla('filtro e riga aperta come prima', (await f.$eval('#mg-mat-fase', x => x.value)) === 'Murature' && (await f.$$('.mg-mat-righe')).length === 1);
    await f.click('[data-togli="fase"]');
    registro.controlla('il filtro si toglie da solo', (await righe()).length === 5 && await f.$('.mg-mat-frase') === null);

    registro.titolo('4 Niente trovato');
    await f.fill('#mg-mat-cerca', 'piastrelle');
    registro.controlla('la frase', (await testo(f, '.mg-vuoto-frase')) === 'Nessun materiale con «piastrelle».');
    await f.click('.mg-vuoto [data-togli="cerca"]');
    registro.controlla('«Togli la ricerca» riporta tutto', (await righe()).length === 5 && (await f.inputValue('#mg-mat-cerca')) === '');

    registro.titolo('6 Al telefono');
    for (const [largo, t] of [[390, L], [360, T]]) {
      const p = t.pagina;
      await vai(t, VISTA, VOCE);
      await collegati(p);
      registro.controlla(`${largo}: i filtri sono chiusi`, !(await p.isVisible('#mg-mat-fase')) && (await testo(p, '#mg-mat-filtri')) === 'Filtri');
      const chiusa = await p.$$eval('[data-materiale="m6"] .mg-mat-avviso, [data-materiale="m7"] .mg-mat-avviso', x => x.map(a => a.textContent));
      registro.controlla(`${largo}: chiusa, solo l'avviso più importante`, chiusa.join('|') === 'Totale incompleto: 1 riga senza quantità.', chiusa.join('|'));
      await p.click('[data-materiale="m3"] .mg-mat-apri');
      const aperta = await testo(p, '[data-materiale="m3"]');
      registro.controlla(`${largo}: aperta, tutti gli avvisi e le consegne`, /fase da confermare su 1 riga/.test(aperta) && /anche in bancali, su un'altra riga/.test(aperta) && /bolla n\. 100/.test(aperta), aperta);
      await p.click('#mg-mat-filtri');
      await p.selectOption('#mg-mat-fase', 'Murature');
      registro.controlla(`${largo}: «Filtri · 1»`, (await testo(p, '#mg-mat-filtri')) === 'Filtri · 1');
      const bassi = await p.$$eval('#mg-corpo :is(button, a, select, input)', x => x.filter(b => b.offsetParent && b.getBoundingClientRect().height < 51).map(b => `${b.textContent.trim().slice(0, 30)} ${Math.round(b.getBoundingClientRect().height)}`));
      registro.controlla(`${largo}: comandi alti almeno 56 (campi 52 nel riquadro da 56)`, bassi.length === 0, bassi.join(' | '));
      registro.controlla(`${largo}: niente di lato`, await diLato(p) <= 0, String(await diLato(p)));
    }

    registro.titolo('6 bis Al telefono la descrizione si legge intera, a riga chiusa');
    inVista = soloLastre;
    for (const [largo, t] of [[390, L], [360, T]]) {
      const p = t.pagina;
      await vai(t, '#/magazzino/MNG/arrivato', '.mg-linguetta');
      await vai(t, VISTA, VOCE);
      // Il testo tagliato nella pagina c'è ancora: si guarda dove cadono le ultime parole.
      const nomi = await p.$$eval('#mg-mat-elenco .mg-mat-nome', x => x.map(n => {
        const parole = n.firstChild;
        const fine = document.createRange();
        fine.setStart(parole, parole.length - 5);
        fine.setEnd(parole, parole.length);
        const misura = document.createRange();
        const da = parole.data.indexOf('1200');
        misura.setStart(parole, da);
        misura.setEnd(parole, da + '1200 × 3000 mm'.length);
        const a = fine.getBoundingClientRect();
        const b = n.getBoundingClientRect();
        return { fine: fine.toString().replace('\u00a0', ' '), unita: fine.getClientRects().length === 1, misura: misura.getClientRects().length === 1, siVede: a.bottom <= b.bottom + 1 && a.right <= b.right + 1 && n.scrollHeight <= n.clientHeight + 1 };
      }));
      registro.controlla(`${largo}: nessuna riga aperta`, (await p.$$('[aria-expanded="true"]')).length === 0);
      registro.controlla(`${largo}: quattro lastre, lo spessore si vede su tutte`, nomi.map(n => n.fine).sort().join('|') === '13 mm|15 mm|18 mm|20 mm' && nomi.every(n => n.siVede), JSON.stringify(nomi));
      registro.controlla(`${largo}: «13 mm» e «1200 × 3000 mm» non si staccano`, nomi.length === 4 && nomi.every(n => n.unita && n.misura), JSON.stringify(nomi));
      registro.controlla(`${largo}: coi nomi lunghi niente di lato`, await diLato(p) <= 0, String(await diLato(p)));
    }

    registro.titolo('6 ter Da PC: con la descrizione lunga aperta le parole restano intere');
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-linguetta');
    await vai(F, VISTA, VOCE);
    await collegati(f);
    for (const larga of [1024, 1366, 1536, 1920]) {
      await f.setViewportSize({ width: larga, height: 900 });
      // Le righe vere del testo: numeri con la loro unità, e la cella della consegna sola senza foto.
      const viste = await f.$$eval('tr.mg-arr-riga', x => x.map(tr => {
        const righeDi = nodo => {
          const giro = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT);
          const righe = new Map();
          for (let n = giro.nextNode(); n; n = giro.nextNode()) {
            for (let i = 0; i < n.data.length; i += 1) {
              const r = document.createRange();
              r.setStart(n, i);
              r.setEnd(n, i + 1);
              const q = r.getClientRects()[0];
              if (!q || q.width === 0) continue;
              const riga = Math.round(q.bottom / 8);
              righe.set(riga, (righe.get(riga) || '') + n.data[i]);
            }
          }
          return [...righe.values()].map(t => t.replace(/\s+/g, ' ').trim());
        };
        return { nome: righeDi(tr.cells[0]), bolla: righeDi(tr.cells[4]) };
      }));
      registro.controlla(`${larga}: «13 mm» e «1200 × 3000 mm» non si staccano`, viste.length === 4 && viste.every(v => v.nome.some(t => t.includes('1200 × 3000 mm')) && /\d mm$/.test(v.nome[v.nome.length - 1]) && !v.nome.some(t => /^mm/.test(t))), JSON.stringify(viste.map(v => v.nome.slice(-3))));
      // A 1024 la colonna è stretta e la frase va su due righe: si guarda da 1366 in su.
      if (larga === 1024) continue;
      registro.controlla(`${larga}: senza foto due righe al più, senza il punto in fondo`, viste.length === 4 && viste.every(v => v.bolla.length <= 2 && /n\. B\/\d+$/.test(v.bolla[0]) && v.bolla[1] === 'foto non trovata') && viste.filter(v => v.bolla[0].startsWith('1 · ')).length === 2, JSON.stringify(viste.map(v => v.bolla)));
    }
    await f.setViewportSize(PC.viewport);
    await f.click('tr[data-materiale] > td:first-child');
    const spezzate = await f.$$eval('.mg-mat-righe tbody td', x => x.flatMap(td => {
      const giro = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
      const rotte = [];
      for (let n = giro.nextNode(); n; n = giro.nextNode()) {
        for (const m of n.data.matchAll(/\S+/g)) {
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map(q => Math.round(q.top))).size > 1) rotte.push(m[0]);
        }
      }
      return rotte;
    }));
    registro.controlla('nessuna parola spezzata nelle consegne', (await f.$$('.mg-mat-righe tbody td')).length === 5 && spezzate.length === 0, spezzate.join(' | '));
    inVista = somme;
    rifiuto = { stato: 409, corpo: { esito: 'materiali_non_disponibili' } };
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-linguetta');
    await vai(F, VISTA, '.mg-mat-info');
    const stacco = await f.evaluate(() => Math.round(document.querySelector('.mg-mat-info').getBoundingClientRect().top - document.querySelector('.mg-linguette').getBoundingClientRect().bottom));
    registro.controlla('da PC il riquadro è staccato dalle linguette', stacco >= 12, String(stacco));

    registro.titolo('7Funzioni di prima, e carichi sulla lista');
    for (const [nome, r] of [['400', { stato: 400, corpo: { esito: 'payload_incompleto', campo: 'azione' } }], ['409', { stato: 409, corpo: { esito: 'materiali_non_disponibili' } }]]) {
      rifiuto = r;
      await vai(L, VISTA, '.mg-mat-info, .mg-avviso');
      const detto = await testo(l, '.mg-mat-info');
      registro.controlla(`${nome}: la frase, senza «avvisa Francesco»`, detto === 'Totali per materiale non ancora disponibili: le singole righe sono in «Per data» ›.', detto);
      await l.click('.mg-mat-via', { timeout: 3000 }).catch(() => {});
      await l.waitForSelector('.mg-riga[data-carico]', { timeout: 8000 }).catch(() => {});
      registro.controlla(`${nome}: «Per data» si apre`, (await testo(l, '.mg-linguetta[aria-current]')) === 'Per data' && (await l.$$('.mg-riga[data-carico]')).length > 0);
    }
    rifiuto = null;

    registro.titolo('7 bis Le quantità, scritte in un modo solo in tutto il Magazzino');
    const caricoData = (id, articolo, quantita, unita) => ({ id, idClient: `prova-${id}`, articolo, quantita, unita, fornitore: 'Alfa Laterizi srl', idFornitore: 41, bolla: `N${id}`, fase: 'Murature', natura: 'Materiale', arrivato: '2026-12-08' });
    perData = [caricoData(801, 'Colla per blocchi', 140, 'sacco'), caricoData(802, 'Paraspigoli zincati', null, 'pz'), caricoData(803, 'Sabbia lavata inventata, sp. 10 mm', 0.1234, 'm³'), caricoData(804, 'Elettroventilatore precablato', null, 'pz'), caricoData(805, 'Malta inventata', 1250.5, 'sacco')];
    const rigaOrdine = (articolo, ordinata, arrivata, unita) => ({ articolo, ordinata, arrivata, manca: ordinata === null ? null : Math.max(0, ordinata - arrivata), unita });
    ordiniData = [{ id: 901, data: '2026-12-01', numero: 'ORD-901', fornitore: 'Alfa Laterizi srl', idFornitore: 41, consegnaPrevista: null, arrivate: 0,
      righe: [rigaOrdine('Colla per blocchi', 10, 4, 'sacco'), rigaOrdine('Malta inventata dal nome lungo', null, 1250.5, 'sacco'), rigaOrdine('Mattoni', 1, 0, 'bancale'), rigaOrdine('Malta', 2500.5, 1250.5, 'sacco')] }];
    // Ogni scritta: su quante righe sta, e se esce dal riquadro che la contiene.
    const misura = (p, sel, dentro) => p.$$eval(sel, (x, d) => x.map(n => {
      const r = document.createRange(); r.selectNodeContents(n);
      const q = [...r.getClientRects()].filter(y => y.width > 0); const c = n.closest(d).getBoundingClientRect(); const b = r.getBoundingClientRect();
      return { testo: n.textContent.replace(/\s+/g, ' ').trim(), righe: new Set(q.map(y => Math.round(y.top))).size, dentro: b.left >= c.left - 0.5 && b.right <= c.right + 0.5, largo: Math.round(b.width) };
    }), dentro);
    const intere = x => x.length > 0 && x.every(y => y.righe === 1 && y.dentro);
    const ATTESE = '140 sacchi|Quantità non indicata|0,1234 m³|Quantità non indicata|1.250,5 sacchi';
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-tabella tbody tr');
    const daPc = await f.$$eval('.mg-arr-riga .mg-arr-quanto', x => x.map(q => q.textContent.replace(/\s+/g, ' ')).join('|'));
    // Lo stesso giorno: da PC l'ordine delle righe è un altro, contano le scritte.
    registro.controlla('da PC', daPc.split('|').sort().join('|') === ATTESE.split('|').sort().join('|'), daPc);
    for (const [nome, d] of [['390', L], ['360', T]]) {
      await vai(d, '#/magazzino/MNG/arrivato', '.mg-riga[data-carico]');
      const q = await d.pagina.$$eval('.mg-riga[data-carico]', x => x.map(r => {
        const n = r.querySelector('.mg-q'); const t = r.querySelector('.mg-tit'); const a = n.getBoundingClientRect(); const b = r.getBoundingClientRect();
        const testo = document.createRange(); testo.selectNodeContents(t);
        return { testo: n.textContent.replace(/\s+/g, ' '), dentro: a.right <= b.right + 0.5 && a.height < 40 && (testo.getBoundingClientRect().right <= a.left || r.querySelector('.mg-corpo-riga').getBoundingClientRect().bottom <= a.top + 0.5) };
      }));
      registro.controlla(`al telefono, ${nome}: le stesse scritte, su una riga, che non coprono il nome`, q.map(x => x.testo).join('|') === ATTESE && q.every(x => x.dentro) && await diLato(d.pagina) <= 0, JSON.stringify(q));
      const DI = '4 di 10 sacchi|1.250,5 sacchi · ordinato non indicato|0 di 1 bancale|1.250,5 di 2.500,5 sacchi';
      await vai(d, '#/magazzino/MNG/ordini', '.mg-riga-ordine');
      await d.pagina.click('.mg-riga-ordine');
      const o = await misura(d.pagina, '.mg-sotto-righe .mg-sottoriga > .mg-sec', '.mg-sottoriga');
      registro.controlla(`${nome}, righe degli ordini`, o.map(x => x.testo).join('|') === DI && o.every(x => x.dentro) && await diLato(d.pagina) <= 0, JSON.stringify(o));
      await vai(d, '#/magazzino/MNG/fornitori', '.mg-pf-blocco');
      await d.pagina.click('.mg-pf-testa');
      const pf = await misura(d.pagina, '.mg-pf-riga .mg-q', '.mg-riga');
      registro.controlla(`${nome}, «Per fornitore»`, pf.length === 5 && intere(pf) && await diLato(d.pagina) <= 0, JSON.stringify(pf));
    }
    for (const larga of [1024, 1536]) {
      await f.setViewportSize({ width: larga, height: 900 });
      await vai(F, '#/magazzino/MNG/arrivato', '.mg-tabella tbody tr');
      const date = await misura(f, 'tr[data-arrivo] > td:first-child', 'td');
      registro.controlla(`${larga}, «Per data»: la data intera, su una riga`, date.length === 5 && intere(date), JSON.stringify(date));
      if (larga === 1024) {
        const nomi = await f.$$eval('tr[data-arrivo] .mg-arr-nome', x => x.map(n => [n.textContent, n.scrollHeight <= n.clientHeight + 1 && n.scrollWidth <= n.clientWidth + 1]));
        registro.controlla('1024, «Per data»: il nome sta su due righe, intero', nomi.length === 5 && nomi.every(n => n[1]), JSON.stringify(nomi));
      }
      await vai(F, '#/magazzino/MNG/fornitori', '.mg-pf-pc');
      await f.click('tr.mg-tr-fornitore > td:nth-child(2)');
      const teste = await f.$$eval('.mg-pf-materiali th', x => x.map(h => h.textContent).join('|'));
      const pf = await misura(f, '.mg-pf-materiali .mg-arr-quanto', 'td');
      registro.controlla(`${larga}, «Per fornitore»: una colonna sola, su una riga`, teste === 'Materiale|Quantità|Ultimo arrivo' && pf.length === 5 && intere(pf), `${teste} · ${JSON.stringify(pf)}`);
      await vai(F, '#/magazzino/MNG/ordini', 'tr.mg-tr-ordine');
      await f.click('tr.mg-tr-ordine > td:nth-child(4)');
      const celle = await misura(f, '.mg-arr-articoli tbody td:not(:first-child)', 'td');
      registro.controlla(`${larga}, «Ordini aperti»: l'unità una volta, al plurale; «non indicato» e «—»`,
        celle.map(x => x.testo).join('|') === '10|4|6|sacchi|non indicato|1.250,5|—|sacchi|1|0|1|bancali|2.500,5|1.250,5|1.250|sacchi' && intere(celle), JSON.stringify(celle));
    }
    perData = null;

    registro.titolo('8 Larghezze e tema scuro');
    for (const larga of [1024, 1920]) {
      await f.setViewportSize({ width: larga, height: 900 });
      await vai(F, VISTA, VOCE);
      registro.controlla(`${larga}: la pagina non scorre di lato`, await diLato(f) <= 0, String(await diLato(f)));
      const inizi = await f.evaluate(() => ['.vista > .titolo-pagina', '.mg-largo'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().left)));
      registro.controlla(`${larga}: il titolo parte dove parte il contenuto`, inizi[0] === inizi[1], inizi.join(' e '));
    }
    const S = await banco.dispositivo('S', PC, 'scuro');
    await vai(S, VISTA, VOCE);
    const colori = await S.pagina.evaluate(() => { const c = s => getComputedStyle(document.querySelector(s)); return [c('.mg-mat-incompleto').color, c('.mg-scheda').backgroundColor]; });
    registro.controlla('scuro: l\'avviso ha il colore chiaro dell\'attesa', colori[0] === 'rgb(252, 224, 166)', colori.join(' su '));

    registro.titolo('Console');
    // Il 400 e il 409 messi apposta li scrive il browser: quelli non contano.
    registro.controllaConsole([F, L, T, S].flatMap(x => x.errori).filter(x => !/status of (400|409)|payload_incompleto|materiali_non_disponibili/.test(String(x.testo || x))));
    for (const x of [F, L, T, S]) await x.contesto.close();
  },
};
