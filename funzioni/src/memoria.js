// Un archivio in memoria con la stessa forma di src/sharepoint.js: serve ai
// collaudi del server (funzioni/collaudi) e a quelli dell'app
// (collaudi/29-segnalazioni.js). Imita anche quello che SharePoint fa da sé:
// l'ID progressivo e la data di modifica.

export function creaMemoria() {
  const segnalazioni = new Map(); // ID → riga
  const interventi = [];
  const allegati = new Map(); // ID → Map(nome → byte)
  let prossimo = 1;
  let prossimoIntervento = 1;
  // `guasto` fa fallire una volta il passo indicato: serve a provare gli invii
  // ripresi dopo un guasto a metà.
  // `colonne`: le colonne facoltative della lista delle segnalazioni (dalla
  // 0.46.0 `Titolo`, che crea Francesco). Un collaudo la toglie per provare le
  // funzioni prima che la colonna ci sia: allora una scrittura che la porta
  // fallisce, come farebbe SharePoint.
  const stato = { guasto: '', colonne: new Set(['Titolo']) };
  // Le due raccolte dello storico (dalla 0.46.0): righe con le colonne vere
  // (`IdDispositivo`, `IdClient`, `Created` come Date…), messe dai collaudi.
  const invii = { bolle: [], foto: [] };
  // I file della raccolta delle foto (dalla 0.47.0), per FileRef: le righe di
  // `invii.foto` che hanno un file portano `FileRef` e `File: { Length }`
  // (stringa), come li restituisce SharePoint con `$expand=File`.
  const fileFoto = new Map();
  const fallisci = passo => {
    if (stato.guasto === passo) { stato.guasto = ''; throw new Error(`guasto simulato: ${passo}`); }
  };

  return {
    stato,
    segnalazioni,
    interventi,
    allegati,
    invii,
    fileFoto,
    async scaricaAllegato(id, nome) {
      fallisci('scarica');
      const byte = (allegati.get(Number(id)) || new Map()).get(nome);
      return byte ? Buffer.from(byte) : null;
    },
    async fotoCantiere(commessa, dal, massimo = Infinity) {
      fallisci('fotoCantiere');
      return invii.foto
        .filter(r => r.Commessa === commessa && new Date(r.Created) >= dal)
        .sort((a, b) => new Date(b.Created) - new Date(a.Created))
        .slice(0, massimo);
    },
    async fileFotoCantiere(commessa, idClient) {
      fallisci('fileFotoCantiere');
      return invii.foto.find(r => r.IdClient === idClient && r.Commessa === commessa) || null;
    },
    async scaricaFile(fileRef) {
      fallisci('scarica');
      const byte = fileFoto.get(fileRef);
      return byte ? Buffer.from(byte) : null;
    },
    async colonnaPresente(nome) {
      fallisci('colonne');
      return stato.colonne.has(nome);
    },
    async storicoInvii(tipo, idDispositivo, dal) {
      fallisci('storico');
      return invii[tipo]
        .filter(r => r.IdDispositivo === idDispositivo && new Date(r.Created) >= dal)
        .sort((a, b) => new Date(b.Created) - new Date(a.Created));
    },
    async cercaIntervento(idClient) {
      fallisci('cercaIntervento');
      return interventi.find(i => i.IdClient === idClient) || null;
    },
    async cercaSegnalazione(idSegnalazione) {
      return [...segnalazioni.values()].find(s => s.IdSegnalazione === idSegnalazione) || null;
    },
    async creaSegnalazione(campi) {
      fallisci('creaSegnalazione');
      const id = prossimo++;
      segnalazioni.set(id, { ...campi, ID: id, Modified: new Date() });
      return id;
    },
    async aggiornaSegnalazione(id, campi) {
      fallisci('aggiornaSegnalazione');
      const riga = segnalazioni.get(id);
      for (const [chiave, valore] of Object.entries(campi)) riga[chiave] = valore;
      riga.Modified = new Date();
    },
    async fotoPresenti(id) {
      return [...(allegati.get(id) || new Map()).keys()];
    },
    async aggiungiFoto(id, nome, byte) {
      fallisci('aggiungiFoto');
      if (!allegati.has(id)) allegati.set(id, new Map());
      if (allegati.get(id).has(nome)) throw new Error('allegato già presente');
      allegati.get(id).set(nome, byte);
    },
    async creaIntervento(campi) {
      fallisci('creaIntervento');
      interventi.push({ ...campi, ID: prossimoIntervento++ });
    },
    async elenco(dal) {
      return [...segnalazioni.values()]
        .filter(s => s.Stato === 'Aperta' || s.Modified >= dal)
        .sort((a, b) => b.ID - a.ID);
    },
    async storia(idSegnalazione) {
      return interventi.filter(i => i.IdSegnalazione === idSegnalazione).sort((a, b) => a.ID - b.ID);
    },
  };
}
