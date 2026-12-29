// Collaudo 127 — Giro fatture da PC, n. 75: sotto i 1.700 px, aperta una fattura, l'elenco diventa una striscia
// di 56 px e lo spazio va alla fattura (Designer, 21/12/2026 17:23, scelta b). Regole: la scheda resta 560;
// la striscia dice «Fatture · N» in verticale con un ▸ e si tocca tutta; toccandola l'elenco si riapre e si
// richiude aprendo una fattura; con «Autorizza» si passa alla fattura dopo e l'elenco resta chiuso; dopo
// «Autorizza tutte» l'elenco resta com'era; dai 1.700 px in su non cambia niente.
// Dal 28/12/2026 (Designer) l'elenco parte a striscia anche al caricamento: il punto 1 la riapre.
//
// Banco: creaBanco({ giroFatture: true, copiaPagine: 6 }), archivio finto del giro (DATI INVENTATI).
//
// PREVISIONE, scritta prima di girarlo:
//   1  a 1536 × 864, al caricamento: elenco aperto 296, scheda 560, niente striscia;
//   2  a 1536, aperta una fattura dall'elenco: striscia 56 con «Fatture · N» (N = righe dell'elenco) e ▸,
//      scheda 560, fattura circa 614 px (374 + 296 − 56); righe dell'elenco nascoste;
//   3  toccando la striscia: elenco di nuovo 296, righe a vista; toccando una riga si richiude;
//   4  «Autorizza» su una fattura pronta: si passa alla fattura dopo e l'elenco resta chiuso;
//   5  a 1366 × 768, elenco chiuso: striscia 56, scheda 560, fattura circa 444;
//   6  a 1920 × 1080, stessa pagina: nessuna striscia a vista, colonne 296, 560 e circa 726; console pulita.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 44; // +44 app, +45 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture da PC: l\'elenco diventa una striscia sotto i 1.700 px (n. 75)',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0, copiaPagine: 6 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
      aperti.push(t);
      const p = t.pagina;
      await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await p.goto(`${base}/index.html#/giro-fatture`);
      await p.waitForSelector('.gf-riga', { state: 'attached', timeout: 20000 });
      await p.waitForSelector('.gf-fattura', { timeout: 20000 });
      const st = banco.archivioGiro.stato;
      const larghezze = () => p.evaluate(() => Object.fromEntries(['elenco', 'scheda', 'pdf'].map(k => [k, Math.round(document.querySelector(`[data-colonna="${k}"]`).getBoundingClientRect().width)])));
      const striscia = () => p.evaluate(() => {
        const s = document.querySelector('#gf-striscia');
        if (!s) return null;
        const b = s.getBoundingClientRect();
        const c = s.closest('[data-colonna]').getBoundingClientRect();
        return { vista: b.width > 0 && getComputedStyle(s).display !== 'none', testo: s.querySelector('.gf-striscia-testo')?.textContent || '', segno: s.querySelector('.gf-striscia-segno')?.textContent || '',
          verticale: getComputedStyle(s.querySelector('.gf-striscia-testo')).writingMode, tuttaW: Math.round(b.width) === Math.round(c.width - 2), tuttaH: b.height >= c.height - 4 };
      });
      const righeAVista = () => p.$$eval('.gf-riga', x => x.filter(y => y.getBoundingClientRect().width > 0).length);
      const righeElenco = () => p.$$eval('.gf-riga', x => x.length);
      const chiaveAperta = () => p.$eval('.gf-fattura', x => x.dataset.chiave).catch(() => '');
      const clicRiga = async k => { await p.click(`.gf-riga[data-chiave="${k.replace(/"/g, '\\"')}"]`); await p.waitForFunction(kk => document.querySelector('.gf-fattura')?.dataset.chiave === kk, k, { timeout: 10000 }); await attesa(300); };

      registro.titolo('1 A 1536, al caricamento');
      // Designer, 28/12/2026: l'elenco parte a striscia anche sulla fattura scelta al caricamento.
      const l0 = await larghezze();
      registro.controlla('già striscia 56, scheda 560', l0.elenco === 56 && l0.scheda === 560 && (await striscia())?.vista === true, JSON.stringify(l0));
      await aiuto.riapriElenco(p);
      await attesa(200);
      const l1 = await larghezze();
      registro.controlla('elenco aperto 296, scheda 560', l1.elenco === 296 && l1.scheda === 560, JSON.stringify(l1));
      registro.controlla('niente striscia', !(await striscia())?.vista);

      registro.titolo('2 A 1536, aperta una fattura');
      const pronta = st.coda.find(c => c.Blocco === 'PreautorizzateBCD');
      const altra = st.coda.find(c => c.Blocco === 'ProposteUnivoche');
      const n = await righeElenco();
      await clicRiga(altra.Chiave);
      const l2 = await larghezze();
      const s2 = await striscia();
      registro.controlla('striscia 56, scheda 560', l2.elenco === 56 && l2.scheda === 560, JSON.stringify(l2));
      registro.controlla('la fattura prende lo spazio: circa 614 px (tra 600 e 630)', l2.pdf >= 600 && l2.pdf <= 630, `${l2.pdf} px`);
      // Il numero della striscia è quello delle righe dell'elenco col filtro che c'è («da fare»), non di un gruppo.
      registro.controlla(`la striscia dice «Fatture · ${n}» (le righe dell'elenco «da fare») in verticale, con ▸, e occupa tutta la colonna`,
        s2 && s2.vista && s2.testo === `Fatture · ${n}` && s2.segno === '▸' && /vertical/.test(s2.verticale) && s2.tuttaW && s2.tuttaH, JSON.stringify(s2));
      registro.controlla('le righe dell\'elenco non sono a vista', await righeAVista() === 0);

      registro.titolo('3 La striscia riapre l\'elenco; una riga lo richiude');
      await p.click('#gf-striscia');
      await attesa(200);
      const l3 = await larghezze();
      registro.controlla('elenco di nuovo 296, righe a vista, niente striscia', l3.elenco === 296 && await righeAVista() > 0 && !(await striscia())?.vista, JSON.stringify(l3));
      registro.controlla('la fattura aperta resta quella', await chiaveAperta() === altra.Chiave);
      // Designer, 21/12/2026 20:59: riaperto l'elenco, la fattura aperta è segnata e in vista.
      const segnata = await p.evaluate(k => {
        const r = document.querySelector(`.gf-riga[data-chiave="${CSS.escape(k)}"]`);
        const c = document.querySelector('[data-colonna="elenco"]').getBoundingClientRect();
        if (!r) return null;
        const b = r.getBoundingClientRect();
        return { segnata: r.classList.contains('gf-scelta') && r.getAttribute('aria-current') === 'true', inVista: b.top >= c.top && b.bottom <= c.bottom, fuoco: document.activeElement === r };
      }, altra.Chiave);
      registro.controlla(`riaperto l'elenco, la ${altra.Numero} è segnata, in vista e ha il fuoco`, segnata && segnata.segnata && segnata.inVista && segnata.fuoco, JSON.stringify(segnata));
      await clicRiga(pronta.Chiave);
      registro.controlla('toccata una riga, l\'elenco si richiude (56)', (await larghezze()).elenco === 56);

      registro.titolo('4 «Autorizza»: si passa alla fattura dopo, l\'elenco resta chiuso');
      await p.waitForSelector('#gf-autorizza:not([disabled])', { timeout: 10000 }).catch(() => {});
      await p.click('#gf-autorizza').catch(() => {});
      await p.waitForFunction(kk => { const x = document.querySelector('.gf-fattura'); return x && x.dataset.chiave !== kk; }, pronta.Chiave, { timeout: 10000 }).catch(() => {});
      await attesa(300);
      registro.controlla('aperta un\'altra fattura', (await chiaveAperta()) && (await chiaveAperta()) !== pronta.Chiave, await chiaveAperta());
      registro.controlla('elenco ancora chiuso (56) e striscia a vista', (await larghezze()).elenco === 56 && (await striscia())?.vista === true);

      registro.titolo('5 A 1366');
      await p.setViewportSize({ width: 1366, height: 768 });
      await attesa(300);
      const l5 = await larghezze();
      registro.controlla('striscia 56, scheda 560, fattura circa 444 (tra 430 e 460)', l5.elenco === 56 && l5.scheda === 560 && l5.pdf >= 430 && l5.pdf <= 460, JSON.stringify(l5));

      registro.titolo('6 A 1920 non cambia niente');
      await p.setViewportSize({ width: 1920, height: 1080 });
      await attesa(300);
      const l6 = await larghezze();
      registro.controlla('nessuna striscia a vista; colonne 296 e 560, fattura circa 726 (tra 700 e 760)', !(await striscia())?.vista && l6.elenco === 296 && l6.scheda === 560 && l6.pdf >= 700 && l6.pdf <= 760, JSON.stringify(l6));
      registro.controlla('righe dell\'elenco a vista', await righeAVista() > 0);
      registro.controllaConsole(t.errori);
    } finally {
      for (const x of aperti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
