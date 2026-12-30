// Righe inventate dell'azione `materiali`, lette come le legge il server: dal database finto,
// con la SELECT vera. Le usano le prove della vista e il collaudo del browser.
import { creaDatabaseCarichi } from '../src/carichi-database.js';
import { creaDatabaseCarichiFinto } from './database-carichi-finto.js';

export const FORNITORI = [
  { PartitaIva: 'CHIAVE-ALFA', Nome: 'Alfa Laterizi srl', IdLista: 41 },
  { PartitaIva: 'CHIAVE-BETA', Nome: 'Beta Impianti srl', IdLista: 42 },
  { PartitaIva: 'CHIAVE-NESSUNO', Nome: '', IdLista: null },
];
export const rigaDatabase = r => ({
  Id: r.Id, Articolo: r.Articolo, NumeroBolla: r.Bolla === undefined ? `B${r.Id}` : r.Bolla, DataConsegna: r.Giorno || '2026-12-02', Quantita: r.Quantita, UnitaMisura: r.Unita,
  Natura: r.Natura || 'Materiale', Commessa: r.Commessa || 'MNG', Fase: r.Fase || null, Fornitore: `CHIAVE-${r.Fornitore || 'ALFA'}`, CodiceArticoloFornitore: r.Codice,
  IdClient: r.IdClient || `foto-${r.Id}`, StatoAttribuzione: r.Proposto ? 'Proposto' : 'Confermato', PrimaDelDatabase: true,
});
export async function righeDalDatabase(righe) {
  // Una riga di un altro cantiere c'è sempre: senza carichi la copia iniziale risulterebbe non fatta.
  const altrove = { Id: 9000, Articolo: 'Altrove', Codice: 'ALTROVE', Quantita: 1, Unita: 'pz', Commessa: 'SNZ2.2' };
  const db = creaDatabaseCarichiFinto({ righe: [...righe, altrove].map(rigaDatabase), fornitori: FORNITORI });
  return creaDatabaseCarichi({ interroga: db.interroga }).materiali('MNG');
}
