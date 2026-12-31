// Collaudo 171 — la forma da PC di «Magazzino › Bolle» («Le bolle mandate dal cantiere sono state
// registrate tutte?»). Fonte: consegna del Designer del 30/12/2026. DATI INVENTATI: fornitori, numeri,
// articoli e persone non vengono da nessun archivio; le date sono contate da oggi.
//
// Le tre risposte del Magazzino (bolle, arrivato, ordini) sono finte, nella forma della funzione.
//   n.  quando            stato      carichi
//   1   oggi 15:20        Nuova      nessuno                                      Caposquadra Uno
//   2   oggi 11:40        Proposta   nessuno                                      (nessun nome)
//   3   oggi 09:00        Lavorata   Alfa: tre articoli, due fasi, uno è un nolo  Caposquadra Uno; due ordini
//   4   2 giorni fa       Lavorata   Beta: un articolo                            Caposquadra Due; nessun ordine
//   5   3 giorni fa       Scartata   nessuno                                      Caposquadra Uno
//   6   4 giorni fa       Lavorata   Beta e Alfa: n. 105 e n. 100                 Caposquadra Due
//   7   5 giorni fa       Annullata  nessuno
//   8   40 giorni fa      Nuova      nessuno
//   9   41 giorni fa      Proposta   nessuno
//   10  400 giorni fa     Lavorata   Alfa: un articolo
//
// Attese da PC: «Ultimi 7 giorni» mostra 1–7; il conto dice «7 bolle · 2 da registrare · 1 scartata» e
// accanto «2 da registrare in altri giorni ›». Al telefono niente cambia.
const { creaBanco, PC, TELEFONO } = require('./banco-arrivato');

const ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giornoFa = n => ROMA.format(new Date(Date.now() - n * 86400000));
const scatto = (n, ora) => `${giornoFa(n)}T${ora}:00+01:00`;
const bolla = (id, fa, ora, stato, da, fase = '') => ({ id, idClient: `prova-${id}`, scattata: scatto(fa, ora), da, fase, righe: null, stato });
const BOLLE = [
  bolla(1, 0, '15:20', 'Nuova', 'Caposquadra Uno'),
  bolla(2, 0, '11:40', 'Proposta', ''),
  bolla(3, 0, '09:00', 'Lavorata', 'Caposquadra Uno', 'Murature'),
  bolla(4, 2, '09:00', 'Lavorata', 'Caposquadra Due', 'Cantiere'),
  bolla(5, 3, '10:15', 'Scartata', 'Caposquadra Uno'),
  bolla(6, 4, '09:00', 'Lavorata', 'Caposquadra Due', 'Una fase dal nome inventato molto lungo che non sta nella sua colonna'),
  bolla(7, 5, '09:00', 'Annullata', 'Caposquadra Uno'),
  bolla(8, 40, '09:00', 'Nuova', 'Caposquadra Due'),
  bolla(9, 41, '09:00', 'Proposta', 'Caposquadra Due'),
  bolla(10, 400, '09:00', 'Lavorata', 'Caposquadra Uno', 'Cantiere'),
];
const carico = (id, b, articolo, quantita, fornitore, idFornitore, numero, fase = 'Murature', natura = 'Materiale') => ({
  id, idClient: `prova-${b}`, articolo, quantita, unita: 'pz', fornitore, idFornitore, bolla: numero, fase, natura, arrivato: `${giornoFa(0)}T11:00:00Z`,
});
const CARICHI = [
  carico(1, 3, 'Mattone inventato', 12, 'Alfa Prova srl', 41, 'AA/100'),
  carico(2, 3, 'Caffè da cantiere', 2, 'Alfa Prova srl', 41, 'AA/100', 'Impianti'),
  carico(3, 3, 'Nolo di una macchina', 1, 'Alfa Prova srl', 41, 'AA/100', 'Murature', 'Nolo'),
  carico(4, 4, 'Tubo di prova', 50, 'Beta Esempio spa', 42, '200'),
  carico(5, 6, 'Sacco di prova', 4, 'Beta Esempio spa', 42, '105'),
  carico(6, 6, 'Rete di prova', 8, 'Alfa Prova srl', 41, '100'),
  carico(7, 10, 'Vecchio pezzo', 1, 'Alfa Prova srl', 41, '9'),
];
const ordine = (id, giorno, fornitore) => ({ id, data: giorno, numero: `ORD-${id}`, fornitore, idFornitore: 41, consegnaPrevista: null, arrivate: 0, righe: [] });
const ORDINI = [ordine(601, '2026-11-02', 'Alfa Prova srl'), ordine(602, '2026-11-20', 'Alfa Prova srl')];

module.exports = {
  nome: 'La forma di «Magazzino › Bolle» da PC: registrate tutte?',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { vai } = banco;
    const altro = flow.stato.risposte;
    let trattieni = null;
    let guasto = false;
    flow.stato.risposte = async (d, n, url) => {
      const azione = url.startsWith('/magazzino') && d && d.azione;
      const corpo = { esito: 'ok', commessa: 'MNG', troncato: false, letto: new Date().toISOString() };
      if (azione === 'bolle') return { stato: 200, corpo: { ...corpo, bolle: BOLLE } };
      if (azione === 'ordini') return { stato: 200, corpo: { ...corpo, ordini: ORDINI } };
      if (azione === 'arrivato') {
        if (trattieni) await trattieni;
        if (guasto) return { stato: 500, corpo: { esito: 'errore' } };
        return { stato: 200, corpo: { ...corpo, carichi: CARICHI } };
      }
      return altro(d, n, url);
    };
    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const G = await banco.dispositivo('G', { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: true });
    const f = F.pagina;
    const l = L.pagina;
    const B = '#/magazzino/MNG/bolle';
    const piano = s => String(s || '').replace(/\s+/g, ' ').trim();
    const testo = (p, sel) => p.$eval(sel, x => x.textContent).then(piano).catch(() => '');
    const ids = p => p.$$eval('tr[data-bolla]', x => x.map(r => Number(r.dataset.bolla)));
    const aperte = p => p.$$eval('tr.mg-arr-dentro', x => x.map(r => Number(r.dataset.dentro)));
    const cella = (id, n) => testo(f, `tr[data-bolla="${id}"] > td:nth-child(${n})`);
    const giorno = async (p, v) => { await p.selectOption('#mg-giorno', v); await p.waitForTimeout(120); };
    const cerca = async v => { await f.fill('#mg-bol-cerca', v); await f.waitForTimeout(80); };
    const pronta = async (t, coda = '') => {
      await vai(t, `${B}${coda}`, '#mg-bolle-elenco .mg-scheda');
      await t.pagina.waitForTimeout(500);
    };
    const data = n => `${giornoFa(n).slice(8, 10)}/${giornoFa(n).slice(5, 7)}`;
    const questAnno = giornoFa(0).slice(0, 4);
    const quando = (n, ora) => `${data(n)}${giornoFa(n).startsWith(questAnno) ? '' : `/${giornoFa(n).slice(0, 4)}`} alle ${ora}`;

    registro.titolo('1 Colonne e righe');
    await pronta(F);
    const teste = await f.$$eval('.mg-bolle-pc > thead th', x => x.map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()));
    registro.controlla('colonne: Scattata, Fornitore, Bolla, Che cosa, Fase, Stato e la freccia', teste.join('|') === 'Scattata|Fornitore|Bolla|Che cosa|Fase|Stato|', teste.join('|'));
    registro.controlla('«Ultimi 7 giorni», dalla più recente', (await ids(f)).join() === '1,2,3,4,5,6,7', (await ids(f)).join());
    const misure = () => f.$$eval('tr[data-bolla]', x => x.map(r => Math.round(r.getBoundingClientRect().height)));
    const alte = await misure();
    registro.controlla('righe chiuse tutte fra 50 e 56 px', alte.every(h => h >= 50 && h <= 56), alte.join());
    await giorno(f, 'tutte');
    const tutteAlte = await misure();
    registro.controlla('anche con «Tutte», dati lunghi e due fornitori', tutteAlte.length === 10 && tutteAlte.every(h => h >= 50 && h <= 56), tutteAlte.join());
    const vie = await f.$$eval('tr[data-bolla]', x => Object.fromEntries(x.map(r => [r.dataset.bolla, [...r.querySelectorAll('a')].map(a => a.getAttribute('href'))])));
    registro.controlla('nella riga chiusa solo i collegamenti dei fornitori (due se sono due)',
      Object.values(vie).every(v => v.every(h => h.includes('/fornitori?fornitore='))) && vie[1].length === 0 && vie[3].length === 1 && vie[6].length === 2, JSON.stringify(vie));

    registro.titolo('2 Ciò che dice la riga');
    registro.controlla('«GG/MM alle HH:MM», senza l\'anno', await cella(1, 1) === quando(0, '15:20'), await cella(1, 1));
    registro.controlla('con l\'anno se non è quello di adesso', await cella(10, 1) === quando(400, '09:00') && /\/\d{4} alle/.test(await cella(10, 1)), await cella(10, 1));
    const grigio = await f.$eval('tr[data-bolla="1"] .mg-non-letto', x => x.textContent).catch(() => '');
    registro.controlla('senza carichi: «Fornitore da leggere» in grigio', grigio === 'Fornitore da leggere', grigio);
    registro.controlla('Fornitore: il collegamento, senza forma societaria', await cella(3, 2) === 'Alfa Prova ›', await cella(3, 2));
    registro.controlla('due numeri: «105, 100», intero nel title', await cella(6, 3) === '105, 100' && await f.$eval('tr[data-bolla="6"] > td:nth-child(3) span', x => x.title) === '105, 100', await cella(6, 3));
    registro.controlla('più articoli (noli compresi): il primo e «+ 2 articoli»', await cella(3, 4) === 'Mattone inventato+ 2 articoli', await cella(3, 4));
    registro.controlla('un articolo: con la quantità', await cella(4, 4) === 'Tubo di prova·50 pz', await cella(4, 4));
    const fase = await f.$eval('tr[data-bolla="6"] > td:nth-child(5) span', x => ({ t: x.title, tagliata: x.scrollWidth > x.clientWidth, t2: getComputedStyle(x).textOverflow }));
    registro.controlla('la fase lunga coi puntini e il title', fase.tagliata && fase.t2 === 'ellipsis' && fase.t.startsWith('Una fase dal nome'), JSON.stringify(fase));
    const registrata = await f.$eval('tr[data-bolla="3"] > td.mg-bol-stato', td => {
      const s = td.querySelector('span');
      const r = s.getBoundingClientRect();
      return { pillola: Boolean(td.querySelector('.mg-pillola')), testo: td.textContent.trim(), visibile: r.width > 1 || r.height > 1, mostrato: getComputedStyle(s).display !== 'none' && getComputedStyle(s).visibility !== 'hidden' };
    });
    registro.controlla('«Registrata»: cella vuota a vedersi, la parola resta per chi ascolta', !registrata.pillola && registrata.testo === 'Registrata' && !registrata.visibile && registrata.mostrato, JSON.stringify(registrata));
    const pillole = await f.$$eval('tr[data-bolla] .mg-pillola', x => x.map(p => p.textContent.trim()));
    registro.controlla('la pillola sulle altre', pillole.length === 6 && !pillole.includes('Registrata'), pillole.join());
    await f.click('.mg-ordina[data-chiave="statoOrdine"]');
    const perStato = await ids(f);
    registro.controlla('per Stato: Arrivata, In lavorazione, Scartata, Annullata e per ultime le registrate', perStato.join() === '1,8,2,9,5,7,3,4,6,10', perStato.join());
    await f.click('.mg-ordina[data-chiave="statoOrdine"]');
    const allInGiu = await ids(f);
    registro.controlla('per Stato in discendente: a parità sempre dalla più recente', allInGiu.join() === '3,4,6,10,7,5,2,9,1,8', allInGiu.join());
    await giorno(f, 'settimana');
    await f.click('.mg-ordina[data-chiave="fornitoreTesto"]');
    await f.click('.mg-ordina[data-chiave="fornitoreTesto"]');
    const fornitoriGiu = await ids(f);
    registro.controlla('per Fornitore in discendente: anche le bolle senza nome dalla più recente', fornitoriGiu.join() === '6,4,3,1,2,5,7', fornitoriGiu.join());
    await giorno(f, 'tutte');
    await f.click('.mg-ordina[data-chiave="scattata"]');
    await f.click('.mg-ordina[data-chiave="scattata"]');

    registro.titolo('3 La riga aperta');
    await giorno(f, 'settimana');
    const freccia = id => `tr[data-bolla="${id}"] .mg-apri`;
    registro.controlla('un comando solo per riga per la tastiera, anche senza articoli',
      (await f.$$('.mg-apri')).length === 7 && (await f.$$('tr[data-bolla][tabindex], tr[data-bolla][aria-expanded]')).length === 0);
    await f.click('tr[data-bolla="3"] > td:nth-child(4)');
    const dentro = () => f.$eval('tr.mg-arr-dentro', x => ({
      teste: [...x.querySelectorAll('.mg-arr-articoli th')].map(t => t.textContent),
      righe: x.querySelectorAll('.mg-arr-articoli tbody tr').length,
      parti: [...x.querySelector('.mg-bolla-dentro').children].map(c => c.innerText.replace(/\s+/g, ' ').trim()),
      vie: [...x.querySelectorAll('.mg-vai-ordine')].map(a => ({ href: a.getAttribute('href'), y: Math.round(a.getBoundingClientRect().top) })),
    }));
    const tre = await dentro();
    registro.controlla('si apre con un clic: articoli con la fase, perché sono due', tre.righe === 3 && tre.teste.join('|') === 'Articolo|Quantità|Fase' && await f.getAttribute(freccia(3), 'aria-expanded') === 'true', JSON.stringify(tre));
    registro.controlla('nell\'ordine: articoli, «Mandata da», ordini, «Apri la foto»',
      tre.parti.length === 4 && tre.parti[1] === 'Mandata da Caposquadra Uno' && tre.parti[2].startsWith('Ordini aperti con Alfa Prova') && tre.parti[3] === 'Apri la foto', JSON.stringify(tre.parti));
    registro.controlla('gli ordini sono collegamenti, uno accanto all\'altro', tre.vie.length === 2 && tre.vie[0].href.endsWith('ordini?ordine=601') && tre.vie[0].y === tre.vie[1].y, JSON.stringify(tre.vie));
    await f.click(freccia(4));
    const uno = await dentro();
    registro.controlla('una alla volta; con una fase sola niente colonna «Fase»; senza ordini la frase di oggi',
      (await aperte(f)).join() === '4' && uno.teste.join('|') === 'Articolo|Quantità' && uno.parti[2] === 'Nessun ordine aperto con Beta Esempio.', JSON.stringify(uno));
    await f.click(freccia(2));
    const vuota = await dentro();
    registro.controlla('senza carichi né nome: la frase di oggi e «Apri la foto»',
      vuota.parti.length === 2 && vuota.parti[0].startsWith('Questa bolla non ha ancora righe') && vuota.parti[1] === 'Apri la foto', JSON.stringify(vuota.parti));
    await f.click(freccia(2));
    await f.focus(freccia(3));
    await f.keyboard.press('Enter');
    const suFreccia = () => f.evaluate(() => document.activeElement.classList.contains('mg-apri'));
    registro.controlla('Invio apre, e il fuoco resta sulla freccia', (await aperte(f)).join() === '3' && await suFreccia());
    await f.keyboard.press('Space');
    registro.controlla('Spazio richiude, e il fuoco resta sulla freccia', (await aperte(f)).length === 0 && await suFreccia());
    const zona = await f.$eval(freccia(3), x => [Math.round(x.getBoundingClientRect().width), Math.round(x.getBoundingClientRect().height)]);
    registro.controlla('col mouse la freccia è almeno 32 × 32', zona.every(v => v >= 32), zona.join(' × '));

    registro.titolo('4 La ricerca');
    registro.controlla('il conto: «7 bolle · 2 da registrare · 1 scartata»', await testo(f, '#mg-bol-conto') === '7 bolle · 2 da registrare · 1 scartata', await testo(f, '#mg-bol-conto'));
    registro.controlla('segnaposto «Articolo, fornitore o bolla»', await f.getAttribute('#mg-bol-cerca', 'placeholder') === 'Articolo, fornitore o bolla');
    await cerca('CAFFE');
    registro.controlla('senza maiuscole e accenti: l\'articolo trovato in semibold al posto del primo, nessuna riga aperta',
      (await ids(f)).join() === '3' && await cella(3, 4) === 'Caffè da cantiere+ 2 articoli' && await f.$eval('tr[data-bolla="3"] .mg-arr-nome', x => getComputedStyle(x).fontWeight) === '600' && (await aperte(f)).length === 0, await cella(3, 4));
    registro.controlla('a ricerca accesa «1 di 7 bolle», zeri muti', await testo(f, '#mg-bol-conto') === '1 di 7 bolle', await testo(f, '#mg-bol-conto'));
    await cerca('beta esempio');
    registro.controlla('per fornitore', (await ids(f)).join() === '4,6', (await ids(f)).join());
    await cerca('aa/100');
    registro.controlla('per numero', (await ids(f)).join() === '3', (await ids(f)).join());
    await cerca('squadra uno');
    registro.controlla('per chi l\'ha mandata, con le eccezioni di ciò che si vede',
      (await ids(f)).join() === '1,3,5,7' && await testo(f, '#mg-bol-conto') === '4 di 7 bolle · 1 da registrare · 1 scartata', `${(await ids(f)).join()} · ${await testo(f, '#mg-bol-conto')}`);
    await cerca('vecchio pezzo');
    registro.controlla('fuori dal periodo scelto: la frase dice «negli ultimi 7 giorni»', (await ids(f)).length === 0 && await testo(f, '.mg-arr-niente') === 'Nessuna bolla con «vecchio pezzo» negli ultimi 7 giorni.' && await testo(f, '#mg-bol-conto') === '0 di 7 bolle', await testo(f, '.mg-arr-niente'));
    await giorno(f, 'oggi');
    registro.controlla('con «Oggi»: la frase dice «oggi»', await testo(f, '.mg-arr-niente') === 'Nessuna bolla con «vecchio pezzo» oggi.', await testo(f, '.mg-arr-niente'));
    // Ieri il banco non ha bolle, e senza bolle la frase è un'altra: una, solo qui.
    BOLLE.push(bolla(11, 1, '09:00', 'Nuova', 'Caposquadra Uno'));
    await vai(F, B, '#mg-bolle-elenco .mg-scheda');
    await f.waitForTimeout(500);
    await giorno(f, 'ieri');
    await cerca('vecchio pezzo');
    registro.controlla('con «Ieri»: la frase dice «ieri»', await testo(f, '.mg-arr-niente') === 'Nessuna bolla con «vecchio pezzo» ieri.', await testo(f, '.mg-arr-niente'));
    BOLLE.pop();
    await pronta(F);
    await cerca('vecchio pezzo');
    await giorno(f, 'tutte');
    registro.controlla('con «Tutte» la bolla fuori periodo si trova', (await ids(f)).length === 1);
    await cerca('niente di questo');
    registro.controlla('senza periodo la frase non ne nomina', await testo(f, '.mg-arr-niente') === 'Nessuna bolla con «niente di questo».', await testo(f, '.mg-arr-niente'));
    await giorno(f, 'settimana');
    await cerca('');
    let apri;
    trattieni = new Promise(r => { apri = r; });
    await vai(F, B, '#mg-bolle-elenco .mg-scheda');
    await cerca('squadra due');
    const inLettura = await ids(f);
    await cerca('tubo di prova');
    const nonAncora = await ids(f);
    registro.controlla('carichi non ancora letti: si trova solo per nome', inLettura.join() === '4,6' && nonAncora.length === 0, `${inLettura.join()} · ${nonAncora.join()}`);
    apri();
    trattieni = null;
    await f.waitForSelector('tr[data-bolla="4"]', { timeout: 8000 }).catch(() => {});
    registro.controlla('a lettura finita l\'elenco si aggiorna da sé', (await ids(f)).join() === '4', (await ids(f)).join());

    registro.titolo('5 Le eccezioni degli altri giorni');
    await pronta(F);
    registro.controlla('accanto al conto «2 da registrare in altri giorni ›»', await testo(f, '#mg-bol-altri') === '2 da registrare in altri giorni ›');
    const stile = await f.$eval('#mg-bol-altri', x => {
      const p = document.createElement('span');
      p.style.color = 'var(--app-bordo-azione)';
      document.body.append(p);
      const atteso = getComputedStyle(p).color;
      p.remove();
      return { colore: getComputedStyle(x).color, atteso, peso: getComputedStyle(x).fontWeight, alto: x.getBoundingClientRect().height };
    });
    registro.controlla('in app-bordo-azione semibold, almeno 32', stile.colore === stile.atteso && stile.peso === '600' && stile.alto >= 32, JSON.stringify(stile));
    await giorno(f, 'ieri');
    registro.controlla('giorno vuoto: la frase di oggi, e il comando resta', (await testo(f, '#mg-bolle-elenco')) .includes('Nessuna bolla in questi giorni.') && await testo(f, '#mg-bol-altri') === '4 da registrare in altri giorni ›' && await testo(f, '#mg-bol-conto') === '', await testo(f, '#mg-bol-altri'));
    await f.click('#mg-bol-altri');
    registro.controlla('porta su «Tutte», ordinate per Stato', await f.$eval('#mg-giorno', x => x.value) === 'tutte' && (await ids(f)).join() === '1,8,2,9,5,7,3,4,6,10' && !await f.isVisible('#mg-bol-altri'), (await ids(f)).join());

    registro.titolo('6 Da un collegamento, e «Indietro»');
    await pronta(F, '?bolla=8');
    registro.controlla('la bolla chiesta fuori dai 7 giorni: «Tutte», aperta, evidenziata',
      await f.$eval('#mg-giorno', x => x.value) === 'tutte' && (await aperte(f)).join() === '8' && await f.$('tr.mg-evidenza[data-bolla="8"][aria-current="true"]') !== null);
    await pronta(F);
    await giorno(f, 'tutte');
    await cerca('alfa prova');
    await f.click('.mg-ordina[data-chiave="fornitoreTesto"]');
    await f.click('tr[data-bolla="3"] > td:nth-child(4)');
    const prima = { ids: (await ids(f)).join(), aperte: (await aperte(f)).join() };
    await f.click('tr[data-bolla="3"] .mg-vai-fornitore');
    await f.waitForSelector('.mg-pf-pc', { timeout: 8000 });
    await f.evaluate(() => history.back());
    await f.waitForSelector('tr[data-bolla="3"]', { timeout: 8000 }).catch(() => {});
    await f.waitForTimeout(700);
    const dopo = {
      ids: (await ids(f)).join(), aperte: (await aperte(f)).join(), cerca: await f.$eval('#mg-bol-cerca', x => x.value), giorno: await f.$eval('#mg-giorno', x => x.value),
      ordine: await testo(f, 'th.mg-attiva'),
    };
    registro.controlla('«Indietro» ritrova testo cercato, giorno, ordine e riga aperta',
      dopo.cerca === 'alfa prova' && dopo.giorno === 'tutte' && dopo.ids === prima.ids && dopo.aperte === prima.aperte && /Fornitore/.test(dopo.ordine), JSON.stringify({ prima, dopo }));

    registro.titolo('7 Al tocco');
    await pronta(G);
    const grandi = await G.pagina.$$eval('.mg-apri, #mg-bol-altri', x => x.map(e => Math.round(e.getBoundingClientRect().height)));
    registro.controlla('freccia e comando degli altri giorni alti almeno 56', grandi.length === 8 && grandi.every(h => h >= 56), grandi.join());
    await G.pagina.click('tr[data-bolla="3"] > td:nth-child(4)');
    const sotto = await G.pagina.$$eval('.mg-bol-dentro a, .mg-bol-dentro button', x => x.map(e => Math.round(e.getBoundingClientRect().height)));
    registro.controlla('nella riga aperta ordini e foto alti almeno 56', sotto.length === 3 && sotto.every(h => h >= 56), sotto.join());

    registro.titolo('8 Al telefono niente cambia');
    await vai(L, B, '.mg-riga-bolla');
    await l.waitForTimeout(500);
    registro.controlla('niente ricerca né conto; una riga per bolla, la pillola anche su «Registrata»',
      await l.$('#mg-bol-cerca') === null && await l.$('#mg-bol-conto') === null && await l.$('#mg-bol-altri') === null
      && (await l.$$('.mg-riga-bolla')).length === 7 && (await l.$$('.mg-riga-bolla .mg-pillola')).length === 7);
    await l.click('.mg-riga-bolla[data-bolla="3"]');
    registro.controlla('la bolla aperta è quella di prima: «Da …», articoli, ordini uno sotto l\'altro',
      (await testo(l, '.mg-bolla-da')).startsWith('Da Alfa Prova srl') && (await l.$$('.mg-bolla-dentro .mg-legami .mg-riga')).length === 2 && await l.$('.mg-bol-dentro') === null);
    registro.controlla('niente di lato a 390', await l.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));

    // La 7 scattata nello stesso istante della 6 (il server le dà 6, 7): l'ordine di 37f8235 è 7, 6.
    BOLLE[6].scattata = BOLLE[5].scattata;
    await vai(L, B, '.mg-riga-bolla');
    await l.waitForTimeout(500);
    const alTelefono = await l.$$eval('.mg-riga-bolla', x => x.map(r => Number(r.dataset.bolla)).join());
    registro.controlla('due bolle dello stesso minuto: al telefono nell\'ordine di prima', alTelefono === '1,2,3,4,5,7,6', alTelefono);
    await pronta(F);
    registro.controlla('e da PC nello stesso ordine', (await ids(f)).join() === alTelefono, (await ids(f)).join());

    registro.titolo('9 Tre o più fornitori nella stessa bolla');
    CARICHI.push(
      carico(8, 6, 'Lastra di prova', 1, 'Gamma Finta srl', 43, '7'),
      carico(9, 3, 'Chiodo di prova', 1, 'Beta Esempio spa', 42, 'AA/100'),
      carico(10, 3, 'Vite di prova', 1, 'Gamma Finta srl', 43, 'AA/100'),
      carico(11, 3, 'Colla di prova', 1, 'Delta Campione srl', 44, 'AA/100'),
    );
    await pronta(F);
    const inRiga = id => f.$eval(`tr[data-bolla="${id}"] > td:nth-child(2)`, td => ({
      vie: td.querySelectorAll('a').length, altri: td.querySelector('.mg-bol-altri-fornitori')?.textContent || '',
      alta: Math.round(td.parentElement.getBoundingClientRect().height),
    }));
    const tre3 = await inRiga(6);
    const quattro = await inRiga(3);
    registro.controlla('in riga due collegamenti, poi «e un altro» o «e altri N», senza crescere',
      tre3.vie === 2 && tre3.altri === 'e un altro' && quattro.vie === 2 && quattro.altri === 'e altri 2' && [tre3, quattro].every(x => x.alta >= 50 && x.alta <= 56), JSON.stringify([tre3, quattro]));
    await f.click('tr[data-bolla="3"] > td:nth-child(4)');
    registro.controlla('nella riga aperta ci sono tutti e quattro, coi collegamenti', (await f.$$('.mg-bol-dentro .mg-vai-fornitore')).length === 4);

    registro.titolo('10 Carichi che non si leggono');
    guasto = true;
    const X = await banco.dispositivo('X', PC);
    const x = X.pagina;
    await pronta(X);
    await x.waitForTimeout(500);
    const celle = await x.$$eval('tr[data-bolla="3"] > td', td => [td[1], td[2], td[3]].map(c => c.textContent.trim()).join('|'));
    registro.controlla('lettura fallita: celle a «—», nessun «…»', celle === '—|—|—' && !(await testo(x, '.mg-bolle-pc > tbody')).includes('…'), celle);
    await x.fill('#mg-bol-cerca', 'tubo');
    await x.waitForTimeout(80);
    const frase = await testo(x, '.mg-arr-niente');
    registro.controlla('cercando un articolo si dice che non si legge', frase === 'Fornitori e articoli non si leggono: la ricerca trova solo chi ha mandato la bolla.', frase);
    await x.fill('#mg-bol-cerca', 'squadra due');
    await x.waitForTimeout(80);
    registro.controlla('per chi l\'ha mandata si trova lo stesso', (await ids(x)).join() === '4,6', (await ids(x)).join());
    guasto = false;
    await X.contesto.close();

    registro.titolo('Console');
    registro.controllaConsole([F, L, G].flatMap(x => x.errori));
    for (const x of [F, L, G]) await x.contesto.close();
  },
};
