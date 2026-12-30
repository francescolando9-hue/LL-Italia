// Collaudo 105 — Nuova segnalazione, 0.66.7: Percorso 4, proposta 4A del
// Designer (ritorno del 15/12/2026 23:25), approvata da Francesco il
// 15/12/2026: «Sì, tutte le A». La tavola dice «Invia non è mai verde quando
// manca una risposta»; il Responsabile App, il 16/12/2026, vuole che la nuova
// segnalazione faccia come Foto (collaudo 102) e Bolle. Alle due larghezze
// (390 e 1536: da PC il pannello da destra).
//
// 1. Form vuoto: «Invia la segnalazione» è spento e nessuna frase (come in
//    Foto, la frase compare appena si è cominciato). Non parte niente.
// 2. Cominciato (scritto il titolo): Invia resta spento e la frase «Per
//    inviare mancano: …» dice in una volta tutto ciò che manca, nell'ordine
//    della pagina, con le etichette in minuscolo. Sta vicino a Invia, subito
//    sopra: da PC nella barra fissa del pannello, sempre a vista (come la barra
//    di Foto); al telefono in fondo al form, a vista quando lo è Invia.
//    (Era: Invia acceso, la frase solo dopo il primo tocco su Invia.)
// 3. Toccando la frase il fuoco va sul primo campo che manca, portato a vista.
// 4. Compilando, la frase si accorcia; con un campo solo «Per inviare manca: …».
//    Il campo che manca ha il bordo app-attesa, come in Foto.
// 5. Tutto compilato: nessuna frase e Invia acceso. «Data prevista
//    dell'intervento (facoltativa)», «Deve passare» e le foto non mancano mai.
//    Tolto di nuovo il titolo, Invia si rispegne e la frase torna.
// 6. Rimesso il titolo, Invia manda una segnalazione, una: è la prova che il conto di «non è partito niente» vede gli
//    invii (30/12/2026).
//
// PREVISIONE sul codice del commit 688b4e6 (Invia acceso, frase al tocco):
// falliscono Invia spento (vuoto e cominciato), frase a vista dopo il titolo,
// frase sopra Invia da PC, e i salti e le frasi che ne dipendono.
// DATI INVENTATI: Operaio Uno, cantiere di prova MAR, alloggio dall'anagrafica.
const { nuovoTelefono } = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const TOKEN = 'LLI-SEGN-collaudo-0667-mancano';
const PC = { viewport: { width: 1536, height: 864 }, isMobile: false, hasTouch: false, locale: 'it-IT' };
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'it-IT' };

module.exports = {
  nome: 'Nuova segnalazione 0.66.7: Invia spento finché manca qualcosa, frase vicino a Invia, salto al primo campo',

  async esegui({ browser, app, flow, registro, aiuto }) {
    for (const [nomeForma, forma] of [['390', TELEFONO], ['1536', PC]]) {
      const daPc = nomeForma === '1536';
      const q = daPc ? '#pc-nuova ' : '';
      const { contesto, pagina, errori } = await nuovoTelefono(browser, forma);
      // «Non parte niente» si conta sugli invii di QUESTA pagina al ricevitore. Fino al 30/12/2026 si contava tutto ciò che
      // arrivava al flow finto: una pagina lasciata aperta da un altro collaudo che ricontrollava l'accesso faceva un
      // rosso saltuario (22/12/2026, trappola 11 di aiuto.js).
      const partite = [];
      pagina.on('request', r => { if (r.method() === 'POST' && r.url().includes('/segnalazioni-ricevitore')) partite.push((r.postDataJSON() || {}).azione || '?'); });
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
      const spento = () => pagina.$eval('#invia-segnalazione', b => b.disabled);
      const attivo = () => pagina.evaluate(() => {
        const a = document.activeElement;
        return a ? (a.id || (a.name ? `${a.name}:${a.value}` : a.tagName)) : '';
      });
      // A vista: dentro la finestra e, da PC, dentro la parte che scorre o
      // nella barra fissa del pannello.
      const inVista = selettore => pagina.$eval(selettore, e => {
        const r = e.getBoundingClientRect();
        const barra = document.querySelector('.pc-pannello-barra');
        const nellaBarra = barra && barra.contains(e);
        const fondo = barra && !nellaBarra ? barra.getBoundingClientRect().top : innerHeight;
        return r.height > 0 && r.top >= 0 && r.bottom <= fondo;
      });
      // Vicino a Invia: subito sopra, a non più di 48 px.
      const sopraInvia = () => pagina.evaluate(sel => {
        const f = document.querySelector(sel).getBoundingClientRect();
        const b = document.querySelector('#invia-segnalazione').getBoundingClientRect();
        return { distanza: Math.round(b.top - f.bottom), sopra: f.bottom <= b.top };
      }, `${q}#errore-nuova`);
      const conBordoAttesa = selettore => pagina.$eval(selettore, e => {
        const campione = document.createElement('span');
        campione.style.color = 'var(--app-attesa)';
        document.body.append(campione);
        const atteso = getComputedStyle(campione).color;
        campione.remove();
        return getComputedStyle(e).borderTopColor === atteso;
      });
      // Ritocco 6 del Designer (ritorno del 16/12/2026 01:48): il fuoco non copre
      // più l'arancione «manca». Il campo col fuoco tiene il bordo app-attesa e
      // il fuoco sta fuori, anello staccato di 2 px nel colore del fuoco
      // dell'app (app-bordo-azione, come core/guscio.css).
      const fuocoFuori = selettore => pagina.$eval(selettore, e => {
        const colore = v => {
          const c = document.createElement('span');
          c.style.color = `var(${v})`;
          document.body.append(c);
          const x = getComputedStyle(c).color;
          c.remove();
          return x;
        };
        const st = getComputedStyle(e);
        return {
          fuoco: document.activeElement === e,
          bordo: st.borderTopColor === colore('--app-attesa'),
          anello: st.outlineStyle === 'solid' && st.outlineWidth === '2px' && st.outlineOffset === '2px' && st.outlineColor === colore('--app-bordo-azione'),
          visto: `${st.borderTopColor} | ${st.outlineStyle} ${st.outlineWidth} ${st.outlineColor} offset ${st.outlineOffset}`,
        };
      });
      const controllaFuocoFuori = async (selettore, nome) => {
        const f = await fuocoFuori(selettore);
        registro.controlla(`${nome}: col fuoco tiene il bordo app-attesa e il fuoco è un anello staccato di 2 px`,
          f.fuoco && f.bordo && f.anello, JSON.stringify(f));
      };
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

      // ============================================ 1. form vuoto
      registro.titolo(`${nomeForma} px · form vuoto: «Invia» spento, nessuna frase`);
      registro.controlla('«Invia la segnalazione» è spento', await spento());
      registro.controlla('nessuna frase prima di cominciare (come in Foto)', (await frase()) === '', await frase());
      await pagina.click('#invia-segnalazione', { force: true, timeout: 2000 }).catch(() => {});
      await new Promise(r => setTimeout(r, 500));
      registro.controlla('toccandolo non parte niente', partite.length === 0, partite.join());

      // ============================================ 2. cominciato: la frase
      registro.titolo(`${nomeForma} px · scritto il titolo: Invia spento e la frase con tutto ciò che manca`);
      await pagina.fill(`${q}#titolo`, 'Presa del bagno senza corrente');
      const tutto = 'Per inviare mancano: cantiere, dove, cosa c\'è.';
      await attendiFrase(tutto, 'frase con tutto');
      registro.controlla(`la frase è «${tutto}», senza toccare Invia`, (await frase()) === tutto, await frase());
      registro.controlla('Invia resta spento', await spento());
      registro.controlla('una frase sola: nessun altro avviso',
        (await pagina.$$eval(`${q}.avviso`, l => l.filter(e => !e.classList.contains('nascosto') && e.offsetParent !== null).length)) === 1);
      if (daPc) {
        registro.controlla('da PC la frase è a vista senza scorrere (nella barra del pannello)', await inVista(`${q}#errore-nuova`));
      } else {
        await inFondo();
        registro.controlla('al telefono, in fondo al form, la frase si vede con Invia', await inVista(`${q}#errore-nuova`) && await inVista('#invia-segnalazione'));
      }
      const vicino = await sopraInvia();
      registro.controlla('la frase sta subito sopra Invia', vicino.sopra && vicino.distanza <= 48, JSON.stringify(vicino));
      registro.controlla('il cantiere, che manca, ha il bordo app-attesa', await conBordoAttesa(`${q}#commessa`));
      registro.controlla('il titolo, scritto, non ce l\'ha', !(await conBordoAttesa(`${q}#titolo`)));
      registro.controlla('la data prevista, facoltativa, non ce l\'ha', !(await conBordoAttesa(`${q}#n-data-prevista`)));

      // ============================================ 3. il salto
      registro.titolo(`${nomeForma} px · toccando la frase si va al primo campo che manca`);
      await inFondo();
      await toccaMotivo();
      registro.controlla('il fuoco è sul cantiere', (await attivo()) === 'commessa', await attivo());
      registro.controlla('e il cantiere si vede', await inVista(`${q}#commessa`));
      await controllaFuocoFuori(`${q}#commessa`, 'il cantiere');

      // ============================================ 4. la frase si accorcia
      registro.titolo(`${nomeForma} px · compilando, la frase si accorcia`);
      await pagina.selectOption(`${q}#commessa`, 'MAR');
      const senzaCantiere = 'Per inviare mancano: dove, cosa c\'è.';
      await attendiFrase(senzaCantiere, 'frase senza cantiere');
      registro.controlla(`scelto il cantiere: «${senzaCantiere}»`, (await frase()) === senzaCantiere, await frase());
      registro.controlla('il cantiere non ha più il bordo', !(await conBordoAttesa(`${q}#commessa`)));
      registro.controlla('Invia è ancora spento', await spento());
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando la frase il fuoco va su «Dove»', (await attivo()).startsWith('ambito:'), await attivo());
      registro.controlla('e «Dove» si vede', await inVista(`${q}.segn-ambito`));
      await pagina.check(`${q}input[name="ambito"][value="Alloggio"]`);
      await pagina.waitForSelector(`${q}#unita`);
      const conAlloggio = 'Per inviare mancano: alloggio, cosa c\'è.';
      await attendiFrase(conAlloggio, 'frase con l\'alloggio');
      registro.controlla(`scelto «Un alloggio»: «${conAlloggio}»`, (await frase()) === conAlloggio, await frase());
      registro.controlla('il menù dell\'alloggio ha il bordo app-attesa', await conBordoAttesa(`${q}#unita`));
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando la frase il fuoco va sull\'alloggio', (await attivo()) === 'unita', await attivo());
      registro.controlla('e l\'alloggio si vede', await inVista(`${q}#unita`));
      await controllaFuocoFuori(`${q}#unita`, 'l\'alloggio');
      await pagina.selectOption(`${q}#unita`, { index: 1 });
      const unoSolo = 'Per inviare manca: cosa c\'è.';
      await attendiFrase(unoSolo, 'frase al singolare');
      registro.controlla(`scelto l'alloggio: «${unoSolo}»`, (await frase()) === unoSolo, await frase());
      registro.controlla('Invia è ancora spento', await spento());
      await inFondo();
      await toccaMotivo();
      registro.controlla('toccando la frase il fuoco va su «Cosa c\'è»', (await attivo()) === 'testo', await attivo());
      registro.controlla('e «Cosa c\'è» si vede', await inVista(`${q}#testo`));
      await controllaFuocoFuori(`${q}#testo`, '«Cosa c\'è»');

      // ============================================ 5. tutto compilato
      registro.titolo(`${nomeForma} px · tutto compilato: nessuna frase, Invia acceso`);
      await pagina.fill(`${q}#testo`, 'La presa vicino al lavabo non dà corrente.');
      await attendiFrase('', 'nessuna frase');
      registro.controlla('nessuna frase (la data prevista, vuota, non manca)', (await frase()) === '', await frase());
      registro.controlla('Invia è acceso', !(await spento()));
      registro.controlla('nessun campo ha più il bordo',
        !(await conBordoAttesa(`${q}#testo`)) && !(await conBordoAttesa(`${q}#titolo`)) && !(await conBordoAttesa(`${q}#unita`)));
      await pagina.fill(`${q}#titolo`, '');
      const senzaTitolo = 'Per inviare manca: titolo.';
      await attendiFrase(senzaTitolo, 'frase senza titolo');
      registro.controlla(`tolto il titolo, Invia si rispegne e la frase dice «${senzaTitolo}»`, (await spento()) && (await frase()) === senzaTitolo, await frase());
      registro.controlla('non è partito niente', partite.length === 0, partite.join());

      // ============================================ 6. il conto vede gli invii
      registro.titolo(`${nomeForma} px · rimesso il titolo, «Invia» manda`);
      await pagina.fill(`${q}#titolo`, 'Presa del bagno senza corrente');
      await attendiFrase('', 'nessuna frase, di nuovo');
      const partita = pagina.waitForResponse(r => r.url().includes('/segnalazioni-ricevitore') && r.request().method() === 'POST', { timeout: 10000 }).catch(() => {});
      await pagina.click('#invia-segnalazione');
      await partita;
      registro.controlla('parte una segnalazione, una sola', partite.filter(a => a === 'apertura').length === 1, partite.join());

      registro.controllaConsole(errori);
      await contesto.close();
    }
  },
};
