// La funzione del Magazzino (dalla 0.62.0, consegna §B). Dispositivi finti con
// chiavi P-256 generate qui; persone, dispositivi e nonce in memoria; liste
// finte con DATI INVENTATI (collaudi/liste-magazzino-finte.js).
//
// PREVISIONE, scritta prima di girarlo (dati: per MNG e SNZ2.2 4 ordini, di cui
// l'ultimo evaso, 3 righe ciascuno con consegnato pieno, metà, niente; 5 bolle
// nei quattro stati; 6 carichi, il primo «Proposto»):
//   - riepilogo: MNG 3 ordini aperti e 5 bolle a dicembre, SNZ2.2 uguale;
//   - bolle MNG: 5 righe, tutte di MNG; la fase corretta prevale sulla proposta;
//   - ordini MNG: 3 ordini (l'evaso no), 3 righe ciascuno, «1 di 3 arrivate»,
//     manca 0, 10 e 30; righe lette in UNA richiesta (3 ordini ≤ 20 per filtro);
//   - arrivato: Carichi si legge già il 09/12 (blocco del 10/12 tolto il 09/12/2026);
//     6 carichi dal più recente, il primo «da confermare»;
//   - chi ha il modulo spento: 403 `modulo_spento`; dispositivo sconosciuto 403
//     `telefono_sconosciuto`; codice sbagliato 401; commessa con l'apice 400;
//   - un 429: si riprova una volta e passa (2 letture delle righe di MNG); due
//     429: 503 `occupato` con la lista; 403 su Carichi: 502 `lettura_negata`,
//     lista `carichi`; colonna `QuantitaConsegnata` tolta: 502
//     `campi_mancanti` che la nomina;
//   - paginazione: pagine da 2 → 3 letture per 5 bolle; 600 bolle → 500 e
//     `troncato`;
//   - ogni lettura di righe porta il filtro sulla commessa o sugli id
//     dell'ordine: il filtro sta sul server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaListeMagazzino, CAMPI, causaErroreMagazzino } from '../src/liste-magazzino.js';
import {
  creaMagazzino, inizioMese, vistaBolla, AZIONI_MAGAZZINO, giornoRoma,
} from '../src/magazzino.js';
import { creaListeMagazzinoFinte, datiInventati, COLONNE } from './liste-magazzino-finte.js';

const TOKEN = 'LLI-SEGN-collaudo-0620';
const PRIMA = Date.UTC(2026, 11, 9, 10, 0, 0); // 09/12, prima di Carichi
const DOPO = Date.UTC(2026, 11, 10, 9, 0, 0); // 10/12
let orologio = PRIMA;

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

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['magazzino'], ruoli: ['amministra'] },
  { nome: 'Lettore Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'magazzino'], ruoli: ['firma'] },
  { nome: 'Senza Magazzino', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] },
];

async function ambiente({ finte = creaListeMagazzinoFinte(), scarica } = {}) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const attese = [];
  const liste = creaListeMagazzino({
    sito: 'https://esempio.sharepoint.invalid/sites/prova', chiama: finte.chiama, ora: () => orologio, attendi: async ms => { attese.push(ms); }, ...(scarica ? { scarica } : {}),
  });
  const registro = [];
  const accessi = [];
  const mag = creaMagazzino({ identita, liste, token: TOKEN, ora: () => orologio });
  const chiedi = (dev, azione, parametri, opz) => mag.gestisci(richiesta(dev, azione, parametri, opz), {
    registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
  });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const L = nuovoDispositivo('L');
  await registra(L, 'lettore-magazzino');
  return { finte, chiedi, registra, L, registro, accessi, attese, identita };
}

const righeLette = (finte, lista) => finte.stato.richieste.filter(i => i.includes(`getbytitle('${lista}')/items`));

test('riepilogo: ordini aperti e bolle del mese per commessa', async () => {
  orologio = PRIMA;
  const env = await ambiente();
  const r = await env.chiedi(env.L, 'riepilogo');
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.deepEqual(r.corpo.cantieri, [
    { commessa: 'MNG', ordiniAperti: 3, bolleDelMese: 5 },
    { commessa: 'SNZ2.2', ordiniAperti: 3, bolleDelMese: 5 },
  ]);
  assert.deepEqual(env.accessi, ['Lettore Magazzino riepilogo']);
});

test('inizio del mese a Roma: d\'inverno le 23:00 UTC del giorno prima, d\'estate le 22:00', () => {
  assert.equal(inizioMese(Date.UTC(2026, 11, 9, 10)).toISOString(), '2026-11-30T23:00:00.000Z');
  assert.equal(inizioMese(Date.UTC(2026, 6, 15, 10)).toISOString(), '2026-06-30T22:00:00.000Z');
  // Il primo del mese a mezzanotte e mezza di Roma è già il mese nuovo.
  assert.equal(inizioMese(Date.UTC(2026, 11, 31, 23, 30)).toISOString(), '2026-12-31T23:00:00.000Z');
});

test('bolle per commessa: solo quelle del cantiere, fase corretta prima della proposta', async () => {
  const env = await ambiente();
  const r = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.bolle.length, 5);
  assert.equal(r.corpo.troncato, false);
  assert.deepEqual(r.corpo.bolle.map(b => b.stato).sort(), ['Lavorata', 'Nuova', 'Nuova', 'Proposta', 'Scartata']);
  const tutte = env.finte.dati.BolleInArrivo.filter(b => b.Commessa === 'MNG');
  assert.deepEqual(r.corpo.bolle.map(b => b.id).sort((a, b) => a - b), tutte.map(b => b.ID).sort((a, b) => a - b));
  assert.equal(r.corpo.bolle.find(b => b.idClient === 'bolla-MNG-2').fase, 'ImpiantoIdrosanitario');
  assert.equal(r.corpo.bolle.find(b => b.idClient === 'bolla-MNG-0').fase, 'Bonifica');
  // «Annullata» è nello schema vivo di BolleInArrivo (ritorno del Magazzino,
  // 08/12/2026): passa all'app, che la dice grigia col cerchio barrato. Un
  // valore che la lista non ha resta vuoto.
  assert.equal(vistaBolla({ ID: 9, Stato: 'Annullata' }).stato, 'Annullata');
  assert.equal(vistaBolla({ ID: 9, Stato: 'Inventato' }).stato, '');
  assert.equal(r.corpo.bolle.find(b => b.idClient === 'bolla-MNG-0').righe, null);
  for (const i of righeLette(env.finte, 'BolleInArrivo')) assert.match(decodeURIComponent(i), /\$filter=Commessa eq 'MNG'/);
});

test('uno stato fuori dai quattro resta vuoto', () => {
  assert.equal(vistaBolla({ ID: 1, Stato: 'Strana', DataScatto: '2026-12-01T09:00:00Z' }).stato, '');
});

test('ordini aperti: l\'evaso no, righe con ordinato, arrivato e quanto manca', async () => {
  const env = await ambiente();
  const r = await env.chiedi(env.L, 'ordini', { commessa: 'MNG' });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.ordini.length, 3);
  assert.ok(r.corpo.ordini.every(o => o.stato !== 'Evaso'));
  for (const o of r.corpo.ordini) {
    assert.equal(o.righe.length, 3);
    assert.equal(o.arrivate, 1);
    assert.deepEqual(o.righe.map(x => x.manca), [0, 10, 30]);
    assert.ok(o.fornitore.endsWith('srl') || o.fornitore.endsWith('spa'));
    // L'articolo viene da `Title` di OrdiniRighe (schema vivo dell'08/12).
    assert.ok(o.righe.every(x => x.articolo.length > 0 && x.unita.length > 0), JSON.stringify(o.righe));
  }
  // Dal più recente: 12/11, 11/11, 10/11.
  assert.deepEqual(r.corpo.ordini.map(o => o.data.slice(0, 10)), ['2026-11-12', '2026-11-11', '2026-11-10']);
  const righe = righeLette(env.finte, 'OrdiniRighe');
  assert.equal(righe.length, 1);
  assert.match(decodeURIComponent(righe[0]), /\(OrdineId eq [0-9]+\) or \(OrdineId eq [0-9]+\) or \(OrdineId eq [0-9]+\)/);
});

// Dal 09/12/2026 niente blocco del 10/12: Carichi si legge da subito.
test('arrivato: legge Carichi già il 09/12, dal più recente e con le righe da confermare', async () => {
  orologio = PRIMA;
  const env = await ambiente();
  const prima = await env.chiedi(env.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(prima.stato, 200);
  assert.equal(prima.corpo.nonAncora, undefined);
  assert.equal(prima.corpo.carichi.length, 6);
  assert.ok(env.finte.stato.richieste.filter(i => i.includes("getbytitle('Carichi')")).length >= 1);
  orologio = DOPO;
  const dopo = await env.chiedi(env.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(dopo.stato, 200, JSON.stringify(dopo.corpo));
  assert.equal(dopo.corpo.nonAncora, undefined);
  assert.equal(dopo.corpo.carichi.length, 6);
  const date = dopo.corpo.carichi.map(c => c.arrivato);
  // DataConsegna arriva in UTC (`2026-12-01T23:00:00Z` è il 02/12 a Roma): il
  // giorno è quello di Roma, non i primi dieci caratteri.
  assert.deepEqual(date, ['2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02']);
  assert.equal(giornoRoma('2026-07-14T22:30:00Z'), '2026-07-15');
  assert.equal(giornoRoma('2026-12-10'), '2026-12-10');
  assert.equal(giornoRoma(''), '');
  assert.equal(dopo.corpo.carichi.filter(c => c.daConfermare).length, 1);
  // Articolo da `Title`, fornitore e fase dalle ricerche `FornitoreRif` e `Fase`.
  for (const c of dopo.corpo.carichi) {
    assert.ok(c.articolo.length > 0, JSON.stringify(c));
    assert.ok(c.fornitore.endsWith('srl') || c.fornitore.endsWith('spa'), JSON.stringify(c));
    assert.equal(c.fase, 'Bonifica');
  }
  orologio = PRIMA;
});

test('chi non può: modulo spento, dispositivo sconosciuto, codice sbagliato, commessa sbagliata, azione sconosciuta', async () => {
  const env = await ambiente();
  const S = nuovoDispositivo('S');
  // Dalla 0.62.0 il Magazzino è acceso per tutte le persone: lo spegne chi
  // amministra, come qui.
  const p = await env.identita.persona('senza-magazzino');
  await env.identita.salvaPersona({ ...p, moduli: p.moduli.filter(m => m !== 'magazzino') });
  await env.registra(S, 'senza-magazzino');
  const spento = await env.chiedi(S, 'bolle', { commessa: 'MNG' });
  assert.equal(spento.stato, 403);
  assert.equal(spento.corpo.esito, 'modulo_spento');
  const X = nuovoDispositivo('X');
  assert.equal((await env.chiedi(X, 'bolle', { commessa: 'MNG' })).corpo.esito, 'telefono_sconosciuto');
  const tok = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' }, { token: 'sbagliato' });
  assert.equal(tok.stato, 401);
  assert.equal(tok.corpo.esito, 'token_non_valido');
  const apice = await env.chiedi(env.L, 'bolle', { commessa: "MNG' or Commessa ne '" });
  assert.equal(apice.stato, 400);
  assert.equal(apice.corpo.campo, 'commessa');
  assert.equal((await env.chiedi(env.L, 'scarichi', { commessa: 'MNG' })).corpo.campo, 'azione');
  // Nessuna di queste è arrivata alle liste.
  assert.equal(env.finte.stato.richieste.length, 0);
  // Dalla 0.66.7 anche `foto` (decisione di Francesco del 15/12/2026: la foto della
  // bolla dal Magazzino); sostituisce l'elenco di quattro della 0.62.0.
  // Dal 30/12/2026 anche `materiali` (richiesta di Francesco: le quantità sommate).
  assert.deepEqual(AZIONI_MAGAZZINO, ['riepilogo', 'bolle', 'ordini', 'arrivato', 'materiali', 'foto']);
});

test('troppe richieste: un 429 si riprova una volta, due danno «occupato»', async () => {
  const env = await ambiente();
  env.finte.stato.troppe = 1;
  const una = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(una.stato, 200);
  assert.deepEqual(env.attese, [1000]);
  env.finte.stato.troppe = 2;
  const due = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(due.stato, 503);
  assert.deepEqual(due.corpo, { esito: 'occupato', lista: 'bolle' });
  // Un Retry-After oltre i 10 secondi non si aspetta.
  env.finte.stato.troppe = 1;
  env.finte.stato.riprovaDopo = 60;
  const lunga = await env.chiedi(env.L, 'ordini', { commessa: 'MNG' });
  assert.equal(lunga.corpo.esito, 'occupato');
  assert.deepEqual(env.attese, [1000, 1000]);
});

test('le attese dei 429 di una richiesta si sommano: oltre 15 s «occupato», prima che il telefono scada a 30', async () => {
  // Ogni lettura prende un 429 con Retry-After 8: il riepilogo ne farebbe
  // quattro (32 s). Si aspetta la prima (8 s); la seconda porterebbe a 16.
  const env = await ambiente();
  env.finte.stato.alterne = true;
  env.finte.stato.riprovaDopo = 8;
  const r = await env.chiedi(env.L, 'riepilogo', {});
  assert.equal(r.stato, 503, JSON.stringify(r.corpo));
  assert.equal(r.corpo.esito, 'occupato');
  assert.deepEqual(env.attese, [8000]);
  // Con 4 s a lettura: 4 attese da 4 = 16 > 15, la quarta non si fa.
  const env2 = await ambiente();
  env2.finte.stato.alterne = true;
  env2.finte.stato.riprovaDopo = 4;
  const r2 = await env2.chiedi(env2.L, 'riepilogo', {});
  assert.equal(r2.corpo.esito, 'occupato');
  assert.deepEqual(env2.attese, [4000, 4000, 4000]);
  // Ogni richiesta ha il suo conto: la successiva riparte da zero.
  env2.finte.stato.alterne = false;
  env2.finte.stato.troppe = 1;
  const r3 = await env2.chiedi(env2.L, 'bolle', { commessa: 'MNG' });
  assert.equal(r3.stato, 200);
});

test('una pagina dopo scartata, o gruppi d\'ordini non letti, dicono «troncato»', async () => {
  // Il $skiptoken nella forma di SharePoint (p_DataConsegna, p_ID) passa.
  orologio = DOPO;
  const vere = creaListeMagazzinoFinte();
  vere.stato.pagina = 2;
  const envV = await ambiente({ finte: vere });
  const c = await envV.chiedi(envV.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(c.corpo.carichi.length, 6);
  assert.equal(c.corpo.troncato, false);
  assert.ok(vere.stato.richieste.some(i => decodeURIComponent(i).includes('p_DataConsegna=')));
  orologio = PRIMA;
  // Un token che il controllo scarta: 2 bolle su 5, e lo dice.
  const strane = creaListeMagazzinoFinte();
  strane.stato.pagina = 2;
  strane.stato.tokenStrano = true;
  const env = await ambiente({ finte: strane });
  const b = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(b.corpo.bolle.length, 2);
  assert.equal(b.corpo.troncato, true);
  const r = await env.chiedi(env.L, 'riepilogo', {});
  assert.equal(r.corpo.troncato, true);
  // 220 ordini aperti da 15 righe: 10 gruppi da 20 fanno esattamente 3.000
  // righe, l'undicesimo gruppo resta da leggere.
  const molti = creaListeMagazzinoFinte({ dati: datiInventati({ commesse: ['MNG'], ordini: 221, righePerOrdine: 15 }) });
  const env2 = await ambiente({ finte: molti });
  const o = await env2.chiedi(env2.L, 'ordini', { commessa: 'MNG' });
  assert.equal(o.stato, 200, JSON.stringify(o.corpo));
  assert.equal(o.corpo.ordini.length, 220);
  assert.equal(o.corpo.ordini.reduce((n, x) => n + x.righe.length, 0), 3000);
  assert.equal(o.corpo.troncato, true);
  // Senza troncamento il riepilogo lo dice falso.
  const env3 = await ambiente();
  assert.equal((await env3.chiedi(env3.L, 'riepilogo', {})).corpo.troncato, false);
});

test('lettura negata su Carichi e colonna mancante: si dice quale lista e quale colonna', async () => {
  orologio = DOPO;
  const finte = creaListeMagazzinoFinte();
  finte.stato.negata = 'Carichi';
  const env = await ambiente({ finte });
  const n = await env.chiedi(env.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(n.stato, 502);
  assert.deepEqual(n.corpo, { esito: 'lettura_negata', lista: 'carichi' });
  assert.ok(env.registro.some(x => x.startsWith('arrivato: SharePoint GET 403')));
  orologio = PRIMA;
  const colonne = { ...COLONNE, OrdiniRighe: COLONNE.OrdiniRighe.filter(c => c !== 'QuantitaConsegnata') };
  const env2 = await ambiente({ finte: creaListeMagazzinoFinte({ colonne }) });
  const m = await env2.chiedi(env2.L, 'ordini', { commessa: 'MNG' });
  assert.equal(m.stato, 502);
  assert.deepEqual(m.corpo, { esito: 'campi_mancanti', lista: 'righe', campi: ['QuantitaConsegnata'] });
});

test('paginazione: pagine da 2 per 5 bolle sono 3 letture; 600 bolle si fermano a 500 con «troncato»', async () => {
  const finte = creaListeMagazzinoFinte();
  finte.stato.pagina = 2;
  const env = await ambiente({ finte });
  const r = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(r.corpo.bolle.length, 5);
  assert.equal(righeLette(finte, 'BolleInArrivo').length, 3);
  const molte = creaListeMagazzinoFinte({ dati: datiInventati({ commesse: ['MNG'], bolle: 600 }) });
  const env2 = await ambiente({ finte: molte });
  const t = await env2.chiedi(env2.L, 'bolle', { commessa: 'MNG' });
  assert.equal(t.corpo.bolle.length, 500);
  assert.equal(t.corpo.troncato, true);
  assert.equal(righeLette(molte, 'BolleInArrivo').length, 1);
});

test('una lista che ignorasse il filtro non porta righe di altri cantieri né ordini evasi', async () => {
  orologio = DOPO;
  const finte = creaListeMagazzinoFinte();
  finte.stato.ignoraFiltro = true;
  const env = await ambiente({ finte });
  const b = await env.chiedi(env.L, 'bolle', { commessa: 'MNG' });
  assert.equal(b.corpo.bolle.length, 5);
  const o = await env.chiedi(env.L, 'ordini', { commessa: 'MNG' });
  assert.equal(o.corpo.ordini.length, 3);
  assert.ok(o.corpo.ordini.every(x => x.righe.length === 3));
  const c = await env.chiedi(env.L, 'arrivato', { commessa: 'SNZ2.2' });
  assert.equal(c.corpo.carichi.length, 6);
  orologio = PRIMA;
});

test('i campi chiesti sono quelli dichiarati, e le cause degli errori hanno un nome', () => {
  for (const [lista, c] of Object.entries(CAMPI)) {
    for (const r of c.richieste) assert.ok(typeof r === 'string' && r.length > 1, lista);
  }
  assert.equal(causaErroreMagazzino({ stato: 429 }), 'occupato');
  assert.equal(causaErroreMagazzino({ stato: 404 }), 'lista_non_trovata');
  assert.equal(causaErroreMagazzino({ stato: 500, message: 'SPQueryThrottledException' }), 'soglia');
  assert.equal(causaErroreMagazzino({ stato: 500 }), 'errore_lista');
});

// Dalla 0.63.0 (consegna §7, vista «Per fornitore»): due colonne facoltative.
test('per fornitore: consegna prevista degli ordini e chiave della bolla dei carichi; senza le colonne la vista regge', async () => {
  const env = await ambiente();
  const o = await env.chiedi(env.L, 'ordini', { commessa: 'MNG' });
  assert.equal(o.stato, 200, JSON.stringify(o.corpo));
  // Dal più recente: il terzo (15/12 a mezzogiorno UTC), il secondo (vuota), il
  // primo (mezzanotte di Roma del 10/12, che in UTC è il 09/12).
  assert.deepEqual(o.corpo.ordini.map(x => x.consegnaPrevista), ['2026-12-15', '', '2026-12-10']);
  const a = await env.chiedi(env.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(a.stato, 200, JSON.stringify(a.corpo));
  assert.ok(a.corpo.carichi.every(c => /^bolla-MNG-[0-4]$/.test(c.idClient)), JSON.stringify(a.corpo.carichi.map(c => c.idClient)));
  assert.ok(righeLette(env.finte, 'Ordini').every(i => decodeURIComponent(i).includes('ConsegnaPrevista')));
  assert.ok(righeLette(env.finte, 'Carichi').every(i => decodeURIComponent(i).includes('IdClient')));

  // Liste senza le due colonne: niente errore, il dato resta vuoto.
  const colonne = { ...COLONNE, Ordini: COLONNE.Ordini.filter(c => c !== 'ConsegnaPrevista'), Carichi: COLONNE.Carichi.filter(c => c !== 'IdClient') };
  const senza = await ambiente({ finte: creaListeMagazzinoFinte({ colonne }) });
  const o2 = await senza.chiedi(senza.L, 'ordini', { commessa: 'MNG' });
  assert.equal(o2.stato, 200, JSON.stringify(o2.corpo));
  assert.ok(o2.corpo.ordini.every(x => x.consegnaPrevista === ''));
  const a2 = await senza.chiedi(senza.L, 'arrivato', { commessa: 'MNG' });
  assert.equal(a2.stato, 200, JSON.stringify(a2.corpo));
  assert.equal(a2.corpo.carichi.length, 6);
  assert.ok(a2.corpo.carichi.every(c => c.idClient === ''));
  assert.ok(righeLette(senza.finte, 'Ordini').every(i => !decodeURIComponent(i).includes('ConsegnaPrevista')));
});

// --- La foto della bolla dal Magazzino (dalla 0.66.7, decisione di Francesco del 15/12/2026) ---
// PREVISIONE, scritta prima di girarlo (sul codice della 0.66.6 l'azione `foto`
// non c'è: 400 `campo: azione` in tutti i casi):
//   - chi ha il Magazzino riceve la foto in binario, col tipo deciso dai byte;
//     la riga si cerca per id E commessa, e si scarica il suo FileRef;
//   - una bolla di un altro cantiere: 404 `bolla_sconosciuta`, niente scaricato;
//   - id non valido: 400 `campo: id`, nessuna lettura;
//   - file sparito 404 `allegato_sparito`; oltre 12 MB 413 `foto_troppo_grande`
//     senza scaricare; un guasto nello scarico 500 `errore_lettura_foto`;
//   - chi non ha il Magazzino: 403 `modulo_spento`, nessuna lettura e niente scaricato;
//   - lettura negata su BolleInArrivo: 502 `lettura_negata` con la lista `bolle`.
const JPEG_FINTO = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0xFF, 0xD9]);
function scaricaFinto(risposte = {}) {
  const chiesti = [];
  const scarica = async fileRef => {
    chiesti.push(fileRef);
    if (Object.prototype.hasOwnProperty.call(risposte, fileRef)) {
      const r = risposte[fileRef];
      if (r instanceof Error) throw r;
      return r;
    }
    return JPEG_FINTO;
  };
  return { scarica, chiesti };
}
const bollaDi = (finte, commessa, n) => finte.dati.BolleInArrivo.filter(b => b.Commessa === commessa)[n];

test('foto della bolla: in binario, col tipo dai byte, cercata per id e commessa', async () => {
  const s = scaricaFinto();
  const env = await ambiente({ scarica: s.scarica });
  const b = bollaDi(env.finte, 'MNG', 2);
  const r = await env.chiedi(env.L, 'foto', { commessa: 'MNG', id: b.ID });
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.ok(Buffer.isBuffer(r.binario) && r.binario.equals(JPEG_FINTO));
  assert.equal(r.tipo, 'image/jpeg');
  assert.deepEqual(s.chiesti, [b.FileRef]);
  const lette = righeLette(env.finte, 'BolleInArrivo').map(decodeURIComponent);
  assert.equal(lette.length, 1);
  assert.ok(lette[0].includes(`(ID eq ${b.ID}) and (Commessa eq 'MNG')`), lette[0]);
  assert.ok(lette[0].includes('$select=ID,Commessa,FileRef,File/Length') && lette[0].includes('$expand=File'), lette[0]);
  assert.deepEqual(env.accessi, [`Lettore Magazzino foto MNG ${b.ID}`]);
  // Un file che non è un'immagine nota: il tipo resta generico, non quello del nome.
  const s2 = scaricaFinto({ [b.FileRef]: Buffer.from('non sono una foto') });
  const env2 = await ambiente({ scarica: s2.scarica });
  const r2 = await env2.chiedi(env2.L, 'foto', { commessa: 'MNG', id: b.ID });
  assert.equal(r2.tipo, 'application/octet-stream');
});

test('foto della bolla: altro cantiere, id non valido, file sparito, troppo grande, scarico guasto', async () => {
  const env = await ambiente();
  const mng = bollaDi(env.finte, 'MNG', 0);
  const snz = bollaDi(env.finte, 'SNZ2.2', 0);
  const rotta = bollaDi(env.finte, 'MNG', 3);
  const grande = bollaDi(env.finte, 'MNG', 4);
  grande.File = { Length: String(13 * 1024 * 1024) };
  const s = scaricaFinto({ [mng.FileRef]: null, [rotta.FileRef]: new Error('SharePoint GET 500') });
  const e2 = await ambiente({ finte: env.finte, scarica: s.scarica });
  const altro = await e2.chiedi(e2.L, 'foto', { commessa: 'MNG', id: snz.ID });
  assert.equal(altro.stato, 404);
  assert.equal(altro.corpo.esito, 'bolla_sconosciuta');
  for (const id of [0, -1, 1.5, 'x', undefined]) {
    const r = await e2.chiedi(e2.L, 'foto', { commessa: 'MNG', id });
    assert.equal(r.stato, 400, String(id));
    assert.equal(r.corpo.campo, 'id', String(id));
  }
  assert.equal(righeLette(e2.finte, 'BolleInArrivo').length, 1, 'gli id non validi non leggono');
  const sparito = await e2.chiedi(e2.L, 'foto', { commessa: 'MNG', id: mng.ID });
  assert.equal(sparito.stato, 404);
  assert.equal(sparito.corpo.esito, 'allegato_sparito');
  const troppo = await e2.chiedi(e2.L, 'foto', { commessa: 'MNG', id: grande.ID });
  assert.equal(troppo.stato, 413);
  assert.equal(troppo.corpo.esito, 'foto_troppo_grande');
  const guasto = await e2.chiedi(e2.L, 'foto', { commessa: 'MNG', id: rotta.ID });
  assert.equal(guasto.stato, 500);
  assert.equal(guasto.corpo.esito, 'errore_lettura_foto');
  assert.ok(e2.registro.some(x => /^foto_file: SharePoint GET 500/.test(x)), e2.registro.join(' | '));
  // Scaricati solo il file sparito e quello guasto: né l'altro cantiere né il troppo grande.
  assert.deepEqual(s.chiesti, [mng.FileRef, rotta.FileRef]);
});

test('foto della bolla: chi non ha il Magazzino non la vede; lettura negata si dice per lista', async () => {
  const s = scaricaFinto();
  const env = await ambiente({ scarica: s.scarica });
  const b = bollaDi(env.finte, 'MNG', 1);
  const S = nuovoDispositivo('S');
  const p = await env.identita.persona('senza-magazzino');
  await env.identita.salvaPersona({ ...p, moduli: p.moduli.filter(m => m !== 'magazzino') });
  await env.registra(S, 'senza-magazzino');
  const spento = await env.chiedi(S, 'foto', { commessa: 'MNG', id: b.ID });
  assert.equal(spento.stato, 403);
  assert.equal(spento.corpo.esito, 'modulo_spento');
  assert.equal(spento.binario, undefined);
  assert.equal(env.finte.stato.richieste.length, 0);
  assert.deepEqual(s.chiesti, []);
  env.finte.stato.negata = 'BolleInArrivo';
  const negata = await env.chiedi(env.L, 'foto', { commessa: 'MNG', id: b.ID });
  assert.equal(negata.stato, 502);
  assert.equal(negata.corpo.esito, 'lettura_negata');
  assert.equal(negata.corpo.lista, 'bolle');
  assert.deepEqual(s.chiesti, []);
});
