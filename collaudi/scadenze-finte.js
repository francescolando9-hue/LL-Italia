// Le scadenze dei collaudi 137 e 138 (DATI INVENTATI), scritte sull'archivio finto del giro prima di aprire la pagina.
// Il caso tipo è «tutte quelle di un fornitore che scadono entro il giorno scelto»: «Ferramenta Bianchi Snc» è alle
// posizioni 1, 8, 15, 22, 29, 36, 43, 50 e 57 della coda; le posizioni dispari sono pronte da autorizzare, le pari
// hanno la codifica proposta. Come nel caso vero del 28/12/2026 lo stesso fornitore ha fatture del giorno scelto,
// fatture scadute da mesi, note di credito e fatture senza scadenza.
// Le date sono relative a oggi (giorno di Roma): «Scaduta il» e il conto delle già scadute non cambiano col giorno in
// cui si lancia. Il 28/12/2026 il giorno scelto è il 31/12/2026.
const FORNITORE = 'Ferramenta Bianchi Snc';
const OGGI = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const piu = giorni => { const d = new Date(`${OGGI}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + giorni); return d.toISOString().slice(0, 10); };
const it = s => s.split('-').reverse().join('/');
const ENTRO = piu(3);
const DI_BIANCHI = {
  1: ENTRO, // pronta, il giorno scelto
  8: piu(0), // proposta, scade oggi: dentro, non è scaduta
  15: piu(-95), // pronta, scaduta da mesi
  22: piu(4), // proposta, fuori di un giorno
  29: `${ENTRO}T00:00:00.000Z`, // pronta, il giorno scelto come istante, come lo dà il database
  36: null, // proposta, senza scadenza
  43: piu(-75), // pronta, nota di credito di mesi fa
  50: ENTRO, // proposta, il giorno scelto
  57: null, // pronta, senza scadenza
};
// La 43 è TD01 in negativo, con StatoFattura «Nota di credito» come la scrivono le Fatture; la sua «scadenza» è la data
// del documento, come sulla coda vera.
const NOTE_DI_CREDITO = [43];
// Le altre fatture: una su due scade dentro (devono restare fuori per il fornitore), una su due fuori.
const altraScadenza = i => (i % 2 ? piu(-8) : piu(34));

function scriviScadenze(stato) {
  stato.coda.forEach((c, i) => {
    c.Scadenza = i in DI_BIANCHI ? DI_BIANCHI[i] : altraScadenza(i);
    if (!NOTE_DI_CREDITO.includes(i)) return;
    c.StatoFattura = 'Nota di credito';
    c.DataFattura = c.Scadenza;
    if (c.Totale > 0) { c.Totale = -c.Totale; c.Imponibile = -c.Imponibile; }
  });
}
// Le chiavi delle posizioni date, nell'ordine dato.
const chiaviDi = (stato, posizioni) => posizioni.map(i => stato.coda[i].Chiave);
const DENTRO = [1, 8, 15, 29, 43, 50];
const PRONTE_DENTRO = [1, 15, 29, 43];
const PROPOSTE_DENTRO = [8, 50];
// Fra quelle dentro: scadono proprio il giorno scelto, oppure sono già scadute.
const PROPRIO = [1, 29, 50];
const PRONTE_PROPRIO = [1, 29];
const SCADUTE = [15]; // la 43 ha la data passata, ma una nota di credito non scade
// Le scritte delle quattro pronte, per scadenza.
const VOCI_PRONTE = [`Scaduta il ${it(piu(-95))}`, `Nota di credito del ${it(piu(-75))}`, `Scade il ${it(ENTRO)}`, `Scade il ${it(ENTRO)}`];

module.exports = {
  FORNITORE, OGGI, ENTRO, DENTRO, PRONTE_DENTRO, PROPOSTE_DENTRO, PROPRIO, PRONTE_PROPRIO, SCADUTE, VOCI_PRONTE, piu, it, scriviScadenze, chiaviDi,
};
