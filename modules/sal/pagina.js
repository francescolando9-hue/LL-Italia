// La pagina del SAL (dalla 0.65.1, seconda parte): un SAL, i suoi quattro
// passi. Prende il posto della scheda del conteggio. Schizzi del Designer
// dell'11/12/2026 (tavole «conteggio» e «bozza», a 1536 e a 360); scelte di
// Francesco dell'11/12 alle 09:4x; nomi della SAL dell'11/12.
//
//   - in testa la fascia dei quattro passi, scritti per intero, con la data
//     (e chi, dove si sa) dei passi fatti;
//   - un totale solo, «Da pagare, con le decisioni di oggi» (importi.js), con
//     l'avviso giallo quando la testata non coincide con le righe;
//   - un elenco solo, «Righe del fornitore», col filtro «✓ Solo da verificare»
//     acceso e «Tutte»; ogni riga si apre qui, in un posto solo, con i tre
//     pulsanti «Pago il dichiarato · N €», «Pago il riferimento · N €», «Non la
//     pago in questo SAL»; «Va bene per le N righe che tornano · N €» vale
//     «Pago il dichiarato» per quelle righe;
//   - la barra fissa in fondo: «Decise N di M · mancano le righe …», «Prossima
//     riga da decidere ›», poi «Approva · N €»: la bozza la prepara il giro da
//     solo (richiesta PreparaBozza) e al passo 3 c'è solo l'ora;
//   - al passo 4 il riquadro «Invio» (invio.js) e «La bozza che parte»;
//   - «Documenti del SAL n. …» in ogni pagina del SAL (centro.js); da PC il PDF
//     mandato si apre nella colonna di destra (registri.js).
// Chi vede cosa lo decide il server (funzioni/src/sal.js): qui si mostra quello
// che arriva. Nessuna copia: tutto vive nella vista.
import { scappaHtml } from '../../core/impostazioni.js';
import { registrato } from '../../core/accesso.js';
import {
  chiama, fraseDi, MOTIVI_BOZZA,
} from './servizio.js';
import {
  colonnaPdf, collegaCopia, collegaApriPdf, bloccoCollegati, bottoneCopia, percorsoIntero, commessaCollegata,
} from './registri.js';
import { bloccoInvio, inviatoIl } from './invio.js';
import {
  bloccoDocumenti, faseAttivitaDi, ritenutaEDaPagare, TESTI_CENTRO,
} from './centro.js';
import { nostroSal } from './nostro.js';
import { bozzaFerma, STATI_BOZZA } from './motivobozza.js';
import { riepilogoPagamenti } from './riepilogo.js';
import {
  PASSI, TESTI_PASSI, passoDi, emessoDi, euroPasso, elencoNumeri, quandoBozza, numeroUnito,
} from './passi.js';
import {
  STATI_LAVORABILI, esitoVisto, verdeDaValidare, meseDoppio, rigaDecisa,
} from './stati.js';
import {
  TESTI_IMPORTI, euroImporto, importoDichiarato, importoRiferimento, haRiferimento, decisioneDi, totaleDelSal, contaDecisioni,
  avvisoTestata, confrontoTestata, rigaChiedePaghi, perUfficioSal, laTuaDecisione,
} from './importi.js';
import { avvisoTestaContributo, bloccoContributoRiga, pillolaContributo } from './contributo.js';
import {
  tabellaCorrezioni, collegaCorrezioni, righeInTabella, rigaFatta, contaRighe, pagamentoVisto, TESTI_CORREZIONI,
} from './correzioni.js';

const ROTTA = '#/sal';
const e = scappaHtml;
const BLOCCO_VERDI = 300;

// Le parole della pagina (al Designer: raccolte qui, facili da cambiare).
export const TESTI_PAGINA = {
  briciole: 'SAL',
  daFare: 'Da fare',
  storico: 'Storico',
  // «Da pagare, con le decisioni di oggi» solo ai passi 1 e 2; dal passo 3,
  // quando il PDF c'è, le parole e i numeri del PDF (Designer, 11/12/2026
  // 12:15, punto B): «Importo del SAL» e sotto ritenuta e da pagare.
  daPagare: 'Da pagare, con le decisioni di oggi',
  daPagareFatto: 'Da pagare',
  importoDelSal: 'Importo del SAL',
  periodo: p => `periodo ${p}`,
  arrivato: d => `arrivato il ${d}`,
  tocca: chi => (chi === TESTI_PASSI.te ? 'tocca a te' : `tocca a ${chi}`),
  righe: 'Righe del fornitore',
  soloDaVerificare: n => `Solo da verificare · ${n}`,
  tutte: n => `Tutte · ${n}`,
  colonne: ['Riga', 'Il controllo', 'Voce del fornitore · fase › attività › lavorazione', 'Dichiarato', 'La tua decisione'],
  cosaPaghi: 'Cosa paghi per questa riga?',
  nota: 'Nota (facoltativa)',
  vaBene: (n, importo) => `Va bene per ${n === 1 ? 'la riga che torna' : `le ${n} righe che tornano`} · ${importo}`,
  escluse: l => (l.length === 1 ? `Esclusa la riga ${l[0].n}: ${l[0].perche}.` : `Escluse le righe ${l.map(x => `${x.n} (${x.perche})`).join(', ')}.`),
  percheLavorazione: 'lavorazione non trovata',
  percheMese: 'mese del contributo già pagato',
  nessunaDaVerificare: 'Nessuna riga da verificare: con «Tutte» le vedi tutte.',
  senzaRighe: 'Questo conteggio non ha righe.',
  // La barra fissa.
  decise: (n, m) => `Decise ${n} di ${m}`,
  mancano: l => (l.length === 1 ? `manca la riga ${l[0]}` : `mancano le righe ${elencoNumeri(l.length > 8 ? [...l.slice(0, 8), '…'] : l)}`),
  dopo: 'Dopo: 2 · Approva',
  prossima: 'Prossima riga da decidere ›',
  tutteDecise: 'Righe tutte decise',
  diM: m => `${m} di ${m}`,
  nessunaDaPagare: 'Nessuna riga da pagare in questo SAL',
  nessunaDaPagareSpiega: 'Le righe sono tutte fuori dal SAL: decidine almeno una da pagare.',
  approvato: 'Approvato',
  approvatoIl: d => `il ${d}`,
  approvatoEsito: quando => `Approvato: la bozza la prepara il giro. ${quando}.`,
  giaApprovato: 'Era già approvato: la bozza la prepara il giro.',
  // Con le correzioni accese la bozza la prepara il generatore del SAL, senza Claude (19/12/2026): il server risponde `bozza_da_script`, che per chi preme è un esito buono.
  // Dopo «Approva» senza correzioni il passo diventa «3 Bozza» (segnale già scritto): al tocco basta una conferma breve (Designer, 19/12/2026).
  approvatoGeneratore: '✓ Approvato',
  // Al passo 3, a segnale scritto, al posto dell'ora del giro.
  bozzaInPreparazione: 'Bozza in preparazione: il PDF compare qui.',
  // Il motivo scritto dal giro nel passo 3 (titolo del blocco; parola da confermare col Designer).
  bozzaNonPartita: 'La bozza non è partita: approva di nuovo.',
  // Le righe decise.
  decisa: (n, testo) => `Riga ${n}: ${testo}.`,
  giaDecisa: (n, testo) => `Riga ${n}: era già «${testo}».`,
  paroleDecisione: { dichiarato: 'pago il dichiarato', riferimento: 'pago il riferimento', rimandata: 'non la pago in questo SAL' },
  vaBeneFatte: n => `${n === 1 ? '1 riga che torna: pago il dichiarato' : `${n} righe che tornano: pago il dichiarato`}.`,
  ferme: 'Approvato: le decisioni non si cambiano più da qui.',
  // Il motivo del giro di una riga che torna (es. «confronto con lo storico dei SAL»).
  motivoGiro: 'Il controllo',
  lavorazioneDaScegliere: 'La lavorazione la sceglie il Responsabile delle Fatture: la riga si decide dopo.',
  nelRegistro: 'Questa riga è nel registro: si decide in Storico › Righe del registro.',
  ultimaDecisione: 'Ultima decisione',
  storia: n => `Storico (${n})`,
  // I passi fatti, nella fascia.
  fattoIl: d => `il ${d}`,
  pronta: d => `pronta il ${d}`,
  // Al passo 4.
  bozzaCheParte: 'La bozza che parte',
  bozzaCheParteSotto: n => `SAL n. ${n} in PDF`,
  // Designer, 11/12/2026 12:15, decisione 3.
  bozzaSenzaAnteprima: 'Per ora si apre da Esplora file: qui si vede dopo l\'invio.',
  invio: 'Invio',
  senzaEmesso: 'Il SAL non è ancora fra gli emessi: «Invia al fornitore» arriva quando il giro lo registra.',
  // Fuori dal percorso.
  daSistemare: 'Da sistemare',
  // Gli altri blocchi.
  nostro: 'Il nostro SAL',
  giratoA: 'Girato a',
  nonGirato: 'Non ancora girato.',
  giraA: 'Gira a…',
};

const ok = n => typeof n === 'number' && Number.isFinite(n);
const fornitore = c => c.fornitore || 'Fornitore non indicato';
const maiuscola = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const hrefScheda = chiave => `${ROTTA}/scheda?chiave=${encodeURIComponent(chiave)}`;
// «SAL › Da fare › Fornitore …»: un separatore solo, senza spazi doppi (punto F).
const briciole = (dove, hrefDove, nome) => [`<a href="${ROTTA}">${e(TESTI_PAGINA.briciole)}</a>`, `<a href="${hrefDove}">${e(dove)}</a>`, nome ? `<span>${e(nome)}</span>` : '']
  .filter(Boolean).join('<span class="sal-briciole-segno" aria-hidden="true">›</span>');

// Le righe da verificare: gialle o rosse (come le vede l'app) non ancora
// decise; una «Da rivedere» della storia va decisa di nuovo.
export const rigaDaVerificare = r => !r.sospesa && !rigaDecisa(r) && (esitoVisto(r) !== 'Verde' || Boolean(r.validazione && r.validazione.esito === 'Da rivedere'));
// Le verdi che «Va bene per le N righe» lascia fuori, e perché.
export function verdiEscluse(righe) {
  return righe.filter(r => r.esito === 'Verde' && !r.sospesa && !rigaDecisa(r) && !verdeDaValidare(r))
    .map(r => ({ n: r.n, perche: r.lavorazioneNonTrovata ? TESTI_PAGINA.percheLavorazione : TESTI_PAGINA.percheMese }));
}

/**
 * Il conteggio come lo legge «Da fare» (elenco), dai dati della scheda: così
 * il passo della pagina è lo stesso della riga di «Da fare» (passi.js).
 */
export function conteggioDallaScheda(dati) {
  const righe = dati.righe || [];
  // Lo stesso conto della barra della scheda (contaRighe): con le correzioni una riga corretta,
  // tolta, aggiunta o divisa è decisa (0.71.2, guasto n. 48).
  const corretto = Boolean(dati.correzioni);
  const { attive, nonDecise } = contaRighe(righe, rigaDecisa, corretto);
  const fatta = r => corretto && rigaFatta(r, rigaDecisa);
  return {
    ...dati.conteggio,
    girati: dati.girati || [],
    girato: (dati.girati || []).length > 0,
    richiesta: dati.bozza ? dati.bozza.richiesta : null,
    // Il segnale `bozza` già scritto (la bozza la prepara il generatore): stato stabile dopo «Approva».
    segnaleBozza: dati.segnaleBozza === true,
    totale: attive.length,
    validate: attive.length - nonDecise.length,
    validato: attive.length > 0 && nonDecise.length === 0,
    nonDecise: nonDecise.length,
    daVerificareRighe: righe.filter(r => rigaDaVerificare(r) && !fatta(r)).length,
    daDecidere: righe.filter(r => rigaDaVerificare(r) && !fatta(r)).length,
    // Righe corrette: la bozza la fa lo script, non il giro di oggi (come dice il server).
    conCorrezioni: righe.some(r => r.daPagare && r.daPagare.correzioni && r.daPagare.correzioni.length > 0),
    daRivedere: 0,
    daPagare: totaleDelSal(righe),
    motivoBozza: dati.bozza ? dati.bozza.motivo : '',
    lavorazioniNonTrovate: righe.filter(r => r.lavorazioneNonTrovata && !r.sospesa).map(r => r.n),
  };
}

/**
 * `a` porta gli aiuti del modulo (index.js), per non legare i file in un giro
 * di import: pc, euro, quantita, dataIt, dataOraIt, fontePrezzoTesto,
 * motivoInParole, PAROLE_ESITO, avvisoErrore, invalidaConta, idPer, risposto,
 * persona, resoconto.
 */
// Ogni quanto si rilegge lo stato di un SAL in attesa del giro (n. 62).
export const SECONDI_RILETTURA = 30;

export function paginaSal(el, chiave, ancora, a, parametri = new URLSearchParams()) {
  const pc = a.pc;
  const chiesto = n => (parametri && parametri.get ? parametri.get(n) : null);
  // In testa (Designer, 11/12/2026 12:15, decisione 1): «‹ Indietro» della
  // shell e, sulla stessa riga, le briciole; sotto il titolo grande del SAL. Il
  // titolo è un `titolo-pagina`: la shell non aggiunge «SAL».
  el.classList.add('sal-vista-pagina');
  el.innerHTML = `<div class="sal-largo sal-pagina"><nav class="sal-briciole" id="sal-briciole" aria-label="Dove sei">${briciole(TESTI_PAGINA.daFare, ROTTA, '')}</nav>
    <h1 class="titolo-pagina sal-titolo-pagina sal-titolo" id="sal-titolo"></h1>
    <div id="sal-corpo" aria-live="polite"><p class="sal-attesa">Sto leggendo…</p></div></div>`;
  const corpo = el.querySelector('#sal-corpo');
  let dati = null;
  let emessi = null;
  // L'esito dell'ultima azione, le righe aperte e il filtro (restano com'erano
  // quando la pagina si ridisegna).
  const stato = { esito: '', aperte: new Set(), filtro: '', primaVolta: true, salvata: '' };
  let giraSubito = chiesto('gira') === '1';
  let rigaSubito = /^\d{1,5}$/.test(chiesto('riga') || '') ? Number(chiesto('riga')) : 0;

  const esito = (testo, errore = false) => {
    stato.esito = testo ? `<div class="avviso ${errore ? 'avviso-errore' : 'avviso-info'} sal-avviso" role="${errore ? 'alert' : 'status'}" id="sal-esito"><span>${e(testo)}</span></div>` : '';
  };

  const carica = async (scorriA = 0) => {
    try {
      const [d, em] = await Promise.all([chiama('scheda', { chiave }), chiama('emessi').catch(() => null)]);
      if (!ancora()) return;
      dati = d;
      emessi = em;
      if (stato.primaVolta) {
        stato.primaVolta = false;
        // Le righe da verificare si aprono da sole la prima volta (anche quelle
        // col mese del contributo già pagato: l'avviso rosso si vede subito).
        dati.righe.filter(r => rigaDaVerificare(r) || meseDoppio(r)).forEach(r => stato.aperte.add(r.n));
        // Senza righe da verificare il filtro parte da «Tutte».
        stato.filtro = dati.righe.some(rigaDaVerificare) ? 'verifica' : 'tutte';
      }
      if (rigaSubito) {
        stato.aperte.add(rigaSubito);
        if (!dati.righe.some(r => r.n === rigaSubito && rigaDaVerificare(r))) stato.filtro = 'tutte';
      }
      disegna();
      const vai = rigaSubito || scorriA;
      rigaSubito = 0;
      if (vai) {
        const r = corpo.querySelector(`[data-riga="${vai}"]`);
        if (r) r.scrollIntoView({ block: 'center' });
      }
      if (giraSubito && dati.supervisiona && corpo.querySelector('#sal-apri-gira')) {
        giraSubito = false;
        apriGira();
        const g = corpo.querySelector('#sal-gira');
        if (g) g.scrollIntoView({ block: 'center' });
      }
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = a.avvisoErrore(err, true);
      const r = corpo.querySelector('.sal-riprova');
      if (r) r.addEventListener('click', () => carica());
    }
  };

  // --- Il passo e la fascia ------------------------------------------------------------
  const passoQui = () => {
    const c = conteggioDallaScheda(dati);
    const p = passoDi(c, {
      sv: dati.supervisiona, idPersona: a.persona ? a.persona.id : '', emessi, adesso: Date.now(),
    });
    // Un SAL partito è nello storico, ma la sua fascia ha i quattro passi fatti.
    const x = p.x || emessoDi(c, emessi);
    const partito = p.dove === 'storico' && (c.stato === 'Emesso' || (p.invio && p.invio.caso === 'inviato'));
    return { c, p, x, passo: partito ? 5 : p.passo };
  };
  const ultimaDecisione = () => {
    const v = dati.righe.map(r => r.validazione).filter(Boolean).sort((x, y) => String(y.quando).localeCompare(String(x.quando)))[0];
    return v || null;
  };
  const fascia = ({ c, x, passo }) => {
    const r = c.richiesta;
    const sotto = i => {
      if (i >= passo) return '';
      if (i === 1) {
        const v = ultimaDecisione();
        return v ? [v.mia ? 'tu' : v.persona, a.dataIt(v.quando)].filter(Boolean).join(', ') : '';
      }
      if (i === 2) return r && r.richiesta ? TESTI_PAGINA.fattoIl(a.dataIt(r.richiesta)) : '';
      if (i === 3) {
        const d = x && x.emessoIl ? a.dataOraIt(x.emessoIl) : '';
        return d ? TESTI_PAGINA.pronta(d) : '';
      }
      if (i === 4 && x && x.invio && x.invio.inviatoIl) return a.dataOraIt(x.invio.inviatoIl);
      return '';
    };
    return `<ol class="sal-fascia" id="sal-fascia" aria-label="I passi del SAL">${PASSI.map((nome, k) => {
      const i = k + 1;
      const quale = i < passo ? 'fatto' : i === passo ? 'adesso' : 'dopo';
      const s = sotto(i);
      return `<li class="sal-fascia-passo sal-fascia-${quale}" data-passo="${i}" data-stato="${quale}"${quale === 'adesso' ? ' aria-current="step"' : ''}>
        <span class="sal-fascia-segno" aria-hidden="true">${quale === 'fatto' ? '✓' : quale === 'adesso' ? '●' : '○'}</span>
        <span class="sal-fascia-testo"><span class="sal-fascia-nome">${i} ${e(nome)}</span>${s ? `<span class="sal-fascia-sotto">${e(s)}</span>` : ''}</span></li>`;
    }).join('')}</ol>`;
  };

  // --- Le righe ----------------------------------------------------------------------------
  // Al passo 3 si apre SOLO la riga N, e solo a bozza ferma con «Correggi la riga N.» o «Ripristina la riga N.», per chi supervisiona (0.72.1; ritorno del SAL
  // del 20/12/2026: il giro rifà la bozza da solo dalla correzione; Designer, 20/12/2026: le altre righe restano a sola lettura). «Correggi le righe indicate.»
  // non dice quali righe: non si apre niente. Con una correzione già scritta dopo l'ultimo giro (`dopoCorrezione`, in coda), con l'ufficio, la coda, il fuori
  // contratto, il PDF o Emesso resta tutto spento.
  const correggiAFerma = q => q.passo === 3 && Boolean(dati.supervisiona) && Boolean(q.p.bozza3) && !q.p.bozza3.dopoCorrezione
    && (q.p.bozza3.stato === STATI_BOZZA.correggi || q.p.bozza3.stato === STATI_BOZZA.ripristina);
  const decidibile = q => STATI_LAVORABILI.includes(q.c.stato) && registrato() && q.passo < 3;
  const PILLOLA = { Verde: ['verde', '✓'], Giallo: ['giallo', '!'], Rosso: ['rosso', '✕'] };
  const pillolaControllo = r => {
    const [colore, segno] = PILLOLA[esitoVisto(r)] || ['neutro', ''];
    return `<span class="sal-pillola sal-c-${colore}" data-controllo="${e(esitoVisto(r) || '')}">${segno ? `<span aria-hidden="true">${segno} </span>` : ''}${e(a.PAROLE_ESITO[esitoVisto(r)] || 'Senza esito')}</span>`;
  };
  const decisioneHtml = r => {
    if (r.sospesa) return '<span class="sal-sec">nel registro</span>';
    if (r.lavorazioneNonTrovata && !rigaDecisa(r)) return `<span class="sal-sec" data-decisione="lavorazione">${e(TESTI_PASSI.lavorazioneDaScegliere([r.n]).toLowerCase())}</span>`;
    const d = laTuaDecisione(r);
    return `<span class="sal-decisione sal-decisione-${d.tono || 'nessuna'}" data-decisione="${e(decisioneDi(r) || 'nessuna')}">${d.segno ? `<span class="sal-quadro" aria-hidden="true">${e(d.segno)}</span>` : ''}${e(d.testo)}</span>`;
  };
  const voceHtml = r => {
    const fal = faseAttivitaDi(r);
    // Il motivo accanto alla voce solo per le righe che non tornano, e non due
    // volte (una lavorazione non trovata è già scritta nella fase).
    const motivo = r.motivoEsito && esitoVisto(r) !== 'Verde' ? a.motivoInParole(r.motivoEsito) : '';
    return `<span class="sal-rt-voce-testo">${e(r.voceFornitore || '—')}</span>
      <span class="sal-sec sal-rt-fal" data-fase-riga>${fal ? e(fal) : 'Fase, attività e lavorazione: il giro non le ha assegnate'}${motivo && !String(fal || '').includes(motivo) ? ` · ${e(motivo)}` : ''}</span>`;
  };
  const confronti = r => {
    const diverso = (x, y) => ok(x) && ok(y) && Math.abs(x - y) > 0.005;
    const progetto = ok(r.quantitaProgetto)
      ? `<div class="sal-coppia"><span${r.fonteQuantita && /\.[a-z0-9]{2,4}$/i.test(r.fonteQuantita) ? ` title="${e(r.fonteQuantita)}"` : ''}>Da progetto</span><b${diverso(r.quantitaCumulata, r.quantitaProgetto) && r.quantitaCumulata > r.quantitaProgetto ? ' class="sal-diverso"' : ''}>${e(a.quantita(r.quantitaProgetto))} ${e(r.um)}</b></div>${r.fonteQuantita && !/\.[a-z0-9]{2,4}$/i.test(r.fonteQuantita) ? `<div class="sal-sec">${e(r.fonteQuantita)}</div>` : ''}`
      : `<div class="sal-coppia"><span>Da progetto</span><span class="sal-sec" data-motivo-quantita>${e(r.fonteQuantita || 'non disponibile')}</span></div>`;
    return `<div class="sal-confronti">
      <div class="sal-confronto" data-confronto="importo"><h3>Importo</h3>
        <div class="sal-coppia"><span>Dichiarato</span><b${diverso(r.importoDichiarato, r.importoRicalcolato) ? ' class="sal-diverso"' : ''}>${e(a.euro(r.importoDichiarato))}</b></div>
        <div class="sal-coppia"><span>Al riferimento</span><b>${e(a.euro(r.importoRicalcolato))}</b></div></div>
      <div class="sal-confronto" data-confronto="prezzo"><h3>Prezzo unitario</h3>
        <div class="sal-coppia"><span>Dichiarato</span><b${diverso(r.prezzoDichiarato, r.prezzoRiferimento) ? ' class="sal-diverso"' : ''}>${e(a.euro(r.prezzoDichiarato))}</b></div>
        <div class="sal-coppia"><span>Riferimento</span><b>${e(a.euro(r.prezzoRiferimento))}</b></div>
        <div class="sal-sec">${e(a.fontePrezzoTesto(r.fontePrezzo, r.documentoPrezzo) || '—')}</div></div>
      <div class="sal-confronto" data-confronto="quantita"><h3>Quantità${r.um ? ` (${e(r.um)})` : ''}</h3>
        <div class="sal-coppia"><span>Dichiarata</span><b>${e(a.quantita(r.quantitaDichiarata))}</b></div>
        <div class="sal-coppia"><span>Già contabilizzata</span><span>${e(a.quantita(r.quantitaGia))}</span></div>
        <div class="sal-coppia"><span>Cumulata</span><b>${e(a.quantita(r.quantitaCumulata))}</b></div>
        ${progetto}</div></div>`;
  };
  // I tre pulsanti della riga. Con le decisioni spente (SAL_DECISIONI_IMPORTO)
  // c'è solo «Pago il dichiarato · importo»: niente pulsanti spenti né frase
  // che li spiega (Designer, 11/12/2026 12:15, decisione 4); quando la scelta
  // arriva, arrivano i pulsanti.
  const pulsanti = r => {
    const attive = dati.decisioniImporto === true;
    const presa = decisioneDi(r);
    const b = (pagamento, testo, classe) => `<button type="button" class="btn ${classe} sal-paga${presa === pagamento ? ' sal-paga-scelta' : ''}" data-pagamento="${pagamento}"${presa === pagamento ? ' aria-pressed="true"' : ''}>${presa === pagamento ? '<span aria-hidden="true">✓ </span>' : ''}${e(testo)}</button>`;
    const dich = importoDichiarato(r);
    const rif = importoRiferimento(r);
    return `<p class="sal-cosa-paghi">${e(TESTI_PAGINA.cosaPaghi)}</p>
      <div class="gruppo-pulsanti sal-azioni sal-pagamenti" role="group" aria-label="Cosa paghi per la riga ${r.n}">
        ${b('dichiarato', TESTI_IMPORTI.pagoDichiarato(euroImporto(dich ?? rif)), 'btn-secondario')}
        ${attive && haRiferimento(r) ? b('riferimento', TESTI_IMPORTI.pagoRiferimento(euroImporto(rif)), 'btn-secondario') : ''}
        ${attive ? b('rimandata', TESTI_IMPORTI.nonPago, 'btn-secondario sal-paga-no') : ''}</div>
      <label class="sal-sec" for="sal-nota-${r.n}">${e(TESTI_PAGINA.nota)}</label>
      <textarea class="sal-nota" id="sal-nota-${r.n}" maxlength="500"></textarea>`;
  };
  const dettaglio = (r, q) => {
    const v = r.validazione;
    const storico = r.storico && r.storico.length > 1 ? `<details class="sal-storico"><summary>${e(TESTI_PAGINA.storia(r.storico.length))}</summary><ul>${r.storico.map(s => `<li>${e(s.esito)}${s.pagamento && s.pagamento !== 'Dichiarato' ? ` (${e(s.pagamento.toLowerCase())})` : ''} · ${e(s.persona)}${s.mia ? ' (tu)' : ''} · ${e(a.dataOraIt(s.quando))}${s.nota ? ` · «${e(s.nota)}»` : ''}</li>`).join('')}</ul></details>` : '';
    let comandi = '';
    if (r.sospesa) comandi = `<p class="sal-sec" data-nel-registro>${e(TESTI_PAGINA.nelRegistro)}</p>`;
    else if (r.lavorazioneNonTrovata && !rigaDecisa(r)) comandi = `<p class="sal-sec" data-lavorazione-da-scegliere>${e(TESTI_PAGINA.lavorazioneDaScegliere)}</p>`;
    else if (decidibile(q)) comandi = pulsanti(r);
    else if (q.passo >= 3 && STATI_LAVORABILI.includes(q.c.stato)) comandi = `<p class="sal-sec" data-decisioni-ferme>${e(TESTI_PAGINA.ferme)}</p>`;
    return `<div class="sal-rt-dettaglio" id="sal-dettaglio-${r.n}">
      ${bloccoContributoRiga(r, dati.conteggio, hrefScheda)}
      ${r.voceDizionario ? `<div class="sal-sec">${e(r.voceDizionario)}</div>` : ''}
      <p class="sal-sec sal-meta-riga" data-meta-riga>Fase: ${r.fase ? e(r.fase) : '—'} · Attività: ${r.attivita ? e(r.attivita) : '—'} · Lavorazione: ${!r.lavorazione || r.lavorazione === 'N/D' ? '<span class="sal-sec">da confermare</span>' : e(r.lavorazione)} · ${r.posizione ? `Posizione: ${e(r.posizione)}` : 'Posizione non indicata'}</p>
      ${r.motivoEsito && esitoVisto(r) === 'Verde' ? `<p class="sal-sec" data-motivo-giro>${e(TESTI_PAGINA.motivoGiro)}: ${e(a.motivoInParole(r.motivoEsito))}</p>` : ''}
      ${confronti(r)}
      ${v ? `<div class="sal-validazione" data-validazione>${e(TESTI_PAGINA.ultimaDecisione)}: <b>${e(laTuaDecisione(r).testo)}</b> · ${e(v.persona)}${v.mia ? ' (tu)' : ''} · ${e(a.dataOraIt(v.quando))}${v.nota ? `<div>«${e(v.nota)}»</div>` : ''}</div>` : ''}
      ${storico}${comandi}</div>`;
  };
  const rigaHtml = (r, q) => {
    const aperta = stato.aperte.has(r.n);
    return `<article class="sal-rt-riga${aperta ? ' sal-rt-aperta' : ''}${rigaDaVerificare(r) ? ' sal-rt-da-verificare' : ''}" data-riga="${r.n}" data-esito="${e(r.esito)}" id="sal-riga-${r.n}">
      <button type="button" class="sal-rt-sommario" aria-expanded="${aperta}" aria-controls="sal-dettaglio-${r.n}" data-apri-riga="${r.n}">
        <span class="sal-rt-n">${pc ? r.n : `Riga ${r.n}`}</span>
        <span class="sal-rt-controllo">${pillolaControllo(r)}${pillolaContributo(r)}</span>
        <span class="sal-rt-voce">${voceHtml(r)}</span>
        <span class="sal-rt-importo sal-num">${e(a.euro(r.importoDichiarato))}</span>
        <span class="sal-rt-decisione">${decisioneHtml(r)}</span>
        <span class="sal-rt-freccia" aria-hidden="true">${aperta ? '▾' : '▸'}</span></button>
      ${aperta ? dettaglio(r, q) : ''}</article>`;
  };
  // Modulo rifatto: con le correzioni accese (la scheda porta `correzioni`, non null) le
  // righe sono una tabella che si corregge (correzioni.js), e l'importo è quello del server.
  const conCorrezioni = () => Boolean(dati && dati.correzioni);
  const totaleQui = () => (conCorrezioni() ? dati.daPagare : totaleDelSal(dati.righe));
  const righeHtml = q => {
    if (conCorrezioni()) {
      return tabellaCorrezioni(dati, {
        attiva: decidibile(q), aFerma: correggiAFerma(q) ? { riga: q.p.bozza3.riga, stato: q.p.bozza3.stato, dividi: Boolean(q.p.bozza3.dividi) } : null, quieta: q.passo === 3, euro: a.euro, dataOraIt: a.dataOraIt, decisa: rigaDecisa, salvata: stato.salvata,
      });
    }
    const righe = dati.righe;
    if (righe.length === 0) return `<section class="sal-scheda sal-pad" id="sal-righe"><p class="sal-sec">${e(TESTI_PAGINA.senzaRighe)}</p></section>`;
    const daVer = righe.filter(rigaDaVerificare);
    const resto = righe.filter(r => !rigaDaVerificare(r));
    const verdi = righe.filter(verdeDaValidare);
    const escluse = verdiEscluse(righe);
    const vaBene = decidibile(q) && verdi.length
      ? `<div class="sal-va-bene" id="sal-va-bene"><button type="button" class="btn btn-secondario" id="sal-tutte-verdi">${e(TESTI_PAGINA.vaBene(verdi.length, euroImporto(verdi.reduce((s, r) => s + (importoDichiarato(r) ?? importoRiferimento(r) ?? 0), 0))))}</button>
        ${escluse.length ? `<span class="sal-sec" id="sal-verdi-escluse">${e(TESTI_PAGINA.escluse(escluse))}</span>` : ''}</div>` : '';
    const filtro = (id, testo) => `<button type="button" class="btn btn-secondario sal-filtro-btn" data-filtro-righe="${id}" aria-pressed="${stato.filtro === id}">${stato.filtro === id ? '<span aria-hidden="true">✓ </span>' : ''}${e(testo)}</button>`;
    const vuoto = stato.filtro === 'verifica' && daVer.length === 0 ? `<p class="sal-pad sal-sec" id="sal-niente-da-verificare">${e(TESTI_PAGINA.nessunaDaVerificare)}</p>` : '';
    return `<section class="sal-scheda sal-righe-sezione" id="sal-righe" aria-labelledby="sal-righe-titolo">
      <div class="sal-df-testa"><h2 class="sal-blocco-titolo" id="sal-righe-titolo">${e(TESTI_PAGINA.righe)} <span class="sal-df-conta">· ${righe.length}</span></h2>
        <div class="gruppo-pulsanti sal-df-filtri" role="group" aria-label="Quali righe">${filtro('verifica', TESTI_PAGINA.soloDaVerificare(daVer.length))}${filtro('tutte', TESTI_PAGINA.tutte(righe.length))}</div></div>
      ${pc ? `<div class="sal-rt-testa" aria-hidden="true">${TESTI_PAGINA.colonne.map((t, i) => `<span${i === 3 ? ' class="sal-num"' : ''}>${e(t)}</span>`).join('')}<span></span></div>` : ''}
      <div class="sal-rt" id="sal-righe-elenco" data-filtro="${stato.filtro}">
        ${daVer.map(r => rigaHtml(r, q)).join('')}${vuoto}
        ${vaBene}
        ${stato.filtro === 'tutte' ? resto.map(r => rigaHtml(r, q)).join('') : ''}</div></section>`;
  };

  // --- La barra fissa ---------------------------------------------------------------------
  const barra = q => {
    if (q.p.dove !== 'dafare' || q.passo < 1 || q.passo > 3) return '';
    const { attive, nonDecise } = contaRighe(dati.righe, rigaDecisa, conCorrezioni());
    const mancano = nonDecise.map(r => r.n);
    let sinistra;
    let destra;
    if (q.passo === 1) {
      sinistra = `<b id="sal-barra-decise">${e(TESTI_PAGINA.decise(attive.length - mancano.length, attive.length))}</b>${mancano.length ? `<span class="sal-sec" id="sal-barra-mancano">${e(TESTI_PAGINA.mancano(mancano))}</span>` : ''}`;
      const prossima = registrato() && STATI_LAVORABILI.includes(q.c.stato) && mancano.length
        ? `<button type="button" class="btn btn-primario" id="sal-prossima">${e(TESTI_PAGINA.prossima)}</button>` : '';
      destra = `<span class="sal-sec">${e(TESTI_PAGINA.dopo)}</span>${prossima || (q.p.attesa ? `<span class="sal-df-attesa">${e(q.p.attesa)}</span>` : '')}`;
    } else if (q.passo === 2 && q.c.motivoBozza === 'nessuna_da_pagare') {
      sinistra = `<b id="sal-barra-decise">${e(TESTI_PAGINA.nessunaDaPagare)}</b><span class="sal-sec">${e(TESTI_PAGINA.nessunaDaPagareSpiega)}</span>`;
      destra = '';
    } else if (q.passo === 2) {
      const r = q.c.richiesta;
      const rifiutata = r && (r.stato === 'Rifiutata' || r.stato === 'Errore');
      sinistra = `<b id="sal-barra-decise">${e(TESTI_PAGINA.tutteDecise)}</b><span class="sal-sec">${e(rifiutata ? TESTI_PAGINA.bozzaNonPartita : TESTI_PAGINA.diM(attive.length))}</span>`;
      if (dati.supervisiona) {
        const b = dati.bozza || {};
        const motivo = !b.puoChiedere && b.motivo ? (MOTIVI_BOZZA[b.motivo] || b.motivo) : '';
        destra = `${motivo ? `<span class="sal-sec" id="sal-bozza-motivo">${e(maiuscola(motivo))}.</span>` : ''}<button type="button" class="btn btn-primario" id="sal-approva"${b.puoChiedere ? '' : ' disabled'}>${e(TESTI_PASSI.approva(euroPasso(totaleQui())))}</button>`;
      } else destra = `<span class="sal-df-attesa">${e(TESTI_PASSI.toccaChiSupervisiona)}</span>`;
    } else {
      const r = q.c.richiesta;
      sinistra = `<b id="sal-barra-decise">${e(TESTI_PAGINA.approvato)}</b>${r && r.richiesta ? `<span class="sal-sec">${e(TESTI_PAGINA.approvatoIl(a.dataOraIt(r.richiesta)))}</span>` : ''}`;
      // Bozza ferma o in coda (motivo del giro): a destra a chi tocca, o «In coda dal GG/MM alle hh:mm» (Designer, 19/12/2026 19:34, §3).
      destra = `<span class="sal-df-attesa" id="sal-barra-quando">${e(q.p.barra || (q.p.segnale ? TESTI_PAGINA.bozzaInPreparazione : q.p.attesa))}</span>`;
    }
    // Righe corrette: la bozza non va al giro di oggi (il server risponde bozza_da_script). La frase
    // prende il posto di «Approva» solo a righe tutte decise (Designer, 18/12/2026, punto 4).
    if (q.passo <= 2 && !mancano.length && conCorrezioni() && dati.righe.some(r => r.daPagare && r.daPagare.correzioni && r.daPagare.correzioni.length)) {
      destra = `<span class="sal-df-attesa" id="sal-bozza-da-script">${e(TESTI_CORREZIONI.bozzaDaScript)}</span>`;
    }
    return `<div class="sal-barra" id="sal-barra" role="region" aria-label="Il passo del SAL"><div class="sal-barra-sinistra">${sinistra}</div><div class="sal-barra-destra">${destra}</div></div>`;
  };

  // --- Il passo 4 e i blocchi di destra ---------------------------------------------------
  // Al telefono «Copia il percorso» non c'è in nessun riquadro (Designer,
  // 11/12/2026 16:00): resta il percorso intero con la frase del telefono.
  const bozzaCheParte = q => {
    if (q.passo !== 4) return '';
    const x = q.x;
    const percorso = (x && x.pdf) || '';
    return `<section class="sal-scheda" id="sal-bozza-che-parte" aria-labelledby="sal-bozza-che-parte-titolo">
      <div class="sal-df-testa"><h2 class="sal-blocco-titolo" id="sal-bozza-che-parte-titolo">${e(TESTI_PAGINA.bozzaCheParte)}${x && ok(x.numero) ? ` <span class="sal-df-conta">· ${numeroUnito(e(TESTI_PAGINA.bozzaCheParteSotto(x.numero)))}</span>` : ''}</h2></div>
      <div class="sal-pad">${percorso ? `${percorsoIntero(percorso)}${pc ? `<div class="gruppo-pulsanti sal-file" data-percorso="bozza-pdf">${bottoneCopia(percorso)}<span class="sal-sec sal-copia-esito" role="status"></span></div>` : ''}` : ''}
        <p class="sal-sec" id="sal-bozza-senza-anteprima">${e(!percorso ? TESTI_CENTRO.nonCreatoPasso3 : pc ? TESTI_PAGINA.bozzaSenzaAnteprima : TESTI_CENTRO.comeAprireTelefono)}</p>
        ${x ? '' : `<p class="sal-sec" id="sal-senza-emesso">${e(TESTI_PAGINA.senzaEmesso)}</p>`}</div></section>`;
  };
  // Il riquadro «Invio» solo al passo 4. Da partito (Designer, 11/12/2026
  // 12:15, punto G) la pagina dice «✓ Inviato il …» e la mail sta fra i
  // Documenti: «Invia di nuovo», secondario e con l'anteprima che chiede
  // conferma, resta nella scheda del SAL emesso (Storico › Emessi).
  const invioHtml = q => (q.x && q.x.invio && q.passo === 4
    ? `<section class="sal-scheda sal-pad" id="sal-invio" aria-live="polite" aria-label="${e(TESTI_PAGINA.invio)}"></section>` : '');

  const bloccoGiri = (sv, lavorabile) => {
    const giri = dati.girati.length
      ? `<ul class="sal-righe" style="list-style:none;margin:0;padding:0">${dati.girati.map(g => `<li class="sal-voce" style="min-height:56px"><span class="sal-corpo-voce">
        <span><b>${e(g.persona)}</b>${g.mio ? ' (tu)' : ''}</span><span class="sal-sec">girato da ${e(g.giratoDa || '—')} il ${e(a.dataOraIt(g.giratoIl))}</span>
        ${g.nota ? `<span class="sal-sec">«${e(g.nota)}»</span>` : ''}</span></li>`).join('')}</ul>`
      : `<p class="sal-sec" style="margin:0">${e(TESTI_PAGINA.nonGirato)}</p>`;
    return `<section class="sal-scheda sal-pad" id="sal-giri"><h3 class="sal-blocco-titolo">${e(TESTI_PAGINA.giratoA)}</h3>${giri}
      ${sv && lavorabile ? `<div id="sal-gira"><button type="button" class="btn btn-secondario" id="sal-apri-gira" style="width:auto;margin-top:12px">${e(TESTI_PAGINA.giraA)}</button></div>` : ''}</section>`;
  };
  // Il conteggio Sospeso (chi supervisiona): le scelte della riga «Da decidere:»
  // del resoconto diventano pulsanti; la scelta la applica il giro.
  const bloccoSospeso = () => {
    const s = dati.sospeso;
    const titolo = '<h3 class="sal-blocco-titolo">Cosa fare di questo conteggio</h3>';
    if (s.richiesta) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso">${titolo}
        <p class="sal-esito-testo" id="sal-decisione-inviata"><b>Decisione inviata: la applica il prossimo giro.</b>${s.richiesta.richiesta ? ` · il ${e(a.dataOraIt(s.richiesta.richiesta))}` : ''}</p></section>`;
    }
    if (!s.scelte.length) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso">${titolo}
        <p class="sal-sec" id="sal-sospeso-motivo">Il resoconto non propone scelte: decidi in chat con l'area SAL.</p></section>`;
    }
    if (!s.attiva) {
      return `<section class="sal-scheda sal-pad" id="sal-sospeso">${titolo}
        <ul class="sal-scelte-testo">${s.scelte.map(x => `<li>${e(maiuscola(x.testo))}</li>`).join('')}</ul>
        <p class="sal-sec" id="sal-sospeso-motivo">Per ora si decide in chat con l'area SAL.</p></section>`;
    }
    const spento = s.puoDecidere ? '' : ' disabled';
    return `<section class="sal-scheda sal-pad" id="sal-sospeso">${titolo}
      <div class="gruppo-pulsanti sal-scelte-sospeso" role="group" aria-label="Scelte per il conteggio">${s.scelte.map(x => `<button type="button" class="btn btn-secondario sal-decidi" data-scelta="${x.n}"${spento}>${e(maiuscola(x.testo))}</button>`).join('')}</div>
      <label class="sal-sec" for="sal-nota-decisione">Nota (facoltativa)</label>
      <textarea class="sal-nota" id="sal-nota-decisione" maxlength="500"${spento}></textarea></section>`;
  };
  // Fuori dal percorso: il motivo in testa (Sospeso o lavorazioni da scegliere).
  const sistemare = q => {
    if (q.p.dove !== 'sistemare') return '';
    const c = q.c;
    if (c.stato === 'Sospeso') {
      return `<section class="sal-scheda sal-pad" id="sal-da-sistemare-qui"><h3 class="sal-blocco-titolo">${e(TESTI_PAGINA.daSistemare)}</h3>
        ${c.motivoStato ? a.resoconto(c.motivoStato, Boolean(dati.supervisiona && dati.sospeso && dati.sospeso.scelte.length)) : ''}</section>
        ${dati.supervisiona && dati.sospeso ? bloccoSospeso() : ''}`;
    }
    return `<div class="avviso avviso-attenzione sal-avviso" role="status" id="sal-lavorazioni-da-scegliere"><span><span class="sal-avviso-segno" aria-hidden="true">▲</span> <b>${e(q.p.motivo)}</b> · ${e(q.p.attesa)}</span></div>`;
  };

  // La frase del giro al passo 3, dentro la fascia: il primo avviso, sotto «3 Bozza», prima di quelli della testata
  // (Designer, 19/12/2026 19:34, §4). Così com'è, senza titolo: comincia già con «Bozza ferma:» o «Bozza da rifare:».
  // In ambra se la bozza è ferma, in grigio se è solo in coda. Non si mostra col PDF né a conteggio Emesso (passoDi non la dà).
  const avvisoBozza = q => {
    const m = q.p.bozza3;
    if (!m || q.passo !== 3) return '';
    const ferma = bozzaFerma(m);
    // «Correggi la riga N» / «Ripristina la riga N»: il pulsante a destra della frase, secondario, mette in vista la riga (come `?riga=N`).
    const vai = correggiAFerma(q) && m.riga
      ? `<button type="button" class="btn btn-secondario" id="sal-bozza-vai-riga" data-vai-riga="${m.riga}">${e(m.stato === STATI_BOZZA.ripristina ? TESTI_PASSI.ripristinaRiga(m.riga) : TESTI_PASSI.correggiRiga(m.riga))}</button>` : '';
    return `<div class="avviso ${ferma ? 'avviso-attenzione' : 'avviso-info'} sal-avviso sal-avviso-bozza" role="status" id="sal-bozza-motivo-giro" data-bozza="${e(m.stato)}"><span><span class="sal-avviso-segno" aria-hidden="true">${ferma ? '▲' : '○'}</span> <b>${e(m.frase)}</b></span>${vai}</div>`;
  };

  const disegna = () => {
    const q = passoQui();
    const c = q.c;
    const sv = dati.supervisiona;
    const lavorabile = STATI_LAVORABILI.includes(c.stato);
    const periodo = c.periodoDa || c.periodoA ? `${a.dataIt(c.periodoDa) || '…'} – ${a.dataIt(c.periodoA) || '…'}` : '';
    const titolo = [e(fornitore(c)), commessaCollegata(c.commessa, 'storico'), ok(c.numero) ? `SAL n. ${c.numero}` : ''].filter(Boolean).join(' · ');
    const dove = q.p.dove === 'storico' ? TESTI_PAGINA.storico : TESTI_PAGINA.daFare;
    const sotto = [periodo ? TESTI_PAGINA.periodo(periodo) : '', c.arrivato ? TESTI_PAGINA.arrivato(a.dataIt(c.arrivato)) : '', q.p.dove === 'dafare' && q.p.tocca ? TESTI_PAGINA.tocca(q.p.tocca) : '']
      .filter(Boolean).join(' · ');
    // «Da pagare, con le decisioni di oggi» ai passi 1 e 2; dal passo 3 «Da
    // pagare» e, col PDF, «Importo del SAL» con ritenuta e da pagare del PDF.
    const fatto = q.passo >= 3;
    const conPdf = fatto && q.x && q.x.pdf && ok(q.x.importo);
    const totale = totaleQui();
    const etichetta = conPdf ? TESTI_PAGINA.importoDelSal : fatto ? TESTI_PAGINA.daPagareFatto : TESTI_PAGINA.daPagare;
    const sottoTotale = conPdf ? ritenutaEDaPagare(q.x, a.euro) : fatto ? TESTI_IMPORTI.riassunto(contaDecisioni(dati.righe)) : sotto;
    const partito = q.passo === 5 && q.x && q.x.invio ? `<p class="sal-esito-testo sal-inviato" id="sal-inviato"><span class="sal-invio-spunta" aria-hidden="true">✓</span> ${e(inviatoIl(q.x.invio.inviatoIl))}</p>` : '';
    const testa = `<section class="sal-scheda sal-pad sal-pagina-testa" aria-labelledby="sal-titolo">
      ${q.p.dove === 'sistemare' ? '' : fascia(q)}
      ${avvisoBozza(q)}
      ${avvisoTestata(c, dati.righe)}
      ${avvisoTestaContributo(dati.contributoMagazzino, dati.righe)}
      ${rigaChiedePaghi(dati.righe, totale, Boolean(confrontoTestata(c, dati.righe).dichiarato))}
      <div class="sal-totale-riga-pagina"><div class="sal-totale"><span class="sal-sec" id="sal-totale-nome">${e(etichetta)}</span>
        <b class="sal-totale-cifra" id="sal-da-pagare">${e(euroPasso(conPdf ? q.x.importo : totale))}</b></div>
        <span class="sal-sec sal-totale-sotto" id="sal-totale-sotto">${e(sottoTotale)}</span></div>
      ${partito}
      ${perUfficioSal(c, dati.righe)}</section>`;
    // Decisione 2 del Designer (11/12/2026 12:15): «Girato a» e «Gira a…» solo ai
    // passi 1 e 2; «Emesso: SAL n. …» solo da partito; «Righe nel registro» sempre.
    const destra = `${pc ? invioHtml(q) : ''}${pc ? colonnaPdf() : ''}
      ${bloccoDocumenti({
    c: dati.conteggio, x: q.x, pc, euro: a.euro, dataIt: a.dataIt, passo: q.passo, bozza3: q.p.bozza3,
  })}
      ${q.passo === 1 || q.passo === 2 ? bloccoGiri(sv, lavorabile) : ''}
      ${bloccoCollegati(dati, { conEmessi: q.p.dove === 'storico' })}`;
    el.querySelector('#sal-briciole').innerHTML = briciole(dove, q.p.dove === 'storico' ? `${ROTTA}/storico` : ROTTA, fornitore(c));
    // Un solo contenitore: da PC il titolo è un flex, e fra un pezzo e l'altro toglie gli spazi.
    el.querySelector('#sal-titolo').innerHTML = `<span>${numeroUnito(titolo)}</span>`;
    // Modulo rifatto, da PC: testata e tabella a tutta larghezza, poi i riquadri.
    const largo = conCorrezioni() && pc;
    // «Il nostro SAL» ha dieci colonne (Scala, Piano, Alloggio, Fase…): da PC sta
    // a tutta larghezza (scelta del Responsabile del 19/12/2026). Con le correzioni
    // accese sotto «Righe del SAL», come la tabella delle righe; spente (ritorno
    // indietro) sotto le due colonne. Sotto i 1024 px resta nella colonna unica.
    const nostro = `<details class="sal-scheda sal-nostro-blocco${pc ? ' sal-nostro-largo' : ''}" id="sal-nostro-blocco"><summary class="sal-blocco-titolo sal-pad">${e(TESTI_PAGINA.nostro)}</summary>
            <div class="sal-pad">${riepilogoPagamenti(dati.righe)}${nostroSal(dati.righe, c.commessa)}</div></details>`;
    // Sotto le tabelle a tutta larghezza i riquadri vanno a coppie, alla stessa altezza
    // (Designer, 19/12/2026 17:04, correzione 1): nell'ordine di oggi, «La bozza che parte»
    // e l'invio al passo 4, poi «Documenti del SAL» a sinistra e «Girato a» a destra.
    // Il lettore del PDF resta nascosto finché non si apre, e allora prende il suo posto.
    if (largo) {
      corpo.innerHTML = `
      ${stato.esito}
      ${sistemare(q)}${testa}<div class="sal-tc-largo">${righeHtml(q)}</div>${nostro}
      <div class="sal-riquadri-coppie" id="sal-riquadri-coppie">${bozzaCheParte(q)}${destra}</div>
      ${barra(q)}`;
      collega(q);
      return;
    }
    corpo.innerHTML = `
      ${stato.esito}
      <div class="sal-pagina-griglia${pc ? '' : ' sal-pagina-una'}">
        <div class="sal-pagina-sinistra">
          ${sistemare(q)}${testa}
          ${pc ? '' : invioHtml(q)}
          ${bozzaCheParte(q)}
          ${righeHtml(q)}
          ${pc ? '' : nostro}
          ${pc ? '' : destra}
        </div>
        ${pc ? `<div class="sal-pagina-destra">${destra}</div>` : ''}
      </div>
      ${pc ? nostro : ''}
      ${barra(q)}`;
    collega(q);
  };

  // --- I gesti ------------------------------------------------------------------------------
  const collega = q => {
    // «Correggi la riga N» di «Da fare» porta qui con `?riga=N`: la riga si mette in vista una volta sola.
    const rigaChiesta = chiesto('riga');
    if (rigaChiesta && /^[0-9]+$/.test(rigaChiesta) && !stato.rigaVista) {
      stato.rigaVista = true;
      const rr = corpo.querySelector(`[data-riga="${rigaChiesta}"]`);
      if (rr) { rr.classList.add('sal-riga-chiesta'); if (rr.scrollIntoView) rr.scrollIntoView({ block: 'center' }); }
    }
    const vaiRiga = corpo.querySelector('#sal-bozza-vai-riga');
    if (vaiRiga) {
      vaiRiga.addEventListener('click', () => {
        corpo.querySelectorAll('.sal-riga-chiesta').forEach(x => x.classList.remove('sal-riga-chiesta'));
        const rr = corpo.querySelector(`[data-riga="${vaiRiga.dataset.vaiRiga}"]`);
        if (!rr) return;
        rr.classList.add('sal-riga-chiesta');
        if (rr.scrollIntoView) rr.scrollIntoView({ block: 'center' });
        const campo = rr.querySelector('input.sal-cella'); if (campo && campo.focus) campo.focus({ preventScroll: true });
      });
    }
    collegaCopia(corpo);
    collegaApriPdf(corpo);
    if (conCorrezioni()) {
      collegaCorrezioni(corpo, dati, {
        decisa: rigaDecisa,
        // «Va bene»: la decisione di oggi, col pagamento che tiene l'importo mostrato.
        valida: async righe => {
          let fatte = 0;
          try {
            for (const r of righe) {
              const pagamento = pagamentoVisto(r, dati.decisioniImporto === true);
              const tentativo = `valida|${r.chiave}|${pagamento}|`;
              try {
                await chiama('valida', {
                  chiave: r.chiave, pagamento, nota: '', idEvento: a.idPer(tentativo),
                });
                a.risposto(tentativo);
              } catch (err) { a.risposto(tentativo, err); throw err; }
              fatte += 1;
            }
            esito(TESTI_CORREZIONI.salvato);
          } catch (err) {
            esito(`${fatte ? `${fatte} su ${righe.length}: ` : ''}${fraseDi(err)}`, true);
          }
          a.invalidaConta();
          carica();
        },
        avvisa: (testo, errore) => { esito(testo, errore); disegna(); },
        manda: async (tipo, k, valori) => {
          // `tipo` può essere un elenco (una riga già divisa: «ripristina» e poi «dividi»); i valori vanno all'ultimo, gli altri non ne hanno.
          const tipi = Array.isArray(tipo) ? tipo : [tipo];
          try {
            for (const [i, t] of tipi.entries()) {
              const v = i === tipi.length - 1 ? valori : {};
              const tentativo = `correggi|${k}|${t}|${JSON.stringify(v)}`;
              try {
                await chiama('correggi', {
                  chiave: k, tipo: t, valori: v, idEvento: a.idPer(tentativo),
                });
                a.risposto(tentativo);
              } catch (err) { a.risposto(tentativo, err); throw err; }
            }
            if (passoQui().passo !== 3) esito(TESTI_CORREZIONI.salvato);
            stato.salvata = k;
          } catch (err) {
            stato.salvata = '';
            esito(fraseDi(err), true);
          }
          a.invalidaConta();
          carica();
        },
      });
    }
    const riprovaContributo = corpo.querySelector('.sal-riprova-contributo');
    if (riprovaContributo) riprovaContributo.addEventListener('click', () => { riprovaContributo.disabled = true; carica(); });
    corpo.querySelectorAll('[data-filtro-righe]').forEach(b => b.addEventListener('click', () => {
      stato.filtro = b.dataset.filtroRighe;
      disegna();
    }));
    // Una riga si apre e si chiude toccando il suo sommario.
    corpo.querySelectorAll('[data-apri-riga]').forEach(b => b.addEventListener('click', () => {
      const n = Number(b.dataset.apriRiga);
      if (stato.aperte.has(n)) stato.aperte.delete(n); else stato.aperte.add(n);
      disegna();
      const r = corpo.querySelector(`[data-apri-riga="${n}"]`);
      if (r) r.focus({ preventScroll: true });
    }));
    // Le tre decisioni della riga.
    corpo.querySelectorAll('.sal-rt-riga').forEach(art => {
      const n = Number(art.dataset.riga);
      const riga = dati.righe.find(r => r.n === n);
      art.querySelectorAll('.sal-paga').forEach(b => b.addEventListener('click', async () => {
        if (art.dataset.invio || b.disabled) return; // un secondo tocco non manda niente
        art.dataset.invio = '1';
        const pagamento = b.dataset.pagamento;
        const t = art.querySelector('textarea');
        const nota = t ? t.value.trim() : '';
        art.querySelectorAll('.sal-rt-dettaglio button, .sal-rt-dettaglio textarea').forEach(x => { x.disabled = true; });
        b.setAttribute('aria-busy', 'true');
        const parola = TESTI_PAGINA.paroleDecisione[pagamento];
        try {
          const tentativo = `valida|${riga.chiave}|${pagamento}|${nota}`;
          let risposta;
          try {
            risposta = await chiama('valida', {
              chiave: riga.chiave, pagamento, nota, idEvento: a.idPer(tentativo),
            });
            a.risposto(tentativo);
          } catch (err) { a.risposto(tentativo, err); throw err; }
          esito(risposta && risposta.gia ? TESTI_PAGINA.giaDecisa(n, parola) : TESTI_PAGINA.decisa(n, parola));
          stato.aperte.delete(n);
        } catch (err) {
          esito(`Riga ${n}: ${fraseDi(err)}`, true);
        }
        a.invalidaConta();
        carica(n);
      }));
    });
    // «Va bene per le N righe che tornano» = «Pago il dichiarato» per quelle righe.
    const tutte = corpo.querySelector('#sal-tutte-verdi');
    if (tutte) tutte.addEventListener('click', async () => {
      if (tutte.disabled) return;
      tutte.disabled = true;
      tutte.setAttribute('aria-busy', 'true');
      const verdi = dati.righe.filter(verdeDaValidare);
      try {
        let scritte = 0;
        for (let i = 0; i < verdi.length; i += BLOCCO_VERDI) {
          const blocco = verdi.slice(i, i + BLOCCO_VERDI);
          const eventi = blocco.map(x => ({ chiaveRiga: x.chiave, idEvento: a.idPer(`verdi|${x.chiave}`) }));
          let parte;
          try {
            parte = await chiama('valida-verdi', { chiave, eventi });
          } catch (err) { blocco.forEach(x => a.risposto(`verdi|${x.chiave}`, err)); throw err; }
          blocco.forEach(x => a.risposto(`verdi|${x.chiave}`));
          scritte += parte.scritte || 0;
        }
        esito(TESTI_PAGINA.vaBeneFatte(scritte));
      } catch (err) {
        esito(fraseDi(err), true);
      }
      a.invalidaConta();
      carica();
    });
    // «Prossima riga da decidere ›»: prima le da verificare, poi le altre.
    const prossima = corpo.querySelector('#sal-prossima');
    if (prossima) prossima.addEventListener('click', () => {
      const base = conCorrezioni() ? righeInTabella(dati.righe) : dati.righe;
      const fatta = x => (conCorrezioni() ? rigaFatta(x, rigaDecisa) : rigaDecisa(x)); // come contaRighe
      const ordine = [...base.filter(rigaDaVerificare), ...base.filter(r => !rigaDaVerificare(r))];
      const r = ordine.find(x => !x.sospesa && !fatta(x) && !x.lavorazioneNonTrovata && !stato.aperte.has(x.n))
        || ordine.find(x => !x.sospesa && !fatta(x) && !x.lavorazioneNonTrovata);
      if (!r) return;
      if (!rigaDaVerificare(r)) stato.filtro = 'tutte';
      stato.aperte.add(r.n);
      disegna();
      const art = corpo.querySelector(`[data-riga="${r.n}"]`);
      if (art) {
        art.scrollIntoView({ block: 'center' });
        const primo = art.querySelector('.sal-paga:not([disabled])');
        if (primo) primo.focus({ preventScroll: true });
      }
    });
    // «Approva · N €»: la bozza la prepara il generatore del SAL (evento `bozza` nel database), o il giro (richiesta PreparaBozza) a correzioni spente.
    const approva = corpo.querySelector('#sal-approva');
    if (approva) approva.addEventListener('click', async () => {
      if (approva.disabled) return;
      approva.disabled = true;
      approva.setAttribute('aria-busy', 'true');
      try {
        const r = await chiama('bozza', { chiave });
        esito(r.gia ? TESTI_PAGINA.giaApprovato : TESTI_PAGINA.approvatoEsito(quandoBozza(Date.now())));
      } catch (err) {
        if (err && err.caso === 'bozza_da_script') {
          esito(TESTI_PAGINA.approvatoGeneratore);
          // La conferma resta 3 secondi: poi il cambio di passo parla da solo.
          setTimeout(() => { stato.esito = ''; const x = corpo.querySelector('#sal-esito'); if (x) x.remove(); }, 3000);
        } else esito(fraseDi(err), true);
      }
      a.invalidaConta();
      carica();
    });
    const apri = corpo.querySelector('#sal-apri-gira');
    if (apri) apri.addEventListener('click', () => apriGira());
    // La scelta per il Sospeso: una sola richiesta aperta; i pulsanti si spengono al tocco.
    corpo.querySelectorAll('.sal-decidi').forEach(b => b.addEventListener('click', async () => {
      const blocco = corpo.querySelector('#sal-sospeso');
      if (blocco.dataset.invio) return;
      blocco.dataset.invio = '1';
      const nota = (corpo.querySelector('#sal-nota-decisione') || {}).value || '';
      blocco.querySelectorAll('button, textarea').forEach(x => { x.disabled = true; });
      b.setAttribute('aria-busy', 'true');
      try {
        const r = await chiama('decidi', { chiave, scelta: Number(b.dataset.scelta), nota: nota.trim() });
        esito(r.gia ? 'C\'era già una decisione inviata per questo conteggio: la applica il prossimo giro.' : 'Decisione inviata: la applica il prossimo giro.');
      } catch (err) {
        esito(fraseDi(err), true);
      }
      a.invalidaConta();
      carica();
    }));
    // Il riquadro «Invio» al passo 4 (invio.js), con «Annulla» per 5 secondi.
    const invio = corpo.querySelector('#sal-invio');
    if (invio && q.x) {
      bloccoInvio(invio, q.x, {
        passo4: true,
        motivo: q.c.motivoStato,
        numeroConteggio: q.c.numero,
        apri: chiesto('manda') === '1',
        ridisegna: () => { a.invalidaConta(); carica(); },
        copia: { html: q.x.pdf ? `<div class="gruppo-pulsanti sal-file" data-percorso="pdf-invio">${bottoneCopia(q.x.pdf)}<span class="sal-sec sal-copia-esito" role="status"></span></div>` : '', collega: collegaCopia },
      });
    }
  };

  // «Gira a…» (§3.4): le persone col SAL acceso, una o più; nota facoltativa.
  const apriGira = async () => {
    const posto = corpo.querySelector('#sal-gira');
    posto.innerHTML = '<p class="sal-attesa">Sto leggendo le persone…</p>';
    let persone;
    try {
      persone = (await chiama('persone')).persone;
    } catch (err) {
      posto.innerHTML = a.avvisoErrore(err, false);
      return;
    }
    const gia = new Set(dati.girati.map(g => g.idPersona));
    const libere = persone.filter(p => !gia.has(p.id));
    if (libere.length === 0) {
      posto.innerHTML = '<p class="sal-sec">Nessun\'altra persona ha il SAL acceso.</p>';
      return;
    }
    posto.innerHTML = `<fieldset style="border:0;padding:0;margin:12px 0 0"><legend class="sal-sec">A chi lo giri</legend>
      <div class="sal-gira-persone">${libere.map(p => `<label><input type="checkbox" value="${e(p.id)}" data-firma="${e(p.firma)}"> ${e(p.firma)}</label>`).join('')}</div></fieldset>
      <label class="sal-sec" for="sal-nota-gira">Nota (facoltativa)</label><textarea class="sal-nota" id="sal-nota-gira" maxlength="500"></textarea>
      <div class="sal-comandi"><button type="button" class="btn btn-primario" id="sal-gira-conferma">Gira</button><button type="button" class="btn btn-secondario" id="sal-gira-annulla">Annulla</button></div>`;
    posto.querySelector('#sal-gira-annulla').addEventListener('click', () => disegna());
    posto.querySelector('#sal-gira-conferma').addEventListener('click', async () => {
      const scelte = [...posto.querySelectorAll('input:checked')];
      if (scelte.length === 0) return;
      const nota = posto.querySelector('#sal-nota-gira').value.trim();
      posto.querySelectorAll('button, input, textarea').forEach(x => { x.disabled = true; });
      const fatti = []; const errori = [];
      for (const s of scelte) {
        try {
          const tentativo = `gira|${chiave}|${s.value}`;
          try {
            await chiama('gira', {
              chiave, persona: s.value, nota, idEvento: a.idPer(tentativo),
            });
            a.risposto(tentativo);
          } catch (err) { a.risposto(tentativo, err); throw err; }
          fatti.push(s.dataset.firma);
        } catch (err) {
          errori.push(`${s.dataset.firma}: ${fraseDi(err)}`);
        }
      }
      if (errori.length) esito([fatti.length ? `Girato a ${fatti.join(', ')}.` : '', ...errori].filter(Boolean).join(' '), true);
      else esito(`Girato a ${fatti.join(', ')}.`);
      a.invalidaConta();
      carica();
    });
  };

  // Dopo l'invio la pagina si aggiorna da sola (Designer, 19/12/2026, n. 62): al passo 4 con la mail
  // programmata («Parte entro un quarto d'ora») si rilegge lo stato ogni 30 secondi e quando la pagina
  // torna in primo piano; quando il giro ha preso l'invio, al posto della frase c'è «✓ Inviato il …».
  const aspettaInvio = () => {
    if (!dati) return false;
    const q = passoQui();
    return q.passo === 4 && Boolean(q.p.invio) && q.p.invio.caso === 'aperta';
  };
  const rileggi = () => { if (ancora() && !document.hidden && aspettaInvio()) carica(); };
  const giro = setInterval(() => { if (!ancora()) clearInterval(giro); else rileggi(); }, SECONDI_RILETTURA * 1000);
  const tornato = () => { if (!ancora()) document.removeEventListener('visibilitychange', tornato); else rileggi(); };
  document.addEventListener('visibilitychange', tornato);

  carica();
}