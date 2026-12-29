// Collaudo 149 — Le foto messe da parte non si perdono se l'app si ricarica (29/12/2026, elenco dei difetti dell'11/12).
//
// Una foto di galleria senza l'ora dello scatto, o che il telefono non lascia leggere, resta «da parte» finché chi l'ha
// scelta non decide. Fino ad aaaa01e la lista stava solo in memoria: al ricarico spariva senza dirlo. DATI INVENTATI.
//
// PREVISIONE, scritta prima di girarlo sul codice di aaaa01e (lista solo in memoria):
//   1  ricarico con una foto per ogni gruppo mandabile: gli stessi cinque riquadri, nello stesso ordine (rosso);
//      nessun progressivo consumato, database ancora alla versione 2, niente in coda (verdi anche prima);
//   2  «Aggiungi senza data» dopo il ricarico: cinque foto pronte, nessun riquadro, uguale dopo un altro ricarico;
//      partono una volta sola, coi progressivi da 1 a 5, la data del file e i byte della copia (rosso);
//   3  lettura negata: al ricarico l'app dice che una foto non è rimasta (rosso); «Ho capito» la toglie per sempre;
//      «Riprova» riuscito prima del ricarico non lascia nessun avviso (verde anche prima);
//   4  «Scegli l'originale» e ricarico: niente riquadro e niente in coda (verde anche prima: serve che resti vero);
//   5  memoria piena: lo si dice subito, la foto che non sta in coda resta da parte, e al ricarico si dice quante non
//      sono rimaste mentre quella piccola si ritrova (rosso);
//   6  chiusura a metà: la scrittura interrotta lascia tutto da parte; ricaricando a istanti diversi ogni foto c'è una
//      volta sola, da parte o pronta (rosso);
//   7  due finestre aperte sulla stessa foto da parte: se la aggiungono entrambe ne entra una (rosso: prima la seconda
//      finestra non la vedeva);
//   8  (parole del Designer, 29/12/2026 09:23; rosso su 2c22b8a) le frasi con nessuna, una e due foto: quella non salvata
//      e quella non rimasta, tutte e due al singolare e al plurale.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { nuovoTelefono, configura, materiale, MATERIALE } = require('./aiuto');
const { conExif } = require('./exif-finto');
const { heicFinto } = require('./heic-finto');

const impronta = byte => crypto.createHash('sha256').update(byte).digest('hex').slice(0, 16);
const DATA_FILE = new Date('2026-12-01T09:30:00+01:00');

// Un file col nome e con la data che servono: `setInputFiles` prende la data solo da un file vero.
function file(nome, byte) {
  const dove = path.join(MATERIALE, nome);
  fs.writeFileSync(dove, byte);
  fs.utimesSync(dove, DATA_FILE, DATA_FILE);
  return dove;
}

// I dati della fotocamera ci sono, l'ora no: si scrive il blocco e si cambia il tag della data.
function senzaOra(jpeg) {
  const byte = conExif(jpeg, { data: '2026:11:17 11:03:03' });
  const dove = byte.indexOf(Buffer.from([0x03, 0x90, 0x02, 0x00]));
  byte.writeUInt16LE(0x9999, dove);
  return byte;
}

module.exports = {
  nome: 'Le foto messe da parte restano se l\'app si ricarica: né perse né doppie',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const copia = fs.readFileSync(materiale('copia-whatsapp.jpg'));
    const deiGruppi = [
      file('149-copia.jpg', copia),
      file('149-senza-exif.heic', heicFinto({ senzaExif: true })),
      file('149-schermata.png', fs.readFileSync(materiale('schermata.png'))),
      file('149-senza-ora.jpg', senzaOra(copia)),
      file('149-orologio.jpg', fs.readFileSync(materiale('scatto-exif-assurda.jpg'))),
    ];

    const telefono = async () => {
      const t = await nuovoTelefono(browser, { timezoneId: 'Europe/Rome' });
      await configura(t.pagina, app.indirizzo, {
        foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 20, limiteMB: 20 },
      });
      await t.pagina.evaluate(() => localStorage.setItem('llitalia.atteseRilettura', '20,20'));
      await apri(t.pagina);
      return t;
    };
    const apri = async pagina => {
      await pagina.goto(app.indirizzo + '/index.html#/foto');
      await pagina.waitForSelector('#commessa');
      await aiuto.attendiMarcatore(pagina, () => true, 'menù pronti');
    };
    // Il ricarico, poi la pagina ferma: i menù li scrive il primo ridisegno, lo stesso che disegna i riquadri.
    const ricarica = async pagina => {
      await pagina.reload();
      await pagina.waitForSelector('#commessa');
      await aiuto.attendiMarcatore(pagina, () => true, 'menù pronti dopo il ricarico');
    };
    const leggi = pagina => pagina.evaluate(async () => {
      const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-foto'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      const tutto = store => new Promise((ok, ko) => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      const foto = await tutto('foto');
      const contatore = await tutto('contatore');
      const versione = db.version;
      db.close();
      const daParte = contatore.filter(r => String(r.chiave).startsWith('daParte:'));
      return {
        versione,
        progressivo: (contatore.find(r => r.chiave === 'progressivo') || {}).valore || 0,
        bozze: foto.filter(r => r.stato === 'bozza').map(r => r.nome).sort(),
        altre: foto.filter(r => r.stato !== 'bozza').length,
        daParte: daParte.filter(r => r.file).map(r => r.file.name).sort(),
        senzaByte: daParte.filter(r => !r.file).length,
        riquadri: [...document.querySelectorAll('#avviso-senza-data .senza-data:not([id])')].map(x => x.querySelector('strong').textContent.trim()),
        avviso: document.querySelector('#avviso-senza-data').textContent.replace(/\s+/g, ' ').trim(),
        anteprime: document.querySelectorAll('.foto-anteprima').length,
        messaggio: document.querySelector('#avviso-foto').textContent.replace(/\s+/g, ' ').trim(),
      };
    });
    // Tocca solo se c'è: sul codice di prima il pulsante manca, e il collaudo deve dire cosa manca, non fermarsi.
    const tocca = async (pagina, sel) => {
      if (!(await pagina.$(sel))) return false;
      await pagina.click(sel);
      return true;
    };
    const attendi = (pagina, funzione, cosa, argomento) => aiuto.attendi(pagina, funzione, cosa, 15000, argomento).catch(() => false);
    const scegli = async (pagina, quali, riquadri) => {
      await pagina.setInputFiles('#input-galleria', quali);
      await attendi(pagina, n => document.querySelectorAll('#avviso-senza-data .senza-data:not([id])').length === n
        && !/Preparazione/.test(document.querySelector('#avviso-foto').textContent), `${riquadri} riquadri`, riquadri);
    };
    const pronte = (pagina, n) => attendi(pagina, q => document.querySelectorAll('.foto-anteprima').length === q
      && !/Preparazione/.test(document.querySelector('#avviso-foto').textContent), `${n} foto pronte`, n);
    const guasta = pagina => pagina.evaluate(() => {
      window.__vero = window.__vero || Blob.prototype.arrayBuffer;
      Blob.prototype.arrayBuffer = () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError'));
    });
    const risana = pagina => pagina.evaluate(() => { Blob.prototype.arrayBuffer = window.__vero; });
    const tuttiErrori = [];

    // --- 1 e 2 ------------------------------------------------------------------------------------------------
    registro.titolo('1 · Ricarico con una foto da parte per ogni gruppo mandabile');
    const a = await telefono();
    tuttiErrori.push(a.errori);
    await scegli(a.pagina, deiGruppi, 5);
    const prima = await leggi(a.pagina);
    registro.dice('riquadri prima', prima.riquadri);
    registro.controlla('cinque riquadri, uno per gruppo', prima.riquadri.length === 5);
    registro.controlla('nessuna frase in più quando tutto è conservato', !/salvat|rimast/.test(prima.avviso));
    await ricarica(a.pagina);
    const dopo = await leggi(a.pagina);
    registro.dice('riquadri dopo il ricarico', dopo.riquadri);
    registro.controlla('dopo il ricarico gli stessi riquadri, nello stesso ordine',
      dopo.riquadri.length === 5 && dopo.riquadri.join('|') === prima.riquadri.join('|'));
    registro.controlla('e nessun avviso di foto non rimaste', !/rimast/.test(dopo.avviso));
    registro.controlla('nessun progressivo consumato', dopo.progressivo === 0, String(dopo.progressivo));
    registro.controlla('niente in coda né fra le pronte', dopo.bozze.length === 0 && dopo.altre === 0);
    registro.controlla('il database è ancora alla versione 2', dopo.versione === 2, String(dopo.versione));

    registro.titolo('2 · «Aggiungi senza data» dopo il ricarico');
    registro.controlla('il pulsante c\'è', await tocca(a.pagina, '#senza-data-comunque'));
    await pronte(a.pagina, 5);
    const accodate = await leggi(a.pagina);
    registro.controlla('cinque foto pronte e nessun riquadro', accodate.anteprime === 5 && accodate.avviso === '',
      `${accodate.anteprime} pronte · ${accodate.messaggio}`);
    registro.controlla('uscite anche dal database', accodate.bozze.length === 5 && accodate.daParte.length === 0 && accodate.senzaByte === 0);
    await ricarica(a.pagina);
    const riaperte = await leggi(a.pagina);
    registro.controlla('dopo un altro ricarico: le stesse cinque, una volta sola',
      riaperte.anteprime === 5 && new Set(riaperte.bozze).size === 5 && riaperte.avviso === '', riaperte.bozze.join(', '));
    const inizio = flow.stato.ricevuti.length;
    if (riaperte.anteprime > 0) {
      await a.pagina.selectOption('#commessa', 'MAR');
      await aiuto.attendiMarcatore(a.pagina, m => m.startsWith('MAR|'), 'menù di MAR');
      await a.pagina.selectOption('#fase', 'Cantiere');
      await attendi(a.pagina, () => !document.querySelector('#invia').disabled, 'Invia acceso');
      await a.pagina.click('#invia');
      await attendi(a.pagina, () => [...document.querySelectorAll('#lista-coda .badge')].filter(b => /Inviata/.test(b.textContent)).length === 5, 'cinque inviate');
    }
    const arrivate = flow.stato.ricevuti.slice(inizio);
    registro.dice('arrivate', arrivate.map(r => `${r.progressivo} · ${r.dataScatto} · ${r.scattoStimato}`));
    registro.controlla('arrivano in cinque, ognuna una volta', arrivate.length === 5 && new Set(arrivate.map(r => r.idClient)).size === 5);
    registro.controlla('coi progressivi da 1 a 5', arrivate.map(r => r.progressivo).sort().join() === '1,2,3,4,5');
    registro.controlla('con la data del file, dichiarata stimata',
      arrivate.length === 5 && arrivate.every(r => r.dataScatto === '2026-12-01T09:30:00+01:00' && r.scattoStimato === 'SI'));
    registro.controlla('la copia arriva coi suoi byte',
      arrivate.some(r => impronta(Buffer.from(r.contenutoBase64, 'base64')) === impronta(copia)));

    // --- 3 ----------------------------------------------------------------------------------------------------
    registro.titolo('3 · Lettura negata: i byte non ci sono, e alla riapertura l\'app lo dice');
    const b = await telefono();
    tuttiErrori.push(b.errori);
    await guasta(b.pagina);
    await scegli(b.pagina, [materiale('scatto-exif.jpg'), deiGruppi[0]], 1);
    const negata = await leggi(b.pagina);
    registro.controlla('un riquadro solo, quello della lettura', negata.riquadri.length === 1 && /non ha lasciato leggere/.test(negata.riquadri[0]));
    await ricarica(b.pagina);
    const persa = await leggi(b.pagina);
    registro.dice('alla riapertura', persa.avviso);
    registro.controlla('dice quante non sono rimaste e che vanno scelte di nuovo',
      /2 foto messe da parte non sono rimaste sul telefono e non sono partite: sceglile di nuovo/.test(persa.avviso));
    await ricarica(b.pagina);
    registro.controlla('senza una risposta lo ridice', /2 foto messe da parte/.test((await leggi(b.pagina)).avviso));
    await tocca(b.pagina, '#da-parte-capito');
    await attendi(b.pagina, () => document.querySelector('#avviso-senza-data').textContent.trim() === '', 'avviso tolto');
    await ricarica(b.pagina);
    const tolta = await leggi(b.pagina);
    registro.controlla('dopo «Ho capito» non torna', tolta.avviso === '' && tolta.senzaByte === 0);
    await guasta(b.pagina);
    await scegli(b.pagina, [materiale('scatto-exif.jpg')], 1);
    await risana(b.pagina);
    await tocca(b.pagina, '#lettura-riprova');
    await pronte(b.pagina, 1);
    await ricarica(b.pagina);
    const riuscita = await leggi(b.pagina);
    registro.controlla('«Riprova» riuscito: la foto è pronta una volta, e alla riapertura nessun avviso',
      riuscita.anteprime === 1 && riuscita.avviso === '' && riuscita.senzaByte === 0, `${riuscita.anteprime} · ${riuscita.avviso}`);

    // --- 4 ----------------------------------------------------------------------------------------------------
    registro.titolo('4 · Scartare e ricaricare');
    await scegli(b.pagina, [deiGruppi[0]], 1);
    await ricarica(b.pagina);
    await tocca(b.pagina, '#senza-data-scarta');
    await attendi(b.pagina, () => document.querySelector('#avviso-senza-data').textContent.trim() === '', 'riquadro tolto');
    await ricarica(b.pagina);
    const scartata = await leggi(b.pagina);
    registro.controlla('scartata: non torna e non è in coda',
      scartata.avviso === '' && scartata.daParte.length === 0 && scartata.anteprime === 1, `${scartata.anteprime} · ${scartata.avviso}`);
    await guasta(b.pagina);
    await scegli(b.pagina, [deiGruppi[0]], 1);
    await tocca(b.pagina, '#lettura-scarta');
    await attendi(b.pagina, () => document.querySelector('#avviso-senza-data').textContent.trim() === '', 'riquadro tolto');
    await ricarica(b.pagina);
    registro.controlla('«Lascia perdere questa foto»: alla riapertura non se ne parla più', (await leggi(b.pagina)).avviso === '');

    // --- 5 ----------------------------------------------------------------------------------------------------
    registro.titolo('5 · Memoria piena');
    const c = await telefono();
    tuttiErrori.push(c.errori);
    // La quota si conta da ciò che l'app occupa già (il precache): così le foto piccole ci stanno e quella da 3 MB no.
    await aiuto.attendiInstallazione(c.pagina);
    const occupati = await c.pagina.evaluate(async () => (await navigator.storage.estimate()).usage);
    const cdp = await c.contesto.newCDPSession(c.pagina);
    await cdp.send('Storage.overrideQuotaForOrigin', { origin: app.indirizzo, quotaSize: occupati + 2 * 1048576 });
    registro.dice('già occupati', `${(occupati / 1048576).toFixed(1)} MB · quota: 2 MB in più`);
    const pesante = file('149-pesante.jpg', Buffer.concat([copia, crypto.randomBytes(3 * 1048576)]));
    await scegli(c.pagina, [deiGruppi[0], pesante], 1);
    const piena = await leggi(c.pagina);
    registro.dice('subito', piena.avviso);
    registro.controlla('lo dice subito, col numero',
      piena.avviso.includes('Una foto messa da parte non è stata salvata sul telefono: se l’app si chiude va scelta di nuovo.')
      && !/Memoria del telefono piena/.test(piena.avviso));
    await tocca(c.pagina, '#senza-data-comunque');
    await attendi(c.pagina, () => /Memoria/.test(document.querySelector('#avviso-foto').textContent), 'messaggio della memoria');
    await pronte(c.pagina, 1);
    const rifiutata = await leggi(c.pagina);
    registro.dice('dopo «Aggiungi senza data»', `${rifiutata.anteprime} pronte · ${rifiutata.messaggio}`);
    registro.controlla('quella che non sta in coda resta da parte',
      rifiutata.anteprime === 1 && rifiutata.riquadri.length === 1 && /NON è stata salvata/.test(rifiutata.messaggio));
    await scegli(c.pagina, [deiGruppi[3]], 2);
    await ricarica(c.pagina);
    const dopoPiena = await leggi(c.pagina);
    registro.dice('alla riapertura', dopoPiena.avviso);
    registro.controlla('dice che una non è rimasta', /(^|\s)1 foto messa da parte non è rimasta sul telefono e non è partita: sceglila di nuovo\./.test(dopoPiena.avviso));
    // La seconda da parte che non ci sta: la frase passa al plurale; tolte tutte, la frase non c'è.
    const pesante2 = file('149-pesante2.jpg', Buffer.concat([copia, crypto.randomBytes(3 * 1048576)]));
    await tocca(c.pagina, '#da-parte-capito');
    await scegli(c.pagina, [pesante, pesante2], 1);
    const nonSalvate = await leggi(c.pagina);
    registro.controlla('due non salvate: la frase al plurale',
      nonSalvate.avviso.includes('2 foto messe da parte non sono state salvate sul telefono: se l’app si chiude vanno scelte di nuovo.'), nonSalvate.avviso);
    await ricarica(c.pagina);
    registro.controlla('alla riapertura, due non rimaste: la frase al plurale',
      (await leggi(c.pagina)).avviso.includes('2 foto messe da parte non sono rimaste sul telefono e non sono partite: sceglile di nuovo.'));
    await tocca(c.pagina, '#da-parte-capito');
    await attendi(c.pagina, () => !document.querySelector('#da-parte-non-rimaste'), 'avviso tolto');
    registro.controlla('nessuna: nessuna delle due frasi', !/messa da parte non|messe da parte non/.test((await leggi(c.pagina)).avviso));
    // Dopo un rifiuto Chromium rifiuta anche le scritture piccole, se prima non si è chiesto lo spazio: la riga della
    // foto grande, la foto pronta e quella scelta dopo provano che non succede.
    registro.controlla('e quella che ci stava si ritrova', dopoPiena.daParte.join() === '149-senza-ora.jpg' && dopoPiena.riquadri.length === 1, dopoPiena.daParte.join());

    // --- 6 ----------------------------------------------------------------------------------------------------
    registro.titolo('6 · Chiusura a metà');
    const d = await telefono();
    tuttiErrori.push(d.errori);
    const quattro = [1, 2, 3, 4].map(n => file(`149-meta-${n}.jpg`, Buffer.concat([copia, Buffer.from([n])])));
    const nomi = quattro.map(f => path.basename(f));
    await scegli(d.pagina, quattro, 1);
    await ricarica(d.pagina);
    // La scrittura si interrompe dopo che la foto è entrata e prima che esca da parte: è la chiusura nel punto peggiore.
    await d.pagina.evaluate(() => {
      const vera = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (chiave) {
        if (String(chiave).startsWith('daParte:')) { window.__interrotte = (window.__interrotte || 0) + 1; this.transaction.abort(); return undefined; }
        return vera.call(this, chiave);
      };
    });
    await tocca(d.pagina, '#senza-data-comunque');
    await attendi(d.pagina, () => window.__interrotte >= 4 && !/Preparazione/.test(document.querySelector('#avviso-foto').textContent), 'scritture interrotte');
    await ricarica(d.pagina);
    const interrotta = await leggi(d.pagina);
    registro.controlla('scrittura interrotta: tutte ancora da parte, nessuna in coda',
      interrotta.daParte.join() === nomi.join() && interrotta.bozze.length === 0, `da parte ${interrotta.daParte.length}, pronte ${interrotta.bozze.length}`);
    let sempreUna = true;
    const passaggi = [];
    for (const attesa of [0, 40, 150, 600, 1200, 2200, 3500, 5000]) {
      await tocca(d.pagina, '#senza-data-comunque');
      await new Promise(r => setTimeout(r, attesa));
      await ricarica(d.pagina);
      const ora = await leggi(d.pagina);
      passaggi.push(`${attesa} ms: ${ora.daParte.length}+${ora.bozze.length}`);
      if ([...ora.daParte, ...ora.bozze].sort().join() !== nomi.join()) sempreUna = false;
      // Si riparte da quattro da parte solo quando sono finite.
      if (ora.daParte.length === 0 && ora.bozze.length === 4 && attesa < 5000) {
        for (let i = 0; i < 4; i += 1) {
          await d.pagina.click('.foto-rimuovi');
          await attendi(d.pagina, n => document.querySelectorAll('.foto-anteprima').length === n, 'bozza tolta', 3 - i);
        }
        await scegli(d.pagina, quattro, 1);
      }
    }
    registro.dice('da parte + pronte', passaggi.join(' · '));
    registro.controlla('a ogni istante ogni foto c\'è una volta sola', sempreUna);

    // --- 7 ----------------------------------------------------------------------------------------------------
    registro.titolo('7 · Due finestre aperte sulla stessa foto da parte');
    const e = await telefono();
    tuttiErrori.push(e.errori);
    await scegli(e.pagina, [deiGruppi[0]], 1);
    const altra = await e.contesto.newPage();
    altra.on('pageerror', x => e.errori.push('pageerror: ' + x.message));
    await apri(altra);
    const vista = await leggi(altra);
    registro.controlla('anche la seconda finestra la vede', vista.riquadri.length === 1);
    await tocca(e.pagina, '#senza-data-comunque');
    await pronte(e.pagina, 1);
    await tocca(altra, '#senza-data-comunque');
    await pronte(altra, 1);
    const due = await leggi(altra);
    registro.controlla('aggiunta da tutte e due: ne entra una', due.bozze.length === 1 && due.avviso === '' && due.anteprime === 1, `${due.bozze.length}`);

    registro.controllaConsole(tuttiErrori.flat());
    for (const t of [a, b, c, d, e]) await t.contesto.close();
  },
};
