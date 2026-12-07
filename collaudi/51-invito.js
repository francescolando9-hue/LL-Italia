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
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');
const { leggiQrDalloSchermo } = require('./qr-lettore');

const TOKEN = 'LLI-SEGN-collaudo-0580';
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
    if (r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/accesso')) t.corpi.push(r.postData() || '');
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
      dispositivi: creaTelefoniInMemoria(), persone: creaTabellaInMemoria(), gestione, senzaRegistrazione: creaTabellaInMemoria(),
    });
    const accesso = creaAccesso({ identita, token: TOKEN });
    flow.stato.risposte = async (dati, _n, url) => {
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
    registro.controlla('nella persona aperta c\'è «Invita un dispositivo»', (await testo(F.pagina, `[data-invita="${mario.id}"]`)) === 'Invita un dispositivo');
    registro.controlla('nessun riquadro «Inviti aperti» senza inviti', !(await F.pagina.$('#g-inviti')));
    await F.pagina.click(`[data-invita="${mario.id}"]`);
    await F.pagina.waitForSelector('.g-invito [data-qr-invito] svg');
    const riquadro = await testo(F.pagina, '.g-invito');
    registro.controlla('riquadro «Invito per Mario Rossi», «Scade alle …· si usa una volta», Copia e Annulla; «Invita» sparito',
      /Invito per Mario Rossi/.test(riquadro) && /Scade alle \d\d:\d\d · si usa una volta/.test(riquadro) && /Copia il link/.test(riquadro) && /Annulla l'invito/.test(riquadro) && !(await F.pagina.$('[data-invita]')), riquadro.replace(/\s+/g, ' '));
    const inviti = await testo(F.pagina, '#g-inviti');
    registro.controlla('«Inviti aperti (1)»: Mario Rossi, scade alle …', /Inviti aperti \(1\)/.test(inviti) && /Mario Rossi/.test(inviti) && /scade alle \d\d:\d\d/.test(inviti), inviti.replace(/\s+/g, ' '));
    const link = await F.pagina.evaluate(async () => {
      const i = await import('./core/invito.js');
      const id = document.querySelector('.g-invito').dataset.invito;
      return i.linkInvito(i.segretoDi(id), 'Mario Rossi');
    });
    const segreto = new URLSearchParams(link.split('?').pop()).get('i');
    const qr = await leggiQrDalloSchermo(F.pagina, '.g-invito [data-qr-invito]');
    const spazio = await F.pagina.$eval('.g-invito', e => Math.round(e.getBoundingClientRect().width));
    registro.controlla(`QR letto dai pixel = il link (${qr.testo.length} caratteri, versione ${qr.versione}, livello ${qr.livello})`, qr.testo === link, qr.testo.slice(0, 40));
    registro.controlla(`QR al telefono: ${qr.pxModulo.toFixed(1)} px a modulo (almeno 5), margine ${qr.margineModuli.toFixed(1)} moduli (almeno 4); riquadro largo ${spazio} px`,
      qr.pxModulo >= 5 && qr.margineModuli >= 3.9);
    // Una MISURA, non un controllo: un link con valori inventati delle lunghezze
    // di esercizio (pagina su GitHub Pages, funzioni su azurewebsites.net con la
    // chiave di 56 caratteri, token di 40). Dice che versione avrà il QR vero.
    const misura = await F.pagina.evaluate(async () => {
      const { default: qrcode } = await import('./core/vendor/qrcode.mjs');
      const lungo = `https://esempio-di-prova.github.io/LL-Italia/index.html#/invito?i=${'A'.repeat(43)}&f=https://funzioni-di-prova-0580.azurewebsites.net/api/&q=code=${'k'.repeat(56)}&t=${'t'.repeat(40)}&n=Mario%20Rossi`;
      const q = qrcode(0, 'L');
      q.addData(lungo);
      q.make();
      return { caratteri: lungo.length, versione: (q.getModuleCount() - 17) / 4, moduli: q.getModuleCount() };
    });
    registro.dice('link di esercizio (valori inventati, lunghezze vere)', `${misura.caratteri} caratteri → versione ${misura.versione}, ${misura.moduli} moduli + 8 di margine = ${(misura.moduli + 8) * 5} px a 5 px a modulo; riquadro a 390 px: ${spazio + 24} px`);
    registro.controlla('segreto di 43 caratteri, solo dopo «#»; prima del «#» niente segreto',
      /^[A-Za-z0-9_-]{43}$/.test(segreto || '') && !link.split('#')[0].includes(segreto) && link.split('#')[1].startsWith('/invito?'), link.split('#')[0]);
    registro.controlla('nel link l\'indirizzo delle funzioni e il token; niente URL né token del flow',
      link.includes(new URL(segn.endpointElenco).host) && link.includes(TOKEN) && !link.includes('flow-finto') && !link.includes('SEGRETO-DEL-FLOW') && !link.includes('TOKEN-FLOW-FINTO'), `${link.length} caratteri`);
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
    registro.controlla('home di N: Bolle e Foto (i moduli di Mario Rossi)', tN.length === 2 && tN.includes('#/bolle') && tN.includes('#/foto'), tN.join(' '));
    const bolleN = await N.pagina.evaluate(async () => (await import('./core/ponte.js')).destinazione('bolle', {}));
    registro.controlla('le bolle di N partono dal ponte delle funzioni, senza URL del flow', bolleN && bolleN.via === 'ponte' && /\/bolle(\?|$)/.test(new URL(bolleN.indirizzo).pathname + new URL(bolleN.indirizzo).search.slice(0, 1)), JSON.stringify(bolleN && bolleN.via));
    const nelleUrl = N.indirizzi.filter(u => u.includes(segreto) || u.includes(encodeURIComponent(segreto)));
    const accettaConSegreto = N.corpi.filter(c => c.includes('"azione":"accetta"') && c.includes(segreto)).length;
    registro.controlla(`segreto mai in un indirizzo chiesto da N (${N.indirizzi.length} richieste); nel corpo di 1 accetta`,
      nelleUrl.length === 0 && accettaConSegreto === 1, nelleUrl.join(' '));
    registro.controlla('N: nessun parametro dell\'invito rimasto in memoria della scheda', await N.pagina.evaluate(() => sessionStorage.getItem('llitalia.invitoRicevuto')) === null);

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
    const N6 = segui(await nuovo(browser));
    const accesoPrima = N6.corpi.length;
    await apriLink(N6, ann.link.replace(/([?&]i=)[A-Za-z0-9_-]{43}/, '$1corto'));
    registro.controlla('link rotto: la stessa frase in rosso, senza chiedere al server',
      (await testo(N6.pagina, '#invito-caso')) === fraseNonValido && /avviso-errore/.test(await classi(N6.pagina, '#invito-caso')) && N6.corpi.length === accesoPrima, await testo(N6.pagina, '#invito-caso'));

    // --- 6 Già registrato -----------------------------------------------------------
    registro.titolo('6 N, già registrato, apre un invito nuovo');
    const ancora = await nuovoInvito();
    await apriLink(N, ancora.link);
    registro.controlla('«Questo dispositivo è già di Mario Rossi: l’invito non serve.» in azzurro',
      (await testo(N.pagina, '#invito-caso')) === 'Questo dispositivo è già di Mario Rossi: l’invito non serve.' && /avviso-info/.test(await classi(N.pagina, '#invito-caso')), await testo(N.pagina, '#invito-caso'));
    const aperti = (await F.pagina.evaluate(async () => (await (await import('./core/accesso.js')).chiamaAccesso('elenco')).inviti)).map(i => i.id);
    registro.controlla('l\'invito resta aperto (non consumato)', aperti.includes(ancora.id), aperti.join(','));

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
    registro.titolo('8 Console');
    const errori = tutti.flatMap(t => t.errori).filter(e => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::ERR/.test(e));
    registro.controlla('0 errori in console', errori.length === 0, errori.slice(0, 3).join(' | '));
    for (const t of tutti) await t.contesto.close().catch(() => {});
  },
};
