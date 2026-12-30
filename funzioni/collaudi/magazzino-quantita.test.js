// Le quantità del Magazzino, scritte in un modo solo, e i testi brevi di «Arrivato» (passaggio della
// Grafica, 30/12/2026). DATI INVENTATI.
//
// PREVISIONE, scritta prima del codice:
//   1. I testi: quattro frasi, ognuna entro 15 parole, col rimando a «Per data».
//   2. «Per fornitore» al telefono: «140 sacchi», «1 bancale», quattro decimali, numero e unità uniti
//      da uno spazio che non va a capo; una quantità che manca è «Quantità non indicata», mai «—» né 0.
//   3. Il formato dei numeri sta solo in core/unita.js: nessuna pagina del Magazzino ne ha uno suo, e
//      nessuna accosta a mano numero e unità di un carico.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { soloNumero } from '../../core/unita.js';
import { raggruppa, filtra, disegnaBlocchi } from '../../modules/magazzino/fornitori.js';
import { SCRITTA_ARRIVATO, fraseFuori } from '../../modules/magazzino/materiali.js';
import { FRASI } from '../../modules/magazzino/servizio.js';

const carico = (id, articolo, quantita, unita, altro = {}) => ({
  id, idClient: `prova-${id}`, articolo, quantita, unita, fornitore: 'Alfa Prova srl', idFornitore: 41, bolla: `N${id}`, fase: 'Murature', natura: 'Materiale', arrivato: '2026-12-20', ...altro,
});
const telefono = carichi => disegnaBlocchi(filtra(raggruppa({ carichi })), { commessa: 'MNG', aperti: new Set() });

test('1 i testi di «Arrivato»: brevi, col rimando a «Per data»', () => {
  assert.equal(SCRITTA_ARRIVATO, 'È il materiale arrivato, non la giacenza: usato, reso e spostato non sono tolti.');
  assert.equal(fraseFuori({ altre: 1 }), '1 riga fuori dai totali, perché forse non è materiale: è in «Per data».');
  assert.equal(fraseFuori({ altre: 3 }), '3 righe fuori dai totali, perché forse non sono materiale: sono in «Per data».');
  assert.equal(fraseFuori({ altre: 0 }), '');
  assert.equal(FRASI.materiali_non_disponibili, 'Totali per materiale non ancora disponibili: le singole righe sono in «Per data».');
  for (const t of [SCRITTA_ARRIVATO, fraseFuori({ altre: 1 }), fraseFuori({ altre: 3 }), FRASI.materiali_non_disponibili]) assert.ok(t.split(/\s+/).length <= 15, t);
});

test('2 «Per fornitore» al telefono: numero e unità insieme, al plurale', () => {
  const html = telefono([carico(1, 'Colla', 100, 'sacco'), carico(2, 'Colla', 40, 'sacco'), carico(3, 'Mattoni', 1, 'bancale'), carico(4, 'Rete', 1240.1234, 'm²')]);
  for (const x of ['140\u00a0sacchi', '1\u00a0bancale', '1.240,1234\u00a0m²']) assert.ok(html.includes(`>${x}<`), x);
  const vuota = telefono([carico(5, 'Paraspigoli', null, 'pz')]);
  assert.match(vuota, />Quantità non indicata</);
  assert.doesNotMatch(vuota, />(—|0)[\s\u00a0]*pz</);
  assert.match(telefono([carico(6, 'Colla', 0.1234, 'sacco', { daConfermare: true })]), />0,1234 con fase da confermare</);
  assert.deepEqual([soloNumero(1500), soloNumero(0.12345), soloNumero(0), soloNumero(null), soloNumero(NaN)], ['1.500', '0,1235', '0', '—', '—']);
});

test('3 un formato solo per tutto il Magazzino', () => {
  const cartella = new URL('../../modules/magazzino/', import.meta.url);
  for (const f of readdirSync(cartella).filter(n => n.endsWith('.js'))) {
    const testo = readFileSync(new URL(f, cartella), 'utf8');
    assert.doesNotMatch(testo, /NumberFormat/, `${f}: un formato suo`);
    assert.doesNotMatch(testo, /\((?:c|m)\.quantita\)\)\} \$\{e\(/, `${f}: numero e unità accostati a mano`);
  }
});
