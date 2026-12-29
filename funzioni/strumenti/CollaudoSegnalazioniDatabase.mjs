// Collaudo delle segnalazioni sul database: le regole VERE (src/regole.js) sulle
// procedure VERE (SegnalazioniDatabase.sql), su un'istanza LocalDB di questo PC. Dati
// inventati. Non gira con gli altri collaudi, perché LocalDB non c'è dappertutto:
//
//   sqllocaldb create SegnalazioniCollaudo 15.0        (una volta)
//   node funzioni/strumenti/CollaudoSegnalazioniDatabase.mjs [--guasto=N] [--sorgente=<cartella>] [--sql=<file>]
//
// Crea il suo database, lo prova e lo toglie. Le sezioni A e B sono quelle della
// previsione. `--guasto=N` rompe apposta il file SQL e `--sorgente` fa girare una copia
// guastata di src/ (`--sql` un altro file SQL, per esempio quello di prima): un collaudo
// che non diventa rosso non prova niente.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';
import { apriPonte, eseguiFile } from './ponte-localdb.mjs';

const qui = path.dirname(fileURLToPath(import.meta.url));
const opzione = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const sorgente = opzione('sorgente') || path.join(qui, '..', 'src');
const da = file => import(pathToFileURL(path.join(sorgente, file)).href);
const { riceviPasso, leggi } = await da('regole.js');
const { idTaskDi } = await da('todo.js');
const { creaMemoria } = await da('memoria.js');
const { creaDatabaseSegnalazioni, cifreItaliane } = await da('segnalazioni-database.js');
const { creaArchivioSegnalazioni } = await da('archivio-segnalazioni.js');

const ISTANZA = 'SegnalazioniCollaudo';
const DATABASE = 'CollaudoSegnalazioni';
const SQL = opzione('sql') || path.join(qui, 'SegnalazioniDatabase.sql');
const TOKEN = 'token-di-prova-lungo-abbastanza';

const sostituisci = (t, da_, a) => {
  if (!t.includes(da_)) throw new Error(`guasto non applicabile: manca «${da_.slice(0, 60)}»`);
  return t.replaceAll(da_, a);
};
const SEGNO = "IF ISNULL((SELECT TOP (1) Fatto FROM segnalazioni.CopiaIniziale ORDER BY ID DESC), N'') <> N'confermata'";
const senzaUnico = t => sostituisci(t, 'CONSTRAINT UQ_Interventi_IdClient UNIQUE', '');
const senzaBlocco = t => sostituisci(sostituisci(t, "@LockMode = 'Exclusive'", "@LockMode = 'Shared'"), 'segnalazioni.Segnalazioni WITH (UPDLOCK)', 'segnalazioni.Segnalazioni');
// Le guardie sull'invio doppio sono tre: il codice unico, il blocco per segnalazione e la riga presa
// in modifica. Toltane una le altre bastano a non fare doppie (al più qualche errore, che si ritenta):
// la 1 le toglie tutte, e solo così le righe doppie si vedono. 1a e 1b dicono cosa regge da solo.
const GUASTI = {
  1: t => senzaBlocco(senzaUnico(t)),
  '1a': senzaUnico,
  '1b': senzaBlocco,
  2: t => sostituisci(t, '            INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, IdPasso, Contenuto, Impronta)\n            SELECT', '            COMMIT TRANSACTION; BEGIN TRANSACTION;\n            INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, IdPasso, Contenuto, Impronta)\n            SELECT'),
  5: t => sostituisci(t, SEGNO, 'IF 1 = 0'),
  7: t => `${t}\nGO\nGRANT SELECT ON segnalazioni.Segnalazioni TO segnalazioni_app;\n`,
  8: t => sostituisci(t, "@Vera <> UPPER(@Impronta)", '1 = 0'),
};
const guasto = opzione('guasto');
if (guasto && !GUASTI[guasto]) throw new Error(`guasto sconosciuto: ${guasto}`);
const cambia = t => (guasto ? GUASTI[guasto](t.replace(/\r\n/g, '\n')) : t);

let verdi = 0;
let rossi = 0;
function caso(nome, vero, dettaglio = '') {
  if (vero) verdi += 1; else rossi += 1;
  console.log(`${vero ? 'VERDE' : 'ROSSO'} ${nome}${dettaglio !== '' ? ` — ${dettaglio}` : ''}`);
}
const uguali = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function numeroErrore(f) {
  try { await f(); return 0; } catch (e) { return e.number || -1; }
}

// Una persona inventata che può tutto: chi può cosa lo provano gli altri collaudi.
const identita = {
  async perInvio(d) {
    return { contesto: { firma: String(d.operatore || ''), moduli: ['segnalazioni'], ruoli: ['firma', 'riceve', 'apre', 'coordina', 'todo'], supervisiona: ['segnalazioni'] } };
  },
  async segnaSenzaRegistrazione() {},
  async destinatariSegnalazioni() { return ['Persona Uno', 'Persona Due', 'Riunione']; },
};
const registro = [];
const registra = (passo, e) => registro.push(`${passo}: ${e && e.message}`);
const JPEG = n => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.from(`foto ${n}`), Buffer.from([0xFF, 0xD9])]);
let contatore = 0;
const nuovoId = () => { contatore += 1; return crypto.createHash('sha256').update(`collaudo ${contatore}`).digest('hex').slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); };
const passo = campi => ({
  token: TOKEN, azione: 'apertura', idClient: nuovoId(), operatore: 'Persona Uno', passaA: '', testo: 'testo inventato', titolo: 'Titolo inventato',
  commessa: 'AAA', ambito: 'Alloggio', piano: 'P1', unita: '1A', parteComune: '', dataIntervento: '2026-12-01T10:00:00+01:00',
  idDispositivo: 'dispositivo-1', versioneApp: '0.75.0', foto: [], ...campi,
});
const foto = (idSegnalazione, idPasso, campi = {}) => {
  const id = nuovoId();
  return { token: TOKEN, azione: 'foto', idClient: id, idSegnalazione, idPasso, operatore: 'Persona Uno', dataIntervento: '2026-12-01T10:00:00+01:00',
    idDispositivo: 'dispositivo-1', versioneApp: '0.75.0', foto: [{ nome: id, contenutoBase64: JPEG(id).toString('base64') }], ...campi };
};

// --- Il database ------------------------------------------------------------------
const master = await apriPonte({ istanza: ISTANZA, database: 'master' });
const TOGLI = `IF DB_ID('${DATABASE}') IS NOT NULL BEGIN ALTER DATABASE ${DATABASE} SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE ${DATABASE}; END`;
await master.interroga(TOGLI);
await master.interroga(`CREATE DATABASE ${DATABASE}`);
const ponti = [];
const apri = async opzioni => { const p = await apriPonte({ istanza: ISTANZA, database: DATABASE, ...opzioni }); ponti.push(p); return p; };

try {
  const admin = await apri({});
  await admin.interroga("EXEC('CREATE SCHEMA gruppo')");
  await admin.interroga('CREATE TABLE gruppo.Commesse (Codice nvarchar(20) NOT NULL PRIMARY KEY, AltroNomeDi nvarchar(20) NULL)');
  await admin.interroga("INSERT INTO gruppo.Commesse (Codice, AltroNomeDi) VALUES (N'AAA', NULL), (N'MAR', NULL), (N'BBB1.1', NULL), (N'BBB', N'BBB1.1')");

  // --- A. SQL ---------------------------------------------------------------------
  const oggetti = async () => (await admin.interroga("SELECT COUNT(*) AS N FROM sys.objects WHERE schema_id = SCHEMA_ID('segnalazioni')")).righe[0].N;
  await eseguiFile(admin, SQL, cambia);
  const prima = await oggetti();
  const secondo = await eseguiFile(admin, SQL, cambia);
  caso('A1 il file si rilancia senza errori e senza oggetti nuovi', await oggetti() === prima, `${prima} oggetti, ${secondo.pezzi} pezzi`);
  const riscontro = Object.fromEntries(secondo.righe.map(r => [r.cosa, r.valore]));
  caso('A2 riscontro del file: 5 tabelle, 14 procedure, 1 vista, 1 trigger, 15 permessi', riscontro.tabelle === '5' && riscontro.copia === 'non confermata' && riscontro.procedure === '14'
    && riscontro.viste === '1' && riscontro.trigger === '1' && riscontro.permessi === '15' && riscontro['permessi DELETE'] === '0', JSON.stringify(riscontro));
  const permessi = (await admin.interroga(`SELECT r.name AS Ruolo, p.permission_name AS Permesso, o.type AS Tipo, COUNT(*) AS N FROM sys.database_permissions p
    JOIN sys.database_principals r ON r.principal_id = p.grantee_principal_id JOIN sys.objects o ON o.object_id = p.major_id
    WHERE o.schema_id = SCHEMA_ID('segnalazioni') GROUP BY r.name, p.permission_name, o.type ORDER BY r.name, p.permission_name`)).righe
    .map(r => `${r.Ruolo} ${r.Permesso} ${r.Tipo.trim()} ${r.N}`);
  caso('A2 permessi: solo EXECUTE per app e foto, SELECT su una vista per i task',
    uguali(permessi, ['segnalazioni_app EXECUTE P 8', 'segnalazioni_foto EXECUTE P 6', 'segnalazioni_task SELECT V 1']), permessi.join('; '));

  for (const r of ['app', 'foto', 'task']) await admin.interroga(`CREATE USER prova_${r} WITHOUT LOGIN; ALTER ROLE segnalazioni_${r} ADD MEMBER prova_${r};`);
  const app = await apri({ utente: 'prova_app', connessioni: 4 });
  const giroFoto = await apri({ utente: 'prova_foto' });
  const giroTask = await apri({ utente: 'prova_task' });
  const archivio = { ...creaDatabaseSegnalazioni({ interroga: app.interroga, registra }) };
  const manda = d => riceviPasso(d, archivio, { token: TOKEN, identita, registra });
  const chiedi = d => leggi({ token: TOKEN, operatore: 'Persona Uno', ...d }, archivio, { token: TOKEN, identita, registra });
  const conta = async (tabella, dove = '1 = 1') => (await admin.interroga(`SELECT COUNT(*) AS N FROM segnalazioni.${tabella} WHERE ${dove}`)).righe[0].N;

  // B7 per primo: la tabella e' ancora vuota.
  const suVuota = [];
  for (const d of [passo({ idSegnalazione: nuovoId() }), passo({ idSegnalazione: nuovoId(), azione: 'chiusura' }), foto(nuovoId(), nuovoId())]) suVuota.push(await manda(d));
  const elencoVuoto = await chiedi({});
  caso('B7 tabella vuota: passi, foto ed elenco rispondono 500, mai «sconosciuta»', suVuota.every(r => r.stato === 500) && elencoVuoto.stato === 500 && await conta('Segnalazioni') === 0,
    [...suVuota, elencoVuoto].map(r => `${r.stato} ${r.corpo.esito}`).join('; '));

  // Il seme: una riga «dalla lista», come dopo la copia. E' anche il passo rimasto a meta' di B9.
  const SEME = nuovoId();
  const MEZZO = nuovoId();
  await admin.interroga(`SET IDENTITY_INSERT segnalazioni.Segnalazioni ON;
    INSERT INTO segnalazioni.Segnalazioni (ID, IdSegnalazione, IdClient, Commessa, ApertaDa, ApertaIl, Stato, ToccaA, NumeroFoto, DaLista, Modified)
    VALUES (14, @S, @C, N'AAA', N'Persona Uno', '2026-11-21T08:00:00', N'Chiusa', NULL, 1, 1, '2026-11-22T08:00:00');
    SET IDENTITY_INSERT segnalazioni.Segnalazioni OFF;
    SET IDENTITY_INSERT segnalazioni.Interventi ON;
    INSERT INTO segnalazioni.Interventi (ID, IdSegnalazione, RigaSegnalazione, IdClient, Azione, DataIntervento, DaLista) VALUES (91, @S, 14, @A, N'apertura', '2026-11-21T08:00:00', 1);
    SET IDENTITY_INSERT segnalazioni.Interventi OFF;
    INSERT INTO segnalazioni.Foto (RigaSegnalazione, NomeFile, Contenuto, Impronta, DaLista) VALUES (14, LEFT(@C, 8) + N'-1.jpg', 0x01, CONVERT(char(64), HASHBYTES('SHA2_256', 0x01), 2), 1);`,
  { S: SEME, C: MEZZO, A: nuovoId() });

  // K1: le righe ci sono, il segno di copia confermata no. L'app non deve rispondere niente.
  const nonConfermate = [];
  for (const d of [passo({ idSegnalazione: SEME, azione: 'riapertura', passaA: 'Persona Due' }), passo({ idSegnalazione: nuovoId(), azione: 'chiusura' }), foto(nuovoId(), nuovoId())]) nonConfermate.push(await manda(d));
  for (const d of [{}, { idSegnalazione: SEME }, { foto: 'segnalazione', idSegnalazione: SEME }]) nonConfermate.push(await chiedi(d));
  caso('K1 copia non confermata: passi, foto, elenco e storia rispondono 500, mai «sconosciuta» né una storia vuota', nonConfermate.every(r => r.stato === 500) && await conta('Interventi') === 1,
    nonConfermate.map(r => `${r.stato} ${r.corpo.esito}`).join('; '));
  await admin.interroga("IF OBJECT_ID('segnalazioni.CopiaIniziale') IS NOT NULL INSERT INTO segnalazioni.CopiaIniziale (Fatto, Segnalazioni, Interventi, Foto) VALUES (N'confermata', 1, 1, 1)");

  const diretti = [];
  for (const q of ['SELECT * FROM segnalazioni.Segnalazioni', "INSERT INTO segnalazioni.Codifica (RigaSegnalazione) VALUES (14)", "UPDATE segnalazioni.Segnalazioni SET Stato = N'Aperta'", 'DELETE FROM segnalazioni.Foto']) {
    diretti.push(await numeroErrore(() => app.interroga(q)));
  }
  caso('A3 l\'app non tocca le tabelle: SELECT, INSERT, UPDATE, DELETE negati', diretti.every(n => n === 229), diretti.join(' '));
  // Tutte le procedure, le viste e le tabelle dello schema, prese dal database: ciò che il ruolo non ha deve
  // essere negato (229). Senza parametri: il permesso si guarda prima dei parametri che mancano.
  const oggettiDi = async tipo => (await admin.interroga(`SELECT name FROM sys.objects WHERE schema_id = SCHEMA_ID('segnalazioni') AND type = '${tipo}' ORDER BY name`)).righe.map(r => r.name);
  const [tutteLeProcedure, tutteLeViste, tutteLeTabelle] = [await oggettiDi('P'), await oggettiDi('V'), await oggettiDi('U')];
  const concesse = nome => (nome.startsWith('Giro') || nome.startsWith('Segna') ? 'foto' : 'app');
  const negati = { procedure: 0, viste: 0, tabelle: 0 };
  const passati = [];
  for (const [ruolo, chi] of [['app', app], ['foto', giroFoto], ['task', giroTask]]) {
    const prove = [
      ...tutteLeProcedure.filter(p => concesse(p) !== ruolo).map(p => ['procedure', `EXEC segnalazioni.${p}`]),
      ...tutteLeViste.filter(() => ruolo !== 'task').map(v => ['viste', `SELECT * FROM segnalazioni.${v}`]),
      ...tutteLeTabelle.map(t => ['tabelle', `SELECT * FROM segnalazioni.${t}`]),
    ];
    for (const [cosa, testo] of prove) {
      const e = await numeroErrore(() => chi.interroga(testo));
      if (e === 229) negati[cosa] += 1; else passati.push(`${ruolo}: ${testo} (${e})`);
    }
  }
  caso('A4 ogni ruolo solo il suo mestiere: negate 28 procedure, 2 viste, 15 tabelle', passati.length === 0 && uguali(negati, { procedure: 28, viste: 2, tabelle: 15 }), `${JSON.stringify(negati)} ${passati.join('; ')}`);
  const stati = (await giroTask.interroga('SELECT * FROM segnalazioni.StatoPerTask')).righe;
  caso('A4 il giro dei task legge lo stato, e niente altro', stati.length === 1 && uguali(Object.keys(stati[0]), ['ID', 'IdSegnalazione', 'Stato', 'ChiusaIl', 'Modified']));
  const storia = [await numeroErrore(() => admin.interroga("UPDATE segnalazioni.Interventi SET Testo = N'x'")), await numeroErrore(() => admin.interroga('DELETE FROM segnalazioni.Interventi'))];
  caso('A5 la storia non si modifica, nemmeno da amministratore', uguali(storia, [58030, 58030]) && await conta('Interventi') === 1, storia.join(' '));

  // --- B. Passi e foto ------------------------------------------------------------
  const memoria = creaMemoria();
  const S1 = nuovoId();
  const apertura = passo({ idSegnalazione: S1, passaA: 'Persona Due', dataPrevista: '2026-12-14', dataIntervento: '2026-10-24T09:15:30+02:00' });
  const vecchia = passo({ idSegnalazione: S1, azione: 'passaggio', passaA: 'Persona Uno', testo: 'con foto dentro', dataIntervento: '2026-10-26T09:00:00+01:00' });
  vecchia.foto = [1, 2, 3].map(n => ({ nome: `${vecchia.idClient.slice(0, 8)}-${n}`, contenutoBase64: JPEG(`v${n}`).toString('base64') }));
  const sequenza = [apertura, foto(S1, apertura.idClient), foto(S1, apertura.idClient), vecchia,
    passo({ idSegnalazione: S1, azione: 'chiusura', testo: 'fatto' }), foto(S1, vecchia.idClient),
    passo({ idSegnalazione: S1, azione: 'chiusura' }), passo({ idSegnalazione: S1, azione: 'riapertura', passaA: 'Persona Due', dataPrevista: '2027-04-02', dataIntervento: '2027-03-29T07:30:00+02:00' }),
    passo({ idSegnalazione: S1, azione: 'riapertura' }), passo({ idSegnalazione: S1, azione: 'passaggio', passaA: 'Nessuno' }),
    passo({ idSegnalazione: nuovoId(), azione: 'passaggio', passaA: 'Persona Due' }), foto(nuovoId(), apertura.idClient), apertura];
  const secondi = [passo({ idSegnalazione: S1, azione: 'chiusura', testo: 'di nuovo' }), passo({ idSegnalazione: S1, azione: 'passaggio', passaA: 'Persona Due' }), passo({ idSegnalazione: nuovoId(), azione: 'riapertura', passaA: 'Persona Due' }),
    passo({ idSegnalazione: nuovoId(), azione: 'chiusura' })];
  const risposte = { lista: [], database: [] };
  for (const d of sequenza) {
    risposte.lista.push(await riceviPasso(d, memoria, { token: TOKEN, identita, registra }));
    risposte.database.push(await manda(d));
  }
  const senzaId = r => JSON.stringify({ ...r, corpo: { ...r.corpo, id: undefined } });
  caso('B1 stesse risposte da lista e database', risposte.lista.every((r, i) => senzaId(r) === senzaId(risposte.database[i])),
    risposte.database.map(r => `${r.stato} ${r.corpo.esito}`).join('; '));
  caso('B6 i rifiuti: già chiusa, già aperta, destinatario, sconosciuta (passo e foto)',
    uguali([6, 8, 9, 10, 11].map(i => risposte.database[i].corpo.esito), ['gia_chiusa', 'gia_aperta', 'destinatario_non_ammesso', 'segnalazione_sconosciuta', 'segnalazione_sconosciuta']));
  const daMemoria = async d => (await leggi({ token: TOKEN, operatore: 'Persona Uno', ...d }, memoria, { token: TOKEN, identita, registra })).corpo;
  const trova = elenco => ({ ...elenco.segnalazioni.find(s => s.idSegnalazione === S1), id: 0 });
  const [e1, e2] = [trova(await daMemoria({})), trova((await chiedi({})).corpo)];
  caso('B1 stesso elenco', uguali(e1, e2), JSON.stringify(e2).slice(0, 160));
  const [h1, h2] = [(await daMemoria({ idSegnalazione: S1 })).interventi, (await chiedi({ idSegnalazione: S1 })).corpo.interventi];
  caso('B1 stessa storia', uguali(h1, h2) && h2.length === 7, `${h2.length} righe`);
  const [f1, f2] = [await daMemoria({ foto: 'segnalazione', idSegnalazione: S1 }), (await chiedi({ foto: 'segnalazione', idSegnalazione: S1 })).corpo];
  caso('B1 stesse foto, nello stesso ordine', uguali(f1.nomi, f2.nomi) && f2.totale === 6, `${f2.totale} foto`);
  const intera = await chiedi({ foto: 'segnalazione', idSegnalazione: S1, nome: f2.nomi[0], formato: 'intera' });
  caso('B1 la foto intera ha gli stessi byte', intera.binario && Buffer.compare(intera.binario, memoria.allegati.get(1).get(f2.nomi[0])) === 0);
  const nuove = (await admin.interroga('SELECT MIN(ID) AS S, (SELECT MIN(ID) FROM segnalazioni.Interventi WHERE DaLista = 0) AS I FROM segnalazioni.Segnalazioni WHERE DaLista = 0')).righe[0];
  caso('A6 le righe nuove partono da 10001', nuove.S === 10001 && nuove.I === 10001, `${nuove.S} ${nuove.I}`);

  const due6 = [];
  for (const d of secondi) due6.push([await riceviPasso(d, memoria, { token: TOKEN, identita, registra }), await manda(d)]);
  caso('B6 passaggio su una chiusa, riapertura e chiusura su una sconosciuta', due6.every(([a, b]) => senzaId(a) === senzaId(b))
    && uguali(due6.map(([, b]) => `${b.stato} ${b.corpo.esito}`), ['200 ok', '409 gia_chiusa', '409 segnalazione_sconosciuta', '409 segnalazione_sconosciuta']), due6.map(([, b]) => `${b.stato} ${b.corpo.esito}`).join('; '));

  const S2 = nuovoId();
  const doppio = passo({ idSegnalazione: S2 });
  const due = [await manda(doppio), await manda(doppio)];
  caso('B2 stesso passo due volte: 1 riga', due[0].corpo.esito === 'ok' && due[1].corpo.esito === 'gia_presente' && await conta('Interventi', `IdClient = '${doppio.idClient}'`) === 1);

  // «Insieme» davvero: le quattro connessioni aspettano lo stesso istante e poi partono.
  // Senza, il guasto 1 restava verde: le richieste arrivavano sfalsate di qualche millesimo.
  let traguardo = '';
  const insiemeAlVia = creaDatabaseSegnalazioni({ interroga: (testo, p) => app.interroga(`WAITFOR TIME '${traguardo}'; ${testo}`, p) });
  const via = () => { const d = new Date(Date.now() + 500); traguardo = `${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}.${String(d.getMilliseconds()).padStart(3, '0')}`; };
  const insieme = { ok: 0, gia_presente: 0, altro: 0 };
  const erroriInsieme = {};
  const codici = [];
  for (let i = 0; i < 10; i += 1) {
    // Metà aperture e metà passaggi: la riga della segnalazione c'è o non c'è ancora.
    const d = i % 2 ? passo({ idSegnalazione: S2, azione: 'passaggio', passaA: 'Persona Due' }) : passo({ idSegnalazione: nuovoId() });
    codici.push(d.idClient);
    // Il blocco va provato sulla procedura: le regole, prima, cercano già il doppione.
    const p = { idClient: d.idClient, idSegnalazione: d.idSegnalazione, azione: d.azione, operatore: d.operatore, passaA: d.passaA, testo: d.testo,
      dataIntervento: d.dataIntervento, idDispositivo: '', versioneApp: '', title: 't', titolo: 't', commessa: 'AAA', ambito: '', piano: '', unita: '', parteComune: '', foto: [] };
    via();
    for (const r of await Promise.allSettled([1, 2, 3, 4].map(() => insiemeAlVia.registraPasso(p)))) {
      const e = r.status === 'fulfilled' ? r.value.esito : 'altro';
      insieme[e in insieme ? e : 'altro'] += 1;
      if (r.status !== 'fulfilled') { const quale = `${r.reason.number || ''} ${r.reason.message}`.slice(0, 90); erroriInsieme[quale] = (erroriInsieme[quale] || 0) + 1; }
    }
  }
  const scritte = await conta('Interventi', `IdClient IN (${codici.map(c => `'${c}'`).join(',')})`);
  caso('B3 stesso passo insieme da 4 connessioni, 10 volte: 10 righe, nessuna doppia', scritte === 10, `${scritte} righe`);
  caso('B3 e le risposte: 10 «ok», 30 «già presente», 0 errori', insieme.ok === 10 && insieme.gia_presente === 30 && insieme.altro === 0, `${JSON.stringify(insieme)} ${JSON.stringify(erroriInsieme)}`);

  const S3 = nuovoId();
  const aperta3 = passo({ idSegnalazione: S3 });
  await manda(aperta3);
  const esitiFoto = [];
  for (let i = 0; i < 10; i += 1) esitiFoto.push(...await Promise.all([manda(foto(S3, aperta3.idClient)), manda(foto(S3, aperta3.idClient))]));
  const riga3 = (await admin.interroga(`SELECT ID, NumeroFoto FROM segnalazioni.Segnalazioni WHERE IdSegnalazione = '${S3}'`)).righe[0];
  caso('B4 due foto insieme, 10 volte: 20 foto e NumeroFoto 20', esitiFoto.every(r => r.corpo.esito === 'ok') && riga3.NumeroFoto === 20 && await conta('Foto', `RigaSegnalazione = ${riga3.ID}`) === 20, `NumeroFoto ${riga3.NumeroFoto}`);

  const S4 = nuovoId();
  const mezzo = { idClient: nuovoId(), idSegnalazione: S4, azione: 'apertura', operatore: 'Persona Uno', passaA: '', testo: 't', dataIntervento: '2026-12-01T10:00:00+01:00',
    idDispositivo: '', versioneApp: '', title: 't', titolo: 't', commessa: 'AAA', ambito: '', piano: '', unita: '', parteComune: '' };
  const errore = await numeroErrore(() => archivio.registraPasso({ ...mezzo, foto: [{ nome: 'aaaaaaaa-1.jpg', byte: JPEG(1) }, { nome: 'aaaaaaaa-2.jpg', byte: null }] }));
  const rimaste = await conta('Segnalazioni', `IdSegnalazione = '${S4}'`) + await conta('Interventi', `IdSegnalazione = '${S4}'`);
  const ripreso = await archivio.registraPasso({ ...mezzo, foto: [{ nome: 'aaaaaaaa-1.jpg', byte: JPEG(1) }, { nome: 'aaaaaaaa-2.jpg', byte: JPEG(2) }] });
  caso('B5 guasto a metà: niente di scritto, e il nuovo tentativo riesce', errore !== 0 && rimaste === 0 && ripreso.esito === 'ok' && ripreso.numeroFoto === 2, `errore ${errore}, righe rimaste ${rimaste}`);

  const fuori = nuovoId();
  const alias = nuovoId();
  await manda(passo({ idSegnalazione: fuori, commessa: 'ZZZ' }));
  await manda(passo({ idSegnalazione: alias, commessa: 'BBB' }));
  const daSistemare = (await admin.interroga(`SELECT CommessaDaSistemare AS D FROM segnalazioni.Segnalazioni WHERE IdSegnalazione IN ('${fuori}', '${alias}', '${S1}') ORDER BY Commessa`)).righe.map(r => Boolean(r.D));
  caso('B8 commessa fuori elenco o alias: entra, segnata da sistemare; in elenco no', uguali(daSistemare, [false, true, true]), daSistemare.join(' '));

  const completa = await manda(passo({ idClient: MEZZO, idSegnalazione: SEME, azione: 'chiusura', foto: [{ nome: `${MEZZO.slice(0, 8)}-1`, contenutoBase64: JPEG('m').toString('base64') }] }));
  const semeDopo = (await admin.interroga('SELECT NumeroFoto, Stato, (SELECT COUNT(*) FROM segnalazioni.Interventi WHERE RigaSegnalazione = 14) AS Passi FROM segnalazioni.Segnalazioni WHERE ID = 14')).righe[0];
  caso('B9 passo rimasto a metà nella lista: si completa, foto non contate due volte', completa.corpo.esito === 'ok' && uguali(semeDopo, { NumeroFoto: 1, Stato: 'Chiusa', Passi: 2 }), JSON.stringify(semeDopo));

  const ore = [
    ['2026-12-01T10:20:30+01:00', '20261201102030'], ['2026-08-05T10:20:30+02:00', '20260805102030'],
    ['2026-10-25T02:30:00+02:00', '20261025023000'], ['2026-10-25T02:30:00+01:00', '20261025023000'],
    ['2027-03-28T03:00:00+02:00', '20270328030000'], ['2026-12-01T10:20:30', '20261201102030'], ['2026-08-05T10:20:30', '20260805102030'],
  ];
  const lette = [];
  for (const [quando, attesa] of ore) {
    const s = nuovoId();
    await manda(passo({ idSegnalazione: s, dataIntervento: quando }));
    const r = (await chiedi({ idSegnalazione: s })).corpo.interventi[0].data;
    lette.push(r === attesa ? 'ok' : `${quando} → ${r}`);
  }
  caso('B10 le ore del telefono tornano uguali in ora italiana', lette.every(x => x === 'ok'), lette.join(' '));
  const primaDelleOre = registro.length;
  const impossibile = nuovoId();
  const adesso = Date.now();
  const rImpossibile = await manda(passo({ idSegnalazione: impossibile, dataIntervento: '2026-13-45T99:00:00+01:00' }));
  const arrivo = (await admin.interroga(`SELECT ApertaIl FROM segnalazioni.Segnalazioni WHERE IdSegnalazione = '${impossibile}'`)).righe[0];
  caso('B10 una data impossibile non perde il passo: ora d\'arrivo, annotata', rImpossibile.corpo.esito === 'ok' && Math.abs(arrivo.ApertaIl - adesso) < 60000 && registro.slice(primaDelleOre).some(x => x.startsWith('data_illeggibile')));

  const uguale = [];
  for (let i = 0; i < 14; i += 1) {
    const s = nuovoId();
    const mese = ['01', '03', '04', '07', '10', '11', '12'][i % 7];
    const cifre = `2026${mese}1${i % 10}0${i % 10}3015`;
    const estate = ['04', '07', '10'].includes(mese);
    await manda(passo({ idSegnalazione: s, dataIntervento: `${cifre.slice(0, 4)}-${cifre.slice(4, 6)}-${cifre.slice(6, 8)}T${cifre.slice(8, 10)}:30:15${estate ? '+02:00' : '+01:00'}` }));
    const riga = await archivio.cercaSegnalazione(s);
    uguale.push(idTaskDi(s, cifre, 1) !== '' && idTaskDi(s, riga.ApertaIl, 1) === idTaskDi(s, cifre, 1));
  }
  caso('B11 i codici dei task ricavati dal database sono quelli della lista', uguale.every(Boolean), `${uguale.filter(Boolean).length} su 14`);

  const conPiano = passo({ idSegnalazione: nuovoId(), commessa: 'MAR' });
  await manda(conPiano);
  const todo = await manda({ token: TOKEN, azione: 'todo', idClient: nuovoId(), idSegnalazione: conPiano.idSegnalazione, idPasso: conPiano.idClient, operatore: 'Persona Uno', assegnatario: 'segreteria@llitalia.com', perConto: '', scadenza: '' });
  const scheda = await chiedi({ idSegnalazione: S2 });
  caso('B12 to do senza i task nel database: 500 dal solo archivio, resta in coda; scheda leggibile', todo.stato === 500 && todo.corpo.esito === 'errore_lettura_task' && scheda.stato === 200 && scheda.corpo.todo === null, `${todo.stato} ${todo.corpo.esito}`);
  // E con l'interruttore: senza i task non si scrive niente, e si legge dal database vero.
  const conInterruttore = {};
  for (const posizione of ['database', 'fermo-database']) {
    const a = creaArchivioSegnalazioni({ posizione, lista: () => memoria, database: () => archivio, registra });
    const righePrima = await conta('Interventi');
    const r = await riceviPasso(passo({ idSegnalazione: nuovoId() }), a, { token: TOKEN, identita, registra });
    const elenco = (await leggi({ token: TOKEN, operatore: 'Persona Uno' }, a, { token: TOKEN, identita, registra })).corpo.segnalazioni;
    conInterruttore[posizione] = `${r.stato} ${r.corpo.esito}, righe nuove ${await conta('Interventi') - righePrima}, letta dal database ${elenco.some(s => s.idSegnalazione === conPiano.idSegnalazione)}`;
  }
  caso('G1 e G2 «database» senza i task e «fermo-database»: 503, 0 righe, si legge dal database', Object.values(conInterruttore).every(x => x === '503 archivio_fermo, righe nuove 0, letta dal database true'), JSON.stringify(conInterruttore));

  // --- E4 e le altre guardie del giro delle foto ----------------------------------
  const nomi = (await giroFoto.interroga('EXEC segnalazioni.GiroFotoNomi @ID = @ID', { ID: { tipo: 'Int', valore: riga3.ID } })).righe;
  const sbagliata = await numeroErrore(() => giroFoto.interroga('EXEC segnalazioni.SegnaCopiaFoto @IDFoto = @F, @Percorso = @P, @Impronta = @I', { F: { tipo: 'Int', valore: nomi[0].ID }, P: 'cartella finta\\a.jpg', I: 'A'.repeat(64) }));
  caso('E4 impronta sbagliata: copia non segnata', sbagliata === 58021 && await conta('Foto', 'PercorsoCopia IS NOT NULL') === 0, String(sbagliata));
  const troppe = await numeroErrore(() => giroFoto.interroga('EXEC segnalazioni.SegnaFotoArchiviate @ID = @ID, @FotoArchiviate = 21, @CartellaFoto = N\'x\'', { ID: { tipo: 'Int', valore: riga3.ID } }));
  caso('E4 foto archiviate più di quelle che ci sono: rifiutato', troppe === 58023, String(troppe));
  // A1 con le righe dentro: il file rilanciato non ne tocca nessuna.
  const impronte = async () => {
    const r = {};
    for (const t of tutteLeTabelle) r[t] = (await admin.interroga(`SELECT COUNT(*) AS N, CONVERT(char(64), HASHBYTES('SHA2_256', ISNULL((SELECT * FROM segnalazioni.${t} ORDER BY ID FOR XML RAW, BINARY BASE64), '')), 2) AS H FROM segnalazioni.${t}`)).righe[0];
    return r;
  };
  const [righePrima, oggettiPrima] = [await impronte(), await oggetti()];
  await eseguiFile(admin, SQL, cambia);
  const righeDopo = await impronte();
  caso('A1 rilanciato con le righe dentro: nessuna riga toccata, 0 oggetti nuovi', uguali(righePrima, righeDopo) && await oggetti() === oggettiPrima && righeDopo.Interventi.N > 40, Object.entries(righeDopo).map(([t, r]) => `${t} ${r.N}`).join(', '));
  caso('cifreItaliane di un vuoto è vuoto', cifreItaliane(null) === '' && cifreItaliane('') === '');

  // N. Il segno: conta l'ultima riga, e solo «confermata» fa rispondere l'app.
  const segna = fatto => numeroErrore(() => admin.interroga('INSERT INTO segnalazioni.CopiaIniziale (Fatto) VALUES (@F)', { F: fatto }));
  const daParte = path.join(path.dirname(SQL), 'SegnalazioniMettiDaParte.sql');
  const righeStoria = await conta('Interventi');
  const conSegno = {};
  const messeDaParte = {};
  for (const fatto of ['copiata', 'riportata', 'ritirata', 'confermata']) {
    const scritto = await segna(fatto);
    const risposteQui = [await manda(passo({ idSegnalazione: nuovoId(), azione: 'chiusura' })), await chiedi({}), await chiedi({ idSegnalazione: nuovoId() })];
    conSegno[fatto] = `${scritto} ${risposteQui.map(r => r.stato).join(' ')}`;
    if (fatto !== 'riportata') messeDaParte[fatto] = await numeroErrore(() => eseguiFile(admin, daParte));
  }
  caso('N1 con «copiata», «riportata» o «ritirata» l\'app riceve 500, mai «sconosciuta» né una storia vuota; con «confermata» risponde',
    uguali(conSegno, { copiata: '0 500 500 500', riportata: '0 500 500 500', ritirata: '0 500 500 500', confermata: '0 409 200 200' }) && await conta('Interventi') === righeStoria, JSON.stringify(conSegno));
  caso('N2 le righe nate qui e mai riportate non si mettono da parte, e le tabelle restano al loro posto',
    uguali(messeDaParte, { copiata: 58044, ritirata: 58044, confermata: 58042 }) && await conta('Interventi') === righeStoria, JSON.stringify(messeDaParte));
} catch (e) {
  caso('il collaudo arriva in fondo', false, e.message);
} finally {
  await Promise.all(ponti.map(p => p.chiudi()));
  await master.interroga(TOGLI);
  await master.chiudi();
}
if (rossi) console.log(`Registro delle regole:\n  ${registro.slice(-12).join('\n  ')}`);
console.log(`\n${verdi} verdi, ${rossi} rossi${guasto ? ` (guasto ${guasto})` : ''}`);
process.exitCode = rossi ? 1 : 0;
