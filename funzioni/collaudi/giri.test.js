// La funzione `giri` (dalla 0.64.0, consegna 0.64.0 parte B §1). Dati inventati.
//
// PREVISIONE, scritta prima di far girare il collaudo (lista finta di
// lista-giri-finta.js, ora del collaudo 10/12/2026 09:00 UTC):
//   - 6 giri (7 corse, una vecchia dello stesso giro delle fatture);
//   - da guardare 3: «Archiviazione delle foto» (Fermo), «Guardia notturna» (40
//     ore fa, ogni 24: non partito), «Conteggi dei fornitori» (Con avvisi);
//   - in quest'ordine: App, Sistema, SAL, poi Acquisti, Fatture, Magazzino;
//   - il giro delle fatture ha l'ultima corsa (Ok), non quella vecchia (Fermo);
//   - il giro ogni 5 minuti partito 3 minuti fa non è in ritardo; quello
//     settimanale partito 200 ore fa nemmeno;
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
import { creaGiri, oltreIlPrevisto, statoDeiGiri } from '../src/giri.js';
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
  assert.equal(r.corpo.daGuardare, 3);
  assert.deepEqual(r.corpo.giri.map(g => g.area), ['App', 'Sistema', 'SAL', 'Acquisti', 'Fatture', 'Magazzino']);
  const per = area => r.corpo.giri.find(g => g.area === area);
  assert.deepEqual([per('App').esito, per('App').nonPartito, per('App').daGuardare], ['Fermo', false, true]);
  assert.deepEqual([per('Sistema').esito, per('Sistema').nonPartito, per('Sistema').daGuardare], ['Ok', true, true]);
  assert.deepEqual([per('SAL').esito, per('SAL').daGuardare], ['Con avvisi', true]);
  assert.match(per('SAL').daFare, /senza listino/);
  // L'ultima corsa, non quella vecchia.
  assert.deepEqual([per('Fatture').esito, per('Fatture').riepilogo], ['Ok', '12 fatture lette, 12 a posto']);
  assert.equal(per('Magazzino').nonPartito, false);
  assert.equal(per('Acquisti').nonPartito, false);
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

test('il margine del ritardo: un quarto della cadenza, almeno un’ora', () => {
  const ora = ORA_COLLAUDO;
  assert.equal(oltreIlPrevisto(ora - 29.9 * 3600000, 24, ora), false);
  assert.equal(oltreIlPrevisto(ora - 30.1 * 3600000, 24, ora), true);
  assert.equal(oltreIlPrevisto(ora - 60 * 60000, 1 / 12, ora), false);
  assert.equal(oltreIlPrevisto(ora - 70 * 60000, 1 / 12, ora), true);
  // Una corsa senza giro o senza inizio non fa un giro.
  assert.equal(statoDeiGiri([{ Area: 'X', Giro: '', Inizio: new Date(ora).toISOString() }, { Area: 'X', Giro: 'Y' }], ora).length, 0);
});

test('i nomi delle colonne sono quelli dello script delle aree', async () => {
  const psm = await readFile(new URL('../strumenti/GiriEsiti.psm1', import.meta.url), 'utf8');
  for (const c of CAMPI_GIRI.filter(x => x !== 'ID')) assert.ok(psm.includes(`Nome = '${c}'`), c);
  assert.ok(psm.includes(`Scelte = @('${ESITI_GIRO.join("', '")}')`));
});
