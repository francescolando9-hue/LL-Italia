// La funzione `giri` (dalla 0.64.0, consegna 0.64.0 parte B §1). Dati inventati.
//
// PREVISIONE, scritta prima di far girare il collaudo (lista finta di
// lista-giri-finta.js, ora del collaudo 10/12/2026 09:00 UTC):
//   - 6 giri (7 corse, una vecchia dello stesso giro delle fatture);
//   - da guardare 4: «Archiviazione delle foto» (Fermo), «Guardia notturna» (40 ore fa,
//     ogni 24) e «Ordini della settimana» (200 ore fa, ogni 168) non partiti, «Conteggi
//     dei fornitori» (Con avvisi). Erano 3: la funzione aspettava un quarto della cadenza in
//     più e la Home 30 minuti; ora la regola è una (src/attese-giri.js), quella della Home;
//   - in quest'ordine: Acquisti, App, Sistema, SAL, poi Fatture, Magazzino;
//   - il giro delle fatture ha l'ultima corsa (Ok), non quella vecchia (Fermo);
//   - il giro ogni 5 minuti partito 3 minuti fa non è in ritardo;
//   - chi non amministra: 403 non_amministra, e la lista non si legge;
//   - lista senza una colonna: 502 campi_mancanti; lista negata: 502 lettura_negata;
//   - GIRI_LISTE assente = gemella GiriEsitiProva; `esercizio` = GiriEsiti;
//   - con 1.200 corse a pagine da 500 si leggono 1.000 righe e «troncato».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeGiri, CAMPI_GIRI, NOMI_GIRI, ESITI_GIRO } from '../src/liste-giri.js';
import { creaGiri, statoDeiGiri } from '../src/giri.js';
import { creaArchivioAttese, BATTITO } from '../src/archivio-attese.js';
import { chiaveGiro } from '../src/attese-giri.js';
import { creaDatabaseFinto } from './database-finto.js';
import { creaListaGiriFinta, ORA_COLLAUDO, corseDiProva } from './lista-giri-finta.js';

const TOKEN = 'LLI-SEGN-collaudo-0640';
const orologio = ORA_COLLAUDO;

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: ['amministra'] },
  { nome: 'Amministra senza modulo', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['amministra'] },
  { nome: 'Persona di prova', ufficio: '', tipo: 'persona', moduli: ['bolle', 'sal'], ruoli: ['firma'] },
];

async function ambiente({ finta = creaListaGiriFinta(), modalita } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const liste = creaListeGiri({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finta.chiama, modalita, ora: () => orologio });
  const giri = creaGiri({ identita, liste, token: TOKEN, ora: () => orologio });
  const registro = [];
  const chiedi = (dev, azione, p) => giri.gestisci(richiesta(dev, azione, p), { registra: (x, e) => registro.push(`${x}: ${e && e.message}`) });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const P = nuovoDispositivo('P'); await registra(P, 'persona-di-prova');
  const S = nuovoDispositivo('S'); await registra(S, 'amministra-senza-modulo');
  return { finta, chiedi, A, P, F, S, registro };
}

const letture = finta => finta.stato.richieste.filter(r => r.includes('/items?'));

test('stato: una riga per giro, l’ultima corsa, i da guardare per primi', async () => {
  const env = await ambiente();
  const r = await env.chiedi(env.A, 'stato');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.modalita, 'prova');
  assert.equal(r.corpo.giri.length, 6);
  assert.equal(r.corpo.daGuardare, 4);
  assert.deepEqual(r.corpo.giri.map(g => g.area), ['Acquisti', 'App', 'Sistema', 'SAL', 'Fatture', 'Magazzino']);
  const per = area => r.corpo.giri.find(g => g.area === area);
  assert.deepEqual([per('App').esito, per('App').nonPartito, per('App').daGuardare], ['Fermo', false, true]);
  assert.deepEqual([per('Sistema').esito, per('Sistema').nonPartito, per('Sistema').daGuardare], ['Ok', true, true]);
  assert.deepEqual([per('SAL').esito, per('SAL').daGuardare], ['Con avvisi', true]);
  assert.match(per('SAL').daFare, /senza listino/);
  // L'ultima corsa, non quella vecchia.
  assert.deepEqual([per('Fatture').esito, per('Fatture').riepilogo], ['Ok', '12 fatture lette, 12 a posto']);
  assert.equal(per('Magazzino').nonPartito, false);
  assert.deepEqual([per('Acquisti').nonPartito, per('Acquisti').motivo, per('Acquisti').entro], [true, 'nonPartito', new Date(ORA_COLLAUDO - 31.5 * 3600000).toISOString()]);
  assert.equal(r.corpo.troncato, false);
  // Niente codici di lista nella risposta.
  assert.ok(!JSON.stringify(r.corpo).includes('GiriEsiti'));
});

// Dalla 0.66.7 (regola di Francesco del 15/12/2026: «amministra» apre solo
// persone e dispositivi; scelta tecnica del Responsabile App, che si annulla)
// i giri li vede chi ha il modulo Decisioni; la scorta resta com'è.
test('giri: chi ha il modulo Decisioni sì; chi amministra senza modulo e gli altri 403 senza leggere la lista; la scorta sì', async () => {
  const env = await ambiente();
  const p = await env.chiedi(env.P, 'stato');
  assert.deepEqual([p.stato, p.corpo.esito, p.corpo.modulo], [403, 'modulo_spento', 'decisioni']);
  const s = await env.chiedi(env.S, 'stato');
  assert.deepEqual([s.stato, s.corpo.esito], [403, 'modulo_spento']);
  assert.equal(letture(env.finta).length, 0);
  const a = await env.chiedi(env.A, 'stato');
  assert.equal(a.stato, 200, JSON.stringify(a.corpo));
  const f = await env.chiedi(env.F, 'stato');
  assert.equal(f.stato, 200, JSON.stringify(f.corpo));
});

test('guasti della lista: colonne mancanti, lettura negata, occupata', async () => {
  const meno = await ambiente({ finta: creaListaGiriFinta({ campi: CAMPI_GIRI.filter(c => c !== 'CadenzaOre') }) });
  const m = await meno.chiedi(meno.A, 'stato');
  assert.deepEqual([m.stato, m.corpo.esito, m.corpo.campi], [502, 'campi_mancanti', ['CadenzaOre']]);
  const neg = await ambiente({ finta: creaListaGiriFinta({ guasto: 403 }) });
  const n = await neg.chiedi(neg.A, 'stato');
  assert.deepEqual([n.stato, n.corpo.esito], [502, 'lettura_negata']);
  const occ = await ambiente({ finta: creaListaGiriFinta({ guasto: 503 }) });
  const o = await occ.chiedi(occ.A, 'stato');
  assert.deepEqual([o.stato, o.corpo.esito], [503, 'occupato']);
  assert.ok(neg.registro.some(x => x.startsWith('giri_lettura')));
});

test('gemella e lista vera; verifica', async () => {
  assert.deepEqual(NOMI_GIRI, { prova: 'GiriEsitiProva', esercizio: 'GiriEsiti' });
  const vera = await ambiente({ modalita: 'esercizio' });
  const v = await vera.chiedi(vera.A, 'verifica');
  assert.deepEqual([v.stato, v.corpo.lista, v.corpo.corse], [200, 'GiriEsiti', 7]);
  assert.ok(vera.finta.stato.richieste.every(x => x.includes("getbytitle('GiriEsiti')")));
  const prova = await ambiente({ modalita: 'qualunque' });
  await prova.chiedi(prova.A, 'stato');
  assert.ok(prova.finta.stato.richieste.every(x => x.includes("getbytitle('GiriEsitiProva')")));
});

test('molte corse: a pagine, al massimo 1.000, e lo dice', async () => {
  const base = corseDiProva()[0];
  const righe = Array.from({ length: 1200 }, (_, i) => ({
    ...base, ID: i + 1, Giro: `Giro ${i % 40}`, Inizio: new Date(ORA_COLLAUDO - i * 60000).toISOString(),
  }));
  const env = await ambiente({ finta: creaListaGiriFinta({ righe }) });
  const r = await env.chiedi(env.A, 'stato');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.giri.length, 40);
  assert.equal(r.corpo.troncato, true);
  assert.equal(letture(env.finta).length, 2);
});

test('il margine del ritardo è uno: la cadenza più 30 minuti', () => {
  const ora = ORA_COLLAUDO;
  const dopo = (minuti, cadenza) => statoDeiGiri([{ Area: 'X', Giro: 'Y', Esito: 'Ok', Inizio: new Date(ora - minuti * 60000).toISOString(), CadenzaOre: cadenza }], ora)[0].nonPartito;
  assert.deepEqual([dopo(24 * 60 + 29, 24), dopo(24 * 60 + 31, 24)], [false, true]);
  assert.deepEqual([dopo(34, 5 / 60), dopo(36, 5 / 60)], [false, true]);
  // Anche sopra le 24 ore, dove la cadenza a video non si scrive.
  for (const h of [120, 168, 8760]) assert.deepEqual([dopo(h * 60 + 29, h), dopo(h * 60 + 31, h)], [false, true], `${h} ore`);
  // Senza cadenza vale un giorno.
  assert.deepEqual([dopo(24 * 60, ''), dopo(25 * 60, '')], [false, true]);
  // Una corsa senza giro o senza inizio non fa un giro.
  assert.equal(statoDeiGiri([{ Area: 'X', Giro: '', Inizio: new Date(ora).toISOString() }, { Area: 'X', Giro: 'Y' }], ora).length, 0);
});

// PREVISIONE: con l'elenco dei giri attesi un giro acceso si giudica dalle sue partenze e
// non dalla cadenza (le fatture, 40 ore dopo l'ultima corsa ma con la prossima partenza
// domani, vanno bene); uno mai partito si vede solo quando è in ritardo; uno spento resta
// sulla cadenza. Senza tabelle (208) la Home resta quella di prima e lo dice. Il battito
// si vede solo a notifiche accese.
test('l’elenco dei giri attesi nella Home', () => {
  const ora = ORA_COLLAUDO;
  const H = 3600000;
  const riga = (Giro, oreFa) => ({ Area: 'Prova', Giro, Esito: 'Ok', Inizio: new Date(ora - oreFa * H).toISOString(), CadenzaOre: 24 });
  const g = (giro, altro) => ({ chiave: chiaveGiro('Prova', giro), area: 'Prova', giro, pc: 'PC 24/7', tolleranzaMinuti: 30, cadenzaOre: null, acceso: true, attivoDal: ora - 100 * H, attese: [], ...altro });
  const elenco = [
    g('Irregolare', { attese: [ora - 40 * H, ora + 20 * H] }), g('Spento', { acceso: false, attese: [ora - 40 * H, ora + 20 * H] }),
    g('Mai partito', { attese: [ora - 2 * H] }), g('Appena acceso', { attese: [ora + 2 * H] }),
  ];
  const righe = [riga('Irregolare', 40), riga('Spento', 40), { ...riga(BATTITO.giro, 40), Area: BATTITO.area }];
  const giri = statoDeiGiri(righe, ora, { elenco, nascosti: [chiaveGiro(BATTITO.area, BATTITO.giro)] });
  assert.deepEqual(giri.map(x => [x.giro, x.motivo]), [['Mai partito', 'maiPartito'], ['Spento', 'nonPartito'], ['Irregolare', '']]);
  const irregolare = giri[2];
  assert.deepEqual([irregolare.pc, irregolare.cadenzaOre, irregolare.prossima], ['PC 24/7', null, new Date(ora + 20 * H).toISOString()]);
  assert.equal(statoDeiGiri(righe, ora, { elenco }).length, 4, 'a notifiche accese il battito vecchio si vede');
});

// PREVISIONE: un giro ancora spento in elenco si giudica con la cadenza che scrive da sé, ma
// se le sue partenze ci sono la prossima si dice: è il caso di SAL e Fatture fra quando
// scrivono i primi esiti (cadenza 120 e 8760) e quando si accendono.
test('un giro spento dice la prossima partenza, senza cambiare giudizio', () => {
  const ora = ORA_COLLAUDO;
  const H = 3600000;
  const riga = { Area: 'Prova', Giro: 'Raro', Esito: 'Ok', Inizio: new Date(ora - 10 * H).toISOString(), CadenzaOre: 120 };
  const con = attese => statoDeiGiri([riga], ora, { elenco: [{ chiave: chiaveGiro('Prova', 'Raro'), area: 'Prova', giro: 'Raro', pc: 'PC 24/7', tolleranzaMinuti: 120, cadenzaOre: null, acceso: false, attivoDal: null, attese }] })[0];
  const g = con([ora + 60 * H, ora - 10 * H, ora + 38 * H]);
  assert.deepEqual([g.cadenzaOre, g.prossima, g.nonPartito], [120, new Date(ora + 38 * H).toISOString(), false]);
  assert.equal(con([ora - 60 * H]).nonPartito, false, 'una partenza vecchia non lo mette in ritardo');
  assert.equal(con([ora - 60 * H]).prossima, '');
  assert.equal(statoDeiGiri([riga], ora)[0].prossima, '', 'fuori dall’elenco non c’è');
});

test('senza le tabelle dell’elenco la Home resta quella di prima', async () => {
  const errori = [];
  const attese = creaArchivioAttese({ interroga: creaDatabaseFinto().interroga });
  const liste = creaListeGiri({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: creaListaGiriFinta().chiama });
  const identita = { verifica: async () => ({ riga: {} }), contestoDi: async () => ({ amministra: true, registrato: false, persona: null }) };
  const chiedi = async a => (await creaGiri({ identita, liste, token: TOKEN, ora: () => orologio, attese: a }).gestisci({ token: TOKEN, azione: 'stato' }, { registra: (p, e) => errori.push(`${p}: ${e.message}`) })).corpo;
  const con = await chiedi(attese);
  const senza = await chiedi(null);
  assert.deepEqual([con.esito, con.giri], ['ok', senza.giri]);
  assert.ok(errori.length === 1 && errori[0].startsWith('giri_attese'), errori.join());
});

test('i nomi delle colonne sono quelli dello script delle aree', async () => {
  const psm = await readFile(new URL('../strumenti/GiriEsiti.psm1', import.meta.url), 'utf8');
  for (const c of CAMPI_GIRI.filter(x => x !== 'ID')) assert.ok(psm.includes(`Nome = '${c}'`), c);
  assert.ok(psm.includes(`Scelte = @('${ESITI_GIRO.join("', '")}')`));
});
