// Collaudo 51 — Registrazione con un invito e un solo QR (dalla 0.58.0,
// aggiunta del Responsabile App del 07/12/2026; grafica del Designer, 19:44).
//
// Le funzioni vere (funzioni/src/accesso.js e identita.js) su tabelle in
// memoria, come il 49; i dispositivi sono browser veri. Dati inventati: la
// persona «Mario Rossi», indirizzi del server finto, token di collaudo.
//
// Casi (ognuno può fallire):
//  1  F (amministra) tocca «Invita un dispositivo» su Mario Rossi: riquadro con
//     il QR al posto di «Invita»; il QR, letto dai PIXEL, è il link; «Inviti
//     aperti (1)»; nel link c'è l'indirizzo delle funzioni e niente URL dei
//     flow; il segreto sta dopo `#` (il browser non lo manda a Pages);
//  2  N, dispositivo nuovo e mai configurato, apre il link: «Invito per Mario
//     Rossi», nome già proposto, indirizzo ripulito; «Registra» → «Fatto»,
//     registrato a nome di Mario Rossi, home coi suoi moduli; il segreto non
//     compare in nessun indirizzo chiesto da N, e sta nel corpo dell'accetta;
//  3  F, senza toccare niente: il riquadro sparisce, «✓ Registrato» accanto al
//     dispositivo nuovo, «Inviti aperti» sparisce;
//  4  lo stesso link su un altro dispositivo: «già stato usato» (doppio uso);
//  5  scaduto, annullato (da «Inviti aperti»), non valido (segreto inventato e
//     link rotto): ognuno la sua frase e il suo colore;
//  6  N, già registrato, apre un invito nuovo: «già di Mario Rossi», e l'invito
//     resta aperto (non consumato);
//  7  chi non amministra non crea inviti; senza rete la frase di oggi;
//  8  0 errori in console.
//
// Dalla 0.66.0 (correzione degli accessi, Francesco 12/12/2026). PREVISIONE,
// scritta prima di girarlo:
//  1  il link e il QR NON portano più la chiave delle funzioni né il codice di
//     accesso: solo `i`, `f`, `n`; il QR di esercizio scende di versione;
//  2  N registra con UNA richiesta alla funzione `accesso-invito`, senza chiave
//     nell'indirizzo e senza codice nel corpo; la risposta porta chiave e
//     codice, e N salva l'elenco con `code=` + la chiave ricevuta e il codice
//     ricevuto; nessuna richiesta di N ad `accesso` prima dell'«ok»;
//  9  un link fatto da un'app di prima (con `q` e `t`) si legge: `q` e `t` si
//     ignorano, N9 si registra dal riscatto e salva la chiave del SERVER, non
//     quella del link;
// 10  funzioni senza la chiave nelle impostazioni: «Non registrato. Il servizio
//     non è ancora pronto: avvisa Francesco.» sotto «Registra» (frasi del
//     Designer del 12/12/2026 15:57: «Non registrato.» frase a sé, mai due due
//     punti; così anche «Non registrato. Troppe richieste in questo momento:
//     riprova fra un minuto.»), N10 non registrato e nessuna configurazione
//     salvata.
//  6  da PC il QR dell'invito a 12 px a modulo con 4 moduli di margine (48 px),
//     Designer 12/12/2026 15:57; al telefono resta il più grande che entra.
//
// Rilettura della 0.66.0, punti 3 e 4. PREVISIONE, scritta prima di girarlo:
// 11  il server consegna una chiave che «Azure» rifiuta (401 senza JSON): dopo
//     il riscatto la lettura di prova (`stato`) cade, sotto «Registra» compare
//     «Il collegamento non funziona: avvisa Francesco.» e sul dispositivo non
//     si salva niente; N11 è però registrato sul server. Rimessa la chiave
//     giusta, N11 riprova con lo stesso invito: il server gli rimanda il
//     collegamento (è lui che l'ha usato) e la pagina dice «Fatto».
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { leggiQrDalloSchermo } = require('./qr-lettore');

const TOKEN = 'LLI-SEGN-collaudo-0580';
// Caso 11: una chiave delle funzioni che «Azure» rifiuta.
const CHIAVE_ROTTA = 'chiave-ROTTA-collaudo-0660';
const CHIAVE_ROTTA_PEZZO = 'ROTTA-collaudo';
// Un indirizzo di flow inventato, riconoscibile: non deve finire nel link.
const FLOW_BOLLE = 'https://flow-finto.invalid/bolle-0580?sig=SEGRETO-DEL-FLOW-0580';

const testo = (p, sel) => p.$eval(sel, e => e.innerText).catch(() => '');
const classi = (p, sel) => p.$eval(sel, e => e.className).catch(() => '');

async function tessere(p, app) {
  await p.goto(app.indirizzo + '/index.html#/home');
  await p.reload();
  await p.waitForSelector('.griglia-moduli');
  return p.$$eval('.griglia-moduli .tessera', t => t.map(a => a.getAttribute('href')));
}

// Un dispositivo nuovo: niente in memoria. Registra ogni indirizzo che chiede
// e ogni corpo mandato alla funzione `accesso`.
async function nuovo(browser) {
  const t = await nuovoTelefono(browser);
  t.indirizzi = [];
  t.corpi = [];
  t.pagina.on('request', r => {
    t.indirizzi.push(r.url());
    if (r.method() === 'POST' && /\/accesso(-invito)?$/.test(new URL(r.url()).pathname)) t.corpi.push(r.postData() || '');
  });
  return t;
}

async function apriLink(t, link) {
  await t.pagina.goto(link);
  await t.pagina.waitForSelector('#invito, #invito-caso');
}

async function registra(t) {
  await t.pagina.click('#invito-registra');
  await t.pagina.waitForSelector('#reg-fatto, #invito-caso, #invito-errore', { timeout: 15000 });
}

module.exports = {
  nome: 'Registrazione con un invito: QR dal gestionale, dispositivo abilitato a nome della persona, ogni caso con la sua frase',

  async esegui({ browser, app, flow, registro }) {
    const base = path.join(__dirname, '..', 'funzioni');
    const imp = f => import(pathToFileURL(path.join(base, f)).href);
    const idMod = await imp('src/identita.js');
    const { creaAccesso } = await imp('src/accesso.js');
    const { creaTelefoniInMemoria, creaTabellaInMemoria } = await imp('src/tabelle.js');
    const regole = await imp('src/regole.js');
    const { creaMemoria } = await imp('src/memoria.js');
    const archivio = creaMemoria();
    const gestione = creaTabellaInMemoria();
    const identita = idMod.creaIdentita({
    personeIniziali: (await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'funzioni', 'collaudi', 'persone-della-semina.js')).href)).PERSONE_DELLA_SEMINA,
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione, senzaRegistrazione: creaTabellaInMemoria(),
    });
    // La chiave che le funzioni consegnano al riscatto (0.66.0): inventata.
    const collegamento = { chiave: 'chiave-funzioni-collaudo-0660' };
    const accesso = creaAccesso({ identita, token: TOKEN, collegamento });
    const riscatti = [];
    flow.stato.risposte = async (dati, _n, url) => {
      // Azure davanti alle funzioni: la chiave rotta del caso 11 → 401 senza JSON.
      if (new URL(url, 'http://x').searchParams.get('code') === CHIAVE_ROTTA) return { stato: 401, corpo: '' };
      if (url.startsWith('/accesso-invito')) { riscatti.push({ url, token: dati && dati.token }); return accesso.riscatta(dati); }
      if (url.startsWith('/accesso')) return accesso.gestisci(dati);
      if (url.startsWith('/segnalazioni-ricevitore')) return regole.riceviPasso(dati, archivio, { token: TOKEN, identita });
      return regole.leggi(dati, archivio, { token: TOKEN, identita });
    };
    const tutti = [];
    const segui = t => { tutti.push(t); return t; };
    const segn = { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN };

    // --- F: amministra (scorta), con le segnalazioni e un flow delle bolle --------
    const F = segui(await nuovoTelefono(browser));
    await F.pagina.goto(app.indirizzo + '/index.html');
    await F.pagina.evaluate(({ s, fb }) => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Francesco Lando' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s));
      localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: fb, token: 'TOKEN-FLOW-FINTO-0580' }));
    }, { s: segn, fb: FLOW_BOLLE });
    const impF = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const { idDispositivo } = await import('./core/dispositivo.js');
      await a.chiamaAccesso('chiedi', { nome: 'PC di prova F', tipo: 'pc', idDispositivo: await idDispositivo() });
      return (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta;
    });
    identita.scorta.add(impF);
    const mario = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      await a.aggiornaAccesso();
      const r = await a.chiamaAccesso('persona', { nome: 'Mario Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'], attiva: true });
      return { id: r.persona.id, amministra: a.amministra() };
    });
    registro.controlla('F amministra; persona inventata «Mario Rossi» con Bolle e Foto', mario.amministra && Boolean(mario.id), JSON.stringify(mario));

    // --- 1 L'invito nel gestionale ------------------------------------------------
    registro.titolo('1 F invita un dispositivo per Mario Rossi: riquadro col QR, inviti aperti');
    const apriMario = async () => {
      await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
      await F.pagina.reload();
      await F.pagina.waitForSelector('#gestione');
      const voce = `[data-apri="${mario.id}"]`;
      if (!(await F.pagina.$(`details${voce}[open]`))) await F.pagina.click(`${voce} summary`);
      await F.pagina.waitForSelector(`.g-persona[data-persona="${mario.id}"]`);
    };
    await apriMario();
    registro.controlla('nella persona aperta c\'è «Crea l\'invito» (0.73.0: prima «Invita un dispositivo»)', (await testo(F.pagina, `[data-invita="${mario.id}"]`)) === 'Crea l\'invito');
    registro.controlla('nessun riquadro «Inviti aperti» senza inviti', !(await F.pagina.$('#g-inviti')));
    await F.pagina.click(`[data-invita="${mario.id}"]`);
    await F.pagina.waitForSelector('.g-invito [data-qr-invito] svg');
    const riquadro = await testo(F.pagina, '.g-invito');
    registro.controlla('riquadro «Invito per Mario Rossi», «Scade alle …· si usa una volta», Copia e Annulla; «Invita» sparito',
      /Invito per Mario Rossi/.test(riquadro) && /Scade alle \d\d:\d\d · si usa una volta/.test(riquadro) && /Messaggio da mandare/.test(riquadro) && /Copia il messaggio/.test(riquadro) && /Copia il link/.test(riquadro) && /Annulla l'invito/.test(riquadro) && !(await F.pagina.$('[data-invita]')), riquadro.replace(/\s+/g, ' '));
    registro.controlla('dice cosa fare se scade: «… tocca «Crea l\'invito» per farne uno nuovo.» (prova, rilievo 75; 0.73.0)',
      /Se scade prima di essere usato, .*«Crea l'invito» per farne uno nuovo\./.test(riquadro), riquadro.replace(/\s+/g, ' '));
    // Designer 21/12/2026: «Copia il messaggio» è l'azione principale, primario pieno; gli altri due restano secondari.
    const forme = await F.pagina.evaluate(() => [...document.querySelectorAll('.g-invito .g-comandi .btn')].map(b => ({ t: b.textContent.trim(), primario: b.classList.contains('btn-primario'), fondo: getComputedStyle(b).backgroundColor })));
    registro.controlla('«Copia il messaggio» primario pieno, «Copia il link» e «Annulla l\'invito» secondari', forme.length === 3 && forme[0].t === 'Copia il messaggio' && forme[0].primario && !forme[1].primario && !forme[2].primario && forme[0].fondo !== forme[1].fondo, JSON.stringify(forme));
    const inviti = await testo(F.pagina, '#g-inviti');
    registro.controlla('«Inviti aperti (1)»: Mario Rossi, scade alle …', /Inviti aperti \(1\)/.test(inviti) && /Mario Rossi/.test(inviti) && /scade alle \d\d:\d\d/.test(inviti), inviti.replace(/\s+/g, ' '));
    // Tavola per il Designer (solo con SCHERMATE): il riquadro dell'invito col messaggio da mandare.
    await require('./tavole-0770').scatta(F.pagina, 'RitocchiInvitoMessaggio', { sel: '.g-invito', blocco: 'end' });
    const link = await F.pagina.evaluate(async () => {
      const i = await import('./core/invito.js');
      const id = document.querySelector('.g-invito').dataset.invito;
      return i.linkInvito(i.segretoDi(id), 'Mario Rossi');
    });
    const segreto = new URLSearchParams(link.split('?').pop()).get('i');
    const qr = await leggiQrDalloSchermo(F.pagina, '.g-invito [data-qr-invito]');
    const spazio = await F.pagina.$eval('.g-invito', e => Math.round(e.getBoundingClientRect().width));
    registro.controlla(`QR letto dai pixel = il link (${qr.testo.length} caratteri, versione ${qr.versione}, livello ${qr.livello})`, qr.testo === link, qr.testo.slice(0, 40));
    // Regola del Designer dopo la misura: almeno 4 px CSS a modulo al telefono.
    registro.controlla(`QR al telefono: ${qr.pxModulo.toFixed(1)} px a modulo (almeno 4), margine ${qr.margineModuli.toFixed(1)} moduli (almeno 4); riquadro largo ${spazio} px`,
      qr.pxModulo >= 4 && qr.margineModuli >= 3.9);
    // Una MISURA, non un controllo: un link con valori inventati delle lunghezze
    // di esercizio (pagina su GitHub Pages, funzioni su azurewebsites.net con la
    // chiave di 56 caratteri, token di 40). Dice che versione avrà il QR vero.
    const misura = await F.pagina.evaluate(async () => {
      const { default: qrcode } = await import('./core/vendor/qrcode.mjs');
      const lungo = `https://esempio-di-prova.github.io/LL-Italia/index.html#/invito?i=${'A'.repeat(43)}&f=https://funzioni-di-prova-0580.azurewebsites.net/api/&n=Mario%20Rossi`;
      const q = qrcode(0, 'L');
      q.addData(lungo);
      q.make();
      return { caratteri: lungo.length, versione: (q.getModuleCount() - 17) / 4, moduli: q.getModuleCount() };
    });
    registro.dice('link di esercizio (valori inventati, lunghezze vere)', `${misura.caratteri} caratteri → versione ${misura.versione}, ${misura.moduli} moduli + 8 di margine = ${(misura.moduli + 8) * 5} px a 5 px a modulo; riquadro a 390 px: ${spazio + 24} px`);
    const pxEsercizio = (spazio + 24) / (misura.moduli + 8);
    registro.controlla(`link di esercizio al telefono 390: ${pxEsercizio.toFixed(1)} px a modulo (almeno 4)`, pxEsercizio >= 4);
    registro.controlla('segreto di 43 caratteri, solo dopo «#»; prima del «#» niente segreto',
      /^[A-Za-z0-9_-]{43}$/.test(segreto || '') && !link.split('#')[0].includes(segreto) && link.split('#')[1].startsWith('/invito?'), link.split('#')[0]);
    const parametriLink = [...new URLSearchParams(link.split('#/invito?')[1]).keys()];
    registro.controlla('nel link l\'indirizzo delle funzioni; niente chiave delle funzioni né codice di accesso (0.66.0); niente URL né token del flow',
      link.includes(new URL(segn.endpointElenco).host) && parametriLink.join(',') === 'i,f,n' && !link.includes(TOKEN) && !link.includes('api-version') && !link.includes('flow-finto') && !link.includes('SEGRETO-DEL-FLOW') && !link.includes('TOKEN-FLOW-FINTO'), `${link.length} caratteri`);
    // Copia il link: riuscita e non riuscita (la clipboard la decide la prova).
    await F.pagina.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('negata')); });
    await F.pagina.click('[data-copia-invito]');
    registro.controlla('copia non riuscita: «Copia non riuscita: fai inquadrare il QR.»', /Copia non riuscita: fai inquadrare il QR\./.test(await testo(F.pagina, '.g-invito .g-esito-riga')), await testo(F.pagina, '.g-invito .g-esito-riga'));
    await F.pagina.evaluate(() => { window.copiato = ''; navigator.clipboard.writeText = t => { window.copiato = t; return Promise.resolve(); }; });
    await F.pagina.click('[data-copia-invito]');
    const copia = await F.pagina.evaluate(() => ({ testo: document.querySelector('[data-copia-invito]').textContent, copiato: window.copiato }));
    registro.controlla('copia riuscita: «✓ Copiato», e negli appunti c\'è il link', copia.testo === '✓ Copiato' && copia.copiato === link, copia.testo);
    // 0.73.0 (n. 69): il messaggio pronto, col nome, l'ora di scadenza e il link; «Copia il messaggio» → «✓ Copiato».
    await F.pagina.click('[data-copia-messaggio]');
    const msg = await F.pagina.evaluate(() => ({ bottone: document.querySelector('[data-copia-messaggio]').textContent, copiato: window.copiato, visto: document.querySelector('#g-messaggio-testo').textContent }));
    registro.controlla('«Messaggio da mandare»: «Mario, ecco l\'invito all\'app LL Italia. Aprilo dal telefono entro le hh:mm di oggi: [link]»; copiato, bottone «✓ Copiato»',
      /^Mario, ecco l'invito all'app LL Italia\. Aprilo dal telefono entro le \d\d:\d\d di oggi: /.test(msg.visto) && msg.visto.endsWith(link) && msg.copiato === msg.visto && msg.bottone === '✓ Copiato', msg.visto.slice(0, 90));
    // La rilettura ogni 10 secondi non ridisegna finché l'invito è aperto.
    await F.pagina.evaluate(() => { document.querySelector('#gestione').dataset.segno = 'prima'; document.querySelector('#g-registro').open = true; });
    await F.pagina.waitForTimeout(12000);
    const intatta = await F.pagina.evaluate(() => ({ segno: document.querySelector('#gestione') && document.querySelector('#gestione').dataset.segno, registro: document.querySelector('#g-registro') && document.querySelector('#g-registro').open }));
    registro.controlla('12 secondi con l\'invito aperto: pagina non ridisegnata, il registro resta aperto', intatta.segno === 'prima' && intatta.registro === true, JSON.stringify(intatta));
    // Un'altra scheda dello stesso dispositivo: il QR non c'è, lo dice.
    const F2 = await F.contesto.newPage();
    await F2.goto(app.indirizzo + '/index.html#/gestione');
    await F2.waitForSelector('#gestione');
    await F2.click(`[data-apri="${mario.id}"] summary`);
    await F2.waitForSelector('.g-invito');
    // 0.73.0 (n. 22): al posto del QR «Invito creato alle hh:mm · scade alle hh:mm» e «Crea un nuovo invito»; il link non si recupera.
    const creatoAltra = await F2.$eval('#g-invito-creato', e => e.innerText).catch(() => '');
    registro.controlla('altra scheda: niente QR né messaggio, «Invito creato alle hh:mm · scade alle hh:mm» (15 minuti), «Crea un nuovo invito» e Annulla sì, Copia no',
      !(await F2.$('[data-qr-invito]')) && !(await F2.$('#g-messaggio')) && /^Invito creato alle \d\d:\d\d · scade alle \d\d:\d\d$/.test(creatoAltra)
      && (await F2.$eval('.g-invito [data-invita]', e => e.innerText).catch(() => '')) === 'Crea un nuovo invito'
      && Boolean(await F2.$('.g-invito [data-annulla-invito]')) && !(await F2.$('.g-invito [data-copia-invito]')), creatoAltra);
    await F2.close();
    const tabella = await gestione.elenca('inviti');
    registro.controlla('sul server: 1 invito, chiave = impronta, mai il segreto in chiaro',
      tabella.length === 1 && !JSON.stringify(tabella).includes(segreto), JSON.stringify(tabella.map(r => Object.keys(r))));

    // --- 2 Il dispositivo invitato ------------------------------------------------
    registro.titolo('2 N apre il link e si registra a nome di Mario Rossi');
    const N = segui(await nuovo(browser));
    await apriLink(N, link);
    const pagN = await testo(N.pagina, '#invito');
    const proposto = await N.pagina.$eval('#invito-nome', e => e.value);
    // Il tipo lo dice il browser (Chromium di collaudo: «PC»).
    const tipoN = await N.pagina.evaluate(async () => (await import('./core/accesso.js')).tipoDispositivo());
    registro.controlla(`«Registra questo dispositivo», «Invito per Mario Rossi», nome già proposto «${proposto}»`, /Registra questo dispositivo/.test(pagN) && /Invito per Mario Rossi/.test(pagN)
      && proposto === `${tipoN === 'pc' ? 'PC' : 'Telefono'} di Mario Rossi`, pagN.replace(/\s+/g, ' '));
    registro.controlla('indirizzo ripulito: niente parametri nella barra', await N.pagina.evaluate(() => location.hash) === '#/invito', await N.pagina.evaluate(() => location.hash.slice(0, 20)));
    await N.pagina.fill('#invito-nome', 'Ab');
    registro.controlla('«Registra» spento sotto i 3 caratteri', await N.pagina.$eval('#invito-registra', b => b.disabled));
    await N.pagina.fill('#invito-nome', 'Telefono di Mario');
    await registra(N);
    registro.controlla('«Fatto: questo dispositivo è di Mario Rossi.»', /Fatto: questo dispositivo è di Mario Rossi\./.test(await testo(N.pagina, '#reg-fatto')), await testo(N.pagina, '#registrazione'));
    const statoN = await N.pagina.evaluate(async () => (await import('./core/accesso.js')).statoAccesso());
    registro.controlla('N registrato, persona Mario Rossi, nome «Telefono di Mario»', statoN.registrato === true && statoN.persona.firma === 'Mario Rossi' && statoN.dispositivo.nome === 'Telefono di Mario', JSON.stringify({ r: statoN.registrato, p: statoN.persona && statoN.persona.firma }));
    const tN = await tessere(N.pagina, app);
    registro.controlla('home di N: Bolle, Foto e Magazzino (i moduli di Mario Rossi; Magazzino a tutte le persone, «Tutti tutto»)', tN.length === 3 && tN.includes('#/bolle') && tN.includes('#/foto') && tN.includes('#/magazzino'), tN.join(' '));
    const segnN = await N.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni') || '{}'));
    const rotte = require('fs').readFileSync(path.join(base, 'src', 'index.js'), 'utf8');
    registro.controlla('N: salvati l\'indirizzo dell\'elenco del link e quello delle segnalazioni ricavato, sulla rotta «segnalazioni» delle funzioni',
      // (l'app normalizza la query: si confrontano server e percorso)
      new URL(segnN.endpointElenco).host === new URL(segn.endpointElenco).host && new URL(segnN.endpointElenco).pathname === '/segnalazioni-elenco'
      && new URL(segnN.endpoint).host === new URL(segn.endpointElenco).host && new URL(segnN.endpoint).pathname === '/segnalazioni' && segnN.token === TOKEN && /route: 'segnalazioni',/.test(rotte), JSON.stringify({ e: segnN.endpoint, l: segnN.endpointElenco, atteso: segn.endpointElenco, t: segnN.token === TOKEN }));
    const bolleN = await N.pagina.evaluate(async () => (await import('./core/ponte.js')).destinazione('bolle', {}));
    registro.controlla('le bolle di N partono dal ponte delle funzioni, senza URL del flow', bolleN && bolleN.via === 'ponte' && /\/bolle(\?|$)/.test(new URL(bolleN.indirizzo).pathname + new URL(bolleN.indirizzo).search.slice(0, 1)), JSON.stringify(bolleN && bolleN.via));
    const nelleUrl = N.indirizzi.filter(u => u.includes(segreto) || u.includes(encodeURIComponent(segreto)));
    const accettaConSegreto = N.corpi.filter(c => c.includes('"azione":"accetta"') && c.includes(segreto)).length;
    registro.controlla(`segreto mai in un indirizzo chiesto da N (${N.indirizzi.length} richieste); nel corpo di 1 accetta`,
      nelleUrl.length === 0 && accettaConSegreto === 1, nelleUrl.join(' '));
    registro.controlla('N: nessun parametro dell\'invito rimasto in memoria della scheda', await N.pagina.evaluate(() => sessionStorage.getItem('llitalia.invitoRicevuto')) === null);
    // 0.66.0: il riscatto va alla funzione senza chiave, senza codice; chiave e
    // codice arrivano dalla risposta e solo da lì.
    const rN = riscatti.slice();
    const primaAccesso = N.indirizzi.findIndex(u => new URL(u).pathname === '/accesso');
    const alRiscatto = N.indirizzi.findIndex(u => new URL(u).pathname === '/accesso-invito');
    registro.controlla('N: 1 riscatto ad «accesso-invito», senza chiave nell\'indirizzo e senza codice nel corpo; nessuna richiesta ad «accesso» prima',
      rN.length === 1 && rN[0].url === '/accesso-invito' && rN[0].token === undefined && alRiscatto >= 0 && (primaAccesso === -1 || primaAccesso > alRiscatto), JSON.stringify({ rN, primaAccesso, alRiscatto }));
    registro.controlla('N: elenco salvato con la chiave RICEVUTA dal server (code=…) e il codice ricevuto',
      new URL(segnN.endpointElenco).searchParams.get('code') === collegamento.chiave && new URL(segnN.endpoint).searchParams.get('code') === collegamento.chiave && segnN.token === TOKEN,
      `${new URL(segnN.endpointElenco).search}`);

    // --- 3 Il gestionale se ne accorge da solo ------------------------------------
    registro.titolo('3 F: il riquadro sparisce, «✓ Registrato» accanto al dispositivo nuovo');
    await F.pagina.waitForSelector('#g-registrato', { timeout: 20000 }).catch(() => null);
    const registrato = await testo(F.pagina, `.g-persona[data-persona="${mario.id}"] .g-dispositivo`);
    registro.controlla('«✓ Registrato» accanto a «Telefono di Mario»; riquadro dell\'invito sparito; «Invita» tornato',
      /Telefono di Mario/.test(registrato) && /Registrato/.test(registrato) && !(await F.pagina.$('.g-invito')) && Boolean(await F.pagina.$(`[data-invita="${mario.id}"]`)), registrato.replace(/\s+/g, ' '));
    registro.controlla('«Inviti aperti» sparito', !(await F.pagina.$('#g-inviti')));
    await F.pagina.waitForTimeout(3500);
    registro.controlla('dopo 3 secondi «Registrato» sparisce', !(await F.pagina.$('#g-registrato')));

    // --- 4 Doppio uso -------------------------------------------------------------
    registro.titolo('4 Lo stesso link su un altro dispositivo');
    const N2 = segui(await nuovo(browser));
    await apriLink(N2, link);
    await registra(N2);
    registro.controlla('«L\'invito è già stato usato: chiedine uno nuovo a Francesco.» in giallo',
      (await testo(N2.pagina, '#invito-caso')) === 'L\'invito è già stato usato: chiedine uno nuovo a Francesco.' && /avviso-attenzione/.test(await classi(N2.pagina, '#invito-caso')), await testo(N2.pagina, '#invito-caso'));
    registro.controlla('N2 non registrato', !(await N2.pagina.evaluate(async () => (await import('./core/accesso.js')).registrato())));

    // --- 5 Scaduto, annullato, non valido -----------------------------------------
    registro.titolo('5 Scaduto, annullato, non valido');
    const nuovoInvito = async () => {
      await apriMario();
      await F.pagina.click(`[data-invita="${mario.id}"]`);
      await F.pagina.waitForSelector('.g-invito');
      return F.pagina.evaluate(async () => {
        const i = await import('./core/invito.js');
        const id = document.querySelector('.g-invito').dataset.invito;
        return { id, link: i.linkInvito(i.segretoDi(id), 'Mario Rossi') };
      });
    };
    const scad = await nuovoInvito();
    const riga = await gestione.leggi('inviti', scad.id);
    await gestione.scrivi('inviti', scad.id, { ...riga, Scade: new Date(Date.now() - 1000).toISOString() });
    const N3 = segui(await nuovo(browser));
    await apriLink(N3, scad.link);
    await registra(N3);
    registro.controlla('scaduto: «L\'invito è scaduto: chiedine uno nuovo a Francesco.» in giallo',
      (await testo(N3.pagina, '#invito-caso')) === 'L\'invito è scaduto: chiedine uno nuovo a Francesco.' && /avviso-attenzione/.test(await classi(N3.pagina, '#invito-caso')), await testo(N3.pagina, '#invito-caso'));
    registro.controlla('scaduto: c\'è «Vai alla home»', Boolean(await N3.pagina.$('#vai-home')));

    const ann = await nuovoInvito();
    await F.pagina.click(`#g-inviti [data-annulla-invito="${ann.id}"]`);
    await F.pagina.waitForFunction(() => !document.querySelector('#g-inviti'));
    registro.controlla('annullato da «Inviti aperti» con un tocco: riquadro e riga spariti, «Invita» tornato',
      !(await F.pagina.$('.g-invito')) && Boolean(await F.pagina.$(`[data-invita="${mario.id}"]`)));
    const N4 = segui(await nuovo(browser));
    await apriLink(N4, ann.link);
    await registra(N4);
    registro.controlla('annullato: «L\'invito è stato annullato: chiedine uno nuovo a Francesco.» in giallo',
      (await testo(N4.pagina, '#invito-caso')) === 'L\'invito è stato annullato: chiedine uno nuovo a Francesco.' && /avviso-attenzione/.test(await classi(N4.pagina, '#invito-caso')), await testo(N4.pagina, '#invito-caso'));

    const finto = ann.link.replace(/([?&]i=)[A-Za-z0-9_-]{43}/, (_m, a) => `${a}${'A'.repeat(43)}`);
    const N5 = segui(await nuovo(browser));
    await apriLink(N5, finto);
    await registra(N5);
    const fraseNonValido = 'L\'invito non è valido: fatti mandare di nuovo il link o il QR.';
    registro.controlla('segreto inventato: «L\'invito non è valido…» in rosso (dal server)',
      (await testo(N5.pagina, '#invito-caso')) === fraseNonValido && /avviso-errore/.test(await classi(N5.pagina, '#invito-caso')), await testo(N5.pagina, '#invito-caso'));
    registro.controlla('invito rifiutato: nessuna configurazione salvata sul dispositivo', await N5.pagina.evaluate(() => localStorage.getItem('llitalia.segnalazioni')) === null);
    // Un dispositivo già collegato a un server, con un link verso un altro.
    const O = segui(await nuovo(browser));
    await O.pagina.goto(app.indirizzo + '/index.html');
    await O.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)), segn);
    await apriLink(O, ann.link.replace('&f=http://127.0.0.1:', '&f=http://localhost:'));
    const altroServer = await testo(O.pagina, '#invito-altro-server');
    // C19: la frase del Designer a video, l'indirizzo del server nuovo solo nel title.
    const titoloAltro = await O.pagina.$eval('#invito-altro-server', e => e.getAttribute('title') || '').catch(() => '');
    registro.controlla('collegato a un altro server: la frase del Designer prima di «Registra», l\'indirizzo nuovo solo nel title',
      altroServer === 'Questo dispositivo è collegato a un\'altra app LL Italia: se lo registri, passa a questa.' && /server localhost:\d+/.test(titoloAltro), `${altroServer} · title ${titoloAltro}`);
    await registra(O);
    const dopoO = await O.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni')).endpointElenco);
    registro.controlla('e se l\'invito è rifiutato la configurazione di prima resta', dopoO === segn.endpointElenco, dopoO);
    const N6 = segui(await nuovo(browser));
    const accesoPrima = N6.corpi.length;
    await apriLink(N6, ann.link.replace(/([?&]i=)[A-Za-z0-9_-]{43}/, '$1corto'));
    registro.controlla('link rotto: la stessa frase in rosso, senza chiedere al server',
      (await testo(N6.pagina, '#invito-caso')) === fraseNonValido && /avviso-errore/.test(await classi(N6.pagina, '#invito-caso')) && N6.corpi.length === accesoPrima, await testo(N6.pagina, '#invito-caso'));

    // Persona disattivata dopo l'invito (decisione di Francesco del 07/12/2026):
    // l'invito si annulla da solo e il telefono legge «La persona non è più attiva.».
    const dis = await nuovoInvito();
    const personaMario = { id: mario.id, nome: 'Mario Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] };
    const cambia = attiva => F.pagina.evaluate(async p => (await (await import('./core/accesso.js')).chiamaAccesso('persona', p)).esito, { ...personaMario, attiva });
    const spenta = await cambia(false);
    const apertiDis = await F.pagina.evaluate(async () => (await (await import('./core/accesso.js')).chiamaAccesso('elenco')).inviti.map(i => i.id));
    registro.controlla('persona disattivata: il suo invito non è più fra gli aperti', spenta === 'ok' && !apertiDis.includes(dis.id), `${spenta} ${apertiDis.length}`);
    const N8 = segui(await nuovo(browser));
    await apriLink(N8, dis.link);
    await registra(N8);
    registro.controlla('persona disattivata: «La persona non è più attiva: chiedi a Francesco.» in giallo, con «Vai alla home»',
      (await testo(N8.pagina, '#invito-caso')) === 'La persona non è più attiva: chiedi a Francesco.' && /avviso-attenzione/.test(await classi(N8.pagina, '#invito-caso')) && Boolean(await N8.pagina.$('#vai-home')),
      await testo(N8.pagina, '#invito-caso'));
    registro.controlla('persona disattivata: N8 non registrato', !(await N8.pagina.evaluate(async () => (await import('./core/accesso.js')).registrato())));
    registro.controlla('persona riattivata per i passi dopo', (await cambia(true)) === 'ok');

    // --- 9 Link di un'app di prima (0.66.0) -------------------------------------------
    registro.titolo('9 Un link con chiave e codice (app di prima): si ignorano, valgono quelli del server');
    const vecchioFormato = await nuovoInvito();
    const linkVecchio = `${vecchioFormato.link}&q=code=CHIAVE-DEL-LINK-VECCHIO&t=CODICE-DEL-LINK-VECCHIO`;
    const N9 = segui(await nuovo(browser));
    await apriLink(N9, linkVecchio);
    await registra(N9);
    const segnN9 = await N9.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni') || '{}'));
    registro.controlla('N9 registrato; salvati la chiave e il codice del server, non quelli del link',
      /Fatto/.test(await testo(N9.pagina, '#reg-fatto')) && new URL(segnN9.endpointElenco).searchParams.get('code') === collegamento.chiave && segnN9.token === TOKEN
      && !JSON.stringify(segnN9).includes('DEL-LINK-VECCHIO'), JSON.stringify({ code: segnN9.endpointElenco && new URL(segnN9.endpointElenco).search, t: segnN9.token === TOKEN }));

    // --- 10 Funzioni senza la chiave nelle impostazioni (0.66.0) ----------------------
    registro.titolo('10 Funzioni senza la chiave da consegnare: l\'invito non si consuma');
    const senzaChiave = await nuovoInvito();
    collegamento.chiave = '';
    const N10 = segui(await nuovo(browser));
    await apriLink(N10, senzaChiave.link);
    await registra(N10);
    const err10 = await testo(N10.pagina, '#invito-errore');
    registro.controlla('«Non registrato. Il servizio non è ancora pronto: avvisa Francesco.» sotto «Registra»',
      err10 === 'Non registrato. Il servizio non è ancora pronto: avvisa Francesco.' && Boolean(await N10.pagina.$('#invito-registra')), err10);
    // La frase di «troppe richieste», con lo stesso componente della pagina.
    const troppe = await N10.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const d = document.createElement('div');
      const e = new Error('troppi_tentativi');
      e.caso = 'troppi_tentativi';
      e.stato = 429;
      d.innerHTML = a.avvisoBreve('Non registrato. ', e);
      return d.innerText;
    });
    registro.controlla('«Non registrato. Troppe richieste in questo momento: riprova fra un minuto.»',
      troppe === 'Non registrato. Troppe richieste in questo momento: riprova fra un minuto.', troppe);
    registro.controlla('N10 non registrato, nessuna configurazione salvata, invito ancora aperto',
      !(await N10.pagina.evaluate(async () => (await import('./core/accesso.js')).registrato())) && await N10.pagina.evaluate(() => localStorage.getItem('llitalia.segnalazioni')) === null
      && (await gestione.leggi('inviti-usati', senzaChiave.id)) === null);
    collegamento.chiave = 'chiave-funzioni-collaudo-0660';
    await N10.pagina.click('#invito-registra');
    await N10.pagina.waitForSelector('#reg-fatto, #invito-caso', { timeout: 15000 });
    registro.controlla('configurata la chiave, lo stesso invito registra N10', /Fatto/.test(await testo(N10.pagina, '#reg-fatto')), await testo(N10.pagina, '#vista'));

    // --- 11 Collegamento consegnato ma rifiutato (rilettura 0.66.0, punti 3 e 4) ------
    registro.titolo('11 Chiave consegnata che le funzioni rifiutano: lo dice e non salva; riprovando, il collegamento torna');
    const conChiaveRotta = await nuovoInvito();
    collegamento.chiave = CHIAVE_ROTTA;
    const N11 = segui(await nuovo(browser));
    await apriLink(N11, conChiaveRotta.link);
    await registra(N11);
    const err11 = await testo(N11.pagina, '#invito-errore');
    const caso11 = await N11.pagina.$eval('#invito-errore', e => e.dataset.caso).catch(() => '');
    registro.controlla('«Il collegamento non funziona: avvisa Francesco.» sotto «Registra», in rosso',
      err11 === 'Il collegamento non funziona: avvisa Francesco.' && caso11 === 'collegamento_rotto' && /avviso-errore/.test(await classi(N11.pagina, '#invito-errore'))
      && Boolean(await N11.pagina.$('#invito-registra')), `${err11} · ${caso11}`);
    registro.controlla('N11: nessuna configurazione salvata (la chiave rotta non resta sul dispositivo)',
      await N11.pagina.evaluate(() => localStorage.getItem('llitalia.segnalazioni')) === null
      && !(await N11.pagina.evaluate(() => JSON.stringify(localStorage))).includes(CHIAVE_ROTTA_PEZZO));
    registro.controlla('N11 registrato sul server (invito usato da lui)',
      ((await gestione.leggi('inviti-usati', conChiaveRotta.id)) || {}).Dispositivo === await N11.pagina.evaluate(async () => (await (await import('./core/chiave-telefono.js')).chiaveTelefono()).impronta));
    // Francesco rimette la chiave giusta; N11 riprova con lo stesso invito, già
    // usato da lui: il server gli rimanda il collegamento (punto 3).
    collegamento.chiave = 'chiave-funzioni-collaudo-0660';
    await N11.pagina.click('#invito-registra');
    await N11.pagina.waitForSelector('#reg-fatto, #invito-caso', { timeout: 15000 });
    const segnN11 = await N11.pagina.evaluate(() => JSON.parse(localStorage.getItem('llitalia.segnalazioni') || '{}'));
    registro.controlla('riprovando: «Fatto», salvati la chiave giusta e il codice',
      /Fatto/.test(await testo(N11.pagina, '#reg-fatto')) && segnN11.endpointElenco && new URL(segnN11.endpointElenco).searchParams.get('code') === collegamento.chiave && segnN11.token === TOKEN,
      await testo(N11.pagina, '#vista'));

    // --- 6 Già registrato -----------------------------------------------------------
    registro.titolo('6 N, già registrato, apre un invito nuovo');
    const ancora = await nuovoInvito();
    await apriLink(N, ancora.link);
    registro.controlla('«Questo dispositivo è già di Mario Rossi: l\'invito non serve.» in azzurro',
      (await testo(N.pagina, '#invito-caso')) === 'Questo dispositivo è già di Mario Rossi: l\'invito non serve.' && /avviso-info/.test(await classi(N.pagina, '#invito-caso')), await testo(N.pagina, '#invito-caso'));
    const aperti = (await F.pagina.evaluate(async () => (await (await import('./core/accesso.js')).chiamaAccesso('elenco')).inviti)).map(i => i.id);
    registro.controlla('l\'invito resta aperto (non consumato)', aperti.includes(ancora.id), aperti.join(','));

    // Da PC (1536): il QR dell'invito aperto a 12 px a modulo.
    await F.pagina.setViewportSize({ width: 1536, height: 864 });
    await F.pagina.goto(app.indirizzo + '/index.html#/gestione');
    await F.pagina.reload();
    await F.pagina.waitForSelector(`button[data-apri="${mario.id}"]`);
    await F.pagina.click(`button[data-apri="${mario.id}"]`);
    await F.pagina.waitForSelector('.g-invito [data-qr-invito] svg');
    const qrPc = await leggiQrDalloSchermo(F.pagina, '.g-invito [data-qr-invito]');
    const colonna = await F.pagina.$eval('.g-invito', e => Math.round(e.getBoundingClientRect().width));
    // Designer, 12/12/2026 15:57: dal PC 12 px a modulo, margine 4 moduli (48 px).
    registro.controlla(`da PC: QR letto = il link, ${qrPc.pxModulo.toFixed(1)} px a modulo (12), margine ${qrPc.margineModuli.toFixed(1)} moduli (4); riquadro largo ${colonna} px, per la versione ${misura.versione} servono ${(misura.moduli + 8) * 12}`,
      qrPc.testo === ancora.link && qrPc.pxModulo >= 11.9 && qrPc.pxModulo <= 12.1 && qrPc.margineModuli >= 3.9 && colonna + 24 >= (misura.moduli + 8) * 12, `${qrPc.versione}`);
    await F.pagina.setViewportSize({ width: 390, height: 844 });

    // --- 7 Non amministratore; senza rete -------------------------------------------
    registro.titolo('7 Chi non amministra non invita; senza rete la frase di oggi');
    const daN = await N.pagina.evaluate(async id => {
      const a = await import('./core/accesso.js');
      try { return (await a.chiamaAccesso('invita', { persona: id })).esito; } catch (e) { return e.caso; }
    }, mario.id);
    registro.controlla('N (non amministra) chiede un invito: non_amministratore', daN === 'non_amministratore', daN);
    const N7 = segui(await nuovo(browser));
    await apriLink(N7, ancora.link);
    await N7.pagina.context().setOffline(true);
    await registra(N7);
    registro.controlla('senza rete: «Richiesta non partita: serve la connessione. Riprova.» sotto «Registra»',
      (await testo(N7.pagina, '#invito-errore')) === 'Richiesta non partita: serve la connessione. Riprova.' && Boolean(await N7.pagina.$('#invito-registra')), await testo(N7.pagina, '#invito'));
    await N7.pagina.context().setOffline(false);
    await N7.pagina.click('#invito-registra');
    await N7.pagina.waitForSelector('#reg-fatto, #invito-caso', { timeout: 15000 });
    registro.controlla('tornata la rete, lo stesso invito registra N7', /Fatto/.test(await testo(N7.pagina, '#reg-fatto')), await testo(N7.pagina, '#vista'));

    // --- 8 Console ---------------------------------------------------------------------
    // Il registro delle modifiche dice che sono inviti.
    const righeRegistro = await F.pagina.evaluate(async () => {
      const a = await import('./core/accesso.js');
      const g = await import('./core/gestione.js');
      return (await a.chiamaAccesso('registro')).registro.filter(r => r.azione.startsWith('invito')).map(g.rigaRegistro);
    });
    registro.controlla('registro: «Invito creato per Mario Rossi, scade alle …», «Invito per Mario Rossi annullato», «…, registrato con l\'invito di Mario Rossi»',
      righeRegistro.some(r => /Invito creato per Mario Rossi, scade alle \d\d:\d\d$/.test(r)) && righeRegistro.some(r => /Invito per Mario Rossi annullato/.test(r))
      && righeRegistro.some(r => /Telefono di Mario, registrato con l'invito di Mario Rossi/.test(r)), righeRegistro.slice(0, 3).join(' | '));

    registro.titolo('8 Console');
    // Tavola per il Designer (solo con SCHERMATE): Persone, tolto un modulo, «✓ Salvato · Annulla» (dura 5 secondi: si rifà a ogni scatto).
    if (process.env.SCHERMATE) {
      await apriMario();
      const tolto = async () => {
        const c = F.pagina.locator(`.g-persona[data-persona="${mario.id}"] input[data-gruppo="moduli"][data-chiave="foto"]`);
        if (!(await c.isChecked())) { await F.pagina.click('.g-annulla-modulo').catch(() => {}); await F.pagina.waitForTimeout(600); }
        if (await c.isChecked()) await c.uncheck();
        await F.pagina.waitForSelector('.g-annulla-modulo', { timeout: 8000 });
      };
      await require('./tavole-0770').scatta(F.pagina, 'RitocchiPersoneSalvatoAnnulla', { sel: '.g-annulla-modulo', prima: tolto });
    }
    const errori = tutti.flatMap(t => t.errori).filter(e => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
