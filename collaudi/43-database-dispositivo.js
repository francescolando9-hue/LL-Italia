// Il database del dispositivo passa dalla versione 1 alla 2 (dalla 0.50.0).
//
// La 0.50.0 aggiunge lo store `chiavi` (la chiave del telefono per lo Stato
// fatture) al database `llitalia-dispositivo`, che finora era alla versione 1
// col solo `identita`. Il rischio (rilievo del revisore sulla 0.50.0): un
// telefono con l'app aperta in due schede, una ancora col codice vecchio. La
// scheda vecchia non chiude il database, l'apertura della nuova resta bloccata
// e, senza `onblocked`, aspetta per sempre: niente idDispositivo, niente invii.
//
// PREVISIONE, scritta prima di girarlo:
//   1. database alla versione 1 con un idDispositivo → dopo l'apertura della
//      0.50.0 è alla 2, ha `identita` e `chiavi`, e l'idDispositivo è LO STESSO;
//   2. una seconda pagina tiene aperto il database alla versione 1 senza
//      chiuderlo (come il codice vecchio): la chiave del telefono non resta
//      appesa, si rifiuta entro 5 s col caso `database_bloccato`, che ha la sua
//      frase nel modulo; chiusa la pagina vecchia, il tentativo dopo riesce;
//   3. una pagina della 0.50.0 col database aperto non blocca una versione
//      futura: un'apertura alla 3 da un'altra pagina riesce senza `blocked`.
//
// Le pagine sono dell'origine dell'app ma non la avviano (README.md): così il
// database lo apre solo chi il collaudo decide.
const { nuovoTelefono } = require('./aiuto');

const ID_VECCHIO = 'disp-prova-versione-1';

// Crea il database alla versione 1, come lo lasciavano le versioni prima della
// 0.50.0, e (con `tieni`) lascia la connessione aperta senza `onversionchange`.
async function creaVersione1(pagina, { tieni = false } = {}) {
  return pagina.evaluate(([id, t]) => new Promise((risolvi, rifiuta) => {
    const r = indexedDB.open('llitalia-dispositivo', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('identita', { keyPath: 'chiave' }).put({ chiave: 'idDispositivo', valore: id });
    };
    r.onsuccess = () => {
      if (t) window.__dbVecchio = r.result; else r.result.close();
      risolvi(r.result.version);
    };
    r.onerror = () => rifiuta(r.error);
  }), [ID_VECCHIO, tieni]);
}

module.exports = {
  nome: 'Database del dispositivo dalla versione 1 alla 2: stesso id, store delle chiavi, mai appeso',

  async esegui({ browser, app, registro }) {
    // --- 1. migrazione ------------------------------------------------------------------
    registro.titolo('Versione 1 → 2: l\'idDispositivo resta quello, nasce lo store `chiavi`');
    const { pagina: p, errori, contesto } = await nuovoTelefono(browser);
    await p.goto(app.indirizzo + '/README.md');
    registro.controlla('database creato alla versione 1', (await creaVersione1(p)) === 1);
    const dopo = await p.evaluate(async () => {
      const d = await import('/core/dispositivo.js');
      const id = await d.idDispositivo();
      const db = await d.apriDatabase();
      return { id, versione: db.version, store: [...db.objectStoreNames].sort() };
    });
    registro.dice('dopo', JSON.stringify(dopo));
    registro.controlla('idDispositivo uguale a quello della versione 1', dopo.id === ID_VECCHIO, dopo.id);
    registro.controlla('database alla versione 2 con `identita` e `chiavi`', dopo.versione === 2 && dopo.store.join(',') === 'chiavi,identita', JSON.stringify(dopo));

    // --- 2. scheda vecchia aperta -------------------------------------------------------------
    registro.titolo('Una scheda vecchia tiene aperta la versione 1: rifiuto col suo caso, non attesa infinita');
    const altro = await nuovoTelefono(browser);
    const vecchia = await altro.contesto.newPage();
    const nuova = altro.pagina;
    await vecchia.goto(app.indirizzo + '/README.md');
    await creaVersione1(vecchia, { tieni: true });
    await nuova.goto(app.indirizzo + '/README.md');
    const bloccata = await nuova.evaluate(async () => {
      const c = await import('/core/chiave-telefono.js');
      const inizio = Date.now();
      const esito = await Promise.race([
        c.chiaveTelefono({ crea: true }).then(() => 'aperta', e => `rifiutata ${e.caso || e.name}`),
        new Promise(r => setTimeout(() => r('appesa'), 5000)),
      ]);
      return { esito, ms: Date.now() - inizio };
    });
    registro.dice('con la scheda vecchia aperta', JSON.stringify(bloccata));
    registro.controlla('chiave del telefono: rifiutata con `database_bloccato`, non appesa', bloccata.esito === 'rifiutata database_bloccato', bloccata.esito);
    const frase = await nuova.evaluate(async () => {
      const s = await import('/modules/stato-fatture/servizio.js');
      const e = new Error('x');
      e.caso = 'database_bloccato';
      return s.fraseDi(e);
    });
    registro.controlla('la frase del caso: «aperta anche in un\'altra scheda»', /aperta anche in un'altra scheda/.test(frase), frase);
    await vecchia.evaluate(() => window.__dbVecchio.close());
    await vecchia.close();
    const riprovata = await nuova.evaluate(async () => {
      const c = await import('/core/chiave-telefono.js');
      const k = await c.chiaveTelefono({ crea: true });
      const d = await import('/core/dispositivo.js');
      return { impronta: Boolean(k && k.impronta), id: await d.idDispositivo(), versione: (await d.apriDatabase()).version };
    });
    registro.controlla('chiusa la scheda vecchia, il tentativo dopo riesce e tiene l\'id', riprovata.impronta && riprovata.id === ID_VECCHIO && riprovata.versione === 2, JSON.stringify(riprovata));

    // --- 3. la 0.50.0 non blocca la versione dopo ---------------------------------------------
    registro.titolo('La 0.50.0 chiude il suo database quando ne arriva una versione più nuova');
    const futura = await altro.contesto.newPage();
    await futura.goto(app.indirizzo + '/README.md');
    const tre = await futura.evaluate(() => new Promise(risolvi => {
      let bloccato = false;
      const r = indexedDB.open('llitalia-dispositivo', 3);
      r.onblocked = () => { bloccato = true; };
      r.onsuccess = () => { const v = r.result.version; r.result.close(); risolvi({ versione: v, bloccato }); };
      r.onerror = () => risolvi({ errore: String(r.error), bloccato });
      setTimeout(() => risolvi({ appesa: true, bloccato }), 5000);
    }));
    registro.controlla('apertura alla versione 3 con la 0.50.0 aperta in un\'altra pagina: riesce, mai `blocked`', tre.versione === 3 && !tre.bloccato, JSON.stringify(tre));

    registro.controlla('nessun errore in console', errori.length === 0 && altro.errori.length === 0, [...errori, ...altro.errori].join(' | '));
    await contesto.close();
    await altro.contesto.close();
  },
};
