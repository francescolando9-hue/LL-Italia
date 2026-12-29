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
  const stato = { guasto: '', colonne: new Set(['Titolo', 'DataPrevista']), scrittureTask: [] };
  // La lista `Task` (dalla 0.48.0): ID → riga.
  const task = new Map();
  let prossimoTask = 1;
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
    async fotoCantierePerId(ids) {
      fallisci('fotoCantierePerId');
      return invii.foto.filter(r => ids.includes(r.IdClient));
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
      fallisci('storia');
      return interventi.filter(i => i.IdSegnalazione === idSegnalazione).sort((a, b) => a.ID - b.ID);
    },
    // --- La lista `Task` (dalla 0.48.0) ----------------------------------------
    // Imita quello che fa SharePoint: `IdTask` a valori unici (il doppione si
    // rifiuta), l'etag che cresce a ogni scrittura, il 412 con un etag vecchio,
    // le scelte di `Commessa`, `Assegnatario` e `Stato` (un valore fuori elenco
    // si rifiuta), `TaskRifId` come elenco di id, che deve puntare a righe che
    // esistono.
    task,
    async cercaTask(idTask) {
      fallisci('cercaTask');
      const r = [...task.values()].find(t => t.IdTask === idTask);
      return r ? { ...r, etag: `"${r.versione}"` } : null;
    },
    async creaTask(campi) {
      fallisci('creaTask');
      if (!campi.Title || !campi.IdTask) throw new Error('Title e IdTask obbligatori');
      if ([...task.values()].some(t => t.IdTask === campi.IdTask)) throw new Error('valore duplicato in IdTask');
      for (const [campo, scelte] of Object.entries(SCELTE_TASK)) {
        if (campi[campo] !== undefined && !scelte.includes(campi[campo])) throw new Error(`scelta non valida in ${campo}`);
      }
      if (campi.Scadenza !== undefined && !/^\d{8}$/.test(campi.Scadenza)) throw new Error('Scadenza non è testo di 8 cifre');
      const id = prossimoTask++;
      task.set(id, { ...campi, ID: id, versione: 1, IdTaskPlanner: '', Esito: '' });
      stato.scrittureTask.push({ op: 'crea', id, campi: Object.keys(campi).sort() });
      return id;
    },
    async taskRifDi(id) {
      fallisci('taskRifDi');
      return [...((segnalazioni.get(Number(id)) || {}).TaskRifId || [])];
    },
    async collegaTask(id, ids) {
      fallisci('collegaTask');
      for (const i of ids) if (!task.has(Number(i))) throw new Error(`TaskRif verso una riga che non c'è: ${i}`);
      const riga = segnalazioni.get(Number(id));
      riga.TaskRifId = ids.map(Number);
      riga.Modified = new Date();
      stato.scrittureTask.push({ op: 'taskrif', id: Number(id), valori: [...riga.TaskRifId] });
    },
    async aggiornaScadenza(id, scadenza, etag) {
      fallisci('aggiornaScadenza');
      const r = task.get(Number(id));
      if (etag !== '*' && etag !== `"${r.versione}"`) {
        const e = new Error('SharePoint POST 412');
        e.stato = 412;
        throw e;
      }
      r.Scadenza = String(scadenza);
      r.versione += 1;
      stato.scrittureTask.push({ op: 'scadenza', id: Number(id), campi: ['Scadenza'] });
    },
    async taskDellaSegnalazione(idSegnalazione) {
      fallisci('taskDellaSegnalazione');
      const s = [...segnalazioni.values()].find(x => x.IdSegnalazione === idSegnalazione);
      return ((s && s.TaskRifId) || []).map(i => task.get(i)).filter(Boolean).map(r => ({ ...r }));
    },
  };
}

// Le scelte delle colonne di `Task`, come sul sito (riscontro del 03/12/2026).
export const SCELTE_TASK = {
  Commessa: ['BRU', 'Gruppo', 'MAR', 'MNG', 'SNU', 'SNZ2.1', 'SNZ2.2', 'TN1'],
  Assegnatario: [
    'alessio.ferrara@llitalia.com', 'contabilita@llitalia.com', 'domenico.caminiti@llitalia.com', 'francesco.lando@llitalia.com',
    'giovanni.lippolis@llitalia.com', 'maurizio.lando@llitalia.com', 'paolo.sanzarello@llitalia.com', 'segreteria@llitalia.com', 'N/D',
  ],
  Stato: ['Pending', 'Creato', 'Errore', 'Annullato'],
};
