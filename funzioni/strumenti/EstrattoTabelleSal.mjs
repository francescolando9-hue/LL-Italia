// L'estratto delle tabelle dei SAL per i collaudi: colonne, tipi, vincoli e parametri delle due
// procedure, letti dallo script SQL dell'area SAL. Lo script non sta in questo repository, che è
// pubblico: qui se ne tengono solo la forma e l'impronta SHA-256
// (funzioni/collaudi/estratto-tabelle-sal.json), da cui il database finto prende le sue regole.
//
//   node funzioni/strumenti/EstrattoTabelleSal.mjs <script.sql>              confronta con l'estratto
//   node funzioni/strumenti/EstrattoTabelleSal.mjs <script.sql> --scrivi     lo riscrive
//
// Va rilanciato quando lo script cambia: se il confronto dà una differenza, prima si guarda cosa è
// cambiato, poi si riscrive l'estratto e si rilanciano i collaudi.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const ESTRATTO = new URL('../collaudi/estratto-tabelle-sal.json', import.meta.url);

export function estrai(testo) {
  const tabelle = {};
  for (const m of testo.matchAll(/CREATE TABLE sal\.(\w+) \(\r?\n([\s\S]*?)\r?\n\);/g)) {
    tabelle[m[1]] = [...m[2].matchAll(/^\s{4}(\w+)\s+(int|bit|datetime2\(\d\)|date|decimal\(\d+,\d+\)|nvarchar\((?:\d+|max)\))([^\r\n]*)/gm)].map(([, nome, tipo, resto]) => {
      const scelte = /CHECK \(\w+ IN \(([^)]*)\)\)/.exec(resto);
      return {
        nome, tipo,
        ...(/\bNOT NULL\b/.test(resto) ? { obbligatoria: true } : {}),
        ...(/\bUNIQUE\b|PRIMARY KEY/.test(resto) ? { unica: true } : {}),
        ...(scelte ? { scelte: [...scelte[1].matchAll(/N'([^']*)'/g)].map(x => x[1]) } : {}),
      };
    });
  }
  const procedure = {};
  for (const m of testo.matchAll(/CREATE OR ALTER PROCEDURE sal\.(\w+)\r?\n([\s\S]*?)\r?\nAS\r?\n([\s\S]*?)\r?\nEND;/g)) {
    const [, nome, testa, corpo] = m;
    const inserisce = /INSERT INTO sal\.(\w+) \(([^)]*)\)/.exec(corpo);
    const rende = /SELECT (ID, [\w, ]+)\r?\n\s*FROM/.exec(corpo);
    const lista = s => s.split(',').map(x => x.trim());
    procedure[nome] = {
      tabella: inserisce[1],
      parametri: [...testa.matchAll(/@(\w+) (nvarchar\(max\)|datetime2\(\d\)|decimal\(\d+,\d+\))( = NULL)?/g)].map(p => ({ nome: p[1], tipo: p[2], ...(p[3] ? { facoltativo: true } : {}) })),
      inserisce: lista(inserisce[2]),
      rende: lista(rende[1]),
    };
  }
  return { impronta: createHash('sha256').update(testo, 'utf8').digest('hex'), tabelle, procedure };
}

const [, , file, opzione] = process.argv;
if (file) {
  const nuovo = `${JSON.stringify(estrai(fs.readFileSync(file, 'utf8')), null, 1)}\n`;
  if (opzione === '--scrivi') {
    fs.writeFileSync(ESTRATTO, nuovo);
    console.log(`estratto scritto, impronta ${JSON.parse(nuovo).impronta}`);
  } else {
    const uguale = fs.readFileSync(ESTRATTO, 'utf8').replace(/\r\n/g, '\n') === nuovo;
    console.log(uguale ? `estratto uguale allo script, impronta ${JSON.parse(nuovo).impronta}` : 'DIVERSO: lo script è cambiato, o l\'estratto non è il suo');
    process.exitCode = uguale ? 0 : 1;
  }
}
