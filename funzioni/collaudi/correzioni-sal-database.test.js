// Le prove di correzioni-sal.test.js sull'archivio del database (SAL_ARCHIVIO = database), con gli stessi
// dati: collaudi/database-righe-sal-finto.js. L'importazione è dinamica perché la variabile deve
// esserci prima che il file si carichi.
process.env.SAL_COLLAUDI_ARCHIVIO = 'database';
await import('./correzioni-sal.test.js');
