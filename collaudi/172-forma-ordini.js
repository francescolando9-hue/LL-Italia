// Collaudo 172 — la forma da PC di «Magazzino › Ordini aperti» («quali ordini non risultano ancora
// arrivati?»). Fonte: consegna del Designer del 30/12/2026, con le sue decisioni. DATI INVENTATI:
// fornitori, numeri e articoli non vengono da nessun archivio; le date sono contate da oggi.
//
// Le tre risposte del Magazzino (ordini, arrivato, bolle) sono finte, nella forma della funzione.
//   ordine  del            consegna prevista  righe
//   601     2 giorni fa    ieri (passata)     tre, una arrivata                 Alfa
//   602     5 giorni fa    fra 5 giorni       una, niente arrivato              Beta
//   603     5 giorni fa    nessuna            una, arrivata; senza numero       Gamma
//   604     10 giorni fa   8 giorni fa        una, 12 arrivati su 10            Alfa
//   605     40 giorni fa   30 giorni fa       nessuna                           Delta
//   606     60 giorni fa   nessuna            ventitré                          senza fornitore
//   607     70 giorni fa   oggi (non passata) una, niente arrivato              Delta
//   608     senza data     nessuna            una, niente arrivato              Alfa
// Bolle di Alfa: una al giorno da oggi a 7 giorni fa, più una di 90 giorni fa (prima di ogni ordine).
const { creaBanco, PC, TELEFONO } = require('./banco-arrivato');

const ROMA = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });
const giornoFa = n => ROMA.format(new Date(Date.now() - n * 86400000));
const riga = (articolo, ordinata, arrivata) => ({ articolo, ordinata, arrivata, manca: ordinata - arrivata, unita: 'pz' });
const ordine = (id, fa, fornitore, consegna, righe, numero = `ORD-${id}`) => ({
  id, data: fa === null ? null : giornoFa(fa), numero, fornitore, idFornitore: fornitore ? 41 : 0, consegnaPrevista: consegna === null ? null : giornoFa(consegna),
  arrivate: righe.filter(r => r.manca <= 0).length, righe,
});
const ORDINI = [
  ordine(601, 2, 'Alfa Prova srl', 1, [riga('Mattone inventato', 10, 0), riga('Caffè da cantiere', 5, 5), riga('Tubo di prova', 30, 0)]),
  ordine(602, 5, 'Beta Esempio spa', -5, [riga('Sacco di prova', 4, 0)]),
  ordine(603, 5, 'Gamma Finta srl', null, [riga('Rete di prova', 8, 8)], ''),
  ordine(604, 10, 'Alfa Prova srl', 8, [riga('Lastra di prova', 10, 12)]),
  ordine(605, 40, 'Delta Campione srl', 30, []),
  ordine(606, 60, '', null, Array.from({ length: 23 }, (_, i) => riga(`Pezzo inventato ${i + 1} dal nome lungo abbastanza da non stare nella sua colonna`, 2, 0))),
  ordine(607, 70, 'Delta Campione srl', 0, [riga('Guaina di prova', 3, 0)]),
  ordine(608, null, 'Alfa Prova srl', null, [riga('Chiodo di prova', 100, 0)]),
];
const DI_ALFA = [0, 1, 2, 3, 4, 5, 6, 7, 90];
const BOLLE = DI_ALFA.map((fa, i) => ({ id: i + 1, idClient: `prova-${i + 1}`, scattata: `${giornoFa(fa)}T09:00:00+01:00`, da: 'Caposquadra Uno', fase: '', righe: null, stato: 'Lavorata' }));
const CON_FOTO = BOLLE.map(b => ({
  id: b.id, idClient: b.idClient, articolo: 'Pezzo arrivato', quantita: 1, unita: 'pz', fornitore: 'Alfa Prova srl', idFornitore: 41,
  bolla: `N${b.id}`, fase: 'Murature', natura: 'Materiale', arrivato: b.scattata,
}));
// Di Gamma c'è il carico ma non la foto.
// Di Delta sette carichi senza foto, di sette bolle: una senza foto per chiave, una con la foto non letta, le altre senza chiave.
const SCIOLTE = Array.from({ length: 7 }, (_, i) => ({
  ...CON_FOTO[0], id: 200 + i, idClient: i === 0 ? 'SenzaFoto-200' : i === 1 ? 'persa-201' : '', fornitore: 'Delta Campione srl', bolla: `S${i + 1}`, arrivato: giornoFa(i),
}));
const CARICHI = [...CON_FOTO, { ...CON_FOTO[0], id: 99, idClient: '', fornitore: 'Gamma Finta srl', bolla: 'SF1', arrivato: giornoFa(1) }, ...SCIOLTE];

module.exports = {
  nome: 'La forma di «Magazzino › Ordini aperti» da PC: che cosa non risulta arrivato?',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const banco = await creaBanco({ browser, indirizzo: app.indirizzo, flow, aiuto });
    const { vai } = banco;
    const altro = flow.stato.risposte;
    let guasto = false;
    let guastoBolle = false;
    let troncate = false;
    flow.stato.risposte = async (d, n, url) => {
      const azione = url.startsWith('/magazzino') && d && d.azione;
      const corpo = { esito: 'ok', commessa: 'MNG', troncato: false, letto: new Date().toISOString() };
      if (azione === 'bolle') return guastoBolle ? { stato: 500, corpo: { esito: 'errore' } } : { stato: 200, corpo: { ...corpo, bolle: BOLLE, troncato: troncate } };
      if (azione === 'ordini') return { stato: 200, corpo: { ...corpo, ordini: ORDINI } };
      if (azione === 'arrivato') {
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
    const O = '#/magazzino/MNG/ordini';
    const piano = s => String(s || '').replace(/\s+/g, ' ').trim();
    const testo = (p, sel) => p.$eval(sel, x => x.textContent).then(piano).catch(() => '');
    const ids = p => p.$$eval('tr.mg-tr-ordine', x => x.map(r => Number(r.dataset.ordine)).join());
    const aperte = p => p.$$eval('tr.mg-arr-dentro', x => x.map(r => Number(r.dataset.dentro)).join());
    const cella = (id, n) => testo(f, `tr.mg-tr-ordine[data-ordine="${id}"] > td:nth-child(${n})`);
    const ordinaPer = async k => { await f.click(`.mg-ordina[data-chiave="${k}"]`); return ids(f); };
    const cerca = async v => { await f.fill('#mg-ord-cerca', v); await f.waitForTimeout(80); };
    const pronta = async (t, coda = '') => {
      await vai(t, `${O}${coda}`, '#mg-ordini-elenco .mg-scheda');
      await t.pagina.waitForTimeout(500);
    };
    const questAnno = giornoFa(0).slice(0, 4);
    const corta = n => {
      const g = giornoFa(n);
      return `${g.slice(8, 10)}/${g.slice(5, 7)}${g.startsWith(questAnno) ? '' : `/${g.slice(0, 4)}`}`;
    };

    registro.titolo('1 Colonne, ordine iniziale e parità');
    await pronta(F);
    const teste = await f.$$eval('.mg-ordini-pc > thead th', x => x.map(t => t.textContent.replace(/[↕↑↓]/g, '').trim()).join('|'));
    registro.controlla('colonne: Ordinato il, Fornitore, Ordine, Che cosa, Consegna prevista e la freccia', teste === 'Ordinato il|Fornitore|Ordine|Che cosa|Consegna prevista|', teste);
    registro.controlla('dal più recente, a parità l\'ultimo registrato; nessuna riga aperta', await ids(f) === '601,603,602,604,605,606,607,608' && await aperte(f) === '', await ids(f));
    const alte = await f.$$eval('tr.mg-tr-ordine', x => x.map(r => Math.round(r.getBoundingClientRect().height)));
    registro.controlla('righe chiuse fra 50 e 56 px, anche coi nomi lunghi', alte.every(h => h >= 50 && h <= 56), alte.join());
    const vie = await f.$$eval('tr.mg-tr-ordine', x => x.map(r => r.querySelectorAll('a').length).join());
    registro.controlla('in riga il solo collegamento del fornitore', vie === '1,1,1,1,1,0,1,1', vie);
    registro.controlla('«Ordinato il» per data: il più vecchio per primo al primo tocco, senza data in fondo', await ordinaPer('data') === '607,606,605,604,602,603,601,608', await ids(f));
    const su = await ordinaPer('consegnaPrevista');
    const giu = await ordinaPer('consegnaPrevista');
    registro.controlla('per consegna prevista, senza data in fondo nei due versi', su === '605,604,601,607,602,603,606,608' && giu === '602,607,601,604,605,603,606,608', `${su} · ${giu}`);
    const fsu = await ordinaPer('fornitore');
    const fgiu = await ordinaPer('fornitore');
    registro.controlla('per fornitore, a parità dal più recente nei due versi', fsu === '601,604,608,602,605,607,603,606' && fgiu === '603,605,607,602,601,604,608,606', `${fsu} · ${fgiu}`);

    registro.titolo('2 Ciò che dice la riga');
    await pronta(F);
    registro.controlla('date «GG/MM»; senza numero e senza consegna «—»', await cella(601, 1) === corta(2) && await cella(603, 3) === '—' && await cella(603, 5) === '—', `${await cella(601, 1)} · ${await cella(603, 3)}`);
    registro.controlla('primo articolo non arrivato con la quantità, «+ 1 articolo», «1 di 3 arrivati»', await cella(601, 4) === 'Mattone inventato·10 pz+ 1 articolo·1 di 3 arrivati', await cella(601, 4));
    registro.controlla('a zero righe complete il conto tace', await cella(602, 4) === 'Sacco di prova·4 pz', await cella(602, 4));
    registro.controlla('«Tutto arrivato», e «Oltre l’ordinato»', await cella(603, 4) === 'Tutto arrivato' && await cella(604, 4) === 'Tutto arrivato Oltre l’ordinato', `${await cella(603, 4)} · ${await cella(604, 4)}`);
    const passate = await f.$$eval('.mg-passata', x => x.map(p => `${p.closest('tr').dataset.ordine} ${p.textContent}`).join());
    registro.controlla('«Passata» solo se la data è passata e qualcosa non risulta arrivato', passate === '601 Passata,605 Passata', passate);
    registro.controlla('consegna prevista oggi: la data, non «Passata»', await cella(607, 5) === corta(0), await cella(607, 5));
    const assi = await f.$$eval('tr.mg-tr-ordine[data-ordine="601"] > td', x => [x[0], x[4].querySelector('.mg-ord-data')].map(c => {
      const nodo = c.firstChild;
      const r = document.createRange();
      r.selectNodeContents(nodo);
      const b = r.getBoundingClientRect();
      return b.top + b.height / 2;
    }));
    registro.controlla('la data con la pillola sta all\'altezza delle altre', Math.abs(assi[0] - assi[1]) < 1, assi.join());
    registro.controlla('la pagina non dice «in ritardo»', !/ritardo/i.test(await testo(f, '#mg-corpo')));
    registro.controlla('il conto: «8 ordini · 2 con consegna prevista passata»', await testo(f, '#mg-ord-conto') === '8 ordini · 2 con consegna prevista passata', await testo(f, '#mg-ord-conto'));

    registro.titolo('3 La riga aperta');
    const bolle = () => f.$eval('tr.mg-arr-dentro', x => ({
      teste: [...x.querySelectorAll('.mg-arr-articoli th')].map(t => t.textContent).join('|'),
      righe: x.querySelectorAll('.mg-arr-articoli tbody tr').length,
      vie: x.querySelectorAll('a.mg-vai-bolla').length,
      testo: x.textContent.replace(/\s+/g, ' ').trim(),
    }));
    await f.click('tr.mg-tr-ordine[data-ordine="601"] > td:nth-child(4)');
    const a = await bolle();
    registro.controlla('gli articoli, tutti, col «Residuo»', a.righe === 3 && a.teste === 'Articolo|Ordinato|Arrivato|Residuo|Unità', JSON.stringify(a));
    registro.controlla('solo le bolle dal giorno dell\'ordine', a.vie === 3 && a.testo.includes('Bolle registrate di questo fornitore dopo l\'ordine'), String(a.vie));
    const nomi = await f.$$eval('tr.mg-arr-dentro a.mg-vai-bolla', x => x.map(l => l.textContent.replace(/\u00a0/g, ' ').trim()));
    registro.controlla('ogni bolla dice numero e giorno', nomi.join('|') === [0, 1, 2].map(n => `Bolla n. N${n + 1} · ${corta(n)} ›`).join('|'), nomi.join('|'));
    await f.click('tr.mg-tr-ordine[data-ordine="604"] .mg-apri');
    const b = await bolle();
    registro.controlla('una alla volta; le 5 più recenti, poi «e altre 3»', await aperte(f) === '604' && b.vie === 5 && b.testo.includes('e altre 3'), b.testo.slice(0, 200));
    await f.click('tr.mg-tr-ordine[data-ordine="602"] > td:nth-child(4)');
    registro.controlla('senza bolle dopo l\'ordine la frase', (await bolle()).testo.includes('Nessuna bolla registrata di questo fornitore dopo l\'ordine.'));
    await f.click('tr.mg-tr-ordine[data-ordine="603"] > td:nth-child(4)');
    const sf = await bolle();
    registro.controlla('una bolla senza foto si conta: in testo, senza collegamento e senza «Nessuna»',
      sf.vie === 0 && sf.testo.includes(`Bolla n. SF1 · ${corta(1)}`) && !sf.testo.includes('Nessuna bolla'), sf.testo.slice(-120));
    await f.click('tr.mg-tr-ordine[data-ordine="607"] > td:nth-child(4)');
    const sd = await bolle();
    const sciolte = await f.$$eval('tr.mg-arr-dentro .mg-ord-sciolta', x => x.map(s => s.textContent.replace(/\s+/g, ' ').trim()));
    registro.controlla('sette bolle senza foto: cinque, poi «e altre 2», e nessun collegamento',
      sciolte.length === 5 && sd.vie === 0 && sd.testo.endsWith('e altre 2'), sd.testo.slice(-160));
    registro.controlla('di ognuna il perché, come in «Per fornitore»: «senza foto», «foto non trovata», niente senza chiave',
      sciolte.slice(0, 3).join('|') === [`Bolla n. S1 · ${corta(0)} senza foto`, `Bolla n. S2 · ${corta(1)} foto non trovata`, `Bolla n. S3 · ${corta(2)}`].join('|'), sciolte.join('|'));
    await f.click('tr.mg-tr-ordine[data-ordine="605"] > td:nth-child(4)');
    registro.controlla('un ordine senza righe lo dice', (await bolle()).testo.startsWith('Quest\'ordine non ha righe.'));
    await f.click('tr.mg-tr-ordine[data-ordine="606"] > td:nth-child(4)');
    registro.controlla('senza fornitore: dice che le bolle non si possono cercare', (await bolle()).testo.includes('L\'ordine non ha un fornitore: le bolle non si possono cercare.'));
    await f.click('tr.mg-tr-ordine[data-ordine="608"] > td:nth-child(4)');
    const s = await bolle();
    registro.controlla('senza data: tutte le bolle del fornitore, le 5 più recenti, senza «dopo l\'ordine»',
      s.vie === 5 && s.testo.includes('Bolle registrate di questo fornitore') && !s.testo.includes('dopo l\'ordine') && s.testo.includes('e altre 4'), s.testo.slice(0, 200));
    await f.focus('tr.mg-tr-ordine[data-ordine="601"] .mg-apri');
    await f.keyboard.press('Enter');
    registro.controlla('Invio apre, e il fuoco resta sulla freccia', await aperte(f) === '601' && await f.evaluate(() => document.activeElement.classList.contains('mg-apri')));

    registro.titolo('4 La ricerca');
    await pronta(F);
    await cerca('TUBO');
    registro.controlla('per articolo, in semibold al posto del primo; conto sulle viste',
      await ids(f) === '601' && (await cella(601, 4)).startsWith('Tubo di prova') && await testo(f, '#mg-ord-conto') === '1 di 8 ordini · 1 con consegna prevista passata', await testo(f, '#mg-ord-conto'));
    await cerca('alfa');
    registro.controlla('per fornitore', await ids(f) === '601,604,608', await ids(f));
    await cerca('ord-602');
    registro.controlla('per numero', await ids(f) === '602', await ids(f));
    await cerca('zzz');
    registro.controlla('niente trovato: la frase', await testo(f, '.mg-arr-niente') === 'Nessun ordine con «zzz».' && await testo(f, '#mg-ord-conto') === '0 di 8 ordini', await testo(f, '.mg-arr-niente'));

    registro.titolo('5 Da un collegamento, e «Indietro»');
    await pronta(F, '?ordine=606');
    registro.controlla('l\'ordine chiesto: aperto, evidenziato',
      await aperte(f) === '606' && await f.$('tr.mg-evidenza[data-ordine="606"][aria-current="true"]') !== null && (await bolle()).righe === 23);
    const inVista = await f.$eval('tr.mg-tr-ordine[data-ordine="606"]', x => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; });
    registro.controlla('la riga chiesta da «?ordine=» è in vista', inVista);
    await pronta(F);
    await cerca('alfa');
    await f.click('.mg-ordina[data-chiave="consegnaPrevista"]');
    await f.click('tr.mg-tr-ordine[data-ordine="604"] > td:nth-child(4)');
    const prima = `${await ids(f)} ${await aperte(f)}`;
    await f.click('tr.mg-tr-ordine[data-ordine="604"] .mg-vai-fornitore');
    await f.waitForSelector('.mg-pf-pc', { timeout: 8000 });
    await f.evaluate(() => history.back());
    await f.waitForSelector('tr.mg-tr-ordine[data-ordine="604"]', { timeout: 8000 }).catch(() => {});
    await f.waitForTimeout(700);
    const dopo = `${await ids(f)} ${await aperte(f)}`;
    registro.controlla('«Indietro» ritrova testo cercato, ordine scelto e riga aperta',
      dopo === prima && await f.$eval('#mg-ord-cerca', x => x.value) === 'alfa' && /Consegna/.test(await testo(f, 'th.mg-attiva')), `${prima} · ${dopo}`);

    registro.titolo('6 Al tocco');
    await pronta(G);
    await G.pagina.click('tr.mg-tr-ordine[data-ordine="601"] > td:nth-child(4)');
    const grandi = await G.pagina.$$eval('.mg-apri, .mg-bol-dentro a', x => x.map(e => Math.round(e.getBoundingClientRect().height)));
    registro.controlla('freccia e bolle alte almeno 56', grandi.length === 11 && grandi.every(h => h >= 56), grandi.join());

    registro.titolo('7 Al telefono niente cambia');
    await vai(L, O, '.mg-riga-ordine');
    await l.waitForTimeout(500);
    const alTelefono = await l.$$eval('.mg-riga-ordine', x => x.map(r => Number(r.dataset.ordine)).join());
    registro.controlla('niente tabella né ricerca; gli ordini nell\'ordine del server', await l.$('.mg-ordini-pc') === null && await l.$('#mg-ord-cerca') === null && alTelefono === '601,602,603,604,605,606,607,608', alTelefono);
    await l.click('.mg-riga-ordine[data-ordine="604"]');
    registro.controlla('nell\'ordine aperto tutte le bolle del fornitore, anche di prima dell\'ordine', (await l.$$('.mg-sotto-righe .mg-vai-bolla')).length === 9);
    const sotto = await l.$$eval('.mg-sotto-righe .mg-sottoriga', x => x.map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    const primaBolla = await testo(l, '.mg-sotto-righe .mg-vai-bolla');
    registro.controlla('sottorighe e nome delle bolle come prima: «12 di 10 pz», «Bolla del …»',
      sotto.length === 1 && sotto[0].startsWith('Lastra di prova 12 di 10 pz') && primaBolla.startsWith('Bolla del '), `${sotto.join('|')} · ${primaBolla}`);
    registro.controlla('niente di lato a 390', await l.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await l.click('.mg-riga-ordine[data-ordine="603"]');
    const solaSenza = await testo(l, '.mg-sotto-righe .mg-legami');
    registro.controlla('solo bolle senza foto: non dice «Nessuna»',
      solaSenza.endsWith('C\'è 1 bolla di questo fornitore, ma la foto non si può aprire.') && !solaSenza.includes('Nessuna bolla'), solaSenza);
    await l.click('.mg-riga-ordine[data-ordine="607"]');
    const sette = await testo(l, '.mg-sotto-righe .mg-legami');
    registro.controlla('con più d\'una il numero', sette.endsWith('Ci sono 7 bolle di questo fornitore, ma la foto non si può aprire.'), sette);
    await l.click('.mg-riga-ordine[data-ordine="602"]');
    const nessunaTel = await testo(l, '.mg-sotto-righe .mg-legami');
    registro.controlla('chi non ne ha davvero: la frase di prima', nessunaTel.endsWith('Nessuna bolla di questo fornitore fra quelle del cantiere.'), nessunaTel);

    registro.titolo('8 Bolle che non si leggono');
    for (const [nome, quale] of [['X', 'carichi'], ['Y', 'bolle']]) {
      guasto = quale === 'carichi';
      guastoBolle = quale === 'bolle';
      const X = await banco.dispositivo(nome, PC);
      await pronta(X);
      await X.pagina.click('tr.mg-tr-ordine[data-ordine="601"] > td:nth-child(4)');
      await X.pagina.waitForTimeout(500);
      const frase = await testo(X.pagina, '.mg-bol-dentro');
      registro.controlla(`lettura fallita (${quale}): «Le bolle non si leggono.», mai «nessuna»`, frase.includes('Le bolle non si leggono.') && !frase.includes('Nessuna'), frase.slice(-80));
      await X.contesto.close();
    }
    guasto = false;
    guastoBolle = false;

    registro.titolo('9 Elenco delle bolle troncato');
    troncate = true;
    const T = await banco.dispositivo('T', PC);
    await pronta(T);
    await T.pagina.click('tr.mg-tr-ordine[data-ordine="602"] > td:nth-child(4)');
    await T.pagina.waitForTimeout(500);
    const corta602 = await testo(T.pagina, '.mg-bol-dentro');
    registro.controlla('senza bolle e con l\'elenco troncato dice «fra le più recenti»',
      corta602.includes('Nessuna bolla registrata di questo fornitore dopo l\'ordine fra le più recenti.'), corta602.slice(-100));
    await T.contesto.close();
    const U = await banco.dispositivo('U', TELEFONO);
    await vai(U, O, '.mg-riga-ordine');
    await U.pagina.waitForTimeout(500);
    await U.pagina.click('.mg-riga-ordine[data-ordine="602"]');
    const tel602 = await testo(U.pagina, '.mg-sotto-righe .mg-legami');
    registro.controlla('al telefono, elenco troncato: «fra le più recenti»', tel602.endsWith('Nessuna bolla di questo fornitore fra le più recenti del cantiere.'), tel602);
    await U.contesto.close();
    troncate = false;

    registro.titolo('Console');
    registro.controllaConsole([F, L, G].flatMap(x => x.errori));
    for (const x of [F, L, G]) await x.contesto.close();
  },
};
