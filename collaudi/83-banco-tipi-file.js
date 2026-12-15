// Il banco dell'usabilità serve i file col tipo giusto (0.66.6; segnalato dalla
// prova dei percorsi del 15/12/2026: i `.mjs` uscivano come octet-stream, e il
// browser rifiuta un modulo con quel tipo: QR e HEIC non si caricavano).
//
// PREVISIONE: `core/vendor/qrcode.mjs` e `core/vendor/libheif/libheif-bundle.mjs`
// escono `text/javascript`; `core/versione.js` `text/javascript`; il manifest
// `application/manifest+json`; un'estensione che non conosce resta
// `application/octet-stream`. Sul codice di prima i due `.mjs` erano
// octet-stream (2 rossi).
const { avviaStaticoSostituito } = require('./banco-usabilita');
const aiuto = require('./aiuto');

module.exports = {
  nome: 'Banco dell\'usabilità: i file .mjs col tipo giusto',

  async esegui({ registro }) {
    const porta = aiuto.PORTA_APP + 20;
    const server = await avviaStaticoSostituito(porta, `http://127.0.0.1:${porta + 1}`);
    try {
      const tipoDi = async url => (await fetch(`${server.indirizzo}${url}`)).headers.get('content-type') || '';
      registro.titolo('Tipi dei file serviti dal banco');
      for (const [url, atteso] of [
        ['/core/vendor/qrcode.mjs', /^text\/javascript/],
        ['/core/vendor/libheif/libheif-bundle.mjs', /^text\/javascript/],
        ['/core/versione.js', /^text\/javascript/],
        ['/manifest.webmanifest', /^application\/manifest\+json/],
      ]) {
        const tipo = await tipoDi(url);
        registro.controlla(`${url}: ${atteso.source}`, atteso.test(tipo), tipo);
      }
    } finally {
      await server.chiudi();
    }
  },
};
