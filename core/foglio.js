// Il foglio della fattura disegnato dall'app, al posto del visore del browser (Designer, 28/12/2026, punti 2, 3 e 4).
// Riceve pagine GIÀ DISEGNATE (una tela, un'immagine o un blocco che le contiene): chi le disegna si iscrive con
// `impostaDisegnatore`. Oggi non si iscrive nessuno (il componente che legge i PDF non c'è ancora) e chi chiama tiene il
// visore di prima. NON fanno parte di questo file, e mancano: il taglio dei margini e del vuoto in fondo, e il testo
// selezionabile, che porta chi disegna le pagine.
let disegnatore = null;
// `funzione(blob)` restituisce le pagine, una per elemento. Con `null` si torna al visore.
export function impostaDisegnatore(funzione) { disegnatore = funzione; }
export const haDisegnatore = () => Boolean(disegnatore);
// Le pagine disegnate, o `null` se non si riesce: allora si torna al visore, mai una colonna vuota (punto 4).
export async function disegnaPagine(blob) {
  if (!disegnatore) return null;
  try {
    const pagine = await disegnatore(blob);
    return pagine && pagine.length ? pagine : null;
  } catch {
    return null;
  }
}

function nuovo(tipo, classe, testo) {
  const x = document.createElement(tipo);
  x.className = classe;
  if (testo) x.textContent = testo;
  return x;
}

// Mentre carica: un foglio bianco vuoto, alto come la colonna, con la frase (punto 4).
export function foglioInAttesa(frase) {
  const foglio = nuovo('div', 'foglio foglio-attesa');
  const carta = nuovo('div', 'foglio-carta');
  carta.setAttribute('aria-busy', 'true');
  carta.append(nuovo('p', 'foglio-frase', frase));
  foglio.append(carta);
  return foglio;
}

// Il foglio: la riga dei comandi e sotto le pagine, che scorrono per conto loro. «Apri intera» apre il PDF completo in
// una scheda del browser, dove c'è anche la stampa.
export function creaFoglio(pagine, { url, nomeFile }) {
  const foglio = nuovo('div', 'foglio');
  const comandi = nuovo('div', 'foglio-comandi gruppo-pulsanti');
  const conta = pagine.length > 1 ? nuovo('span', 'foglio-conta', `Pagina 1 di ${pagine.length}`) : null;
  if (conta) comandi.append(conta);
  const apri = nuovo('a', 'btn btn-secondario foglio-apri', 'Apri intera');
  apri.href = url;
  apri.target = '_blank';
  apri.rel = 'noopener';
  const scarica = nuovo('a', 'btn btn-secondario foglio-scarica', 'Scarica');
  scarica.href = url;
  scarica.download = nomeFile;
  comandi.append(apri, scarica);
  const carta = nuovo('div', 'foglio-carta');
  carta.tabIndex = 0;
  carta.setAttribute('aria-label', 'Copia leggibile della fattura');
  const fogli = pagine.map(p => {
    const x = nuovo('div', 'foglio-pagina');
    x.append(p);
    return x;
  });
  carta.append(...fogli);
  // La pagina in vista è l'ultima che comincia sopra la metà; in fondo alla corsa è l'ultima.
  if (conta) {
    carta.addEventListener('scroll', () => {
      const meta = carta.getBoundingClientRect().top + carta.clientHeight / 2;
      const inFondo = carta.scrollTop + carta.clientHeight >= carta.scrollHeight - 2;
      const n = inFondo ? fogli.length : Math.max(1, fogli.filter(x => x.getBoundingClientRect().top <= meta).length);
      conta.textContent = `Pagina ${n} di ${fogli.length}`;
    });
  }
  foglio.append(comandi, carta);
  return foglio;
}
