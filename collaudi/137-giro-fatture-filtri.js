// Collaudo 137 — Giro fatture: la scelta per fornitore e scadenza, da PC (Francesco, 28/12/2026).
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI) con le scadenze di scadenze-finte.js,
// un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo; sul codice di 0b5d300 rossi in tutte le parti:
//   1  funzioni: il pezzo del nome senza badare a maiuscole e accenti; «entro il» comprende il giorno stesso, anche
//      scritto come istante; senza scadenza fuori col filtro della data e contate;
//   2  senza filtri: 55 righe «da fare» (delle 60 del giro 5 le ha già autorizzate il giro), ognuna con «Scade il …» o
//      «Senza scadenza», niente conteggio e niente «Togli i filtri»;
//   3  «BIAN»: 9 righe, «9 di 55 fatture»; con «entro il 31/12»: 5 righe, «5 di 55 fatture», «2 senza scadenza restano
//      fuori», dentro ogni gruppo per scadenza; solo la data: quelle entro il 31/12; «Mostra: tutte» conta su 60;
//      «Togli i filtri» torna a 55;
//   4  la fattura aperta esce dai filtri: la scheda non la mostra più, e A autorizza solo una di quelle a vista;
//   5  nessun risultato: la frase, scheda vuota, A non fa niente;
//   6  aperta una fattura l'elenco si chiude in striscia: conteggio e «Togli i filtri» restano a vista;
//   7  «Chiudi il giro»: la frase non promette la mail, dice la notifica a chi ha «Da pagare»;
//   8  al telefono nessun campo di filtro.
//
// Secondo giro (Responsabile App, 28/12/2026 14:33), PREVISIONE scritta prima; sul codice di 548bd71 rosse le parti 1, 2, 3 e 9:
//   - il menù «entro il» / «proprio il» al posto della scritta: «proprio il» tiene solo il giorno scelto;
//   - con «entro il» in testa «2 già scadute» accanto a «2 senza scadenza restano fuori» (con «proprio il» no);
//   - le voci scadute dicono «Scaduta il», quella che scade oggi «Scade il»; nel caso vero «entro il» dà 6 delle 9 di
//     Bianchi (con la nota di credito), «proprio il» 3.
const path = require('path');
const { pathToFileURL } = require('url');
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');
const { FORNITORE, OGGI, ENTRO, DENTRO, PROPRIO, SCADUTE, it, piu, scriviScadenze, chiaviDi } = require('./scadenze-finte');

const PORTA = aiuto.PORTA_APP + 68; // +68 app, +69 funzioni
const RADICE = path.resolve(__dirname, '..');
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture: filtri per fornitore e scadenza, da PC',

  async esegui({ browser, registro }) {
    const conPagina = async (fai, { width = 1536, height = 864, attendi = '.gf-fattura' } = {}) => {
      const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
      let t = null;
      try {
        const stato = banco.archivioGiro.stato;
        scriviScadenze(stato);
        t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
        const p = t.pagina;
        p.setDefaultTimeout(10000);
        await p.goto(`${banco.app.indirizzo}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        await p.goto(`${banco.app.indirizzo}/index.html#/giro-fatture`);
        await p.waitForSelector(attendi, { timeout: 20000 });
        const righe = () => p.$$eval('.gf-riga', x => x.map(y => y.dataset.chiave));
        const scrivi = async (sel, valore) => { await p.fill(sel, valore); await attesa(700); };
        await fai({
          p, stato, righe,
          testo: sel => p.$eval(sel, x => x.innerText.replace(/\s+/g, ' ').trim()).catch(() => ''),
          fornitore: v => scrivi('#gf-f-fornitore', v),
          entro: v => scrivi('#gf-f-scadenza', v),
          modo: async v => { await p.selectOption('#gf-f-modo', v); await attesa(700); },
          eventi: () => stato.decisioni,
          aperta: () => p.$eval('.gf-fattura', x => x.dataset.chiave).catch(() => ''),
          finoA: async (cosa, giri = 48) => { for (let i = 0; i < giri && !(await cosa()); i += 1) await attesa(250); },
        });
      } catch (e) {
        registro.controlla('la parte arriva in fondo', false, String(e && e.message).split('\n').slice(0, 3).join(' '));
      } finally {
        if (t) await t.contesto.close().catch(() => {});
        await banco.chiudi();
      }
    };
    const stesse = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

    registro.titolo('1 Le funzioni del filtro');
    const m = await import(pathToFileURL(path.join(RADICE, 'modules', 'giro-fatture', 'index.js')).href);
    const finte = [
      { chiave: 'a', fornitore: 'Società Èmme Srl', scadenza: '2026-12-31' },
      { chiave: 'b', fornitore: 'societa emme srl', scadenza: '2026-12-31T00:00:00.000Z' },
      { chiave: 'c', fornitore: 'Società Èmme Srl', scadenza: '2027-01-01' },
      { chiave: 'd', fornitore: 'Società Èmme Srl', scadenza: null },
      { chiave: 'e', fornitore: 'Altra Srl', scadenza: '2026-12-01' },
    ];
    const f = typeof m.filtraFatture === 'function' ? (fornitore, giorno, modo) => m.filtraFatture(finte, { fornitore, giorno, modo }).map(x => x.chiave).join('') : () => 'assente';
    registro.controlla('pezzo del nome, maiuscole e accenti', f('  SOCIETA  em ', '') === 'abcd', f('  SOCIETA  em ', ''));
    registro.controlla('«entro il» comprende il giorno, anche come istante; senza scadenza fuori', f('', '2026-12-31') === 'abe', f('', '2026-12-31'));
    registro.controlla('insieme', f('emme', '2026-12-31') === 'ab', f('emme', '2026-12-31'));
    registro.controlla('nessun filtro: tutte', f('', '') === 'abcde', f('', ''));
    registro.controlla('una data a metà (anno 0002) non è un filtro', f('', '0002-12-31') === 'abcde', f('', '0002-12-31'));
    registro.controlla('«proprio il»: solo quel giorno', f('', '2026-12-31', 'proprio') === 'ab' && f('', '2027-01-01', 'proprio') === 'c', `${f('', '2026-12-31', 'proprio')} · ${f('', '2027-01-01', 'proprio')}`);
    const s = typeof m.eScaduta === 'function' ? scadenza => m.eScaduta({ scadenza }, '2026-12-28') : () => 'assente';
    registro.controlla('scaduta è prima di oggi: ieri sì; oggi, domani e senza scadenza no', s('2026-12-27') === true && s('2026-12-28') === false && s('2026-12-29') === false && s(null) === false, `${s('2026-12-27')} ${s('2026-12-28')} ${s('2026-12-29')} ${s(null)}`);

    registro.titolo('2 Senza filtri');
    await conPagina(async ({ p, righe }) => {
      const scadenze = await p.$$eval('.gf-riga', x => x.map(y => (y.querySelector('.gf-riga-scadenza') || {}).textContent || ''));
      registro.controlla('55 righe, ognuna con «Scade il …», «Scaduta il …» o «Senza scadenza»', scadenze.length === 55 && scadenze.every(x => /^((Scade|Scaduta) il \d\d\/\d\d\/\d{4}|Senza scadenza)$/.test(x.trim())), `${scadenze.length}: ${[...new Set(scadenze)].join(' | ')}`);
      const sbagliate = scadenze.map(x => x.trim()).filter(x => x !== 'Senza scadenza').filter(x => x.startsWith('Scaduta') !== (x.slice(-10).split('/').reverse().join('-') < OGGI));
      registro.controlla('«Scaduta il» per quelle prima di oggi, «Scade il» per le altre (oggi compreso)', sbagliate.length === 0 && scadenze.some(x => x.trim() === `Scade il ${it(OGGI)}`) && scadenze.some(x => x.startsWith('Scaduta')), sbagliate.join(' | ') || [...new Set(scadenze)].join(' | '));
      registro.controlla('il menù parte da «entro il», al posto della scritta', await p.$eval('#gf-f-modo', x => x.value).catch(() => 'assente') === 'entro' && !/Scadenza entro il/.test(await p.$eval('.gf-filtri', x => x.textContent)));
      registro.controlla('niente conteggio e niente «Togli i filtri»', await p.$('#gf-togli-filtri') === null && !/ di \d+ fattur/.test(await p.$eval('.gf-sopra', x => x.innerText)));
      registro.controlla('i due campi ci sono, vuoti', await p.$eval('#gf-f-fornitore', x => x.value) === '' && await p.$eval('#gf-f-scadenza', x => x.value) === '');
      registro.controlla('nessuna riga tolta senza filtri', (await righe()).length === 55);
    });

    registro.titolo('2 bis La scheda dice le scadute come l\'elenco');
    await conPagina(async ({ p, stato, testo, aperta, finoA }) => {
      // La scaduta da mesi e quella che scade oggi: nella riga sotto il fornitore, «scaduta il» e «scade il».
      for (const [posizione, parole] of [[15, `scaduta il ${it(piu(-95))}`], [8, `scade il ${it(OGGI)}`]]) {
        const k = stato.coda[posizione].Chiave;
        await aiuto.riapriElenco(p);
        await p.click(`.gf-riga[data-chiave="${k}"]`);
        await finoA(async () => await aperta() === k);
        const dati = await testo('.gf-testa-fattura');
        registro.controlla(`la scheda dice «${parole}»`, dati.includes(parole), dati);
      }
    });

    registro.titolo('3 Fornitore, scadenza, insieme e da soli');
    await conPagina(async ({ p, stato, righe, testo, fornitore, entro, modo }) => {
      await fornitore('BIAN');
      const solo = await righe();
      registro.controlla('«BIAN»: le 9 di Ferramenta Bianchi, «9 di 55 fatture»', solo.length === 9 && solo.every(k => stato.coda.find(c => c.Chiave === k).Fornitore === FORNITORE) && /9 di 55 fatture/.test(await testo('.gf-filtri')), `${solo.length} · ${await testo('.gf-filtri')}`);
      await entro(ENTRO);
      const due = await righe();
      registro.controlla('«entro il» il giorno scelto: le 6 attese, con le scadute e la nota di credito', stesse(due, chiaviDi(stato, DENTRO)), `${due.length}`);
      const filtro = await testo('.gf-filtri');
      registro.controlla('«6 di 55 fatture», «2 senza scadenza restano fuori», «2 già scadute»', /6 di 55 fatture/.test(filtro) && /2 senza scadenza restano fuori/.test(filtro) && /2 già scadute/.test(filtro), filtro);
      const gruppi = await p.$$eval('.gf-gruppo-elenco', x => x.map(g => [...g.querySelectorAll('.gf-riga-scadenza')].map(y => y.textContent.replace(/^(Scade|Scaduta) il /, '').split('/').reverse().join('-'))));
      registro.controlla('dentro ogni gruppo per scadenza', gruppi.length > 0 && gruppi.every(g => g.join() === [...g].sort().join()), JSON.stringify(gruppi));
      registro.controlla('un modo solo per toglierli: un pulsante', await p.$$eval('#gf-togli-filtri', x => x.length) === 1);
      await modo('proprio');
      const giorno = await righe();
      const nelGiorno = await testo('.gf-filtri');
      registro.controlla('«proprio il»: restano le 3 del giorno, niente scadute né note di credito', stesse(giorno, chiaviDi(stato, PROPRIO)) && /3 di 55 fatture/.test(nelGiorno) && /2 senza scadenza restano fuori/.test(nelGiorno) && !/già scadut/.test(nelGiorno), `${giorno.length} · ${nelGiorno}`);
      await entro(piu(-95));
      registro.controlla('«proprio il» un giorno passato: la scaduta di quel giorno', stesse(await righe(), chiaviDi(stato, [SCADUTE[0]])), `${(await righe()).length}`);
      await entro(ENTRO);
      await modo('entro');
      registro.controlla('tornato a «entro il»: di nuovo le 6', stesse(await righe(), chiaviDi(stato, DENTRO)), `${(await righe()).length}`);
      await fornitore('');
      const data = await righe();
      const attese = stato.coda.filter(c => c.Scadenza && c.Scadenza.slice(0, 10) <= ENTRO).map(c => c.Chiave);
      registro.controlla(`solo la data: le ${attese.length} entro il giorno scelto`, stesse(data, attese) && new RegExp(`${attese.length} di 55 fatture`).test(await testo('.gf-filtri')), `${data.length} · ${await testo('.gf-filtri')}`);
      await fornitore('bianchi');
      await p.selectOption('#gf-filtro', 'tutte');
      registro.controlla('«Mostra: tutte» tiene i filtri', stesse(await righe(), chiaviDi(stato, DENTRO)), `${(await righe()).length}`);
      await p.selectOption('#gf-filtro', 'da-fare');
      await p.click('#gf-togli-filtri');
      await attesa(400);
      registro.controlla('«Togli i filtri»: 55 righe, campi vuoti, conteggio sparito', (await righe()).length === 55 && await p.$eval('#gf-f-fornitore', x => x.value) === '' && await p.$eval('#gf-f-scadenza', x => x.value) === '' && await p.$('#gf-togli-filtri') === null, `${(await righe()).length}`);
      await fornitore('bianchi');
      await modo('proprio');
      await p.click('#gf-togli-filtri');
      await attesa(400);
      registro.controlla('«Togli i filtri» rimette «entro il»', await p.$eval('#gf-f-modo', x => x.value) === 'entro');
    });

    registro.titolo('4 La fattura aperta non resta fuori dai filtri');
    await conPagina(async ({ p, stato, fornitore, entro, aperta, eventi, finoA }) => {
      const primaAperta = await aperta();
      await fornitore('bianchi');
      await entro(ENTRO);
      await finoA(async () => chiaviDi(stato, DENTRO).includes(await aperta()));
      const ora = await aperta();
      registro.controlla('la scheda mostra una di quelle a vista, non quella di prima', ora !== primaAperta && chiaviDi(stato, DENTRO).includes(ora), `${primaAperta} → ${ora}`);
      await attesa(600);
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.keyboard.press('a');
      await p.keyboard.press('c');
      await attesa(8000);
      registro.controlla('le scelte da tastiera toccano solo fatture a vista', eventi().length > 0 && eventi().every(x => chiaviDi(stato, DENTRO).includes(x.Chiave)), `${eventi().length} eventi su ${[...new Set(eventi().map(x => x.Chiave))].join(', ')}`);
    });

    registro.titolo('5 Nessun risultato');
    await conPagina(async ({ p, fornitore, aperta, eventi, testo, righe }) => {
      await fornitore('zzz');
      registro.controlla('la frase, e «0 di 55 fatture»', (await righe()).length === 0 && /Nessuna fattura con questi filtri\./.test(await testo('[data-colonna="elenco"]')) && /0 di 55 fatture/.test(await testo('.gf-filtri')), `${await testo('[data-colonna="elenco"]')} · ${await testo('.gf-filtri')}`);
      registro.controlla('nessuna scheda', await aperta() === '' && /Scegli una fattura/.test(await testo('[data-colonna="scheda"]')), await testo('[data-colonna="scheda"]'));
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.keyboard.press('a');
      await attesa(7000);
      registro.controlla('A non fa niente', eventi().length === 0, `${eventi().length}`);
    });

    for (const { width, height } of [{ width: 1366, height: 768 }, { width: 1536, height: 864 }]) {
      registro.titolo(`6 A ${width}: con l'elenco chiuso il filtro si vede`);
      await conPagina(async ({ p, stato, fornitore, entro, testo, righe }) => {
        await fornitore('bianchi');
        await p.click(`.gf-riga[data-chiave="${(await righe())[1]}"]`);
        await p.waitForSelector('#gf-striscia', { state: 'visible' });
        const b = await p.$eval('#gf-togli-filtri', x => { const r = x.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, right: r.right, w: window.innerWidth, h: window.innerHeight }; });
        registro.controlla('conteggio e «Togli i filtri» a vista, dentro la finestra', /9 di 55 fatture/.test(await testo('.gf-filtri')) && b.top >= 0 && b.bottom <= b.h && b.right <= b.w, JSON.stringify(b));
        registro.controlla('la striscia conta le filtrate', /Fatture · 9/.test(await testo('#gf-striscia')), await testo('#gf-striscia'));
        registro.controlla('nessuno scorrimento orizzontale', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
        // Il caso più lungo, tutti e due i filtri col conto delle senza scadenza: al più due righe («Mostra» va sotto a 1366).
        await entro(ENTRO);
        const alta = await p.$eval('.gf-filtri', x => Math.round(x.getBoundingClientRect().height));
        registro.controlla('coi due filtri al più due righe', alta <= 100, `${alta}px`);
        await p.click('#gf-togli-filtri');
        await attesa(700);
        const spenta = await p.$eval('.gf-filtri', x => Math.round(x.getBoundingClientRect().height));
        registro.controlla('senza filtri i due campi e «Mostra» stanno su una riga', spenta <= 60 && await p.$('.gf-filtri #gf-filtro') !== null, `${spenta}px`);
      }, { width, height });
    }

    // «31/12/2» e «gg/mm,»: il menù accanto schiacciava il campo della data (Responsabile App, 28/12/2026). Un input date
    // tagliato non lo dice scrollWidth: si misura il testo, e quanto prende una copia dello stesso campo lasciata larga
    // quanto vuole (i pezzi della data e l'icona, come li disegna il browser).
    for (const { width, height } of [{ width: 1366, height: 768 }, { width: 1536, height: 864 }]) {
      for (const tema of ['chiaro', 'scuro']) {
        registro.titolo(`6 bis A ${width}, ${tema}: la data del filtro si legge intera`);
        await conPagina(async ({ p, fornitore, entro, modo }) => {
          await p.evaluate(x => window.temaApp.imposta(x), tema);
          await attesa(500);
          const data = () => p.$eval('#gf-f-scadenza', x => {
            const s = getComputedStyle(x);
            const utile = c => c.clientWidth - parseFloat(getComputedStyle(c).paddingLeft) - parseFloat(getComputedStyle(c).paddingRight);
            const penna = document.createElement('canvas').getContext('2d');
            penna.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
            const testo = penna.measureText(x.value ? x.value.split('-').reverse().join('/') : 'gg/mm/aaaa').width;
            const copia = x.cloneNode();
            copia.removeAttribute('id');
            copia.value = x.value;
            copia.style.cssText = 'position:absolute;visibility:hidden;width:max-content;flex:none';
            x.parentNode.appendChild(copia);
            const serve = utile(copia);
            copia.remove();
            return { utile: utile(x), serve, testoConIcona: Math.ceil(testo) + 24 };
          });
          const basta = m => m.utile >= m.serve && m.utile >= m.testoConIcona;
          const vuoto = await data();
          registro.controlla('vuoto: ci stanno «gg/mm/aaaa» e l\'icona', basta(vuoto), JSON.stringify(vuoto));
          await fornitore('bianchi');
          await entro(ENTRO);
          const pieno = await data();
          registro.controlla('pieno: ci stanno la data intera e l\'icona', basta(pieno), JSON.stringify(pieno));
          await modo('proprio');
          const menu = await p.$eval('#gf-f-modo', x => {
            const s = getComputedStyle(x);
            const penna = document.createElement('canvas').getContext('2d');
            penna.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
            return { utile: x.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), testo: Math.ceil(penna.measureText('proprio il').width) };
          });
          registro.controlla('nel menù «proprio il» si legge intero', menu.utile >= menu.testo, JSON.stringify(menu));
        }, { width, height });
      }
    }

    registro.titolo('7 La chiusura del giro dice il vero');
    await conPagina(async ({ p, testo }) => {
      await p.click('#gf-chiudi');
      await p.waitForSelector('#gf-conferma-chiudi');
      const t = await testo('#gf-pannello');
      registro.controlla('niente mail: resta la notifica a chi ha «Da pagare»', !/mail/i.test(t) && /chi ha «Da pagare» riceve la notifica/.test(t), t.slice(-160));
    });

    registro.titolo('9 Scelto «proprio il» dal menù, le scelte da tastiera toccano solo il giorno');
    await conPagina(async ({ p, stato, fornitore, entro, modo, aperta, eventi, finoA }) => {
      await fornitore('bianchi');
      await entro(ENTRO);
      // Chi usa il menù ci mette il fuoco: scelta la voce lo deve lasciare, se no le scelte da tastiera restano ferme.
      await p.focus('#gf-f-modo');
      await modo('proprio');
      const attese = chiaviDi(stato, PROPRIO);
      await finoA(async () => attese.includes(await aperta()));
      await attesa(600);
      await p.keyboard.press('a');
      await p.keyboard.press('c');
      await attesa(8000);
      registro.controlla('le scelte toccano solo fatture del giorno', eventi().length > 0 && eventi().every(x => attese.includes(x.Chiave)), `${eventi().length} eventi su ${[...new Set(eventi().map(x => x.Chiave))].join(', ')}`);
    });

    registro.titolo('8 Al telefono non cambia niente');
    await conPagina(async ({ p, testo }) => {
      registro.controlla('nessun campo di filtro', await p.$('#gf-f-fornitore') === null && await p.$('#gf-f-scadenza') === null && /Il giro si fa da PC/.test(await testo('.gf-telefono')));
    }, { width: 390, height: 844, attendi: '.gf-tel-numeri' });
  },
};
