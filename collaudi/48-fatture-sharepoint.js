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
//  Impostazioni (dalla 0.57.0 la voce «Chiedi l'accesso» della 0.56.0 è il
//  riquadro «Questo dispositivo», specifica identità §5 e grafica §1A):
//  - telefono mai abilitato: «Questo dispositivo», «Non registrato» e
//    «Registra questo dispositivo», che apre #/registrazione; in home nessuna
//    tessera; nessuna voce «Chiedi l'accesso»;
//  - dopo la richiesta: «Richiesta in attesa» e «Riapri la richiesta»;
//  - telefono abilitato: nessuna voce (il modulo è in home);
//  - dispositivo «Riunione»: nessuna voce dello Stato fatture.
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
  // Dalla 0.57.0 l'avvio chiede anche chi è il dispositivo: qui non è registrato.
  await t.contesto.route(u => u.port === '18999' && u.pathname === '/accesso', rotta => rotta.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ esito: 'ok', registrato: false, abilitato: true, amministra: false, persona: null, moduli: [], ruoli: [], statoFatture: true, soloRegistrati: false }) }));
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
    // Dalla 0.62.0 fra le due può stare «Sono le prime N: restringi la ricerca.» (SF11).
    dopoConta: Boolean(p && conta && (conta.nextElementSibling === p || (conta.nextElementSibling.id === 'sf-prime' && conta.nextElementSibling.nextElementSibling === p))),
    conta: conta ? conta.textContent.trim() : '',
    link: [...document.querySelectorAll('#sf-elenco a.sf-apri')].map(a => ({ href: a.getAttribute('href'), target: a.target })),
  };
});

// La voce della 0.56.0 non c'è più. Il suo id non esiste nel codice, quindi
// «nessun #sf-voce-richiesta» sarebbe sempre vero (revisore): si cerca il suo
// TESTO nella pagina, e si vuole il riquadro nuovo al suo posto.
const senzaVoceVecchia = p => p.evaluate(() => Boolean(document.querySelector('#questo-dispositivo'))
  && !/Chiedi l.accesso/i.test(document.body.innerText));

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
  nome: 'Stato fatture: la riga sotto il conteggio dipende dai link; nelle impostazioni la registrazione (0.57.0)',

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
        await p.waitForSelector('#questo-dispositivo', { timeout: 10000 });
        await p.waitForTimeout(300);
        registro.controlla('abilitato: nessuna voce per chiedere l\'accesso (la voce della 0.56.0 non c\'è più)', await senzaVoceVecchia(p));
      }

      // Dalla 0.57.0 (specifica identità §5, grafica del Designer §1A) la voce
      // «Stato fatture» delle impostazioni diventa il riquadro «Questo
      // dispositivo»: la richiesta dello Stato fatture è la registrazione.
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
        // Dalla 0.62.0 (momento 2) il pulsante è «Collega questo dispositivo»
        // e apre la pagina #/collega; la registrazione col codice è la riga in
        // fondo a quella pagina.
        await p.waitForSelector('#questo-dispositivo', { timeout: 10000 }).catch(() => {});
        const voce = await p.evaluate(() => {
          const s = document.querySelector('#questo-dispositivo');
          if (!s) return null;
          const a = s.querySelector('a');
          return { titolo: s.querySelector('h2').textContent.trim(), pillola: s.querySelector('#stato-registrazione').textContent.trim(), pulsante: a.textContent.trim(), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height) };
        });
        registro.dice('riquadro', voce);
        registro.controlla('«Questo dispositivo», «Non registrato», «Collega questo dispositivo» verso #/collega, alto almeno 56', Boolean(voce) && voce.titolo === 'Questo dispositivo' && voce.pillola === 'Non registrato' && voce.pulsante === 'Collega questo dispositivo' && voce.href === '#/collega' && voce.h >= 56, JSON.stringify(voce));
        registro.controlla('niente più la voce «Chiedi l\'accesso» della 0.56.0', await senzaVoceVecchia(p));
        await p.click('#questo-dispositivo a');
        await p.waitForSelector('#vai-registrazione', { timeout: 10000 }).catch(() => {});
        const riga = await p.evaluate(() => {
          const a = document.querySelector('#collega #vai-registrazione');
          return a ? { testo: a.textContent.replace(/\s+/g, ' ').trim(), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height) } : null;
        });
        registro.controlla('la pagina «Collega»: la riga «Non hai un invito? Chiedi la registrazione» verso #/registrazione, alta almeno 56',
          Boolean(riga) && /^Non hai un invito\? Chiedi la registrazione/.test(riga.testo) && riga.href === '#/registrazione' && riga.h >= 56, JSON.stringify(riga));
        await p.click('#vai-registrazione');
        await p.waitForSelector('#reg-chiedi', { timeout: 10000 }).catch(() => {});
        registro.controlla('il tocco apre la registrazione', Boolean(await p.$('#reg-chiedi')));
        // La richiesta fatta: come la lascia «Chiedi la registrazione», chiesta e
        // non ancora abilitata (controllata adesso: niente ricontrollo all'avvio).
        await p.evaluate(() => localStorage.setItem('llitalia.accesso', JSON.stringify({ chiesto: true, partizione: 'in-attesa', codice: 'ACK234', controllatoIl: new Date().toISOString() })));
        await p.goto(app.indirizzo + '/index.html#/impostazioni');
        await p.reload();
        await p.waitForSelector('#questo-dispositivo', { timeout: 10000 }).catch(() => {});
        const dopo = await p.evaluate(() => ({ pillola: (document.querySelector('#stato-registrazione') || {}).textContent || '', pulsante: ((document.querySelector('#questo-dispositivo a') || {}).textContent || '').trim() }));
        registro.controlla('dopo la richiesta: «Richiesta in attesa» e «Riapri la richiesta» (testi del Designer §7a)', dopo.pillola === 'Richiesta in attesa' && dopo.pulsante === 'Riapri la richiesta', JSON.stringify(dopo));
        registro.controlla('nessun errore in console', t.errori.length === 0, t.errori.slice(0, 3).join(' | '));
      }

      registro.titolo('Dispositivo «Riunione»: nessuna voce dello Stato fatture');
      const R = await apri(browser, app, { larghezza: 1536, altezza: 864, telefono: false, abilitato: false, autore: 'Riunione' });
      chiudi.push(R);
      await R.pagina.goto(app.indirizzo + '/index.html#/impostazioni');
      await R.pagina.waitForSelector('#questo-dispositivo', { timeout: 10000 });
      await R.pagina.waitForTimeout(300);
      registro.controlla('Riunione: nessuna voce per chiedere lo Stato fatture', await senzaVoceVecchia(R.pagina));
    } finally {
      for (const t of chiudi) await t.contesto.close().catch(() => {});
    }
  },
};
