// «Il nostro SAL» (dalla 0.63.1): le righe del conteggio nelle nostre voci,
// raggruppate per scala e piano, con i totali. Per ogni riga: alloggio («parti
// comuni» se manca), fase, attività, lavorazione, quantità con la sua unità,
// prezzo di riferimento e importo ricalcolato; un campo vuoto (o «N/D» del
// giro) si scrive «—». Testi del Designer del 10/12/2026. Le righe «Non va bene» restano in vista ma fuori dai totali, come
// fuori dalla bozza; le sospese non ci sono (le segue il loro registro).
// Come la scheda: nessuna copia, si legge da ciò che è già a video.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { importoRiga, rigaPagata, totaleDelSal } from './importi.js';

const EURO = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const NUMERO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3, useGrouping: 'always' });
const numero = v => typeof v === 'number' && Number.isFinite(v);
const euro = v => (numero(v) ? EURO.format(v) : '—');
const quantita = v => (numero(v) ? NUMERO.format(v) : '—');
export const vuoto = v => typeof v !== 'string' || /^(n\/?d|—|-)?$/i.test(v.trim());
export const campo = v => (vuoto(v) ? '—' : v.trim());
const prezzoDi = r => (numero(r.prezzoRiferimento) ? r.prezzoRiferimento : r.prezzoDichiarato);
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
// «—» in fondo; i numeri in ordine di numero (piano 2 prima di piano 10).
const ordine = (a, b) => (a === '—') - (b === '—') || a.localeCompare(b, 'it', { numeric: true });

export function gruppiNostro(righe) {
  const corpi = new Map();
  for (const r of (righe || []).filter(x => !x.sospesa)) {
    const corpo = campo(r.scala);
    const piano = campo(r.piano);
    if (!corpi.has(corpo)) corpi.set(corpo, new Map());
    const piani = corpi.get(corpo);
    if (!piani.has(piano)) piani.set(piano, []);
    piani.get(piano).push(r);
  }
  const somma = totaleDelSal;
  return [...corpi.keys()].sort(ordine).map(corpo => {
    const piani = [...corpi.get(corpo).keys()].sort(ordine).map(piano => {
      const rr = corpi.get(corpo).get(piano).sort((a, b) => a.n - b.n);
      return { piano, righe: rr, totale: somma(rr) };
    });
    return { corpo, piani, totale: piani.reduce((s, p) => s + p.totale, 0) };
  });
}

export function nostroSal(righe) {
  const corpi = gruppiNostro(righe);
  const sospese = (righe || []).filter(x => x.sospesa).length;
  if (corpi.length === 0) return '<p class="sal-sec" id="sal-nostro-vuoto">Nessuna riga da mettere nel SAL.</p>';
  // Il totale del SAL da una funzione sola (0.65.1, punto 4), come la bozza.
  const totale = totaleDelSal(righe);
  const testa = `<thead><tr><th scope="col">Riga</th><th scope="col">Alloggio</th><th scope="col">Fase</th><th scope="col">Attività</th><th scope="col">Lavorazione</th>
    <th scope="col" class="sal-num">Quantità</th><th scope="col" class="sal-num">Prezzo</th><th scope="col" class="sal-num">Importo</th></tr></thead>`;
  const riga = r => `<tr data-nostro-riga="${r.n}"${fuori(r) ? ' class="sal-fuori"' : ''}>
    <td>${r.n}${fuori(r) ? '<div class="sal-sec">fuori dalla bozza</div>' : segnoRiga(r) ? `<div class="sal-sec" data-da-rivedere>${segnoRiga(r)}</div>` : ''}</td><td>${e(vuoto(r.unita) ? 'parti comuni' : r.unita.trim())}</td><td>${e(campo(r.fase))}</td><td>${e(campo(r.attivita))}</td>
    <td>${e(campo(r.lavorazione))}</td><td class="sal-num">${e([quantita(r.quantitaDichiarata), vuoto(r.um) ? '' : r.um.trim()].filter(Boolean).join(' '))}</td>
    <td class="sal-num">${e(euro(prezzoDi(r)))}</td><td class="sal-num">${e(euro(importoDi(r)))}</td></tr>`;
  const corpi8 = corpi.map(c => {
    const piani = c.piani.map(p => `<tbody data-gruppo="${e(`${c.corpo}|${p.piano}`)}">
      <tr class="sal-gruppo-riga"><th scope="rowgroup" colspan="8">Scala ${e(c.corpo)} · piano ${e(p.piano)}</th></tr>
      ${p.righe.map(riga).join('')}
      <tr class="sal-totale-riga"><td colspan="7">Totale scala ${e(c.corpo)} · piano ${e(p.piano)}</td><td class="sal-num">${e(euro(p.totale))}</td></tr></tbody>`).join('');
    const delCorpo = c.piani.length > 1
      ? `<tbody><tr class="sal-totale-riga sal-totale-corpo"><td colspan="7">Totale scala ${e(c.corpo)}</td><td class="sal-num">${e(euro(c.totale))}</td></tr></tbody>` : '';
    return piani + delCorpo;
  }).join('');
  return `<div class="sal-tabella-scorre"><table class="sal-tabella sal-nostro" id="sal-nostro">${testa}${corpi8}
    <tfoot><tr class="sal-totale-riga sal-totale-sal"><td colspan="7">Totale del SAL</td><td class="sal-num" id="sal-nostro-totale">${e(euro(totale))}</td></tr></tfoot></table></div>
    <p class="sal-sec" id="sal-nostro-legenda">${e(LEGENDA_NOSTRO)}</p>
    ${sospese ? `<p class="sal-sec" id="sal-nostro-sospese">${sospese === 1 ? '1 riga del registro resta fuori' : `${sospese} righe del registro restano fuori`}: le trovi in Storico › Righe del registro.</p>` : ''}`;
}
