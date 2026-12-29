// Collaudo 142 — Giro fatture da PC: le colonne che danno spazio alla fattura (Designer, 28/12/2026, punto 1).
// Sotto i 1.700 px l'elenco parte a striscia anche sulla fattura scelta al caricamento; la striscia si tocca e l'elenco
// torna, con «Autorizza», e aperto a mano resta aperto finché non si tocca una fattura. Sotto i 1.328 px la scheda sta
// fra 320 e 340 px e il resto va alla fattura. Dai 1.700 in su non cambia niente.
// CORRETTO dopo il primo giro: a 1030 di finestra la barra dei moduli lascia 750 px di contenuto (fattura 330, non 560).
// La finestra di Francesco ha 997 px di contenuto, cioè circa 1.280: la soglia dei 560 si controlla lì (punto 1b). Coi filtri l'elenco resta aperto.
//
// Banco: creaBanco({ giroFatture: true }), archivio finto del giro (DATI INVENTATI).
//
// PREVISIONE, scritta prima di girarlo (su 2afdd19 sono rossi 1, 2 e 4; 3 e 5 restano verdi):
//   1  a 1030 × 900, al caricamento: striscia 56, scheda fra 320 e 340, fattura almeno 560; niente esce di lato;
//   2  a 1030, toccata la striscia: elenco con «Autorizza · N», resta aperto ai ridisegni; una riga lo richiude;
//   3  a 1920 al caricamento: nessuna striscia, colonne 296 e 560;
//   4  a 1536 al caricamento: striscia 56, scheda 560;
//   5  a 1536, col filtro del fornitore acceso l'elenco è aperto.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 76; // +76 app, +77 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));

module.exports = {
  nome: 'Giro fatture da PC: l\'elenco parte a striscia e sotto i 1.280 px la scheda si stringe',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const aperti = [];
    try {
      const apriA = async (width, height) => {
        const t = await aiuto.nuovoTelefono(browser, { viewport: { width, height }, isMobile: false, hasTouch: false });
        aperti.push(t);
        const p = t.pagina;
        await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
        await p.waitForURL(/index\.html/, { timeout: 20000 });
        await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
        await p.goto(`${base}/index.html#/giro-fatture`);
        await p.waitForSelector('.gf-fattura', { timeout: 20000 });
        await attesa(500);
        return t;
      };
      const misure = p => p.evaluate(() => {
        const w = k => Math.round(document.querySelector(`[data-colonna="${k}"]`).getBoundingClientRect().width);
        const s = document.querySelector('#gf-striscia');
        const scheda = document.querySelector('[data-colonna="scheda"]');
        const destra = scheda.getBoundingClientRect().right;
        return {
          elenco: w('elenco'), scheda: w('scheda'), pdf: w('pdf'), striscia: Boolean(s && s.getBoundingClientRect().width > 0),
          righe: [...document.querySelectorAll('.gf-riga')].filter(x => x.getBoundingClientRect().width > 0).length,
          diLato: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          schedaDiLato: scheda.scrollWidth - scheda.clientWidth,
          pulsantiFuori: [...scheda.querySelectorAll('.gf-scelte .btn')].filter(b => b.getBoundingClientRect().right > destra + 0.5).length,
        };
      });

      registro.titolo('1 A 1030, al caricamento');
      const a = await apriA(1030, 900);
      const m1 = await misure(a.pagina);
      registro.dice('misure', m1);
      registro.controlla('striscia 56 a vista, nessuna riga dell\'elenco', m1.striscia && m1.elenco === 56 && m1.righe === 0, `${m1.elenco} px, ${m1.righe} righe`);
      registro.controlla('scheda fra 320 e 340', m1.scheda >= 320 && m1.scheda <= 340, `${m1.scheda} px`);
      registro.controlla('fattura almeno 320 (tutto ciò che resta di 750)', m1.pdf >= 320, `${m1.pdf} px`);
      registro.controlla('niente esce di lato e i pulsanti stanno nella scheda', m1.diLato <= 0 && m1.schedaDiLato <= 0 && m1.pulsantiFuori === 0, `${m1.diLato} ${m1.schedaDiLato} ${m1.pulsantiFuori}`);

      registro.titolo('2 La striscia riapre l\'elenco');
      await a.pagina.click('#gf-striscia', { timeout: 3000 }).catch(() => {});
      await attesa(1500);
      const m2 = await misure(a.pagina);
      registro.controlla('elenco aperto con le righe e «Autorizza · N», resta aperto', !m2.striscia && m2.elenco >= 230 && m2.righe > 0 && await a.pagina.$('.gf-blocco-gruppo') !== null, JSON.stringify(m2));
      registro.controlla('a elenco aperto niente esce di lato', m2.diLato <= 0 && m2.schedaDiLato <= 0 && m2.pulsantiFuori === 0 && m2.scheda >= 320 && m2.scheda <= 340, JSON.stringify(m2));
      await a.pagina.click('.gf-riga:nth-of-type(1)').catch(() => {});
      await attesa(800);
      registro.controlla('toccata una fattura, torna la striscia', (await misure(a.pagina)).elenco === 56);

      registro.titolo('1b A 1280, la finestra di Francesco');
      const b = await apriA(1280, 960);
      const mb = await misure(b.pagina);
      registro.controlla('striscia 56, scheda fra 320 e 340, fattura almeno 560', mb.striscia && mb.elenco === 56 && mb.scheda >= 320 && mb.scheda <= 340 && mb.pdf >= 560, JSON.stringify(mb));
      registro.controlla('niente esce di lato', mb.diLato <= 0 && mb.schedaDiLato <= 0 && mb.pulsantiFuori === 0, JSON.stringify(mb));

      registro.titolo('3 A 1920 non cambia niente');
      const g = await apriA(1920, 1080);
      const m3 = await misure(g.pagina);
      registro.controlla('nessuna striscia; colonne 296 e 560', !m3.striscia && m3.elenco === 296 && m3.scheda === 560 && m3.righe > 0, JSON.stringify(m3));

      registro.titolo('4 A 1536, al caricamento');
      const c = await apriA(1536, 864);
      const m4 = await misure(c.pagina);
      registro.controlla('striscia 56, scheda 560', m4.striscia && m4.elenco === 56 && m4.scheda === 560, JSON.stringify(m4));

      registro.titolo('5 Coi filtri l\'elenco resta aperto');
      await aiuto.riapriElenco(c.pagina);
      const nome = await c.pagina.$eval('.gf-riga .gf-fornitore', x => x.textContent.trim().split(' ')[0]);
      await c.pagina.fill('#gf-f-fornitore', nome);
      await attesa(1500);
      const m5 = await misure(c.pagina);
      registro.controlla('elenco aperto mentre si filtra', !m5.striscia && m5.elenco === 296 && m5.righe > 0, JSON.stringify(m5));
      for (const t of aperti) registro.controllaConsole(t.errori);
    } finally {
      for (const x of aperti) await x.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
