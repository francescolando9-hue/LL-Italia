// La funzione del SAL (dalla 0.63.0, consegna §1–6). Dispositivi finti con
// chiavi P-256 generate qui; persone, dispositivi e nonce in memoria; liste
// finte con DATI INVENTATI (collaudi/liste-sal-finte.js).
//
// PREVISIONE, scritta prima di girarlo (dati: conteggio A di SNZ2.2 Verificato
// con 6 righe, 4 verdi e 2 gialle; B di MNG Verificato con 3 verdi; uno
// Sospeso senza commessa; uno Emesso con 1 riga):
//   - chi supervisiona vede 4 conteggi, 2 «da guardare» (A e B); chi lavora
//     nel SAL e non ha giri vede 0 conteggi;
//   - la scheda di A a chi non l'ha ricevuta: 403 `non_girato`, e la lista dei
//     conteggi NON viene letta;
//   - gira A a Validatore Uno: ok; stesso idEvento: `gia`; idEvento nuovo:
//     409 `gia_girato`; a chi non ha il SAL: 409; il Sospeso: 409; chi lavora
//     non gira: 403;
//   - Validatore Uno vede A: 6 righe in ordine, cumulato della 1 = 10 + 50,
//     quantità di progetto della 2 = 120, motivo della 3 «non nel modello»;
//   - «Non va bene» senza nota: 400; con la nota: ok; una riga di B: 403;
//     una riga che non c'è: 404;
//   - «Va bene per tutte le verdi» sulle 6 righe: 4 scritte, 2 saltate; di
//     nuovo con gli stessi idEvento: 0 scritte, 4 già, 2 saltate;
//   - bozza: con una riga senza validazione 409 `mancanti`; con «Da rivedere»
//     409 `da_rivedere`; tutte validate: ok, una riga Nuova PreparaBozza;
//     ripetuta: `gia`, sempre una riga sola;
//   - guasti: 403 su ValidazioniSalProva → 502 `lettura_negata` con la lista;
//     scrittura negata → 502 `scrittura_negata`; colonna tolta → 502
//     `campi_mancanti` che la nomina;
//   - le gemelle con SAL_LISTE vuota, le vere solo con «esercizio»;
//   - le colonne lette e scritte dall'app sono tutte nelle definizioni del giro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeSal, CAMPI, SCRITTE, NOMI, modalitaDa } from '../src/liste-sal.js';
import {
  creaSal, condivisioneExcel, ultimeValidazioni, vistaEvento, conteggioDellaRiga, eStorico, primoInvioDallApp, INIZIO_INVII_APP,
} from '../src/sal.js';
import {
  creaListeSalFinte, COLONNE, CHIAVE_A, CHIAVE_B, CHIAVE_SOSPESO, MOTIVO_SOSPESO, CHIAVE_EMESSO, MOTIVO_SOSPESA, aggiungiEmissione,
} from './liste-sal-finte.js';

const TOKEN = 'LLI-SEGN-collaudo-0630';
let orologio = Date.UTC(2026, 11, 10, 9, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}, { token = TOKEN } = {}) {
  const d = { token, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}
const uuid = () => crypto.randomUUID();

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture'], ruoli: ['amministra'] },
  { nome: 'Validatore Uno', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
  { nome: 'Validatore Due', ufficio: '', tipo: 'persona', moduli: ['sal'], ruoli: [] },
  { nome: 'Senza SAL', ufficio: '', tipo: 'persona', moduli: ['bolle'], ruoli: ['firma'] },
  { nome: 'Servizio Prova', ufficio: '', tipo: 'servizio', moduli: ['sal'], ruoli: [] },
];

async function ambiente({ finte = creaListeSalFinte(), modalita = '', excel = '' } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const liste = creaListeSal({ sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, modalita, ora: () => orologio });
  const registro = [];
  const accessi = [];
  const sal = creaSal({ identita, liste, token: TOKEN, ora: () => orologio, excel });
  const chiedi = (dev, azione, parametri, opz) => sal.gestisci(richiesta(dev, azione, parametri, opz), {
    registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
  });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const V1 = nuovoDispositivo('V1'); await registra(V1, 'validatore-uno');
  const V2 = nuovoDispositivo('V2'); await registra(V2, 'validatore-due');
  const S = nuovoDispositivo('S'); await registra(S, 'senza-sal');
  return { finte, chiedi, A, V1, V2, S, F, registro, accessi, identita };
}

const letture = (finte, lista) => finte.stato.richieste.filter(i => i.startsWith('GET') && i.includes(`getbytitle('${lista}')/items`));
const scritture = (finte, lista) => finte.stato.richieste.filter(i => i.startsWith('POST') && i.includes(`getbytitle('${lista}')/items`));

test('elenco: chi supervisiona vede tutti i conteggi, chi lavora solo i girati', async () => {
  const env = await ambiente();
  const r = await env.chiedi(env.A, 'elenco');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.supervisiona, true);
  assert.equal(r.corpo.modalita, 'prova');
  assert.equal(r.corpo.conteggi.length, 4);
  assert.equal(r.corpo.daGuardare, 2);
  const a = r.corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([a.verdi, a.gialle, a.rosse, a.totale, a.validate, a.girato, a.daGuardare], [4, 2, 0, 6, 0, false, true]);
  // Il resoconto del Sospeso arriva intero, con gli a capo (oltre 2000 caratteri).
  const sosp = r.corpo.conteggi.find(x => x.chiave === CHIAVE_SOSPESO);
  assert.ok(MOTIVO_SOSPESO.length > 2000, String(MOTIVO_SOSPESO.length));
  assert.equal(sosp.motivoStato, MOTIVO_SOSPESO);
  const v = await env.chiedi(env.V1, 'elenco');
  assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  assert.equal(v.corpo.supervisiona, false);
  assert.equal(v.corpo.conteggi.length, 0);
  // Chi lavora non legge la lista dei conteggi se non ha giri.
  assert.equal(letture(env.finte, 'ConteggiSalProva').length, 1);
});

test('persona senza il SAL: 403 modulo_spento; scorta senza persona: vede ma non valida', async () => {
  const env = await ambiente();
  const s = await env.chiedi(env.S, 'elenco');
  assert.deepEqual([s.stato, s.corpo.esito], [403, 'modulo_spento']);
  const f = await env.chiedi(env.F, 'elenco');
  assert.equal(f.stato, 200);
  const val = await env.chiedi(env.F, 'valida', { chiave: `${CHIAVE_A}|1`, esito: 'Va bene', idEvento: uuid() });
  assert.deepEqual([val.stato, val.corpo.esito], [403, 'dispositivo_non_registrato']);
});

test('scheda non girata: 403 prima di leggere il conteggio', async () => {
  const env = await ambiente();
  const prima = letture(env.finte, 'ConteggiSalProva').length;
  const r = await env.chiedi(env.V1, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual([r.stato, r.corpo.esito], [403, 'non_girato']);
  assert.equal(letture(env.finte, 'ConteggiSalProva').length, prima);
  assert.equal(letture(env.finte, 'RigheConteggiSalProva').length, 0);
});

test('gira: una volta per persona, solo a chi ha il SAL, solo un conteggio lavorabile', async () => {
  const env = await ambiente();
  const id = uuid();
  const g = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', nota: 'guarda le gialle', idEvento: id });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  assert.equal(g.corpo.persona, 'Validatore Uno');
  const ripetuta = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: id });
  assert.equal(ripetuta.corpo.gia, true);
  const di2 = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  assert.deepEqual([di2.stato, di2.corpo.esito], [409, 'gia_girato']);
  const senza = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'senza-sal', idEvento: uuid() });
  assert.deepEqual([senza.stato, senza.corpo.esito], [409, 'persona_senza_sal']);
  const sospeso = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_SOSPESO, persona: 'validatore-uno', idEvento: uuid() });
  assert.deepEqual([sospeso.stato, sospeso.corpo.esito, sospeso.corpo.stato], [409, 'conteggio_non_lavorabile', 'Sospeso']);
  const daChiLavora = await env.chiedi(env.V1, 'gira', { chiave: CHIAVE_A, persona: 'validatore-due', idEvento: uuid() });
  assert.deepEqual([daChiLavora.stato, daChiLavora.corpo.esito], [403, 'non_supervisore']);
  // L'evento del giro: ChiaveRiga = la chiave del conteggio, Esito vuoto.
  const giri = env.finte.dati.ValidazioniSalProva;
  assert.equal(giri.length, 1);
  assert.deepEqual([giri[0].ChiaveRiga, giri[0].Esito, giri[0].IdPersona, giri[0].GiratoDa], [CHIAVE_A, undefined, 'validatore-uno', 'Amministratore di prova']);
  // L'app non scrive mai nei conteggi né nelle righe.
  assert.equal(scritture(env.finte, 'ConteggiSalProva').length + scritture(env.finte, 'RigheConteggiSalProva').length, 0);
  const p = await env.chiedi(env.A, 'persone');
  assert.deepEqual(p.corpo.persone.map(x => x.firma), ['Amministratore di prova', 'Validatore Due', 'Validatore Uno']);
});

test('scheda girata: righe, cumulato, progetto e motivo senza quantità; nota del giro solo a chi l\'ha ricevuta', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', nota: 'guarda le gialle', idEvento: uuid() });
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-due', nota: 'nota per il due', idEvento: uuid() });
  const r = await env.chiedi(env.V1, 'scheda', { chiave: CHIAVE_A });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.righe.map(x => x.n), [1, 2, 3, 4, 5, 6]);
  assert.equal(r.corpo.righe[0].quantitaCumulata, 60);
  assert.equal(r.corpo.righe[1].quantitaProgetto, 120);
  assert.equal(r.corpo.righe[2].quantitaProgetto, null);
  assert.equal(r.corpo.righe[2].fonteQuantita, 'non nel modello');
  assert.equal(r.corpo.righe[0].lavorazione, 'N/D');
  const mio = r.corpo.girati.find(g => g.mio);
  const altro = r.corpo.girati.find(g => !g.mio);
  assert.deepEqual([mio.nota, altro.nota], ['guarda le gialle', '']);
  assert.equal(r.corpo.bozza.puoChiedere, false);
  const l = await env.chiedi(env.V1, 'elenco');
  assert.deepEqual(l.corpo.conteggi.map(x => x.chiave), [CHIAVE_A]);
  assert.equal(l.corpo.daValidare, 1);
});

test('valida: nota obbligatoria per «Non va bene», solo righe girate, riga che non c\'è', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  const senzaNota = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|3`, esito: 'Non va bene', idEvento: uuid() });
  assert.deepEqual([senzaNota.stato, senzaNota.corpo.esito], [400, 'nota_obbligatoria']);
  const ok = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|3`, esito: 'Non va bene', nota: 'prezzo non da contratto', idEvento: uuid() });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  const diB = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_B}|1`, esito: 'Va bene', idEvento: uuid() });
  assert.deepEqual([diB.stato, diB.corpo.esito], [403, 'non_girato']);
  const nove = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|9`, esito: 'Va bene', idEvento: uuid() });
  assert.deepEqual([nove.stato, nove.corpo.esito], [404, 'riga_non_trovata']);
  const ev = env.finte.dati.ValidazioniSalProva.find(x => x.Esito === 'Non va bene');
  assert.deepEqual([ev.ChiaveRiga, ev.Persona, ev.Nota], [`${CHIAVE_A}|3`, 'Validatore Uno', 'prezzo non da contratto']);
});

test('«Va bene per tutte le verdi»: solo le verdi senza validazione, una volta sola', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|1`, esito: 'Da rivedere', idEvento: uuid() });
  const eventi = [1, 2, 3, 4, 5, 6].map(n => ({ chiaveRiga: `${CHIAVE_A}|${n}`, idEvento: uuid() }));
  const r = await env.chiedi(env.V1, 'valida-verdi', { chiave: CHIAVE_A, eventi });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  // Verdi: 1, 2, 4, 6; la 1 ha già una validazione.
  assert.deepEqual([r.corpo.scritte, r.corpo.gia, r.corpo.saltate], [3, 0, 3]);
  const di = await env.chiedi(env.V1, 'valida-verdi', { chiave: CHIAVE_A, eventi });
  assert.deepEqual([di.corpo.scritte, di.corpo.gia, di.corpo.saltate], [0, 3, 3]);
  const altra = await env.chiedi(env.V1, 'valida-verdi', { chiave: CHIAVE_A, eventi: [{ chiaveRiga: `${CHIAVE_B}|1`, idEvento: uuid() }] });
  assert.deepEqual([altra.stato, altra.corpo.campo], [400, 'eventi']);
});

test('revisore 0.63.0: le sospese fuori dal totale, idEvento altrui, niente giri ai servizi', async () => {
  const env = await ambiente();
  const r5 = env.finte.dati.RigheConteggiSalProva.find(x => x.Title === `${CHIAVE_A}|5`);
  r5.RigaSospesa = 'in attesa del direttore lavori';
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  const servizio = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'servizio-prova', idEvento: uuid() });
  assert.deepEqual([servizio.stato, servizio.corpo.esito], [409, 'persona_senza_sal']);
  const id1 = uuid();
  for (const n of [1, 2, 3, 4, 6]) {
    const v = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: n === 1 ? id1 : uuid() });
    assert.equal(v.stato, 200, JSON.stringify(v.corpo));
  }
  const l = await env.chiedi(env.V1, 'elenco');
  const a = l.corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([a.totale, a.validate, a.validato, l.corpo.daValidare], [5, 5, true, 0]);
  const sv = await env.chiedi(env.A, 'elenco');
  assert.equal(sv.corpo.conteggi.find(x => x.chiave === CHIAVE_A).validato, true);
  // L'idEvento della riga 1 riusato per un'altra riga: rifiutato, non «già fatto».
  const altro = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|2`, esito: 'Va bene', idEvento: id1 });
  assert.deepEqual([altro.stato, altro.corpo.campo], [400, 'idEvento']);
  const stesso = await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|1`, esito: 'Va bene', idEvento: id1 });
  assert.equal(stesso.corpo.gia, true);
});

test('bozza: solo quando il giro la prepara davvero, una richiesta aperta per conteggio', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  await env.chiedi(env.V1, 'valida-verdi', { chiave: CHIAVE_A, eventi: [1, 2, 4, 6].map(n => ({ chiaveRiga: `${CHIAVE_A}|${n}`, idEvento: uuid() })) });
  await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|3`, esito: 'Non va bene', nota: 'no', idEvento: uuid() });
  const manca = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([manca.stato, manca.corpo.esito, manca.corpo.motivo, manca.corpo.mancanti], [409, 'bozza_non_pronta', 'mancanti', 1]);
  await env.chiedi(env.V1, 'valida', { chiave: `${CHIAVE_A}|5`, esito: 'Da rivedere', idEvento: uuid() });
  const rivedere = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([rivedere.stato, rivedere.corpo.motivo], [409, 'da_rivedere']);
  orologio += 60000;
  // Chi supervisiona valida anche senza giro; conta l'ultima.
  const sua = await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|5`, esito: 'Va bene', idEvento: uuid() });
  assert.equal(sua.stato, 200, JSON.stringify(sua.corpo));
  const daChiLavora = await env.chiedi(env.V1, 'bozza', { chiave: CHIAVE_A });
  assert.deepEqual([daChiLavora.stato, daChiLavora.corpo.esito], [403, 'non_supervisore']);
  const ok = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  assert.equal(ok.corpo.richiesta.stato, 'Nuova');
  const di = await env.chiedi(env.A, 'bozza', { chiave: CHIAVE_A });
  assert.equal(di.corpo.gia, true);
  const righe = env.finte.dati.RichiesteGiroSalProva;
  assert.equal(righe.length, 1);
  assert.deepEqual([righe[0].Title, righe[0].Tipo, righe[0].Stato, righe[0].RichiestaDa], [CHIAVE_A, 'PreparaBozza', 'Nuova', undefined]);
  const l = await env.chiedi(env.A, 'elenco');
  const a = l.corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([a.girato, a.validate, a.validato, a.daGuardare, a.richiesta.stato], [true, 6, true, false, 'Nuova']);
  assert.equal(l.corpo.daGuardare, 1);
  const s = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual([s.corpo.bozza.pronto, s.corpo.bozza.puoChiedere, s.corpo.bozza.richiesta.stato], [true, false, 'Nuova']);
  const c = await env.chiedi(env.A, 'conta');
  assert.deepEqual([c.corpo.daGuardare, c.corpo.supervisiona], [1, true]);
});

test('guasti delle liste: lettura negata, scrittura negata, colonna tolta', async () => {
  const env = await ambiente();
  env.finte.stato.negata = 'ValidazioniSalProva';
  const r = await env.chiedi(env.A, 'elenco');
  assert.deepEqual([r.stato, r.corpo.esito, r.corpo.lista], [502, 'lettura_negata', 'validazioni']);
  env.finte.stato.negata = '';
  env.finte.stato.scritturaNegata = 'ValidazioniSalProva';
  const g = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  assert.deepEqual([g.stato, g.corpo.esito, g.corpo.lista], [502, 'scrittura_negata', 'validazioni']);
  const env2 = await ambiente();
  env2.finte.stato.senza = { lista: 'RigheConteggiSalProva', colonna: 'QuantitaGiaContabilizzata' };
  const s = await env2.chiedi(env2.A, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual([s.stato, s.corpo.esito, s.corpo.lista, s.corpo.campi], [502, 'campi_mancanti', 'righe', ['QuantitaGiaContabilizzata']]);
});

test('gemelle e liste vere: le vere solo con SAL_LISTE=esercizio', async () => {
  assert.equal(modalitaDa(''), 'prova');
  assert.equal(modalitaDa(undefined), 'prova');
  assert.equal(modalitaDa('Esercizio '), 'esercizio');
  assert.equal(modalitaDa('vere'), 'prova');
  const env = await ambiente();
  await env.chiedi(env.A, 'elenco');
  assert.ok(env.finte.stato.richieste.every(i => /getbytitle\('[A-Za-z]+Prova'\)/.test(i)), 'solo gemelle');
  const vere = creaListeSalFinte({ dati: { ConteggiSal: [], RigheConteggiSal: [], ValidazioniSal: [], RichiesteGiroSal: [] }, colonne: Object.fromEntries(Object.entries(COLONNE).map(([k, v]) => [k.replace(/Prova$/, ''), v])) });
  const envV = await ambiente({ finte: vere, modalita: 'esercizio' });
  const r = await envV.chiedi(envV.A, 'elenco');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.modalita, 'esercizio');
  const w = await envV.chiedi(envV.A, 'verifica', { scrivi: true });
  assert.deepEqual([w.stato, w.corpo.esito], [409, 'solo_gemelle']);
});

test('verifica sulle gemelle: le sei liste si leggono e due si scrivono, con righe riconoscibili', async () => {
  const env = await ambiente();
  const no = await env.chiedi(env.V1, 'verifica');
  assert.equal(no.stato, 403);
  const r = await env.chiedi(env.A, 'verifica', { scrivi: true });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(Object.entries(r.corpo.verifiche).map(([k, v]) => `${k}:${v.ok}`),
    ['conteggi:true', 'righe:true', 'validazioni:true', 'richieste:true', 'sospese:true', 'emessi:true', 'scrittura_validazioni:true', 'scrittura_richieste:true']);
  assert.equal(env.finte.dati.ValidazioniSalProva.at(-1).ChiaveRiga, 'verifica-app');
  assert.deepEqual([env.finte.dati.RichiesteGiroSalProva.at(-1).Title, env.finte.dati.RichiesteGiroSalProva.at(-1).Stato], ['verifica-app', 'Rifiutata']);
  // La riga di prova non diventa un giro né una validazione.
  const l = await env.chiedi(env.A, 'elenco');
  assert.equal(l.corpo.daGuardare, 2);
});

test('ultima validazione: Quando più recente, a parità il Title più alto (come il giro)', () => {
  const ev = (titolo, quando, esito) => vistaEvento({ ID: 1, Title: titolo, ChiaveRiga: `${CHIAVE_A}|1`, IdPersona: 'x', Esito: esito, Quando: quando });
  const u = ultimeValidazioni([ev('b', '2026-12-10T09:00:00Z', 'Va bene'), ev('a', '2026-12-10T10:00:00Z', 'Non va bene'), ev('c', '2026-12-10T10:00:00Z', 'Da rivedere')]);
  assert.equal(u.get(`${CHIAVE_A}|1`).esito, 'Da rivedere');
  assert.equal(conteggioDellaRiga(`${CHIAVE_A}|12`), CHIAVE_A);
  assert.equal(conteggioDellaRiga(CHIAVE_A), '');
});

test('le colonne che l\'app legge e scrive sono nelle definizioni del giro (ModuloAppSal.psm1)', () => {
  const sistema = ['ID', 'Created', 'Modified'];
  const definite = {
    conteggi: COLONNE.ConteggiSalProva, righe: COLONNE.RigheConteggiSalProva, validazioni: COLONNE.ValidazioniSalProva, richieste: COLONNE.RichiesteGiroSalProva,
    sospese: COLONNE.RigheSospeseSalProva, emessi: COLONNE.SalEmessiSalProva,
  };
  for (const [quale, campi] of Object.entries(CAMPI)) {
    const fuori = [...campi, ...(SCRITTE[quale] || [])].filter(c => !definite[quale].includes(c) && !sistema.includes(c));
    assert.deepEqual(fuori, [], `${quale}: ${fuori.join(', ')}`);
  }
  assert.deepEqual(Object.values(NOMI.prova), ['ConteggiSalProva', 'RigheConteggiSalProva', 'ValidazioniSalProva', 'RichiesteGiroSalProva', 'RigheSospeseSalProva', 'SalEmessiSalProva']);
  assert.deepEqual(Object.values(NOMI.esercizio), ['ConteggiSal', 'RigheConteggiSal', 'ValidazioniSal', 'RichiesteGiroSal', 'RigheSospeseSal', 'SalEmessiSal']);
});

// --- Righe sospese e SAL emessi (dalla 0.63.1, consegna 0.63.1 §1–4) ---------------
// PREVISIONE, scritta prima di girarlo (dati: 4 righe sospese, 3 aperte, una
// agganciata ad A, una a B, una all'Emesso chiusa, una senza conteggio; 3 SAL
// emessi del 15/10, 01/12 e 20/11, l'ultimo agganciato all'Emesso):
//   - chi supervisiona: `sospese` 4 righe, 3 aperte, motivo con gli a capo;
//     `emessi` 3 SAL dal più recente (01/12, 20/11, 15/10);
//   - chi lavora senza giri: 0 e 0, senza leggere le due liste; con A girato:
//     1 riga sospesa (quella di A) e nessun SAL; con un SAL agganciato ad A, 1;
//   - `elenco` e `conta` di chi supervisiona: sospeseAperte 3; chi lavora non
//     ha il numero;
//   - scheda dell'Emesso: «SAL n. 2», 1 sospesa chiusa; scheda di A: 1 aperta;
//   - lista delle sospese negata: `sospese` 502 lettura_negata con la lista,
//     `elenco` e scheda restano 200 (sospeseAperte null, sospese null);
//   - `verifica` legge anche le due liste nuove.
test('sospese ed emessi: chi supervisiona vede tutto, dal più recente', async () => {
  const env = await ambiente();
  const s = await env.chiedi(env.A, 'sospese');
  assert.equal(s.stato, 200, JSON.stringify(s.corpo));
  // Le aperte si filtrano sul server (revisore, 0.63.1): senza `chiuse`, 3.
  assert.deepEqual([s.corpo.righe.length, s.corpo.aperte, s.corpo.supervisiona], [3, 3, true]);
  assert.ok(letture(env.finte, 'RigheSospeseSalProva').some(i => decodeURIComponent(i).includes('Aperta eq 1')));
  const conChiuse = await env.chiedi(env.A, 'sospese', { chiuse: true });
  assert.deepEqual([conChiuse.corpo.righe.length, conChiuse.corpo.aperte], [4, 3]);
  const uno = s.corpo.righe.find(x => x.id === 'RS-PROVA-001');
  assert.equal(uno.motivo, MOTIVO_SOSPESA);
  assert.equal(uno.chiaveConteggio, CHIAVE_A);
  assert.equal(uno.importo, 250);
  assert.ok(uno.proposta.includes('\n'));
  assert.equal(conChiuse.corpo.righe.find(x => x.id === 'RS-PROVA-002').aperta, false);
  const m = await env.chiedi(env.A, 'emessi');
  assert.equal(m.stato, 200, JSON.stringify(m.corpo));
  assert.deepEqual(m.corpo.sal.map(x => x.id), ['202612011200SalProvaBeta1', '202611201200SalProvaAlfa2', '202610151200SalProvaAlfa1']);
  const due = m.corpo.sal[1];
  assert.deepEqual([due.numero, due.genere, due.importo, due.credito, due.ritenuta, due.chiaveConteggio], [2, 'Lavori', 800, 760, 40, CHIAVE_EMESSO]);
  assert.equal(m.corpo.sal[0].genere, 'Noleggio');
});

test('sospese ed emessi: chi lavora vede solo ciò che è agganciato ai conteggi girati a lui', async () => {
  const env = await ambiente();
  const s0 = await env.chiedi(env.V1, 'sospese');
  const m0 = await env.chiedi(env.V1, 'emessi');
  assert.deepEqual([s0.stato, s0.corpo.righe.length, m0.stato, m0.corpo.sal.length], [200, 0, 200, 0]);
  assert.equal(letture(env.finte, 'RigheSospeseSalProva').length, 0);
  assert.equal(letture(env.finte, 'SalEmessiSalProva').length, 0);
  const g = await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  assert.equal(g.stato, 200, JSON.stringify(g.corpo));
  const s1 = await env.chiedi(env.V1, 'sospese');
  assert.deepEqual(s1.corpo.righe.map(x => x.id), ['RS-PROVA-001']);
  assert.equal((await env.chiedi(env.V1, 'emessi')).corpo.sal.length, 0);
  env.finte.dati.SalEmessiSalProva.push({ ID: 900, Title: '202612101200SalProvaAlfa3', Fornitore: 'Fornitore Prova Alfa', Commessa: 'SNZ2.2', NumeroSal: 3, DataSal: '2026-12-10T12:00:00Z', ChiaveConteggio: CHIAVE_A });
  assert.deepEqual((await env.chiedi(env.V1, 'emessi')).corpo.sal.map(x => x.id), ['202612101200SalProvaAlfa3']);
  // Validatore Due, senza giri, non vede niente.
  assert.equal((await env.chiedi(env.V2, 'sospese')).corpo.righe.length, 0);
  assert.equal((await env.chiedi(env.V1, 'conta')).corpo.sospeseAperte, undefined);
});

test('sospese aperte in elenco e conta; scheda con SAL emessi e sospese del conteggio', async () => {
  const env = await ambiente();
  assert.equal((await env.chiedi(env.A, 'elenco')).corpo.sospeseAperte, 3);
  assert.equal((await env.chiedi(env.A, 'conta')).corpo.sospeseAperte, 3);
  const e = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_EMESSO });
  assert.equal(e.stato, 200, JSON.stringify(e.corpo));
  assert.deepEqual(e.corpo.emessi.map(x => [x.id, x.numero]), [['202611201200SalProvaAlfa2', 2]]);
  assert.deepEqual(e.corpo.sospese, { aperte: 0, totale: 1 });
  const a = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual([a.corpo.emessi.length, a.corpo.sospese.aperte], [0, 1]);
});

test('lista delle sospese negata: la sua vista dà l\'errore, il resto del SAL no', async () => {
  const env = await ambiente();
  env.finte.stato.negata = 'RigheSospeseSalProva';
  const s = await env.chiedi(env.A, 'sospese');
  assert.deepEqual([s.stato, s.corpo.esito, s.corpo.lista], [502, 'lettura_negata', 'sospese']);
  const l = await env.chiedi(env.A, 'elenco');
  assert.deepEqual([l.stato, l.corpo.sospeseAperte], [200, null]);
  const sc = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual([sc.stato, sc.corpo.sospese], [200, null]);
  assert.equal(sc.corpo.emessi.length, 0);
  env.finte.stato.negata = '';
  const v = await env.chiedi(env.A, 'verifica');
  assert.deepEqual([v.corpo.verifiche.sospese, v.corpo.verifiche.emessi], [{ ok: true, righe: 3 }, { ok: true, righe: 3 }]);
});

// --- Bug della 0.63.0 e decisione dei Sospeso (0.63.1) ------------------------------
// PREVISIONE, scritta prima di girarlo:
//   - «Va bene» due volte di fila sulla stessa riga, con idEvento diversi: la
//     seconda risponde `gia` e nella lista c'è UNA validazione; «Non va bene» dopo
//     si scrive (esito diverso);
//   - le scelte del Sospeso dal resoconto: 3, «(2) si assegna a mano la commessa MNG»;
//   - scheda del Sospeso a chi supervisiona: 3 scelte, attiva false finché la lista
//     non ha le colonne, puoDecidere false; `decidi` 409 decisione_non_attiva e
//     NESSUNA scrittura;
//   - con le colonne: `decidi` scelta 2 scrive DecisioneSospeso / Nuova con Scelta 2
//     e il testo; ripetuta: `gia`, sempre una riga; la scheda dice la richiesta aperta;
//   - chi lavora: 403; scelta 9: 400; un conteggio Verificato: 409 conteggio_non_sospeso.
test('doppio tocco su «Va bene»: una sola validazione', async () => {
  const env = await ambiente();
  await env.chiedi(env.A, 'gira', { chiave: CHIAVE_A, persona: 'validatore-uno', idEvento: uuid() });
  const riga = `${CHIAVE_A}|3`;
  const uno = await env.chiedi(env.V1, 'valida', { chiave: riga, esito: 'Va bene', idEvento: uuid() });
  const due = await env.chiedi(env.V1, 'valida', { chiave: riga, esito: 'Va bene', idEvento: uuid() });
  assert.deepEqual([uno.stato, due.stato, Boolean(due.corpo.gia)], [200, 200, true]);
  const diRiga = () => env.finte.dati.ValidazioniSalProva.filter(x => x.ChiaveRiga === riga).length;
  assert.equal(diRiga(), 1);
  const tre = await env.chiedi(env.V1, 'valida', { chiave: riga, esito: 'Non va bene', nota: 'ci ho ripensato', idEvento: uuid() });
  assert.deepEqual([tre.stato, Boolean(tre.corpo.gia), diRiga()], [200, false, 2]);
});

test('decisione di un Sospeso: scelte dal resoconto, solo con le colonne, una richiesta aperta', async () => {
  const env = await ambiente();
  const { scelteDi } = await import('../src/sal.js');
  const scelte = scelteDi(MOTIVO_SOSPESO);
  assert.equal(scelte.length, 3);
  assert.deepEqual(scelte[1], { n: 2, testo: 'si assegna a mano la commessa MNG' });
  const s0 = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_SOSPESO });
  assert.equal(s0.stato, 200, JSON.stringify(s0.corpo));
  assert.deepEqual([s0.corpo.sospeso.scelte.length, s0.corpo.sospeso.attiva, s0.corpo.sospeso.puoDecidere], [3, false, false]);
  const no = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 2 });
  assert.deepEqual([no.stato, no.corpo.esito], [409, 'decisione_non_attiva']);
  assert.equal(scritture(env.finte, 'RichiesteGiroSalProva').length, 0);
  env.finte.stato.decisione = true;
  env.finte.stato.richieste.length = 0;
  // La lista dei campi si rilegge dopo dieci minuti.
  orologio += 11 * 60 * 1000;
  const ok = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 2, nota: 'come detto al telefono' });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  const r = env.finte.dati.RichiesteGiroSalProva;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].Title, r[0].Tipo, r[0].Scelta, r[0].TestoScelta, r[0].Nota, r[0].Stato],
    [CHIAVE_SOSPESO, 'DecisioneSospeso', 2, 'si assegna a mano la commessa MNG', 'come detto al telefono', 'Nuova']);
  const ancora = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 1 });
  assert.deepEqual([ancora.stato, Boolean(ancora.corpo.gia), r.length], [200, true, 1]);
  const s1 = await env.chiedi(env.A, 'scheda', { chiave: CHIAVE_SOSPESO });
  assert.deepEqual([s1.corpo.sospeso.attiva, s1.corpo.sospeso.puoDecidere, s1.corpo.sospeso.richiesta.stato], [true, false, 'Nuova']);
  assert.equal((await env.chiedi(env.V1, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 1 })).stato, 403);
  env.finte.dati.RichiesteGiroSalProva.length = 0;
  const nove = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_SOSPESO, scelta: 9 });
  assert.deepEqual([nove.stato, nove.corpo.campo], [400, 'scelta']);
  const ver = await env.chiedi(env.A, 'decidi', { chiave: CHIAVE_A, scelta: 1 });
  assert.deepEqual([ver.stato, ver.corpo.esito], [409, 'conteggio_non_sospeso']);
});

// --- «Apri in Excel» (0.63.1) ----------------------------------------------------------
// SAL_EXCEL_CONDIVISIONE: solo \server\condivisione; senza (o «no»), nessun tasto.
test('«Apri in Excel»: la condivisione arriva alla scheda solo se ben scritta', async () => {
  const B = String.fromCharCode(92);
  const unc = `${B}${B}SRVPROVA${B}CONDIV`;
  assert.equal(condivisioneExcel(unc), unc);
  assert.equal(condivisioneExcel(`${unc}${B}`), unc);
  for (const no of ['', 'no', 'L:', `${B}${B}SRVPROVA`, 'file://SRVPROVA/CONDIV', `${unc}${B}sotto`]) assert.equal(condivisioneExcel(no), '', no);
  const senza = await ambiente();
  const s0 = await senza.chiedi(senza.A, 'scheda', { chiave: CHIAVE_A });
  assert.equal(s0.corpo.apriExcel, null);
  const con = await ambiente({ excel: unc });
  const s1 = await con.chiedi(con.A, 'scheda', { chiave: CHIAVE_A });
  assert.deepEqual(s1.corpo.apriExcel, { unita: 'L:', condivisione: unc });
});

// --- «Manda al fornitore» (0.63.2) -------------------------------------------------------
// PREVISIONE: senza le colonne dell'invio, `emessi` non porta il blocco `invio`
// e `invia` risponde 409 invio_non_attivo senza scrivere; con le colonne ma
// senza la scelta «InviaSal» di Tipo, ancora 409. Con tutto: Alfa 1 scrive una
// richiesta InviaSal / Nuova con Title uguale; il doppio tocco dà `gia` e la
// richiesta resta una; Beta 409 manca_indirizzo; Alfa 2 (già inviato) 409
// gia_inviato, e con `ancora` scrive; chi lavora 403 e non vede il blocco.
test('«Manda al fornitore»: solo con le colonne, una richiesta aperta, indirizzo e già inviato', async () => {
  const env = await ambiente();
  const m0 = await env.chiedi(env.A, 'emessi');
  assert.equal(m0.stato, 200, JSON.stringify(m0.corpo));
  assert.equal(m0.corpo.invioAttivo, false);
  assert.ok(m0.corpo.sal.every(x => !('invio' in x)));
  const no = await env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1' });
  assert.deepEqual([no.stato, no.corpo.esito], [409, 'invio_non_attivo']);
  env.finte.stato.invio = true;
  env.finte.stato.sceltaInvio = false;
  orologio += 11 * 60 * 1000;
  const senzaScelta = await env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1' });
  assert.deepEqual([senzaScelta.stato, senzaScelta.corpo.esito], [409, 'invio_non_attivo']);
  assert.equal(scritture(env.finte, 'RichiesteGiroSalProva').length, 0);
  env.finte.stato.sceltaInvio = undefined;
  orologio += 11 * 60 * 1000;

  const m1 = await env.chiedi(env.A, 'emessi');
  assert.equal(m1.corpo.invioAttivo, true);
  const alfa1 = m1.corpo.sal.find(x => x.id === '202610151200SalProvaAlfa1');
  assert.deepEqual([alfa1.invio.nome, alfa1.invio.a, alfa1.invio.richiesta], ['Alfa Prova srl', 'A: ufficio@alfa-prova.invalid | Cc: amministrazione@alfa-prova.invalid', null]);
  const alfa2 = m1.corpo.sal.find(x => x.id === '202611201200SalProvaAlfa2');
  assert.deepEqual([alfa2.invio.esito, alfa2.invio.inviatoIl], ['Inviato', '2026-11-21T09:30:00Z']);

  const prova = await env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1', controlla: true });
  assert.deepEqual([prova.stato, prova.corpo.pronto, env.finte.dati.RichiesteGiroSalProva.length], [200, true, 0]);
  const provaBeta = await env.chiedi(env.A, 'invia', { id: '202612011200SalProvaBeta1', controlla: true });
  assert.deepEqual([provaBeta.stato, provaBeta.corpo.esito], [409, 'manca_indirizzo']);
  const ok = await env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1', nota: 'prova' });
  assert.equal(ok.stato, 200, JSON.stringify(ok.corpo));
  const r = env.finte.dati.RichiesteGiroSalProva;
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].Title, r[0].Tipo, r[0].Nota, r[0].Stato], ['202610151200SalProvaAlfa1', 'InviaSal', 'prova', 'Nuova']);
  const doppio = await env.chiedi(env.A, 'invia', { id: '202610151200SalProvaAlfa1' });
  assert.deepEqual([doppio.stato, Boolean(doppio.corpo.gia), r.length], [200, true, 1]);
  const m2 = await env.chiedi(env.A, 'emessi');
  const a1 = m2.corpo.sal.find(x => x.id === '202610151200SalProvaAlfa1');
  assert.deepEqual([a1.invio.richiesta.stato, a1.invio.richiesta.aperta], ['Nuova', true]);

  const beta = await env.chiedi(env.A, 'invia', { id: '202612011200SalProvaBeta1' });
  assert.deepEqual([beta.stato, beta.corpo.esito], [409, 'manca_indirizzo']);
  const gia = await env.chiedi(env.A, 'invia', { id: '202611201200SalProvaAlfa2' });
  assert.deepEqual([gia.stato, gia.corpo.esito, gia.corpo.inviatoIl], [409, 'gia_inviato', '2026-11-21T09:30:00Z']);
  const ancora = await env.chiedi(env.A, 'invia', { id: '202611201200SalProvaAlfa2', ancora: true });
  assert.equal(ancora.stato, 200, JSON.stringify(ancora.corpo));
  assert.equal(r.length, 2);
  const nessuno = await env.chiedi(env.A, 'invia', { id: 'SalCheNonC_e' });
  assert.deepEqual([nessuno.stato, nessuno.corpo.esito], [404, 'sal_non_trovato']);

  assert.equal((await env.chiedi(env.V1, 'invia', { id: '202610151200SalProvaAlfa1' })).stato, 403);
  const mv = await env.chiedi(env.V1, 'emessi');
  assert.equal(mv.stato, 200, JSON.stringify(mv.corpo));
  assert.ok(mv.corpo.sal.every(x => !('invio' in x)));
  assert.equal(r.length, 2);
});

// --- Gli invii passati dalla raccolta EmissioniSal (0.65.0, punti 2 e 7) -------------------
// DATI INVENTATI: titoli, date e indirizzi (domini .invalid) non vengono dalla raccolta vera.
// Oltre ai tre SAL della base (Alfa 1 del 15/10 senza invio; Alfa 2 del 20/11
// inviato dall'app il 21/11 09:30, il PRIMO invio dell'app; Beta 1 del 01/12):
//   Gamma 1 (20/10) in due mail, la prima del 22/10 e una del 10/11;
//   Gamma 2 e Delta 1 (05/11) nella stessa mail del 06/11, due PDF;
//   Delta 2 (08/11) col PDF e senza Mail.json; Delta 3 (09/11) col Mail.json rotto;
//   Epsilon 1 (25/11, dopo il primo invio dell'app) mandato a mano il 26/11.
// PREVISIONE, scritta prima di girarlo:
//   - Gamma 1: inviatoIl 2026-10-22T07:15:00.000Z (la PRIMA mail), fonte posta,
//     storico, inviato; inviatoA dal suo Mail.json;
//   - Gamma 2 e Delta 1: stessa data 2026-11-06T08:30:00.000Z e stessi destinatari;
//   - Delta 2: fonte posta, data vuota, storico, inviato; Delta 3 uguale, e il
//     registro dice `emessi mail`;
//   - Alfa 1: nessuna mail, fonte vuota, storico, inviato, data vuota;
//   - Alfa 2: fonte app, data della lista, non storico, inviato;
//   - Beta 1: non storico, NON inviato (l'unico da proporre); Epsilon 1: fonte
//     posta, non storico, inviato;
//   - posta { letta: true, incompleta: false }; nessuna scrittura; la seconda
//     richiesta non rilegge i Mail.json; chi lavora non legge la raccolta;
//   - senza invii dell'app: Beta 1 storico e inviato;
//   - raccolta negata: 200, posta { letta: false }, Gamma 1 senza data ma
//     storico, Beta 1 non inviato, registro `emessi posta`.
const MAIL = (inviata, a) => ({
  Inviata: inviata, A: a, Cc: null, Oggetto: 'Certificato di pagamento di prova', IdMessaggio: '<prova@posta.invalid>',
});
async function ambientePosta() {
  const env = await ambiente();
  env.finte.stato.invio = true;
  const d = env.finte.dati;
  const emesso = (Title, EmessoIl) => d.SalEmessiSalProva.push({
    ID: 700 + d.SalEmessiSalProva.length, Title, Fornitore: 'Fornitore Prova Gamma', Commessa: 'MNG', SerieSal: 'Serie di prova', Genere: 'Lavori',
    NumeroSal: 1, DataSal: EmessoIl, EmessoIl, PercorsoPdf: `Archivio/SL/${Title}.pdf`, InvioNome: 'Gamma Prova srl', InvioA: 'A: ufficio@gamma-prova.invalid',
  });
  emesso('202610201200SalProvaGamma1', '2026-10-20T12:00:00Z');
  emesso('202611051200SalProvaGamma2', '2026-11-05T12:00:00Z');
  emesso('202611051300SalProvaDelta1', '2026-11-05T13:00:00Z');
  emesso('202611081200SalProvaDelta2', '2026-11-08T12:00:00Z');
  emesso('202611091200SalProvaDelta3', '2026-11-09T12:00:00Z');
  emesso('202611251200SalProvaEpsilon1', '2026-11-25T12:00:00Z');
  aggiungiEmissione(d, '20261022091500', ['202610201200SalProvaGamma1'], MAIL('2026-10-22T07:15:00+00:00', 'ufficio@gamma-prova.invalid'));
  aggiungiEmissione(d, '20261110100000', ['202610201200SalProvaGamma1'], MAIL('2026-11-10T09:00:00+00:00', 'altro@gamma-prova.invalid'));
  // Il nome del PDF con le maiuscole diverse dal Title: si abbina lo stesso.
  aggiungiEmissione(d, '20261106093000', ['202611051200SalProvaGamma2', '202611051300salprovadelta1'],
    MAIL('2026-11-06T08:30:00+00:00', 'ufficio@gamma-prova.invalid; ufficio@delta-prova.invalid'));
  aggiungiEmissione(d, '20261108170000', ['202611081200SalProvaDelta2'], null);
  aggiungiEmissione(d, '20261109170000', ['202611091200SalProvaDelta3'], '{ non è JSON');
  aggiungiEmissione(d, '20261126110000', ['202611251200SalProvaEpsilon1'], MAIL('2026-11-26T10:00:00+00:00', 'ufficio@epsilon-prova.invalid'));
  return env;
}
const perId = corpo => Object.fromEntries(corpo.sal.map(x => [x.id.replace(/^\d+SalProva/, ''), x.invio]));
const sintesi = v => [v.fonte, v.inviatoIl, v.storico, v.inviato];
const letturePosta = finte => finte.stato.richieste.filter(i => i.includes('GetFileByServerRelativeUrl'));

test('invii passati: abbinati per nome dalla raccolta, prima mail, due PDF, senza Mail.json, storici', async () => {
  const env = await ambientePosta();
  const m = await env.chiedi(env.A, 'emessi');
  assert.equal(m.stato, 200, JSON.stringify(m.corpo));
  assert.deepEqual(m.corpo.posta, { letta: true, incompleta: false });
  const v = perId(m.corpo);
  assert.deepEqual(sintesi(v.Gamma1), ['posta', '2026-10-22T07:15:00.000Z', true, true]);
  assert.equal(v.Gamma1.inviatoA, 'ufficio@gamma-prova.invalid');
  assert.deepEqual(sintesi(v.Gamma2), ['posta', '2026-11-06T08:30:00.000Z', true, true]);
  assert.deepEqual(sintesi(v.Delta1), ['posta', '2026-11-06T08:30:00.000Z', true, true]);
  assert.equal(v.Delta1.inviatoA, v.Gamma2.inviatoA);
  assert.deepEqual(sintesi(v.Delta2), ['posta', '', true, true]);
  assert.deepEqual(sintesi(v.Delta3), ['posta', '', true, true]);
  assert.ok(env.registro.some(x => x.startsWith('emessi mail')), env.registro.join('\n'));
  assert.deepEqual(sintesi(v.Alfa1), ['', '', true, true]);
  assert.deepEqual(sintesi(v.Alfa2), ['app', '2026-11-21T09:30:00Z', false, true]);
  assert.deepEqual(sintesi(v.Beta1), ['', '', false, false]);
  assert.deepEqual(sintesi(v.Epsilon1), ['posta', '2026-11-26T10:00:00.000Z', false, true]);
  // L'esito della lista non cambia: la posta non lo scrive.
  assert.deepEqual([v.Gamma1.esito, v.Alfa2.esito], ['', 'Inviato']);
  // Solo lettura: nessuna scrittura; i Mail.json letti una volta sola
  // (Gamma 1 la prima mail; Gamma 2 e Delta 1 la stessa, letta una volta;
  // Delta 3; Epsilon 1: 4 letture; Delta 2 non ha Mail.json).
  assert.equal(env.finte.stato.richieste.filter(i => i.startsWith('POST')).length, 0);
  const prima = letturePosta(env.finte).length;
  assert.equal(prima, 4);
  const m2 = await env.chiedi(env.A, 'emessi');
  assert.deepEqual(perId(m2.corpo).Gamma1.inviatoIl, '2026-10-22T07:15:00.000Z');
  // Il Mail.json rotto si riprova (non è in memoria); gli altri no.
  assert.equal(letturePosta(env.finte).length, prima + 1);
  // Chi lavora non ha il blocco dell'invio e non legge la raccolta.
  env.finte.stato.richieste.length = 0;
  const mv = await env.chiedi(env.V1, 'emessi');
  assert.equal(mv.stato, 200);
  assert.equal(env.finte.stato.richieste.filter(i => i.includes('EmissioniSal')).length, 0);
});

test('invii passati: senza invii dell\'app tutti i SAL senza esito sono storici', async () => {
  const env = await ambientePosta();
  const alfa2 = env.finte.dati.SalEmessiSalProva.find(x => x.Title === '202611201200SalProvaAlfa2');
  Object.assign(alfa2, { InviatoIl: '', InviatoA: '', EsitoInvio: '' });
  const v = perId((await env.chiedi(env.A, 'emessi')).corpo);
  assert.deepEqual(sintesi(v.Beta1), ['', '', true, true]);
  assert.deepEqual(sintesi(v.Alfa2), ['', '', true, true]);
  assert.deepEqual(sintesi(v.Epsilon1), ['posta', '2026-11-26T10:00:00.000Z', true, true]);
  // Un primo tentativo dell'app andato male non rende storico il SAL: resta da rifare.
  Object.assign(alfa2, { EsitoInvio: 'Errore', MotivoInvio: 'prova' });
  const w = perId((await env.chiedi(env.A, 'emessi')).corpo);
  assert.deepEqual(sintesi(w.Alfa2), ['', '', false, false]);
});

test('invii passati: un guasto della raccolta non toglie gli emessi né la regola della storia', async () => {
  const env = await ambientePosta();
  env.finte.stato.negata = 'EmissioniSal';
  const m = await env.chiedi(env.A, 'emessi');
  assert.equal(m.stato, 200, JSON.stringify(m.corpo));
  assert.equal(m.corpo.sal.length, 9);
  assert.deepEqual(m.corpo.posta, { letta: false, incompleta: false });
  const v = perId(m.corpo);
  assert.deepEqual(sintesi(v.Gamma1), ['', '', true, true]);
  assert.deepEqual(sintesi(v.Beta1), ['', '', false, false]);
  assert.deepEqual(sintesi(v.Epsilon1), ['', '', false, false]);
  assert.ok(env.registro.some(x => x.startsWith('emessi posta')), env.registro.join('\n'));
});

test('invii passati: un Mail.json che non risponde si salta, gli altri restano', async () => {
  const env = await ambientePosta();
  // Il Mail.json della prima mail di Gamma 1 sparisce: vale la seconda.
  const ref = Object.keys(env.finte.dati.ContenutiFile).find(k => k.includes('20261022091500'));
  delete env.finte.dati.ContenutiFile[ref];
  const v = perId((await env.chiedi(env.A, 'emessi')).corpo);
  assert.deepEqual(sintesi(v.Gamma1), ['posta', '2026-11-10T09:00:00.000Z', true, true]);
  assert.equal(v.Gamma1.inviatoA, 'altro@gamma-prova.invalid');
});

test('0.65.0 storia degli invii: senza invii dell\'app il confine è l\'avvio della 0.65.0', () => {
  const vecchio = { emessoIl: '2026-11-13T15:07:13Z', invio: { esito: '' } };
  const nuovo = { emessoIl: '2026-12-12T09:00:00Z', invio: { esito: '' } };
  const primo = primoInvioDallApp([vecchio, nuovo]) ?? INIZIO_INVII_APP;
  assert.equal(eStorico(vecchio, primo), true);
  // Un PDF nato dopo l'avvio si può mandare dall'app, anche se l'app non ha mai mandato niente.
  assert.equal(eStorico(nuovo, primo), false);
});

test('0.65.0 «Serve una tua verifica»: gialle e rosse non decise in elenco e in sospese', async () => {
  const env = await ambiente();
  const prima = await env.chiedi(env.A, 'elenco');
  assert.equal(prima.corpo.conteggi.find(x => x.chiave === CHIAVE_A).daDecidere, 2);
  // Nell'elenco le righe non si mandano: solo il numero.
  assert.equal(prima.corpo.daVerificare, undefined);
  await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|3`, esito: 'Va bene', idEvento: uuid() });
  const dopo = await env.chiedi(env.A, 'elenco');
  assert.equal(dopo.corpo.conteggi.find(x => x.chiave === CHIAVE_A).daDecidere, 1);
  assert.equal(dopo.corpo.conteggi.find(x => x.chiave === CHIAVE_A).daRivedere, 0);
  const s = await env.chiedi(env.A, 'sospese');
  assert.equal(s.stato, 200, JSON.stringify(s.corpo));
  const diA = s.corpo.daVerificare.filter(x => x.chiaveConteggio === CHIAVE_A);
  assert.deepEqual(diA.map(x => [x.n, x.esito]), [[5, 'Giallo']]);
  assert.equal(diA[0].fornitore, 'Fornitore Prova Alfa');
  // Dalla 0.65.1 anche l'importo ricalcolato (quello che si paga).
  assert.equal(diA[0].importo, 875);
  assert.equal(diA[0].importoRicalcolato, 825);
  // Le righe del registro restano com'erano.
  assert.ok(s.corpo.righe.length > 0);
  // 0.65.1, punto 1: una riga «Da rivedere» non è più da decidere; il
  // conteggio la porta in `daRivedere` e la riga esce da «Serve una tua verifica».
  await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|5`, esito: 'Da rivedere', nota: 'da sentire', idEvento: uuid() });
  const poi = await env.chiedi(env.A, 'elenco');
  const a = poi.corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([a.daDecidere, a.daRivedere], [0, 1]);
  const s2 = await env.chiedi(env.A, 'sospese');
  assert.deepEqual(s2.corpo.daVerificare.filter(x => x.chiaveConteggio === CHIAVE_A), []);
});

test('0.65.1 punto 1: tutte validate con una «Da rivedere» non è «validato» senza `daRivedere`', async () => {
  const env = await ambiente();
  for (const n of [1, 2, 3, 4, 6]) await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|${n}`, esito: 'Va bene', idEvento: uuid() });
  await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|5`, esito: 'Da rivedere', nota: 'misura da chiedere', idEvento: uuid() });
  const e1 = (await env.chiedi(env.A, 'elenco')).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  // Validate tutte, ma una ferma la bozza: l'app la tiene in «Da approvare».
  assert.deepEqual([e1.validato, e1.daRivedere, e1.daDecidere], [true, 1, 0]);
  orologio += 60000; // la decisione dopo, un minuto più tardi
  await env.chiedi(env.A, 'valida', { chiave: `${CHIAVE_A}|5`, esito: 'Va bene', idEvento: uuid() });
  const e2 = (await env.chiedi(env.A, 'elenco')).corpo.conteggi.find(x => x.chiave === CHIAVE_A);
  assert.deepEqual([e2.validato, e2.daRivedere], [true, 0]);
});
