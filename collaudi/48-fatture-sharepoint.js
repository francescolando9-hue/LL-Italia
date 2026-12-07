// La riga sotto il conteggio dello Stato fatture dipende dai link (dalla
// 0.56.0; Francesco, 07/12/2026: «Dipende dal link»). Le copie leggibili
// passano dal server dell'ufficio (http) alla raccolta SharePoint
// `CopieLeggibiliFatture` (https) col giro delle Fatture del 07/12/2026.
//
// PREVISIONE, scritta prima di girarlo (telefono 390 e PC 1536, risposte della
// funzione finte):
//  - tutte le righe con la copia su SharePoint: «Le fatture si aprono con
//    l'account aziendale.», subito sotto il conteggio, visibile;
//  - «Altre» porta una riga con la copia sul server dell'ufficio: la riga torna
//    «Le fatture si aprono solo dalla rete dell'ufficio.»;
//  - una ricerca nuova di sole righe SharePoint torna alla frase dell'account;
//  - righe con la copia in un posto qualunque che non sia SharePoint (anche
//    https): la frase dell'ufficio;
//  - nessuna riga con la copia: la riga non si vede;
//  - «Apri la fattura» porta al link SharePoint così com'è, in una pagina nuova;
//  - nessun errore in console.
//  Impostazioni (dalla 0.56.0; Francesco, 07/12/2026: «Voce in Impostazioni»):
//  - telefono mai abilitato: la voce «Stato fatture» con «Chiedi l'accesso», che
//    apre la pagina della richiesta (#sf-chiedi); in home nessuna tessera;
//  - dopo «Chiedi l'accesso» la voce dice «Riapri la richiesta»;
//  - telefono abilitato: nessuna voce (il modulo è in home);
//  - dispositivo «Riunione»: nessuna voce.
const { nuovoTelefono } = require('./aiuto');

const IO = 'Paolo Sanzarello';
const SP = n => `https://mlpmlp.sharepoint.com/sites/CantieriLL/CopieLeggibiliFatture/MLP/2026/Fattura%20${n}.pdf`;
const UFFICIO = n => `http://888mlp19/fatture/MLP/2026/Fattura%20${n}.pdf`;
const ALTROVE = n => `https://esempio.invalid/fatture/prova-${n}.pdf`;
const riga = (n, fattura) => ({
  fornitore: `Fornitore ${n} Srl`, numero: `${n}/A`, data: '2026-11-18', commessa: 'MNG', commesse: 'MNG',
  totale: 100 + n, stato: 'Pagata', pagataIl: '2026-11-30', scadenza: '', fattura,
});
const STATI = ['Pagata', 'Da pagare', 'Scaduta'];
const FRASE_ACCOUNT = 'Le fatture si aprono con l\'account aziendale.';
const FRASE_UFFICIO = 'Le fatture si aprono solo dalla rete dell\'ufficio.';

// Ogni scenario: prima pagina e seconda («Altre»; vuota = niente «Altre»).
const SCENARI = {
  sharepoint: { prima: [riga(1, SP(1)), riga(2, SP(2)), riga(3, '')], seconda: [riga(4, UFFICIO(4))] },
  altrove: { prima: [riga(5, ALTROVE(5)), riga(6, SP(6))], seconda: [] },
  nessuna: { prima: [riga(7, ''), riga(8, '')], seconda: [] },
};

async function apri(browser, app, { larghezza, altezza, telefono, abilitato = true, autore = IO }) {
  const opzioni = telefono ? { viewport: { width: larghezza, height: altezza } }
    : { viewport: { width: larghezza, height: altezza }, isMobile: false, hasTouch: false };
  const t = await nuovoTelefono(browser, opzioni);
  t.scenario = 'sharepoint';
  t.errori = [];
  t.pagina.on('console', m => { if (m.type() === 'error') t.errori.push(m.text()); });
  t.pagina.on('pageerror', e => t.errori.push(String(e)));
  await t.contesto.route(u => u.port === '18999' && u.pathname === '/stato-fatture', async rotta => {
    const corpo = JSON.parse(rotta.request().postData() || '{}');
    let risposta = { esito: 'inatteso' };
    if (corpo.azione === 'stato') risposta = { esito: 'ok', abilitato: true, amministratore: false, partizione: 'abilitati', nome: IO, codice: '', stati: STATI };
    if (corpo.azione === 'cerca') {
      const s = SCENARI[t.scenario];
      risposta = corpo.parametri && corpo.parametri.continua
        ? { esito: 'ok', righe: s.seconda, continua: '', aggiornata: '07/12/2026 13:00' }
        : { esito: 'ok', righe: s.prima, continua: s.seconda.length ? 'Paged=TRUE&p_ID=3' : '', aggiornata: '07/12/2026 13:00' };
    }
    await rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(risposta) });
  });
  await t.contesto.route(u => u.port === '18999' && u.pathname === '/segnalazioni-elenco', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', modalita: 'elenco', segnalazioni: [] }) }));
  await t.pagina.goto(app.indirizzo + '/index.html');
  await t.pagina.evaluate(async ({ io, abil }) => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: io }));
    const base = 'http://127.0.0.1:18999';
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify({
      endpoint: `${base}/segnalazioni-ricevitore`, endpointElenco: `${base}/segnalazioni-elenco`, token: 'PROVA',
    }));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: [] }));
    if (!abil) return;
    localStorage.setItem('llitalia.statoFatture', JSON.stringify({ chiesto: true, abilitato: true }));
    const { chiaveTelefono } = await import('/core/chiave-telefono.js');
    await chiaveTelefono({ crea: true });
  }, { io: autore, abil: abilitato });
  await t.pagina.goto(app.indirizzo + '/index.html#/stato-fatture');
  await t.pagina.reload();
  return t;
}

const leggiRiga = pagina => pagina.evaluate(() => {
  const p = document.querySelector('#sf-solo-ufficio');
  const conta = document.querySelector('#sf-conta');
  return {
    testo: p ? p.textContent.trim() : null,
    visibile: Boolean(p) && getComputedStyle(p).display !== 'none' && p.getBoundingClientRect().height > 0,
    dopoConta: Boolean(p && conta && conta.nextElementSibling === p),
    conta: conta ? conta.textContent.trim() : '',
    link: [...document.querySelectorAll('#sf-elenco a.sf-apri')].map(a => ({ href: a.getAttribute('href'), target: a.target })),
  };
});

async function cerca(p, telefono) {
  if (telefono && !(await p.$('#sf-cerca'))) {
    // Dai risultati del telefono si torna alla ricerca toccando un'etichetta.
    await p.click('.sf-etichetta');
  }
  await p.waitForSelector('#sf-cantiere');
  await p.selectOption('#sf-cantiere', 'MNG');
  await p.click('#sf-cerca');
  await p.waitForFunction(() => {
    const c = document.querySelector('#sf-conta');
    return c && c.textContent.trim() !== '';
  }, null, { timeout: 10000 });
  await p.waitForTimeout(200);
}

module.exports = {
  nome: 'Stato fatture 0.56.0: la riga sotto il conteggio dipende dai link; «Chiedi l\'accesso» nelle impostazioni',

  async esegui({ browser, app, registro }) {
    const chiudi = [];
    try {
      for (const [nome, larghezza, altezza, telefono] of [['telefono 390', 390, 844, true], ['PC 1536', 1536, 864, false]]) {
        registro.titolo(`${nome}: copie su SharePoint, poi «Altre» con una copia dell'ufficio`);
        const t = await apri(browser, app, { larghezza, altezza, telefono });
        chiudi.push(t);
        const p = t.pagina;

        t.scenario = 'sharepoint';
        await cerca(p, telefono);
        let r = await leggiRiga(p);
        registro.dice('dopo la ricerca', r);
        registro.controlla('tutte le copie su SharePoint: «Le fatture si aprono con l\'account aziendale.», visibile, sotto il conteggio', r.testo === FRASE_ACCOUNT && r.visibile && r.dopoConta, JSON.stringify(r));
        registro.controlla('«Apri la fattura» porta al link SharePoint così com\'è, in una pagina nuova', r.link.length === 2 && r.link.every(l => /^https:\/\/mlpmlp\.sharepoint\.com\/sites\/CantieriLL\/CopieLeggibiliFatture\//.test(l.href) && l.target === '_blank'), JSON.stringify(r.link));

        await p.click('#sf-altre');
        await p.waitForFunction(() => !document.querySelector('#sf-altre'), null, { timeout: 10000 });
        await p.waitForTimeout(200);
        r = await leggiRiga(p);
        registro.controlla('«Altre» con una copia sul server dell\'ufficio: torna «…solo dalla rete dell\'ufficio.»', r.testo === FRASE_UFFICIO && r.visibile, JSON.stringify(r));

        registro.titolo(`${nome}: ricerca nuova, copie altrove e nessuna copia`);
        t.scenario = 'sharepoint';
        await cerca(p, telefono);
        r = await leggiRiga(p);
        registro.controlla('una ricerca nuova di sole copie SharePoint torna alla frase dell\'account', r.testo === FRASE_ACCOUNT && r.visibile, JSON.stringify(r));

        t.scenario = 'altrove';
        await cerca(p, telefono);
        r = await leggiRiga(p);
        registro.controlla('una copia https fuori da SharePoint: la frase dell\'ufficio', r.testo === FRASE_UFFICIO && r.visibile, JSON.stringify(r));

        t.scenario = 'nessuna';
        await cerca(p, telefono);
        r = await leggiRiga(p);
        registro.controlla('nessuna riga con la copia: la riga non si vede', !r.visibile && r.testo === '', JSON.stringify(r));

        registro.controlla('nessun errore in console', t.errori.length === 0, t.errori.slice(0, 3).join(' | '));

        registro.titolo(`${nome}: impostazioni di un telefono abilitato`);
        await p.goto(app.indirizzo + '/index.html#/impostazioni');
        await p.waitForSelector('.in-impostazioni[data-modulo="stato-fatture"]', { state: 'attached', timeout: 10000 });
        await p.waitForTimeout(300);
        registro.controlla('abilitato: nessuna voce per chiedere l\'accesso', !(await p.$('#sf-voce-richiesta')));
      }

      for (const [nome, larghezza, altezza, telefono] of [['telefono 390', 390, 844, true], ['PC 1536', 1536, 864, false]]) {
        registro.titolo(`${nome}: telefono mai abilitato, impostazioni`);
        const t = await apri(browser, app, { larghezza, altezza, telefono, abilitato: false });
        chiudi.push(t);
        const p = t.pagina;
        if (telefono) {
          // In home niente finché non si è abilitati (le tessere ci sono solo sotto i 1024 px).
          await p.goto(app.indirizzo + '/index.html#/home');
          await p.waitForSelector('.griglia-moduli', { timeout: 10000 });
          const tes = await p.$$eval('.griglia-moduli .tessera', x => x.map(a => a.getAttribute('href')));
          registro.controlla('mai abilitato: nessuna tessera «Stato fatture» in home', tes.length > 0 && !tes.includes('#/stato-fatture'), tes.join(' '));
        }
        await p.goto(app.indirizzo + '/index.html#/impostazioni');
        await p.waitForSelector('#sf-voce-richiesta', { timeout: 10000 }).catch(() => {});
        const voce = await p.evaluate(() => {
          const s = document.querySelector('#sf-voce-richiesta');
          if (!s) return null;
          const a = s.querySelector('a');
          return { titolo: s.querySelector('h2').textContent.trim(), testo: s.querySelector('p').textContent.trim(), pulsante: a.textContent.trim(), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height) };
        });
        registro.dice('voce', voce);
        registro.controlla('la voce «Stato fatture» con «Chiedi l\'accesso» verso #/stato-fatture, alta almeno 56', Boolean(voce) && voce.titolo === 'Stato fatture' && voce.testo === 'Per vedere lo stato delle fatture serve l\'abilitazione di Francesco.' && voce.pulsante === 'Chiedi l\'accesso' && voce.href === '#/stato-fatture' && voce.h >= 56, JSON.stringify(voce));
        await p.click('#sf-voce-richiesta a');
        await p.waitForSelector('#sf-chiedi', { timeout: 10000 }).catch(() => {});
        registro.controlla('il tocco apre la pagina della richiesta', Boolean(await p.$('#sf-chiedi')));
        // La richiesta fatta (la funzione finta non la registra): come la lascia
        // «Chiedi l'accesso» sul telefono, chiesta e non ancora abilitata.
        await p.evaluate(() => localStorage.setItem('llitalia.statoFatture', JSON.stringify({ chiesto: true, abilitato: false })));
        await p.goto(app.indirizzo + '/index.html#/impostazioni');
        await p.reload();
        await p.waitForSelector('#sf-voce-richiesta', { timeout: 10000 }).catch(() => {});
        const dopo = await p.evaluate(() => { const a = document.querySelector('#sf-voce-richiesta a'); return a ? a.textContent.trim() : ''; });
        registro.controlla('dopo la richiesta la voce dice «Riapri la richiesta»', dopo === 'Riapri la richiesta', dopo);
        // Testo scelto da Francesco il 07/12/2026 (proposta del Designer).
        const nota = await p.evaluate(() => { const x = document.querySelector('#sf-voce-richiesta p'); return x ? x.textContent.trim() : ''; });
        registro.controlla('dopo la richiesta il testo è quello scelto da Francesco', nota === 'Hai già chiesto l\'accesso. Se Francesco non l\'ha ancora vista, riapri la richiesta e fagliela inquadrare.', nota);
        registro.controlla('nessun errore in console', t.errori.length === 0, t.errori.slice(0, 3).join(' | '));
      }

      registro.titolo('Dispositivo «Riunione»: nessuna voce');
      const R = await apri(browser, app, { larghezza: 1536, altezza: 864, telefono: false, abilitato: false, autore: 'Riunione' });
      chiudi.push(R);
      await R.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
      await R.pagina.waitForSelector('.in-impostazioni[data-modulo="stato-fatture"]', { state: 'attached', timeout: 10000 });
      await R.pagina.waitForTimeout(300);
      registro.controlla('Riunione: nessuna voce per chiedere lo Stato fatture', !(await R.pagina.$('#sf-voce-richiesta')));
    } finally {
      for (const t of chiudi) await t.contesto.close().catch(() => {});
    }
  },
};
