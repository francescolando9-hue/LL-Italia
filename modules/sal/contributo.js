// I mesi del contributo magazzino nella scheda del conteggio (dalla 0.65.1,
// punto 9 della consegna).
//
// La funzione `sal`, azione `scheda`, legge i mesi che le righe del contributo
// magazzino pagano (`LAV01240`, 350 € al mese per fornitore) e li confronta coi
// SAL recenti dello stesso fornitore (funzioni/src/sal.js, «I mesi del
// contributo magazzino»). Arriva:
//   - `contributoMagazzino` del conteggio: null (niente da controllare),
//     { letto: false } (liste non lette) o { letto: true, mesiDoppi, confrontati,
//     incompleto };
//   - `righe[].contributoMagazzino`: null o { mesi: ['AAAA-MM'], dedotto,
//     doppi: [{ mese, altroSal: { chiave?, commessa, serie, numero, arrivato?,
//     stato, riga }, precedente }] } (chi non supervisiona non ha `chiave` né
//     `arrivato` dell'altro SAL: il mese e quale SAL sì, il link no).
// Una riga con un mese doppio non «torna» (stati.js, `meseDoppio`): resta fuori
// da «Va bene per le N righe che tornano», come la «Lavorazione non trovata».
import { scappaHtml as e } from '../../core/impostazioni.js';
import { meseDoppio } from './stati.js';
import { numeroUnito } from './passi.js';

const NOMI_MESI = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

// «2026-11» → «Novembre 2026»; un valore che non è un mese resta com'è.
export function meseInParole(aaaamm) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(aaaamm || ''));
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return String(aaaamm || '');
  return `${NOMI_MESI[Number(m[2]) - 1]} ${m[1]}`;
}

const elencoRighe = nn => (nn.length === 1 ? `riga ${nn[0]}` : `righe ${nn.slice(0, -1).join(', ')} e ${nn[nn.length - 1]}`);
// «Serie …» solo se la serie c'è; senza ripetere la parola se c'è già.
const serieInParole = s => {
  const t = String(s || '').trim();
  if (!t) return '';
  return /^serie\b/i.test(t) ? t : `Serie ${t}`;
};

// I testi (il dizionario delle parole, come TESTI_* negli altri file del modulo).
export const TESTI_CONTRIBUTO = {
  etichetta: 'Contributo magazzino',
  dedotto: 'mese non scritto nella voce, dedotto dall\'arrivo',
  pillola: 'Mese già pagato',
  // In testa alla scheda: il numero è `mesiDoppi` della funzione, che conta i
  // MESI distinti doppi, non le righe (dalla 0.65.1, decisione di Francesco):
  // le righe fra parentesi possono essere più dei mesi.
  testaDoppi: (n, righe) => `${n === 1 ? '1 mese del contributo magazzino già pagato' : `${n} mesi del contributo magazzino già pagati`} in un altro SAL${righe.length ? ` (${elencoRighe(righe)})` : ''}.`,
  testaSpiega: 'Prima di dire «Va bene» controlla l\'altro SAL: il contributo si paga una volta al mese.',
  nonLetto: 'Controllo dei mesi del contributo magazzino non fatto: riprova',
  riprova: 'Riprova',
  incompleto: n => `Controllati solo ${n === 1 ? 'il SAL più recente' : `i ${n} SAL più recenti`} dello stesso fornitore: i mesi dei SAL più vecchi non sono confrontati.`,
  // Il SAL dove il mese è già: «SAL n. 2 Serie B di SNZ2.2».
  quale: a => [`SAL${Number.isFinite(a.numero) ? ` n. ${a.numero}` : ''}`, serieInParole(a.serie), a.commessa ? `di ${a.commessa}` : ''].filter(Boolean).join(' '),
  // «Novembre 2026 è già nel SAL n. 2 di SNZ2.2 (riga 2).»
  giaNel: (mese, quale, riga) => `${mese} è già nel ${quale}${Number.isFinite(riga) ? ` (riga ${riga})` : ''}.`,
  // L'altro SAL è arrivato dopo questo: il mese c'è due volte lo stesso.
  ancheNel: (mese, quale, riga) => `${mese} è anche nel ${quale}${Number.isFinite(riga) ? ` (riga ${riga})` : ''}, arrivato dopo questo.`,
  // Due righe dello stesso conteggio pagano lo stesso mese.
  ancheQui: (mese, riga) => `${mese} è anche nella riga ${riga} di questo SAL.`,
  apriAltro: 'Apri l\'altro SAL',
};

// Lo stesso conteggio? Con la chiave (chi supervisiona) o, senza, coi dati del SAL.
function stessoSal(a, conteggio, precedente) {
  if (a.chiave) return a.chiave === conteggio.chiave;
  return !precedente && a.commessa === conteggio.commessa && a.numero === conteggio.numero && String(a.serie || '') === String(conteggio.serie || '');
}

// L'avviso in testa alla scheda; vuoto se non c'è niente da dire.
export function avvisoTestaContributo(segnale, righe) {
  if (!segnale) return '';
  if (segnale.letto === false) {
    return `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-contributo-non-letto"><span>${e(TESTI_CONTRIBUTO.nonLetto)}</span>
      <button type="button" class="btn btn-secondario sal-riprova-contributo" style="width:auto">${e(TESTI_CONTRIBUTO.riprova)}</button></div>`;
  }
  const doppie = (righe || []).filter(meseDoppio).map(r => r.n);
  const parti = [];
  if (segnale.mesiDoppi > 0) {
    parti.push(`<div class="avviso avviso-errore sal-avviso" role="alert" id="sal-contributo-doppi">
      <span><b>${e(TESTI_CONTRIBUTO.testaDoppi(segnale.mesiDoppi, doppie))}</b> ${e(TESTI_CONTRIBUTO.testaSpiega)}</span></div>`);
  }
  if (segnale.incompleto) {
    parti.push(`<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-contributo-incompleto"><span>${e(TESTI_CONTRIBUTO.incompleto(segnale.confrontati))}</span></div>`);
  }
  return parti.join('');
}

// La pillola rossa nella riga compatta; vuota senza mesi doppi.
export const pillolaContributo = r => (meseDoppio(r) ? `<span class="sal-pillola sal-c-rosso" data-pillola="mese-doppio">${e(TESTI_CONTRIBUTO.pillola)}</span>` : '');

// Nella riga: i mesi pagati (col «dedotto») e un avviso rosso per ogni mese doppio.
// `hrefScheda(chiave)` fa il link all'altro SAL, se la chiave c'è.
export function bloccoContributoRiga(r, conteggio, hrefScheda) {
  const cm = r.contributoMagazzino;
  if (!cm) return '';
  const mesi = (cm.mesi || []).map(meseInParole).join(', ');
  const riga = mesi
    ? `<p class="sal-sec" data-contributo-mesi>${e(TESTI_CONTRIBUTO.etichetta)}: <b>${e(mesi)}</b>${cm.dedotto ? ` · <span data-contributo-dedotto>${e(TESTI_CONTRIBUTO.dedotto)}</span>` : ''}</p>`
    : '';
  const avvisi = (cm.doppi || []).map(d => {
    const a = d.altroSal || {};
    const mese = meseInParole(d.mese);
    const qui = stessoSal(a, conteggio, d.precedente);
    const frase = qui ? TESTI_CONTRIBUTO.ancheQui(mese, a.riga)
      : (d.precedente === false ? TESTI_CONTRIBUTO.ancheNel : TESTI_CONTRIBUTO.giaNel)(mese, TESTI_CONTRIBUTO.quale(a), a.riga);
    const link = !qui && a.chiave ? ` <a href="${e(hrefScheda(a.chiave))}" data-altro-sal="${e(a.chiave)}">${e(TESTI_CONTRIBUTO.apriAltro)}</a>` : '';
    return `<div class="avviso avviso-errore sal-avviso" role="alert" data-mese-doppio="${e(d.mese)}"><span><b>${numeroUnito(e(frase))}</b>${link}</span></div>`;
  }).join('');
  return riga + avvisi;
}
