// Collaudo 165 — i collegamenti di Bolle, Foto cantiere, Riunione e Segnalazioni: ogni oggetto
// nominato porta alla sua pagina, per chiave. DATI INVENTATI; funzioni vere sul banco di
// banco-riunione.js, il Magazzino è una risposta finta con la forma di `magazzino.js`.
//
// PREVISIONE, scritta prima di girarlo (sul codice di prima, 1d7bde8, falliscono tutti i controlli
// che cercano un collegamento; passano solo «nessun collegamento», che lì è sempre vero):
//   1  Bolle inviate: 3 bolle del mese, 3 righe che sono collegamenti con l'IdClient; al tocco la
//      bolla si apre sul posto e l'indirizzo non cambia; lo stesso indirizzo in un'altra scheda la
//      apre, anche di due mesi prima, e il parametro sparisce; una bolla che qui non c'è: una frase;
//   2  dal visore al Magazzino: la testa porta a `#/magazzino/MNG/bolle?bolla=77`, con le parole di
//      prima; 0 letture in più per la seconda bolla dello stesso cantiere; «l'originale» porta allo stesso posto;
//      bolla che il Magazzino non ha, Magazzino che non risponde: 0 collegamenti; al tocco la riga 77
//      del Magazzino è aperta; chi non ha il Magazzino: 0 collegamenti e 0 letture;
//   3  «Già corretta: la sostituisce la n. 3»: porta alla n. 3; in coda la miniatura di una inviata e
//      «Già corretta» portano alla bolla; una bolla non ancora partita: 0 collegamenti;
//   4  Foto, «Oggi»: cantiere → Ultime foto di quel cantiere; miniatura di una inviata, o riletta dal
//      server → la foto intera, con le altre dell'elenco («1 di 2») se è fra le ultime, da sola se è
//      più vecchia; «indietro» chiude la foto e resta l'elenco; video e foto non partite: 0;
//      «Per la riunione» resta testo (al massimo due collegamenti per riga);
//   5  Riunione: 3 carte collegate; al tocco la foto sul posto; dall'indirizzo la foto e poi il
//      parametro sparisce; il titolo del cantiere → solo quel cantiere, dove il titolo non è più un
//      collegamento; una foto non più da vedere: la frase;
//   6  Segnalazioni: titolo del cantiere → il cantiere, col filtro dello stato che resta; nella scheda
//      la commessa; il passo che aspetta → la sua segnalazione;
//   7  a 390, a tocco, ogni collegamento nuovo è largo almeno 56 e si tocca per 56 px di altezza (si
//      guarda chi riceve il tocco, non solo la misura), ad almeno 8 px da ciò che altro si tocca, niente scorrimento di lato, 0 errori in console.
//   1 bis, dalla prima prova: aperta dall'indirizzo, «Bolle inviate» deve avere il suo foglio di stile
//      (visore a tutto schermo); sul codice di prima il visore stava in fondo alla pagina.
const path = require('path');
const { pathToFileURL } = require('url');
const { creaBanco } = require('./banco-riunione');

const PERSONE = [
  { nome: 'Persona Uno', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto', 'segnalazioni', 'magazzino'], ruoli: ['firma', 'apre', 'riceve', 'todo'] },
  { nome: 'Senza Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'] },
];
const PC = { viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false };
const uuid = n => `16500000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const giorno = (mesi = 0) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - mesi); d.setHours(9, 0, 0, 0); return d; };

// 1 e 2: due bolle di MNG; 3 corregge la 2 su MAR; 4 senza foto; 5 di due mesi prima; 6 non partita.
const BOLLE = [
  { n: 1, commessa: 'MNG', foto: true },
  { n: 2, commessa: 'MNG', foto: true, idBolla: uuid(2) },
  { n: 3, commessa: 'MAR', foto: true, idBolla: uuid(2) },
  { n: 5, commessa: 'MNG', foto: false, mesi: 2 },
  { n: 6, commessa: 'MNG', foto: true, stato: 'in_coda' },
];
const F = { a: uuid(101), b: uuid(102), vecchia: uuid(103), video: uuid(104), ferma: uuid(105) };

async function seminaBolle(p, b64) {
  await p.evaluate(async ({ righe, b64 }) => {
    localStorage.setItem('llitalia.bolle', JSON.stringify({ endpoint: 'http://127.0.0.1:9/bolle', token: 'PROVA', conservaUltime: 20 }));
    const coda = await import('./modules/bolle/coda.js');
    await coda.elenca();
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
    const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-bolle'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const metti = (store, valore) => new Promise((ok, ko) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(valore); tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
    for (const r of righe) {
      const inviatoIl = r.quando + r.n * 60000;
      const dataInvio = new Date(inviatoIl).toLocaleString('sv-SE').replace(' ', 'T');
      const comuni = { progressivo: r.n, idBolla: r.idBolla || r.id, pagina: 1, pagine: 1, impronta: '', fase: 'Strutture' };
      if (!r.stato) await metti('storico', { ...comuni, idClient: r.id, commessa: r.commessa, operatore: 'Persona Uno', dataInvio, inviatoIl });
      if (r.foto) {
        await metti('foto', {
          ...comuni, id: r.id, stato: r.stato || 'inviata', foto: blob, miniatura: blob, cantiere: r.commessa, autore: 'Persona Uno', qualita: 'ok', motivoQualita: '',
          nome: `${r.id}.jpg`, timestampDispositivo: dataInvio, creatoIl: Date.now() - 60000 + r.n, accodatoIl: Date.now(), tentativi: 0, ultimoErrore: '',
          inviatoIl: r.stato ? 0 : inviatoIl, idServer: null,
        });
      }
    }
    db.close();
  }, { b64, righe: BOLLE.map(r => ({ ...r, id: uuid(r.n), quando: giorno(r.mesi).getTime() })) });
}

async function seminaFoto(p, b64) {
  await p.evaluate(async ({ F, b64 }) => {
    const coda = await import('./modules/foto/coda.js');
    const ora = Date.now();
    const riga = (idClient, altro = {}) => ({ idClient, commessa: 'MNG', fase: 'Idraulico', operatore: 'Persona Uno', inviatoIl: ora - 1000, ...altro });
    await coda.aggiungiDalServer([riga(F.a), riga(F.b), riga(F.vecchia, { commessa: 'MAR' }), riga(F.video, { genere: 'video' }), riga(F.ferma)], 20);
    const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
    const db = await new Promise((ok, ko) => { const r = indexedDB.open('llitalia-foto'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const store = modo => db.transaction('foto', modo).objectStore('foto');
    const leggi = id => new Promise((ok, ko) => { const r = store('readonly').get(id); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
    const metti = v => new Promise((ok, ko) => { const r = store('readwrite').put(v); r.onsuccess = ok; r.onerror = () => ko(r.error); });
    // `a` e il video hanno la foto sul telefono; `ferma` non è partita; `b` e `vecchia` restano rilette dal server.
    await metti({ ...await leggi(F.a), dalServer: false, foto: blob, anteprima: blob });
    await metti({ ...await leggi(F.video), dalServer: false, foto: blob, anteprima: blob });
    await metti({ ...await leggi(F.ferma), dalServer: false, foto: blob, anteprima: blob, stato: 'errore', ultimoErrore: 'HTTP 400', tentativi: 9 });
    db.close();
  }, { F, b64 });
}

module.exports = {
  nome: 'Collegamenti di Bolle, Foto, Riunione e Segnalazioni: ogni oggetto porta alla sua pagina',
  giorno, uuid, BOLLE, F, PERSONE, seminaBolle, seminaFoto,

  async esegui({ browser, app, flow, registro, aiuto }) {
    const regole = await import(pathToFileURL(path.join(__dirname, '..', 'funzioni', 'src', 'regole.js')).href);
    const banco = await creaBanco({ browser, app, flow, persone: PERSONE });
    const b64 = require('fs').readFileSync(aiuto.materiale('bolla.jpg')).toString('base64');

    // Il Magazzino finto: ha le bolle 1, 2 e 5, non la 3.
    const letture = [];
    let magazzinoRisponde = true;
    const oggi = new Date().toISOString().slice(0, 10);
    const bolleMagazzino = [[77, 1], [78, 2], [79, 5]].map(([id, n]) => ({ id, idClient: uuid(n), scattata: oggi, da: 'Persona Uno', fase: 'Strutture', righe: 2, stato: '' }));
    let ricevitoreRisponde = true;
    let lento = 0;
    let rilette = 0;
    const diPrima = flow.stato.risposte;
    flow.stato.risposte = async (dati, n, url) => {
      if (url.startsWith('/magazzino')) {
        letture.push(`${dati.azione} ${(dati.parametri || {}).commessa || ''}`);
        if (!magazzinoRisponde) return { stato: 500, corpo: { esito: 'errore_lista', lista: 'bolle' } };
        const { commessa } = dati.parametri || {};
        return { stato: 200, corpo: { esito: 'ok', commessa, bolle: commessa === 'MNG' ? bolleMagazzino : [], ordini: [], carichi: [], cantieri: [], troncato: false, letto: new Date().toISOString() } };
      }
      // La bolla 6 resta in coda: il banco non ha chi riceve le bolle, e un 401 toglierebbe la registrazione.
      if (url.startsWith('/bolle')) return { stato: 500, corpo: {} };
      if (url.startsWith('/segnalazioni-ricevitore')) {
        if (!ricevitoreRisponde) return { stato: 500, corpo: { esito: 'errore_lettura' } };
        return regole.riceviPasso(dati, banco.raccolta, { token: banco.TOKEN, identita: banco.identita });
      }
      if (lento && !url.startsWith('/accesso')) { rilette += 1; await new Promise(r => setTimeout(r, lento)); }
      return diPrima(dati, n, url);
    };

    const t = await banco.telefono('Persona Uno');
    const p = t.pagina;
    await seminaBolle(p, b64);
    const href = (sel, dove = p) => dove.$eval(sel, e => (e.tagName === 'A' ? e.getAttribute('href') : '')).catch(() => '');
    const attendi = (funzione, cosa, argomento, dove = p) => aiuto.attendi(dove, funzione, cosa, 8000, argomento).then(() => true, () => false);
    const hash = (dove = p) => dove.evaluate(() => location.hash);
    const tocca = (sel, dove = p) => dove.click(sel, { timeout: 3000 }).then(() => true, () => false);
    const bassi = [];
    // Ogni collegamento nuovo a video: a 27 px sopra e sotto il centro il tocco è ancora suo.
    const misura = async (nome, sel) => {
      const esiti = await p.evaluate(s => [...document.querySelectorAll(s)].map(e => {
        e.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = e.getBoundingClientRect();
        const suo = y => { const n = document.elementFromPoint(r.x + Math.min(20, r.width / 2), y); return Boolean(n && e.contains(n)); };
        const alto = Math.round(r.height); const largo = Math.round(r.width);
        // Chi altro si tocca non è più vicino di 8 px. Fuori: le righe di un elenco, che si toccano fra
        // loro, ciò che sta dietro al visore, e «Correggi» e «Riprova» (vincono loro: si guarda sotto).
        const vicini = [...document.querySelectorAll('a, button, select, input, textarea, summary')].filter(n => n !== e && !n.contains(e) && !e.contains(n) && n.checkVisibility() && n.offsetWidth && !n.matches('.bolle-riga, .segn-riga, .foto-azioni *') && !(e.closest('#visore') && !n.closest('#visore'))).filter(n => {
          const q = n.getBoundingClientRect();
          return q.left < r.right + 7.5 && q.right > r.left - 7.5 && q.top < r.bottom + 7.5 && q.bottom > r.top - 7.5;
        }).map(n => { const q = n.getBoundingClientRect(); return `${n.tagName}.${n.className}#${n.id} sopra ${Math.round(r.top - q.bottom)} sotto ${Math.round(q.top - r.bottom)}`; });
        const tocca = suo(r.top + 1) && suo(r.bottom - 1);
        return alto >= 56 && largo >= 56 && tocca && vicini.length === 0 ? '' : `${largo}×${alto} ${tocca} ${vicini}`;
      }), sel);
      if (esiti.length === 0 || esiti.some(Boolean)) bassi.push(`${nome}: ${esiti.filter(Boolean).join(', ') || 'assente'}`);
    };
    const largo = [];
    const diLato = async nome => { if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)) largo.push(nome); };
    const altraScheda = async indirizzo => { const q = await t.contesto.newPage(); await q.goto(`${app.indirizzo}/index.html${indirizzo}`); return q; };

    // --- 1 ------------------------------------------------------------------------------------
    registro.titolo('1 · Bolle inviate: l’indirizzo di una bolla');
    await banco.vai(t, '#/bolle/storico', '.bolle-riga[data-id]');
    const righe = await p.$$eval('.bolle-riga[data-id]', x => x.map(e => ({ href: e.getAttribute('href'), id: e.dataset.id })));
    registro.controlla('3 righe, 3 collegamenti con l’IdClient', righe.length === 3 && righe.every(r => r.href === `#/bolle/storico?bolla=${r.id}`), JSON.stringify(righe));
    await misura('riga dello storico', '.bolle-riga[data-id]');
    await tocca(`.bolle-riga[data-id="${uuid(1)}"]`);
    registro.controlla('al tocco si apre sul posto, e l’indirizzo non cambia', await attendi(() => Boolean(document.querySelector('#visore:not(.nascosto) img')), 'visore') && await hash() === '#/bolle/storico', await hash());
    registro.controlla('il visore è a tutto schermo', await p.$eval('#visore', e => { const r = e.getBoundingClientRect(); return r.top === 0 && Math.round(r.height) === innerHeight; }));
    const vecchia = await altraScheda(`#/bolle/storico?bolla=${uuid(5)}`);
    const aperta = await attendi(() => /n\. 5/.test((document.querySelector('.bolle-riga-testa') || {}).textContent || ''), 'bolla dall’indirizzo', null, vecchia);
    registro.controlla('dall’indirizzo, in un’altra scheda, la bolla di due mesi prima; poi il parametro sparisce', aperta && await hash(vecchia) === '#/bolle/storico', await hash(vecchia));
    await vecchia.close();
    const ignota = await altraScheda(`#/bolle/storico?bolla=${uuid(999)}`);
    registro.controlla('una bolla che qui non c’è: la frase, nessun visore', await attendi(() => /non è nello storico di questo telefono/.test(document.body.innerText), 'frase', null, ignota)
      && await ignota.$eval('#visore', e => e.classList.contains('nascosto')));
    await ignota.close();

    // --- 2 ------------------------------------------------------------------------------------
    registro.titolo('2 · Dalla bolla al Magazzino');
    const versoMagazzino = () => attendi(() => Boolean(document.querySelector('a.bolle-riga-testa')), 'testa collegata');
    registro.controlla('la testa del visore porta alla bolla 77 di MNG', await versoMagazzino() && await href('.bolle-riga-testa') === '#/magazzino/MNG/bolle?bolla=77', await href('.bolle-riga-testa'));
    const testoTesta = await p.$eval('.bolle-riga-testa', e => e.innerText.replace(/\s+/g, ' ').trim());
    registro.controlla('le parole sono quelle di prima', /^\d\d:\d\d n\. 1 .*Strutture Persona Uno$/.test(testoTesta), testoTesta);
    await misura('testa del visore', '.bolle-riga-testa');
    await diLato('visore');
    await tocca('#chiudi-visore');
    const primaLettura = letture.length;
    await tocca(`.bolle-riga[data-id="${uuid(2)}"]`);
    registro.controlla('la seconda di MNG porta alla 78, senza un’altra lettura', await versoMagazzino() && await href('.bolle-riga-testa') === '#/magazzino/MNG/bolle?bolla=78' && letture.length === primaLettura, letture.join(' | '));

    registro.titolo('3 · «Già corretta» e la coda');
    registro.controlla('«la n. 3» è collegata alla bolla 3', await href('#riquadro-gia-corretta a') === `#/bolle/storico?bolla=${uuid(3)}`, await href('#riquadro-gia-corretta a'));
    await misura('già corretta, visore', '#riquadro-gia-corretta a');
    await tocca('#riquadro-gia-corretta a');
    registro.controlla('al tocco si apre la n. 3', await attendi(() => /n\. 3/.test((document.querySelector('.bolle-riga-testa') || {}).textContent || ''), 'bolla 3'));
    await p.waitForTimeout(1200);
    registro.controlla('una bolla che il Magazzino non ha: letto, 0 collegamenti', letture.includes('bolle MAR') && await p.$('a.bolle-riga-testa') === null, letture.join(' | '));
    await banco.vai(t, `#/bolle/storico?bolla=${uuid(5)}`, '#visore:not(.nascosto)');
    registro.controlla('senza foto sul telefono, «l’originale» porta alla bolla 79', await attendi(() => Boolean(document.querySelector('#visore-contenuto a')), 'originale') && await href('#visore-contenuto a') === '#/magazzino/MNG/bolle?bolla=79', await href('#visore-contenuto a'));
    await misura('l’originale', '#visore-contenuto a');
    await tocca('#visore-contenuto a');
    registro.controlla('al tocco la riga 79 del Magazzino è aperta, con la foto della bolla', await attendi(() => { const r = document.querySelector('[data-bolla="79"]'); return r && r.getAttribute('aria-expanded') === 'true' && document.querySelector('[data-foto-bolla="79"]'); }, 'riga 79'));
    await p.goBack();
    registro.controlla('«indietro» torna allo storico', await attendi(() => location.hash === '#/bolle/storico' && document.querySelector('#elenco-storico'), 'storico'), await hash());
    magazzinoRisponde = false;
    await banco.vai(t, `#/bolle/storico?bolla=${uuid(1)}`, '#visore:not(.nascosto) img');
    await p.waitForTimeout(1500);
    registro.controlla('Magazzino che non risponde: 0 collegamenti, la bolla si vede', await p.$('a.bolle-riga-testa') === null && await p.$('#visore img') !== null);
    magazzinoRisponde = true;
    await banco.vai(t, '#/bolle', '#lista-coda .bolle-voce');
    const coda = await p.$$eval('#lista-coda .bolle-voce', x => x.map(v => [...v.querySelectorAll('a')].map(a => a.getAttribute('href'))));
    const conCoda = coda.flat().filter(h => /storico\?bolla=/.test(h));
    registro.controlla('in coda: 3 miniature e 1 «Già corretta» collegate, la non partita no', coda.length === 4 && conCoda.length === 4 && conCoda.filter(h => h.endsWith(uuid(3))).length === 2 && !conCoda.some(h => h.endsWith(uuid(6))), JSON.stringify(coda));
    await misura('miniatura in coda', '#lista-coda a.bolle-apri');
    await misura('già corretta, coda', '#lista-coda .bolle-gia-corretta a');
    await diLato('Bolle');

    const senza = await banco.telefono('Senza Magazzino');
    // La semina accende il Magazzino a ogni persona: qui si spegne, come dal gestionale.
    const chi = (await banco.identita.elencoPersone()).find(x => x.nome === 'Senza Magazzino');
    await banco.identita.salvaPersona({ ...chi, moduli: chi.moduli.filter(m => m !== 'magazzino') });
    await senza.pagina.evaluate(async () => { await (await import('./core/accesso.js')).aggiornaAccesso(); });
    // Storico vuoto, si rilegge dal server; intanto si va altrove: la risposta non tocca la pagina nuova.
    lento = 2500;
    await senza.pagina.goto(`${app.indirizzo}/index.html#/bolle/storico?bolla=${uuid(1)}`);
    await senza.pagina.reload();
    await senza.pagina.waitForSelector('#elenco-storico');
    await senza.pagina.waitForTimeout(500);
    await senza.pagina.evaluate(() => { location.hash = '#/bolle?prova=1'; });
    await senza.pagina.waitForTimeout(3500);
    registro.controlla('bolla chiesta e intanto cambiata pagina: l’indirizzo nuovo resta, nessuna frase', rilette > 0 && await hash(senza.pagina) === '#/bolle?prova=1'
      && !/non è nello storico/.test(await senza.pagina.evaluate(() => document.body.innerText)), `${rilette} riletture, ${await hash(senza.pagina)}`);
    lento = 0;
    await seminaBolle(senza.pagina, b64);
    const lettePrima = letture.length;
    await banco.vai(senza, `#/bolle/storico?bolla=${uuid(1)}`, '#visore:not(.nascosto) img').catch(() => {});
    await senza.pagina.waitForTimeout(1200);
    registro.controlla('chi non ha il Magazzino: bolla aperta, 0 collegamenti, 0 letture', await senza.pagina.$('#visore:not(.nascosto) img') !== null && await senza.pagina.$('a.bolle-riga-testa') === null && letture.length === lettePrima, String(letture.length - lettePrima));
    await senza.contesto.close();

    // --- 4 ------------------------------------------------------------------------------------
    registro.titolo('4 · Foto cantiere, «Oggi»');
    banco.segnata({ idFoto: F.a, commessa: 'MNG', riga: 'Diametro diverso?', minutiFa: 3 });
    banco.arriva(F.b, { Commessa: 'MNG', scattata: new Date(Date.now() - 600000), giorniFa: 0.01 });
    banco.arriva(F.vecchia, { Commessa: 'MAR', giorniFa: 20 });
    // `ferma` resta sul telefono: il flusso delle foto non risponde.
    banco.fotoPassano = false;
    await seminaFoto(p, b64);
    await banco.vai(t, '#/foto', '#lista-coda .foto-voce');
    await attendi(() => /Diametro diverso/.test(document.querySelector('#lista-coda').innerText), 'segno letto');
    const voci = await p.$$eval('#lista-coda .foto-voce', x => x.map(v => ({
      id: (v.querySelector('.riu-oggi') || { dataset: {} }).dataset.id || '',
      cantiere: (v.querySelector('a.coda-cantiere') || { getAttribute: () => '' }).getAttribute('href'),
      foto: (v.querySelector('a.foto-apri') || { getAttribute: () => '' }).getAttribute('href'),
      segno: Boolean(v.querySelector('.riu-detta')), collegamenti: v.querySelectorAll('a').length,
    })));
    const voce = id => voci.find(v => v.id === id) || {};
    registro.controlla('5 righe, 5 cantieri collegati alle Ultime foto', voci.length === 5 && voci.every(v => /^#\/foto\/ultime\?c=(MNG|MAR)$/.test(v.cantiere)), JSON.stringify(voci.map(v => v.cantiere)));
    registro.controlla('3 foto collegate (anche rilette dal server); video e non partita no', voci.filter(v => v.foto).length === 3
      && voce(F.a).foto === `#/foto/ultime?c=MNG&foto=${F.a}` && voce(F.b).foto === `#/foto/ultime?c=MNG&foto=${F.b}` && voce(F.vecchia).foto === `#/foto/ultime?c=MAR&foto=${F.vecchia}`, JSON.stringify(voci.map(v => v.foto)));
    registro.controlla('«Per la riunione» resta testo: al massimo due collegamenti per riga', voce(F.a).segno && voci.every(v => v.collegamenti <= 2), JSON.stringify(voci.map(v => v.collegamenti)));
    await misura('cantiere in Oggi', '#lista-coda a.coda-cantiere');
    await misura('foto in Oggi', '#lista-coda a.foto-apri');
    const coperti = await p.evaluate(() => [...document.querySelectorAll('#lista-coda .foto-azioni .btn')].map(b => {
      b.scrollIntoView({ block: 'center', behavior: 'instant' });
      const q = b.getBoundingClientRect();
      return [q.top + 3, q.top + q.height / 2, q.bottom - 3].every(y => b.contains(document.elementFromPoint(q.left + q.width / 2, y)));
    }));
    registro.controlla('«Correggi» e «Riprova» prendono il tocco su tutta l’altezza', coperti.length > 0 && coperti.every(Boolean), JSON.stringify(coperti));
    await diLato('Foto');
    await tocca(`#lista-coda a.foto-apri[href$="${F.a}"]`);
    registro.controlla('la foto si apre intera, «1 di 2» con le ultime del cantiere', await attendi(() => document.querySelector('.segn-intera-foto') && document.querySelector('#intera-posizione').textContent === '1 di 2', 'foto intera'), await p.$eval('#intera-posizione', e => e.textContent).catch(() => 'nessun visore'));
    registro.controlla('l’indirizzo resta quello del cantiere', await hash() === '#/foto/ultime?c=MNG', await hash());
    await p.goBack();
    registro.controlla('«indietro» chiude la foto e resta l’elenco', await attendi(() => !document.querySelector('.segn-intera') && location.hash === '#/foto/ultime?c=MNG' && document.querySelectorAll('.segn-foto-riga').length === 2, 'elenco'), await hash());
    await p.goBack();
    registro.controlla('e poi torna a Foto', await attendi(() => location.hash === '#/foto', 'Foto'), await hash());
    await banco.vai(t, `#/foto/ultime?c=MAR&foto=${F.vecchia}`, '#fc-esito');
    registro.controlla('una foto di 20 giorni fa si apre da sola', await attendi(() => document.querySelector('.segn-intera-foto') && document.querySelector('#intera-posizione').textContent === '', 'foto vecchia'));

    // --- 5 ------------------------------------------------------------------------------------
    registro.titolo('5 · Riunione');
    const r2 = banco.segnata({ commessa: 'MNG', riga: 'Seconda', minutiFa: 8 });
    const r3 = banco.segnata({ commessa: 'SNZ2.2', riga: 'Terza', minutiFa: 9 });
    await banco.vai(t, '#/riunione', '.riu-foto');
    const carte = await p.$$eval('.riu-foto', x => x.map(li => [li.dataset.id, (li.querySelector('a.riu-apri') || { getAttribute: () => '' }).getAttribute('href')]));
    registro.controlla('3 carte, ognuna col suo indirizzo', carte.length === 3 && carte.every(([id, h]) => h === `#/riunione?foto=${id}`), JSON.stringify(carte));
    registro.controlla('i titoli dei cantieri sono collegati', JSON.stringify(await p.$$eval('.riu-gruppo > h2 a', x => x.map(a => a.getAttribute('href')))) === '["#/riunione?c=MNG","#/riunione?c=SNZ2.2"]');
    await misura('titolo in Riunione', '.riu-gruppo > h2 a');
    await diLato('Riunione');
    await tocca(`.riu-foto[data-id="${r2}"] .riu-apri`);
    registro.controlla('al tocco la foto sul posto, «2 di 3»', await attendi(() => document.querySelector('.segn-intera-foto') && document.querySelector('#intera-posizione').textContent === '2 di 3', 'foto') && await hash() === '#/riunione', await hash());
    await p.goBack();
    await attendi(() => !document.querySelector('.segn-intera'), 'visore chiuso');
    await tocca('.riu-gruppo > h2 a[href$="SNZ2.2"]');
    registro.controlla('il titolo porta al suo cantiere: 1 foto, titolo non più collegato', await attendi(() => location.hash === '#/riunione?c=SNZ2.2' && document.querySelectorAll('.riu-foto').length === 1 && !document.querySelector('.riu-gruppo > h2 a'), 'cantiere'), await hash());
    const daIndirizzo = await altraScheda(`#/riunione?c=SNZ2.2&foto=${r3}`);
    registro.controlla('dall’indirizzo, in un’altra scheda, la foto si apre e il parametro sparisce', await attendi(() => Boolean(document.querySelector('.segn-intera-foto')), 'foto da indirizzo', null, daIndirizzo) && await hash(daIndirizzo) === '#/riunione?c=SNZ2.2', await hash(daIndirizzo));
    await daIndirizzo.close();
    await banco.vai(t, `#/riunione?foto=${uuid(999)}`, '.riu-foto');
    registro.controlla('una foto non più da vedere: la frase, nessun visore', await attendi(() => /Non è più fra le foto da vedere/.test(document.querySelector('#riu-fatto-pagina').innerText), 'frase') && await p.$('.segn-intera') === null);

    // --- 6 ------------------------------------------------------------------------------------
    registro.titolo('6 · Segnalazioni');
    const passo = campi => p.evaluate(async c => {
      const a = await import('./core/accesso.js');
      const s = JSON.parse(localStorage.getItem('llitalia.segnalazioni'));
      const corpo = await a.conFirma({
        token: s.token, passaA: '', titolo: 'x', testo: 'Prova', commessa: 'MAR', ambito: 'Alloggio', piano: '', unita: '1A', parteComune: '',
        dataIntervento: new Date().toISOString(), idDispositivo: 'dispositivo-prova-165', versioneApp: '0.0.0', foto: [], ...c,
      }, 'segnalazioni');
      return (await fetch(s.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) })).status;
    }, campi);
    const aperte = [
      await passo({ idClient: uuid(201), idSegnalazione: 'seg-165-a', azione: 'apertura', titolo: 'Porta che striscia' }),
      await passo({ idClient: uuid(202), idSegnalazione: 'seg-165-b', azione: 'apertura', titolo: 'Citofono muto', commessa: 'MNG' }),
    ];
    registro.controlla('2 segnalazioni accettate', aperte.every(s => s === 200), aperte.join(','));
    ricevitoreRisponde = false;
    await banco.vai(t, '#/segnalazioni', '#aggiorna');
    await tocca('#aggiorna');
    await attendi(() => document.querySelectorAll('#pc-gruppi .segn-riga').length === 2, 'elenco letto');
    await p.evaluate(async () => {
      const coda = await import('./modules/segnalazioni/coda.js');
      await coda.accoda({ idSegnalazione: 'seg-165-a', autore: 'Persona Uno', commessa: 'MAR', azione: 'passaggio', passaA: 'Persona Uno', testo: 'Guarda tu', partireDopo: Date.now() + 600000, foto: [] });
    });
    await banco.vai(t, '#/segnalazioni', '#segn-coda');
    registro.controlla('il passo che aspetta porta alla sua segnalazione', await href('#segn-coda .segn-passo a') === '#/segnalazioni/scheda?id=seg-165-a', await href('#segn-coda .segn-passo a'));
    const titoli = await p.$$eval('.segn-tocca-cantiere h3 a', x => x.map(a => a.getAttribute('href')).sort());
    registro.controlla('i titoli dei cantieri sono collegati', JSON.stringify(titoli) === '["#/segnalazioni/cantiere?c=MAR","#/segnalazioni/cantiere?c=MNG"]', JSON.stringify(titoli));
    await misura('titolo del cantiere', '.segn-tocca-cantiere h3 a');
    await misura('passo che aspetta', '#segn-coda .segn-passo a');
    await diLato('Segnalazioni');
    await p.selectOption('#pc-f-stato', 'Tutte');
    await p.waitForTimeout(400);
    await tocca('.segn-tocca-cantiere h3 a[href$="MNG"]');
    registro.controlla('al tocco il solo MNG, col filtro «Tutte» che resta, titolo non più collegato',
      await attendi(() => location.hash === '#/segnalazioni/cantiere?c=MNG' && document.querySelector('#pc-f-commessa').value === 'MNG' && document.querySelector('#pc-f-stato').value === 'Tutte'
        && document.querySelectorAll('#pc-gruppi .segn-riga').length === 1 && !document.querySelector('.segn-tocca-cantiere h3 a'), 'cantiere'), await hash());
    // Di nuovo «tutti» dal menù, con l'indirizzo che dice ancora MNG: il titolo filtra lo stesso.
    await p.selectOption('#pc-f-commessa', '');
    await attendi(() => document.querySelectorAll('.segn-tocca-cantiere h3 a').length === 2, 'tutti');
    await tocca('.segn-tocca-cantiere h3 a[href$="MNG"]');
    registro.controlla('anche se l’indirizzo è già quello', await attendi(() => document.querySelector('#pc-f-commessa').value === 'MNG' && document.querySelectorAll('#pc-gruppi .segn-riga').length === 1, 'filtrato'));
    await banco.vai(t, '#/segnalazioni/scheda?id=seg-165-a', '#segn-titolo-scheda');
    registro.controlla('nella scheda la commessa porta al cantiere', await href('.segn-dove a') === '#/segnalazioni/cantiere?c=MAR' && /^MAR · /.test(await p.$eval('.segn-dove', e => e.innerText)), await href('.segn-dove a'));
    await misura('commessa nella scheda', '.segn-dove a');
    const pc = await banco.telefono('Persona Uno', PC);
    await banco.vai(pc, '#/segnalazioni', '#aggiorna');
    await tocca('#aggiorna', pc.pagina);
    await banco.vai(pc, '#/segnalazioni/scheda?id=seg-165-a', '.pc-scheda-testa');
    registro.controlla('lo stesso da PC', await href('.pc-scheda-testa .segn-dove a', pc.pagina) === '#/segnalazioni/cantiere?c=MAR');
    await pc.contesto.close();

    // --- 7 ------------------------------------------------------------------------------------
    registro.titolo('7 · Telefono e console');
    registro.controlla('ogni collegamento nuovo si tocca per 56 px', bassi.length === 0, bassi.join(' | '));
    registro.controlla('niente scorrimento di lato', largo.length === 0, largo.join(', '));
    const veri = t.errori.filter(x => !/Failed to load resource/.test(x));
    registro.controlla('0 errori in console', veri.length === 0, veri.join(' | ').slice(0, 300));
    await t.contesto.close();
  },
};
