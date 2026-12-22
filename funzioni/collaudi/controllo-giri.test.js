// Il controllo a orario dei giri e la sua notifica (src/controllo-giri.js) con la regola
// unica (src/attese-giri.js). Orologio finto, dati inventati, nessuna notifica vera.
//
// PREVISIONE, scritta il 22/12/2026 alle 16:47, prima del codice (ore di Roma; tolleranza
// 30 minuti; un controllo ogni 15):
//   1  puntuale (attesa 16:00, corsa 16:00:03, riga alle 16:20): 0 notifiche
//   2  in ritardo sotto soglia (16:15, nessuna riga): 0
//   3  in ritardo sopra soglia (16:30, nessuna riga): 1, «entro le 16:30»
//   4  mai partito, cadenza 24 ore, acceso da 24h15: 0; da 24h30: 1
//   5  guasto (ultima corsa «Fermo»): 1 al controllo dopo
//   6  rientrato: 1 di rientro, poi 0
//   7  stesso guasto a due controlli di fila: 1 in tutto
//   8a fatture (mer 16:00; ven 08:00, 10:00, 16:00), 288 controlli, tutte puntuali: 0
//   8b come 8a, manca il venerdì alle 10:00: 2, guasto alle 10:30 e rientro alle 16:30
//   9  database muto per 45 minuti: 0; per 75: 1 dopo 60 minuti e 1 al rientro; 0 sui giri
//   10a di notte «a qualsiasi ora», guasto alle 22:30: 1 alle 22:30
//   10b «dalle 07:00»: 0 fino alle 06:45, 1 alle 07:00
//   10c guasto e rientro nella stessa notte: 1 sola alle 07:00, «già rientrato»
//   11 invio rifiutato e poi riuscito: battito «Fermo», 1 consegnata in tutto
//   12 memoria che non si legge: 0, battito «Fermo»
//   13 impostazione assente o app trasferita: 0 letture, 0 scritture, 0 notifiche
//   14 nessun dispositivo iscritto: battito «Fermo» anche coi giri a posto
//   15 giro spento: 0
//   16 tre giri fermi insieme: 1 notifica coi tre nomi
//   17 due notifiche di seguito: etichette diverse
// Parole nuove del Designer, previsione scritta il 22/12/2026 alle 17:44, prima del codice:
//   5  «Giro in errore: …»; 16 «3 giri chiedono attenzione», «Chiedono attenzione: Due, Tre, Uno.»
//      (nell'ordine in cui arrivano) e, con un guasto e un rientro, «1 giro chiede attenzione»;
//   14 riepilogo del controllo: «1 giro seguito, nessuno chiede attenzione.»; con uno o due
//      guasti «1 chiede attenzione», «2 chiedono attenzione»
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  creaControlloGiri, silenzioDa, inSilenzio, destinatariDa, notificheAttive, componi,
} from '../src/controllo-giri.js';
import { creaArchivioAttese, BATTITO } from '../src/archivio-attese.js';
import { creaDatabaseGiri } from '../src/liste-giri.js';
import { chiaveGiro, valuta } from '../src/attese-giri.js';
import { creaNotifiche } from '../src/notifiche.js';
import { generaChiaviVapid } from '../src/webpush.js';
import { creaTabellaInMemoria, creaIscrizioniInMemoria } from '../src/tabelle.js';
import { creaDatabaseFinto } from './database-finto.js';

const MIN = 60000;
const ORA = 60 * MIN;
// L'ora di Roma a dicembre è UTC+1. Mercoledì 9 e venerdì 11 dicembre 2026.
const roma = (giorno, ora) => Date.parse(`2026-12-${String(giorno).padStart(2, '0')}T${ora}:00+01:00`);
const MERCOLEDI = roma(9, '16:00');
const CHI = 'Persona di prova';
const chiaviDiProva = { ...generaChiaviVapid(), soggetto: 'mailto:prova@esempio.invalid' };

function banco({ giri = [], righe = [], imp = {}, dispositivi = 1, chiavi = chiaviDiProva } = {}) {
  const stato = { adesso: MERCOLEDI, invio: 201, guastoDb: null };
  const db = creaDatabaseFinto({ righe, attesi: giri });
  const interroga = async (...a) => { if (stato.guastoDb) throw stato.guastoDb; return db.interroga(...a); };
  const memoria = creaTabellaInMemoria();
  const iscrizioni = creaIscrizioniInMemoria();
  for (let i = 0; i < dispositivi; i += 1) void iscrizioni.salva(CHI, `disp-prova-000${i}`, { endpoint: `https://fcm.googleapis.com/prova/${i}`, keys: { p256dh: 'x', auth: 'y' } });
  const mandate = [];
  const errori = [];
  const registra = (p, e) => errori.push(`${p}: ${e && e.message}`);
  // Le notifiche vere dell'app, col solo invio finto: nessuna rete.
  const notifiche = creaNotifiche({
    iscrizioni, registra, chiavi,
    inviaPush: async (_i, testo) => {
      const s = stato.invio;
      if (s >= 200 && s < 300) mandate.push({ quando: stato.adesso, ...JSON.parse(testo) });
      return s;
    },
  });
  const impostazioni = { attive: 'attive', a: CHI, silenzio: '', ...imp };
  const controllo = creaControlloGiri({
    corse: creaDatabaseGiri({ interroga }), attese: creaArchivioAttese({ interroga }), memoria, notifiche, iscrizioni,
    impostazioni: () => impostazioni, registra, ora: () => stato.adesso,
  });
  return {
    db, memoria, iscrizioni, mandate, errori, stato, impostazioni,
    async a(istante) { stato.adesso = istante; return controllo.controlla(); },
    // Un controllo ogni 15 minuti, estremi compresi; `prima` cambia i dati a ogni passo.
    async da(inizio, fine, prima = () => {}) {
      const esiti = [];
      for (let t = inizio; t <= fine; t += 15 * MIN) { prima(t); esiti.push(await this.a(t)); }
      return esiti;
    },
  };
}

let id = 0;
const corsa = (giro, inizio, { esito = 'Ok', durata = 20, area = 'Prova', ...altro } = {}) => ({
  ID: ++id, Title: `${area}|${giro}|${inizio}`, Area: area, Giro: giro, Inizio: new Date(inizio).toISOString(), Fine: new Date(inizio + durata * MIN).toISOString(),
  Esito: esito, Riepilogo: '', DaFare: '', UltimoAggiornamento: new Date(inizio + durata * MIN).toISOString(), CadenzaOre: 24, ...altro,
});
const atteso = (giro, attese, altro = {}) => ({
  Area: 'Prova', Giro: giro, Pc: 'PC 24/7', TolleranzaMinuti: 30, CadenzaOre: null, Acceso: true, AttivoDal: new Date(roma(1, '00:00')), attese, ...altro,
});
const ore = m => m.map(x => new Date(x.quando).toLocaleString('it-IT', { timeZone: 'Europe/Rome', weekday: 'short', hour: '2-digit', minute: '2-digit' }));

test('1–2–3 · puntuale, in ritardo sotto soglia, in ritardo sopra soglia', async () => {
  const domani = MERCOLEDI + 24 * ORA;
  const puntuale = banco({ giri: [atteso('Giro', [MERCOLEDI, domani])] });
  await puntuale.da(MERCOLEDI, MERCOLEDI + 2 * ORA, t => { if (t === MERCOLEDI + 30 * MIN) puntuale.db.righe.push(corsa('Giro', MERCOLEDI + 3000)); });
  assert.equal(puntuale.mandate.length, 0);
  const tardi = banco({ giri: [atteso('Giro', [MERCOLEDI, domani])], righe: [corsa('Giro', MERCOLEDI - 24 * ORA)] });
  await tardi.a(MERCOLEDI + 15 * MIN);
  assert.equal(tardi.mandate.length, 0);
  await tardi.a(MERCOLEDI + 30 * MIN);
  assert.equal(tardi.mandate.length, 1);
  assert.equal(tardi.mandate[0].titolo, 'Giro senza esito: Giro');
  assert.match(tardi.mandate[0].testo, /entro le 16:30 del 09\/12 e non è arrivato/);
  assert.equal(tardi.mandate[0].url, '#/giri');
});

test('4 · mai partito', async () => {
  const b = banco({ giri: [atteso('Nuovo', [], { CadenzaOre: 24, AttivoDal: new Date(MERCOLEDI) })] });
  await b.a(MERCOLEDI + 24 * ORA + 15 * MIN);
  assert.equal(b.mandate.length, 0);
  await b.a(MERCOLEDI + 24 * ORA + 30 * MIN);
  assert.equal(b.mandate.length, 1);
  assert.match(b.mandate[0].testo, /Non ha mai scritto un esito/);
  // Lo stesso con le partenze previste al posto della cadenza.
  const c = banco({ giri: [atteso('Nuovo', [MERCOLEDI])] });
  await c.da(MERCOLEDI, MERCOLEDI + ORA);
  assert.deepEqual([c.mandate.length, ore(c.mandate)[0]], [1, 'mer 16:30']);
});

test('5–6–7 · guasto, lo stesso guasto non si ripete, rientro', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI, MERCOLEDI + 24 * ORA])], righe: [corsa('Giro', MERCOLEDI, { esito: 'Fermo', DaFare: 'Controllare la cartella' })] });
  await b.a(MERCOLEDI + 30 * MIN);
  assert.equal(b.mandate.length, 1);
  assert.deepEqual([b.mandate[0].titolo, b.mandate[0].testo], ['Giro in errore: Giro', 'Prova. Controllare la cartella']);
  await b.a(MERCOLEDI + 45 * MIN);
  assert.equal(b.mandate.length, 1, 'il secondo controllo tace');
  b.db.righe.push(corsa('Giro', MERCOLEDI + 60 * MIN));
  await b.a(MERCOLEDI + 90 * MIN);
  assert.equal(b.mandate.length, 2);
  assert.equal(b.mandate[1].titolo, 'Rientrato: Giro');
  await b.da(MERCOLEDI + 105 * MIN, MERCOLEDI + 5 * ORA);
  assert.equal(b.mandate.length, 2);
  // «Con avvisi» resta nella Home.
  b.db.righe.push(corsa('Giro', MERCOLEDI + 6 * ORA, { esito: 'Con avvisi' }));
  await b.a(MERCOLEDI + 7 * ORA);
  assert.equal(b.mandate.length, 2);
  // Un guasto nuovo, dopo un rientro già detto, si dice.
  b.db.righe.push(corsa('Giro', MERCOLEDI + 8 * ORA, { esito: 'Fermo' }));
  await b.a(MERCOLEDI + 9 * ORA);
  assert.equal(b.mandate.length, 3);
});

// Il controllo sul PC scrive, a ogni mezz'ora, la prossima partenza che Windows gli dà.
const PARTENZE = [roma(9, '16:00'), roma(11, '08:00'), roma(11, '10:00'), roma(11, '16:00'), roma(16, '16:00')];
async function settimana({ salta = null } = {}) {
  const b = banco({ giri: [atteso('Fatture di prova', [])], righe: [corsa('Fatture di prova', roma(4, '16:00'))] });
  const attese = b.db.attesi[0].attese;
  const esiti = await b.da(roma(9, '00:00'), roma(12, '00:00') - 15 * MIN, t => {
    if (t % (30 * MIN) === 0) { const p = PARTENZE.find(x => x > t); if (!attese.includes(p)) attese.push(p); }
    const finita = PARTENZE.find(x => x !== salta && t - x >= 20 * MIN && t - x < 35 * MIN);
    if (finita) b.db.righe.push(corsa('Fatture di prova', finita + 2000));
  });
  return { ...b, esiti };
}

test('8 · l’orario irregolare delle fatture: 288 controlli, e una partenza saltata', async () => {
  const bene = await settimana();
  assert.equal(bene.esiti.length, 288);
  assert.equal(bene.mandate.length, 0, JSON.stringify(ore(bene.mandate)));
  const manca = await settimana({ salta: roma(11, '10:00') });
  assert.deepEqual(ore(manca.mandate), ['ven 10:30', 'ven 16:30']);
  assert.match(manca.mandate[0].testo, /entro le 10:30 del 11\/12/);
  assert.match(manca.mandate[1].titolo, /^Rientrato/);
});

test('9 · database che non risponde', async () => {
  const muto = () => Object.assign(new Error('Failed to connect'), { code: 'ESOCKET' });
  const prova = async (minuti) => {
    const b = banco({ giri: [atteso('Giro', [], { CadenzaOre: 1 })], righe: [corsa('Giro', MERCOLEDI - 10 * MIN)] });
    await b.a(MERCOLEDI);
    b.stato.guastoDb = muto();
    await b.da(MERCOLEDI + 15 * MIN, MERCOLEDI + 15 * MIN + minuti * MIN);
    b.stato.guastoDb = null;
    b.db.righe.push(corsa('Giro', b.stato.adesso));
    await b.a(b.stato.adesso + 15 * MIN);
    return b;
  };
  assert.equal((await prova(45)).mandate.length, 0);
  const lungo = await prova(75);
  assert.deepEqual(lungo.mandate.map(m => m.titolo), ['Controllo cieco: esiti dei giri', 'Rientrato: esiti dei giri']);
  assert.deepEqual(ore(lungo.mandate), ['mer 17:15', 'mer 17:45']);
  assert.match(lungo.mandate[0].testo, /non risponde dalle 16:15 del 09\/12/);
  assert.ok(!JSON.stringify(lungo.mandate).includes('Failed'));
});

test('10 · la notte: a qualsiasi ora, oppure dalle 07:00', async () => {
  const notte = (silenzio) => banco({ imp: { silenzio }, giri: [atteso('Giro', [roma(9, '22:00'), roma(10, '22:00')])], righe: [corsa('Giro', roma(8, '22:00'))] });
  for (const v of ['', 'mai']) {
    const sempre = notte(v);
    await sempre.da(roma(9, '21:00'), roma(10, '09:00'));
    assert.deepEqual(ore(sempre.mandate), ['mer 22:30'], v);
  }
  const zitta = notte('21:00-07:00');
  const esiti = await zitta.da(roma(9, '21:00'), roma(10, '06:45'));
  assert.equal(zitta.mandate.length, 0);
  assert.ok(esiti.every(e => e.esito === 'Ok'), 'aspettare il mattino non è un guasto del controllo');
  await zitta.da(roma(10, '07:00'), roma(10, '09:00'));
  assert.deepEqual(ore(zitta.mandate), ['gio 07:00']);
  const passato = notte('21:00-07:00');
  await passato.da(roma(9, '21:00'), roma(10, '09:00'), t => { if (t === roma(10, '02:00')) passato.db.righe.push(corsa('Giro', roma(10, '01:00'))); });
  assert.deepEqual([ore(passato.mandate), passato.mandate[0].titolo], [['gio 07:00'], 'Già rientrato: Giro']);
  // Rientrato e di nuovo guasto prima che il rientro sia detto: è lo stesso guasto.
  const ballerino = notte('21:00-07:00');
  await ballerino.a(roma(9, '20:00'));
  ballerino.db.righe.push(corsa('Giro', roma(9, '20:10'), { esito: 'Fermo' }));
  await ballerino.a(roma(9, '20:45'));
  assert.equal(ballerino.mandate.length, 1);
  ballerino.db.righe.push(corsa('Giro', roma(9, '22:00')));
  await ballerino.a(roma(9, '22:30'));
  ballerino.db.righe.push(corsa('Giro', roma(9, '23:00'), { esito: 'Fermo' }));
  await ballerino.da(roma(9, '23:30'), roma(10, '08:00'));
  assert.equal(ballerino.mandate.length, 1);
});

test('10 · la fascia si legge sull’ora di Roma, d’estate e d’inverno; i valori sbagliati non zittiscono', async () => {
  const f = silenzioDa('21:00-07:00').fascia;
  assert.deepEqual(['2026-12-09T05:59:00Z', '2026-12-09T06:00:00Z', '2026-07-09T04:59:00Z', '2026-07-09T05:00:00Z', '2026-12-09T19:59:00Z', '2026-12-09T20:00:00Z'].map(x => inSilenzio(Date.parse(x), f)), [true, false, true, false, false, true]);
  for (const v of ['21-7', '25:00-07:00', '07:00-07:00', 'notte']) {
    const b = banco({ imp: { silenzio: v }, giri: [atteso('Giro', [roma(9, '22:00')])] });
    const [e] = await b.da(roma(9, '22:30'), roma(9, '22:30'));
    assert.deepEqual([b.mandate.length, e.esito], [1, 'Con avvisi'], v);
  }
});

test('11 · un invio che non riesce si ritenta, e lo dice il battito', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI])] });
  b.stato.invio = 500;
  const primi = await b.da(MERCOLEDI + 30 * MIN, MERCOLEDI + 60 * MIN);
  assert.deepEqual([b.mandate.length, primi.map(e => e.esito)], [0, ['Fermo', 'Fermo', 'Fermo']]);
  b.stato.invio = 201;
  const poi = await b.da(MERCOLEDI + 75 * MIN, MERCOLEDI + 105 * MIN);
  assert.deepEqual([b.mandate.length, poi.map(e => e.esito)], [1, ['Ok', 'Ok', 'Ok']]);
});

test('12 · memoria che non si legge o non si scrive: nessuna notifica, battito «Fermo»', async () => {
  for (const guasto of ['elenca', 'scrivi']) {
    const b = banco({ giri: [atteso('Giro', [MERCOLEDI])] });
    b.memoria.stato.guasto = guasto;
    const e = await b.da(MERCOLEDI + 30 * MIN, MERCOLEDI + 45 * MIN);
    assert.deepEqual([b.mandate.length, e.map(x => x.esito)], [0, ['Fermo', 'Fermo']], guasto);
    b.memoria.stato.guasto = '';
    await b.a(MERCOLEDI + 60 * MIN);
    assert.equal(b.mandate.length, 1, guasto);
  }
});

test('13 · senza GIRI_NOTIFICHE=attive non si legge e non si scrive niente', async () => {
  for (const v of [undefined, '', 'spente', 'si']) {
    assert.equal(notificheAttive(v), false);
    const b = banco({ imp: { attive: v }, giri: [atteso('Giro', [MERCOLEDI])] });
    assert.deepEqual(await b.a(MERCOLEDI + ORA), { esito: 'spento' });
    assert.deepEqual([b.mandate.length, b.db.stato.richieste.length, b.memoria.righe.size], [0, 0, 0]);
  }
});

test('14 · nessun dispositivo iscritto, o nessun destinatario: lo dice subito il battito', async () => {
  const bene = { giri: [atteso('Giro', [MERCOLEDI + ORA])], righe: [corsa('Giro', MERCOLEDI - ORA)] };
  const senza = await banco({ ...bene, dispositivi: 0 }).a(MERCOLEDI);
  assert.deepEqual([senza.esito, senza.daFare], ['Fermo', 'Nessun dispositivo è iscritto alle notifiche.']);
  const nessuno = await banco({ ...bene, imp: { a: ' ; ' } }).a(MERCOLEDI);
  assert.deepEqual([nessuno.esito, nessuno.daFare], ['Fermo', 'Non è indicato a chi mandare le notifiche.']);
  const con = banco(bene);
  const e = await con.a(MERCOLEDI);
  assert.deepEqual([e.esito, e.riepilogo, e.daFare], ['Ok', '1 giro seguito, nessuno chiede attenzione.', '']);
  assert.deepEqual(con.db.stato.battiti.map(x => x.Esito), ['Ok']);
  assert.deepEqual(destinatariDa(' A B ; C;A B;'), ['A B', 'C']);
});

test('15 · un giro spento non si notifica; spento durante un guasto non risulta «rientrato»', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI], { Acceso: false })] });
  await b.da(MERCOLEDI, MERCOLEDI + 3 * ORA);
  assert.equal(b.mandate.length, 0);
  b.db.attesi[0].Acceso = true;
  await b.a(MERCOLEDI + 3 * ORA);
  assert.equal(b.mandate.length, 1);
  b.db.attesi[0].Acceso = false;
  await b.da(MERCOLEDI + 4 * ORA, MERCOLEDI + 5 * ORA);
  assert.equal(b.mandate.length, 1);
});

test('16–17 · più novità in una notifica sola, etichette sempre diverse, testi entro i limiti dell’app', async () => {
  const b = banco({ giri: ['Uno', 'Due', 'Tre'].map(n => atteso(n, [MERCOLEDI])) });
  await b.a(MERCOLEDI + 30 * MIN);
  assert.equal(b.mandate.length, 1);
  assert.equal(b.mandate[0].titolo, '3 giri chiedono attenzione');
  assert.match(b.mandate[0].testo, /^Chiedono attenzione: \p{L}+, \p{L}+, \p{L}+\.$/u);
  for (const n of ['Uno', 'Due', 'Tre']) assert.ok(b.mandate[0].testo.includes(n), n);
  b.db.righe.push(corsa('Uno', MERCOLEDI + 60 * MIN));
  await b.a(MERCOLEDI + 90 * MIN);
  assert.equal(b.mandate.length, 2);
  assert.notEqual(b.mandate[0].tag, b.mandate[1].tag);
  assert.ok(b.mandate.every(m => /^[a-z0-9-]{1,64}$/.test(m.tag)));
  const [uno, due] = ['Uno', 'Due'].map(Nome => ({ Nome, Titolo: 'Giro in errore', Testo: '', TestoRientro: '' }));
  assert.deepEqual(componi({ guasti: [uno], rientri: [due], passati: [] }), { titolo: '1 giro chiede attenzione', testo: 'Chiede attenzione: Uno. Rientrati: Due.' });
  for (const [fermi, frase] of [[1, '3 giri seguiti, 1 chiede attenzione.'], [2, '3 giri seguiti, 2 chiedono attenzione.']]) {
    const c = banco({ giri: ['Uno', 'Due', 'Tre'].map(n => atteso(n, [MERCOLEDI])), righe: ['Uno', 'Due', 'Tre'].map((n, i) => corsa(n, MERCOLEDI, i < fermi ? { esito: 'Fermo' } : {})) });
    assert.equal((await c.a(MERCOLEDI + 10 * MIN)).riepilogo, frase);
  }
  const lungo = { Nome: 'N'.repeat(120), Titolo: 'Giro in errore', Testo: 't'.repeat(900), TestoRientro: '' };
  for (const m of [componi({ guasti: [lungo], rientri: [], passati: [] }), componi({ guasti: [lungo, lungo], rientri: [lungo], passati: [] })]) {
    assert.ok(m.titolo.length <= 120 && m.testo.length <= 200, `${m.titolo.length}/${m.testo.length}`);
  }
  // L'app apre solo gli indirizzi che conosce.
  const sw = await readFile(new URL('../../sw.js', import.meta.url), 'utf8');
  const ammesso = new RegExp(/const URL_AMMESSO = \/(.+)\/;/.exec(sw)[1]);
  assert.ok(ammesso.test(b.mandate[0].url));
});

test('un giro acceso senza più partenze in programma non tace', () => {
  const giro = { cadenzaOre: null, tolleranzaMinuti: 30, attivoDal: MERCOLEDI - 48 * ORA };
  const ultima = { inizio: new Date(MERCOLEDI).toISOString(), esito: 'Ok' };
  const dopo = m => valuta({ giro, ultima, attese: [MERCOLEDI], adesso: MERCOLEDI + m * MIN }).stato;
  assert.deepEqual([dopo(149), dopo(150)], ['bene', 'senzaProgramma']);
  assert.equal(valuta({ giro, ultima, attese: [MERCOLEDI, MERCOLEDI + 24 * ORA], adesso: MERCOLEDI + 300 * MIN }).stato, 'bene');
});

test('una corsa di poco in anticipo vale per la sua partenza; una molto prima no', () => {
  const giro = { cadenzaOre: null, tolleranzaMinuti: 30, attivoDal: null };
  const con = anticipo => valuta({ giro, ultima: { inizio: MERCOLEDI - anticipo * MIN, esito: 'Ok' }, attese: [MERCOLEDI, MERCOLEDI + 24 * ORA], adesso: MERCOLEDI + ORA }).stato;
  assert.deepEqual([con(1), con(2), con(3)], ['bene', 'bene', 'nonPartito']);
});

test('i nomi del battito sono quelli della procedura; l’elenco manca = lo dice una notifica, non tace', async () => {
  const sql = await readFile(new URL('../strumenti/GiriAttesiDatabase.sql', import.meta.url), 'utf8');
  const v = testo => testo.replace(/'/g, "''");
  assert.ok(sql.includes(`N'${BATTITO.area}', N'${v(BATTITO.giro)}', @Adesso`));
  assert.ok(sql.includes(`CadenzaOre = ${BATTITO.cadenzaOre}`));
  // La riga che scrive l'app è la stessa che il controllo sul PC rilegge.
  assert.equal(sql.split(`N'${BATTITO.area}|${v(BATTITO.giro)}|battito'`).length - 1, 2);
  assert.ok(!/\bDELETE\s+FROM\b/i.test(sql));
  assert.equal(chiaveGiro('APP', 'Controllo  dei giri dall\'app '), chiaveGiro(BATTITO.area, BATTITO.giro));
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI])] });
  b.stato.guastoDb = Object.assign(new Error("Invalid object name 'giri.Attesi'."), { number: 208 });
  await b.da(MERCOLEDI, MERCOLEDI + ORA);
  assert.equal(b.mandate.length, 1);
  assert.match(b.mandate[0].testo, /tabella, permesso o impostazione/);
});

// Dalla revisione del 22/12/2026: previsione scritta prima delle correzioni.
//   R1 memoria che si legge ma non si scrive con un guasto ancora da dire: 0 notifiche, non una ogni 15 minuti
//   R2 giri che non si leggono: battito «Fermo», così parla anche la posta
//   R3 senza esito, poi la corsa scrive «Fermo»: non detto = una sola col testo nuovo; già detto = una seconda
//   R4 controllo fermo per più di un giorno: niente «Rientrato» vecchio, il guasto di adesso si dice
//   R5 un dispositivo su due, o un destinatario su due, non raggiunto: battito «Con avvisi»
//   R6 chiavi delle notifiche mancanti: battito «Fermo» subito, coi giri a posto
//   R7 esito scritto «fermo»: è un guasto
test('R1 · la memoria smette di scriversi con un guasto ancora da dire: nessuna raffica', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI])] });
  b.stato.invio = 500;
  await b.a(MERCOLEDI + 30 * MIN);
  b.stato.invio = 201;
  b.memoria.stato.guasto = 'scrivi';
  const e = await b.da(MERCOLEDI + 45 * MIN, MERCOLEDI + 90 * MIN);
  assert.deepEqual([b.mandate.length, [...new Set(e.map(x => x.esito))]], [0, ['Fermo']]);
  b.memoria.stato.guasto = '';
  await b.da(MERCOLEDI + 105 * MIN, MERCOLEDI + 135 * MIN);
  assert.equal(b.mandate.length, 1);
});

test('R2 · quando i giri non si leggono il battito non dice «Ok»', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI + ORA])] });
  const vera = b.db.interroga;
  b.db.interroga = async (t, p) => { if (/CorseAttese/.test(t)) throw Object.assign(new Error('SELECT denied'), { number: 229 }); return vera(t, p); };
  const e = await b.a(MERCOLEDI);
  assert.deepEqual([e.esito, e.daFare], ['Fermo', 'I giri attesi o i loro esiti non si leggono.']);
  assert.equal(b.db.stato.battiti.at(-1).Esito, 'Fermo');
});

test('R3 · senza esito e poi «Fermo»', async () => {
  const prova = async silenzio => {
    const b = banco({ imp: { silenzio }, giri: [atteso('Giro', [roma(9, '22:00'), roma(10, '22:00')])], righe: [corsa('Giro', roma(8, '22:00'))] });
    await b.da(roma(9, '22:00'), roma(10, '08:00'), t => { if (t === roma(9, '23:15')) b.db.righe.push(corsa('Giro', roma(9, '22:00'), { esito: 'Fermo', DaFare: 'Controllare la cartella' })); });
    return b.mandate;
  };
  const zitta = await prova('21:00-07:00');
  assert.deepEqual(zitta.map(m => [m.titolo, m.testo]), [['Giro in errore: Giro', 'Prova. Controllare la cartella']]);
  const subito = await prova('');
  assert.deepEqual(subito.map(m => m.titolo), ['Giro senza esito: Giro', 'Giro in errore: Giro']);
  assert.deepEqual(ore(subito), ['mer 22:30', 'mer 23:15']);
});

test('R4 · dopo una pausa di più di un giorno si riparte da adesso', async () => {
  const pausa = async (ore, guastoDopo) => {
    const b = banco({ giri: [atteso('Giro', [], { CadenzaOre: 100 })], righe: [corsa('Giro', MERCOLEDI, { esito: 'Fermo' })] });
    await b.a(MERCOLEDI + 30 * MIN);
    b.db.righe.push(corsa('Giro', MERCOLEDI + ORA));
    if (guastoDopo) b.db.righe.push(corsa('Giro', MERCOLEDI + 2 * ORA, { esito: 'Fermo' }));
    await b.da(MERCOLEDI + ore * ORA, MERCOLEDI + (ore + 1) * ORA);
    return b.mandate.map(m => m.titolo);
  };
  assert.deepEqual(await pausa(30, false), ['Giro in errore: Giro']);
  assert.deepEqual(await pausa(30, true), ['Giro in errore: Giro', 'Giro in errore: Giro']);
  assert.deepEqual(await pausa(5, false), ['Giro in errore: Giro', 'Rientrato: Giro']);
});

test('R5 · un dispositivo o un destinatario non raggiunto si vede nel battito', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI])], dispositivi: 2 });
  let n = 0;
  Object.defineProperty(b.stato, 'invio', { get: () => (n++ < 1 ? 500 : 201) });
  const e = await b.a(MERCOLEDI + 30 * MIN);
  assert.deepEqual([b.mandate.length, e.esito, e.daFare], [1, 'Con avvisi', 'L\'ultima notifica non è arrivata a tutti i dispositivi.']);
  const c = banco({ giri: [atteso('Giro', [MERCOLEDI + ORA])], imp: { a: `${CHI};Altra persona` } });
  const f = await c.a(MERCOLEDI);
  assert.deepEqual([f.esito, f.daFare], ['Con avvisi', 'Nessun dispositivo iscritto per 1 dei 2 destinatari.']);
});

test('R6 · chiavi delle notifiche mancanti: il battito lo dice coi giri a posto', async () => {
  const b = banco({ giri: [atteso('Giro', [MERCOLEDI + ORA])], chiavi: { pubblica: '', privata: '', soggetto: '' } });
  const e = await b.a(MERCOLEDI);
  assert.deepEqual([e.esito, e.daFare], ['Fermo', 'Le chiavi delle notifiche mancano o non sono valide.']);
});

test('R7 · «fermo» scritto con altre maiuscole è un guasto', async () => {
  const b = banco({ giri: [atteso('Giro', [], { CadenzaOre: 24 })], righe: [corsa('Giro', MERCOLEDI, { esito: 'fermo' })] });
  await b.a(MERCOLEDI + 30 * MIN);
  assert.deepEqual(b.mandate.map(m => m.titolo), ['Giro in errore: Giro']);
});
