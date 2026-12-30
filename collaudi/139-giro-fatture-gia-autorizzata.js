// Collaudo 139 — Giro fatture: «Già autorizzata» (Responsabile App, 28/12/2026 14:36). Le fatture autorizzate in chat
// hanno `StatoFattura` «Autorizzata, ancora da pagare» o «Scaduta, autorizzata» e nessun evento dell'app: si leggono
// «Già autorizzata», non hanno «Autorizza» né da sole né in blocco, «Non autorizzare» resta, e il server rifiuta.
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI), un banco nuovo per ogni parte.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima rosse tutte le parti). Del giro inventato: 5 autorizzate
// (le automatiche registrate), 17 da autorizzare; tre di queste 17 rese «già autorizzate» (la regola intera e i numeri
// del caso vero stanno nei collaudi delle funzioni):
//   1  numeri: autorizzate 8, da autorizzare 14; in «da fare» non ci sono, con «tutte» si leggono «Già autorizzata»;
//   2  la scheda dice «Già autorizzata», non ha «Autorizza», A non scrive niente, «Non autorizzare» c'è e, usato,
//      scrive una «Non autorizzata» e la fattura si legge «Non autorizzata»;
//   3  nel riquadro «pronte» le tre non ci sono e la conferma non le tocca;
//   4  diventa già autorizzata a pagina aperta: A, il server rifiuta, a video la frase e poi «Già autorizzata»;
//   5  lo stesso nel blocco: le altre si autorizzano, quella è saltata col suo motivo.
const { creaPagina, scegliFiltro } = require('./pagina-giro-fatture');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 74; // +74 app, +75 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const STATI = ['Autorizzata, ancora da pagare', 'Scaduta, autorizzata'];

module.exports = {
  nome: 'Giro fatture: le già autorizzate fuori dall\'app non si autorizzano due volte',

  async esegui({ browser, registro }) {
    const { conPagina } = creaPagina({ browser, registro, porta: PORTA });
    // Come le scrive il giro: lo stato della fattura e l'ora della scrittura.
    const giaFuori = (stato, chiavi) => chiavi.forEach((k, i) => Object.assign(stato.coda.find(c => c.Chiave === k), { StatoFattura: STATI[i % 2], AggiornataIl: new Date().toISOString() }));
    const numero = (p, id) => p.$eval(`.gf-testa [data-numero="${id}"]`, x => x.innerText.replace(/\D+/g, '')).catch(() => '');
    const pronteDi = async x => {
      await x.gruppo('pronte');
      const k = await x.p.$$eval('.gf-in-blocco', c => c.map(y => y.value));
      await x.p.click('#gf-annulla-pannello');
      return k;
    };
    const ricarica = async p => { await p.reload(); await p.waitForSelector('.gf-fattura', { timeout: 20000 }); };

    registro.titolo('1 Numeri ed elenco');
    await conPagina(async x => {
      const { p, stato, testo } = x;
      const chiavi = (await pronteDi(x)).slice(0, 3);
      giaFuori(stato, chiavi);
      await ricarica(p);
      registro.controlla('autorizzate 8, da autorizzare 14', await numero(p, 'autorizzate') === '8' && await numero(p, 'da-autorizzare') === '14', `${await numero(p, 'autorizzate')} · ${await numero(p, 'da-autorizzare')}`);
      const righe = async () => p.$$eval('.gf-riga', r => r.map(y => y.dataset.chiave));
      registro.controlla('in «da fare» non ci sono', (await righe()).every(k => !chiavi.includes(k)));
      await aiuto.riapriElenco(p);
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const stati = [];
      for (const k of chiavi) stati.push(await testo(`.gf-riga[data-chiave="${k}"] .gf-stato`));
      registro.controlla('con «tutte» si leggono «Già autorizzata»', stati.every(s => s === 'Già autorizzata'), stati.join(' | '));
    });

    registro.titolo('2 La scheda: niente «Autorizza», resta «Non autorizzare»');
    await conPagina(async x => {
      const { p, stato, testo, eventi, finoA, premi } = x;
      const [k] = await pronteDi(x);
      giaFuori(stato, [k]);
      await ricarica(p);
      await aiuto.riapriElenco(p);
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      await premi(`.gf-riga[data-chiave="${k}"]`);
      await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 15000 });
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      const scheda = await testo('.gf-fattura');
      registro.controlla('la scheda dice «Già autorizzata»', /Già autorizzata/.test(await testo('.gf-decisa')), await testo('.gf-decisa'));
      registro.controlla('niente «Autorizza» e nessuna frase che la chieda', await p.$('#gf-autorizza') === null && !/da autorizzare|se autorizzarla/i.test(scheda), await testo('.gf-scelte'));
      registro.controlla('«Non autorizzare» c\'è', await p.$('#gf-no') !== null);
      registro.controlla('la scheda dice che è autorizzata fuori dall\'app', await testo('#gf-gia-autorizzata') === 'Autorizzata fuori dall\'app: non si autorizza di nuovo.', await testo('#gf-gia-autorizzata'));
      await p.keyboard.press('a');
      await attesa(7500);
      registro.controlla('A non scrive niente', eventi().length === 0, `${eventi().length}`);
      await p.click('#gf-no');
      await p.fill('#gf-testo', 'di prova');
      await p.click('#gf-conferma-testo');
      await finoA(() => eventi().length >= 1, 60);
      registro.controlla('una sola «Non autorizzata», di quella', eventi().length === 1 && eventi()[0].Decisione === 'NonAutorizzata' && eventi()[0].Chiave === k, JSON.stringify(eventi().map(e => [e.Decisione, e.Chiave])));
      await attesa(1500);
      await aiuto.riapriElenco(p);
      // Davanti può esserci il segno «in registrazione» (⟳).
      const dopo = (await testo(`.gf-riga[data-chiave="${k}"] .gf-stato`)).replace(/^⟳\s*/, '');
      registro.controlla('nell\'elenco si legge «Non autorizzata»', dopo === 'Non autorizzata', dopo);
    });

    // Dalle Fatture (28/12/2026): su una già autorizzata «Rinvia» e «Non autorizzare» tolgono l'autorizzazione. Il riquadro lo
    // dice prima della conferma, e solo lì.
    registro.titolo('2 bis «Rinvia» e «Non autorizzare» dicono che tolgono l\'autorizzazione');
    await conPagina(async x => {
      const { p, stato, testo, eventi, finoA, premi } = x;
      const [k, altra] = await pronteDi(x);
      giaFuori(stato, [k]);
      await ricarica(p);
      const FRASE = 'Così togli l\'autorizzazione già data.';
      const apriScheda = async chiave => {
        await aiuto.riapriElenco(p);
        await scegliFiltro(p, '#gf-filtro', 'tutte');
        await premi(`.gf-riga[data-chiave="${chiave}"]`);
        await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, chiave, { timeout: 15000 });
      };
      // Apre il riquadro di un pulsante e dice se la frase si vede, sopra la conferma.
      const riquadro = async (pulsante, chiudi = true) => {
        await p.click(pulsante);
        await p.waitForSelector('#gf-pannello-testo');
        const t = await testo('#gf-pannello-testo');
        const prima = await p.$eval('#gf-pannello-testo', el => {
          const f = el.querySelector('#gf-toglie');
          if (!f) return false;
          const r = f.getBoundingClientRect();
          return r.height > 0 && r.top >= 0 && r.bottom <= el.querySelector('#gf-conferma-testo').getBoundingClientRect().top;
        });
        if (chiudi) await p.click('#gf-annulla-testo');
        return { t, prima };
      };
      await apriScheda(k);
      registro.controlla('a riquadro chiuso la frase non c\'è', !(await testo('.gf-fattura')).includes(FRASE));
      for (const [pulsante, nome] of [['#gf-rinvia', 'Rinvia'], ['#gf-no', 'Non autorizzare']]) {
        const r = await riquadro(pulsante);
        registro.controlla(`«${nome}» su una già autorizzata: la frase, prima della conferma`, r.t.includes(FRASE) && r.prima, r.t);
      }
      await apriScheda(altra);
      for (const [pulsante, nome] of [['#gf-rinvia', 'Rinvia'], ['#gf-no', 'Non autorizzare']]) {
        const r = await riquadro(pulsante);
        registro.controlla(`«${nome}» su una da autorizzare: nessuna frase`, !r.t.includes(FRASE), r.t);
      }
      await apriScheda(k);
      await riquadro('#gf-rinvia', false);
      await p.fill('#gf-testo', 'di prova');
      await p.click('#gf-conferma-testo');
      await finoA(() => eventi().length >= 1, 60);
      registro.controlla('il rinvio parte, uno solo, di quella', eventi().length === 1 && eventi()[0].Decisione === 'Rinviata' && eventi()[0].Chiave === k, JSON.stringify(eventi().map(e => [e.Decisione, e.Chiave])));
    });

    registro.titolo('3 Nel riquadro in blocco non ci sono');
    await conPagina(async x => {
      const { p, stato, eventi, finoA, gruppo } = x;
      const tutte = await pronteDi(x);
      const chiavi = tutte.slice(0, 3);
      giaFuori(stato, chiavi);
      await ricarica(p);
      await gruppo('pronte');
      const nel = await p.$$eval('.gf-in-blocco', c => c.map(y => y.value));
      registro.controlla(`${tutte.length - 3} voci, nessuna delle tre`, nel.length === tutte.length - 3 && nel.every(k => !chiavi.includes(k)), `${nel.length}`);
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi().length >= nel.length, 60);
      await attesa(1500);
      registro.controlla('autorizzate le altre, le tre no', eventi().length === nel.length && eventi().every(e => !chiavi.includes(e.Chiave)), `${eventi().length}`);
    });

    registro.titolo('4 Autorizzata fuori a pagina aperta: il server rifiuta');
    await conPagina(async x => {
      const { p, stato, testo, eventi, finoA, premi } = x;
      const [k] = await pronteDi(x);
      await premi(`.gf-riga[data-chiave="${k}"]`);
      await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 15000 });
      await p.waitForSelector('#gf-autorizza:not([disabled])');
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      giaFuori(stato, [k]);
      await p.keyboard.press('a');
      await finoA(async () => /già autorizzata/i.test(await testo('.gf-sopra')), 80);
      registro.controlla('a video il perché', (await testo('.gf-sopra')).includes('Questa fattura è già stata autorizzata fuori dall\'app: non si autorizza di nuovo.') && !/inattesa/i.test(await testo('.gf-sopra')), await testo('.gf-sopra'));
      registro.controlla('niente scritto', eventi().length === 0, `${eventi().length}`);
      await aiuto.riapriElenco(p);
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      await finoA(async () => await testo(`.gf-riga[data-chiave="${k}"] .gf-stato`) === 'Già autorizzata', 60);
      registro.controlla('il giro riletto la dà «Già autorizzata»', await testo(`.gf-riga[data-chiave="${k}"] .gf-stato`) === 'Già autorizzata', await testo(`.gf-riga[data-chiave="${k}"] .gf-stato`));
    });

    registro.titolo('5 Autorizzata fuori col riquadro aperto: nel blocco è saltata col suo motivo');
    await conPagina(async x => {
      const { p, stato, testo, eventi, finoA, gruppo, riquadri } = x;
      await gruppo('pronte');
      const nel = await p.$$eval('.gf-in-blocco', c => c.map(y => y.value));
      giaFuori(stato, [nel[0]]);
      await p.click('#gf-conferma-blocco');
      await finoA(() => eventi().length >= nel.length - 1, 60);
      await finoA(async () => (await riquadri()).length === 1, 60);
      const r = (await riquadri())[0] || { righe: [] };
      registro.controlla('autorizzate le altre, non quella', eventi().length === nel.length - 1 && eventi().every(e => e.Chiave !== nel[0]), `${eventi().length} su ${nel.length}`);
      registro.controlla('il riquadro dice che era già autorizzata, senza «Riprova»', r.righe.length === 1 && r.righe[0].motivo === 'gia_autorizzata' && /già autorizzata/i.test(r.righe[0].testo) && !r.righe[0].riprova, JSON.stringify(r.righe));
      await attesa(1000);
      // 3 delle 17 da autorizzare non sono nelle «pronte» e restano; quella saltata si conta fra le autorizzate.
      registro.controlla('autorizzate 19, da autorizzare 3', await numero(p, 'autorizzate') === '19' && await numero(p, 'da-autorizzare') === '3', `${await numero(p, 'autorizzate')} · ${await numero(p, 'da-autorizzare')}`);
      await aiuto.riapriElenco(p);
      await scegliFiltro(p, '#gf-filtro', 'tutte');
      const sua = await testo(`.gf-riga[data-chiave="${nel[0]}"] .gf-stato`);
      registro.controlla('quella si legge «Già autorizzata»', sua === 'Già autorizzata', sua);
    });
  },
};
