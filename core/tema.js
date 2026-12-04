/* Tema dello schermo (dalla 0.51.0): «Automatico», «Chiaro», «Scuro».
   Capitolo «App di cantiere» del master grafico, sezione «Tema scuro».
   Script classico, caricato nell'<head> prima del foglio di stile: l'attributo
   data-tema sta su <html> prima del primo disegno, così non c'è il lampo di
   chiaro all'avvio. È l'UNICA copia della logica: le impostazioni la usano da
   window.temaApp e non la riscrivono.
   - Primo avvio: «Chiaro» (D5, Francesco 04/12/2026), per chi ha già l'app e
     per i telefoni nuovi.
   - «Automatico» segue il telefono (prefers-color-scheme) e lo segue anche
     mentre l'app è aperta.
   - data-tema vale sempre «chiaro» o «scuro» (il tema in uso); la scelta
     dell'operatore sta in data-tema-scelto. I colori li sceglie solo
     data-tema, in core/ui.css. */
(function () {
  var CHIAVE = 'llitalia.tema';
  var SCELTE = ['automatico', 'chiaro', 'scuro'];
  var scuroDelTelefono = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function leggi() {
    try {
      var salvata = localStorage.getItem(CHIAVE);
      return SCELTE.indexOf(salvata) >= 0 ? salvata : 'chiaro';
    } catch (e) {
      return 'chiaro';
    }
  }

  function inUso(scelta) {
    if (scelta === 'scuro') return 'scuro';
    if (scelta === 'automatico' && scuroDelTelefono && scuroDelTelefono.matches) return 'scuro';
    return 'chiaro';
  }

  function applica() {
    var scelta = leggi();
    var radice = document.documentElement;
    radice.setAttribute('data-tema', inUso(scelta));
    radice.setAttribute('data-tema-scelto', scelta);
  }

  function imposta(scelta) {
    if (SCELTE.indexOf(scelta) < 0) return;
    try {
      localStorage.setItem(CHIAVE, scelta);
    } catch (e) { /* senza memoria si applica comunque per questa apertura */ }
    var radice = document.documentElement;
    radice.setAttribute('data-tema', inUso(scelta));
    radice.setAttribute('data-tema-scelto', scelta);
  }

  window.temaApp = { SCELTE: SCELTE, leggi: leggi, imposta: imposta, applica: applica };
  if (scuroDelTelefono) {
    if (scuroDelTelefono.addEventListener) scuroDelTelefono.addEventListener('change', applica);
    else if (scuroDelTelefono.addListener) scuroDelTelefono.addListener(applica);
  }
  applica();
})();
