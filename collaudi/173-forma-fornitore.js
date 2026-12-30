// Collaudo 173 — la forma da PC di «Magazzino › Per fornitore» («con quali fornitori lavora questo
// cantiere, e che cosa c'è con ciascuno?»). Fonte: consegna del Designer del 30/12/2026, con le sue
// decisioni. DATI INVENTATI: fornitori, numeri e articoli non vengono da nessun archivio; le date
// sono contate da oggi.
//
// Le tre risposte del Magazzino (ordini, arrivato, bolle) sono finte, nella forma della funzione.
//   fornitore   materiali (ultimo arrivo)           ordini                                  bolle
//   Alfa        Mattone (ieri), Calce (20 giorni)   tre: due passate, uno fra 5 giorni      7
//                                                    (quello fra 5 giorni ordina «Vite speciale»)
//   Beta        nessuno                             uno, consegna fra 5 giorni              0
//   Gamma       Tubo (3 giorni fa)                  nessuno                                 1
//   senza nome  Sabbia (40 giorni fa)               nessuno                                 1
const { creaBanco, PC, TELEFONO } = require('./banco-arrivato');

const ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giornoFa = n => ROMA.format(new Date(Date.now() - n * 86400000));
const riga = (articolo, ordinata, arrivata) => ({ articolo, ordinata, arrivata, manca: ordinata - arrivata, unita: 'pz' });
const ordine = (id, fa, fornitore, idFornitore, consegna, articolo = 'Pezzo ordinato') => ({
  id, data: giornoFa(fa), numero: `ORD-${id}`, fornitore, idFornitore, consegnaPrevista: giornoFa(consegna), arrivate: 0, righe: [riga(articolo, 10, 0)],
});
// Il lunedì della settimana di un giorno «AAAA-MM-GG»: è il valore del filtro.
const lunedi = g => {
  const d = new Date(`${g}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const ORDINI = [
  ordine(701, 30, 'Alfa Prova srl', 41, 10), ordine(702, 20, 'Alfa Prova srl', 41, 2), ordine(703, 5, 'Alfa Prova srl', 41, -5, 'Vite speciale'),
  ordine(704, 4, 'Beta Esempio spa', 42, -5),
];
const carico = (id, fa, fornitore, idFornitore, articolo, chiave = `prova-${id}`) => ({
  id, idClient: chiave, articolo, quantita: 2, unita: 'pz', fornitore, idFornitore, bolla: `N${chiave.split('-')[1]}`, fase: 'Murature', natura: 'Materiale', arrivato: giornoFa(fa),
});
const CARICHI = [
  ...[1, 2, 3, 4, 5, 6, 7].map(n => carico(n, n, 'Alfa Prova srl', 41, 'Mattone inventato')),
  carico(8, 20, 'Alfa Prova srl', 41, 'Calce di prova', 'prova-7'),
  carico(9, 3, 'Gamma Finta srl', 43, 'Tubo di prova'),
  carico(10, 40, '', 0, 'Sabbia di prova'),
];
const BOLLE = [1, 2, 3, 4, 5, 6, 7, 9, 10].map(n => ({ id: n, idClient: `prova-${n}`, scattata: `${giornoFa(n)}T09:00:00+01:00`, da: 'Caposquadra Uno', fase: '', righe: null, stato: 'Lavorata' }));

module.exports = {
  nome: 'La forma di «Magazzino › Per fornitore» da PC: che cosa c\'è con ciascuno?',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { vai } = banco;
    const altro = flow.stato.risposte;
    let guastoBolle = false;
    let senzaDate = false;
    let unaSenzaData = false;
    flow.stato.risposte = async (d, n, url) => {
      const azione = url.startsWith('/magazzino') && d && d.azione;
      const corpo = { esito: 'ok', commessa: 'MNG', troncato: false, letto: new Date().toISOString() };
      if (azione === 'bolle') return guastoBolle ? { stato: 500, corpo: { esito: 'errore' } } : { stato: 200, corpo: { ...corpo, bolle: BOLLE } };
      if (azione === 'ordini') return { stato: 200, corpo: { ...corpo, ordini: ORDINI.map(o => (senzaDate || (unaSenzaData && o.id === 704) ? { ...o, consegnaPrevista: null } : o)) } };
      if (azione === 'arrivato') return { stato: 200, corpo: { ...corpo, carichi: CARICHI } };
      return altro(d, n, url);
    };
    const F = await banco.dispositivo('F', PC);
    const L = await banco.dispositivo('L', TELEFONO);
    const G = await banco.dispositivo('G', { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: true });
    const f = F.pagina;
    const V = '#/magazzino/MNG/fornitori';
    const piano = s => String(s || '').replace(/\s+/g, ' ').trim();
    const testo = (p, sel) => p.$eval(sel, x => x.textContent).then(piano).catch(() => '');
    const nomi = p => p.$$eval('tr.mg-tr-fornitore', x => x.map(r => r.dataset.fornitore.split(' ')[0]).join());
    const aperte = p => p.$$eval('tr.mg-tr-fornitore.mg-aperta', x => x.map(r => r.dataset.fornitore.split(' ')[0]).join());
    const celle = nome => f.$$eval(`tr.mg-tr-fornitore[data-fornitore^="${nome}"] > td`, x => x.slice(0, 5).map(c => c.innerText.replace(/\s+/g, ' ').trim()));
    const apri = async (p, nome) => {
      await p.click(`tr.mg-tr-fornitore[data-fornitore^="${nome}"] > td:nth-child(2)`);
      await p.waitForTimeout(100);
    };
    const ordinaPer = async k => { await f.click(`.mg-ordina[data-chiave="${k}"]`); return nomi(f); };
    const pronta = async (t, coda = '') => {
      await vai(t, `${V}${coda}`, '.mg-pf-pc');
      await t.pagina.waitForTimeout(300);
    };
    const questAnno = giornoFa(0).slice(0, 4);
    const corta = n => {
      const g = giornoFa(n);
      return `${g.slice(8, 10)}/${g.slice(5, 7)}${g.startsWith(questAnno) ? '' : `/${g.slice(0, 4)}`}`;
    };

    registro.titolo('1 Le righe');
    await pronta(F);
    registro.controlla('per nome, senza nome in fondo; nessuna aperta', await nomi(f) === 'Alfa,Beta,Gamma,Fornitore' && await aperte(f) === '', await nomi(f));
    const alfa = await celle('Alfa');
    registro.controlla('Alfa: senza forma societaria, 2 materiali, ultimo ieri, «3» e «2 passate», 7 bolle',
      alfa.join('|') === ['Alfa Prova', '2', corta(1), '3 2 passate', '7'].join('|'), alfa.join('|'));
    const beta = await celle('Beta');
    registro.controlla('gli zeri tacciono; senza passate niente pillola', beta.join('|') === 'Beta Esempio|—|—|1|—', beta.join('|'));
    const nota = await f.$eval('tr.mg-tr-fornitore[data-fornitore^="Alfa"] .mg-passata', x => x.title);
    registro.controlla('la pillola dice su quanti: «2 passate su 3 ordini aperti»', nota === '2 passate su 3 ordini aperti', nota);
    const gamma = await celle('Gamma');
    registro.controlla('Gamma senza ordini: «—»', gamma[3] === '—', gamma.join('|'));
    const alte = await f.$$eval('tr.mg-tr-fornitore', x => x.map(r => Math.round(r.getBoundingClientRect().height)));
    registro.controlla('righe fra 50 e 56 px', alte.every(h => h >= 50 && h <= 56), alte.join());
    const su = await ordinaPer('ultimo');
    const giu = await ordinaPer('ultimo');
    registro.controlla('per ultimo arrivo, chi non ne ha in fondo nei due versi', su === 'Fornitore,Gamma,Alfa,Beta' && giu === 'Alfa,Gamma,Fornitore,Beta', `${su} · ${giu}`);
    const nsu = await ordinaPer('fornitore');
    const ngiu = await ordinaPer('fornitore');
    registro.controlla('per nome nei due versi, senza nome sempre in fondo', nsu === 'Alfa,Beta,Gamma,Fornitore' && ngiu === 'Gamma,Beta,Alfa,Fornitore', `${nsu} · ${ngiu}`);

    registro.titolo('2 La riga aperta');
    await pronta(F);
    await apri(f, 'Alfa');
    const ordini = await f.$$eval('.mg-pf-ord', x => x.map(r => Number(r.dataset.ordine)).join());
    registro.controlla('gli ordini dal più recente, una riga ciascuno, due «Passata»',
      ordini === '703,702,701' && (await f.$$('.mg-pf-ord .mg-passata')).length === 2 && !/Pezzo ordinato|Vite speciale/.test(await testo(f, '.mg-pf-sez-ordini')), ordini);
    registro.controlla('le 5 bolle più recenti, poi «e altre 2»', (await f.$$('.mg-bol-dentro a.mg-pf-bolla')).length === 5 && (await testo(f, '.mg-pf-sez-bolle')).endsWith('e altre 2'), await testo(f, '.mg-pf-sez-bolle'));
    registro.controlla('titolo «Bolle registrate di questo fornitore»', await testo(f, '.mg-pf-sez-bolle .mg-bol-titolo') === 'Bolle registrate di questo fornitore', await testo(f, '.mg-pf-sez-bolle .mg-bol-titolo'));
    const cinque = await f.$$eval('.mg-bol-dentro a.mg-pf-bolla', x => x.map(a => `${a.dataset.bolla} ${a.textContent.replace(/\s+/g, ' ').trim()}`));
    registro.controlla('sono le n. N1–N5, dalla più recente, con la data «GG/MM»',
      cinque.join('|') === [1, 2, 3, 4, 5].map(n => `${n} Bolla n. N${n} · ${corta(n)} ›`).join('|'), cinque.join(' / '));
    const date = await testo(f, '.mg-pf-ord[data-ordine="701"]');
    registro.controlla('date «GG/MM» anche negli ordini', date.includes(`Ordine del ${corta(30)} ·`) && date.includes(`consegna prevista ${corta(10)}`), date);
    const materiali = await f.$$eval('.mg-pf-materiali tbody tr', x => x.map(r => r.dataset.materiale).join('|'));
    registro.controlla('i materiali dal più recente', materiali === 'Mattone inventato|Calce di prova', materiali);
    const righe = await f.$$eval('.mg-pf-materiali tbody tr', x => x.map(r => Math.round(r.getBoundingClientRect().height)));
    registro.controlla('materiali di una riga di testo', righe.every(h => h <= 40), righe.join());
    await apri(f, 'Beta');
    const soloOrdini = await testo(f, '.mg-bol-dentro');
    registro.controlla('una alla volta; Beta: le due frasi', await aperte(f) === 'Beta'
      && soloOrdini.includes('Non risulta arrivato niente da questo fornitore.') && soloOrdini.includes('Nessuna bolla registrata di questo fornitore.'), soloOrdini);
    await apri(f, 'Beta');
    registro.controlla('il secondo tocco chiude', await aperte(f) === '' && (await f.$('tr.mg-arr-dentro')) === null);
    await f.focus('tr.mg-tr-fornitore[data-fornitore^="Gamma"] .mg-apri');
    await f.keyboard.press('Enter');
    registro.controlla('Invio apre, e il fuoco resta sulla freccia', await aperte(f) === 'Gamma' && await f.evaluate(() => document.activeElement.classList.contains('mg-apri')));

    registro.titolo('3 La ricerca di un materiale apre la riga');
    await pronta(F);
    await apri(f, 'Gamma');
    await f.fill('#mg-pf-cerca', 'calce');
    await f.waitForTimeout(80);
    registro.controlla('«calce»: solo Alfa, aperta, in semibold; le bolle restano in riga',
      await nomi(f) === 'Alfa' && await aperte(f) === 'Alfa' && await testo(f, '.mg-trovato') === 'Calce di prova' && (await celle('Alfa'))[4] === '7', `${await nomi(f)} · ${await aperte(f)}`);
    const scrivi = async q => {
      await f.fill('#mg-pf-cerca', q);
      await f.waitForTimeout(80);
    };
    const inCalce = await celle('Alfa');
    registro.controlla('«calce»: «1 di 2», «0 di 3», ultimo arrivo del fornitore (ieri), le passate restano',
      inCalce.join('|') === ['Alfa Prova', '1 di 2', corta(1), '0 di 3 2 passate', '7'].join('|'), inCalce.join('|'));
    registro.controlla('e sotto: «Nessuno dei 3 ordini aperti corrisponde alla ricerca.»',
      (await testo(f, '.mg-pf-sez-ordini')).endsWith('Nessuno dei 3 ordini aperti corrisponde alla ricerca.'), await testo(f, '.mg-pf-sez-ordini'));
    await scrivi('vite');
    const inVite = await celle('Alfa');
    registro.controlla('«vite»: «0 di 2», «1 di 3»', inVite[1] === '0 di 2' && inVite[3] === '1 di 3 2 passate', inVite.join('|'));
    registro.controlla('e sotto: «Nessuno dei 2 materiali arrivati corrisponde alla ricerca.»',
      await testo(f, '.mg-pf-sez-materiali') === 'Nessuno dei 2 materiali arrivati corrisponde alla ricerca.', await testo(f, '.mg-pf-sez-materiali'));
    await scrivi('tubo');
    registro.controlla('chi non ne ha davvero: «Nessun ordine aperto con questo fornitore.»',
      (await testo(f, '.mg-pf-sez-ordini')).endsWith('Nessun ordine aperto con questo fornitore.') && (await celle('Gamma'))[3] === '—', await testo(f, '.mg-pf-sez-ordini'));
    const singole = await f.evaluate(async () => {
      const m = await import('./modules/magazzino/fornitori.js');
      return [m.nessunOrdine(1), m.nessunMateriale(1)];
    });
    registro.controlla('con uno solo: le due frasi al singolare',
      singole.join('|') === 'L\'ordine aperto non corrisponde alla ricerca.|Il materiale arrivato non corrisponde alla ricerca.', singole.join('|'));
    await scrivi('');
    registro.controlla('tolta la ricerca torna la riga scelta prima', await aperte(f) === 'Gamma', await aperte(f));
    await vai(L, V, '.mg-pf-blocco');
    await L.pagina.fill('#mg-pf-cerca', 'calce');
    await L.pagina.waitForTimeout(150);
    const telCalce = await testo(L.pagina, '.mg-pf-blocco[data-fornitore^="Alfa"]');
    registro.controlla('al telefono, «calce»: la frase sugli ordini, e nessuna sulle bolle',
      telCalce.includes('Nessuno dei 3 ordini aperti corrisponde alla ricerca.') && !telCalce.includes('Nessun ordine aperto') && !/bolla registrata/.test(telCalce), telCalce);
    await L.pagina.fill('#mg-pf-cerca', 'vite');
    await L.pagina.waitForTimeout(150);
    const telVite = await testo(L.pagina, '.mg-pf-blocco[data-fornitore^="Alfa"]');
    registro.controlla('al telefono, «vite»: la frase sui materiali',
      telVite.includes('Nessuno dei 2 materiali arrivati corrisponde alla ricerca.') && !telVite.includes('Non risulta arrivato'), telVite);

    // «Indietro» con la riga aperta dalla ricerca: non diventa la scelta.
    await pronta(F);
    await apri(f, 'Gamma');
    await scrivi('calce');
    await f.click('.mg-bol-dentro a.mg-pf-bolla[data-bolla="1"]');
    await f.waitForSelector('.mg-tabella tr.mg-evidenza', { timeout: 8000 }).catch(() => {});
    await f.evaluate(() => history.back());
    await f.waitForSelector('.mg-pf-pc', { timeout: 8000 }).catch(() => {});
    await f.waitForTimeout(700);
    registro.controlla('«Indietro» ritrova la riga aperta dalla ricerca', await aperte(f) === 'Alfa', await aperte(f));
    await scrivi('');
    registro.controlla('e cancellando il testo torna quella scelta prima', await aperte(f) === 'Gamma', await aperte(f));

    registro.titolo('4 Da un collegamento, e «Indietro»');
    await pronta(F, '?fornitore=43');
    registro.controlla('si apre solo Gamma, cerca vuota', await aperte(f) === 'Gamma' && await f.$eval('#mg-pf-cerca', x => x.value) === '', await aperte(f));
    const misura = f.viewportSize();
    await f.setViewportSize({ width: misura.width, height: 320 });
    await pronta(F, '?fornitore=43');
    const vista = await f.$eval('tr.mg-tr-fornitore.mg-aperta', r => { const q = r.getBoundingClientRect(); return { su: Math.round(q.top), giu: Math.round(q.bottom), alto: window.innerHeight }; });
    registro.controlla('su uno schermo basso la sua riga è in vista', vista.su >= 0 && vista.giu <= vista.alto, JSON.stringify(vista));
    await f.setViewportSize(misura);
    await pronta(F);
    await f.fill('#mg-pf-cerca', 'prova');
    await ordinaPer('ultimo');
    await apri(f, 'Alfa');
    const prima = `${await nomi(f)} ${await aperte(f)}`;
    await f.click('.mg-pf-ord[data-ordine="703"] a');
    await f.waitForSelector('tr.mg-tr-ordine.mg-aperta[data-ordine="703"]', { timeout: 8000 }).catch(() => {});
    await f.evaluate(() => history.back());
    await f.waitForSelector('.mg-pf-pc', { timeout: 8000 }).catch(() => {});
    await f.waitForTimeout(700);
    const dopo = `${await nomi(f)} ${await aperte(f)}`;
    registro.controlla('«Indietro» ritrova testo cercato, ordine scelto e riga aperta',
      dopo === prima && await f.$eval('#mg-pf-cerca', x => x.value) === 'prova' && /Ultimo arrivo/.test(await testo(f, 'th.mg-attiva')), `${prima} · ${dopo}`);

    registro.titolo('5 Il filtro «Consegna prevista»');
    registro.controlla('con le date c\'è', (await f.$('#mg-pf-settimana')) !== null);
    // La sezione 4 lascia una ricerca e un ordine scelto: si riparte puliti.
    await vai(F, '#/home', '#barra-moduli');
    await pronta(F);
    await f.selectOption('#mg-pf-settimana', lunedi(giornoFa(-5)));
    await f.waitForTimeout(80);
    const sett = await celle('Alfa');
    registro.controlla('la settimana fra 5 giorni: Alfa e Beta, «1 di 3», i materiali restano 2',
      await nomi(f) === 'Alfa,Beta' && sett[1] === '2' && sett[3] === '1 di 3 2 passate', `${await nomi(f)} · ${sett.join('|')}`);
    await apri(f, 'Alfa');
    const soli = await f.$$eval('.mg-pf-ord', x => x.map(r => r.dataset.ordine).join());
    registro.controlla('aperta, il solo ordine di quella settimana', soli === '703', soli);
    await f.fill('#mg-pf-cerca', 'vite');
    await f.waitForTimeout(80);
    const insieme = await celle('Alfa');
    registro.controlla('con «vite» insieme: la sola Alfa, «0 di 2» e «1 di 3»',
      await nomi(f) === 'Alfa' && insieme[1] === '0 di 2' && insieme[3] === '1 di 3 2 passate', `${await nomi(f)} · ${insieme.join('|')}`);
    await f.fill('#mg-pf-cerca', 'calce');
    await f.waitForTimeout(80);
    registro.controlla('«calce» in quella settimana non c\'è', (await f.$$('tr.mg-tr-fornitore')).length === 0 && (await f.$('.mg-pf-nessuno')) !== null, await nomi(f));
    const gm = g => `${g.slice(8, 10)}/${g.slice(5, 7)}`;
    const da = lunedi(giornoFa(-5));
    const a = new Date(Date.parse(`${da}T00:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
    const attesa = `Per «calce» nessun ordine nella settimana dal ${gm(da)} al ${gm(a)}. Si trova con «Tutte le settimane».`;
    registro.controlla('e dice quale settimana', await testo(f, '.mg-pf-nessuno') === attesa, await testo(f, '.mg-pf-nessuno'));
    await f.fill('#mg-pf-cerca', 'vite');
    await f.selectOption('#mg-pf-settimana', '');
    await f.waitForTimeout(80);
    const daRicerca = await aperte(f);
    await apri(f, 'Alfa');
    await f.selectOption('#mg-pf-settimana', lunedi(giornoFa(-5)));
    await f.waitForTimeout(80);
    registro.controlla('chiusa a mano, resta chiusa cambiando settimana',
      daRicerca === 'Alfa' && await nomi(f) === 'Alfa' && await aperte(f) === '', `${daRicerca} · ${await nomi(f)} · ${await aperte(f)}`);
    await f.fill('#mg-pf-cerca', 'inesistente');
    await f.waitForTimeout(80);
    registro.controlla('chi non c\'è in nessuna settimana: la frase di sempre',
      await testo(f, '.mg-pf-nessuno') === 'Nessun fornitore o materiale con «inesistente».', await testo(f, '.mg-pf-nessuno'));
    await f.fill('#mg-pf-cerca', 'calce');
    await f.selectOption('#mg-pf-settimana', '');
    await f.waitForTimeout(80);
    registro.controlla('tolta la settimana, la riga trovata si riapre', await aperte(f) === 'Alfa', await aperte(f));
    await f.fill('#mg-pf-cerca', '');
    await f.selectOption('#mg-pf-settimana', '');
    senzaDate = true;
    const S = await banco.dispositivo('S', PC);
    await pronta(S);
    registro.controlla('se nessun ordine ha la data non si mostra', (await S.pagina.$('#mg-pf-settimana')) === null);
    await S.contesto.close();
    senzaDate = false;
    unaSenzaData = true;
    const U = await banco.dispositivo('U', PC);
    await pronta(U);
    await apri(U.pagina, 'Beta');
    const titoloBeta = await testo(U.pagina, '.mg-pf-sez-ordini .mg-bol-titolo');
    registro.controlla('«senza consegna prevista» si dice una volta, nel titolo',
      titoloBeta === 'Ordini aperti · 1 senza consegna prevista' && !/non indicata/.test(await testo(U.pagina, '.mg-bol-dentro')), titoloBeta);
    await U.pagina.fill('#mg-pf-cerca', 'calce');
    await U.pagina.selectOption('#mg-pf-settimana', { label: 'Senza data' });
    await U.pagina.waitForTimeout(80);
    const senza = await testo(U.pagina, '.mg-pf-nessuno');
    registro.controlla('col filtro «Senza data» la frase lo dice',
      senza === 'Per «calce» nessun ordine senza data prevista. Si trova con «Tutte le settimane».', senza);
    await U.contesto.close();
    unaSenzaData = false;

    registro.titolo('6 Al tocco');
    await pronta(G);
    await apri(G.pagina, 'Alfa');
    const grandi = await G.pagina.$$eval('.mg-apri, .mg-bol-dentro a', x => x.map(e => Math.round(e.getBoundingClientRect().height)));
    registro.controlla('frecce, ordini e bolle alti almeno 56', grandi.length === 12 && grandi.every(h => h >= 56), grandi.join());

    registro.titolo('7 Bolle che non si leggono');
    guastoBolle = true;
    const X = await banco.dispositivo('X', PC);
    await pronta(X);
    await apri(X.pagina, 'Alfa');
    const frase = await testo(X.pagina, '.mg-pf-sez-bolle');
    registro.controlla('da PC la pagina si apre; «Le bolle non si leggono.», il conto resta', frase === 'Le bolle non si leggono.' && await testo(X.pagina, 'tr.mg-tr-fornitore[data-fornitore^="Alfa"] > td:nth-child(5)') === '7', frase);
    await vai(L, V, '.mg-avviso');
    registro.controlla('al telefono come prima: l\'avviso, niente blocchi', (await L.pagina.$('.mg-pf-blocco')) === null);
    await X.contesto.close();
    guastoBolle = false;

    registro.titolo('Console');
    // L e X hanno avuto apposta il 500 delle bolle.
    registro.controllaConsole([F, G, S].flatMap(x => x.errori));
    registro.controllaConsole([L, X].flatMap(x => x.errori), ['status of 500']);
    for (const x of [F, L, G]) await x.contesto.close();
  },
};
