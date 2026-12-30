// I conti e i testi di «Per materiale», la vista di «Arrivato» con le quantità sommate (richiesta di
// Francesco, 30/12/2026). Le somme le fa il server (azione `materiali`); qui si rifanno solo
// sulle righe che restano quando si sceglie una fase, con la stessa regola. Niente pagina: il
// disegno sta in materiali-vista.js.
import { etichettaFase } from '../../core/fasi.js';
import { nomeUnita } from '../../core/unita.js';
import { chiaveTesto, piana, SENZA_FORNITORE } from './fornitori.js';

export const SENZA_FASE = '(senza)';
export const SENZA_FILTRI = Object.freeze({ cerca: '', fase: '', fornitore: '' });
const alfabetico = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

// --- La regola del server (funzioni/src/magazzino.js), sulle righe della risposta --------------
// Una consegna è una bolla in un giorno. Un documento senza numero (`S/N …`) o con cifre
// illeggibili (`?`) non si riconosce dal numero: lì conta anche la foto. Se cambia di là, cambia
// qui: le due sono confrontate in funzioni/collaudi/magazzino-materiali-vista.test.js.
const numeroIncerto = n => n === '' || /^s\/n\b/i.test(n) || n.includes('?');
function chiaveConsegna(r) {
  const n = r.bolla.toLowerCase();
  return JSON.stringify([n, r.arrivato, numeroIncerto(n) ? r.idClient : '']);
}
export function consegneDi(righe) {
  const consegne = new Map();
  for (const r of righe) {
    const k = chiaveConsegna(r);
    if (!consegne.has(k)) consegne.set(k, []);
    consegne.get(k).push(r);
  }
  return [...consegne.values()];
}
// In decimillesimi, com'è la colonna: 0,1 + 0,2 fa 0,3. Tutte vuote: null, mai 0.
function somma(righe) {
  const note = righe.filter(r => r.quantita !== null);
  return {
    quantita: note.length ? note.reduce((t, r) => t + Math.round(r.quantita * 10000), 0) / 10000 : null,
    senzaQuantita: righe.length - note.length,
  };
}
// Il gruppo con le sole `righe` date, nell'ordine del server (dalla più recente).
export function ricalcola(g, righe) {
  const proposte = righe.filter(r => r.daConfermare);
  return {
    ...g,
    articolo: righe[0].articolo,
    descrizioni: new Set(righe.map(r => r.articolo)).size,
    fasi: [...new Set(righe.map(r => r.fase).filter(Boolean))].sort(alfabetico.compare),
    ...somma(righe),
    daConfermare: { righe: proposte.length, ...somma(proposte) },
    consegne: consegneDi(righe).length,
    ultima: righe[0].arrivato,
    righe,
  };
}

// --- La risposta pronta per la vista ------------------------------------------------------------
const idFornitoreDi = x => (x.idFornitore ? `n${x.idFornitore}` : `t${chiaveTesto(x.fornitore)}`);
export function prepara(dati) {
  // La chiave di un gruppo: la sua riga più vecchia, che resta anche dopo una consegna nuova.
  const gruppi = x => x.gruppi.map(g => ({ ...g, chiave: `m${g.righe[g.righe.length - 1].id}`, daFornitore: idFornitoreDi(g) }));
  const singole = x => x.senzaCodice.map(r => ({ ...r, daFornitore: idFornitoreDi(r) }));
  const parti = {
    materiale: gruppi(dati.materiale), minuto: gruppi(dati.minuto),
    senzaCodice: { materiale: singole(dati.materiale), minuto: singole(dati.minuto) },
  };
  const sciolte = [...parti.senzaCodice.materiale, ...parti.senzaCodice.minuto];
  const voci = [...parti.materiale, ...parti.minuto, ...sciolte];
  const righe = [...parti.materiale, ...parti.minuto].flatMap(g => g.righe.map(r => ({ ...r, fornitore: g.fornitore, idFornitore: g.idFornitore }))).concat(sciolte);
  const codici = [...new Set(righe.map(r => r.fase))];
  const fasi = codici.filter(Boolean).map(id => ({ id, nome: etichettaFase(id) || id })).sort((a, b) => alfabetico.compare(a.nome, b.nome));
  if (codici.includes('')) fasi.push({ id: SENZA_FASE, nome: 'Senza fase' });
  return {
    ...parti,
    righe,
    fasi,
    fornitori: [...new Map(voci.map(v => [v.daFornitore, { id: v.daFornitore, nome: v.fornitore || SENZA_FORNITORE }])).values()].sort((a, b) => alfabetico.compare(a.nome, b.nome)),
    totale: voci.length,
    conteggio: dati.conteggio,
    letto: dati.letto,
  };
}

// --- Ricerca, fase e fornitore --------------------------------------------------------------------
const senzaSpazi = s => piana(s).replace(/\s+/g, '');
export function filtraMateriali(dati, filtri) {
  const cerca = piana(filtri.cerca).trim();
  const codice = senzaSpazi(filtri.cerca);
  const dellaFase = r => !filtri.fase || (filtri.fase === SENZA_FASE ? !r.fase : r.fase === filtri.fase);
  const delFornitore = x => !filtri.fornitore || x.daFornitore === filtri.fornitore;
  const nome = r => piana(r.articolo).includes(cerca);
  const scelti = gruppi => gruppi.filter(delFornitore).flatMap(g => {
    const righe = g.righe.filter(dellaFase);
    if (righe.length === 0 || (cerca && !senzaSpazi(g.codice).includes(codice) && !righe.some(nome))) return [];
    return [righe.length === g.righe.length ? g : ricalcola(g, righe)];
  });
  // «anche in sacchi, su un'altra riga» è vero solo se quell'altra riga si vede.
  const conAltre = gruppi => gruppi.map(g => ({
    ...g,
    altreInVista: g.altreUnita.filter(u => gruppi.some(x => x.unita === u && x.codice === g.codice && x.daFornitore === g.daFornitore)),
  }));
  const singole = righe => righe.filter(r => delFornitore(r) && dellaFase(r) && (!cerca || nome(r)));
  const v = {
    materiale: conAltre(scelti(dati.materiale)),
    minuto: conAltre(scelti(dati.minuto)),
    senzaCodice: { materiale: singole(dati.senzaCodice.materiale), minuto: singole(dati.senzaCodice.minuto) },
  };
  v.viste = v.materiale.length + v.minuto.length + v.senzaCodice.materiale.length + v.senzaCodice.minuto.length;
  return v;
}

// --- I testi (decisioni del Designer, 30/12/2026) ----------------------------------------------------
export const SCRITTA_ARRIVATO = 'È il materiale arrivato, non la giacenza: ciò che è stato usato, reso o spostato non è tolto.';
export const VUOTO = 'Ancora niente di arrivato in questo cantiere.';
export const SOLO_PRESTAZIONI_ARRIVATE = 'Nessun materiale arrivato in questo cantiere: finora solo trasporti, lavorazioni o noleggi.';
const righeDi = n => `${n} ${n === 1 ? 'riga' : 'righe'}`;

// Gli avvisi di un gruppo, dal più importante: al telefono la riga chiusa mostra solo il primo.
export function avvisi(g) {
  const altre = g.altreInVista;
  const nomi = altre.filter(Boolean).map(nomeUnita).join(' e ');
  const inAltre = [nomi && `in ${nomi}`, altre.includes('') && 'senza unità'].filter(Boolean).join(' e ');
  return [
    g.quantita !== null && g.senzaQuantita > 0 && { tipo: 'incompleto', testo: `Totale incompleto: ${righeDi(g.senzaQuantita)} senza quantità.` },
    g.daConfermare.righe > 0 && { tipo: 'fase', testo: `fase da confermare su ${righeDi(g.daConfermare.righe)}` },
    altre.length > 0 && { tipo: 'unita', testo: `anche ${inAltre}, su ${altre.length === 1 ? 'un\'altra riga' : 'altre righe'}` },
  ].filter(Boolean);
}
// Le righe di una natura che non si conosce: fuori dai totali, e lo si dice.
export const fraseFuori = ({ altre }) => (!altre ? '' : `${altre === 1 ? '1 riga arrivata non è' : `${altre} righe arrivate non sono`} in questi totali, perché non si sa se ${altre === 1 ? 'è' : 'sono'} materiale: ${altre === 1 ? 'è' : 'sono'} in «Per data».`);
export function fraseVuoto(conteggio) {
  if (conteggio.altre > 0) return fraseFuori(conteggio);
  return conteggio.totale > 0 ? SOLO_PRESTAZIONI_ARRIVATE : VUOTO;
}
export function fraseNessuno({ cerca, fase, fornitore }) {
  const filtri = Boolean(fase || fornitore);
  return `Nessun materiale con ${[cerca.trim() && `«${cerca.trim()}»`, filtri && 'questi filtri'].filter(Boolean).join(' e ')}.`;
}

// Le funzioni di prima non conoscono l'azione (400, campo `azione`); coi carichi ancora sulla lista
// rispondono 409. Per chi guarda è la stessa cosa: i totali non ci sono ancora.
export const nonDisponibili = err => Boolean(err) && (err.caso === 'materiali_non_disponibili' || (err.caso === 'payload_incompleto' && err.campo === 'azione'));

// «22/12»; con l'anno se non è quello in corso.
export function quandoCorto(giorno, anno) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(giorno || '')) return '';
  const [a, m, g] = giorno.slice(0, 10).split('-');
  return a === anno ? `${g}/${m}` : `${g}/${m}/${a}`;
}
