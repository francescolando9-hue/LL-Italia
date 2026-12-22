// Gli aiuti della pagina del SAL (dalla 0.64.1 «Riepilogo», la prima pagina
// del modulo da PC; dalla 0.65.1, seconda parte, la prima pagina è «Da fare»,
// dafare.js, e la pagina del SAL è pagina.js).
//
// Qui restano:
//   - «Documenti del SAL n. …» (dalla 0.65.0; DESIGN.md, «SAL da PC», e dalla
//     0.65.1 «percorso unico»): PDF del SAL, conteggio del fornitore, il nostro
//     SAL e la mail d'invio, ogni file col percorso intero e «Copia il
//     percorso»; «Apri il PDF» solo per il PDF mandato al fornitore (scelta di
//     Francesco dell'11/12/2026: niente copie su SharePoint, niente «Apri in
//     Excel»); un file che non c'è ancora dice «Non ancora creato: nasce al
//     passo 3»;
//   - le cifre del certificato, fase › attività › lavorazione di una riga, la
//     data dal nome di un file, i SAL da inviare e l'ora dell'ultimo giro.
import { scappaHtml } from '../../core/impostazioni.js';
import { etichettaCantiere } from '../../core/cantieri.js';
import { giorniDa } from '../../core/home.js';
import {
  TESTI, bottoneApriPdf, bottoneApriServer, bottoneCopia, percorsoIntero,
} from './registri.js';
import { daInviare } from './invio.js';
import { motivoSospeso, MOTIVO_IGNOTO } from './passi.js';
import { bozzaFerma } from './motivobozza.js';

const e = scappaHtml;

// I motivi dei Sospeso stanno in passi.js (li usano «Da fare» e la pagina).
export { motivoSospeso };

export const TESTI_CENTRO = {
  // «Documenti» dalla 0.65.0 (DESIGN.md, «SAL da PC»): tre righe fisse e la
  // mail quando c'è. Le parole restano quelle di prima (consegna 0.65.1,
  // seconda parte), raccolte qui.
  documenti: 'Documenti',
  documentiDel: 'Documenti del',
  pdf: 'SAL in PDF',
  bozza: 'Il nostro SAL',
  conteggio: 'Conteggio del fornitore',
  nonCreato: 'Non ancora creato',
  // Dalla 0.65.1 (seconda parte): il PDF e il nostro SAL nascono al passo 3.
  nonCreatoPasso3: 'Non ancora creato: nasce al passo 3',
  // Al passo 3, finché il PDF non c'è (Designer, 19/12/2026 18:16, punto A): la fascia dice già «3 Bozza».
  inPreparazione: 'In preparazione',
  // Con un motivo del giro (motivobozza.js): a bozza ferma «Bozza ferma», da rifare e in coda «In coda» (Designer, 19/12/2026 19:34, §3).
  bozzaFerma: 'Bozza ferma',
  inCoda: 'In coda',
  creatoIl: d => `creato il ${d}`,
  mail: d => `Mail al fornitore · inviata il ${d}`,
  // Le frasi del master (DESIGN.md, «percorso unico, dalla 0.65.1»), uguali
  // per PDF ed Excel: da PC e al telefono.
  comeAprirePdf: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  comeAprireExcel: 'Non si apre da qui: copia il percorso e incollalo in Esplora file.',
  comeAprireTelefono: 'Dal telefono questo file non si apre: aprilo dal PC.',
  // Il PDF mandato al fornitore si apre dentro l'app («Apri il PDF»).
  pdfInviato: TESTI.pdfInviato,
  // Il certificato sta dentro il PDF del SAL (area SAL, 10/12/2026).
  certificato: 'Contiene il certificato di pagamento',
  // Fase, attività e lavorazione assegnate dal giro (punto 1 della revisione del 10/12).
  faseAttivita: 'Fase · attività · lavorazione',
  motivoIgnoto: MOTIVO_IGNOTO,
};

// «N/D» e «—» sono campi vuoti scritti dal giro: a video non vanno.
export const pieno = v => (typeof v === 'string' && !/^(n\/?d|—|-)?$/i.test(v.trim()) ? v.trim() : '');
const fornitore = c => c.fornitore || 'Fornitore non indicato';
export const cantiereDi = c => (c ? etichettaCantiere(c) || c : 'Cantiere non indicato');

// Le cifre nell'ordine in cui si calcolano (Designer, 10/12/2026): importo del
// SAL, ritenuta, da pagare (Credito). Un numero vuoto non si scrive, mai uno
// zero al suo posto (SAL non nati dal modello; area SAL, 10/12).
const numero = v => typeof v === 'number' && Number.isFinite(v);
// Ogni voce resta intera (spazi che non vanno a capo): si va a capo solo al «·».
const cifre = voci => voci.filter(Boolean).map(t => t.replace(/ /g, ' ')).join(' · ');
const vociDopoImporto = (x, euro) => [numero(x.ritenuta) ? `ritenuta ${euro(x.ritenuta)}` : '', numero(x.credito) ? `da pagare ${euro(x.credito)}` : ''];
export function numeriCertificato(x, euro) {
  return cifre([numero(x.importo) ? `importo del SAL ${euro(x.importo)}` : '', ...vociDopoImporto(x, euro)]);
}
// «ritenuta 19,70 € · da pagare 374,30 €»: sotto «Importo del SAL» nella testa
// della pagina, dal passo 3 col PDF (Designer, 11/12/2026 12:15, punto B), gli
// stessi numeri del certificato.
export const ritenutaEDaPagare = (x, euro) => cifre(vociDopoImporto(x, euro));
// «Cantiere › Magazzino › Contributo magazzino»: fase, attività e, se c'è,
// lavorazione, come le scrive il giro (punto 1, 10/12/2026). Vuoto se il giro
// non ha assegnato niente.
export function faseAttivitaDi(r) {
  const parti = [pieno(r.fase), pieno(r.attivita), pieno(r.lavorazione)];
  if (!parti[0] && !parti[1]) return parti[2];
  return parti.map((x, i) => (x || (i < 2 ? '—' : ''))).filter(Boolean).join(' › ');
}
// «08/12/2026» dalle prime otto cifre del nome del file (AAAAMMGG…), se ci sono.
export function dataDalNome(percorso) {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(String(percorso || '').replace(/^.*[\\/]/, ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

// I SAL da inviare: emessi, col PDF, e la mail né partita né programmata
// (`daInviare`). Senza l'invio attivo o con la posta inviata che non si legge
// nessuno, come nello Storico › Emessi.
export function prontiDaInviare(emessi) {
  if (!emessi || !emessi.invioAttivo || (emessi.posta && emessi.posta.letta === false)) return [];
  return (emessi.sal || []).filter(daInviare);
}

// I SAL raggruppati per cantiere nell'ordine in cui arrivano.
export function emessiPerCantiere(sal, quanti = Infinity) {
  const gruppi = new Map();
  for (const x of (sal || []).slice(0, quanti)) {
    const k = x.commessa || '';
    if (!gruppi.has(k)) gruppi.set(k, []);
    gruppi.get(k).push(x);
  }
  return [...gruppi];
}

// «oggi alle 07:42», «ieri alle 19:58», altrimenti «il 09/12/2026 alle 19:58».
export function quandoGiro(iso, dataOraIt, ora = new Date()) {
  if (!Number.isFinite(Date.parse(iso))) return '';
  const g = giorniDa(iso, ora);
  const testo = dataOraIt(iso);
  const alle = testo.split(' alle ')[1] || '';
  if (g === 0) return `oggi alle ${alle}`;
  if (g === 1) return `ieri alle ${alle}`;
  return `il ${testo}`;
}

/**
 * «Documenti del SAL n. 19 · fornitore · cantiere» (punto 5 della revisione
 * del 10/12, forma del Designer), in ogni pagina del SAL. Tre righe sempre, in
 * quest'ordine, e la mail quando il SAL è partito.
 * `c`: il conteggio; `x`: il SAL emesso (o null); `pc`: da PC; `euro`, `dataIt`.
 * «Apri il PDF» solo col PDF mandato (`x.pdfInviato`); da PC accanto «Copia il
 * percorso», secondario; al telefono no. Gli altri file: percorso intero e
 * «Copia il percorso».
 */
export function bloccoDocumenti({
  c, x = null, pc = true, euro, dataIt, passo = 0, bozza3 = null, sportello = [],
}) {
  const parolaPasso3 = !bozza3 ? TESTI_CENTRO.inPreparazione : bozzaFerma(bozza3) ? TESTI_CENTRO.bozzaFerma : TESTI_CENTRO.inCoda;
  const mancaPasso3 = passo === 3 ? parolaPasso3 : TESTI_CENTRO.nonCreatoPasso3;
  const titoloSal = `${c.numero ? `SAL n. ${c.numero}` : 'SAL'}`;
  const doc = ({
    id, icona, titolo, percorso, data, sotto = [], comeAprire = '', apriPdf = '', server = '', manca = TESTI_CENTRO.nonCreato,
  }) => {
    const esiste = Boolean(percorso || apriPdf);
    // «Apri dal server»: solo se il server lo concede (`sportello`) e c'è il file.
    const dalServer = server && percorso ? bottoneApriServer(server, c.chiave) : '';
    const righe = [esiste ? (data ? TESTI_CENTRO.creatoIl(data) : '') : manca, ...(esiste ? sotto : [])].filter(Boolean);
    // Al telefono «Copia il percorso» non c'è mai (Designer, 11/12/2026 14:12,
    // correzione 1): resta il percorso a tutta larghezza con la frase per il PC.
    const copia = percorso && pc ? bottoneCopia(percorso) : '';
    const comandi = esiste && (apriPdf || dalServer || copia) ? `<div class="gruppo-pulsanti sal-file" data-percorso="doc-${id}">
        ${apriPdf ? bottoneApriPdf(apriPdf, `${titoloSal} · ${fornitore(c)}`) : ''}${dalServer}${copia}
        <span class="sal-sec sal-copia-esito" role="status"></span>${apriPdf || dalServer ? '<span class="sal-sec sal-pdf-esito" role="status"></span>' : ''}</div>` : '';
    // Con «Apri dal server» il file si apre da qui: le frasi che mandano al PC non ci sono.
    const come = apriPdf ? TESTI_CENTRO.pdfInviato : percorso && !dalServer ? (pc ? comeAprire : TESTI_CENTRO.comeAprireTelefono) : '';
    return `<div class="sal-documento${esiste ? '' : ' sal-documento-manca'}" data-documento="${id}">
      <span class="sal-doc-icona" aria-hidden="true">${icona}</span>
      <span class="sal-corpo-voce"><span class="sal-tit">${e(titolo)}</span>${righe.map(t => `<span class="sal-sec">${e(t)}</span>`).join('')}
        ${percorso ? percorsoIntero(percorso) : ''}
        ${come ? `<span class="sal-sec sal-come-aprire">${e(come)}</span>` : ''}</span>
      ${comandi}</div>`;
  };
  const titolo = [`${TESTI_CENTRO.documentiDel} ${titoloSal}`, fornitore(c), c.commessa || ''].filter(Boolean).join(' · ');
  const inviato = x && x.invio && Number.isFinite(Date.parse(x.invio.inviatoIl)) ? x.invio.inviatoIl : '';
  // Al telefono «Documenti del SAL» è chiuso, in fondo (Designer, 19/12/2026, n. 80): serve a chi controlla, da PC.
  const apri = pc ? 'section' : 'details';
  const intesta = pc ? 'h2' : 'summary';
  return `<${apri} class="sal-scheda" id="sal-documenti"${pc ? ' aria-labelledby="sal-documenti-titolo"' : ''}>
    <${intesta} class="sal-blocco-titolo sal-pad-testa" id="sal-documenti-titolo">${e(titolo)}</${intesta}>
    ${doc({
    id: 'pdf', icona: '📄', titolo: TESTI_CENTRO.pdf, percorso: x ? x.pdf : '', data: x && x.emessoIl ? dataIt(x.emessoIl) : '',
    sotto: x ? [TESTI_CENTRO.certificato, numeriCertificato(x, euro)] : [], comeAprire: TESTI_CENTRO.comeAprirePdf,
    apriPdf: x && x.pdfInviato === true ? x.id : '', server: sportello.includes('pdf') && x ? 'pdf' : '', manca: mancaPasso3,
  })}
    ${doc({
    id: 'conteggio', icona: '📊', titolo: TESTI_CENTRO.conteggio, percorso: c.file, data: c.arrivato ? dataIt(c.arrivato) : dataDalNome(c.file),
    comeAprire: TESTI_CENTRO.comeAprireExcel, server: sportello.includes('conteggio') ? 'conteggio' : '',
  })}
    ${doc({
    id: 'bozza', icona: '📊', titolo: TESTI_CENTRO.bozza, percorso: c.bozza, data: dataDalNome(c.bozza),
    comeAprire: TESTI_CENTRO.comeAprireExcel, server: sportello.includes('bozza') ? 'bozza' : '', manca: mancaPasso3,
  })}
    ${inviato ? `<div class="sal-documento" data-documento="mail"><span class="sal-doc-icona" aria-hidden="true">✉️</span>
      <span class="sal-corpo-voce"><span class="sal-tit">${e(TESTI_CENTRO.mail(dataIt(inviato)))}</span></span></div>` : ''}</${apri}>`;
}

// Per chi chiama ancora `cantiere` da qui.
export { cantiereDi as cantiere };
