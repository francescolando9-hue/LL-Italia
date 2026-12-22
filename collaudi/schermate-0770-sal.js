// Tavole del n. 76 del SAL (confronti della testata) per il Designer, prima dell'unione.
//
// NON è un collaudo (il nome non comincia con due cifre): lancia il collaudo 125 con la leva SCHERMATE, che salva le PNG. Si usa a mano:
//   DESTINAZIONE=<cartella> COLLAUDI_PORTA=4722 node collaudi/schermate-0770-sal.js
// Nome delle PNG: AppRitocchiSal[Tavola][larghezza][Chiaro|Scuro][AAAAMMGGhhmm]Claude.png
// (1536 e 390, chiaro e scuro, a viewport). I dati sono inventati, come nei collaudi.
const { spawnSync } = require('child_process');
const path = require('path');

const DESTINAZIONE = process.env.DESTINAZIONE;
if (!DESTINAZIONE) { console.error('Manca DESTINAZIONE (cartella delle PNG).'); process.exit(1); }
const due = n => String(n).padStart(2, '0');
const g = new Date();
const TIMBRO = `${g.getFullYear()}${due(g.getMonth() + 1)}${due(g.getDate())}${due(g.getHours())}${due(g.getMinutes())}`;
let esito = 0;
for (const n of ['125-']) {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'esegui.js'), n], {
    stdio: 'inherit', env: { ...process.env, SCHERMATE: DESTINAZIONE, TIMBRO },
  });
  if (r.status) esito = r.status;
}
process.exit(esito);
