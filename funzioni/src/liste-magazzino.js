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
//     indicizzata, e se l'indice manca lo dice il registro (`indicizzate`);
//   - la paginazione segue il `$skiptoken` di SharePoint, controllato nella
//     forma, fino a un tetto per vista: oltre, la risposta dice `troncato`;
//   - 429 (o 503 col Retry-After): si aspetta quanto dice SharePoint e si
//     riprova UNA volta; oltre ATTESA_MASSIMA_MS non si aspetta, e la vista dice
//     che il server è occupato, senza righe a metà.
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
// Indici: `Commessa` non è indicizzata in nessuna lista; tutte sotto le 5.000
// righe (282 bolle, 87 ordini, 501 righe d'ordine, 463 carichi, 08/12/2026).
// Sopra le 5.000 il filtro su `Commessa` vuole l'indice: la vista dice `soglia`.

export const LISTE = {
  ordini: 'Ordini', righe: 'OrdiniRighe', bolle: 'BolleInArrivo', carichi: 'Carichi',
};

// Per ogni lista: le colonne lette (`$select`), quelle che devono esistere
// (`richieste`, per il controllo), le ricerche da espandere.
export const CAMPI = {
  ordini: {
    leggi: ['ID', 'Title', 'Commessa', 'DataOrdine', 'Stato', 'FornitoreRif/Title'],
    espandi: ['FornitoreRif'],
    richieste: ['Title', 'Commessa', 'DataOrdine', 'Stato', 'FornitoreRif'],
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
    leggi: ['ID', 'Title', 'DataConsegna', 'FornitoreRif/Title', 'NumeroBolla', 'Quantita', 'UnitaMisura', 'Commessa', 'Fase/Title', 'StatoAttribuzione'],
    espandi: ['FornitoreRif', 'Fase'],
    richieste: ['Title', 'DataConsegna', 'FornitoreRif', 'NumeroBolla', 'Quantita', 'UnitaMisura', 'Commessa', 'Fase', 'StatoAttribuzione'],
  },
};

// Gli stati degli ordini (ritorno del Magazzino, §1): aperto = non `Evaso`.
export const STATO_EVASO = 'Evaso';
// Le righe al massimo per vista: un cantiere ha centinaia di carichi, non
// migliaia, in un periodo che si guarda dal telefono. Oltre, `troncato`.
export const MASSIMI = { bolle: 500, ordini: 300, righe: 3000, carichi: 2000 };
// Quante ricerche `OrdineId eq …` in un filtro solo (l'URL resta corto).
export const ORDINI_PER_FILTRO = 20;

const RILETTURA_CAMPI_MS = 10 * 60 * 1000;
export const ATTESA_MASSIMA_MS = 10 * 1000;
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
export function causaErroreMagazzino(e) {
  if (e && e.campiMancanti) return 'campi_mancanti';
  if (e && e.stato === 404) return 'lista_non_trovata';
  if (troppe(e)) return 'occupato';
  if (e && (e.stato === 401 || e.stato === 403)) return 'lettura_negata';
  if (e && /threshold|SPQueryThrottledException/i.test(String(e.message || ''))) return 'soglia';
  return 'errore_lista';
}

export function creaListeMagazzino({
  sito, chiama, nomi = LISTE, ora = () => Date.now(), attendi = ms => new Promise(r => setTimeout(r, ms)),
}) {
  const radice = String(sito).replace(/\/+$/, '');
  const base = quale => `${radice}/_api/web/lists/getbytitle('${encodeURIComponent(nomi[quale])}')`;
  const campiLetti = {};

  async function leggi(indirizzo) {
    try {
      return await chiama(indirizzo);
    } catch (e) {
      if (!troppe(e)) throw e;
      const ms = attesaDopo(e);
      if (ms > ATTESA_MASSIMA_MS) throw e;
      await attendi(ms);
      return chiama(indirizzo);
    }
  }

  // Le colonne della lista ci sono tutte? Si legge l'elenco dei campi al più
  // ogni dieci minuti per istanza. Restituisce le colonne indicizzate.
  async function controllaCampi(quale) {
    const c = campiLetti[quale];
    if (!c || ora() - c.quando > RILETTURA_CAMPI_MS) {
      let r;
      try {
        r = await leggi(`${base(quale)}/fields?$select=InternalName,Indexed`);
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
  async function tutte(quale, { filtro, ordine, massimo }) {
    await controllaCampi(quale);
    const { leggi: sel, espandi } = CAMPI[quale];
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
    while (indirizzo) {
      let p;
      try {
        p = await leggi(indirizzo);
      } catch (e) {
        e.lista = quale;
        // Una colonna tolta dopo l'ultima lettura dei campi si dice per nome.
        if (e && e.stato === 400 && /does not exist|non esiste/i.test(String(e.message || ''))) {
          campiLetti[quale] = null;
          await controllaCampi(quale);
        }
        throw e;
      }
      righe.push(...((p && p.value) || []));
      let salto = '';
      try {
        salto = p && p['odata.nextLink'] ? new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '' : '';
      } catch {
        salto = '';
      }
      altre = Boolean(salto && SKIPTOKEN.test(salto));
      if (righe.length >= massimo) break;
      indirizzo = altre ? `${base(quale)}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
    }
    return { righe: righe.slice(0, massimo), troncato: righe.length > massimo || (righe.length >= massimo && altre) };
  }

  // Solo le righe della commessa chiesta: un filtro che la lista ignorasse non
  // deve mostrare righe di altri cantieri.
  const dellaCommessa = (righe, commessa) => righe.filter(r => String(r.Commessa || '').trim() === commessa);

  return {
    controllaCampi,
    // Le bolle di una commessa, dalla più recente.
    async bolle(commessa) {
      const r = await tutte('bolle', { filtro: `Commessa eq ${odata(commessa)}`, ordine: 'ID desc', massimo: MASSIMI.bolle });
      return { righe: dellaCommessa(r.righe, commessa), troncato: r.troncato };
    },
    // Gli ordini non evasi di una commessa, con le loro righe.
    async ordiniAperti(commessa) {
      const o = await tutte('ordini', {
        filtro: `(Commessa eq ${odata(commessa)}) and (Stato ne ${odata(STATO_EVASO)})`, ordine: 'ID desc', massimo: MASSIMI.ordini,
      });
      const ordini = dellaCommessa(o.righe, commessa).filter(r => String(r.Stato || '') !== STATO_EVASO);
      const ids = ordini.map(r => Number(r.ID)).filter(Number.isSafeInteger);
      const righe = [];
      let troncato = o.troncato;
      for (let i = 0; i < ids.length && righe.length < MASSIMI.righe; i += ORDINI_PER_FILTRO) {
        const gruppo = ids.slice(i, i + ORDINI_PER_FILTRO);
        const r = await tutte('righe', {
          filtro: gruppo.map(id => `(OrdineId eq ${id})`).join(' or '), ordine: 'ID asc', massimo: MASSIMI.righe - righe.length,
        });
        righe.push(...r.righe.filter(x => gruppo.includes(Number(x.OrdineId))));
        troncato = troncato || r.troncato;
      }
      return { ordini, righe, troncato };
    },
    // Le righe di carico di una commessa, dalla consegna più recente.
    async carichi(commessa) {
      const r = await tutte('carichi', { filtro: `Commessa eq ${odata(commessa)}`, ordine: 'DataConsegna desc', massimo: MASSIMI.carichi });
      return { righe: dellaCommessa(r.righe, commessa), troncato: r.troncato };
    },
    // Per la scelta del cantiere: le commesse degli ordini aperti e delle
    // bolle arrivate da `dal`. Solo la colonna Commessa.
    async riepilogo(dal) {
      const quando = new Date(dal).toISOString().slice(0, 19) + 'Z';
      const leggiCommesse = async (quale, filtro) => {
        await controllaCampi(quale);
        const primo = `$select=Commessa&$filter=${encodeURIComponent(filtro)}&$top=500`;
        const commesse = [];
        let indirizzo = `${base(quale)}/items?${primo}`;
        let giri = 0;
        while (indirizzo && giri < 20) {
          giri += 1;
          let p;
          try {
            p = await leggi(indirizzo);
          } catch (e) {
            e.lista = quale;
            throw e;
          }
          commesse.push(...((p && p.value) || []).map(x => String(x.Commessa || '').trim()));
          let salto = '';
          try {
            salto = p && p['odata.nextLink'] ? new URL(p['odata.nextLink']).searchParams.get('$skiptoken') || '' : '';
          } catch {
            salto = '';
          }
          indirizzo = salto && SKIPTOKEN.test(salto) ? `${base(quale)}/items?${primo}&$skiptoken=${encodeURIComponent(salto)}` : '';
        }
        return commesse;
      };
      const ordini = await leggiCommesse('ordini', `Stato ne ${odata(STATO_EVASO)}`);
      const bolle = await leggiCommesse('bolle', `Created ge datetime'${quando}'`);
      return { ordini, bolle };
    },
  };
}
