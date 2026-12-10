// Genera modules/sal/lavorazioni.js: il nome di ogni lavorazione dal suo codice
// (LAV01240 → «Contributo magazzino»), dal master del gruppo
// `StandardAziendale\Lavorazioni.json`. Serve alla 0.65.0: dal 10/12/2026 il
// giro scrive in RigheConteggiSal il codice, non il nome (ritorno del SAL del
// 10/12/2026 17:45), e a schermo va il nome. Se il master cambia, si rilancia.
//
//   node strumenti/lavorazioni/genera-nomi-lavorazioni.mjs <percorso di Lavorazioni.json>
//
// Nel file entrano solo codice e nome (niente prezzi né altro): lo stesso
// livello delle fasi già in core/fasi.js. Versione e impronta del master in testa.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const sorgente = process.argv[2];
if (!sorgente) { console.error('uso: node genera-nomi-lavorazioni.mjs <Lavorazioni.json>'); process.exit(1); }
const testo = readFileSync(sorgente, 'utf8');
const master = JSON.parse(testo.replace(/^﻿/, ''));
const elenco = master.lavorazioni || master.voci || [];
const coppie = elenco
  .filter(x => /^LAV\d{5}$/.test(String(x.codice || '')) && String(x.nome || '').trim())
  .map(x => [x.codice, String(x.nome).trim()])
  .sort((a, b) => a[0].localeCompare(b[0]));
if (coppie.length === 0) { console.error('Nessuna lavorazione letta: struttura del master inattesa.'); process.exit(1); }
const impronta = createHash('sha256').update(testo).digest('hex');
const uscita = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'modules', 'sal', 'lavorazioni.js');
const righe = coppie.map(([c, n]) => `  ${c}: ${JSON.stringify(n)},`).join('\n');
writeFileSync(uscita, `// GENERATO da strumenti/lavorazioni/genera-nomi-lavorazioni.mjs: non si corregge a mano.
// Il nome di ogni lavorazione dal suo codice, dal master del gruppo
// StandardAziendale\\Lavorazioni.json versione ${master.versione || '?'}
// (impronta del master ${master.impronta || '?'}; impronta del file letto ${impronta}).
// ${coppie.length} lavorazioni. Si carica solo nel modulo SAL, a richiesta.
export const VERSIONE_MASTER = ${JSON.stringify(master.versione || '')};
export const NOMI_LAVORAZIONI = Object.freeze({
${righe}
});
`, 'utf8');
console.log(`Scritto ${uscita}: ${coppie.length} lavorazioni, master ${master.versione}.`);
