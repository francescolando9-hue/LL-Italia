// Tavole dei ritocchi della terza prova (0.73.0), pezzo «Home e due colonne», per il Designer:
//   Home da PC per Laura (cinque aree), Elena (tre) e Paola (una) a 1366, 1536 e 1920, chiaro e scuro;
//   Home di Laura col giro in errore aperto (scheda del giro) a 1536;
//   Impostazioni a 1536 (a coppie, anche col riquadro «Gestione»);
//   Home al telefono a 360, chiaro e scuro, con i pallini sulle tessere.
// NON è un collaudo (il nome non comincia con due cifre). Si usa a mano:
//   DESTINAZIONE=<cartella> node collaudi/schermate-0770-home.js
// Nome delle PNG: AppRitocchi0770-[schermata]-[larghezza]-[tema]-[AAAAMMGGhhmm]Claude.png.
// DATI INVENTATI (collaudi/home-persone-0770.js): le persone non sono quelle vere.
const fs = require('fs');
const path = require('path');
const aiuto = require('./aiuto');
const { componiHome } = require('./home-persone-0770');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const due = n => String(n).padStart(2, '0');
const ORA = (() => { const g = new Date(); return `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`; })();
const ALTEZZE = { 1366: 768, 1536: 864, 1920: 1080 };

async function principale() {
  const browser = await aiuto.apriBrowser();
  const statico = await aiuto.avviaStatico();
  fs.mkdirSync(DESTINAZIONE, { recursive: true });
  const scritte = [];
  try {
    const salva = async (pagina, nome, larghezza, tema) => {
      const file = `AppRitocchi0770-${nome}-${larghezza}-${tema}-${ORA}Claude.png`;
      await pagina.screenshot({ path: path.join(DESTINAZIONE, file), fullPage: true });
      scritte.push(file);
    };
    // --- Home da PC ---
    const t = await aiuto.nuovoTelefono(browser, { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false });
    await t.pagina.goto(`${statico.indirizzo}/index.html#/home`);
    await aiuto.attendiInstallazione(t.pagina);
    await t.pagina.waitForSelector('#vista');
    await t.pagina.waitForTimeout(800);
    const allunga = async (larghezza, altezza) => {
      await t.pagina.setViewportSize({ width: larghezza, height: altezza });
      const fondo = await t.pagina.evaluate(() => { const v = document.querySelector('#vista'); return Math.ceil(v.getBoundingClientRect().top + v.scrollHeight + 24); });
      if (fondo > altezza) await t.pagina.setViewportSize({ width: larghezza, height: fondo });
    };
    for (const persona of ['Laura', 'Elena', 'Paola']) {
      for (const l of [1366, 1536, 1920]) {
        for (const tema of ['chiaro', 'scuro']) {
          await t.pagina.setViewportSize({ width: l, height: ALTEZZE[l] });
          await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
          await t.pagina.waitForTimeout(200);
          await componiHome(t.pagina, persona);
          await allunga(l, ALTEZZE[l]);
          await t.pagina.waitForTimeout(200);
          await salva(t.pagina, `Home${persona}`, l, tema);
        }
      }
    }
    // Il giro in errore aperto (scheda del giro).
    for (const tema of ['chiaro', 'scuro']) {
      await t.pagina.setViewportSize({ width: 1536, height: 864 });
      await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
      await componiHome(t.pagina, 'Laura');
      await t.pagina.click('#riquadro-giri details.gir-voce:has(.rie-titolo:text-is("Estrattore del Piano")) > summary');
      await t.pagina.$eval('#riquadro-giri', e => e.scrollIntoView());
      await allunga(1536, 864);
      await salva(t.pagina, 'GiriScheda', 1536, tema);
    }
    // Impostazioni, con «Gestione» come per chi amministra.
    for (const tema of ['chiaro', 'scuro']) {
      await t.pagina.setViewportSize({ width: 1536, height: 864 });
      await t.pagina.evaluate(x => window.temaApp.imposta(x), tema);
      await t.pagina.evaluate(() => { location.hash = '#/impostazioni'; });
      await t.pagina.waitForSelector('.imp-colonne #questo-dispositivo');
      await t.pagina.evaluate(() => {
        if (!document.querySelector('#riquadro-gestione')) {
          document.querySelector('#riquadri-identita').insertAdjacentHTML('beforeend', '<section class="scheda" id="riquadro-gestione"><h2>Gestione</h2><p class="pillole-gestione"></p><a class="btn btn-secondario" href="#/gestione">Apri persone e dispositivi</a></section>');
        }
      });
      await allunga(1536, 864);
      await salva(t.pagina, 'Impostazioni', 1536, tema);
    }
    await t.contesto.close();

    // --- Telefono ---
    const tel = await aiuto.nuovoTelefono(browser, { viewport: { width: 360, height: 780 } });
    await tel.pagina.goto(`${statico.indirizzo}/index.html#/home`);
    await aiuto.attendiInstallazione(tel.pagina);
    await tel.pagina.waitForSelector('#vista');
    await tel.pagina.waitForTimeout(1500);
    for (const tema of ['chiaro', 'scuro']) {
      await tel.pagina.evaluate(x => window.temaApp.imposta(x), tema);
      await tel.pagina.evaluate(async () => {
        const { montaBarraModuli } = await import('./core/barra-moduli.js');
        const { vistaHome } = await import('./core/home.js');
        const { impostazioniApp } = await import('./core/impostazioni.js');
        impostazioniApp.autore = impostazioniApp.autore || 'Paolo Sanzarello';
        const m = (id, titolo, icona, numero) => ({ id, titolo, icona, visibile: () => true, perBarra: async () => ({ numero }) });
        const moduli = [m('decisioni', 'Decisioni', '🧭', 0), m('segnalazioni', 'Segnalazioni', '📋', 1), m('sal', 'SAL', '📐', 2), m('giro-fatture', 'Giro fatture', '🧾', 51), m('da-pagare', 'Da pagare', '💶', 9), m('magazzino', 'Magazzino', '📦', 0)];
        const barra = montaBarraModuli(document.createElement('nav'), moduli);
        await barra.rileggi();
        vistaHome(document.querySelector('#vista'), moduli);
      });
      await tel.pagina.waitForTimeout(300);
      await salva(tel.pagina, 'HomeTelefono', 360, tema);
    }
    await tel.contesto.close();
  } finally {
    await browser.close().catch(() => {});
    await statico.chiudi();
  }
  console.log(`${scritte.length} tavole in ${DESTINAZIONE}:\n${scritte.join('\n')}`);
}

principale().catch(e => { console.error('FALLITO:', e); process.exit(1); });
