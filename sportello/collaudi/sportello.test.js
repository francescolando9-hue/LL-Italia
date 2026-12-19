// Il collaudo dello sportello: richieste vere, attraverso il relay finto, contro
// la previsione scritta in `PrevisioneCollaudo.md` (sezione A). Dati inventati,
// in cartelle temporanee.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  creaAlbero, creaCollegamenti, avviaTutto, impronta, CHIAVE_CONTEGGIO,
} from './aiuto.js';

let albero;
let banco;
let collegamenti;
let richieste = 0;
const R = 'Archivio/Commessa1/Fornitori/Alfa/SL';

before(async () => {
  albero = creaAlbero();
  collegamenti = creaCollegamenti(albero);
  banco = await avviaTutto(albero);
});
after(async () => {
  await banco.chiudi();
  fs.rmSync(albero.base, { recursive: true, force: true });
});

async function chiedi(campi, opz) {
  richieste += 1;
  return banco.relay.chiedi(banco.prova.corpo(campi, opz));
}
const esito = r => JSON.parse(r.corpo.toString('utf8')).esito;
async function rifiutata(campi, stato, motivo, opz) {
  const r = await chiedi(campi, opz);
  assert.equal(r.stato, stato, `stato atteso ${stato}, avuto ${r.stato} (${r.corpo.toString().slice(0, 80)})`);
  assert.equal(esito(r), motivo);
  assert.equal(r.tipo.startsWith('application/json'), true);
}

// --- Le buone --------------------------------------------------------------
test('B1 pdf piccolo: 200 e byte uguali', async () => {
  const r = await chiedi({ tipo: 'pdf', riferimento: `${R}/Sal01.pdf` });
  assert.equal(r.stato, 200);
  assert.equal(r.tipo, 'application/pdf');
  assert.equal(impronta(r.corpo), impronta(albero.file.pdf));
});
test('B2 bozza (Excel): 200 e byte uguali', async () => {
  const r = await chiedi({ tipo: 'bozza', riferimento: `${R}/Bozza01.xlsx` });
  assert.equal(r.stato, 200);
  assert.match(r.tipo, /spreadsheetml/);
  assert.equal(impronta(r.corpo), impronta(albero.file.bozza));
});
test('B3 conteggio (Excel): 200 e byte uguali', async () => {
  const r = await chiedi({ tipo: 'conteggio', riferimento: `${R}/Conteggio01.xlsx` });
  assert.equal(r.stato, 200);
  assert.equal(impronta(r.corpo), impronta(albero.file.conteggio));
});
test('B4 file di 100 kB (rendezvous): 200 e byte uguali', async () => {
  const r = await chiedi({ tipo: 'pdf', riferimento: `${R}/Cento.pdf` });
  assert.equal(r.stato, 200);
  assert.equal(impronta(r.corpo), impronta(albero.file.cento));
  assert.ok(banco.relay.stato.rendezvousAperti >= 1, 'la risposta grande deve passare dal rendezvous');
});
test('B5 file di esattamente 8 MiB (rendezvous): 200, byte uguali, sotto 3 s', async () => {
  const t = Date.now();
  const r = await chiedi({ tipo: 'pdf', riferimento: `${R}/Otto.pdf` });
  const ms = Date.now() - t;
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.length, 8 * 1024 * 1024);
  assert.equal(impronta(r.corpo), impronta(albero.file.otto));
  console.log(`  (8 MiB in ${ms} ms)`);
  assert.ok(ms < 3000, `8 MiB in ${ms} ms`);
});

// --- Le cattive: la richiesta -------------------------------------------------
test('C1 chiave con formato non valido: 400', () => rifiutata({ chiave: 'chiave senza forma' }, 400, 'richiesta_non_valida'));
test('C2 tipo non ammesso: 400', () => rifiutata({ tipo: 'percorso' }, 400, 'tipo_non_ammesso'));
test('C3 riferimento con ..: 403', () => rifiutata({ riferimento: `${R}/../../Soci/SL/Soci.pdf` }, 403, 'percorso_non_ammesso'));
test('C4 riferimento con lettera di unità: 403', () => rifiutata({ riferimento: `Z:${'\\'}Archivio${'\\'}Commessa1${'\\'}Alfa${'\\'}Sal01.pdf` }, 403, 'percorso_non_ammesso'));
test('C5 riferimento di rete: 403', () => rifiutata({ riferimento: `${'\\'.repeat(2)}macchina${'\\'}cartella${'\\'}Sal01.pdf` }, 403, 'percorso_non_ammesso'));
test('C6 riferimento con flusso alternativo: 403', () => rifiutata({ riferimento: `${R}/Sal01.pdf:flusso` }, 403, 'percorso_non_ammesso'));
test('C7 nome riservato di Windows: 403', () => rifiutata({ riferimento: `${R}/NUL.pdf` }, 403, 'percorso_non_ammesso'));
test('C8 cartella Soci: 403', () => rifiutata({ riferimento: 'Archivio/Commessa1/Soci/SL/Soci.pdf' }, 403, 'cartella_esclusa'));
test('C9 cartella Amministrazione: 403', () => rifiutata({ riferimento: 'Archivio/Commessa1/Fornitori/Amministrazione/SL/Conti.pdf' }, 403, 'cartella_esclusa'));
test('C10 cartella Configurazione: 403', () => rifiutata({ riferimento: 'Archivio/Commessa1/Fornitori/Configurazione/SL/Chiavi.pdf' }, 403, 'cartella_esclusa'));
test('C11 cartella fuori dall\'elenco: 403', () => rifiutata({ riferimento: 'Archivio/Commessa1/Altro/SL/Fuori.pdf' }, 403, 'cartella_non_ammessa'));
test('C12 sottocartella dentro una SL: 403', () => rifiutata({ riferimento: `${R}/Superati/Vecchio.pdf` }, 403, 'cartella_non_ammessa'));
test('C13 estensione .docx: 403', () => rifiutata({ tipo: 'conteggio', riferimento: `${R}/Relazione.docx` }, 403, 'estensione_non_ammessa'));
test('C14 estensione .xlsm: 403', () => rifiutata({ tipo: 'bozza', riferimento: `${R}/Macro.xlsm` }, 403, 'estensione_non_ammessa'));
test('C15 tipo pdf su un .xlsx: 403', () => rifiutata({ tipo: 'pdf', riferimento: `${R}/Bozza01.xlsx` }, 403, 'estensione_non_ammessa'));
test('C16 giunzione che porta fuori: 403', () => rifiutata({ riferimento: 'Archivio/Commessa1/Fornitori/Giunta/SL/Segreto.pdf' }, 403, 'collegamento_fuori'));
test('C17 collegamento a file che porta fuori: 403', async t => {
  if (!collegamenti.collegamentoFile) { t.skip('il sistema non lascia creare collegamenti a file senza privilegi: saltato'); return; }
  await rifiutata({ riferimento: `${R}/Collegato.pdf` }, 403, 'collegamento_fuori');
});
test('C18 file mancante: 404', () => rifiutata({ riferimento: `${R}/NonEsiste.pdf` }, 404, 'file_non_trovato'));
test('C19 file di 8 MiB + 1 byte: 413', () => rifiutata({ riferimento: `${R}/Troppo.pdf` }, 413, 'file_troppo_grande'));
test('C20 .pdf che dentro non è un PDF: 422', () => rifiutata({ riferimento: `${R}/Falso.pdf` }, 422, 'contenuto_non_valido'));

// --- Le cattive: il sigillo ------------------------------------------------------
test('C21 sigillo mancante: 401', () => rifiutata({}, 401, 'sigillo_mancante', { senzaSigillo: true }));
test('C22 sigillo sbagliato: 401', async () => {
  const c = banco.prova.corpo({});
  c.sigillo = c.sigillo.slice(0, -2) + (c.sigillo.endsWith('AA') ? 'BB' : 'AA');
  richieste += 1;
  const r = await banco.relay.chiedi(c);
  assert.equal(r.stato, 401);
  assert.equal(esito(r), 'sigillo_non_valido');
});
test('C23 sigillo scaduto (10 minuti prima): 401', () => rifiutata({}, 401, 'sigillo_scaduto', { istante: Date.now() - 10 * 60 * 1000 }));
test('C24 stessa richiesta ripetuta: 401', async () => {
  const c = banco.prova.corpo({});
  richieste += 2;
  const a = await banco.relay.chiedi(c);
  const b = await banco.relay.chiedi(c);
  assert.equal(a.stato, 200);
  assert.equal(b.stato, 401);
  assert.equal(esito(b), 'sigillo_ripetuto');
});

// --- Le cattive: il resto ----------------------------------------------------------
test('C25 file di fermo: 503, e B6 tolto il fermo si riapre', async () => {
  fs.writeFileSync(banco.prova.fileDiFermo, 'fermo');
  await rifiutata({}, 503, 'sportello_fermato');
  fs.unlinkSync(banco.prova.fileDiFermo);
  const r = await chiedi({});
  assert.equal(r.stato, 200, 'B6: dopo aver tolto il fermo la richiesta buona passa');
});
test('C26 corpo che non è JSON: 400', async () => {
  richieste += 1;
  const r = await banco.relay.chiedi('questo non è json');
  assert.equal(r.stato, 400);
  assert.equal(esito(r), 'richiesta_non_valida');
});
test('C27 metodo GET: 405', async () => {
  richieste += 1;
  const r = await banco.relay.chiedi('', { metodo: 'GET' });
  assert.equal(r.stato, 405);
});
test('C28 corpo oltre 8 kB: 400', async () => {
  richieste += 1;
  const r = await banco.relay.chiedi(JSON.stringify({ x: 'a'.repeat(9000) }));
  assert.equal(r.stato, 400);
  assert.equal(esito(r), 'richiesta_non_valida');
});

// --- I conti -------------------------------------------------------------------------
test('conti: una riga di registro per richiesta, nessuna scrittura sulle cartelle servite', async () => {
  const righe = banco.prova.righeRegistro();
  const attese = richieste;
  console.log(`  (richieste ${attese}, righe di registro ${righe.length}, ok ${righe.filter(r => r.esito === 'ok').length}, rifiutate ${righe.filter(r => r.esito === 'rifiutata').length})`);
  assert.equal(righe.length, attese);
  const buone = 6 + 1; // B1–B5, B6 e la prima di C24 (il nonce ripetuto passa la prima volta)
  assert.equal(righe.filter(r => r.esito === 'ok').length, buone);
  assert.equal(righe.filter(r => r.esito === 'rifiutata').length, attese - buone);
  assert.ok(righe.filter(r => r.esito === 'rifiutata').every(r => r.motivo !== ''));
  // Il registro non porta percorsi: al più il nome del file.
  assert.ok(righe.every(r => !/[\\/]/.test(r.file)));
  // Niente di scritto dentro le cartelle servite: l'albero ha solo i file creati dal collaudo.
  const dentro = [];
  const visita = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => (e.isDirectory() ? visita(path.join(d, e.name)) : dentro.push(e.name)));
  visita(path.join(albero.radice, 'Archivio', 'Commessa1', 'Fornitori', 'Alfa'));
  assert.ok(!dentro.some(n => /registro|log$/i.test(n)));
  assert.equal(CHIAVE_CONTEGGIO.includes('/'), true);
});
