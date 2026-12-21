// Tavole 0.73.0 (pezzo E): Segnalazioni da PC, scheda e visore al telefono, «Configura un altro telefono».
// Si lancia: node collaudi/schermate-0770-segnalazioni-persone.js [cartella] — riusa il collaudo 124 con i dati di prova inventati.
const { spawnSync } = require('child_process');
const path = require('path');
const ora = new Date();
const p = n => String(n).padStart(2, '0');
const timbro = `${ora.getFullYear()}${p(ora.getMonth() + 1)}${p(ora.getDate())}${p(ora.getHours())}${p(ora.getMinutes())}`;
const uscita = process.argv[2];
if (!uscita) { console.error('Indica la cartella di uscita: node collaudi/schermate-0770-segnalazioni-persone.js <cartella>'); process.exit(1); }
const r = spawnSync(process.execPath, [path.join(__dirname, 'esegui.js'), '124-ritocchi'], {
  stdio: 'inherit', env: { ...process.env, SCHERMATE: uscita, TIMBRO: timbro },
});
process.exit(r.status || 0);
