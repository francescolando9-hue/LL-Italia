// Le scadenze dei collaudi 137 e 138 (DATI INVENTATI), scritte sull'archivio finto del giro prima di aprire la pagina.
// Il caso tipo è «tutte quelle di un fornitore che scadono entro il 31/12»: «Ferramenta Bianchi Snc» è alle
// posizioni 1, 8, 15, 22, 29, 36, 43, 50 e 57 della coda; le posizioni dispari sono pronte da autorizzare, le pari
// hanno la codifica proposta.
const FORNITORE = 'Ferramenta Bianchi Snc';
const ENTRO = '2026-12-31';
const DI_BIANCHI = {
  1: '2026-12-31', // pronta, dentro (il giorno stesso)
  8: '2026-12-30', // proposta, dentro
  15: '2026-12-15', // pronta, dentro (già scaduta)
  22: '2027-01-01', // proposta, fuori di un giorno
  29: '2026-12-31T00:00:00.000Z', // pronta, dentro: la data come istante, come la dà il database
  36: null, // proposta, senza scadenza
  43: '2027-01-15', // pronta, fuori
  50: '2026-12-31', // proposta, dentro
  57: null, // pronta, senza scadenza
};
// Le altre fatture: una su due scade dentro (devono restare fuori per il fornitore), una su due fuori.
const altraScadenza = i => (i % 2 ? '2026-12-20' : '2027-01-31');

function scriviScadenze(stato) {
  stato.coda.forEach((c, i) => { c.Scadenza = i in DI_BIANCHI ? DI_BIANCHI[i] : altraScadenza(i); });
}
// Le chiavi delle posizioni date, nell'ordine dato.
const chiaviDi = (stato, posizioni) => posizioni.map(i => stato.coda[i].Chiave);
const DENTRO = [1, 8, 15, 29, 50];
const PRONTE_DENTRO = [1, 15, 29];
const PROPOSTE_DENTRO = [8, 50];

module.exports = { FORNITORE, ENTRO, DENTRO, PRONTE_DENTRO, PROPOSTE_DENTRO, scriviScadenze, chiaviDi };
