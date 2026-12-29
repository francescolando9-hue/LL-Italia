// Collaudo 151 — A memoria piena le code non si bloccano e non bruciano numeri (29/12/2026). DATI INVENTATI.
//
// Due casi diversi, misurati prima di correggere:
//   «blocco»  una foto non sta nella quota, le altre sì. Se si è scritto senza chiedere lo spazio, il browser dopo il
//             rifiuto respinge ogni scrittura: Invia non manda più niente, e non lo dice;
//   «stretta» resta meno di una foto. Passare in coda riscrive la foto, quindi vuole posto per una copia: i numeri si
//             prendevano prima, e ogni tocco su Invia ne bruciava altri (un buco = «foto persa» per l'ufficio).
//
// PREVISIONE, scritta prima di girarlo sul codice di e2365b8:
//   1  Foto, blocco: dopo il rifiuto Invia manda le due pronte, coi numeri 1 e 2, una volta sola (rosso);
//   2  Bolle, blocco: lo stesso (rosso);
//   3  Segnalazioni, blocco: rifiutata quella con le foto pesanti, tolte le foto parte (rosso);
//   4  Foto e Bolle, stretta: due tocchi su Invia non consumano numeri (rosso); liberato lo spazio partono da 1 (rosso);
//   5  Foto e Bolle, correzione senza posto: nessun numero preso e nessuna copia rimasta fra le pronte (rosso);
//   6  una bolla di tre pagine passa intera anche con posto per una copia sola (verde anche prima: non si deve perdere);
//      e se la seconda di due foto non passa, la prima parte e l'altra resta pronta senza numero (rosso);
//   7  più foto non entrate: il messaggio dice quante; in Foto quella leggera dopo la pesante entra (rosso);
//      con una sola il testo è quello di prima (verde anche prima);
//   8  un browser che non risponde sullo spazio non ferma le scritture (verde anche prima: lì non si chiede);
//   9  (Designer, 29/12/2026 09:23; rosso su 2c22b8a) quando Invia non manda niente, o ne manda una parte, si dice nel
//      riquadro di avviso di Foto e Bolle, coi numeri; e quando a fermarsi è il motore, con la foto già in coda, lo dicono
//      Foto, Bolle e Segnalazioni. Liberato lo spazio parte tutto, una volta sola, e la frase non c'è più.
//
// Come si arriva alla memoria piena: `Storage.overrideQuotaForOrigin`. Il browser tiene per mezzo minuto lo spazio
// che sapeva, quindi dopo il cambio di quota si aspettano 32 secondi, una volta per tutti i telefoni. **Trappola:** dopo
// l'attesa il collaudo non chiama `estimate()`, perché nasconderebbe il blocco.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { nuovoTelefono, configura, materiale, MATERIALE } = require('./aiuto');
const { statoRegistrato } = require('./persona-registrata');

const KB = 1024;
const dorme = ms => new Promise(r => setTimeout(r, ms));
const ANTEPRIMA = { foto: '.foto-anteprima', bolle: '.bolle-anteprima' };
const PIENA_FOTO = 'Memoria del telefono piena: la foto NON è stata salvata. Manda quelle in attesa, poi libera spazio (foto e video della galleria) e riprova.';
const PIENA_BOLLA = PIENA_FOTO.replace('la foto', 'la bolla');

// Le parole del Designer (29/12/2026 09:23). Con una foto sola che non parte la sua frase è al plurale: il singolare è
// ricavato da quella di una parte, «1 è salva ma non parte».
const SPAZIO = 'Libera spazio (foto e video della galleria) e riprova.';
const FERME = `Memoria del telefono piena: le foto sono salve ma non partono. ${SPAZIO}`;
const FERMA = `Memoria del telefono piena: la foto è salva ma non parte. ${SPAZIO}`;
const FERMA_SEGNALAZIONE = `Memoria del telefono piena: la segnalazione è salva ma non parte. ${SPAZIO}`;

module.exports = {
  nome: 'A memoria piena le code non si bloccano e non bruciano numeri',

  async esegui({ browser, app, flow, registro, aiuto }) {
    // Il ricevente: riconosce un invio già accettato, come quello vero.
    const accettati = new Map();
    flow.stato.risposte = (dati, _n, url) => {
      if (url.startsWith('/accesso')) return { stato: 503, corpo: {} };
      if (/elenco/.test(url)) return { stato: 200, corpo: { segnalazioni: [], interventi: [] } };
      if (accettati.has(dati.idClient)) return { stato: 200, corpo: { esito: 'gia_presente' } };
      accettati.set(dati.idClient, dati);
      return { stato: 200, corpo: { esito: 'ok' } };
    };
    // Gli invii di un telefono: ognuno firma con una nota o un cantiere suo, quindi si contano da un punto in poi.
    const arrivati = da => flow.stato.ricevuti.slice(da).filter(r => r && r.idClient);

    const pesante = path.join(MATERIALE, '151-pesante.jpg');
    fs.writeFileSync(pesante, Buffer.concat([fs.readFileSync(materiale('scatto-exif.jpg')), crypto.randomBytes(4 * 1024 * KB)]));
    const scatti = [materiale('scatto-exif.jpg'), materiale('scatto-exif-mm.jpg')];
    const bolle = [materiale('bolla.jpg'), materiale('bolla2.jpg')];

    const apri = async (pagina, modulo) => {
      await pagina.goto(`${app.indirizzo}/index.html#/${modulo}`);
      await pagina.waitForSelector(modulo === 'foto' ? '#commessa' : '#cantiere');
      await aiuto.attendiMarcatore(pagina, () => true, `menù di ${modulo}`);
    };
    const telefono = async modulo => {
      const t = await nuovoTelefono(browser, { timezoneId: 'Europe/Rome' });
      await configura(t.pagina, app.indirizzo, {
        foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 20, limiteMB: 25 },
        bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      });
      await aiuto.attendiInstallazione(t.pagina);
      if (modulo === 'segnalazioni') {
        await t.pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)),
          { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: 'PROVA' });
      } else await apri(t.pagina, modulo);
      t.modulo = modulo;
      t.cdp = await t.contesto.newCDPSession(t.pagina);
      return t;
    };
    const quota = async (t, inPiu) => {
      const occupati = await t.pagina.evaluate(async () => (await navigator.storage.estimate()).usage);
      await t.cdp.send('Storage.overrideQuotaForOrigin', { origin: app.indirizzo, quotaSize: Math.round(occupati + inPiu * KB) });
    };
    const libera = t => t.cdp.send('Storage.overrideQuotaForOrigin', { origin: app.indirizzo });

    const messaggio = pagina => pagina.$eval('#avviso-foto', e => e.textContent.replace(/\s+/g, ' ').trim());
    const scegli = async (t, file, pronte) => {
      await t.pagina.setInputFiles('#input-galleria', file);
      await aiuto.attendi(t.pagina, ({ sel, n }) => document.querySelectorAll(sel).length === n
        && !/Preparazione|Elaborazione/.test(document.querySelector('#avviso-foto').textContent), `${pronte} pronte`, 40000,
      { sel: ANTEPRIMA[t.modulo], n: pronte }).catch(() => false);
      await dorme(300);
    };
    const coda = t => t.pagina.evaluate(async m => {
      const c = await import(`./modules/${m}/coda.js`);
      const righe = await c.elenca();
      return {
        stati: righe.map(r => r.stato), numeri: righe.map(r => r.progressivo ?? null),
        contatore: c.progressivoRaggiunto ? await c.progressivoRaggiunto() : null,
      };
    }, t.modulo);
    // Invia come lo preme l'operatore. Non aspetta l'arrivo: a memoria piena può non arrivare niente.
    const invia = async (t, scelta = 'separate') => {
      if (t.modulo === 'foto') {
        await t.pagina.selectOption('#commessa', 'MAR');
        await aiuto.attendiMarcatore(t.pagina, m => m.startsWith('MAR|'), 'menù di MAR');
        await t.pagina.selectOption('#fase', 'Cantiere');
      } else {
        await t.pagina.selectOption('#cantiere', 'MAR');
        if (await t.pagina.$(`[data-scelta="${scelta}"]`)) await t.pagina.click(`[data-scelta="${scelta}"]`);
      }
      await aiuto.attendi(t.pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso', 5000).catch(() => false);
      if (await t.pagina.$eval('#invia', b => b.disabled)) return false;
      await t.pagina.click('#invia');
      return true;
    };
    const attendiArrivi = async (da, n) => {
      for (let i = 0; i < 30 && arrivati(da).length < n; i += 1) await dorme(300);
      await dorme(1500);
      return arrivati(da);
    };
    const una = (arrivi, n) => arrivi.length === n && new Set(arrivi.map(r => r.idClient)).size === n;
    // Righe della coda scritte dalle funzioni dell'app, con foto finte del peso chiesto (KB).
    const semina = (t, stato, quante, pesi = [500, 500, 500]) => t.pagina.evaluate(async ({ m, stato: s, quante: q, pesi: p }) => {
      const c = await import(`./modules/${m}/coda.js`);
      for (let i = 0; i < q; i += 1) {
        const a = new Uint8Array(p[i] * 1024);
        for (let k = 0; k < a.length; k += 65536) crypto.getRandomValues(a.subarray(k, Math.min(a.length, k + 65536)));
        const blob = new Blob([a], { type: 'image/jpeg' });
        const r = m === 'foto'
          ? await c.aggiungiBozza(blob, null, `finta${i}.jpg`, 'ARCHIVIO', { dataScatto: '2026-12-01T09:30:00+01:00' })
          : await c.aggiungiBozza(blob, `finta${i}.jpg`, null, `impronta${i}`);
        if (s === 'inviata') {
          await c.aggiorna(Object.assign(r, {
            stato: s, commessa: 'MAR', cantiere: 'MAR', fase: 'Cantiere', autore: 'Operaio Uno', inviatoIl: Date.now(),
            idBolla: 'bolla-finta', pagina: i + 1, pagine: q,
          }));
        }
        await new Promise(ok => setTimeout(ok, 5));
      }
    }, { m: t.modulo, stato, quante, pesi });

    const nuova = async (s, titolo, foto) => {
      await statoRegistrato(s, 'Operaio Uno', { ruoli: ['apre', 'riceve'], moduli: ['segnalazioni'] });
      await s.goto(`${app.indirizzo}/index.html#/segnalazioni/nuova`);
      await s.waitForSelector('#commessa');
      await s.selectOption('#commessa', 'MNG');
      await s.check('input[name="ambito"][value="Alloggio"]');
      await s.waitForSelector('#unita');
      await s.selectOption('#unita', '7B');
      await s.fill('#titolo', titolo);
      await s.fill('#testo', 'Testo di prova');
      await s.setInputFiles('#galleria', foto);
      await aiuto.attendi(s, n => document.querySelectorAll('#anteprime img').length === n, 'anteprime', 60000, foto.length);
      await aiuto.attendi(s, () => !document.querySelector('#invia-segnalazione').disabled, 'Invia acceso', 5000);
    };
    const avvisoMemoria = pagina => pagina.$$eval('#memoria-invio', x => x.map(e => e.textContent.replace(/\s+/g, ' ').trim()).join(' ‖ '));

    registro.titolo('Si preparano i telefoni e si restringe la quota');
    const blocco = { foto: await telefono('foto'), bolle: await telefono('bolle'), segnalazioni: await telefono('segnalazioni') };
    const stretta = { foto: await telefono('foto'), bolle: await telefono('bolle') };
    const correggi = { foto: await telefono('foto'), bolle: await telefono('bolle') };
    const pagine = await telefono('bolle');
    const parte = await telefono('foto');
    // 9: già in coda prima che la memoria finisca. Due foto, una bolla, una segnalazione.
    const ferma = { foto: await telefono('foto'), bolle: await telefono('bolle'), segnalazioni: await telefono('segnalazioni') };
    for (const m of ['foto', 'bolle']) {
      await scegli(stretta[m], m === 'foto' ? scatti : bolle, 2);
      await semina(correggi[m], 'inviata', m === 'foto' ? 1 : 2);
    }
    await semina(pagine, 'bozza', 3);
    await semina(parte, 'bozza', 2, [150, 1200]);
    await parte.pagina.reload();
    await apri(parte.pagina, 'foto');
    await dorme(1500);
    await quota(blocco.foto, 2600);
    await quota(blocco.bolle, 2300);
    await quota(blocco.segnalazioni, 1500);
    for (const m of ['foto', 'bolle']) await quota(stretta[m], 120);
    // Posto per una copia e non per due.
    for (const m of ['foto', 'bolle']) await quota(correggi[m], 700);
    await quota(pagine, 700);
    await quota(parte, 700);
    for (const m of ['foto', 'bolle']) {
      await semina(ferma[m], 'bozza', m === 'foto' ? 2 : 1);
      await ferma[m].pagina.evaluate(async quale => {
        const c = await import(`./modules/${quale}/coda.js`);
        await (quale === 'foto' ? c.confermaBozze('MAR', 'Operaio Uno', '', 'Cantiere') : c.confermaBozze('MAR', 'Operaio Uno', false, 'Cantiere'));
      }, m);
      await quota(ferma[m], 120);
    }
    await nuova(ferma.segnalazioni.pagina, 'Terza di prova', [materiale('bolla.jpg')]);
    await ferma.segnalazioni.contesto.setOffline(true);
    await ferma.segnalazioni.pagina.click('#invia-segnalazione');
    await aiuto.attendi(ferma.segnalazioni.pagina, () => location.hash === '#/segnalazioni' && document.querySelector('#segn-coda'), 'segnalazione in coda', 15000).catch(() => false);
    await quota(ferma.segnalazioni, -200);
    await dorme(32000);

    // --- 1, 2 e 7 ---------------------------------------------------------------------------------------------
    for (const [m, buone, grande, testoUna] of [['foto', scatti, pesante, PIENA_FOTO], ['bolle', bolle, materiale('foto-pesante.jpg'), PIENA_BOLLA]]) {
      const t = blocco[m];
      registro.titolo(`${m === 'foto' ? '1 · Foto' : '2 · Bolle'}: una non sta nella quota, le altre sì`);
      await scegli(t, buone, 2);
      await scegli(t, [grande], 2);
      const testo = await messaggio(t.pagina);
      registro.controlla('una sola non entrata: il testo di prima, identico', testo === testoUna, testo);
      const da = flow.stato.ricevuti.length;
      await invia(t);
      const arrivi = await attendiArrivi(da, 2);
      const dopo = await coda(t);
      registro.controlla('Invia manda le due pronte, una volta sola', una(arrivi, 2), `${arrivi.length} arrivate`);
      registro.controlla('coi numeri 1 e 2, nessuno di troppo', arrivi.map(r => r.progressivo).join() === '1,2' && dopo.contatore === 2, `contatore ${dopo.contatore}`);
      registro.controlla('e sul telefono risultano inviate', dopo.stati.join() === 'inviata,inviata', dopo.stati.join());
    }

    registro.titolo('7 · Più foto non entrate: si dice quante');
    const f = blocco.foto;
    const primaDiSette = (await coda(f)).stati.length;
    await scegli(f, [pesante, materiale('scatto-exif-assurda.jpg'), pesante, scatti[0]], 1);
    const testoFoto = await messaggio(f.pagina);
    registro.dice('Foto', testoFoto);
    registro.controlla('Foto: due non entrate', testoFoto === PIENA_FOTO.replace('la foto NON è stata salvata', '2 foto NON sono state salvate'));
    registro.controlla('Foto: quella leggera dopo la pesante è entrata', (await coda(f)).stati.slice(primaDiSette).join() === 'bozza');
    await scegli(blocco.bolle, [materiale('foto-pesante.jpg'), materiale('foto-cantiere.jpg'), materiale('scatto-exif.jpg')], 0);
    const testoBolle = await messaggio(blocco.bolle.pagina);
    registro.dice('Bolle', testoBolle);
    registro.controlla('Bolle: tre non entrate', testoBolle.includes(PIENA_FOTO.replace('la foto NON è stata salvata', '3 foto NON sono state salvate')));

    // --- 3 ----------------------------------------------------------------------------------------------------
    registro.titolo('3 · Segnalazioni: rifiutata con le foto pesanti, senza foto parte');
    const s = blocco.segnalazioni.pagina;
    await nuova(s, 'Prima di prova', [materiale('bolla.jpg')]);
    await s.click('#invia-segnalazione');
    await aiuto.attendi(s, () => location.hash === '#/segnalazioni', 'ritorno all’elenco', 15000).catch(() => false);
    await dorme(2500);
    await nuova(s, 'Seconda di prova', Array(4).fill(materiale('foto-pesante.jpg')));
    await s.click('#invia-segnalazione');
    await aiuto.attendi(s, () => /Memoria/.test(document.querySelector('#errore-nuova').textContent), 'rifiuto', 20000).catch(() => false);
    const rifiuto = await s.$eval('#errore-nuova', e => e.textContent.trim()).catch(() => '');
    registro.controlla('il rifiuto è detto', rifiuto === PIENA_FOTO.replace('la foto', 'la segnalazione'), rifiuto);
    for (let i = 0; i < 4 && await s.$('.segn-togli'); i += 1) await s.click('.segn-togli');
    if (await s.$('#invia-segnalazione')) await s.click('#invia-segnalazione');
    let aperta = null;
    for (let i = 0; i < 25 && !aperta; i += 1) { await dorme(400); aperta = [...accettati.values()].find(d => d.titolo === 'Seconda di prova'); }
    registro.controlla('tolte le foto, Invia la manda', Boolean(aperta));

    // --- 9 ----------------------------------------------------------------------------------------------------
    registro.titolo('9 · Già in coda a memoria piena: il motore si ferma e lo dice');
    const primaDiNove = flow.stato.ricevuti.length;
    await ferma.segnalazioni.contesto.setOffline(false);
    for (const [m, attesa] of [['foto', FERME], ['bolle', FERMA], ['segnalazioni', FERMA_SEGNALAZIONE]]) {
      const p = ferma[m].pagina;
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await aiuto.attendi(p, () => document.querySelector('#memoria-invio'), `avviso in ${m}`, 6000).catch(() => false);
      const detta = await avvisoMemoria(p);
      const dove = await p.$$eval('#memoria-invio', x => x.map(e => `${e.className} in ${e.closest('#avviso-foto, #segn-coda')?.id}`).join());
      registro.controlla(`${m}: «${attesa}»`, detta === attesa && dove === `avviso avviso-errore in ${m === 'segnalazioni' ? 'segn-coda' : 'avviso-foto'}`, `${detta} · ${dove}`);
      const stati = m === 'segnalazioni'
        ? (await p.evaluate(async () => (await (await import('./modules/segnalazioni/coda.js')).elenca()).map(r => r.stato)))
        : (await coda(ferma[m])).stati;
      registro.controlla(`${m}: resta tutto in coda`, stati.length >= 1 && stati.every(x => x === 'in_coda'), stati.join());
    }
    registro.controlla('e niente è partito', arrivati(primaDiNove).length === 0, `${arrivati(primaDiNove).length}`);

    // --- 4 ----------------------------------------------------------------------------------------------------
    for (const m of ['foto', 'bolle']) {
      const t = stretta[m];
      registro.titolo(`4 · ${m === 'foto' ? 'Foto' : 'Bolle'}: resta meno di una foto`);
      const da = flow.stato.ricevuti.length;
      await invia(t); await dorme(1500);
      await invia(t); await dorme(1500);
      const ferma = await coda(t);
      registro.controlla('due tocchi su Invia: nessun numero preso', ferma.contatore === 0, `contatore ${ferma.contatore}`);
      registro.controlla('le due restano pronte, niente è partito', ferma.stati.join() === 'bozza,bozza' && arrivati(da).length === 0, ferma.stati.join());
      const detta = await avvisoMemoria(t.pagina);
      registro.controlla(`9 · lo dice: «${FERME}»`, detta === FERME && (await t.pagina.$$('#avviso-foto > .avviso-errore#memoria-invio')).length === 1, detta || 'niente');
      await libera(t);
      await t.pagina.reload();
      await apri(t.pagina, m);
      await dorme(32000);
      await invia(t);
      const arrivi = await attendiArrivi(da, 2);
      registro.controlla('liberato lo spazio partono, una volta sola, coi numeri 1 e 2',
        una(arrivi, 2) && arrivi.map(r => r.progressivo).join() === '1,2', arrivi.map(r => r.progressivo).join());
      registro.controlla('9 · e la frase non c\'è più', (await avvisoMemoria(t.pagina)) === '', await avvisoMemoria(t.pagina));
    }

    registro.titolo('9 · Liberato lo spazio, ciò che era in coda parte');
    // Si liberano solo adesso: liberati prima ripartono da soli, senza che nessuno tocchi niente, e i loro invii finiscono
    // nel conto del punto 4 (misurato il 29/12/2026: sei arrivi in più, tutti di questi tre telefoni).
    for (const t of Object.values(ferma)) await libera(t);
    await dorme(32000);
    const daNove = flow.stato.ricevuti.length;
    for (const t of Object.values(ferma)) await t.pagina.evaluate(() => window.dispatchEvent(new Event('online')));
    for (let i = 0; i < 40; i += 1) {
      await dorme(300);
      const vuote = await Promise.all(Object.values(ferma).map(t => t.pagina.evaluate(async m => (await (await import(`./modules/${m}/coda.js`)).elenca()).every(r => r.stato === 'inviata'), t.modulo)));
      if (vuote.every(Boolean)) break;
    }
    await dorme(800);
    for (const [m, t] of Object.entries(ferma)) {
      const righe = await t.pagina.evaluate(async quale => (await (await import(`./modules/${quale}/coda.js`)).elenca()).map(r => ({ id: r.id, stato: r.stato, ripreso: Boolean(r.ripreso) })), m);
      const volte = righe.map(r => flow.stato.ricevuti.filter(x => x && x.idClient === r.id).length);
      registro.controlla(`${m}: tutto arrivato una volta sola, nessuna frase rimasta, mai «chiusura dell'app»`,
        righe.length >= 1 && righe.every(r => r.stato === 'inviata' && !r.ripreso) && volte.every(n => n === 1) && (await avvisoMemoria(t.pagina)) === '',
        `${JSON.stringify(righe.map(r => r.stato))} · ${volte.join()} · ${await avvisoMemoria(t.pagina)} · da ${daNove}`);
    }

    // --- 5 e 6 ------------------------------------------------------------------------------------------------
    registro.titolo('5 · Correzione senza posto per tutte le pagine');
    const corretta = (t, altro) => t.pagina.evaluate(async ({ m, altro: a }) => {
      const c = await import(`./modules/${m}/coda.js`);
      const [r] = await c.elenca();
      try {
        const v = m === 'foto' ? await c.rimandaCorretta(r.id, a) : await c.correggiBolla(r.id, a);
        return v ? 'fatta' : 'niente';
      } catch (e) { return e.name; }
    }, { m: t.modulo, altro });
    const esitoBolla = await corretta(correggi.bolle, { cantiere: 'MNG', fase: 'Cantiere' });
    const dopoBolla = await coda(correggi.bolle);
    registro.controlla('bolla di due pagine, posto per una: nessun numero preso, nessuna pagina rimasta a metà',
      esitoBolla === 'QuotaExceededError' && dopoBolla.contatore === 0 && dopoBolla.stati.join() === 'inviata,inviata', `${esitoBolla} · ${dopoBolla.stati.join()} · contatore ${dopoBolla.contatore}`);
    const esitoFoto = await corretta(correggi.foto, { commessa: 'MNG', fase: 'Cantiere' });
    const dopoFoto = await coda(correggi.foto);
    registro.controlla('foto, posto per una copia: la correzione entra intera, col suo numero',
      esitoFoto === 'fatta' && dopoFoto.contatore === 1 && dopoFoto.stati.join() === 'inviata,in_coda', `${esitoFoto} · ${dopoFoto.stati.join()} · contatore ${dopoFoto.contatore}`);

    registro.titolo('6 · Una bolla di tre pagine, posto per una');
    const aMeta = await pagine.pagina.evaluate(async () => {
      const c = await import('./modules/bolle/coda.js');
      try { return `passate ${await c.confermaBozze('MAR', 'Operaio Uno', true, 'Cantiere')}`; } catch (e) { return e.name; }
    });
    const dopoPagine = await coda(pagine);
    registro.controlla('passa intera, coi numeri da 1 a 3',
      dopoPagine.stati.join() === 'in_coda,in_coda,in_coda' && dopoPagine.numeri.join() === '1,2,3' && dopoPagine.contatore === 3, `${aMeta} · ${dopoPagine.stati.join()} · contatore ${dopoPagine.contatore}`);

    registro.titolo('6 · Due foto, posto per la prima e non per la seconda');
    const daParte = flow.stato.ricevuti.length;
    await invia(parte);
    const soloUna = await attendiArrivi(daParte, 1);
    const dopoParte = await coda(parte);
    registro.controlla('la prima parte col numero 1, la seconda resta pronta e senza numero',
      una(soloUna, 1) && dopoParte.stati.join() === 'inviata,bozza' && dopoParte.contatore === 1 && dopoParte.numeri[1] === null,
      `${soloUna.length} arrivata · ${dopoParte.stati.join()} · contatore ${dopoParte.contatore}`);
    const dettaParte = await avvisoMemoria(parte.pagina);
    registro.controlla('9 · lo dice coi numeri, al singolare', dettaParte === `Memoria del telefono piena: 1 foto è partita, 1 è salva ma non parte. ${SPAZIO}`, dettaParte || 'niente');
    registro.controlla('cantiere e fase restano scelti per mandarla',
      (await parte.pagina.$eval('#commessa', x => x.value)) === 'MAR' && (await parte.pagina.$eval('#fase', x => x.value)) === 'Cantiere');

    // --- 8 ----------------------------------------------------------------------------------------------------
    registro.titolo('8 · Un browser che non risponde sullo spazio');
    const z = await telefono('foto');
    await z.pagina.evaluate(() => { StorageManager.prototype.estimate = () => new Promise(() => {}); });
    await scegli(z, [scatti[0]], 1);
    registro.controlla('la foto entra lo stesso', (await coda(z)).stati.join() === 'bozza');
    await z.pagina.evaluate(() => { StorageManager.prototype.estimate = () => { throw new Error('non disponibile'); }; });
    await scegli(z, [scatti[1]], 2);
    registro.controlla('e anche se la domanda dà errore', (await coda(z)).stati.join() === 'bozza,bozza');

    registro.titolo('Console');
    const tutti = [...Object.values(blocco), ...Object.values(correggi), ...Object.values(stretta), ...Object.values(ferma), pagine, parte, z];
    // Le risposte 503 di /accesso le scrive il browser: il servizio qui non c'è apposta.
    // Con meno di una foto di posto l'errore del browser non esce più: diventa la frase (29/12/2026).
    registro.controllaConsole(tutti.flatMap(t => t.errori), ['Failed to load resource', 'ERR_INTERNET_DISCONNECTED']);
    for (const t of tutti) await t.contesto.close();
  },
};
