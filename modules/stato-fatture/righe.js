// Le righe della fattura nella scheda della validazione (dalla 0.61.0).
//
// Francesco, 08/12/2026: «una colorazione delle righe verde gialla e rossa che
// mi indica quali righe secondo il controllo fatture di claude code vanno bene e
// quali invece sono da ricontrollare e perché», «il listino prezzi collegato a
// quella fattura», «il riferimento contrattuale se presente».
// Grafica: Designer, 08/12/2026 20:52 (ritorno «Revisione3ERighe0610»).
//
// I dati arrivano dalla funzione (azione `scheda`, campo `righe`), che li legge
// da EsitiRigheFatture, scritta dal giro delle Fatture: qui si mostrano e basta.
// Ogni riga ha al massimo quattro righe di testo:
//   1. il segno (16 px, nel colore del filo), la descrizione, il totale;
//   2. «12 mc × 100,00 €»;
//   3. il riferimento in una riga: «Listino 100,00 €/mc · 01/03/2026» (con lo
//      scarto « · +20 %» nelle gialle e nelle rosse), oppure il documento
//      («Contratto 14/2026, art. 3 · 1.650,00 €»). «Concordato» non si scrive;
//   4. il motivo, solo nelle gialle e nelle rosse.
// Le parole non sono quelle della validazione: in regola, da guardare, da
// ricontrollare, non controllata. Ordine della fattura; oltre 8 righe quelle in
// regola si richiudono in «+ N in regola». Le voci del SAL sotto, con «Apri il
// SAL» (pagina nuova nella 0.61.0). Al telefono la scheda è chiusa.

export const RICHIUDI_OLTRE = 8;
const COLORE = {
  Rosso: { classe: 'sf-r-rosso', segno: '✕', parola: 'da ricontrollare' },
  Giallo: { classe: 'sf-r-giallo', segno: '!', parola: 'da guardare' },
  Verde: { classe: 'sf-r-verde', segno: '✓', parola: 'in regola' },
  '': { classe: 'sf-r-grigio', segno: '–', parola: 'non controllata' },
};
const colore = r => COLORE[r.colore] || COLORE[''];
// I segni disegnati in un quadrato di 16 px col tratto da 2 (Designer, 08/12
// 21:05): un «!» come carattere era troppo sottile.
const TRATTI = {
  '✓': '<path d="M3 8.5 6.5 12 13 4.5"/>',
  '!': '<path d="M8 2.5v7"/><path d="M8 12.6v.9"/>',
  '✕': '<path d="M3.5 3.5 12.5 12.5M12.5 3.5 3.5 12.5"/>',
  '–': '<path d="M3.5 8h9"/>',
};
const disegno = (segno, classe = 'sf-r-segno') => `<svg class="${classe}" data-segno="${segno}" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TRATTI[segno]}</svg>`;
// Dentro una voce del riassunto lo spazio non si spezza: si va a capo solo fra
// una voce e l'altra.
// La freccia della testa al telefono: chevron da 20 col tratto da 2 (Designer, 08/12 21:20).
const freccia = (segno, classe, tratto) => `<svg class="sf-r-giu ${classe}" data-segno="${segno}" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${tratto}"/></svg>`;
const CHEVRON = freccia('▾', 'sf-r-giu-chiusa', 'M5 7.5l5 5 5-5') + freccia('▴', 'sf-r-giu-aperta', 'M5 12.5l5-5 5 5');
const intera = t => String(t).replace(/ /g, ' ');
export const FRASE_RIGHE_GUASTE = 'Le righe controllate non si possono leggere adesso.';
// SharePoint ha risposto «troppe richieste» anche dopo l'attesa (dalla 0.61.0):
// niente righe a metà, e si dice che basta riprovare più tardi.
export const FRASE_RIGHE_OCCUPATE = 'Le righe controllate non si possono leggere adesso: riapri la fattura fra qualche minuto.';
export const FRASE_RIGHE_VUOTE = 'Il controllo non ha ancora guardato le righe di questa fattura.';

// `FontePrezzo` come la scrive il giro (schema di Fatture, 08/12/2026 21:25) e
// la parola che dice da dove viene il prezzo. «Concordato» non si scrive: col
// documento si scrive il documento («Contratto 14/2026, art. 3»), senza si
// scrive «Listino» (Designer, 08/12 20:52).
// La data si scrive solo dove il prezzo ne ha una sua (listino, contratto,
// preventivo); la mediana dei 12 mesi è «Prezzo abituale … · ultimi 12 mesi»
// (Designer, 08/12 21:05, da portare a Francesco).
export const PAROLA_FONTE = {
  Concordato: 'Listino',
  Mediana12Mesi: 'Prezzo abituale',
  FatturePrecedenti: 'Fatture precedenti',
  PeriodoPrecedente: 'Periodo precedente',
  CreditoSal: 'Credito SAL',
};
const NUMERO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 3 });
const PERCENTO = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1, signDisplay: 'exceptZero' });

// «3 righe · 1 da ricontrollare · 1 da guardare · 1 in regola»; le voci a zero
// non si scrivono; tutte verdi: «8 righe · tutte in regola».
export function riassunto(righe) {
  const n = righe.length;
  const conta = k => righe.filter(r => (COLORE[r.colore] ? r.colore : '') === k).length;
  const quante = intera(`${n} ${n === 1 ? 'riga' : 'righe'}`);
  if (n > 0 && conta('Verde') === n) return `${quante} · ${intera(n === 1 ? 'in regola' : 'tutte in regola')}`;
  const voci = ['Rosso', 'Giallo', 'Verde', ''].map(k => [conta(k), COLORE[k].parola]).filter(([v]) => v > 0).map(([v, p]) => intera(`${v} ${p}`));
  return [quante, ...voci].join(' · ');
}

// Al telefono, nella testa chiusa: la voce che conta di più.
export function riassuntoCorto(righe) {
  for (const k of ['Rosso', 'Giallo']) {
    const v = righe.filter(r => r.colore === k).length;
    if (v) return `${v} ${COLORE[k].parola}`;
  }
  if (righe.length && righe.every(r => r.colore === 'Verde')) return 'tutte in regola';
  const grigie = righe.filter(r => !COLORE[r.colore] || !r.colore).length;
  return grigie ? `${grigie} non ${grigie === 1 ? 'controllata' : 'controllate'}` : `${righe.length} righe`;
}

const dataIt = iso => (iso && /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

// Il riferimento, in una riga. Il documento (contratto, preventivo, listino
// firmato) quando c'è; se no il prezzo di listino o dello storico con la data.
export function riferimento(r, c) {
  const um = r.unitaMisura ? `/${r.unitaMisura}` : '';
  const atteso = r.prezzoAtteso !== null && r.prezzoAtteso !== undefined ? `${c.euro(r.prezzoAtteso)}${um}` : '';
  const scarto = (r.colore === 'Giallo' || r.colore === 'Rosso') && Number.isFinite(r.differenza) && r.differenza !== 0
    // Lo scarto resta attaccato alla voce prima (Designer, 08/12 21:20).
    ? `\u00a0·\u00a0${PERCENTO.format(r.differenza)}\u00a0%` : '';
  if (r.documentoConcordato) {
    const pagina = r.paginaConcordato ? `, ${/^[0-9]+$/.test(r.paginaConcordato) ? `pag. ${r.paginaConcordato}` : r.paginaConcordato}` : '';
    return `${r.documentoConcordato}${pagina}${atteso ? ` · ${atteso}` : ''}${scarto}`;
  }
  if (!atteso) return '';
  const fonte = String(r.fontePrezzo || '');
  const parola = PAROLA_FONTE[fonte] || 'Riferimento';
  const quando = fonte === 'Mediana12Mesi' ? 'ultimi 12 mesi' : fonte === 'Concordato' ? dataIt(r.dataPrezzo) : '';
  return `${parola} ${atteso}${quando ? ` · ${quando}` : ''}${scarto}`;
}

function rigaHtml(r, c) {
  const k = colore(r);
  const quantita = r.quantita !== null && r.quantita !== undefined
    ? `${NUMERO.format(r.quantita)}${r.unitaMisura ? ` ${c.scappaHtml(r.unitaMisura)}` : ''}${r.prezzoUnitario !== null && r.prezzoUnitario !== undefined ? ` × ${c.euro(r.prezzoUnitario)}` : ''}` : '';
  const rif = riferimento(r, c);
  const motivo = (r.colore === 'Giallo' || r.colore === 'Rosso') && r.motivo ? r.motivo : '';
  return `
    <li class="sf-r-riga ${k.classe}" data-colore="${c.scappaHtml(r.colore || '')}">
      <p class="sf-r-1">${disegno(k.segno)}<span class="sf-r-descrizione">${c.scappaHtml(r.descrizione || '—')}<span class="sf-r-parola"> (${k.parola})</span></span><strong class="sf-r-totale">${c.euro(r.prezzoTotale)}</strong></p>
      ${quantita ? `<p class="sf-r-2">${quantita}</p>` : ''}
      ${rif ? `<p class="sf-r-3">${c.scappaHtml(rif)}</p>` : ''}
      ${motivo ? `<p class="sf-r-4">${c.scappaHtml(motivo)}</p>` : ''}
    </li>`;
}

// Le righe di un gruppo; con `richiudi` quelle in regola di seguito diventano
// «+ N in regola», al loro posto.
function elencoHtml(righe, c, richiudi) {
  const pezzi = [];
  let verdi = [];
  const chiudiVerdi = () => {
    if (!verdi.length) return;
    if (richiudi) {
      pezzi.push(`<li class="sf-r-richiuse">${disegno('✓', 'sf-r-segno sf-r-segno-piccolo')}<span>+ ${verdi.length} in regola</span></li>`);
      pezzi.push(...verdi.map(r => rigaHtml(r, c).replace('class="sf-r-riga ', 'class="sf-r-riga sf-r-chiusa nascosto ')));
    } else pezzi.push(...verdi.map(r => rigaHtml(r, c)));
    verdi = [];
  };
  for (const r of righe) {
    if (r.colore === 'Verde') verdi.push(r);
    else {
      chiudiVerdi();
      pezzi.push(rigaHtml(r, c));
    }
  }
  chiudiVerdi();
  return `<ul class="sf-r-elenco">${pezzi.join('')}</ul>`;
}

export function righeHtml(c, s, { telefono = false } = {}) {
  const righe = Array.isArray(s.righe) ? s.righe : null;
  const titolo = 'Righe della fattura';
  let dentro;
  let corto;
  if (!righe) {
    dentro = `<p class="avviso avviso-info" id="sf-righe-caso">${s.casoRighe === 'righe_occupata' ? FRASE_RIGHE_OCCUPATE : FRASE_RIGHE_GUASTE}</p>`;
    corto = 'da leggere più tardi';
  } else if (righe.length === 0) {
    dentro = `<p class="avviso avviso-info" id="sf-righe-caso">${FRASE_RIGHE_VUOTE}</p>`;
    corto = 'non ancora controllate';
  } else {
    const fattura = righe.filter(r => !r.voceSal);
    const voci = righe.filter(r => r.voceSal);
    const richiudi = righe.length > RICHIUDI_OLTRE && righe.some(r => r.colore === 'Verde');
    const sal = new Map();
    for (const v of voci) {
      const k = v.certificatoSal || `SAL ${v.voceSal.certificato}`;
      if (!sal.has(k)) sal.set(k, { link: v.linkSal, voci: [] });
      sal.get(k).voci.push(v);
    }
    dentro = `
      <p class="sf-r-riassunto" id="sf-righe-riassunto">${riassunto(righe)}</p>
      ${fattura.length ? elencoHtml(fattura, c, richiudi) : ''}
      ${[...sal].map(([nome, g]) => `
        <div class="sf-r-sal">
          <h4 class="sf-r-sal-titolo">${c.scappaHtml(nome)}</h4>
          ${g.link ? `<a class="btn btn-secondario sf-r-sal-apri" href="${c.scappaHtml(g.link)}" target="_blank" rel="noopener noreferrer">Apri il SAL</a>` : ''}
        </div>
        ${elencoHtml(g.voci, c, richiudi)}`).join('')}
      ${richiudi ? '<button type="button" class="btn btn-secondario sf-r-tutte" id="sf-righe-tutte">Mostra tutte le righe</button>' : ''}`;
    corto = riassuntoCorto(righe);
  }
  if (telefono) {
    return `
      <details class="scheda sf-r sf-r-telefono" id="sf-righe-fattura">
        <summary class="sf-r-testa-chiusa"><span class="sf-r-chiusa-testo">${titolo} · ${corto}</span><span class="sf-r-aperta-testo">${titolo}</span>${CHEVRON}</summary>
        ${dentro}
      </details>`;
  }
  return `
    <section class="scheda sf-r" id="sf-righe-fattura" aria-labelledby="sf-righe-titolo">
      <h3 id="sf-righe-titolo">${titolo}</h3>
      ${dentro}
    </section>`;
}

export function collegaRighe(radice) {
  const tutte = radice.querySelector('#sf-righe-tutte');
  if (!tutte) return;
  tutte.addEventListener('click', () => {
    for (const li of radice.querySelectorAll('.sf-r-chiusa')) li.classList.remove('nascosto');
    for (const li of radice.querySelectorAll('.sf-r-richiuse')) li.remove();
    tutte.remove();
  });
}
