// Le liste del Magazzino (dalla 0.62.0, consegna 0.62.0 §B): `Ordini`,
// `OrdiniRighe`, `BolleInArrivo`, `Carichi`, sul sito Cantieri LL.
//
// SOLA LETTURA. Le scrive il Magazzino (skill `registra-ordine`, il giro
// serale, il flow delle bolle, la revisione di Francesco): qui non si scrive
// niente e non si tiene nessuna copia (regola «niente seconde copie»). Ogni
// richiesta legge la lista com'è in quel momento.
//
// Tre cose prese dalla 0.61.0 (src/lista-esiti-righe.js):
//   - il filtro sta sul server (`$filter` su `Commessa`), mai sull'app: con le
//     liste oltre le 5.000 righe SharePoint vuole il filtro su una colonna
//     indicizzata: se l'indice manca la lettura risponde `soglia` (indici
//     creati da Francesco il 09/12/2026, vedi sotto);
//   - la paginazione segue il `$skiptoken` di SharePoint, controllato nella
//     forma, fino a un tetto per vista: oltre — o se la pagina dopo c'è ma il
//     suo indirizzo è scartato — la risposta dice `troncato`;
//   - 429 (o 503 col Retry-After): si aspetta quanto dice SharePoint e si
//     riprova UNA volta; oltre ATTESA_MASSIMA_MS per lettura, o ATTESA_TOTALE_MS
//     di attese sommate nella richiesta, non si aspetta, e la vista dice che il
//     server è occupato, senza righe a metà.
//
// I nomi delle colonne stanno tutti in CAMPI, qui sotto, e si controllano
// prima di leggere: una colonna che manca è un errore che la nomina (nel
// registro e nella risposta, per nome; mai un dato). Fonte dei nomi: ritorno
// del Magazzino del 08/12/2026 20:31 (§1) e collaudi/campi-veri.test.js per
// `BolleInArrivo` (riscontro del 02/12/2026). Schema vivo di `Ordini`,
// `OrdiniRighe`, `Carichi` e delle ricerche di `BolleInArrivo`: ritorno del
// Responsabile del Magazzino dell'08/12/2026 23:47, colonne lette alle 23:45.
//   - l'articolo è `Title` (in `OrdiniRighe` e in `Carichi`): una colonna
//     `Articolo` non c'è;
//   - il fornitore è la ricerca `FornitoreRif` su `Fornitori.Title` (in
//     `Ordini` e in `Carichi`);
//   - `Fase` di `Carichi` e `FaseCorretta` di `BolleInArrivo` sono ricerche su
//     `Fasi.Title`; `FaseProposta` e `Fase` di `BolleInArrivo` sono testo;
//   - `Ordine` di `OrdiniRighe` è la ricerca su `Ordini`: l'id arriva in `OrdineId`.
// Indici (creati da Francesco, verificati da Magazzino · Responsabile il
// 09/12/2026 alle 10:04): Carichi su Commessa, IdClient, FornitoreRif; Ordini su
// Commessa, FornitoreRif; BolleInArrivo su Commessa, IdClient, Stato,
// IdDispositivo; OrdiniRighe su Ordine (lì `Commessa` non c'è: le righe si
// filtrano per `OrdineId`, dopo aver letto gli ordini della commessa).
// Righe all'08/12/2026: 282 bolle, 87 ordini, 501 righe d'ordine, 463 carichi.
// `soglia` resta come protezione, se un indice venisse tolto.

export const LISTE = {
  ordini: 'Ordini', righe: 'OrdiniRighe', bolle: 'BolleInArrivo', carichi: 'Carichi',
};

// Per ogni lista: le colonne lette (`$select`), quelle che devono esistere
// (`richieste`, per il controllo), le ricerche da espandere. `facoltative`
// (dalla 0.63.0, vista «Per fornitore», consegna §7): colonne lette solo se la
// lista le ha; se mancano la vista resta in piedi senza quel dato.
//   - `Ordini.ConsegnaPrevista` (sola data, spesso vuota): la settimana in cui
//     si aspetta l'ordine;
//   - `Carichi.IdClient`: la chiave della foto della bolla in `BolleInArrivo`,
//     per arrivare alla bolla dal blocco del fornitore.
export const CAMPI = {
  ordini: {
    leggi: ['ID', 'Title', 'Commessa', 'DataOrdine', 'Stato', 'FornitoreRif/Title', 'FornitoreRifId'],
    espandi: ['FornitoreRif'],
    richieste: ['Title', 'Commessa', 'DataOrdine', 'Stato', 'FornitoreRif'],
    facoltative: ['ConsegnaPrevista'],
  },
  righe: {
    leggi: ['ID', 'OrdineId', 'Title', 'Quantita', 'UnitaMisura', 'QuantitaConsegnata'],
    espandi: [],
    richieste: ['Ordine', 'Title', 'Quantita', 'UnitaMisura', 'QuantitaConsegnata'],
  },
  bolle: {
    leggi: ['ID', 'IdClient', 'Commessa', 'Operatore', 'DataScatto', 'Stato', 'Fase', 'FaseProposta', 'FaseCorretta/Title', 'RigheGenerate', 'Created'],
    espandi: ['FaseCorretta'],
    richieste: ['IdClient', 'Commessa', 'Operatore', 'DataScatto', 'Stato', 'Fase', 'FaseProposta', 'FaseCorretta', 'RigheGenerate'],
  },
  carichi: {
    leggi: ['ID', 'Title', 'DataConsegna', 'FornitoreRif/Title', 'FornitoreRifId', 'NumeroBolla', 'Quantita', 'UnitaMisura', 'Commessa', 'Fase/Title', 'StatoAttribuzione'],
    espandi: ['FornitoreRif', 'Fase'],
    richieste: ['Title', 'DataConsegna', 'FornitoreRif', 'NumeroBolla', 'Quantita', 'UnitaMisura', 'Commessa', 'Fase', 'StatoAttribuzione'],
    facoltative: ['IdClient'],
  },
};

// La foto di una bolla (dalla 0.66.7): colonne di sistema della raccolta, tutte
// in collaudi/campi-veri.test.js. La dimensione da `File/Length` con `$expand=File`.
export const CAMPI_FOTO_BOLLA = ['ID', 'Commessa', 'FileRef', 'File/Length'];

// Gli stati degli ordini (ritorno del Magazzino, §1): aperto = non `Evaso`.
export const STATO_EVASO = 'Evaso';
// Le righe al massimo per vista: un cantiere ha centinaia di carichi, non
// migliaia, in un periodo che si guarda dal telefono. Oltre, `troncato`.
export const MASSIMI = { bolle: 500, ordini: 300, righe: 3000, carichi: 2000 };
// Quante ricerche `OrdineId eq …` in un filtro solo (l'URL resta corto).
export const ORDINI_PER_FILTRO = 20;

const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
export const ATTESA_MASSIMA_MS = 10 * 1000;
// Le attese di tutte le letture di una richiesta, sommate. L'app aspetta la
// risposta al più 30 s (modules/magazzino/servizio.js): oltre 15 s di attese
// si risponde «occupato» invece di lasciar scadere il telefono e continuare a
// interrogare SharePoint mentre limita.
export const ATTESA_TOTALE_MS = 15 * 1000;
const ATTESA_SENZA_INDICAZIONE_MS = 2 * 1000;
const SKIPTOKEN = /^Paged=TRUE(&[A-Za-z_]+=[^&]{0,80}){0,4}$/;
const troppe = e => Boolean(e) && (e.stato === 429 || (e.stato === 503 && e.riprovaDopo !== undefined && e.riprovaDopo !== null));
const odata = v => `'${String(v).replace(/'/g, "''")}'`;

export function attesaDopo(e) {
  const s = Number(e && e.riprovaDopo);
  return e && e.riprovaDopo !== undefined && e.riprovaDopo !== null && Number.isFinite(s) && s >= 0 ? s * 1000 : ATTESA_SENZA_INDICAZIONE_MS;
}

// Perché una lista del Magazzino non risponde, in un codice per l'app. `quale`
// è la chiave in LISTE: l'app dice quale lista, non un errore generico.
// Con i carichi sul database (src/carichi-database.js) l'errore porta `casoDatabase`:
// dove il caso è lo stesso della lista l'esito è lo stesso, che le app installate
// sanno già dire.
export function causaErroreMagazzino(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  if (e && e.casoDatabase === 'carichi_non_copiati') return 'carichi_non_copiati';
  if (e && e.casoDatabase === 'database_non_configurato') return 'archivio_non_configurato';
  if (e && e.casoDatabase === 'lettura_negata') return 'lettura_negata';
  if (e && e.casoDatabase === 'tabella_non_trovata') return 'lista_non_trovata';
  if (e && e.casoDatabase) return 'errore_lista';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (troppe(e)) return 'occupato';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lettura_negata';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'soglia';
  return 'errore_lista';
}

// `scarica(fileRef)` (dalla 0.66.7): il file di una raccolta in binario, o null
// se non c'è più. È il lettore di src/sharepoint.js (`scaricaFile`), passato da
// src/index.js: qui non se ne scrive un secondo.
export function creaListeMagazzino({
  sito, chiama, nomi = LISTE, ora = () => Date.now(), attendi = ms => new Promise(r => setTimeout(r, ms)),
  scarica = async () => { throw new Error('scarica non configurato'); },
}) {
  const radice = String(sito).replace(/\/+$/, '');
  const base = quale => `${radice}/_api/web/lists/getbytitle('${encodeURIComponent(nomi[quale])}')`;
  const campiLetti = {};

  // `conto` è di una richiesta sola: { atteso } in ms, per ATTESA_TOTALE_MS.
  const nuovoConto = () => ({ atteso: 0 });

  async function leggi(indirizzo, conto) {
    try {
      return await chiama(indirizzo);
    } catch (e) {
      if (!troppe(e)) throw e;
      const ms = attesaDopo(e);
      if (ms > ATTESA_MASSIMA_MS || conto.atteso + ms > ATTESA_TOTALE_MS) throw e;
      conto.atteso += ms;
      await attendi(ms);
      return chiama(indirizzo);
    }
  }

  // Il `$skiptoken` della pagina dopo: '' se non ce n'è. `scartato` se la
  // pagina dopo c'era ma il suo indirizzo non passa il controllo: la lettura
  // si ferma e lo dice (`troncato`), non perde righe in silenzio.
  function paginaDopo(p) {
    if (!p || !p['odata.nextLink']) return { salto: '', scartato: false };
    let salto = '';
    try {
      salto = new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '';
    } catch {
      salto = '';
    }
    return SKIPTOKEN.test(salto) ? { salto, scartato: false } : { salto: '', scartato: true };
  }

  // Le colonne della lista ci sono tutte? Si legge l'elenco dei campi al più
  // ogni dieci minuti per istanza. Restituisce le colonne indicizzate (oggi
  // nessuno le usa; gli indici sono descritti in testa al file; senza indice,
  // oltre le 5.000 righe, la lettura risponde `soglia`).
  async function controllaCampi(quale, conto = nuovoConto()) {
    const c = campiLetti[quale];
    if (!c || ora() - c.quando > RILETTURA_CAMPI_MS) {
      let r;
      try {
        r = await leggi(`${base(quale)}/fields?$select=InternalName,Indexed`, conto);
      } catch (e) {
        e.lista = quale;
        throw e;
      }
      const campi = (r && r.value) || [];
      campiLetti[quale] = {
        quando: ora(),
        presenti: new Set(campi.map(x => x.InternalName)),
        indicizzate: new Set(campi.filter(x => x.Indexed === true).map(x => x.InternalName)),
      };
    }
    const mancanti = CAMPI[quale].richieste.filter(x => !campiLetti[quale].presenti.has(x));
    if (mancanti.length > 0) {
      campiLetti[quale] = null;
      const e = new Error(`campi mancanti nella lista ${nomi[quale]}: ${mancanti.join(', ')}`);
      e.campiMancanti = mancanti;
      e.lista = quale;
      throw e;
    }
    return campiLetti[quale].indicizzate;
  }

  // Tutte le pagine di una lettura, fino a `massimo` righe. Restituisce
  // { righe, troncato }.
  async function tutte(quale, { filtro, ordine, massimo }, conto) {
    await controllaCampi(quale, conto);
    const { leggi: fisse, espandi, facoltative = [] } = CAMPI[quale];
    const sel = [...fisse, ...facoltative.filter(x => campiLetti[quale] && campiLetti[quale].presenti.has(x))];
    const primo = [
      `$select=${sel.join(',')}`,
      ...(espandi.length ? [`$expand=${espandi.join(',')}`] : []),
      `$filter=${encodeURIComponent(filtro)}`,
      `$orderby=${encodeURIComponent(ordine)}`,
      '$top=500',
    ].join('&');
    const righe = [];
    let indirizzo = `${base(quale)}/items?${primo}`;
    let altre = false;
    let scartata = false;
    while (indirizzo) {
      let p;
      try {
        p = await leggi(indirizzo, conto);
      } catch (e) {
        e.lista = quale;
        // Una colonna tolta dopo l'ultima lettura dei campi si dice per nome.
        if (e && e.stato === 400 && /does not exist|non esiste/i.test(String(e.message || ''))) {
          campiLetti[quale] = null;
          await controllaCampi(quale, conto);
        }
        throw e;
      }
      righe.push(...((p && p.value) || []));
      const { salto, scartato } = paginaDopo(p);
      altre = Boolean(salto);
      scartata = scartato;
      if (righe.length >= massimo) break;
      indirizzo = altre ? `${base(quale)}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return {
      righe: righe.slice(0, massimo),
      troncato: scartata || righe.length > massimo || (righe.length >= massimo && altre),
    };
  }

  // Solo le righe della commessa chiesta: un filtro che la lista ignorasse non
  // deve mostrare righe di altri cantieri.
  const dellaCommessa = (righe, commessa) => righe.filter(r => String(r.Commessa || '').trim() === commessa);
  const delFornitore = (righe, fornitore) => righe.filter(r => Number(r.FornitoreRifId) === fornitore);

  // Gli ordini non evasi che passano `filtro` (e `tieni`, che ricontrolla), con le loro righe.
  async function ordiniCon(filtro, tieni) {
    const conto = nuovoConto();
    const o = await tutte('ordini', { filtro: `(${filtro}) and (Stato ne ${odata(STATO_EVASO)})`, ordine: 'ID desc', massimo: MASSIMI.ordini }, conto);
    const ordini = tieni(o.righe).filter(r => String(r.Stato || '') !== STATO_EVASO);
    const ids = ordini.map(r => Number(r.ID)).filter(Number.isSafeInteger);
    const righe = [];
    let troncato = o.troncato;
    let i = 0;
    for (; i < ids.length && righe.length < MASSIMI.righe; i += ORDINI_PER_FILTRO) {
      const gruppo = ids.slice(i, i + ORDINI_PER_FILTRO);
      const r = await tutte('righe', {
        filtro: gruppo.map(id => `(OrdineId eq ${id})`).join(' or '), ordine: 'ID asc', massimo: MASSIMI.righe - righe.length,
      }, conto);
      righe.push(...r.righe.filter(x => gruppo.includes(Number(x.OrdineId))));
      troncato = troncato || r.troncato;
    }
    // Gruppi di ordini rimasti da leggere: i loro ordini sembrerebbero senza
    // righe. Si dice.
    if (i < ids.length) troncato = true;
    return { ordini, righe, troncato };
  }

  return {
    controllaCampi,
    // Le bolle di una commessa, dalla più recente.
    async bolle(commessa) {
      const r = await tutte('bolle', { filtro: `Commessa eq ${odata(commessa)}`, ordine: 'ID desc', massimo: MASSIMI.bolle }, nuovoConto());
      return { righe: dellaCommessa(r.righe, commessa), troncato: r.troncato };
    },
    // Gli ordini non evasi di una commessa, con le loro righe.
    ordiniAperti: commessa => ordiniCon(`Commessa eq ${odata(commessa)}`, righe => dellaCommessa(righe, commessa)),
    // Gli stessi di un fornitore, in tutte le commesse: per numero (indice FornitoreRif).
    ordiniDelFornitore: fornitore => ordiniCon(`FornitoreRifId eq ${fornitore}`, righe => delFornitore(righe, fornitore)),
    // Dove sta la foto di una bolla (dalla 0.66.7): la riga di `BolleInArrivo`
    // con quell'id E quella commessa, con FileRef e dimensione, o null.
    // `BolleInArrivo` è una raccolta di documenti: ogni riga è il file della foto.
    async fileBolla(commessa, id) {
      const filtro = `(ID eq ${Number(id)}) and (Commessa eq ${odata(commessa)})`;
      const indirizzo = `${base('bolle')}/items?$select=${CAMPI_FOTO_BOLLA.join(',')}&$expand=File&$filter=${encodeURIComponent(filtro)}&$top=1`;
      let r;
      try {
        r = await leggi(indirizzo, nuovoConto());
      } catch (e) {
        e.lista = 'bolle';
        throw e;
      }
      const riga = ((r && r.value) || [])[0] || null;
      return riga && Number(riga.ID) === Number(id) && String(riga.Commessa || '').trim() === commessa ? riga : null;
    },
    scaricaFile(fileRef) {
      return scarica(fileRef);
    },
    // Le righe di carico di una commessa, dalla consegna più recente.
    async carichi(commessa) {
      const r = await tutte('carichi', { filtro: `Commessa eq ${odata(commessa)}`, ordine: 'DataConsegna desc', massimo: MASSIMI.carichi }, nuovoConto());
      return { righe: dellaCommessa(r.righe, commessa), troncato: r.troncato };
    },
    async carichiDelFornitore(fornitore) {
      const r = await tutte('carichi', { filtro: `FornitoreRifId eq ${fornitore}`, ordine: 'DataConsegna desc', massimo: MASSIMI.carichi }, nuovoConto());
      return { righe: delFornitore(r.righe, fornitore), troncato: r.troncato };
    },
    // Per la scelta del cantiere: le commesse degli ordini aperti e delle
    // bolle arrivate da `dal`. Solo la colonna Commessa.
    async riepilogo(dal) {
      const quando = new Date(dal).toISOString().slice(0, 19) + 'Z';
      const conto = nuovoConto();
      let troncato = false;
      const leggiCommesse = async (quale, filtro) => {
        await controllaCampi(quale, conto);
        const primo = `$select=Commessa&$filter=${encodeURIComponent(filtro)}&$top=500`;
        const commesse = [];
        let indirizzo = `${base(quale)}/items?${primo}`;
        let giri = 0;
        while (indirizzo) {
          // 20 pagine da 500: oltre, la scelta del cantiere conta meno e lo dice.
          if (giri >= 20) { troncato = true; break; }
          giri += 1;
          let p;
          try {
            p = await leggi(indirizzo, conto);
          } catch (e) {
            e.lista = quale;
            throw e;
          }
          commesse.push(...((p && p.value) || []).map(x => String(x.Commessa || '').trim()));
          const { salto, scartato } = paginaDopo(p);
          if (scartato) troncato = true;
          indirizzo = salto ? `${base(quale)}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
        }
        return commesse;
      };
      const ordini = await leggiCommesse('ordini', `Stato ne ${odata(STATO_EVASO)}`);
      const bolle = await leggiCommesse('bolle', `Created ge datetime'${quando}'`);
      return { ordini, bolle, troncato };
    },
  };
}
