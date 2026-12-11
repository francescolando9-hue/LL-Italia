// Revisione grafica della 0.49.0 (decisione di Francesco del 03/12/2026:
// proposte 1, 4–13 e 15, più «Tocca a te» rifatto da capo).
//
// Si prova ciò che cambia comportamento o contenuto a video, non l'aspetto:
//  - QR unico: niente più QR nelle impostazioni dei moduli; il QR sta in
//    Impostazioni dell'app; i vecchi indirizzi dei moduli portano a quello unico;
//  - «Dati tecnici»: chiuso col telefono collegato, aperto quando manca
//    l'indirizzo, e lo stato del collegamento si legge in vista;
//  - l'identificativo del telefono in Informazioni (e non più nelle
//    impostazioni), con l'elenco a due colonne;
//  - righe della coda: cantiere in evidenza, niente numero progressivo né peso;
//  - contatori: il rosso solo quando gli errori sono più di zero;
//  - «Tocca a te» con 0, 1 e 5 segnalazioni su 3 cantieri: raggruppate per
//    cantiere col conteggio, ordinate per attesa, l'attesa detta a parole e
//    marcata per livello, senza il numero della segnalazione.
//
// PREVISIONE, scritta prima di girarlo:
//  - impostazioni di Bolle, Foto e Segnalazioni: 0 link verso «/condividi»;
//    Impostazioni dell'app: 1 link «Mostra il codice QR» verso #/condividi-tutto;
//    #/foto/condividi, #/bolle/condividi e #/segnalazioni/condividi finiscono
//    su #/condividi-tutto con il QR disegnato;
//  - Bolle configurata: «Dati tecnici» chiuso, «collegato»; Foto non
//    configurata: aperto, «non collegato»;
//  - Informazioni: identificativo a video, uguale a quello in IndexedDB;
//    Impostazioni dell'app: nessun identificativo;
//  - una bolla inviata: la riga dice il cantiere in grassetto, nessun «n. 1»,
//    nessun «KB»; contatore errori 0 senza «attivo»; una foto rifiutata:
//    contatore errori 1 con «attivo»;
//  - dopo Salva con l'indirizzo, Foto dice «collegato» senza uscire;
//  - Informazioni con il solo id lasciato nel database delle bolle: mostra
//    quello; su un browser senza indexedDB.databases(): «non ancora
//    assegnato» e nessun database llitalia-dispositivo creato;
//  - soglie: 2 giorni normale, 3 e 6 attenzione, 7 ferma; un passo in invio
//    (riapertura di una chiusa da 10 giorni) è «invio», non «ferma»;
//  - «Tocca a te» 0: niente riquadro; 1: «Tocca a te 1», «1 segnalazione in
//    1 cantiere», «da oggi»; 5: «5 segnalazioni in 3 cantieri · 1 ferma da più
//    di una settimana», gruppi MNG (2) → SNZ2.1 (1) → MAR (2), la prima riga
//    di MNG «ferma da 9 giorni» (livello ferma), SNZ2.1 «ferma da 4 giorni»
//    (attenzione), 0 «n.» seguiti da un numero, 0 pulsanti dentro il riquadro.
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const IO = 'Paolo Sanzarello';
const ALTRO = 'Enzo Santovito';

// Data del server, 14 cifre AAAAMMGGHHMMSS, N giorni fa alle 10:00.
function giorniFa(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const due = x => String(x).padStart(2, '0');
  return `${d.getFullYear()}${due(d.getMonth() + 1)}${due(d.getDate())}100000`;
}

let progressivo = 0;
function segnalazione(commessa, unita, titolo, giorni, campi = {}) {
  progressivo += 1;
  return {
    id: progressivo, idSegnalazione: `00000000-0000-4000-8000-${String(progressivo).padStart(12, '0')}`,
    titolo, commessa, ambito: 'Alloggio', piano: '', unita, parteComune: '', testo: titolo,
    apertaDa: ALTRO, apertaIl: giorniFa(giorni), stato: 'Aperta', toccaA: IO,
    ultimoIntervento: giorniFa(giorni), ultimoOperatore: ALTRO, ultimaNota: '',
    chiusaDa: '', chiusaIl: '', numeroFoto: 0, ...campi,
  };
}

// Telefono senza rete per l'app (`navigator.onLine` falso): la home e il
// modulo mostrano l'elenco salvato e non provano a rileggerlo dal server, che
// in questo collaudo non c'è.
async function telefonoSegnalazioni(browser, app, elenco) {
  const telefono = await nuovoTelefono(browser);
  await telefono.contesto.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => false });
  });
  await telefono.pagina.goto(app.indirizzo + '/index.html');
  await telefono.pagina.evaluate(({ io, elenco }) => {
    localStorage.setItem('llitalia.app', JSON.stringify({ autore: io }));
    localStorage.setItem('llitalia.segnalazioni', JSON.stringify({
      endpoint: 'http://127.0.0.1:9/segnalazioni-ricevitore', endpointElenco: 'http://127.0.0.1:9/segnalazioni-elenco', token: 'PROVA',
    }));
    localStorage.setItem('llitalia.segnalazioni.elenco', JSON.stringify({ lettoIl: Date.now(), segnalazioni: elenco }));
  }, { io: IO, elenco });
  return telefono;
}

async function leggiToccaATe(pagina, selettore = '#tocca-a-te') {
  return pagina.evaluate(sel => {
    const r = document.querySelector(sel);
    if (!r) return null;
    // Righe subito a vista (fuori da «Altre N segnalazioni») e riga delle altre,
    // misurate PRIMA di aprirla; poi si apre, per leggere tutto il resto.
    const fuoriDaAltre = [...r.querySelectorAll('a.segn-riga')].filter(a => !a.closest('.segn-altre'));
    const altre = r.querySelector('.segn-altre > summary');
    const subito = {
      righe: fuoriDaAltre.map(a => ({ urgenza: a.dataset.urgenza, titolo: a.querySelector('.segn-titolo').textContent.trim() })),
      altre: altre ? {
        testo: altre.innerText.replace(/\s+/g, ' ').trim(),
        altezza: Math.round(altre.getBoundingClientRect().height),
        aperta: r.querySelector('.segn-altre').open,
      } : null,
    };
    for (const d of r.querySelectorAll('details')) d.open = true;
    return {
      subito,
      testo: r.innerText.replace(/\s+/g, ' ').trim(),
      // L'elenco unico (P15, 0.62.0) non ha la riga di sintesi del riquadro della Home.
      sintesi: (r.querySelector('.segn-tocca-sintesi') || { textContent: '' }).textContent.trim(),
      gruppi: [...r.querySelectorAll('.segn-tocca-cantiere')].map(g => ({
        commessa: g.dataset.commessa,
        numero: g.querySelector('.segn-tocca-numero').textContent.trim(),
        righe: [...g.querySelectorAll('a.segn-riga')].map(a => ({
          urgenza: a.dataset.urgenza,
          attesa: (a.querySelector('.segn-attesa') || { textContent: '' }).textContent.trim(),
          titolo: a.querySelector('.segn-titolo').textContent.trim(),
          altezza: Math.round(a.getBoundingClientRect().height),
        })),
      })),
      pulsanti: r.querySelectorAll('.btn, button').length,
      sopraTessere: r.getBoundingClientRect().top < (document.querySelector('.griglia-moduli') || { getBoundingClientRect: () => ({ top: Infinity }) }).getBoundingClientRect().top,
    };
  }, selettore);
}

module.exports = {
  nome: 'Revisione grafica 0.49.0: QR unico, dati tecnici, Informazioni, coda, «Tocca a te»',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const errori = [];

    // --- QR unico, dati tecnici, Informazioni, coda, contatori ---------------
    const { contesto, pagina, errori: erroriPagina } = await nuovoTelefono(browser);
    await configura(pagina, app.indirizzo, {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
    });

    registro.titolo('Un solo QR, in Impostazioni dell’app');
    for (const rotta of ['#/bolle/impostazioni', '#/foto/impostazioni', '#/segnalazioni/impostazioni']) {
      await pagina.goto(app.indirizzo + '/index.html' + rotta);
      await pagina.waitForSelector('#dati-tecnici');
      const verso = await pagina.$$eval('a[href$="/condividi"], a[href*="condividi"]', a => a.map(x => x.getAttribute('href')));
      registro.controlla(`${rotta}: nessun pulsante verso un QR`, verso.length === 0, verso.join(', '));
    }
    await pagina.goto(app.indirizzo + '/index.html#/impostazioni');
    await pagina.waitForSelector('#autore');
    const qr = await pagina.$$eval('#configura-altro a', a => a.map(x => `${x.id} ${x.getAttribute('href')} «${x.textContent.trim()}»`));
    registro.dice('Impostazioni dell’app', qr);
    registro.controlla('«Configura un altro telefono» con «Mostra il codice QR» verso #/condividi-tutto',
      qr.length === 1 && qr[0] === 'qr-completo #/condividi-tutto «Mostra il codice QR»');
    registro.controlla('e nessun identificativo del telefono qui', (await pagina.$$('#id-dispositivo')).length === 0);
    for (const rotta of ['#/bolle/condividi', '#/foto/condividi', '#/segnalazioni/condividi']) {
      await pagina.goto(app.indirizzo + '/index.html' + rotta);
      await aiuto.attendi(pagina, () => location.hash === '#/condividi-tutto' && Boolean(document.querySelector('#qr svg')),
        `${rotta} → QR unico`, 15000);
      registro.controlla(`${rotta} porta al QR unico, disegnato`, true);
    }

    registro.titolo('Dati tecnici: chiusi col telefono collegato, aperti quando manca l’indirizzo');
    await pagina.goto(app.indirizzo + '/index.html#/bolle/impostazioni');
    await pagina.waitForSelector('#dati-tecnici');
    const bolle = await pagina.evaluate(() => ({
      aperto: document.querySelector('#dati-tecnici').open,
      stato: document.querySelector('#stato-collegamento').className,
      // Non l'altezza: un <details> chiuso nasconde con content-visibility e il
      // riquadro del campo resta misurabile. checkVisibility() lo sa.
      endpointVisibile: document.querySelector('#endpoint').checkVisibility(),
    }));
    registro.dice('Bolle', JSON.stringify(bolle));
    registro.controlla('Bolle configurata: chiuso, «collegato», indirizzo nascosto',
      !bolle.aperto && /\bcollegato\b/.test(bolle.stato) && !/non-collegato/.test(bolle.stato) && !bolle.endpointVisibile);
    await pagina.goto(app.indirizzo + '/index.html#/foto/impostazioni');
    await pagina.waitForSelector('#dati-tecnici');
    const foto = await pagina.evaluate(() => ({
      aperto: document.querySelector('#dati-tecnici').open,
      stato: document.querySelector('#stato-collegamento').className,
    }));
    registro.dice('Foto', JSON.stringify(foto));
    registro.controlla('Foto non configurata: aperto, «non collegato»', foto.aperto && /non-collegato/.test(foto.stato));
    await pagina.fill('#endpoint', flow.endpoint('foto'));
    await pagina.click('#modulo-imp-foto button[type="submit"]');
    await aiuto.attendi(pagina, () => !document.querySelector('#conferma').classList.contains('nascosto'), 'impostazioni salvate', 5000);
    const dopoSalva = await pagina.$eval('#stato-collegamento', e => `${e.className} · ${e.textContent.trim()}`);
    registro.controlla('dopo Salva con l’indirizzo dice «Collegato» senza uscire dalla pagina',
      /\bcollegato\b/.test(dopoSalva) && !/non-collegato/.test(dopoSalva) && /Collegato all/.test(dopoSalva), dopoSalva);
    // Si apre col dito: zona da toccare di almeno 56 px (controllo del Designer).
    const rigaDati = await pagina.$eval('#dati-tecnici > summary', e => Math.round(e.getBoundingClientRect().height));
    registro.controlla('la riga «Dati tecnici» è alta almeno 56 px', rigaDati >= 56, `${rigaDati} px`);

    registro.titolo('Informazioni: l’identificativo del telefono, elenco a due colonne');
    await pagina.goto(app.indirizzo + '/index.html#/informazioni');
    const leggiMostrato = () => aiuto.attendi(pagina, () => {
      const e = document.querySelector('#id-dispositivo');
      return e && e.textContent.trim() ? e.textContent.trim() : false;
    }, 'identificativo a video', 20000);
    // Prima del primo invio l'identificativo non c'è ancora, e una pagina che
    // si apre per guardare non deve crearlo.
    const primaDiInviare = await leggiMostrato();
    const database = await pagina.evaluate(async () => (await indexedDB.databases()).map(d => d.name));
    registro.controlla('prima del primo invio: «non ancora assegnato», e nessun database creato',
      primaDiInviare === 'non ancora assegnato' && !database.includes('llitalia-dispositivo'), `${primaDiInviare} · ${database.join(', ')}`);
    registro.controlla('«Copia identificativo» c’è, spento',
      await pagina.$eval('#copia-dispositivo', b => b.disabled));
    const colonne = await pagina.$eval('.info-elenco', e => getComputedStyle(e).gridTemplateColumns.split(' ').length);
    registro.controlla('l’elenco è a due colonne', colonne === 2, String(colonne));

    registro.titolo('Coda invii: cantiere in evidenza, niente numero progressivo né peso');
    await pagina.goto(app.indirizzo + '/index.html#/bolle');
    await pagina.waitForSelector('#cantiere');
    await pagina.setInputFiles('#input-galleria', [materiale('bolla.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.bolle-anteprima').length === 1, 'anteprima', 60000);
    await pagina.selectOption('#cantiere', 'MAR');
    await pagina.click('#invia');
    await aiuto.attendi(pagina,
      () => document.querySelector('#bolle-contatori .bolle-chip:nth-child(2) .valore').textContent === '1',
      'bolla inviata', 60000);
    await pagina.waitForSelector('#conferma-fatto', { timeout: 5000 }).catch(() => {});
    const c17 = await pagina.evaluate(() => (document.querySelector('#conferma-fatto .conferma-testo') || {}).textContent || '');
    registro.controlla('C17: alla conferma del server «Bolla inviata.» sopra la pagina', c17 === 'Bolla inviata.', c17);
    const riga =await pagina.$eval('#lista-coda .bolle-voce', v => ({
      cantiere: v.querySelector('.coda-cantiere').textContent.trim(),
      peso: getComputedStyle(v.querySelector('.coda-cantiere')).fontWeight,
      sotto: v.querySelector('.coda-sotto').textContent.trim(),
      tutto: v.textContent.replace(/\s+/g, ' ').trim(),
    }));
    registro.dice('riga', JSON.stringify(riga));
    registro.controlla('in evidenza il cantiere', /^MAR\b/.test(riga.cantiere) && Number(riga.peso) >= 600);
    registro.controlla('sotto ora e nome, senza la data (Designer 09/12 01:31: la scheda è «Oggi»)', riga.sotto.includes(IO) && /\d\d:\d\d/.test(riga.sotto) && !/\d{2}\/\d{2}\/\d{4}/.test(riga.sotto), riga.sotto);
    const altroGiorno = await pagina.evaluate(async () => (await import('./core/orario.js')).oraNellaRiga(new Date(2026, 11, 8, 7, 5).getTime(), new Date(2026, 11, 9, 1, 23)));
    registro.controlla('un elemento rimasto da un altro giorno tiene la data', altroGiorno === '08/12/2026 07:05', altroGiorno);
    registro.controlla('niente «n.» col progressivo né il peso', !/n\.\s*\d/.test(riga.tutto) && !/\b\d+\s*(KB|MB)\b/.test(riga.tutto));

    await pagina.goto(app.indirizzo + '/index.html#/informazioni');
    const dopoInvio = await leggiMostrato();
    registro.controlla('dopo il primo invio Informazioni mostra l’identificativo arrivato al flow',
      dopoInvio === flow.stato.ricevuti[0].idDispositivo, dopoInvio);
    registro.controlla('e «Copia identificativo» si accende', !(await pagina.$eval('#copia-dispositivo', b => b.disabled)));
    await pagina.goto(app.indirizzo + '/index.html#/bolle');
    // Dalla 0.62.0 (P5) «· 1 errore» si scrive solo quando c'è: a zero il
    // conto resta nel documento, nascosto e non rosso.
    await pagina.waitForSelector('#bolle-contatori .bolle-chip.errore', { state: 'attached' });
    const erroriZero = await pagina.$eval('#bolle-contatori .bolle-chip.errore', e => ({
      attivo: e.classList.contains('attivo'), colore: getComputedStyle(e.querySelector('.valore')).color,
      visibile: e.getClientRects().length > 0, conti: document.querySelector('#bolle-contatori').innerText.trim(),
    }));
    registro.controlla('conti «1 scattata · 1 inviata · 0 in attesa»; l’errore a 0 non scritto e non rosso',
      !erroriZero.attivo && !erroriZero.visibile && erroriZero.colore !== 'rgb(177, 2, 14)' && !/error/.test(erroriZero.conti) && /^1 scattata\s+1 inviata\s+0 in attesa$/.test(erroriZero.conti),
      JSON.stringify(erroriZero));

    flow.stato.stato = 500;   // il flow rifiuta: le foto restano in errore
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#commessa');
    await pagina.evaluate(e => {
      const dati = JSON.parse(localStorage.getItem('llitalia.foto') || '{}');
      localStorage.setItem('llitalia.foto', JSON.stringify({ ...dati, endpoint: e, token: 'PROVA', conservaUltime: 10, limiteMB: 20 }));
    }, flow.endpoint('foto'));
    await pagina.reload();
    await pagina.waitForSelector('#commessa');
    await pagina.selectOption('#commessa', 'MAR');
    await pagina.setInputFiles('#input-galleria', [materiale('scatto-exif.jpg')]);
    await aiuto.attendi(pagina, () => document.querySelectorAll('.foto-anteprima').length === 1, 'anteprima', 60000);
    await aiuto.scegliFase(pagina);
    await pagina.click('#invia');
    await aiuto.attendi(pagina,
      () => document.querySelector('#foto-contatori .foto-chip.errore .valore').textContent === '1',
      'foto in errore', 60000);
    const erroreUno = await pagina.$eval('#foto-contatori .foto-chip.errore', e => ({
      attivo: e.classList.contains('attivo'), colore: getComputedStyle(e.querySelector('.valore')).color,
    }));
    // Dalla 0.51.0 il testo d'errore è `app-errore-testo` (#B1020E), mai il
    // rosso dei bordi e delle icone (capitolo «App di cantiere», «Colori»).
    registro.controlla('contatore «Errore» a 1: rosso del testo d’errore', erroreUno.attivo && erroreUno.colore === 'rgb(177, 2, 14)', JSON.stringify(erroreUno));
    const rigaFoto = await pagina.$eval('#lista-coda .foto-voce', v => v.textContent.replace(/\s+/g, ' ').trim());
    registro.dice('riga foto', rigaFoto);
    registro.controlla('anche in Foto niente progressivo né peso', !/n\.\s*\d/.test(rigaFoto) && !/\b\d+\s*(KB|MB)\b/.test(rigaFoto));

    // «Ricarica dal server»: dalla 0.62.0 (F6) non è più nella scheda di Foto;
    // in Bolle inviate 56 — anche aperta dopo Foto, col foglio di Foto ancora
    // nel documento.
    const altezzaRicarica = () => pagina.$eval('#ricarica-server', e => Math.round(e.getBoundingClientRect().height));
    registro.controlla('«Ricarica dal server» non è nella scheda «Oggi» di Foto (F6)', !(await pagina.$('#ricarica-server')));
    await pagina.goto(app.indirizzo + '/index.html#/bolle/storico');
    await pagina.waitForSelector('#ricarica-server');
    await aiuto.attendi(pagina, () => Math.round(document.querySelector('#ricarica-server').getBoundingClientRect().height) >= 56,
      'Ricarica alta 56 in Bolle inviate', 10000).catch(() => {});
    const ricaricaBolle = await altezzaRicarica();
    registro.controlla('«Ricarica dal server» in Bolle inviate, aperta dopo Foto: 56 px', ricaricaBolle === 56, `${ricaricaBolle} px`);
    // Il 500 del flow è voluto (le foto devono finire in errore): non è un
    // errore dell'app.
    errori.push(...erroriPagina.filter(m => !/status of 500/.test(m)));
    await contesto.close();

    // --- «Tocca a te» -------------------------------------------------------
    registro.titolo('«Tocca a te» con 0 segnalazioni: niente riquadro');
    const zero = await telefonoSegnalazioni(browser, app, [segnalazione('MNG', '7B', 'Maniglia porta finestra', 1, { toccaA: ALTRO })]);
    await zero.pagina.goto(app.indirizzo + '/index.html#/home');
    await zero.pagina.waitForSelector('.griglia-moduli');
    await zero.pagina.waitForTimeout(500);
    registro.controlla('nessun riquadro in home', (await zero.pagina.$$('#tocca-a-te')).length === 0);
    errori.push(...zero.errori);
    await zero.contesto.close();

    registro.titolo('«Tocca a te» con 1 segnalazione');
    const uno = await telefonoSegnalazioni(browser, app, [segnalazione('MNG', '7B', 'Maniglia porta finestra', 0)]);
    await uno.pagina.goto(app.indirizzo + '/index.html#/home');
    await uno.pagina.waitForSelector('#tocca-a-te');
    const r1 = await leggiToccaATe(uno.pagina);
    registro.dice('riquadro', r1.testo);
    registro.controlla('«Tocca a te · 1», senza il sottotitolo (H2, testo deciso: lo dicono contatore e pillole)',
      /(Che toccano|Tocca) a te · 1/.test(r1.testo) && r1.sintesi === '' && !/segnalazione in 1 cantiere/.test(r1.testo), r1.sintesi);
    registro.controlla('un gruppo MNG con 1, la riga col titolo e «da oggi»',
      r1.gruppi.length === 1 && r1.gruppi[0].commessa === 'MNG' && r1.gruppi[0].numero === '1'
      && r1.gruppi[0].righe[0].titolo === 'Maniglia porta finestra' && r1.gruppi[0].righe[0].attesa === 'da oggi'
      && r1.gruppi[0].righe[0].urgenza === 'normale');
    registro.controlla('e alloggio 7B nella riga', /alloggio 7B/.test(r1.testo));
    registro.controlla('sopra le tessere', r1.sopraTessere);
    // Alternativa A (0.51.0): nessuna ferma, quindi in home c'è solo la riga
    // «Altre», da 56 px, chiusa, col nome del cantiere.
    registro.controlla('in home nessuna riga subito a vista, solo «1 segnalazione, nessuna ferma» chiusa, ≥ 56 px, con MNG',
      r1.subito.righe.length === 0 && r1.subito.altre && /^1 segnalazione, nessuna ferma/.test(r1.subito.altre.testo)
      && /MNG/.test(r1.subito.altre.testo) && !r1.subito.altre.aperta && r1.subito.altre.altezza >= 56, JSON.stringify(r1.subito));
    errori.push(...uno.errori);
    await uno.contesto.close();

    // Decisione di Francesco del 04/12/2026 (19:2x): con solo segnalazioni recenti
    // la riga dice «N segnalazioni, nessuna ferma»; con almeno una ferma resta
    // «Altre N segnalazioni».
    registro.titolo('«Tocca a te» con 4 segnalazioni recenti: «4 segnalazioni, nessuna ferma»');
    const quattro = await telefonoSegnalazioni(browser, app, [segnalazione('MNG', '7B', 'Maniglia porta finestra', 0), segnalazione('SNZ2.1', '2A', 'Rubinetto cucina', 1),
      segnalazione('MAR', '1B', 'Presa salone', 0), segnalazione('MAR', '3C', 'Crepa intonaco bagno', 2)]);
    await quattro.pagina.goto(app.indirizzo + '/index.html#/home');
    await quattro.pagina.waitForSelector('#tocca-a-te');
    const r4 = await leggiToccaATe(quattro.pagina);
    registro.controlla('la riga dice «4 segnalazioni, nessuna ferma», chiusa, senza «Altre»',
      r4.subito.righe.length === 0 && r4.subito.altre && /^4 segnalazioni, nessuna ferma/.test(r4.subito.altre.testo) && !/Altre/.test(r4.subito.altre.testo) && !r4.subito.altre.aperta, JSON.stringify(r4.subito));
    // Terzo controllo del Designer (04/12/2026): la frase non si spezza, le sigle
    // non si spezzano (se non entrano accanto alla frase vanno intere sotto, in
    // app-testo-2), la freccia › resta a destra sulla prima riga.
    // leggiToccaATe apre i <details> per leggerli: la freccia ruota di 90° con
    // una transizione da 0,15 s, e misurarla mentre gira dà una larghezza
    // diversa a ogni esecuzione (il rosso «6 px» a 360 non era fisso). La riga
    // si misura come la vede chi entra in home: chiusa, a transizione finita.
    await quattro.pagina.evaluate(() => { document.querySelector('#tocca-a-te .segn-altre').open = false; });
    for (const larghezza of [390, 360]) {
      await quattro.pagina.setViewportSize({ width: larghezza, height: 800 });
      await quattro.pagina.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {}))));
      const g = await quattro.pagina.evaluate(() => {
        const s = document.querySelector('#tocca-a-te .segn-altre > summary');
        const t = s.querySelector('.segn-altre-titolo');
        const righe = el => new Set([...el.getClientRects()].map(x => Math.round(x.top))).size;
        const rt = t.getBoundingClientRect();
        const sigle = [...s.querySelectorAll('.segn-sigla')].map(x => {
          const r = x.getBoundingClientRect();
          return { testo: x.textContent.trim(), nowrap: getComputedStyle(x).whiteSpace === 'nowrap', righe: righe(x), sotto: r.top >= rt.bottom - 1, mezzoTop: Math.round(r.top + r.height / 2), colore: getComputedStyle(x).color };
        });
        const prova = document.createElement('span'); prova.style.color = 'var(--app-testo-2)'; document.body.appendChild(prova);
        const testo2 = getComputedStyle(prova).color; prova.remove();
        const rf = s.querySelector('.segn-altre-freccia').getBoundingClientRect();
        const rs = s.getBoundingClientRect();
        const rsig = sigle.length ? s.querySelector('.segn-altre-sigle').getBoundingClientRect() : null;
        return {
          frase: righe(t), fraseNowrap: getComputedStyle(t).whiteSpace === 'nowrap', alt: Math.round(rt.height), sigle, testo2,
          freccia: { centro: Math.round(rf.top + rf.height / 2 - rt.top - rt.height / 2), aDestra: Math.round(rs.right - rf.right), sigleASinistra: rsig ? rsig.right <= rf.left + 1 : true },
          scorre: s.scrollWidth > s.clientWidth + 1, rs: Math.round(rs.width),
          fraseDentro: rt.right <= rs.right,
        };
      });
      registro.dice(`riga a ${larghezza}`, JSON.stringify(g));
      registro.controlla(`a ${larghezza} la frase «N segnalazioni, nessuna ferma» sta su una riga sola`, g.frase === 1 && g.fraseNowrap && g.alt <= 48, JSON.stringify(g));
      registro.controlla(`a ${larghezza} ogni sigla (BOS, CED, DUN1…) sta intera su una riga, in app-testo-2`,
        g.sigle.length === 3 && g.sigle.every(x => x.righe === 1 && x.nowrap && x.colore === g.testo2), JSON.stringify(g.sigle));
      registro.controlla(`a ${larghezza} le sigle stanno accanto alla frase o intere sotto, senza uscire dalla riga`,
        g.sigle.every(x => x.sotto) || g.sigle.every(x => !x.sotto && Math.abs(x.mezzoTop - g.sigle[0].mezzoTop) <= 1), JSON.stringify(g.sigle));
      registro.controlla(`a ${larghezza} la freccia › sta a destra sulla prima riga (centrata sulla riga della frase, a 8–24 px dal bordo destro)`,
        Math.abs(g.freccia.centro) <= 2 && g.freccia.aDestra >= 8 && g.freccia.aDestra <= 24 && g.freccia.sigleASinistra && !g.scorre && g.fraseDentro, JSON.stringify(g.freccia));
    }
    errori.push(...quattro.errori);
    await quattro.contesto.close();

    registro.titolo('«Tocca a te» con 5 segnalazioni su 3 cantieri');
    const elenco = [
      segnalazione('MAR', '2A', 'Rubinetto cucina', 0),
      segnalazione('MNG', '7B', 'Maniglia porta finestra', 1),
      segnalazione('SNZ2.1', '3C', 'Crepa intonaco bagno', 4),
      segnalazione('MNG', '4A', 'Scarico doccia lento', 9),
      segnalazione('MAR', '1B', 'Presa salone', 2),
      segnalazione('MNG', '5C', 'Di un altro', 12, { toccaA: ALTRO }),
      segnalazione('MAR', '6D', 'Già chiusa', 15, { stato: 'Chiusa', chiusaDa: IO, chiusaIl: giorniFa(1) }),
    ];
    const molti = await telefonoSegnalazioni(browser, app, elenco);
    const p = molti.pagina;
    await p.goto(app.indirizzo + '/index.html#/home');
    await p.waitForSelector('#tocca-a-te');
    const r5 = await leggiToccaATe(p);
    registro.dice('riquadro', r5.testo);
    registro.dice('gruppi', r5.gruppi.map(g => `${g.commessa} (${g.numero}): ${g.righe.map(x => `${x.titolo} [${x.urgenza}, ${x.attesa}]`).join('; ')}`));
    registro.controlla('«Che toccano a te · 5» (dalla 0.65.0 il titolo non ripete l\'area)', /(Che toccano|Tocca) a te · 5/.test(r5.testo));
    registro.controlla('H2: nessun sottotitolo «N segnalazioni in N cantieri…» nel riquadro',
      r5.sintesi === '' && !/segnalazioni in 3 cantieri/.test(r5.testo), r5.sintesi);
    // Home, alternativa A (0.51.0): subito le ferme — ambra o rossa — al massimo
    // tre; le altre sotto «Altre N segnalazioni» con le sigle.
    registro.controlla('in home subito a vista le due ferme, nell’ordine: «Scarico doccia lento» (ferma) e «Crepa intonaco bagno» (attenzione)',
      r5.subito.righe.map(x => `${x.titolo}|${x.urgenza}`).join(',') === 'Scarico doccia lento|ferma,Crepa intonaco bagno|attenzione',
      JSON.stringify(r5.subito.righe));
    registro.controlla('e una riga «Altre 3 segnalazioni» da 56 px, chiusa, con le sigle MNG e MAR',
      r5.subito.altre && /Altre 3 segnalazioni/.test(r5.subito.altre.testo) && /MNG/.test(r5.subito.altre.testo) && /MAR/.test(r5.subito.altre.testo)
      && !r5.subito.altre.aperta && r5.subito.altre.altezza >= 56, JSON.stringify(r5.subito.altre));
    registro.controlla('aperta la riga, in home ci sono tutte e cinque le righe (3 normali sotto «Altre»)',
      r5.gruppi.flatMap(g => g.righe).length === 5, String(r5.gruppi.flatMap(g => g.righe).length));
    registro.controlla('né quella di un altro né la chiusa', !/Di un altro|Già chiusa/.test(r5.testo));
    registro.controlla('nessun numero di segnalazione', !/n\.\s*\d/.test(r5.testo));
    registro.controlla('nessun pulsante nel riquadro: il colore pieno resta della barra', r5.pulsanti === 0);
    const basse = r5.gruppi.flatMap(g => g.righe).filter(x => x.altezza < 56);
    registro.controlla('ogni riga è alta almeno 56 px', basse.length === 0, basse.map(x => `${x.titolo} ${x.altezza}`).join(', '));

    registro.titolo('Soglie dell’attesa ai bordi, e un passo in invio');
    const soglie = await p.evaluate(async date => {
      const m = await import('./modules/segnalazioni/index.js');
      const fuori = {};
      for (const [n, data] of Object.entries(date)) fuori[n] = m.urgenzaDi({ apertaIl: data, ultimoIntervento: data }).livello;
      fuori.riapertaInInvio = m.urgenzaDi({ apertaIl: date[10], ultimoIntervento: date[10], inInvio: true }).livello;
      return fuori;
    }, { 2: giorniFa(2), 3: giorniFa(3), 6: giorniFa(6), 7: giorniFa(7), 10: giorniFa(10) });
    registro.dice('livelli', JSON.stringify(soglie));
    registro.controlla('2 giorni normale, 3 e 6 attenzione, 7 ferma',
      soglie[2] === 'normale' && soglie[3] === 'attenzione' && soglie[6] === 'attenzione' && soglie[7] === 'ferma');
    registro.controlla('una riapertura ancora in invio è «invio», non «ferma da 10 giorni»', soglie.riapertaInInvio === 'invio');

    registro.titolo('Lo stesso riquadro nella pagina Segnalazioni, e l’elenco del cantiere senza «n.»');
    await p.goto(app.indirizzo + '/index.html#/segnalazioni');
    await p.waitForSelector('#pc-gruppi');
    // Dalla 0.62.0 (P15) la pagina del telefono è l'elenco unico: «Tocca a te» acceso mostra le stesse righe del riquadro.
    await p.click('#pc-tocca');
    await p.waitForSelector('#pc-tocca[aria-pressed="true"]');
    // Nella pagina del modulo l'elenco resta intero, raggruppato per attesa
    // (era la regola della 0.49.0, ora vale qui e non in home).
    const rm = await leggiToccaATe(p, '.segn-tocca');
    registro.controlla('nel modulo nessuna riga «Altre»: l’elenco è intero', rm.subito.altre === null && rm.subito.righe.length === 5, JSON.stringify(rm.subito));
    registro.controlla('gruppi per attesa: MNG (2), SNZ2.1 (1), MAR (2)',
      rm.gruppi.map(g => `${g.commessa}:${g.numero}`).join(',') === 'MNG:2,SNZ2.1:1,MAR:2');
    registro.controlla('in MNG prima la più ferma: «ferma da 9 giorni», livello ferma',
      rm.gruppi[0].righe[0].titolo === 'Scarico doccia lento' && rm.gruppi[0].righe[0].attesa === 'ferma da 9 giorni'
      && rm.gruppi[0].righe[0].urgenza === 'ferma');
    registro.controlla('SNZ2.1: «ferma da 4 giorni», livello attenzione',
      rm.gruppi[1].righe[0].attesa === 'ferma da 4 giorni' && rm.gruppi[1].righe[0].urgenza === 'attenzione');
    registro.controlla('MAR: «da 2 giorni» poi «da oggi», livello normale',
      rm.gruppi[2].righe.map(x => `${x.attesa}|${x.urgenza}`).join(',') === 'da 2 giorni|normale,da oggi|normale');
    const nelModulo = await p.$$eval('.segn-tocca a.segn-riga', a => a.length);
    registro.controlla('5 righe anche nel modulo', nelModulo === 5, String(nelModulo));
    await p.goto(app.indirizzo + '/index.html#/segnalazioni/cantiere?c=MNG');
    await p.waitForSelector('#pc-gruppi');
    const meta = await p.$$eval('#pc-gruppi .segn-meta', t => t.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    registro.dice('righe di MNG', meta);
    registro.controlla('nessun «n.» nelle righe del cantiere', meta.length >= 3 && meta.every(m => !/n\.\s*\d/.test(m)));
    await p.click('#pc-gruppi a.segn-riga');
    await p.waitForSelector('#segn-titolo-scheda');
    registro.controlla('nella scheda il numero resta', /Segnalazione n\. \d/.test(await p.innerText('.vista')));
    errori.push(...molti.errori);
    await molti.contesto.close();

    registro.titolo('Informazioni: l’identificativo lasciato dalle versioni vecchie');
    const vecchio = await nuovoTelefono(browser);
    await configura(vecchio.pagina, app.indirizzo, {});
    await vecchio.pagina.goto(app.indirizzo + '/index.html#/bolle');
    await vecchio.pagina.waitForSelector('#bolle-contatori');
    const ID_VECCHIO = '99999999-8888-4777-8666-555555555555';
    await vecchio.pagina.evaluate(id => new Promise(risolvi => {
      const richiesta = indexedDB.open('llitalia-bolle');
      richiesta.onsuccess = () => {
        const db = richiesta.result;
        const tx = db.transaction('contatore', 'readwrite');
        tx.objectStore('contatore').put({ chiave: 'idDispositivo', valore: id });
        tx.oncomplete = () => { db.close(); risolvi(); };
      };
    }), ID_VECCHIO);
    await vecchio.pagina.evaluate(() => new Promise(r => { const c = indexedDB.deleteDatabase('llitalia-dispositivo'); c.onsuccess = c.onerror = c.onblocked = () => r(); }));
    await vecchio.pagina.goto(app.indirizzo + '/index.html#/informazioni');
    const ereditato = await aiuto.attendi(vecchio.pagina, () => {
      const e = document.querySelector('#id-dispositivo');
      return e && e.textContent.trim() ? e.textContent.trim() : false;
    }, 'identificativo a video', 20000);
    registro.controlla('mostra l’identificativo lasciato nel database delle bolle', ereditato === ID_VECCHIO, ereditato);
    errori.push(...vecchio.errori);
    await vecchio.contesto.close();

    registro.titolo('Informazioni su un browser senza indexedDB.databases(): niente scritto');
    const senza = await nuovoTelefono(browser);
    await senza.contesto.addInitScript(() => {
      const originale = IDBFactory.prototype.databases;
      window.__elencaDatabase = () => originale.call(indexedDB);
      delete IDBFactory.prototype.databases;
    });
    await configura(senza.pagina, app.indirizzo, {});
    await senza.pagina.goto(app.indirizzo + '/index.html#/informazioni');
    const nessuno = await aiuto.attendi(senza.pagina, () => {
      const e = document.querySelector('#id-dispositivo');
      return e && e.textContent.trim() ? e.textContent.trim() : false;
    }, 'identificativo a video', 20000);
    const nomi = await senza.pagina.evaluate(async () => ({
      tolta: typeof indexedDB.databases,
      nomi: (await window.__elencaDatabase()).map(d => d.name),
    }));
    registro.dice('database', JSON.stringify(nomi));
    registro.controlla('«non ancora assegnato», databases() davvero assente, e nessun llitalia-dispositivo creato',
      nessuno === 'non ancora assegnato' && nomi.tolta === 'undefined' && !nomi.nomi.includes('llitalia-dispositivo'), nessuno);
    errori.push(...senza.errori);
    await senza.contesto.close();

    registro.controlla('nessun errore in console', errori.length === 0, errori.join(' | '));
  },
};
