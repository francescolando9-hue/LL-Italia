// La lista «Decisioni» finta, per i collaudi (dalla 0.64.0). DATI INVENTATI:
// domande, persone e aree non vengono da nessun archivio.
//
// `chiama(indirizzo, { metodo, corpo, intestazioni })` risponde come il REST di
// SharePoint a quello che manda src/liste-decisioni.js: elenco dei campi; righe
// con `$filter=Stato eq|ne 'Aperta'` e `$top`; una riga per `items(n)` con
// `odata.etag` (in `minimalmetadata`); MERGE con `IF-MATCH` (412 se l'etag è
// cambiato); POST di una riga nuova. Conta le richieste; sa rispondere 403,
// 404 o senza una colonna, per i casi che falliscono.
import { COLONNE, NOMI } from '../src/liste-decisioni.js';

const PERSONALIZZATE = COLONNE.map(c => c.nome);

// DATI INVENTATI. «Persona Uno» e «Persona Due» sono nel gestionale finto;
// «Amministratore di prova» anche; «Nessuno Qui» no.
export function righeIniziali() {
  return [
    {
      ID: 1, Title: 'Va bene il fornitore di prova 001 per le ringhiere?', Argomento: 'Ringhiere',
      Contesto: 'Due preventivi di prova.\nIl primo costa meno, il secondo consegna prima.',
      Opzioni: '1. Fornitore di prova 001 | Se scegli questa: si ordina oggi\n2. Fornitore di prova 002 | si ordina domani\n3) Aspetta un terzo preventivo',
      Consigliata: 1, Perche: 'Costa meno e i tempi bastano.', Area: 'Magazzino', ChiDecide: 'Persona Uno',
      Scadenza: '2026-12-11T00:00:00Z', Sblocca: 'L\'ordine delle ringhiere', Riservata: true, Stato: 'Aperta',
      ScrittaDa: 'Magazzino · Responsabile', Created: '2026-12-01T08:00:00Z', Modified: '2026-12-01T08:00:00Z',
    },
    {
      ID: 2, Title: 'Si prova il giro nuovo già domani?', Argomento: 'Giro del mattino',
      Contesto: 'Il giro di prova è pronto.', Opzioni: 'Sì, domani\nNo, lunedì', Consigliata: 2, Perche: 'Lunedì c\'è chi guarda.',
      Area: 'Fatture', ChiDecide: 'persona-uno; Persona Due', Stato: 'Aperta', ScrittaDa: 'Fatture · Responsabile',
      Created: '2026-12-09T08:00:00Z', Modified: '2026-12-09T08:00:00Z',
    },
    {
      ID: 3, Title: 'Domanda solo per Persona Due', Opzioni: 'A\nB', Consigliata: 1, Area: 'SAL', ChiDecide: 'Persona Due',
      Stato: 'Aperta', Created: '2026-12-05T08:00:00Z', Modified: '2026-12-05T08:00:00Z',
    },
    {
      ID: 4, Title: 'Decisione già presa da Persona Uno', Opzioni: 'Prima\nSeconda', Consigliata: 1, Area: 'App', ChiDecide: 'Persona Uno',
      Stato: 'Risposta', Risposta: 'Prima', Scelta: 1, RispostoDa: 'Persona Uno', RispostoDaId: 'persona-uno',
      RispostoIl: '2026-12-08T10:00:00Z', IdEvento: '11111111-1111-4111-8111-111111111111',
      Created: '2026-12-07T08:00:00Z', Modified: '2026-12-08T10:00:00Z',
    },
    {
      ID: 5, Title: 'Decisione ritirata', Opzioni: 'Prima\nSeconda', Area: 'SAL', ChiDecide: 'Persona Uno',
      Stato: 'Ritirata', Created: '2026-11-20T08:00:00Z', Modified: '2026-11-21T08:00:00Z',
    },
    {
      ID: 6, Title: 'Decisione per nessuno', Opzioni: 'Prima\nSeconda', Area: 'Sistema', ChiDecide: 'Nessuno Qui',
      Stato: 'Aperta', Created: '2026-12-09T08:00:00Z', Modified: '2026-12-09T08:00:00Z',
    },
    {
      ID: 7, Title: 'Decisione dell\'amministratore', Opzioni: 'Prima\nSeconda', Consigliata: 2, Area: 'App', ChiDecide: 'Amministratore di prova',
      Stato: 'Aperta', Created: '2026-12-09T09:00:00Z', Modified: '2026-12-09T09:00:00Z',
    },
  ];
}

export function creaListaDecisioniFinta({ righe = righeIniziali(), nome = NOMI.prova } = {}) {
  const dati = righe.map(r => ({ ...r }));
  const etag = new Map(dati.map(r => [r.ID, 1]));
  const stato = {
    richieste: [], senzaColonna: null, nega: null, negaScrittura: false, assente: false,
    // Prima del MERGE, una volta: simula un'altra risposta arrivata nel frattempo.
    primaDelMerge: null,
  };
  const ERR = (s, m = '') => Object.assign(new Error(`SharePoint ${s} ${m}`), { stato: s });

  async function chiama(indirizzo, { metodo = 'GET', corpo, intestazioni = {} } = {}) {
    stato.richieste.push({ indirizzo, metodo, corpo, intestazioni });
    const u = decodeURIComponent(indirizzo);
    const m = /getbytitle\('([^']+)'\)(.*)$/.exec(u);
    if (!m) throw ERR(400, 'indirizzo');
    if (stato.assente || m[1] !== nome) throw ERR(404, 'lista');
    if (stato.nega === 'tutto' || (stato.nega === 'scrittura' && metodo !== 'GET')) throw ERR(403);
    const resto = m[2];
    if (resto.startsWith('/fields')) {
      return { value: [...PERSONALIZZATE.filter(c => c !== stato.senzaColonna), 'ID', 'Created', 'Modified'].map(InternalName => ({ InternalName })) };
    }
    const una = /^\/items\((\d+)\)/.exec(resto);
    if (una) {
      const id = Number(una[1]);
      const r = dati.find(x => x.ID === id);
      if (metodo === 'GET') {
        if (!r) throw ERR(404, 'riga');
        return { ...r, 'odata.etag': `"${etag.get(id)}"` };
      }
      if (intestazioni['X-HTTP-Method'] === 'MERGE') {
        if (!r) throw ERR(404, 'riga');
        if (stato.primaDelMerge) { const f = stato.primaDelMerge; stato.primaDelMerge = null; f(r); etag.set(id, etag.get(id) + 1); }
        const voluto = intestazioni['IF-MATCH'];
        if (voluto !== '*' && voluto !== `"${etag.get(id)}"`) throw ERR(412);
        Object.assign(r, corpo, { Modified: corpo.RispostoIl || r.Modified });
        etag.set(id, etag.get(id) + 1);
        return null;
      }
      throw ERR(400, 'metodo');
    }
    if (resto.startsWith('/items')) {
      if (metodo === 'POST') {
        const ID = Math.max(0, ...dati.map(x => x.ID)) + 1;
        const r = { ...corpo, ID, Created: '2026-12-10T09:00:00Z', Modified: '2026-12-10T09:00:00Z' };
        dati.push(r);
        etag.set(ID, 1);
        return { ID };
      }
      const q = new URLSearchParams(resto.slice(resto.indexOf('?') + 1));
      const filtro = q.get('$filter') || '';
      const top = Number(q.get('$top')) || 100;
      let el = [...dati].sort((a, b) => b.ID - a.ID);
      if (/^Stato eq 'Aperta'$/.test(filtro)) el = el.filter(x => x.Stato === 'Aperta');
      else if (/^Stato ne 'Aperta'$/.test(filtro)) el = el.filter(x => x.Stato !== 'Aperta');
      else if (filtro) throw ERR(400, `filtro ${filtro}`);
      return { value: el.slice(0, top).map(x => ({ ...x })) };
    }
    throw ERR(400, 'percorso');
  }

  return { chiama, dati, stato };
}
