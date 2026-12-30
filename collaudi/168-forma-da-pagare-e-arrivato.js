// Collaudo 168 — la forma da PC di «Da pagare» e di «Magazzino › Arrivato».
// Fonte: la regola di pagina del 30/12/2026. DATI INVENTATI: società, fornitori, numeri e
// importi non vengono da nessun archivio (per «Arrivato» il banco è banco-arrivato.js).
//
// Attese:
//   1  «Da pagare» da PC: un gruppo per società e scadenza, una riga per fornitore; le somme dei
//      gruppi fanno la tessera al centesimo, note di credito comprese; in testa niente riga
//      «N fatture · totale»;
//   2  si vede solo l'eccezione: «non ancora in contabilità», «senza copia», «scaduta il»,
//      «senza scadenza»; «registrata» non si scrive;
//   3  un fornitore con più fatture si apre col mouse e con Invio (aria-expanded), «PDF ›» chiede
//      la copia; con una società scelta la sigla non si ripete;
//   4  «Arrivato» da PC: una riga per bolla, si apre col mouse e con Invio solo se ha più
//      articoli; la ricerca ignora maiuscole e accenti, apre le bolle trovate per articolo;
//   5  al telefono niente cambia: schede per fattura, righe per articolo, nessun campo di ricerca.
const { creaBanco, PC, TELEFONO } = require('./banco-arrivato');

const fattura = (n, societa, fornitore, scadenza, totale, altro = {}) => ({
  chiave: `prova-${n}`, societa, fornitore, numero: `${n}/P`, data: '2026-10-15', scadenza, totale, commesse: 'MNG',
  registrataMatrix: true, protocollo: `P${n}`, copia: true, ...altro,
});
const RIGHE = [
  fattura(1, 'Uno', 'Ferramenta Inventata', '2020-01-31', 100.10),
  fattura(2, 'Uno', 'Cementi di Prova', '2099-12-31', 1000.20),
  fattura(3, 'Uno', 'Cementi di Prova', '2099-12-31', -200.10, { commesse: 'MNG, SNU' }),
  fattura(4, 'Uno', 'Cementi di Prova', '2099-12-31', 0.30, { registrataMatrix: false, protocollo: '' }),
  fattura(5, 'Uno', 'Vetri Esempio', '2099-12-31', 50, { copia: false }),
  fattura(6, 'Due', 'Vetri Esempio', '', 75.45, { registrataMatrix: false }),
];
const cent = n => Math.round(n * 100);
const perSocieta = ['Uno', 'Due'].map(s => {
  const sue = RIGHE.filter(r => r.societa === s);
  return { societa: s, fatture: sue.length, totale: sue.reduce((t, r) => t + cent(r.totale), 0) / 100 };
});

module.exports = {
  nome: 'La forma di «Da pagare» e di «Arrivato» da PC',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto, moduli: ['bolle', 'magazzino', 'da-pagare'] });
    const { stato, vai } = banco;
    const azioni = [];
    const magazzino = flow.stato.risposte;
    flow.stato.risposte = async (d, n, url) => {
      if (!url.startsWith('/giro-fatture')) return magazzino(d, n, url);
      azioni.push(d.azione);
      if (d.azione === 'copia') return { stato: 200, binario: Buffer.from('%PDF-1.4\n%%EOF'), tipo: 'application/pdf' };
      if (d.azione === 'da-pagare') return { stato: 200, corpo: { esito: 'ok', righe: RIGHE, perSocieta, inRegistrazione: 0 } };
      return { stato: 200, corpo: { esito: 'ok', giro: null, daPagare: RIGHE.length } };
    };
    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const f = F.pagina;
    const l = L.pagina;
    const piano = s => s.replace(/\s+/g, ' ').trim();
    const testo = (p, sel) => p.$eval(sel, x => x.textContent).then(piano).catch(() => '');
    const importo = t => Math.round(Number(t.replace(/[^\d,-]/g, '').replace(',', '.')) * 100);
    const gruppi = () => f.$$eval('.dp-elenco tbody', x => x.map(b => ({
      societa: b.dataset.societa,
      titolo: b.querySelector('.dp-gruppo-nome').textContent.replace(/\s+/g, ' ').trim(),
      somma: b.querySelector('.dp-gruppo-somma').textContent.split('·')[1],
      fornitori: [...b.querySelectorAll('tr.dp-riga')].map(r => r.cells[3].textContent),
    })));

    registro.titolo('1 Gruppi, fornitori e somme');
    await vai(F, '#/da-pagare', '.dp-elenco').catch(async e => { registro.dice('a video', piano(await f.evaluate(() => document.body.innerText)).slice(0, 500)); registro.dice('chiamate', azioni.join()); throw e; });
    const g = await gruppi();
    registro.controlla('3 gruppi, 4 righe di fornitore per 6 fatture', g.length === 3 && g.reduce((t, x) => t + x.fornitori.length, 0) === 4 && (await f.$$('.dp-elenco [data-chiave]')).length === 6, JSON.stringify(g));
    for (const s of perSocieta) {
      const tessera = importo(await testo(f, `.dp-tessera[data-societa="${s.societa}"] strong`));
      const suoi = g.filter(x => x.societa === s.societa);
      const dai = suoi.reduce((t, x) => t + importo(x.somma), 0);
      const fornitori = suoi.flatMap(x => x.fornitori).reduce((t, x) => t + importo(x), 0);
      registro.controlla(`${s.societa}: gruppi e fornitori fanno la tessera al centesimo`, dai === tessera && fornitori === tessera && tessera === cent(s.totale), `${dai} ${fornitori} ${tessera}`);
    }
    registro.controlla('il totale del fornitore è la somma algebrica (nota di credito col meno)', g.some(x => x.fornitori.some(v => importo(v) === 80040)), JSON.stringify(g));
    registro.controlla('in testa niente «N fatture · totale»', await f.$('.dp-pagina .gf-info') === null);

    registro.titolo('2 Solo le eccezioni');
    const pagina = await testo(f, '.dp-elenco');
    registro.controlla('«scaduta il 31/01/2020» col segno', g[0].titolo === 'Uno·scaduta il 31/01/2020' && await f.$('.dp-scaduta .dp-segno') !== null, g[0].titolo);
    registro.controlla('«scade il» nel gruppo che non è scaduto', /^\S+·scade il \d\d\/\d\d\/\d{4}$/.test(g[1].titolo), g[1].titolo);
    registro.controlla('«senza scadenza»', g[2].titolo === 'Due·senza scadenza', g[2].titolo);
    registro.controlla('«1 non ancora in contabilità» sul fornitore, «senza copia» sulla fattura, «registrata» mai',
      pagina.includes('1 non ancora in contabilità') && pagina.includes('senza copia') && !/(^|[^a-z])registrata/i.test(pagina), pagina);
    registro.controlla('con una fattura sola numero, data e «PDF ›»', (await testo(f, 'tr.dp-riga[data-chiave="prova-1"] td:nth-child(2)')) === '1/P del 15/10/2026PDF ›');

    registro.titolo('3 Aprire un fornitore e la copia');
    const aperte = () => f.$$eval('tr.dp-sotto', x => x.filter(r => r.offsetParent !== null).length);
    const stato3 = () => f.getAttribute('.dp-apri', 'aria-expanded');
    registro.controlla('chiuso in partenza', await aperte() === 0 && await stato3() === 'false');
    await f.click('tr.dp-gruppata td:nth-child(2)');
    registro.controlla('si apre con un clic sulla riga', await aperte() === 3 && await stato3() === 'true');
    await f.focus('.dp-apri');
    await f.keyboard.press('Enter');
    registro.controlla('Invio richiude', await aperte() === 0 && await stato3() === 'false');
    await f.keyboard.press('Enter');
    registro.controlla('e riapre', await aperte() === 3 && await stato3() === 'true');
    await f.click('tr.dp-sotto[data-chiave="prova-2"] .dp-copia');
    await f.waitForSelector('#dp-pdf iframe', { timeout: 8000 }).catch(() => {});
    registro.controlla('«PDF ›» apre la copia sotto, e il fornitore resta aperto', azioni.includes('copia') && await f.$('#dp-pdf iframe') !== null && await aperte() === 3);
    await f.click('.dp-tessera[data-societa="Uno"]');
    const scelta = await gruppi();
    registro.controlla('società scelta: la sigla non si ripete', scelta.length === 2 && scelta.every(x => !x.titolo.includes('Uno')), JSON.stringify(scelta.map(x => x.titolo)));

    registro.titolo('4 «Arrivato» da PC');
    stato.archivio = 'lista';
    await vai(F, '#/magazzino/MNG/arrivato', '.mg-arrivi');
    const righe = () => f.$$eval('tr.mg-arr-riga', x => x.length);
    const dentro = () => f.$$eval('tr.mg-arr-dentro', x => x.length);
    registro.controlla('una riga per bolla: 6 per 9 carichi', await righe() === 6 && (await testo(f, '#mg-arr-conto')) === '6 bolle', `${await righe()}`);
    registro.controlla('la freccia solo dove ci sono più articoli: Alfa, Beta e Delta', (await f.$$('.mg-apri')).length === 3);
    registro.controlla('«fase da confermare» si vede da chiusa', await f.$('tr.mg-arr-riga .mg-da-confermare') !== null);
    const alfa = 'tr.mg-arr-riga.mg-tr-bolla';
    await f.click(`${alfa} td:nth-child(4)`); // «Che cosa»: il fornitore, nella seconda, è un collegamento e porta altrove
    registro.controlla('si apre con un clic sulla riga', await dentro() === 1 && await f.getAttribute(`${alfa} .mg-apri`, 'aria-expanded') === 'true');
    await f.focus(`${alfa} .mg-apri`);
    await f.keyboard.press('Enter');
    registro.controlla('Invio richiude, e il fuoco resta sulla freccia', await dentro() === 0 && await f.evaluate(() => document.activeElement.classList.contains('mg-apri')));
    await f.keyboard.press('Enter');
    registro.controlla('e riapre', await dentro() === 1);
    await f.keyboard.press('Enter');
    await f.fill('#mg-arr-cerca', 'TRASPORTÒ');
    registro.controlla('maiuscole e accenti non contano: «1 di 6 bolle», aperta, l\'articolo in semibold',
      (await testo(f, '#mg-arr-conto')) === '1 di 6 bolle' && await dentro() === 1 && (await testo(f, '.mg-arr-dentro .mg-trovato')) === 'Trasporto in cantiere');
    await f.fill('#mg-arr-cerca', 'gamma');
    registro.controlla('per fornitore si trova e non si apre', await righe() === 1 && await dentro() === 0);
    await f.fill('#mg-arr-cerca', '300');
    registro.controlla('per numero di bolla', await righe() === 1);
    await f.fill('#mg-arr-cerca', 'niente di questo');
    registro.controlla('niente trovato: una frase, col conto a zero',
      (await testo(f, '.mg-arr-niente')) === 'Nessun materiale arrivato con «niente di questo».' && (await testo(f, '#mg-arr-conto')) === '0 di 6 bolle');
    await f.fill('#mg-arr-cerca', '');
    await f.click('.mg-ordina[data-chiave="fornitore"]');
    const nomi = await f.$$eval('tr.mg-arr-riga td:nth-child(2)', x => x.map(c => c.textContent));
    registro.controlla('l\'ordine per fornitore dalle intestazioni', nomi.join('|') === [...nomi].sort((a, b) => a.localeCompare(b, 'it')).join('|'), nomi.join('|'));
    registro.controlla('la scritta sugli arrivi sta sopra la tabella, il piede dice solo l\'ora',
      (await testo(f, '.mg-pf-filtri + #mg-scritta-arrivato')).startsWith('È il materiale arrivato, non la giacenza') && (await testo(f, '.mg-piede')).startsWith('Elenco aggiornato alle'));
    stato.archivio = 'database';

    registro.titolo('5 Al telefono niente cambia');
    await vai(L, '#/da-pagare', '.dp-scheda');
    registro.controlla('6 schede, la riga «6 fatture», nessuna tabella', (await l.$$('.dp-scheda')).length === 6 && (await testo(l, '.dp-pagina .gf-info')).startsWith('6 fatture') && await l.$('.dp-elenco') === null);
    await vai(L, '#/magazzino/MNG/arrivato', '[data-carico]');
    registro.controlla('una riga per articolo, la scritta in testa, nessun campo di ricerca',
      (await l.$$('.mg-riga[data-carico]')).length === 5 && await l.$('#mg-arr-cerca') === null && await l.$('#mg-corpo > #mg-scritta-arrivato') !== null);

    registro.titolo('Console');
    registro.controllaConsole([F, L].flatMap(x => x.errori));
    for (const x of [F, L]) await x.contesto.close();
  },
};
