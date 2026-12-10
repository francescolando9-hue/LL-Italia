// Le fasi delle urbanizzazioni (dalla 0.64.0): prima il lotto, poi la fase.
//
// **Perché.** Decisione di Francesco del 09/12/2026 alle 09:04, su richiesta di
// Giovanni: per BRU e SNU, nel modulo Foto, si sceglie prima il lotto e poi la
// fase. Le cartelle diventano `<Lotto>\<Fase>\<AAAAMM>\`; quelle di prima
// (`<Lotto>\<AAAAMM>\`) restano valide. Il lotto continua a viaggiare nel campo
// `fase` (core/anagrafica.js, `vociSelettoreFase`); la fase dentro il lotto
// viaggia in un campo suo, `faseLotto`, e in raccolta nella colonna
// `FaseLotto`, che l'archiviatore usa per la cartella.
//
// **Da dove viene l'elenco.** Dal master delle fasi e attività del gruppo,
// versione `2026-11-19.1`: nel master i lotti `Lotto1`–`Lotto3` hanno ambito
// «urbanizzazione» e le stesse otto voci, le une uguali per tutti e tre i
// lotti. Qui c'è la copia di quelle voci, nell'ordine del master, col codice
// senza spazi (diventa il nome della cartella) e l'etichetta come nel master.
// Come per core/fasi.js l'elenco **non si ritocca a mano**: il collaudo
// ricalcola l'impronta delle etichette e la confronta con quella scritta qui,
// e una voce aggiunta, tolta o rinominata lo fa diventare rosso.
//
// Nel master queste voci sono le «attività» dei lotti; per chi scatta sono la
// fase del lavoro dentro il lotto. Se l'area che tiene il master le vuole
// diverse per le foto, si cambia questo file e basta.
export const VERSIONE_MASTER_URBANIZZAZIONI = '2026-11-19.1';

export const FASI_URBANIZZAZIONI = [
  { codice: 'ArredoUrbano', etichetta: 'Arredo urbano' },
  { codice: 'Collaudo', etichetta: 'Collaudo' },
  { codice: 'Impermeabilizzazioni', etichetta: 'Impermeabilizzazioni' },
  { codice: 'Impianti', etichetta: 'Impianti' },
  { codice: 'Marciapiedi', etichetta: 'Marciapiedi' },
  { codice: 'MovimentoTerra', etichetta: 'Movimento terra' },
  { codice: 'OpereAVerde', etichetta: 'Opere a verde' },
  { codice: 'Strade', etichetta: 'Strade' },
];

// Come core/fasi.js: SHA-256 di `JSON.stringify(FASI_URBANIZZAZIONI.map(f => f.etichetta))`
// in UTF-8, calcolato DAL MASTER (le attività in uso di un lotto), non da qui.
export const IMPRONTA_FASI_URBANIZZAZIONI = '75216161d966183c7893c78baccb88e147434b2648fa3938dee3b86ab1801bd7';

const LOTTO = /^Lotto\d+$/;
const scappa = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function faseUrbanizzazioneValida(codice) {
  return FASI_URBANIZZAZIONI.some(f => f.codice === String(codice || ''));
}

// DOPPIO USO DI `scala` (dalla 0.64.0, scelta tecnica dell'area App del
// 10/12/2026): sulle urbanizzazioni (SNU, BRU) la colonna `Scala` della
// raccolta è sempre vuota, perché non ci sono palazzine, e il flow la scrive
// già. Lì il campo `scala` porta la FASE DEL LOTTO (`Strade`), così il flow non
// si tocca; l'archiviatore la legge come fase solo su quei cantieri. Altrove
// `scala` resta la palazzina (`"4"` di TN1) e una fase delle urbanizzazioni lì
// non deve mai arrivare: questa funzione la toglie, e il collaudo 85 lo prova.
export function scalaDaInviare(record, urbanizzazione) {
  const r = record || {};
  if (urbanizzazione) {
    return LOTTO.test(String(r.fase || '')) && faseUrbanizzazioneValida(r.faseLotto) ? r.faseLotto : null;
  }
  return r.scala && !faseUrbanizzazioneValida(r.scala) ? r.scala : null;
}

// A video l'etichetta; un codice che non c'è più si mostra com'è.
export function etichettaFaseUrbanizzazione(codice) {
  const f = FASI_URBANIZZAZIONI.find(x => x.codice === codice);
  return f ? f.etichetta : String(codice || '');
}

// Il menù, nascosto finché non c'è un lotto. Gli `id` sono un contratto con
// `sincronizzaFaseLotto`: `campo-<prefisso>fase-lotto` e `<prefisso>fase-lotto`.
export function campoFaseLotto(prefisso = '') {
  return `
      <div class="campo nascosto" id="campo-${prefisso}fase-lotto">
        <label for="${prefisso}fase-lotto">Fase</label>
        <select id="${prefisso}fase-lotto" required></select>
      </div>`;
}

// Mostra il menù solo quando la fase scelta è un lotto; lo riempie una volta
// per lotto, senza preselezione (come la fase: un tocco in più per invio, non
// per foto). Restituisce il codice scelto (o null) e se manca.
export function sincronizzaFaseLotto(radice, lotto, prefisso = '', iniziale = '') {
  const campo = radice.querySelector(`#campo-${prefisso}fase-lotto`);
  const menu = radice.querySelector(`#${prefisso}fase-lotto`);
  if (!campo || !menu) return { faseLotto: null, mancante: false };
  const conLotto = LOTTO.test(String(lotto || ''));
  campo.classList.toggle('nascosto', !conLotto);
  if (!conLotto) {
    menu.dataset.lotto = '';
    menu.innerHTML = '';
    return { faseLotto: null, mancante: false };
  }
  if (menu.dataset.lotto !== lotto) {
    // Al cambio di lotto si riparte dal segnaposto; la prima volta (riquadro
    // «Correggi») dalla fase della foto, se è ancora nell'elenco.
    const scelto = menu.dataset.lotto ? '' : (faseUrbanizzazioneValida(iniziale) ? iniziale : '');
    menu.dataset.lotto = lotto;
    menu.innerHTML = `<option value=""${scelto ? '' : ' selected'}>— scegli la fase —</option>`
      + FASI_URBANIZZAZIONI.map(f => `<option value="${scappa(f.codice)}"${f.codice === scelto ? ' selected' : ''}>${scappa(f.etichetta)}</option>`).join('');
  }
  const valore = faseUrbanizzazioneValida(menu.value) ? menu.value : '';
  return { faseLotto: valore || null, mancante: !valore };
}

export function azzeraFaseLotto(radice, prefisso = '') {
  const menu = radice.querySelector(`#${prefisso}fase-lotto`);
  if (menu) menu.value = '';
}
