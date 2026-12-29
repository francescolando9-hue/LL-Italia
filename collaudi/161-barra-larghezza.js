// Collaudo 161 — La barra di sinistra si allarga a mano, in tutta l'app (Francesco, 17/12/2026: «Anche la barra di
// sinistra dovrebbe essere regolabile in larghezza»). Una maniglia sul bordo, una misura sola (core/barra-moduli.js).
//
// Banco: creaBanco({ giroFatture: true }), dati inventati.
//
// PREVISIONE, scritta prima di girarlo (su b0bbb3d è rosso: la maniglia della barra non c'è):
//   1  a 1536 senza misura: barra 216, maniglia a vista sul bordo, che non copre la barra;
//      dal 29/12/2026 (Designer, 17:48; su 868e181 è rosso) la presa è alta 40 e larga 12, con la frase al passaggio;
//   2  +100: 316, e la stessa in Home, Stato fatture, SAL, Giro fatture, Magazzino, Segnalazioni, Decisioni, Bolle;
//      la barra in basso di Bolle comincia dove finisce quella di sinistra;
//   3  minimo 200, massimo 420; alla pagina restano sempre almeno 808 px;
//   4  ricordata dopo il ricaricamento; doppio clic la riporta a 216, e a 1920 a 248;
//   5  barra al massimo, da 1280 a 1920: in ogni modulo niente esce di lato più di quanto esca senza misura;
//   6  a 1100 una barra di 420 si stringe a 292; al telefono la maniglia non c'è.
const { creaBanco } = require('./banco-usabilita');
const aiuto = require('./aiuto');

const PORTA = aiuto.PORTA_APP + 86; // +86 app, +87 funzioni
const attesa = ms => new Promise(r => setTimeout(r, ms));
const M = '.barra-maniglia';
const PAGINE = [['home', 'Home'], ['stato-fatture', 'Stato fatture'], ['sal', 'SAL'], ['giro-fatture', 'Giro fatture'], ['magazzino', 'Magazzino'], ['segnalazioni', 'Segnalazioni'], ['decisioni', 'Decisioni'], ['bolle', 'Bolle'], ['foto', 'Foto'], ['impostazioni', 'Impostazioni']];

module.exports = {
  nome: 'La barra di sinistra si allarga trascinando il suo bordo, in ogni modulo',

  async esegui({ browser, registro }) {
    const banco = await creaBanco({ porta: PORTA, prova: true, giroFatture: true, giroRegistraDopoMs: 0 });
    const base = banco.app.indirizzo;
    const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
    const p = t.pagina;
    try {
      const vai = async id => { await p.goto(`${base}/index.html#/${id}`); await attesa(700); };
      const finestra = async (width, height) => { await p.setViewportSize({ width, height }); await attesa(300); };
      const misure = () => p.evaluate(() => {
        const barra = document.querySelector('.barra-moduli').getBoundingClientRect();
        const vista = document.querySelector('#vista');
        const v = vista.getBoundingClientRect();
        // Ciò che esce a destra della pagina e non sta in un riquadro che scorre o taglia.
        const fuori = [...vista.querySelectorAll('*')].filter(x => {
          const r = x.getBoundingClientRect();
          if (!r.width || !r.height || r.right <= v.right + 1) return false;
          for (let y = x.parentElement; y && y !== vista; y = y.parentElement) if (getComputedStyle(y).overflowX !== 'visible') return false;
          return true;
        }).length;
        return { barra: Math.round(barra.width), pagina: Math.round(v.width), staccate: Math.round(v.left - barra.right), fuori,
          diLato: Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, vista.scrollWidth - vista.clientWidth) };
      });
      const vista = () => p.$eval(M, x => x.getClientRects().length > 0).catch(() => false);
      const centro = () => p.$eval(M, x => { const r = x.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).catch(() => ({ x: 1, y: 1 }));
      const trascina = async dx => { const b = await centro(); await p.mouse.move(b.x, b.y); await p.mouse.down(); await p.mouse.move(b.x + dx, b.y, { steps: 6 }); await p.mouse.up(); await attesa(200); };

      await p.goto(`${base}/banco?persona=${encodeURIComponent('Mario Rossi')}&tipo=pc`);
      await p.waitForURL(/index\.html/, { timeout: 20000 });
      await p.waitForFunction(() => (document.querySelector('#vista')?.innerText || '').trim().length > 0, null, { timeout: 20000 });
      await vai('home');

      registro.titolo('1 A 1536, senza misura scelta');
      const m1 = await misure();
      const copre = await p.evaluate(s => { const m = document.querySelector(s); return m ? Math.round(document.querySelector('.barra-moduli').getBoundingClientRect().right - m.getBoundingClientRect().left) : 99; }, M);
      registro.controlla('barra 216 come sempre', m1.barra === 216 && m1.staccate === 0, JSON.stringify(m1));
      registro.controlla('la maniglia si vede e copre la barra al massimo di 1 px', await vista() && copre <= 1, String(copre));

      const presa = await p.$eval(M, m => { const r = m.querySelector('.sf-maniglia-punti').getBoundingClientRect(); return { misura: `${Math.round(r.height)}x${Math.round(r.width)}`, sulBordo: Math.round(document.querySelector('.barra-moduli').getBoundingClientRect().right - r.left), frase: m.title }; }).catch(() => ({}));
      registro.controlla('la presa 40 × 12 sta fuori dalla barra, con la frase', presa.misura === '40x12' && presa.sulBordo <= 1 && /^Trascina per cambiare la larghezza\./.test(presa.frase), JSON.stringify(presa));

      registro.titolo('2 +100, in tutta l\'app');
      await trascina(100);
      registro.controlla('barra 316', (await misure()).barra === 316, JSON.stringify(await misure()));
      for (const [id, nome] of PAGINE) {
        await vai(id);
        const m = await misure();
        registro.controlla(`${nome}: 316, la pagina sta nello spazio accanto`, m.barra === 316 && m.pagina + 2 * m.staccate === 1220 && await vista(), JSON.stringify(m));
      }
      await vai('bolle');
      const sotto = await p.evaluate(() => { const b = document.querySelector('.barra-comandi'); return b && b.getClientRects().length ? Math.round(b.getBoundingClientRect().left) : null; });
      registro.controlla('Bolle: la barra in basso comincia a 316', sotto === 316, String(sotto));

      registro.titolo('3 Minimo e massimo');
      await trascina(-600);
      const min = await misure();
      const tagliate = await p.$$eval('.barra-moduli .voce-titolo', x => x.filter(y => y.scrollWidth > y.clientWidth + 1).map(y => y.textContent));
      registro.controlla('mai sotto 200, nessuna voce tagliata', min.barra === 200 && tagliate.length === 0, `${JSON.stringify(min)} ${tagliate}`);
      await trascina(900);
      registro.controlla('mai sopra 420', (await misure()).barra === 420, JSON.stringify(await misure()));

      registro.titolo('4 Ricordata; doppio clic');
      await p.reload();
      await attesa(900);
      registro.controlla('dopo il ricaricamento ancora 420', (await misure()).barra === 420);
      registro.controlla('nel browser solo la misura', (await p.evaluate(() => localStorage.getItem('llitalia.larghezze'))) === '{"barra":{"moduli":420}}');

      registro.titolo('5 Barra al massimo, modulo per modulo');
      // Il confronto è con la stessa pagina senza misura scelta: qui si guarda solo ciò che aggiunge la barra larga.
      // La misura si toglie e si rimette anche nel browser: se no la maniglia la riprende da sé.
      const togli = () => p.evaluate(() => { localStorage.removeItem('llitalia.larghezze'); document.documentElement.style.removeProperty('--larg-barra'); });
      const metti = () => p.evaluate(() => { const m = document.querySelector('.barra-maniglia'); if (m) { localStorage.setItem('llitalia.larghezze', '{"barra":{"moduli":420}}'); document.documentElement.style.setProperty('--larg-barra', '420px'); } });
      for (const [id, nome] of PAGINE) {
        await vai(id);
        const guai = [];
        for (const w of [1280, 1366, 1536, 1700, 1920]) {
          await p.setViewportSize({ width: w, height: 900 });
          await togli(); await attesa(150);
          const prima = await misure();
          await metti(); await attesa(150);
          const dopo = await misure();
          if (prima.barra === 420 || dopo.barra !== 420 || dopo.fuori > prima.fuori || dopo.diLato > Math.max(0, prima.diLato)) guai.push(`${w}: ${JSON.stringify(dopo)} (prima ${prima.fuori}, ${prima.diLato})`);
        }
        registro.controlla(`${nome}: niente di lato da 1280 a 1920`, guai.length === 0, guai.join(' · '));
      }

      registro.titolo('6 Finestra stretta, doppio clic, telefono');
      await vai('home');
      await finestra(1100, 800);
      const m6 = await misure();
      registro.controlla('a 1100 la barra scende a 292 e alla pagina restano 808', m6.barra === 292 && m6.pagina === 808, JSON.stringify(m6));
      await finestra(1536, 864);
      registro.controlla('di nuovo a 1536 torna 420', (await misure()).barra === 420);
      const b = await centro();
      await p.mouse.dblclick(b.x, b.y);
      await attesa(200);
      registro.controlla('doppio clic: 216', (await misure()).barra === 216 && await vista());
      await finestra(1920, 1080);
      registro.controlla('a 1920 senza misura: 248', (await misure()).barra === 248 && await vista());
      await finestra(390, 844);
      registro.controlla('al telefono la maniglia non c\'è', (await p.$(M)) !== null && !(await vista()));
      registro.controllaConsole(t.errori);
    } finally {
      await t.contesto.close().catch(() => {});
      await banco.chiudi();
    }
  },
};
