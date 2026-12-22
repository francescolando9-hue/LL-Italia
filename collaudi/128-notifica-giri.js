// La pagina «Giri» che si apre dalla notifica di un giro fermo (`#/giri`) e i giri in
// elenco visti dalla Home. Funzioni VERE (identità, accesso, giri, elenco dei giri attesi)
// sul database finto; persone e giri inventati. Nessuna notifica vera: che parta quando
// deve lo prova funzioni/collaudi/controllo-giri.test.js.
//
// PREVISIONE, scritta prima di girarlo (ora del collaudo giovedì 10/12/2026 alle 10:00):
//  1  al telefono `#/giri` mostra il riquadro della Home: titolo «Giri», «Indietro», in
//     testa «Chiede attenzione · 4»: Copia serale (Errore), poi Controllo settimanale,
//     Lettura nuova e Riordino, tutti «Non è partito»;
//  2  i motivi: «Doveva ripartire entro ieri alle 16:30 e non ha scritto l'esito.»,
//     «Doveva partire entro oggi alle 08:30 e non ha mai scritto un esito.», «Non ha più
//     nessuna partenza in programma.»; il giro mai partito dice «Nessuna corsa»;
//  3  un giro con l'orario irregolare e a posto (ultima corsa mercoledì, prossima venerdì
//     alle 08:00) «Gira bene» e dice «prossima corsa il 11/12/2026 alle 08:00», mai «ogni giorno»;
//     sta sotto «PC 24/7» (il PC arriva dall'elenco);
//  4  chi non ha il modulo Decisioni: la frase, e nessuna richiesta a /giri; database che
//     non risponde: «non si legge ora»; funzione che non c'è: «serve l'aggiornamento»;
//  5  la notifica può aprire `#/giri` e non altro; «Indietro» porta alla Home;
//  6  a 390 e a 1920, chiaro e scuro: testi ≥ 4,5:1, niente sotto i 14 px, nessuno
//     scorrimento orizzontale; 0 errori in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { SCANSIONE_TESTI } = require('./scansioni');

const TOKEN = 'LLI-SEGN-collaudo-notifica-giri';
const CARTELLA = path.join(__dirname, 'materiale', 'schermate-notifica-giri');
const TELEFONO = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const PERSONE = [
  { nome: 'Capo Prova', ufficio: '', tipo: 'persona', moduli: ['segnalazioni', 'decisioni'], ruoli: ['apre', 'riceve'] },
  { nome: 'Operaio Uno', ufficio: '', tipo: 'persona', moduli: ['segnalazioni'], ruoli: ['apre', 'riceve'] },
];

module.exports = {
  nome: 'Notifica dei giri fermi: la pagina «Giri»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const { creaDatabaseGiri } = await imp('src/liste-giri.js');
    const { creaArchivioAttese } = await imp('src/archivio-attese.js');
    const { creaGiri } = await imp('src/giri.js');
    const { creaDatabaseFinto } = await imp('collaudi/database-finto.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const roma = t => Date.parse(`2026-12-${t}:00+01:00`);
    const ADESSO = roma('10T10:00');
    const corsa = (ID, Giro, inizio, Esito, altro = {}) => ({
      ID, Title: `Prova|${Giro}`, Area: 'Prova', Giro, Inizio: new Date(roma(inizio)).toISOString(), Fine: new Date(roma(inizio) + 60000).toISOString(),
      Esito, Riepilogo: '', DaFare: '', UltimoAggiornamento: new Date(roma(inizio)).toISOString(), CadenzaOre: 24, ...altro,
    });
    const atteso = (Giro, attese, altro = {}) => ({
      Area: 'Prova', Giro, Pc: 'PC 24/7', TolleranzaMinuti: 30, CadenzaOre: null, Acceso: true, AttivoDal: new Date(roma('01T00:00')), attese: attese.map(roma), ...altro,
    });
    const db = creaDatabaseFinto({
      righe: [
        corsa(1, 'Copia serale', '09T21:00', 'Fermo', { DaFare: 'Controllare la cartella di arrivo' }),
        corsa(2, 'Controllo settimanale', '04T16:00', 'Ok'),
        corsa(3, 'Riordino', '09T12:00', 'Ok'),
        corsa(4, 'Fatture di prova', '09T16:00', 'Ok', { Riepilogo: '12 fatture lette' }),
      ],
      attesi: [
        atteso('Copia serale', ['09T21:00', '10T21:00']), atteso('Controllo settimanale', ['09T16:00', '11T16:00']),
        atteso('Lettura nuova', ['10T08:00', '10T20:00']), atteso('Riordino', ['09T12:00']), atteso('Fatture di prova', ['09T16:00', '11T08:00']),
      ],
    });
    const leva = { guasto: false, assente: false };
    const interroga = async (...a) => { if (leva.guasto) throw Object.assign(new Error('Failed to connect to dati-finti.invalid:1433'), { code: 'ESOCKET' }); return db.interroga(...a); };
    const identita = idMod.creaIdentita({
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(), personeIniziali: PERSONE,
    });
    const acc = creaAccesso({ identita, token: TOKEN });
    const giri = creaGiri({ identita, token: TOKEN, ora: () => ADESSO, liste: creaDatabaseGiri({ interroga }), attese: creaArchivioAttese({ interroga }) });
    const aGiri = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (url.startsWith('/giri')) { aGiri.push(dati && dati.impronta); if (leva.assente) return { stato: 404, corpo: {} }; return giri.gestisci(dati); }
      if (url.startsWith('/accesso')) return acc.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const persone = await identita.elencoPersone();
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };
    const tutti = [];
    async function dispositivo(nome) {
      const t = await nuovoTelefono(browser, TELEFONO);
      tutti.push(t);
      await t.pagina.goto(`${app.indirizzo}/index.html`);
      await aiuto.attendiInstallazione(t.pagina);
      await t.pagina.evaluate(({ s, n }) => {
        localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
        localStorage.setItem('llitalia.app', JSON.stringify({ autore: n }));
      }, { s: segn, n: nome });
      t.impronta = await t.pagina.evaluate(async n => {
        const a = await import('./core/accesso.js');
        const { idDispositivo } = await import('./core/dispositivo.js');
        await a.chiamaAccesso('chiedi', { nome: n, tipo: 'telefono', idDispositivo: await idDispositivo() });
        return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
      }, `Dispositivo di ${nome}`);
      await identita.dispositivi.sposta(await identita.dispositivo(t.impronta), 'abilitati', { Abilitato: new Date().toISOString(), Persona: persone.find(p => p.nome === nome).id });
      await t.pagina.evaluate(async () => (await import('./core/accesso.js')).aggiornaAccesso());
      return t;
    }
    const apri = async (t, attesa) => {
      await t.pagina.goto(`${app.indirizzo}/index.html#/giri`);
      await t.pagina.reload();
      await t.pagina.waitForSelector(attesa, { timeout: 20000 });
      await t.pagina.waitForTimeout(500);
    };
    const leggi = t => t.pagina.evaluate(() => {
      const v = document.getElementById('vista');
      const pulito = x => x.textContent.replace(/\s+/g, ' ').trim();
      return {
        titolo: v.querySelector('.titolo-pagina') ? pulito(v.querySelector('.titolo-pagina')) : '',
        indietro: /Indietro/.test(v.innerText),
        testo: v.innerText,
        parti: [...v.querySelectorAll('.gir-parte')].map(p => ({
          titolo: p.querySelector('.gir-parte-testa') ? pulito(p.querySelector('.gir-parte-testa')) : '',
          righe: [...p.querySelectorAll('.gir-riga')].map(r => ({ giro: pulito(r.querySelector('.rie-titolo')), esito: pulito(r.querySelector('.gir-esito')), dettaglio: pulito(r.closest('details').querySelector('.gir-dettaglio')) })),
        })),
      };
    });

    registro.titolo('1 · Al telefono, la pagina che apre la notifica');
    const capo = await dispositivo('Capo Prova');
    await apri(capo, '#riquadro-giri');
    const g = await leggi(capo);
    registro.dice('parti', g.parti.map(p => `${p.titolo}: ${p.righe.map(r => `${r.giro} [${r.esito}]`).join(', ')}`).join(' | '));
    registro.controlla('titolo «Giri» e «Indietro»', g.titolo === 'Giri' && g.indietro, `${g.titolo} ${g.indietro}`);
    const att = g.parti[0] || { righe: [] };
    registro.controlla('«Chiede attenzione · 4»: Copia serale (Errore), poi i tre «Non è partito»', att.titolo === 'Chiede attenzione · 4'
      && att.righe.map(r => `${r.giro}: ${r.esito}`).join(', ') === 'Copia serale: Errore, Controllo settimanale: Non è partito, Lettura nuova: Non è partito, Riordino: Non è partito', JSON.stringify(att.righe.map(r => [r.giro, r.esito])));

    registro.titolo('2 · I motivi');
    const det = nome => ((g.parti.flatMap(p => p.righe).find(r => r.giro === nome)) || { dettaglio: '' }).dettaglio;
    registro.controlla('in ritardo', det('Controllo settimanale').includes('Doveva ripartire entro ieri alle 16:30 e non ha scritto l\'esito.'), det('Controllo settimanale'));
    registro.controlla('mai partito', /^Nessuna corsa/.test(det('Lettura nuova')) && det('Lettura nuova').includes('Doveva partire entro oggi alle 08:30 e non ha mai scritto un esito.'), det('Lettura nuova'));
    registro.controlla('senza più partenze', det('Riordino').includes('Non ha più nessuna partenza in programma.'), det('Riordino'));

    registro.titolo('3 · L\'orario irregolare');
    const pc = g.parti[1] || { righe: [] };
    registro.controlla('«PC 24/7 · 5», sotto resta il giro a posto', pc.titolo === 'PC 24/7 · 5' && pc.righe.length === 1 && pc.righe[0].giro === 'Fatture di prova' && pc.righe[0].esito === 'Gira bene', JSON.stringify(pc));
    registro.controlla('dice la prossima partenza, mai «ogni giorno»', det('Fatture di prova').includes('prossima corsa il 11/12/2026 alle 08:00') && !/ogni giorno/.test(g.testo), det('Fatture di prova'));

    registro.titolo('5 · La notifica e «Indietro»');
    const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
    const ammesso = new Function(`${/const URL_AMMESSO = [^\n]+/.exec(sw)[0]}; return URL_AMMESSO;`)();
    registro.controlla('la notifica può aprire #/giri, non una sua variante', ammesso.test('#/giri') && !ammesso.test('#/giri?x=1') && !ammesso.test('#/giri/altro') && ammesso.test('#/da-pagare'));

    // Come dalla notifica con l'app chiusa: una pagina nuova, senza storia sotto.
    const nuova = await capo.contesto.newPage();
    await nuova.goto(`${app.indirizzo}/index.html#/giri`);
    await nuova.waitForSelector('#riquadro-giri', { timeout: 20000 });
    await nuova.locator('#indietro').click();
    await nuova.waitForTimeout(500);
    const dove = await nuova.evaluate(() => location.hash);
    registro.controlla('«Indietro» porta alla Home', dove === '#/home', dove);
    await nuova.close();

    registro.titolo('6 · Schermate');
    fs.mkdirSync(CARTELLA, { recursive: true });
    for (const [larghezza, altezza] of [[390, 844], [1920, 1080]]) {
      await capo.pagina.setViewportSize({ width: larghezza, height: altezza });
      await apri(capo, '#riquadro-giri');
      await capo.pagina.evaluate(() => document.querySelectorAll('#giri-attenzione details.gir-voce')[2].setAttribute('open', ''));
      for (const tema of ['chiaro', 'scuro']) {
        await capo.pagina.evaluate(x => window.temaApp.imposta(x), tema);
        await capo.pagina.waitForTimeout(200);
        const tx = await capo.pagina.evaluate(SCANSIONE_TESTI);
        const largo = await capo.pagina.evaluate(l => document.documentElement.scrollWidth - l, larghezza);
        registro.controlla(`${larghezza} ${tema}: testi (${tx.misurati}) ≥ 4,5:1, nessuno sotto i 14 px, niente scorrimento`, tx.misurati > 0 && tx.guasti.length === 0 && tx.piccoli.length === 0 && largo <= 0, JSON.stringify({ g: tx.guasti.slice(0, 3), p: tx.piccoli.slice(0, 3), largo }));
        await capo.pagina.screenshot({ path: path.join(CARTELLA, `giri-${larghezza}-${tema}.png`), fullPage: true });
      }
      await capo.pagina.evaluate(() => window.temaApp.imposta('chiaro'));
    }
    await capo.pagina.setViewportSize(TELEFONO.viewport);

    registro.titolo('4 · Chi non può, e il database che non risponde');
    leva.guasto = true;
    await apri(capo, '.gir-vuoto');
    const muto = await leggi(capo);
    registro.controlla('database muto: «non si legge ora», niente testo dell\'errore', /non si legge ora/.test(muto.testo) && !/1433|Failed/.test(muto.testo), muto.testo);
    leva.guasto = false;
    leva.assente = true;
    await apri(capo, '.gir-vuoto');
    const vecchio = await leggi(capo);
    registro.controlla('funzioni non ancora aggiornate: la frase dice cosa serve, non «riprova»', /serve l’aggiornamento delle funzioni/.test(vecchio.testo) && !/riprova/.test(vecchio.testo), vecchio.testo);
    leva.assente = false;
    const uno = await dispositivo('Operaio Uno');
    await apri(uno, '.gir-vuoto');
    const altro = await leggi(uno);
    registro.controlla('senza il modulo Decisioni: la frase e nessuna richiesta a /giri', /chi ha il modulo Decisioni/.test(altro.testo) && !aGiri.includes(uno.impronta), altro.testo);

    const errori = tutti.flatMap(t => t.errori || []).filter(e => !/Failed to load resource.*(503|404)/.test(String(e)));
    registro.controlla('nessun errore in console (oltre al 503 e al 404 voluti)', errori.length === 0, errori.slice(0, 5).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
