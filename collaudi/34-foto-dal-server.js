// Foto nell'app (dalla 0.47.0, specifica 0.47.0 §2, §3 e §4).
//
//   - nella scheda di una segnalazione le foto arrivate, in piccolo, chieste al
//     server solo quando si apre la scheda; al massimo 12, poi «Altre N foto»;
//   - al tocco la foto intera, a tutto schermo, con «Indietro»;
//   - «Ultime foto del cantiere»: 7 giorni, 30 per volta, poi «Mostra altre»;
//     i video solo come riga (dalla 0.48.0 la pagina sta in Foto cantiere:
//     «Solo le mie» e il link vecchio sono nel collaudo 35);
//   - ogni guasto con la sua frase: allegato sparito, foto troppo grande,
//     server lento, funzioni vecchie, nessuna rete.
//
// Il server è quello vero delle funzioni (funzioni/src/regole.js, con le
// miniature di funzioni/src/miniature.js) su un archivio in memoria.
//
// PREVISIONE, scritta prima di girarlo: scheda con 0 foto nessuna richiesta di
// foto; 1 foto → 1 miniatura; 12 → 12 senza «Altre»; 13 → 12 e «Altre 1 foto»,
// poi 13; l'elenco non chiede mai foto; 6 foto da 1600×1200 → risposta delle
// miniature fra 30 e 90 KB, ogni miniatura sotto 30 KB; foto intera 1600 px di
// larghezza vera; «Indietro» la chiude e si resta sulla scheda; ultime foto: 0
// → la frase «Nessuna foto», 31 (una è un video) → 30 righe e «Mostra altre
// (1)», poi 31, miniature chieste solo per le foto (30, non 31); cinque guasti,
// cinque frasi; niente immagini in localStorage, IndexedDB o Cache Storage;
// nessun errore in console.
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { nuovoTelefono } = require('./aiuto');

const TOKEN = 'LLI-SEGN-collaudo-0470';
const ORA = Date.now();

async function schermata(pagina, nome) {
  const cartella = path.join(__dirname, 'materiale', 'schermate0470');
  fs.mkdirSync(cartella, { recursive: true });
  await pagina.screenshot({ path: path.join(cartella, `${nome}.png`), fullPage: false });
}

module.exports = {
  nome: 'Foto dal server: miniature nella scheda, foto intera, ultime foto del cantiere, guasti',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const base = path.join(__dirname, '..', 'funzioni', 'src');
    const regole = await import(pathToFileURL(path.join(base, 'regole.js')).href);
    // Dalla 0.63.0 chi non è registrato non apre: i passi mandati qui portano
    // l'identità finta di una persona registrata coi ruoli di prima.
    const DI_PRIMA = (await import(pathToFileURL(path.join(base, '..', 'collaudi', 'identita-di-prima.js')).href)).identitaDiPrima();
    const { creaMemoria } = await import(pathToFileURL(path.join(base, 'memoria.js')).href);
    const { codificaJpeg } = await import(pathToFileURL(path.join(base, 'miniature.js')).href);
    const archivio = creaMemoria();

    // Immagini costruite qui: sfumature e una figura colorata diversa per foto.
    const immagine = (larghezza, altezza, n) => {
      const rgb = new Uint8ClampedArray(larghezza * altezza * 3);
      const colori = [[200, 40, 40], [40, 160, 60], [40, 80, 200], [220, 160, 20], [140, 40, 160], [20, 160, 170]];
      const [cr, cg, cb] = colori[n % colori.length];
      let s = n + 1;
      for (let y = 0; y < altezza; y++) {
        for (let x = 0; x < larghezza; x++) {
          s = (s * 1103515245 + 12345) & 0x7fffffff;
          const i = (y * larghezza + x) * 3;
          const dentro = ((x - larghezza / 2) ** 2 + (y - altezza / 2) ** 2) < (altezza / 3) ** 2;
          rgb[i] = (dentro ? cr : 90 + x * 120 / larghezza) + ((s >> 8) & 15);
          rgb[i + 1] = (dentro ? cg : 110 + y * 100 / altezza) + ((s >> 12) & 15);
          rgb[i + 2] = (dentro ? cb : 140) + ((s >> 16) & 15);
        }
      }
      return codificaJpeg({ larghezza, altezza, rgb }, 80);
    };

    let n = 0;
    const apri = async (titolo, foto, commessa = 'MNG') => {
      n += 1;
      const idSegnalazione = `seg-0470-${String(n).padStart(4, '0')}`;
      const idPasso = `ap-0470-${String(n).padStart(4, '0')}`;
      const r = await regole.riceviPasso({
        token: TOKEN, azione: 'apertura', idClient: idPasso, idSegnalazione, operatore: 'Rosario Incarbone', titolo,
        commessa, ambito: 'Alloggio', unita: '7B', piano: 'P7', testo: `${titolo}: vedi le foto`, passaA: 'Paolo Sanzarello',
        dataIntervento: '2026-12-01T10:00:00+01:00', foto: [],
      }, archivio, { token: TOKEN, identita: DI_PRIMA });
      if (r.corpo.esito !== 'ok') throw new Error(`apertura: ${JSON.stringify(r.corpo)}`);
      for (let k = 0; k < foto.length; k++) {
        const idClient = `f${String(n).padStart(3, '0')}${String(k).padStart(4, '0')}-0000-4000-8000-000000000000`;
        const e = await regole.riceviPasso({
          token: TOKEN, azione: 'foto', idClient, idSegnalazione, idPasso, operatore: 'Rosario Incarbone',
          dataIntervento: '2026-12-01T10:00:00+01:00', foto: [{ nome: idClient, contenutoBase64: foto[k].toString('base64') }],
        }, archivio, { token: TOKEN, identita: DI_PRIMA });
        if (e.corpo.esito !== 'ok') throw new Error(`foto: ${JSON.stringify(e.corpo)}`);
      }
      return { idSegnalazione, id: r.corpo.id };
    };

    const piccola = immagine(400, 300, 0);
    const zero = await apri('Nessuna foto', []);
    const una = await apri('Una foto', [piccola]);
    const dodici = await apri('Dodici foto', Array.from({ length: 12 }, (_, k) => immagine(400, 300, k)));
    const tredici = await apri('Tredici foto', Array.from({ length: 13 }, (_, k) => immagine(400, 300, k)));
    const sei = await apri('Crepa sul solaio del bagno', Array.from({ length: 6 }, (_, k) => immagine(1600, 1200, k)));

    // Il server: le regole vere, con una manopola per i guasti e il conto delle
    // richieste di foto.
    let modo = 'vero';
    const richiesteFoto = [];
    const pesi = [];
    flow.stato.risposte = async (dati, _n, url) => {
      if (!url.startsWith('/segnalazioni-elenco')) return 200;
      if (dati && dati.foto !== undefined) richiesteFoto.push(dati);
      if (dati && dati.foto !== undefined && modo === 'vecchio') return regole.leggi({ ...dati, foto: undefined }, archivio, { token: TOKEN });
      if (dati && dati.foto !== undefined && modo === 'lento') return { stato: 200, corpo: { esito: 'ok' }, ritardo: 4000 };
      const r = await regole.leggi(dati, archivio, { token: TOKEN });
      if (r.corpo && r.corpo.modalita === 'foto' && r.corpo.miniature) pesi.push({ dati, byte: Buffer.byteLength(JSON.stringify(r.corpo)) });
      return r;
    };

    const { pagina, contesto, errori } = await nuovoTelefono(browser);
    await pagina.goto(app.indirizzo + '/index.html');
    await pagina.evaluate(segn => {
      localStorage.setItem('llitalia.app', JSON.stringify({ autore: 'Paolo Sanzarello' }));
      localStorage.setItem('llitalia.segnalazioni', JSON.stringify(segn));
    }, { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: TOKEN });
    await pagina.goto(app.indirizzo + '/index.html#/segnalazioni');
    await aiuto.attendi(pagina, () => /Elenco aggiornato/.test(document.body.innerText), 'elenco letto dal server', 30000);
    registro.controlla('l’elenco non chiede foto', richiesteFoto.length === 0, `${richiesteFoto.length} richieste di foto`);
    // IndexedDB letto per davvero, base per base e archivio per archivio: quanti
    // elementi ci sono e quanti contengono un'immagine (Blob, byte o `data:`).
    // Si confronta prima e dopo aver guardato tutte le foto.
    const leggiIdb = () => pagina.evaluate(async () => {
      const conImmagine = v => {
        if (v instanceof Blob || v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return true;
        if (typeof v === 'string') return /data:image|^\/9j\//.test(v);
        if (v && typeof v === 'object') return Object.values(v).some(conImmagine);
        return false;
      };
      const esito = { elementi: 0, immagini: 0 };
      const basi = indexedDB.databases ? await indexedDB.databases() : [];
      for (const { name } of basi) {
        const db = await new Promise((ok, ko) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
        for (const archivio of db.objectStoreNames) {
          const tutti = await new Promise((ok, ko) => {
            const r = db.transaction(archivio, 'readonly').objectStore(archivio).getAll();
            r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
          });
          esito.elementi += tutti.length;
          esito.immagini += tutti.filter(conImmagine).length;
          if (tutti.length) esito[`${name}/${archivio}`] = tutti.length;
        }
        db.close();
      }
      return esito;
    });
    // Dalla 0.48.0 le ultime foto si aprono da Foto cantiere, che alla prima
    // apertura crea l'identità del dispositivo (llitalia-dispositivo/identita,
    // senza immagini): la si fa nascere prima di contare, come su un telefono
    // vero, che Foto l'ha già aperto.
    await pagina.goto(app.indirizzo + '/index.html#/foto');
    await pagina.waitForSelector('#ultime-foto');
    let idbPrima = await leggiIdb();
    for (let i = 0; i < 30 && !idbPrima['llitalia-dispositivo/identita']; i++) {
      await pagina.waitForTimeout(300);
      idbPrima = await leggiIdb();
    }

    // Il parametro `t` cambia a ogni apertura: tornare sullo stesso indirizzo non
    // farebbe scattare il cambio di pagina, e la scheda resterebbe quella di prima.
    let giro = 0;
    const scheda = async s => {
      giro += 1;
      await pagina.goto(`${app.indirizzo}/index.html#/segnalazioni/scheda?id=${s.idSegnalazione}&t=${giro}`);
      await pagina.waitForSelector('#segn-titolo-scheda');
    };
    const attendiMiniature = async quante => aiuto.attendi(pagina,
      q => document.querySelectorAll('#segn-griglia .segn-mini img').length >= q
        && [...document.querySelectorAll('#segn-griglia .segn-mini img')].every(i => i.complete && i.naturalWidth > 0),
      `${quante} miniature caricate`, 30000, quante);
    const contaImg = () => pagina.$$eval('#segn-griglia .segn-mini img', x => x.length);

    registro.titolo('Scheda con 0, 1, 12 e 13 foto');
    let prima = richiesteFoto.length;
    await scheda(zero);
    await pagina.waitForTimeout(800);
    registro.controlla('0 foto: niente riquadro e nessuna richiesta di foto',
      (await pagina.$('#segn-foto-server')) === null && richiesteFoto.length === prima, `${richiesteFoto.length - prima} richieste`);

    prima = richiesteFoto.length;
    await scheda(una);
    await attendiMiniature(1);
    registro.controlla('1 foto: 1 miniatura, 1 richiesta, all’apertura della scheda',
      (await contaImg()) === 1 && richiesteFoto.length - prima === 1, `${await contaImg()} miniature, ${richiesteFoto.length - prima} richieste`);

    await scheda(dodici);
    await attendiMiniature(12);
    registro.controlla('12 foto: 12 miniature e nessun «Altre»',
      (await contaImg()) === 12 && await pagina.$eval('#segn-altre', b => b.classList.contains('nascosto')), String(await contaImg()));

    await scheda(tredici);
    await attendiMiniature(12);
    const testoAltre = await pagina.$eval('#segn-altre', b => (b.classList.contains('nascosto') ? '' : b.textContent.trim()));
    registro.controlla('13 foto: 12 miniature e «Altre 1 foto»', (await contaImg()) === 12 && testoAltre === 'Altre 1 foto', `${await contaImg()} · «${testoAltre}»`);
    await pagina.click('#segn-altre');
    await attendiMiniature(13);
    registro.controlla('al tocco arriva la tredicesima', (await contaImg()) === 13, String(await contaImg()));

    registro.titolo('Peso: scheda con 6 foto da 1600×1200');
    pesi.length = 0;
    await scheda(sei);
    await attendiMiniature(6);
    const peso = pesi.find(p => p.dati.idSegnalazione === sei.idSegnalazione && !p.dati.nome);
    const miniature = await pagina.$$eval('#segn-griglia .segn-mini img', x => x.map(i => Math.round((i.src.length - i.src.indexOf(',') - 1) * 3 / 4)));
    registro.dice('risposta delle miniature (JSON)', `${peso ? peso.byte : '?'} byte`);
    registro.dice('miniature (byte)', miniature.join(', '));
    registro.controlla('ogni miniatura sotto i 30 KB', miniature.length === 6 && miniature.every(b => b < 30 * 1024), miniature.join(', '));
    registro.controlla('la scheda con 6 foto pesa meno di 6 × 30 KB in base64', peso && peso.byte < 6 * 30 * 1024 * 4 / 3, peso && String(peso.byte));
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await schermata(pagina, '01-scheda-con-foto');

    registro.titolo('Foto intera al tocco, con Indietro');
    await pagina.click('#segn-griglia button.segn-mini');
    await aiuto.attendi(pagina, () => { const i = document.querySelector('.segn-intera-foto'); return i && i.complete && i.naturalWidth > 0; }, 'foto intera', 30000);
    const larghezzaVera = await pagina.$eval('.segn-intera-foto', i => i.naturalWidth);
    registro.controlla('è l’originale: 1600 pixel di larghezza', larghezzaVera === 1600, String(larghezzaVera));
    await schermata(pagina, '02-foto-intera');
    await pagina.click('#intera-indietro');
    await aiuto.attendi(pagina, () => !document.querySelector('.segn-intera'), 'foto intera chiusa', 10000);
    registro.controlla('Indietro la chiude e si resta sulla scheda',
      /#\/segnalazioni\/scheda\?id=/.test(await pagina.evaluate(() => location.hash)), await pagina.evaluate(() => location.hash));

    registro.titolo('Guasti provati apposta: ognuno la sua frase');
    // Dalla 0.48.0 il file sta nella shell (specifica 0.48.0 §1).
    const frasi = await pagina.evaluate(async () => (await import('./core/foto-server.js')).FRASI_FOTO);
    const fraseScheda = async (s, caso) => {
      await scheda(s);
      await aiuto.attendi(pagina, c => {
        const e = document.querySelector('#segn-foto-esito');
        return e && e.dataset.caso === c;
      }, `frase ${caso}`, 30000, caso);
      return pagina.textContent('#segn-foto-esito');
    };

    // Allegato sparito: la miniatura è a video, l'allegato si toglie, il tocco lo dice.
    await scheda(una);
    await attendiMiniature(1);
    const allegati = archivio.allegati.get(una.id);
    const [nomeUna] = [...allegati.keys()];
    const byteUna = allegati.get(nomeUna);
    allegati.delete(nomeUna);
    await pagina.click('#segn-griglia button.segn-mini');
    await aiuto.attendi(pagina, () => { const e = document.querySelector('#intera-esito'); return e && e.dataset.caso; }, 'frase sulla foto intera', 30000);
    const fraseSparito = await pagina.textContent('#intera-esito');
    registro.controlla('allegato sparito: la sua frase', fraseSparito.startsWith(frasi.allegato_sparito), fraseSparito);
    await pagina.click('#intera-indietro');
    allegati.set(nomeUna, byteUna);

    // Foto troppo grande: un allegato da 26 MB, la miniatura dice perché non c'è.
    const enorme = Buffer.alloc(26 * 1024 * 1024); enorme[0] = 0xFF; enorme[1] = 0xD8; enorme[2] = 0xFF;
    allegati.set('enorme.jpg', enorme);
    await scheda(una);
    await aiuto.attendi(pagina, () => document.querySelector('[data-caso="foto_troppo_grande"]'), 'miniatura troppo grande', 30000);
    // Dalla 0.62.0 (Designer, 09/12 11:00) la frase sta una volta sola sopra
    // la griglia; sulla cella il segno «!». C19: i byte misurati nel title.
    const fraseGrande = await pagina.textContent('.segn-foto-avviso[data-caso="foto_troppo_grande"] span');
    const titoloGrande = await pagina.$eval('.segn-mini-errore[data-caso="foto_troppo_grande"]', e => e.getAttribute('title') || '');
    registro.controlla('foto troppo grande: la sua frase sopra la griglia, il segno sulla sua cella, i byte nel title; l’altra foto si vede',
      fraseGrande.trim() === frasi.foto_troppo_grande && /\d+ byte/.test(titoloGrande) && (await contaImg()) === 1, `${fraseGrande} · title ${titoloGrande} · ${await contaImg()} miniatura`);
    allegati.delete('enorme.jpg');

    // Server lento: la scadenza accorciata a 1,5 s (leva `llitalia.scadenzaFotoMs`)
    // e una risposta che arriva dopo 4 s.
    modo = 'lento';
    await pagina.evaluate(() => localStorage.setItem('llitalia.scadenzaFotoMs', '1500'));
    const fraseLento = await fraseScheda(una, 'lento');
    registro.controlla('server lento: la sua frase', fraseLento.startsWith(frasi.lento), fraseLento);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await schermata(pagina, '04-frase-di-guasto-server-lento');
    await pagina.evaluate(() => localStorage.removeItem('llitalia.scadenzaFotoMs'));
    modo = 'vero';
    await pagina.click('#segn-altre');
    await attendiMiniature(1);
    registro.controlla('«Riprova a leggere le foto» col server tornato normale: la miniatura arriva', (await contaImg()) === 1);
    modo = 'vecchio';
    const fraseVecchio = await fraseScheda(una, 'server_vecchio');
    registro.controlla('funzioni vecchie: la sua frase', fraseVecchio.startsWith(frasi.server_vecchio), fraseVecchio);
    modo = 'vero';
    await contesto.setOffline(true);
    const fraseRete = await fraseScheda(una, 'senza_rete');
    registro.controlla('nessuna rete: la sua frase', fraseRete.startsWith(frasi.senza_rete), fraseRete);
    await contesto.setOffline(false);

    registro.titolo('Ultime foto del cantiere: 0 e 31');
    // La foto k arriva k ore prima di ORA ed è scattata 5 minuti prima di
    // arrivare: scatto e arrivo vanno nello stesso verso, come in cantiere.
    const scattoDi = k => {
      const t = new Date(ORA - k * 3600000 - 300000);
      const due = n => String(n).padStart(2, '0');
      // 12 cifre, come nella raccolta (AAAAMMGGHHMM).
      return `${t.getFullYear()}${due(t.getMonth() + 1)}${due(t.getDate())}${due(t.getHours())}${due(t.getMinutes())}`;
    };
    const rigaFoto = (k, campi = {}) => {
      const idClient = `c${String(k).padStart(7, '0')}-0000-4000-8000-000000000000`;
      return {
        IdClient: idClient, Commessa: 'MAR', Fase: k % 2 ? 'Strutture' : 'Murature', Piano: k % 3 ? 'P1' : '', Unita: k % 4 ? '' : '1A',
        Prospetto: k % 5 ? '' : 'Nord', Scala: '', Operatore: 'Rosario Incarbone', DataScatto: scattoDi(k),
        Genere: 'foto', Tipo: 'AVANZAMENTO', Created: new Date(ORA - k * 3600000).toISOString(),
        FileRef: `/sites/Prova/FotoCantiere/${idClient}.jpg`, File: { Length: '0' }, ...campi,
      };
    };
    // Messe in archivio dalla più vecchia: l'ordine a video lo deve fare il server.
    for (let k = 31; k >= 1; k--) {
      const riga = rigaFoto(k, k === 2 ? { Genere: 'video' } : {});
      const byte = immagine(640, 480, k);
      riga.File = { Length: String(byte.length) };
      archivio.invii.foto.push(riga);
      archivio.fileFoto.set(riga.FileRef, byte);
    }

    // Dalla 0.48.0 la pagina sta in Foto cantiere (specifica 0.48.0 §1): si apre
    // dal pulsante di Foto e si sceglie il cantiere lì. Il resto è uguale.
    await pagina.goto(`${app.indirizzo}/index.html#/foto/ultime?c=TN1`);
    await aiuto.attendi(pagina, () => /Nessuna foto/.test((document.querySelector('#fc-esito') || {}).textContent || ''), 'cantiere senza foto', 30000);
    registro.controlla('0 foto: la frase «Nessuna foto…», nessuna riga',
      (await pagina.$$('.segn-foto-riga')).length === 0, await pagina.textContent('#fc-esito'));

    await pagina.goto(`${app.indirizzo}/index.html#/foto`);
    await pagina.waitForSelector('#ultime-foto');
    prima = richiesteFoto.length;
    await pagina.click('#ultime-foto');
    await pagina.waitForSelector('#ultime-cantiere');
    await pagina.selectOption('#ultime-cantiere', 'MAR');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.segn-foto-riga').length >= 30
      && document.querySelectorAll('.segn-foto-riga .segn-mini-attesa').length === 0, '30 righe con le miniature', 60000);
    const righe30 = await pagina.$$eval('.segn-foto-riga', x => x.length);
    const testoMostra = await pagina.$eval('#fc-altre', b => (b.classList.contains('nascosto') ? '' : b.textContent.trim()));
    const miniatureCantiere = richiesteFoto.slice(prima).filter(d => d.formato === 'miniatura').length;
    registro.controlla('31 foto: 30 righe e «Mostra altre (1)»', righe30 === 30 && testoMostra === 'Mostra altre (1)', `${righe30} · «${testoMostra}»`);
    const ordine = await pagina.$$eval('.segn-foto-riga', x => x.map(li => Number(li.dataset.id.slice(1, 8))));
    registro.controlla('dalla più recente: la prima riga è la foto arrivata per ultima, poi in fila',
      ordine.every((k, i) => k === i + 1), ordine.slice(0, 6).join(','));
    registro.controlla('miniature chieste solo per le foto: 29 (30 righe, una è il video)', miniatureCantiere === 29, String(miniatureCantiere));
    const video = await pagina.$$eval('.segn-mini-video', x => x.length);
    registro.controlla('il video è una riga senza anteprima', video === 1, String(video));
    const primaRiga = await pagina.$eval('.segn-foto-riga', r => r.innerText.replace(/\s+/g, ' '));
    registro.dice('prima riga', primaRiga);
    registro.controlla('la prima riga porta fase, livello, operatore e data', /Strutture/.test(primaRiga) && /piano/i.test(primaRiga) && !/piano piano/i.test(primaRiga) && /Rosario Incarbone/.test(primaRiga) && /\d\d\/\d\d\/\d{4} alle/.test(primaRiga), primaRiga);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    await schermata(pagina, '03-ultime-foto-del-cantiere');
    await pagina.click('#fc-altre');
    await aiuto.attendi(pagina, () => document.querySelectorAll('.segn-foto-riga').length === 31, '31 righe', 30000);
    registro.controlla('«Mostra altre» porta la 31esima', (await pagina.$$('.segn-foto-riga')).length === 31);
    await pagina.click('.segn-foto-riga button.segn-mini');
    await aiuto.attendi(pagina, () => { const i = document.querySelector('.segn-intera-foto'); return i && i.complete && i.naturalWidth > 0; }, 'foto intera dal cantiere', 30000);
    registro.controlla('dal cantiere la foto intera si apre (640 px)', (await pagina.$eval('.segn-intera-foto', i => i.naturalWidth)) === 640);
    await pagina.click('#intera-indietro');

    modo = 'vecchio';
    await pagina.goto(`${app.indirizzo}/index.html#/foto/ultime?c=MAR&v=2`);
    await aiuto.attendi(pagina, () => (document.querySelector('#fc-esito') || {}).dataset?.caso === 'server_vecchio', 'cantiere con funzioni vecchie', 30000);
    registro.controlla('ultime foto con funzioni vecchie: la frase «non ancora aggiornato»', (await pagina.textContent('#fc-esito')).startsWith(frasi.server_vecchio));
    modo = 'vero';

    registro.titolo('Niente si salva sul telefono');
    const salvato = await pagina.evaluate(async () => {
      let localeConImmagini = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const v = localStorage.getItem(localStorage.key(i)) || '';
        if (/data:image|\/9j\//.test(v)) localeConImmagini += 1;
      }
      let inCache = 0;
      for (const nome of await caches.keys()) {
        const c = await caches.open(nome);
        inCache += (await c.keys()).filter(r => /segnalazioni-elenco/.test(r.url)).length;
      }
      const basi = indexedDB.databases ? (await indexedDB.databases()).map(d => d.name) : [];
      return { localeConImmagini, inCache, basi };
    });
    registro.dice('basi IndexedDB presenti', salvato.basi.join(', ') || 'nessuna');
    registro.controlla('nessuna immagine in localStorage, nessuna risposta in Cache Storage',
      salvato.localeConImmagini === 0 && salvato.inCache === 0, JSON.stringify(salvato));
    const idbDopo = await leggiIdb();
    registro.controlla('IndexedDB: nessun elemento e nessuna immagine in più dopo aver guardato le foto',
      idbDopo.elementi === idbPrima.elementi && idbDopo.immagini === idbPrima.immagini,
      `prima ${JSON.stringify(idbPrima)} · dopo ${JSON.stringify(idbDopo)}`);

    const veri = errori.filter(e => !/Failed to load resource|ERR_INTERNET_DISCONNECTED|net::/.test(e));
    registro.controlla('nessun errore in console', veri.length === 0, veri.join(' | '));
    await contesto.close();
  },
};
