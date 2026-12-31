// «Tutti i cantieri» nel Magazzino (dalla 0.83.0): gli ordini aperti e gli arrivi di UN fornitore in
// tutte le commesse. Ci si arriva dai titoli della pagina «Fornitore»:
//   #/magazzino/tutti/ordini?fornitore=<numero>    #/magazzino/tutti/arrivato?fornitore=<numero>
// Le righe sono quelle della pagina, tutte invece di tre; ognuna apre l'ordine o la bolla nel suo
// cantiere, dove c'è il dettaglio. Senza un fornitore non c'è niente da mostrare: si sceglie il cantiere.
import { scappaHtml as e } from '../../core/impostazioni.js';
import { naviga } from '../../core/router.js';
import { leggiOrdini, leggiArrivi, leggiBolle } from '../pagine/fornitore.js';
import { righeOrdini, righeArrivi } from '../pagine/dati.js';
import { assicuraStilePagine, righeHtml } from '../pagine/riquadri.js';

export const TUTTI = 'tutti';
const PARTI = [{ id: 'ordini', titolo: 'Ordini aperti', quante: ['ordine aperto', 'ordini aperti'] }, { id: 'arrivato', titolo: 'Arrivato', quante: ['bolla', 'bolle'] }];
// «Alfa Laterizi srl · 5 ordini aperti»; con l'elenco tagliato, o vuoto, solo il nome.
export const diChi = (nome, parte, n) => [nome, n ? `${n} ${PARTI.find(p => p.id === parte).quante[n === 1 ? 0 : 1]}` : ''].filter(Boolean).join(' · ');
const indirizzo = (parte, id) => `#/magazzino/${TUTTI}/${parte}?fornitore=${id}`;

// `opzioni`: i cantieri del menù; `avviso(err, riprova)`: l'avviso del modulo, con la frase del caso.
export function vistaTutti(el, parte, parametri, { opzioni, avviso, ancora }) {
  const chiesto = (parametri && parametri.get('fornitore')) || '';
  if (!/^[1-9]\d{0,8}$/.test(chiesto) || !PARTI.some(p => p.id === parte)) {
    naviga('#/magazzino', true);
    return;
  }
  const id = Number(chiesto);
  assicuraStilePagine();
  el.innerHTML = `
    <div class="mg-largo">
      <div class="mg-testa">
        <label class="mg-filtro"><span class="mg-k">Cantiere</span>
          <select id="mg-cantiere" aria-label="Cantiere"><option value="" selected>Tutti i cantieri</option>${opzioni}</select>
        </label>
        <nav class="mg-segmenti" aria-label="Parti del Magazzino">
          ${PARTI.map(p => `<a href="${indirizzo(p.id, id)}" class="mg-segmento"${p.id === parte ? ' aria-current="page"' : ''}>${p.titolo}</a>`).join('')}
        </nav>
      </div>
      <div id="mg-corpo" aria-live="polite"></div>
    </div>`;
  // Scelto un cantiere si resta sul fornitore: è il suo blocco in «Per fornitore».
  el.querySelector('#mg-cantiere').addEventListener('change', ev => naviga(`#/magazzino/${encodeURIComponent(ev.target.value)}/fornitori?fornitore=${id}`));
  const corpo = el.querySelector('#mg-corpo');
  const carica = async () => {
    corpo.innerHTML = '<p class="mg-attesa">Sto leggendo…</p>';
    try {
      const r = await (parte === 'ordini' ? leggiOrdini(id) : leggiArrivi(id));
      if (!ancora()) return;
      const nome = r.fornitore.nome || ((r.ordini || r.carichi || []).find(x => x.fornitore) || {}).fornitore || '';
      const disegna = bolle => {
        const dati = parte === 'ordini' ? righeOrdini(r) : righeArrivi(r, undefined, bolle);
        corpo.innerHTML = `${nome ? `<p class="pu-di-chi">${e(diChi(nome, parte, dati.quanti))}</p>` : ''}<section class="pu-riquadro">${righeHtml(dati, { tutte: true })}</section>`;
      };
      disegna(null);
      if (parte !== 'arrivato' || !r.carichi.length) return;
      const bolle = await leggiBolle(r.carichi);
      if (ancora()) disegna(bolle);
    } catch (err) {
      if (!ancora()) return;
      corpo.innerHTML = avviso(err, true);
      const riprova = corpo.querySelector('.mg-riprova');
      if (riprova) riprova.addEventListener('click', carica);
    }
  };
  carica();
}
