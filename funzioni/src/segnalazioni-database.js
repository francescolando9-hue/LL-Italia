// Le segnalazioni sul database del gruppo (schema `segnalazioni`), dietro
// l'interruttore SEGNALAZIONI_ARCHIVIO (src/archivio-segnalazioni.js).
//
// Ha la stessa forma dell'archivio di src/sharepoint.js per le letture, così le
// regole (src/regole.js) non cambiano, e in più due scritture intere,
// `registraPasso` e `registraFoto`: segnalazione, foto e riga di storia entrano
// insieme o per niente, con una procedura sola. Chi può fare cosa lo decidono le
// regole, prima; la procedura ricontrolla lo stato, perché due telefoni possono
// arrivare insieme.
//
// Tabelle, procedure e ruoli: funzioni/strumenti/SegnalazioniDatabase.sql. Qui si
// chiamano SOLO procedure: il ruolo dell'app non legge e non scrive le tabelle.
//
// Le ore. Nel database sono istanti in UTC; nella lista erano 14 cifre con l'ora
// del telefono. Le risposte ai telefoni restano a 14 cifre, in ora italiana: le
// app installate non cambiano, e il codice dei to do (src/todo.js, `idTaskDi`),
// che si ricava dall'ora di apertura, resta quello di prima.

const FUSO = 'Europe/Rome';
const FORMATO = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});

// Un istante in 14 cifre dell'ora italiana (AAAAMMGGHHMMSS), o ''.
export function cifreItaliane(istante) {
  if (istante === null || istante === undefined || istante === '') return '';
  const d = istante instanceof Date ? istante : new Date(istante);
  if (Number.isNaN(d.getTime())) return '';
  const p = Object.fromEntries(FORMATO.formatToParts(d).map(x => [x.type, x.value]));
  return `${p.year}${p.month}${p.day}${p.hour}${p.minute}${p.second}`;
}

// L'ora scritta senza fuso si legge come ora italiana. Nell'ora doppia di fine
// ottobre vale la seconda (ora solare), come nella copia iniziale.
function daOraItaliana(cifre) {
  const n = i => Number(cifre.slice(i[0], i[1]));
  const come = Date.UTC(n([0, 4]), n([4, 6]) - 1, n([6, 8]), n([8, 10]), n([10, 12]), n([12, 14]));
  for (const ore of [1, 2]) {
    const d = new Date(come - ore * 3600000);
    if (cifreItaliane(d) === cifre) return d;
  }
  return null; // un'ora che non è mai esistita (fine marzo), o un giorno impossibile
}

// `dataIntervento` arriva ISO col fuso del telefono. Una data che non si legge
// non butta il passo: vale l'ora d'arrivo, e lo dice il registro (con 500 il
// telefono ritenterebbe per sempre lo stesso testo).
export function istanteDi(iso, { ora = new Date(), registra = () => {} } = {}) {
  const testo = String(iso || '');
  const conFuso = /(Z|[+-]\d{2}:?\d{2})$/i.test(testo);
  const d = conFuso ? new Date(testo) : daOraItaliana(testo.slice(0, 19).replace(/\D/g, ''));
  if (d && !Number.isNaN(d.getTime()) && d.getTime() > 0) return new Date(Math.floor(d.getTime() / 1000) * 1000);
  registra('data_illeggibile', new Error(`data del passo illeggibile (${testo.slice(0, 40)}): scritta l'ora d'arrivo`));
  return new Date(Math.floor(ora.getTime() / 1000) * 1000);
}

const giorno = v => (v ? new Date(v).toISOString().slice(0, 10) : null);
const segnalazioneDaRiga = r => ({
  ...r,
  ApertaIl: cifreItaliane(r.ApertaIl),
  UltimoIntervento: cifreItaliane(r.UltimoIntervento),
  ChiusaIl: cifreItaliane(r.ChiusaIl),
  DataPrevista: giorno(r.DataPrevista),
});
const interventoDaRiga = r => ({ ...r, DataIntervento: cifreItaliane(r.DataIntervento) });

const testoSql = v => ({ tipo: 'NVarChar', valore: v === undefined || v === null ? null : String(v) });
const intero = v => ({ tipo: 'Int', valore: Number(v) });
const istante = v => ({ tipo: 'DateTime2', valore: v });
const byte = v => ({ tipo: 'VarBinary', valore: v });

// I quattro pezzi dei to do: con uno in meno l'archivio non è completo e non si scrive.
const PEZZI_TASK = ['cercaTask', 'registraTask', 'aggiornaScadenza', 'taskDellaSegnalazione'];

const ESITI = ['ok', 'gia_presente', 'segnalazione_sconosciuta', 'gia_chiusa', 'gia_aperta'];

// `interroga(testo, parametri)` viene da src/dati-sql.js. `task` è il pezzo dei to
// do, quando anche i task saranno nel database. Finché manca, `taskCollegati` è falso
// e src/archivio-segnalazioni.js tiene ferme le scritture; per chi lo usa da solo, ogni
// sua chiamata è un errore: il telefono tiene il to do in coda e ritenta.
export function creaDatabaseSegnalazioni({ interroga, task = null, ora = () => new Date(), registra = () => {} }) {
  const chiama = (procedura, parametri) => {
    const nomi = Object.keys(parametri);
    return interroga(`EXEC segnalazioni.${procedura}${nomi.map((n, i) => `${i ? ',' : ''} @${n} = @${n}`).join('')}`, parametri);
  };
  const righe = async (procedura, parametri) => (await chiama(procedura, parametri)).righe;
  const esitoDi = async (procedura, parametri) => {
    const r = (await righe(procedura, parametri))[0];
    // Una risposta che non si riconosce non è mai una riuscita.
    if (!r || !ESITI.includes(r.Esito)) throw new Error(`${procedura}: risposta non riconosciuta`);
    return { esito: r.Esito, id: r.ID, numeroFoto: Number(r.NumeroFoto) || 0 };
  };
  const senzaTask = nome => async (...argomenti) => {
    if (!task || typeof task[nome] !== 'function') throw new Error(`to do non ancora collegati al database (${nome})`);
    return task[nome](...argomenti);
  };

  return {
    taskCollegati: Boolean(task) && PEZZI_TASK.every(n => typeof task[n] === 'function'),
    // Le colonne ci sono sempre: le crea il file SQL.
    async colonnaPresente(nome) { return nome === 'Titolo' || nome === 'DataPrevista'; },
    async cercaIntervento(idClient) {
      return (await righe('CercaIntervento', { IdClient: testoSql(idClient) }))[0] || null;
    },
    async cercaSegnalazione(idSegnalazione) {
      const r = (await righe('CercaSegnalazione', { IdSegnalazione: testoSql(idSegnalazione) }))[0];
      return r ? segnalazioneDaRiga(r) : null;
    },
    async elenco(dal) {
      return (await righe('Elenco', { Dal: istante(dal) })).map(segnalazioneDaRiga);
    },
    async storia(idSegnalazione) {
      return (await righe('Storia', { IdSegnalazione: testoSql(idSegnalazione) })).map(interventoDaRiga);
    },
    async fotoPresenti(id) {
      return (await righe('NomiFoto', { ID: intero(id) })).map(r => r.NomeFile);
    },
    async scaricaAllegato(id, nome) {
      const r = (await righe('LeggiFoto', { ID: intero(id), NomeFile: testoSql(nome) }))[0];
      return r ? Buffer.from(r.Contenuto) : null;
    },

    // Un passo intero. `p` lo prepara src/regole.js: testi già tagliati, foto in byte.
    async registraPasso(p) {
      const foto = {};
      p.foto.forEach((f, i) => {
        foto[`Foto${i + 1}Nome`] = testoSql(f.nome);
        foto[`Foto${i + 1}`] = byte(f.byte);
      });
      return esitoDi('RegistraPasso', {
        IdClient: testoSql(p.idClient),
        IdSegnalazione: testoSql(p.idSegnalazione),
        Azione: testoSql(p.azione),
        Operatore: testoSql(p.operatore),
        PassaA: testoSql(p.passaA),
        Testo: testoSql(p.testo),
        DataIntervento: istante(istanteDi(p.dataIntervento, { ora: ora(), registra })),
        DataPrevista: { tipo: 'Date', valore: p.dataPrevista ? new Date(`${p.dataPrevista}T00:00:00Z`) : null },
        IdDispositivo: testoSql(p.idDispositivo),
        VersioneApp: testoSql(p.versioneApp),
        Title: testoSql(p.title),
        Titolo: testoSql(p.titolo),
        Commessa: testoSql(p.commessa),
        Ambito: testoSql(p.ambito),
        Piano: testoSql(p.piano),
        Unita: testoSql(p.unita),
        ParteComune: testoSql(p.parteComune),
        ...foto,
      });
    },
    async registraFoto(p) {
      return esitoDi('RegistraFoto', {
        IdClient: testoSql(p.idClient),
        IdSegnalazione: testoSql(p.idSegnalazione),
        IdPasso: testoSql(p.idPasso),
        Operatore: testoSql(p.operatore),
        DataIntervento: istante(istanteDi(p.dataIntervento, { ora: ora(), registra })),
        IdDispositivo: testoSql(p.idDispositivo),
        VersioneApp: testoSql(p.versioneApp),
        NomeFile: testoSql(p.nome),
        Contenuto: byte(p.byte),
      });
    },

    // I to do. `registraTask(campi, segnalazione)` scrive task e legame in un colpo
    // solo (src/todo.js lo usa quando c'è): la procedura è dello schema dei task.
    cercaTask: senzaTask('cercaTask'),
    registraTask: senzaTask('registraTask'),
    aggiornaScadenza: senzaTask('aggiornaScadenza'),
    taskDellaSegnalazione: senzaTask('taskDellaSegnalazione'),
  };
}
