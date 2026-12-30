// Le liste del Magazzino finte, per i collaudi (dalla 0.62.0). DATI INVENTATI:
// fornitori, articoli, persone e numeri non vengono da nessun archivio.
//
// `chiama(indirizzo)` risponde come il REST di SharePoint in `nometadata` a
// quello che manda src/liste-magazzino.js: elenco dei campi, righe con
// `$select`, `$expand` della ricerca sul fornitore, `$filter` (le forme che il
// codice usa: eq, ne, ge datetime, and, or, parentesi), `$orderby` su un
// campo, `$top` e `$skiptoken` (`Paged=TRUE&p_ID=…`). Conta le richieste e sa
// rispondere 429, 403 o senza una colonna, per i casi che possono fallire.

export const COLONNE = {
  Ordini: ['ID', 'Title', 'Commessa', 'DataOrdine', 'ConsegnaPrevista', 'Stato', 'FornitoreRif', 'Richiedente', 'TaskRif', 'Created', 'Modified'],
  // Schema vivo dell'08/12/2026: l'articolo è `Title`; `Ordine`, `FornitoreRif`
  // e `Fase` (in `Carichi`), `FaseCorretta` (in `BolleInArrivo`) sono ricerche.
  OrdiniRighe: ['ID', 'Title', 'Ordine', 'Quantita', 'UnitaMisura', 'QuantitaConsegnata', 'Attivita', 'Fase', 'Natura', 'NoteRiga', 'Created', 'Modified'],
  BolleInArrivo: ['ID', 'Title', 'Created', 'Modified', 'FileLeafRef', 'FileRef', 'File', 'Commessa', 'Operatore', 'IdClient', 'Stato', 'MotivoScarto',
    'RigheGenerate', 'Progressivo', 'DataScatto', 'IdDispositivo', 'VersioneApp', 'EsitoVerifica', 'NotaVerifica', 'RighePreviste', 'RiepilogoRighe',
    'Fase', 'FaseProposta', 'FaseCorretta'],
  Carichi: ['ID', 'Title', 'DataConsegna', 'FornitoreRif', 'NumeroBolla', 'Quantita', 'UnitaMisura', 'Commessa', 'Fase', 'Attivita',
    'CodiceArticolo', 'Ordine', 'StatoAttribuzione', 'IdClient', 'RigaBolla', 'Created', 'Modified'],
};
export const INDICIZZATE = { Ordini: ['ID', 'Commessa'], OrdiniRighe: ['ID', 'Ordine'], BolleInArrivo: ['ID', 'Commessa', 'IdClient'], Carichi: ['ID', 'Commessa'] };

const FORNITORI = ['Alfa Laterizi srl', 'Beta Edilizia srl', 'Gamma Idraulica srl', 'Delta Elettroforniture spa'];
const ARTICOLI = [['Blocchi cellulari 30 cm', 'm²'], ['Malta collante', 'sacchi'], ['Tubo multistrato 20 mm', 'm'], ['Collettore 6 vie', 'pezzi'], ['Cavo unipolare 2,5 mm²', 'm']];
const OPERATORI = ['Operaio Uno', 'Operaio Due'];

// Righe inventate: per ogni commessa `ordini` ordini (l'ultimo evaso), con tre
// righe ciascuno; `bolle` bolle nei quattro stati; `carichi` carichi.
export function datiInventati({ commesse = ['MNG', 'SNZ2.2'], ordini = 4, bolle = 5, carichi = 6, righePerOrdine = 3 } = {}) {
  const d = { Ordini: [], OrdiniRighe: [], BolleInArrivo: [], Carichi: [] };
  let id = 1;
  const stati = ['Nuova', 'Proposta', 'Lavorata', 'Scartata'];
  for (const commessa of commesse) {
    for (let i = 0; i < ordini; i += 1) {
      const ordine = {
        ID: id++, Title: `ORD20261${String(i + 1).padStart(3, '0')}${commessa.length}`, Commessa: commessa,
        DataOrdine: `2026-11-${String(9 + i).padStart(2, '0')}T23:00:00Z`, Stato: i === ordini - 1 ? 'Evaso' : (i % 2 ? 'Parziale' : 'Pending'),
        FornitoreRif: { Title: FORNITORI[i % FORNITORI.length] }, FornitoreRifId: 41 + (i % FORNITORI.length), Created: '2026-11-10T08:00:00Z',
        // Dalla 0.63.0: la consegna prevista, a mezzanotte di Roma (il primo), a
        // mezzogiorno UTC (il terzo) o non indicata.
        ConsegnaPrevista: ['2026-12-09T23:00:00Z', null, '2026-12-15T12:00:00Z'][i % 3],
      };
      d.Ordini.push(ordine);
      for (let k = 0; k < righePerOrdine; k += 1) {
        const [articolo, unita] = ARTICOLI[(i + k) % ARTICOLI.length];
        const q = 10 * (k + 1);
        d.OrdiniRighe.push({
          ID: id++, OrdineId: ordine.ID, Title: articolo, Quantita: q, UnitaMisura: unita,
          QuantitaConsegnata: k === 0 ? q : (k === 1 ? q / 2 : null),
        });
      }
    }
    for (let i = 0; i < bolle; i += 1) {
      d.BolleInArrivo.push({
        ID: id++, IdClient: `bolla-${commessa}-${i}`, Commessa: commessa, Operatore: OPERATORI[i % 2],
        DataScatto: `2026-12-0${(i % 8) + 1}T09:1${i % 10}:00+01:00`, Stato: stati[i % 4],
        Fase: i % 3 === 0 ? '' : 'Bonifica', FaseProposta: 'Bonifica', FaseCorretta: i === 2 ? { Title: 'ImpiantoIdrosanitario' } : null,
        RigheGenerate: i % 4 === 0 ? null : i + 2, Created: `2026-12-0${(i % 8) + 1}T09:20:00Z`,
        // Dalla 0.66.7 (foto della bolla dal Magazzino): il file della raccolta.
        FileRef: `/sites/prova/BolleInArrivo/Bolla${commessa}${i}.jpg`, File: { Length: '11173' },
      });
    }
    for (let i = 0; i < carichi; i += 1) {
      const [articolo, unita] = ARTICOLI[i % ARTICOLI.length];
      d.Carichi.push({
        ID: id++, Title: articolo, DataConsegna: `2026-12-0${(i % 8) + 1}T23:00:00Z`, FornitoreRif: { Title: FORNITORI[i % FORNITORI.length] }, FornitoreRifId: 41 + (i % FORNITORI.length),
        NumeroBolla: `${100 + i}`, Quantita: 5 * (i + 1), UnitaMisura: unita, Commessa: commessa, Fase: { Title: 'Bonifica' },
        StatoAttribuzione: i === 0 ? 'Proposto' : 'Automatico', IdClient: `bolla-${commessa}-${i % bolle}`,
      });
    }
  }
  return d;
}

// --- Un interprete del poco OData che serve --------------------------------------
function valuta(espr, riga) {
  const s = espr.trim();
  // Parentesi esterne che racchiudono tutto.
  if (s.startsWith('(') && chiusa(s) === s.length - 1) return valuta(s.slice(1, -1), riga);
  for (const op of [' or ', ' and ']) {
    const parti = dividi(s, op);
    if (parti.length > 1) return op === ' or ' ? parti.some(p => valuta(p, riga)) : parti.every(p => valuta(p, riga));
  }
  const m = /^([A-Za-z_]+)\s+(eq|ne|ge)\s+(datetime'([^']*)'|'((?:[^']|'')*)'|(-?[0-9.]+))$/.exec(s);
  if (!m) throw Object.assign(new Error(`filtro non capito: ${s}`), { stato: 400 });
  const [, campo, op, , dt, str, num] = m;
  const v = riga[campo];
  if (dt !== undefined) return op === 'ge' ? Date.parse(v) >= Date.parse(dt) : false;
  const atteso = str !== undefined ? str.replace(/''/g, "'") : Number(num);
  if (op === 'eq') return v === atteso;
  if (op === 'ne') return v !== atteso;
  return v >= atteso;
}
function chiusa(s) {
  let p = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '(') p += 1;
    if (s[i] === ')') { p -= 1; if (p === 0) return i; }
  }
  return -1;
}
function dividi(s, op) {
  const parti = [];
  let p = 0;
  let da = 0;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '(') p += 1;
    if (s[i] === ')') p -= 1;
    if (p === 0 && s.startsWith(op, i)) { parti.push(s.slice(da, i)); da = i + op.length; i += op.length - 1; }
  }
  parti.push(s.slice(da));
  return parti;
}

export function creaListeMagazzinoFinte({ dati = datiInventati(), colonne = COLONNE, indicizzate = INDICIZZATE } = {}) {
  const stato = {
    richieste: [], // ogni indirizzo chiamato
    troppe: 0, // quante risposte 429 dare ancora
    riprovaDopo: 1, // secondi del Retry-After
    negata: '', // nome di una lista che risponde 403
    pagina: 500, // righe per pagina (per provare la paginazione)
    ignoraFiltro: false, // una lista che non applica il $filter
    alterne: false, // un 429 a ogni richiesta nuova; il nuovo tentativo passa
    tokenStrano: false, // un $skiptoken che il controllo della forma scarta
  };
  let ultimo429 = '';
  async function chiama(indirizzo) {
    stato.richieste.push(indirizzo);
    if (stato.troppe > 0) {
      stato.troppe -= 1;
      throw Object.assign(new Error('SharePoint GET 429'), { stato: 429, riprovaDopo: stato.riprovaDopo });
    }
    if (stato.alterne && ultimo429 !== indirizzo) {
      ultimo429 = indirizzo;
      throw Object.assign(new Error('SharePoint GET 429'), { stato: 429, riprovaDopo: stato.riprovaDopo });
    }
    const u = new URL(indirizzo);
    const nome = decodeURIComponent((/getbytitle\('([^']+)'\)/.exec(decodeURIComponent(u.pathname)) || [])[1] || '');
    if (!colonne[nome]) throw Object.assign(new Error('SharePoint GET 404'), { stato: 404 });
    if (stato.negata === nome) throw Object.assign(new Error('SharePoint GET 403'), { stato: 403 });
    if (u.pathname.endsWith('/fields')) {
      return { value: colonne[nome].map(c => ({ InternalName: c, Indexed: (indicizzate[nome] || []).includes(c) })) };
    }
    const q = u.searchParams;
    const select = (q.get('$select') || '').split(',').filter(Boolean);
    const espansi = (q.get('$expand') || '').split(',').filter(Boolean);
    for (const c of select) {
      const base = c.split('/')[0];
      // Come SharePoint: `Ricerca/Title` senza `$expand=Ricerca` è un 400.
      if (c.includes('/') && !espansi.includes(base)) {
        throw Object.assign(new Error(`SharePoint GET 400 The query to field '${base}' is not valid`), { stato: 400 });
      }
      const vero = base.endsWith('Id') && colonne[nome].includes(base.slice(0, -2)) ? base.slice(0, -2) : base;
      if (!colonne[nome].includes(vero)) throw Object.assign(new Error(`SharePoint GET 400 The field '${base}' does not exist`), { stato: 400 });
    }
    let righe = (dati[nome] || []).slice();
    const filtro = q.get('$filter');
    if (filtro && !stato.ignoraFiltro) righe = righe.filter(r => valuta(filtro, r));
    const ordine = (q.get('$orderby') || 'ID asc').split(' ');
    const [campo, verso] = [ordine[0], ordine[1] || 'asc'];
    righe.sort((a, b) => {
      const x = a[campo]; const y = b[campo];
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
      return (verso === 'desc' ? -c : c) || (a.ID - b.ID);
    });
    const salto = q.get('$skiptoken');
    let inizio = 0;
    if (salto) inizio = Number((/p_Pos=([0-9]+)/.exec(salto) || [])[1] || 0);
    const top = Math.min(Number(q.get('$top') || 100), stato.pagina);
    const pezzo = righe.slice(inizio, inizio + top).map(r => {
      const o = {};
      for (const c of select) {
        const [a, b] = c.split('/');
        if (b) o[a] = r[a] ? { [b]: r[a][b] } : null;
        else o[a] = r[a] ?? null;
      }
      return o;
    });
    const corpo = { value: pezzo };
    if (inizio + top < righe.length) {
      const prossimo = new URL(indirizzo);
      // Come SharePoint: `p_ID` dell'ultima riga e, se c'è un ordine, il suo
      // valore (`p_DataConsegna=…`). `p_Pos` è del finto, per ripartire.
      const coda = righe[inizio + top - 1];
      const perOrdine = campo !== 'ID' ? `&p_${campo}=${encodeURIComponent(String(coda[campo] ?? ''))}` : '';
      const strano = stato.tokenStrano ? '&p_Campo2=x' : '';
      prossimo.searchParams.set('$skiptoken', `Paged=TRUE${perOrdine}&p_ID=${coda.ID}&p_Pos=${inizio + top}${strano}`);
      corpo['odata.nextLink'] = prossimo.toString();
    }
    return corpo;
  }
  return { stato, chiama, dati };
}
