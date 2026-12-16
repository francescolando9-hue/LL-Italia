// Collaudo 105 — Nuova segnalazione, 0.66.7: Percorso 4, proposta 4A del
// Designer (ritorno del 15/12/2026 23:25), approvata da Francesco il
// 15/12/2026: «Sì, tutte le A». Ciò che manca si dice in una volta («Per
// inviare mancano: …») con salto al primo campo che manca, come in Foto
// (collaudo 102). Alle due larghezze (390 e 1536: da PC il pannello da destra).
//
// 1. Con il form vuoto, «Invia la segnalazione» dice UNA frase sola con tutti
//    i campi che mancano, nell'ordine della pagina e con le etichette in
//    minuscolo: «Per inviare mancano: cantiere, dove, titolo, cosa c'è.» (era
//    una frase per volta, «Scegli il cantiere.», e il fuoco restava su Invia).
//    Non parte niente. La frase si vede (R37) e prende il fuoco.
// 2. Toccando il motivo (lo stesso gesto di Foto) il fuoco va sul primo campo
//    che manca e la pagina lo porta a vista.
// 3. Compilando un campo la frase si accorcia (sostituisce R38 del 2° giro, «la
//    frase se ne va appena si tocca un campo»: ora resta e dice ciò che manca
//    ancora); con un campo solo «Per inviare manca: …». Il campo che manca ha
//    il bordo app-attesa, come in Foto.
// 4. Tutto compilato: nessuna frase. «Data prevista dell'intervento
//    (facoltativa)», «Deve passare» e le foto non sono mai fra ciò che manca.
//
// PREVISIONE, scritta prima di girarlo sul codice di partenza (0.66.6 + data
// prevista): falliscono frase unica, fuoco, motivo da toccare, frase che si
// accorcia, bordo; passano «non parte niente» e «tutto compilato: nessuna frase».
// DATI INVENTATI: Operaio Uno, cantiere di prova MAR, alloggio dall'anagrafica.
const { nuovoTelefono } = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const TOKEN = 'LLI-SEGN-collaudo-0667-mancano';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };

module.exports = {
  nome: 'Nuova segnalazione 0.66.7: ciò che manca in una volta, salto al primo campo',

  async esegui({ browser, app, flow, registro, aiuto }) {
    for (const [nomeForma, forma] of [['390', TELEFONO], ['1536', PC]]) {
      const daPc = nomeForma === '1536';
      const q = daPc ? '#pc-nuova ' : '';
      const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
      await pagina.goto(app.indirizzo + '/index.html');
      await pagina.evaluate(s => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Operaio Uno' }));
      }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
      await statoRegistrato(pagina, 'Operaio Uno', { ruoli: ['apre', 'riceve'], moduli: ['segnalazioni'] });
      await pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await pagina.waitForSelector(`${q}#commessa`);
      await pagina.waitForTimeout(300);

      const frase = () => pagina.$eval(`${q}#errore-nuova`, e => (e.classList.contains('nascosto') ? '' : e.textContent.replace(/\s+/g, ' ').trim()));
      const attendiFrase = (testo, descrizione) => aiuto.attendi(pagina,
        ([sel, t]) => {
          const e = document.querySelector(sel);
          return (e.classList.contains('nascosto') ? '' : e.textContent.replace(/\s+/g, ' ').trim()) === t;
        }, descrizione, 5000, [`${q}#errore-nuova`, testo]).catch(() => false);
      const attivo = () => pagina.evaluate(() => {
        const a = document.activeElement;
        return a ? (a.id || (a.name ? `${a.name}:${a.value}` : a.tagName)) : '';
      });
      // A vista: dentro la finestra e, da PC, sopra la barra fissa del pannello.
      const inVista = selettore => pagina.$eval(selettore, e => {
        const r = e.getBoundingClientRect();
        const barra = document.querySelector('.pc-pannello-barra');
        const fondo = barra ? barra.getBoundingClientRect().top : innerHeight;
        return r.height > 0 && r.top >= 0 && r.bottom <= fondo;
      });
      const conBordoAttesa = selettore => pagina.$eval(selettore, e => {
        const campione = document.createElement('span');
        campione.style.color = 'var(--app-attesa)';
        document.body.append(campione);
        const atteso = getComputedStyle(campione).color;
        campione.remove();
        return getComputedStyle(e).borderTopColor === atteso;
      });
      const toccaMotivo = async () => {
        await pagina.click(`${q}#errore-nuova [data-va]`, { timeout: 3000 }).catch(() => {});
        await new Promise(r => setTimeout(r, 400));
      };
      // Si porta la pagina in fondo, perché il salto si veda davvero.
      const inFondo = () => pagina.evaluate(() => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        const s = document.querySelector('#pc-nuova > .scheda');
        if (s) s.scrollTop = s.scrollHeight;
      });

      // ============================================ 1. form vuoto: una frase sola
      registro.titolo(`${nomeForma} px · form vuoto: «Invia» dice tutto ciò che manca, in una volta`);
      registro.controlla('prima di Invia nessuna frase', (await frase()) === '', await frase());
      const prima = flow.stato.ricevuti.length;
      await pagina.click('#invia-segnalazione');
      const tutto = 'Per inviare mancano: cantiere, dove, titolo, cosa c\'è.';
      await attendiFrase(tutto, 'frase con tutto');
      registro.controlla(`la frase è «${tutto}»`, (await frase()) === tutto, await frase());
      registro.controlla('una frase sola: nessun altro avviso nel form',
        (await pagina.$$eval(`${q}#form-nuova .avviso`, l => l.filter(e => !e.classList.contains('nascosto') && e.offsetParent !== null).length)) === 1);
      await new Promise(r => setTimeout(r, 500));
      registro.controlla('non parte niente', flow.stato.ricevuti.length === prima, String(flow.stato.ricevuti.length - prima));
      registro.controlla('la frase si vede (R37)', await inVista(`${q}#errore-nuova`));
      registro.controlla('il fuoco non resta su «Invia la segnalazione»: va sul motivo',
        await pagina.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('#errore-nuova'))), await attivo());
      registro.controlla('il cantiere, che manca, ha il bordo app-attesa', await conBordoAttesa(`${q}#commessa`));
      registro.controlla('il titolo, che manca, ha il bordo app-attesa', await conBordoAttesa(`${q}#titolo`));
      registro.controlla('la data prevista, facoltativa, non ce l\'ha', !(await conBordoAttesa(`${q}#n-data-prevista`)));

      // ============================================ 2. il salto
      registro.titolo(`${nomeForma} px · toccando il motivo si va al primo campo che manca`);
      await inFondo();
      await toccaMotivo();
      registro.controlla('il fuoco è sul cantiere', (await attivo()) === 'commessa', await attivo());
      registro.controlla('e il cantiere si vede', await inVista(`${q}#commessa`));

      // ============================================ 3. la frase si accorcia
      registro.titolo(`${nomeForma} px · compilando, la frase si accorcia`);
      await pagina.selectOption(`${q}#commessa`, 'MAR');
      const senzaCantiere = 'Per inviare mancano: dove, titolo, cosa c\'è.';
      await attendiFrase(senzaCantiere, 'frase senza cantiere');
      registro.controlla(`scelto il cantiere: «${senzaCantiere}»`, (await frase()) === senzaCantiere, await frase());
      registro.controlla('il cantiere non ha più il bordo', !(await conBordoAttesa(`${q}#commessa`)));
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando il motivo il fuoco va su «Dove»', (await attivo()).startsWith('ambito:'), await attivo());
      registro.controlla('e «Dove» si vede', await inVista(`${q}.segn-ambito`));
      await pagina.check(`${q}input[name="ambito"][value="Alloggio"]`);
      await pagina.waitForSelector(`${q}#unita`);
      const conAlloggio = 'Per inviare mancano: alloggio, titolo, cosa c\'è.';
      await attendiFrase(conAlloggio, 'frase con l\'alloggio');
      registro.controlla(`scelto «Un alloggio»: «${conAlloggio}»`, (await frase()) === conAlloggio, await frase());
      registro.controlla('il menù dell\'alloggio ha il bordo app-attesa', await conBordoAttesa(`${q}#unita`));
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando il motivo il fuoco va sull\'alloggio', (await attivo()) === 'unita', await attivo());
      registro.controlla('e l\'alloggio si vede', await inVista(`${q}#unita`));
      await pagina.selectOption(`${q}#unita`, { index: 1 });
      await pagina.fill(`${q}#titolo`, 'Presa del bagno senza corrente');
      const unoSolo = 'Per inviare manca: cosa c\'è.';
      await attendiFrase(unoSolo, 'frase al singolare');
      registro.controlla(`col titolo: «${unoSolo}»`, (await frase()) === unoSolo, await frase());
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando il motivo il fuoco va su «Cosa c\'è»', (await attivo()) === 'testo', await attivo());
      registro.controlla('e «Cosa c\'è» si vede', await inVista(`${q}#testo`));

      // ============================================ 4. tutto compilato
      registro.titolo(`${nomeForma} px · tutto compilato: nessuna frase`);
      await pagina.fill(`${q}#testo`, 'La presa vicino al lavabo non dà corrente.');
      await attendiFrase('', 'nessuna frase');
      registro.controlla('nessuna frase (la data prevista, vuota, non manca)', (await frase()) === '', await frase());
      registro.controlla('nessun campo ha più il bordo',
        !(await conBordoAttesa(`${q}#testo`)) && !(await conBordoAttesa(`${q}#titolo`)) && !(await conBordoAttesa(`${q}#unita`)));

      registro.controllaConsole(errori);
      await contesto.close();
    }
  },
};
