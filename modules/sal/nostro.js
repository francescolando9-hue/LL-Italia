// «Il nostro SAL» (dalla 0.63.1): le righe del conteggio nelle nostre voci, con i totali.
// Dalla 0.72.0 (Francesco, 19/12/2026: «Dovrebbero essere tutti parte della tabella»; decisioni
// del Designer del 19/12/2026 alle 12:53) scala, piano e alloggio sono tre colonne, subito prima
// di Fase, col valore ripetuto in ogni riga: niente più righe di titolo di gruppo. Per ogni
// riga: scala, piano, alloggio, fase, attività, lavorazione, quantità con la sua unità, prezzo
// di riferimento e importo ricalcolato; un campo vuoto (o «N/D» del giro) si scrive «—», anche
// l'alloggio: un alloggio vuoto è un campo non assegnato, non «parti comuni» (Designer,
// 19/12/2026 17:04, correzione 5). Con le correzioni accese quantità, prezzo e importo vengono
// dalla stessa fonte, la riga corretta (daPagare), come in «Righe del SAL» (correzione 7). «Tutti» del giro si legge «Tutte» nella Scala e «Tutti» in Piano e
// Alloggio, in colore secondario.
// Ordine: scala, piano nell'ordine dell'edificio (master dei piani; altrimenti i codici
// P-2, P-1, P0 … P10, Tetto), alloggio, numero; «Tutte»/«Tutti» prima, «—» in fondo.
// Subtotali «si solo se servono» (Francesco, 19/12/2026): di piano solo se la scala ha più di un
// piano, di scala solo se il SAL ha più di una scala, e mai su un blocco di una riga sola.
// Le righe «Non va bene» restano in vista ma fuori dai totali, come fuori dalla bozza; le
// sospese non ci sono (le segue il loro registro). Con le correzioni accese scala, piano,
// alloggio e codifica sono quelli corretti (daPagare). Nessuna copia: si legge da ciò che è a video.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { pianiDi } from '../../core/anagrafica.js';
import { importoRiga, rigaPagata, totaleDelSal } from './importi.js';

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const NUMERO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, useGrouping: 'always' });
const numero = v => typeof v === 'number' && Number.isFinite(v);
const euro = v => (numero(v) ? EURO.format(v) : '—');
const quantita = v => (numero(v) ? NUMERO.format(v) : '—');
export const vuoto = v => typeof v !== 'string' || /^(n\/?d|—|-)?$/i.test(v.trim());
export const campo = v => (vuoto(v) ? '—' : v.trim());
const prezzoDi = r => (numero(r.prezzoRiferimento) ? r.prezzoRiferimento : r.prezzoDichiarato);
// Con le correzioni accese quantità e prezzo «da pagare» della riga corretta (le celle di «Righe
// del SAL»), così quantità × prezzo dà l'importo accanto; spente, quelli del giro come prima.
const corretta = r => r.daPagare && typeof r.daPagare === 'object';
const quantitaDi = r => (corretta(r) ? r.daPagare.quantita : r.quantitaDichiarata);
const prezzoRigaDi = r => (corretta(r) ? r.daPagare.prezzo : prezzoDi(r));
// L'importo che si paga e le righe che entrano nel SAL: importi.js (0.65.1).
const importoDi = importoRiga;
const fuori = r => !r.sospesa && !rigaPagata(r);
// La stessa regola del filtro «Solo da verificare» della pagina del SAL (dalla
// 0.65.1, seconda parte): gialla o rossa non ancora decisa; una «Da rivedere»
// della storia va decisa di nuovo.
const segnoRiga = r => {
  if (r.sospesa) return '';
  if (r.validazione && ['Va bene', 'Non va bene', 'Rimandata'].includes(r.validazione.esito)) return '';
  return r.esito !== 'Verde' || (r.validazione && r.validazione.esito === 'Da rivedere') ? 'da verificare' : '';
};
// Il «—» (punto 9, 10/12/2026): Francesco sperava fossero le righe sospese. Non
// lo sono: le sospese qui non ci sono; il «—» è un campo che il giro non ha
// assegnato. Lo dice la legenda, e la riga ancora da decidere porta «da
// verificare» («Da verificare» ovunque, Francesco, 10/12/2026 alle 19:2x).
export const LEGENDA_NOSTRO = '«—»: il giro non ha assegnato quel campo. Le righe con «da verificare» sotto il numero si decidono in «Righe del fornitore».';

// I testi dei subtotali (Designer, 19/12/2026: «Totale righe su tutte le scale», non «Totale
// tutte le scale», che si confonde col totale del SAL).
export const TESTI_NOSTRO = {
  scala: 'Scala', piano: 'Piano', alloggio: 'Alloggio',
  tutte: 'Tutte', tutti: 'Tutti',
  totaleScala: s => (s === TUTTI ? 'Totale righe su tutte le scale' : `Totale scala ${s}`),
  totalePiano: (s, p) => `${s === TUTTI ? 'Totale righe su tutte le scale' : `Totale scala ${s}`} · ${p === TUTTI ? 'tutti i piani' : `piano ${p}`}`,
  totaleSal: 'Totale del SAL',
};

// «Tutti» del giro (codifica dei costi: tutte le scale, tutti i piani, tutti gli alloggi).
const TUTTI = 'Tutti';
export const eTutti = v => typeof v === 'string' && /^tutt[ie]$/i.test(v.trim());
// Il valore di una chiave: con le correzioni accese quello corretto (daPagare), se no quello del giro.
const valoreDi = (r, k) => (r.daPagare && typeof r.daPagare[k] === 'string' ? r.daPagare[k] : r[k]);
// La chiave a cui la riga appartiene: «Tutti», il codice, o «—».
const chiave = v => (eTutti(v) ? TUTTI : campo(v));
const chiaveAlloggio = v => (eTutti(v) ? TUTTI : vuoto(v) ? '' : v.trim());

// Rango di una chiave: «Tutti» prima, i valori, «—» (o alloggio vuoto) in fondo.
const rango = k => (k === TUTTI ? 0 : k === '—' || k === '' ? 2 : 1);
const confronta = (a, b) => a.localeCompare(b, 'it', { numeric: true, sensitivity: 'base' });
const ordineScala = (a, b) => rango(a) - rango(b) || confronta(a, b);
const ordineAlloggio = (a, b) => rango(a) - rango(b) || confronta(a, b);
// Il posto di un piano nell'edificio, dal suo codice: P-2, P-1, P0, P1 … P10, poi il Tetto.
// Un codice che non è un piano va dopo, in ordine di numero.
export function postoDalCodice(codice) {
  const m = /^P(-?\d+)$/i.exec(codice);
  if (m) return Number(m[1]);
  return /^tetto$/i.test(codice) ? 1e6 : Infinity;
}
// L'ordine dei piani della commessa: dal master (core/anagrafica.js) se ce l'ha, se no dai codici.
export function ordinePiani(commessa) {
  const master = new Map(pianiDi(commessa || '').map(p => [p.codice, p.ordine]));
  const posto = k => (master.has(k) ? master.get(k) : postoDalCodice(k));
  return (a, b) => rango(a) - rango(b) || (posto(a) - posto(b)) || confronta(a, b);
}

// Le righe di «Il nostro SAL» in blocchi: scala → piano → righe, coi totali e il numero di righe
// che entrano nel totale (`conta`), su cui si decide se un subtotale serve.
export function gruppiNostro(righe, commessa = '') {
  const corpi = new Map();
  for (const r of (righe || []).filter(x => !x.sospesa)) {
    const corpo = chiave(valoreDi(r, 'scala'));
    const piano = chiave(valoreDi(r, 'piano'));
    if (!corpi.has(corpo)) corpi.set(corpo, new Map());
    const piani = corpi.get(corpo);
    if (!piani.has(piano)) piani.set(piano, []);
    piani.get(piano).push(r);
  }
  const perPiano = ordinePiani(commessa);
  const conta = rr => rr.filter(rigaPagata).length;
  return [...corpi.keys()].sort(ordineScala).map(corpo => {
    const piani = [...corpi.get(corpo).keys()].sort(perPiano).map(piano => {
      const rr = corpi.get(corpo).get(piano).sort((a, b) => ordineAlloggio(chiaveAlloggio(valoreDi(a, 'unita')), chiaveAlloggio(valoreDi(b, 'unita'))) || a.n - b.n);
      return { piano, righe: rr, totale: totaleDelSal(rr), conta: conta(rr) };
    });
    return { corpo, piani, totale: piani.reduce((s, p) => s + p.totale, 0), conta: piani.reduce((s, p) => s + p.conta, 0) };
  });
}

// Quali subtotali servono (Designer, 19/12/2026, §3): di piano se la scala ha più di un piano,
// di scala se il SAL ha più di una scala; mai un subtotale che somma una riga sola.
export const servePiano = (c, p) => c.piani.length > 1 && p.conta > 1;
export const serveScala = (corpi, c) => corpi.length > 1 && c.conta > 1;

// Una cella di codice: «Tutte»/«Tutti» in colore secondario, il valore vero in colore pieno.
const cellaCodice = (testo, tutti, classe = '') => `<td class="sal-codice${classe}${tutti ? ' sal-tutti' : ''}">${e(testo)}</td>`;

export function nostroSal(righe, commessa = '') {
  const corpi = gruppiNostro(righe, commessa);
  const sospese = (righe || []).filter(x => x.sospesa).length;
  if (corpi.length === 0) return '<p class="sal-sec" id="sal-nostro-vuoto">Nessuna riga da mettere nel SAL.</p>';
  // Il totale del SAL da una funzione sola (0.65.1, punto 4), come la bozza.
  const totale = totaleDelSal(righe);
  const T = TESTI_NOSTRO;
  const testa = `<thead><tr><th scope="col">Riga</th><th scope="col" class="sal-codice">${T.scala}</th><th scope="col" class="sal-codice">${T.piano}</th><th scope="col" class="sal-codice sal-codice-alloggio">${T.alloggio}</th>
    <th scope="col">Fase</th><th scope="col">Attività</th><th scope="col" class="sal-nostro-lav">Lavorazione</th>
    <th scope="col" class="sal-num">Quantità</th><th scope="col" class="sal-num">Prezzo</th><th scope="col" class="sal-num">Importo</th></tr></thead>`;
  const riga = r => {
    const s = valoreDi(r, 'scala');
    const p = valoreDi(r, 'piano');
    const u = valoreDi(r, 'unita');
    const lav = campo(valoreDi(r, 'lavorazione'));
    return `<tr data-nostro-riga="${r.n}"${fuori(r) ? ' class="sal-fuori"' : ''}>
    <td>${r.n}${fuori(r) ? '<div class="sal-sec">fuori dalla bozza</div>' : segnoRiga(r) ? `<div class="sal-sec" data-da-rivedere>${segnoRiga(r)}</div>` : ''}</td>${cellaCodice(eTutti(s) ? T.tutte : campo(s), eTutti(s))}${cellaCodice(eTutti(p) ? T.tutti : campo(p), eTutti(p))}${cellaCodice(eTutti(u) ? T.tutti : campo(u), eTutti(u), ' sal-codice-alloggio')}<td>${e(campo(valoreDi(r, 'fase')))}</td><td>${e(campo(valoreDi(r, 'attivita')))}</td>
    <td class="sal-nostro-lav"><span title="${e(lav)}">${e(lav)}</span></td><td class="sal-num">${e([quantita(quantitaDi(r)), vuoto(r.um) ? '' : r.um.trim()].filter(Boolean).join(' '))}</td>
    <td class="sal-num">${e(euro(prezzoRigaDi(r)))}</td><td class="sal-num">${e(euro(importoDi(r)))}</td></tr>`;
  };
  // La scritta del subtotale parte dalla colonna Scala e arriva fino a prima dell'importo.
  const subtotale = (classe, testo, importo, dati) => `<tr class="sal-totale-riga ${classe}" ${dati}><td></td><td colspan="8">${e(testo)}</td><td class="sal-num">${e(euro(importo))}</td></tr>`;
  const blocchi = corpi.map(c => {
    const piani = c.piani.map(p => `${p.righe.map(riga).join('')}${servePiano(c, p)
      ? subtotale('sal-totale-piano', T.totalePiano(c.corpo, p.piano), p.totale, `data-totale-piano="${e(`${c.corpo}|${p.piano}`)}"`) : ''}`).join('');
    const delCorpo = serveScala(corpi, c) ? subtotale('sal-totale-corpo', T.totaleScala(c.corpo), c.totale, `data-totale-scala="${e(c.corpo)}"`) : '';
    return `<tbody data-scala="${e(c.corpo)}">${piani}${delCorpo}</tbody>`;
  }).join('');
  return `<div class="sal-tabella-scorre"><table class="sal-tabella sal-nostro" id="sal-nostro">${testa}${blocchi}
    <tfoot><tr class="sal-totale-riga sal-totale-sal"><td></td><td colspan="8">${T.totaleSal}</td><td class="sal-num" id="sal-nostro-totale">${e(euro(totale))}</td></tr></tfoot></table></div>
    <p class="sal-sec" id="sal-nostro-legenda">${e(LEGENDA_NOSTRO)}</p>
    ${sospese ? `<p class="sal-sec" id="sal-nostro-sospese">${sospese === 1 ? '1 riga del registro resta fuori' : `${sospese} righe del registro restano fuori`}: le trovi in Storico › Righe del registro.</p>` : ''}`;
}
