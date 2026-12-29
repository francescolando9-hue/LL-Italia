// Le voci di un SAL quando il certificato contiene barre verticali. DATI INVENTATI.
//
// Il giro compone `ChiaveRiga` così: chiave della fattura + `|S` + certificato + `|` + riga, e `#n`
// dalla seconda volta. Barre ce ne sono nella chiave e nel certificato: l'inizio lo dà il campo
// `Chiave`, la riga si stacca dall'ultima barra.
//
// PREVISIONE, scritta prima della correzione. Col codice di prima: V1 e V3 rossi (certificato con le
// barre: `voceSal` nullo o pezzo sbagliato), V2 verde. Dopo: 3 verdi.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creaListaEsitiRighe } from '../src/lista-esiti-righe.js';
import { creaListaEsitiRigheFinta, righeDiProva } from './lista-esiti-righe-finta.js';

const SITO = 'https://esempio.sharepoint.invalid/sites/prova';
const CERTIFICATO = 'ForFornitore|SituazioneLavori|02';

async function leggi(chiave, voci) {
  const sp = creaListaEsitiRigheFinta();
  sp.stato.righe.push(...righeDiProva(chiave, { sito: SITO }));
  voci.forEach((v, i) => sp.stato.righe.push({ ...righeDiProva(chiave, { sito: SITO, sal: true })[3], ID: 50 + i, NumeroLinea: null, ChiaveRiga: `${chiave}${v}` }));
  return creaListaEsitiRighe({ sito: SITO, chiama: sp.chiama }).dellaFattura(chiave);
}
const vociDi = righe => righe.slice(3).map(r => r.voceSal);

test('V1. un certificato con le barre dentro resta intero, anche con la riga ripetuta', async () => {
  const righe = await leggi('IT00000000000|MNG|2026|15', [`|S${CERTIFICATO}|12`, `|S${CERTIFICATO}|12#2`, `|S${CERTIFICATO}|3`]);
  assert.deepEqual(righe.slice(0, 3).map(r => [r.numeroLinea, r.voceSal]), [[1, null], [2, null], [3, null]]);
  assert.deepEqual(vociDi(righe), [
    { certificato: CERTIFICATO, riga: '3', ripetuta: null },
    { certificato: CERTIFICATO, riga: '12', ripetuta: null },
    { certificato: CERTIFICATO, riga: '12', ripetuta: 2 },
  ]);
  assert.ok(righe.slice(3).every(r => r.linkSal.startsWith(SITO) && r.certificatoSal === 'SAL 7'), 'titolo e «Apri il SAL» ci sono');
});

test('V2. un certificato senza barre: come prima; ciò che non è una voce del SAL resta fuori', async () => {
  const righe = await leggi('IT00000000000|MNG|2026|15', ['|S7|12', '|S7|12#2', '|S|4', '|S7', '|altro|4', '|S7|']);
  const voci = vociDi(righe).filter(Boolean);
  assert.deepEqual(voci, [{ certificato: '7', riga: '12', ripetuta: null }, { certificato: '7', riga: '12', ripetuta: 2 }]);
  assert.equal(righe.length, 9);
});

test('V3. «|S» dentro la chiave della fattura, e dentro il certificato, non ingannano', async () => {
  const righe = await leggi('IT00000000000|SNZ2.1|2026|S9', [`|S${CERTIFICATO}|12`, '|SFor|SAL|7|4']);
  assert.deepEqual(vociDi(righe), [{ certificato: 'For|SAL|7', riga: '4', ripetuta: null }, { certificato: CERTIFICATO, riga: '12', ripetuta: null }]);
  // Una riga senza numero di linea e senza voce non prende il certificato dalla chiave.
  const senza = await leggi('IT00000000000|MNG|2026|S9', ['|4']);
  assert.deepEqual(vociDi(senza).concat(senza.map(r => r.voceSal)).filter(Boolean), []);
});
