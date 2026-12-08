// Collaudo 55 — correzioni della prova «a occhi nuovi» (0.62.0, parte A).
//
// Fonte: ritorno della prova dell'08/12/2026 (75 rilievi) e riparto del
// Designer (49 all'App). Ogni caso porta il numero del rilievo. Dati inventati:
// la persona «Carla Neri», indirizzi del server finto, token di collaudo.
//
// Lo stato «registrato» è scritto come lo scrive l'app dopo il controllo col
// server (`llitalia.accesso`, controllato adesso: nessun ricontrollo
// all'avvio); la registrazione vera la provano il 49 e il 51.
//
// PREVISIONE, scritta prima di girarlo (sul codice della 0.61.0 i casi marcati
// «nuovo» falliscono):
//  66  registrato con le sole Segnalazioni: `#/bolle`, `#/bolle/impostazioni`,
//      `#/foto` e `#/stato-fatture` mostrano «Questo modulo non è attivo per
//      te.» e nessun comando del modulo (nuovo); `#/segnalazioni` si apre; un
//      dispositivo NON registrato apre `#/bolle` come prima;
//   0  nessun errore in console.
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0620';
const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');

module.exports = {
  nome: 'Correzioni della prova a occhi nuovi (0.62.0)',

  async esegui({ browser, app, flow, registro }) {
    const tutti = [];
    const apri = async ({ registrato = false, moduli = ['bolle', 'foto', 'segnalazioni'], pc = false, extra = {}, autore = 'Carla Neri' } = {}) => {
      const t = await nuovoTelefono(browser, pc ? { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false } : {});
      tutti.push(t);
      await t.pagina.goto(app.indirizzo + '/index.html');
      await t.pagina.evaluate(d => {
        localStorage.clear();
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: d.autore }));
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(d.segn));
        for (const [k, v] of Object.entries(d.extra)) localStorage.setItem(k, JSON.stringify(v));
        if (d.registrato) {
          localStorage.setItem('llitalia.accesso', JSON.stringify({
            registrato: true, controllatoIl: new Date().toISOString(),
            persona: { id: 'carla-neri', nome: 'Carla Neri', ufficio: '', tipo: 'persona', firma: 'Carla Neri' },
            moduli: d.moduli, ruoli: ['firma', 'apre'],
            dispositivo: { nome: 'Telefono di Carla', tipo: 'telefono', abilitato: '2026-12-01T08:00:00.000Z' },
          }));
        }
      }, {
        registrato, moduli, extra, autore,
        segn: { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN },
      });
      return t;
    };
    const vai = async (p, hash) => {
      await p.goto(`${app.indirizzo}/index.html${hash}`);
      await p.waitForSelector('#vista > *', { state: 'attached' });
      await p.waitForTimeout(300);
    };

    // --- 66 Moduli non assegnati --------------------------------------------------------
    registro.titolo('66 Registrato con le sole Segnalazioni: le pagine degli altri moduli non si aprono');
    const R = await apri({ registrato: true, moduli: ['segnalazioni'] });
    const r = R.pagina;
    for (const hash of ['#/bolle', '#/bolle/impostazioni', '#/foto', '#/stato-fatture']) {
      await vai(r, hash);
      const chiuso = await testo(r, '#modulo-non-attivo');
      const comandi = await r.$$eval('#invia, #scatta, #fotografa, input[type=file], #modulo-imp-bolle', l => l.length);
      registro.controlla(`${hash}: «Questo modulo non è attivo per te.» e 0 comandi del modulo`, chiuso.includes('Questo modulo non è attivo per te.') && comandi === 0, `${comandi} comandi; ${chiuso.slice(0, 80)}`);
    }
    await vai(r, '#/segnalazioni');
    registro.controlla('#/segnalazioni (assegnato) si apre', !(await r.$('#modulo-non-attivo')));
    // Non registrato: la firma viene dall'elenco chiuso dei nomi (core/operatori.js).
    const N = await apri({ registrato: false, autore: 'Paolo Sanzarello' });
    await vai(N.pagina, '#/bolle');
    registro.controlla('non registrato: #/bolle si apre come prima', !(await N.pagina.$('#modulo-non-attivo')) && Boolean(await N.pagina.$('#invia')));

    // --- Console ---------------------------------------------------------------------------
    registro.titolo('Console');
    registro.controllaConsole(tutti.flatMap(t => t.errori));
    for (const t of tutti) await t.contesto.close();
  },
};
