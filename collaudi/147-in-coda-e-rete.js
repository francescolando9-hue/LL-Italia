// Collaudo 147 — «In coda» con la rete, «Si invia appena c’è rete» solo senza (29/12/2026, Responsabile App, sul punto 6
// dei ritocchi). Con la rete presente un elemento può stare in coda lo stesso: aspetta il suo turno (il motore ne manda
// uno per volta), il suo passaggio, o i secondi di «Annulla». Lì la frase della rete sarebbe falsa. Il segnale è
// `navigator.onLine`, lo stesso con cui il motore della coda si ferma (core/coda-invio.js). DATI INVENTATI.
//
// Come si tiene un elemento in coda con la rete: il flow finto riceve e non risponde (`nonRispondere`); il primo resta
// «Invio in corso», il secondo aspetta il suo turno.
//
// PREVISIONE, scritta prima di girarlo sul codice di 8459ca9 (frase della rete sempre):
//   1  Bolle, Foto, Segnalazioni con la rete: il secondo dice «In coda» (rosso su 8459ca9);
//   2  senza rete, senza ricaricare: dice «Si invia appena c’è rete» (verde anche prima);
//   3  tornata la rete: di nuovo «In coda» (rosso su 8459ca9);
//   4  nelle Segnalazioni anche il passaggio che aspetta il suo passaggio e le foto raggruppate seguono la stessa regola;
//   5  in Informazioni la voce segue la stessa regola.
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const RETE = 'Si invia appena c’è rete';
const CODA = 'In coda';
const ARCHIVI = { bolle: ['llitalia-bolle', 'foto'], foto: ['llitalia-foto', 'foto'], segnalazioni: ['llitalia-segnalazioni', 'passi'] };
const BADGE = { bolle: '#lista-coda .badge', foto: '#lista-coda .badge', segnalazioni: '#segn-coda li .badge' };
const NOMI = { bolle: 'Bolle', foto: 'Foto', segnalazioni: 'Segnalazioni' };

module.exports = {
  nome: '«In coda» con la rete, «Si invia appena c’è rete» solo senza',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const { contesto, pagina, errori } = await nuovoTelefono(browser);
    await configura(pagina, app.indirizzo, {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 20 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 20, limiteMB: 20 },
    });
    await aiuto.attendiInstallazione(pagina);
    await pagina.evaluate(s => localStorage.setItem('llitalia.segnalazioni', JSON.stringify(s)),
      { endpoint: flow.endpoint('segnalazioni-ricevitore'), endpointElenco: flow.endpoint('segnalazioni-elenco'), token: 'PROVA' });
    const jpeg = require('fs').readFileSync(materiale('bolla.jpg')).toString('base64');

    const badge = modulo => pagina.$$eval(BADGE[modulo], x => x.map(b => b.textContent.trim()));
    const attendiBadge = (modulo, testo) => aiuto.attendi(pagina, ({ s, t }) => [...document.querySelectorAll(s)].some(b => b.textContent.trim() === t),
      `«${testo}» in ${modulo}`, 6000, { s: BADGE[modulo], t: testo }).catch(() => false);
    const soloQuesta = (testi, quella, altra) => testi.includes(quella) && !testi.includes(altra);

    // Due elementi in coda, scritti nella forma che l'app lascia.
    const inietta = modulo => pagina.evaluate(async ({ archivio: [db, store], modulo, b64 }) => {
      const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
      const aperto = await new Promise((ok, ko) => { const r = indexedDB.open(db); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
      const tx = aperto.transaction(store, 'readwrite');
      for (let i = 0; i < 2; i += 1) {
        const comune = { id: crypto.randomUUID(), stato: 'in_coda', creatoIl: Date.now() - 60000 + i, accodatoIl: Date.now(), tentativi: 0, ultimoErrore: '', inviatoIl: null };
        const suo = modulo === 'bolle'
          ? { foto: blob, byte: blob.size, cantiere: 'MNG', autore: 'Operaio Uno', miniatura: null, impronta: '', qualita: 'ok', motivoQualita: '', nome: `prova${i}.jpg`, fase: '', idServer: null, idBolla: crypto.randomUUID(), pagina: 1, pagine: 1, timestampDispositivo: '2026-12-29T10:00:00+01:00', progressivo: 900 + i }
          : modulo === 'foto'
            ? { foto: blob, byte: blob.size, tipo: 'ARCHIVIO', genere: 'foto', estensione: 'jpg', mime: 'image/jpeg', durata: 0, commessa: 'MNG', fase: 'Cantiere', piano: null, unita: null, prospetto: null, scala: null, autore: 'Operaio Uno', nota: '', nome: `prova${i}.jpg`, dataScatto: '2026-12-29T10:00:00+01:00', scattoStimato: 'NO', urlCaricamento: '', byteInviati: 0, byteCaricati: false, anteprima: blob, timestampDispositivo: '2026-12-29T10:00:00+01:00', progressivo: 900 + i }
            : { azione: 'apertura', idSegnalazione: crypto.randomUUID(), commessa: 'MNG', autore: 'Operaio Uno', titolo: `Segnalazione di prova ${i}`, testo: 'Testo di prova', passaA: 'Operaio Due', foto: [], idRiga: null, esitoServer: '' };
        tx.objectStore(store).put({ ...comune, ...suo });
      }
      await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
      aperto.close();
    }, { archivio: ARCHIVI[modulo], modulo, b64: jpeg });

    const apri = async modulo => {
      await pagina.goto(`${app.indirizzo}/index.html#/${modulo}`);
      await pagina.reload();
      await pagina.waitForSelector('body');
    };

    flow.stato.nonRispondere = true;
    for (const modulo of ['bolle', 'foto', 'segnalazioni']) {
      registro.titolo(`${NOMI[modulo]}: in coda con la rete e senza`);
      await contesto.setOffline(false);
      await apri(modulo);
      await pagina.waitForTimeout(500);
      await inietta(modulo);
      await apri(modulo);
      // Il motore riparte come al ritorno della rete (le Foto non lo avviano da sé all'apertura della pagina).
      await pagina.waitForTimeout(400);
      await pagina.evaluate(() => window.dispatchEvent(new Event('online')));
      await attendiBadge(modulo, 'Invio in corso');
      const con = await badge(modulo);
      registro.controlla(`1. con la rete, chi aspetta il suo turno dice «${CODA}»`, con.includes('Invio in corso') && soloQuesta(con, CODA, RETE), JSON.stringify(con));
      await contesto.setOffline(true);
      await attendiBadge(modulo, RETE);
      const senza = await badge(modulo);
      registro.controlla(`2. senza rete, senza ricaricare, dice «${RETE}»`, soloQuesta(senza, RETE, CODA), JSON.stringify(senza));
      await contesto.setOffline(false);
      await attendiBadge(modulo, CODA);
      const torna = await badge(modulo);
      registro.controlla(`3. tornata la rete, di nuovo «${CODA}»`, soloQuesta(torna, CODA, RETE), JSON.stringify(torna));
    }

    registro.titolo('Segnalazioni: chi aspetta il suo passaggio e le foto raggruppate');
    const righe = () => pagina.evaluate(async () => {
      const m = await import('./modules/segnalazioni/index.js');
      const { MESSAGGIO_ATTESA_PASSO } = await import('./modules/segnalazioni/invio.js');
      const base = { idSegnalazione: 'seg-x', commessa: 'MNG', azionePasso: 'passaggio', idPasso: 'passo-0000001', autore: 'Operaio Uno', foto: [] };
      const div = document.createElement('div');
      div.innerHTML = `<ul>${m.righeCoda([
        { ...base, id: 'passo-0000002', azione: 'passaggio', passaA: 'Operaio Due', stato: 'errore', ultimoErrore: MESSAGGIO_ATTESA_PASSO },
        { ...base, id: 'foto-0000001', azione: 'foto', stato: 'in_coda', ultimoErrore: '' },
        { ...base, id: 'foto-0000002', azione: 'foto', stato: 'in_coda', ultimoErrore: '' },
      ]).join('')}</ul>`;
      return [...div.querySelectorAll('.badge')].map(b => b.textContent.trim());
    });
    const conRete = await righe();
    await contesto.setOffline(true);
    const senzaRete = await righe();
    await contesto.setOffline(false);
    registro.controlla(`4. con la rete due righe «${CODA}», senza due righe «${RETE}»`,
      conRete.length === 2 && conRete.every(t => t === CODA) && senzaRete.length === 2 && senzaRete.every(t => t === RETE), JSON.stringify([conRete, senzaRete]));

    registro.titolo('Informazioni');
    const voci = async () => {
      await pagina.evaluate(() => { location.hash = '#/'; });
      await pagina.waitForSelector('.griglia-moduli');
      await pagina.evaluate(() => { location.hash = '#/informazioni'; });
      await aiuto.attendi(pagina, () => [...document.querySelectorAll('.info-elenco dt')].some(d => d.textContent === 'Bloccate'), 'Informazioni', 10000);
      return pagina.$$eval('.info-elenco dt', x => x.map(d => d.textContent.trim()));
    };
    const infoCon = await voci();
    await contesto.setOffline(true);
    const infoSenza = await voci();
    await contesto.setOffline(false);
    registro.controlla('5. in Informazioni la voce segue la rete', soloQuesta(infoCon, CODA, RETE) && soloQuesta(infoSenza, RETE, CODA), JSON.stringify([infoCon, infoSenza]));

    registro.titolo('Console');
    // Senza rete e col flow muto il browser scrive da sé le richieste non riuscite.
    registro.controllaConsole(errori, ['Failed to load resource', 'ERR_INTERNET_DISCONNECTED']);
    await contesto.close();
    flow.stato.nonRispondere = false;
  },
};
