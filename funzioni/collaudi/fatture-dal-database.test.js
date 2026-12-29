// I collaudi delle fatture di sempre, sul database (FATTURE_ARCHIVIO = database). Le righe, i guasti
// e gli attesi sono quelli delle liste finte (archivio-delle-fatture.js).
//
// PREVISIONE: 41 collaudi, 0 rossi, come sulle liste. Dopo il primo giro (32 verdi, 9 rossi): 39 verdi
// e 2 saltati, perché provano il 429 e le pagine da 5.000, che sono di SharePoint; un rosso era un
// difetto vero (il segno di pagina rifiutava una chiave insolita). Quelli che provano la lista di SharePoint in
// sé (pagine, attese dopo un 429, indice, id della lista) la provano anche qui: non cambiano.
process.env.COLLAUDO_FATTURE_ARCHIVIO = 'database';
await import('./stato-fatture.test.js');
await import('./validazione.test.js');
await import('./fornitore.test.js');
