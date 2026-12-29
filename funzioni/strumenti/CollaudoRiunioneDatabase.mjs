// Collaudo delle foto «Per la riunione»: le regole VERE (src/riunione.js) sulle procedure
// VERE (RiunioneDatabase.sql), su un'istanza LocalDB di questo PC. La raccolta delle foto è
// quella in memoria. Dati inventati. Non gira con gli altri collaudi, perché LocalDB non c'è
// dappertutto:
//
//   sqllocaldb create RiunioneCollaudo 15.0        (una volta)
//   node funzioni/strumenti/CollaudoRiunioneDatabase.mjs [--guasto=N] [--sorgente=<cartella>]
//
// Crea il suo database, lo prova e lo toglie. `--guasto=N` rompe apposta il file SQL,
// `--sorgente` fa girare una copia guastata di src/: un collaudo che non diventa rosso non
// prova niente.
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import crypto from 'node:crypto';
import { apriPonte, eseguiFile } from './ponte-localdb.mjs';

const qui = path.dirname(fileURLToPath(import.meta.url));
const opzione = nome => (process.argv.find(a => a.startsWith(`--${nome}=`)) || '').split('=').slice(1).join('=');
const sorgente = opzione('sorgente') || path.join(qui, '..', 'src');
const da = file => import(pathToFileURL(path.join(sorgente, file)).href);
const { creaRiunione } = await da('riunione.js');
const { creaDatabaseRiunione } = await da('riunione-database.js');
const { creaMemoria } = await da('memoria.js');

const ISTANZA = 'RiunioneCollaudo';
const DATABASE = 'CollaudoRiunione';
const SQL = path.join(qui, 'RiunioneDatabase.sql');
const TOKEN = 'token-di-prova-lungo-abbastanza';

const sostituisci = (t, da_, a) => {
  if (!t.includes(da_)) throw new Error(`guasto non applicabile: manca «${da_.slice(0, 60)}»`);
  return t.replaceAll(da_, a);
};
const senzaUnico = t => sostituisci(t, 'CONSTRAINT UQ_RiunioneFoto_IdFoto UNIQUE', '');
const senzaBlocco = t => sostituisci(sostituisci(t, "@LockMode = 'Exclusive'", "@LockMode = 'Shared'"), 'riunione.Foto WITH (UPDLOCK)', 'riunione.Foto');
const RITENTATO = 'IF EXISTS (SELECT 1 FROM riunione.Cambi WHERE RigaFoto = @ID AND IdRichiesta = @IdRichiesta)';
const GUASTI = {
  // Le guardie sulla riga doppia sono due, il codice unico e il blocco: la 1 le toglie insieme.
  1: t => senzaBlocco(senzaUnico(t)),
  '1a': senzaUnico,
  '1b': senzaBlocco,
  // Il segno ritentato rimette un segno tolto. Senza il controllo resta il vincolo sulla storia, che
  // darebbe errore: si toglie anche quello.
  2: t => sostituisci(sostituisci(t, RITENTATO, 'IF 1 = 0'), 'CONSTRAINT UQ_RiunioneCambi_Richiesta UNIQUE (RigaFoto, IdRichiesta)', 'CONSTRAINT CK_RiunioneCambi_Niente CHECK (ID > 0)'),
  // «Vista» ripetuta riscrive il giorno.
  3: t => sostituisci(t, "IF @ID IS NULL OR @Tolta IS NOT NULL SET @Esito = N'foto_non_segnata';\n        ELSE IF @Vista IS NOT NULL SET @Esito = N'gia_vista';", "IF @ID IS NULL OR @Tolta IS NOT NULL SET @Esito = N'foto_non_segnata';"),
  // Un «altro nome» di commessa passa per un cantiere.
  4: t => sostituisci(t, ' AND AltroNomeDi IS NULL', ''),
  5: t => sostituisci(t, 'GRANT EXECUTE ON riunione.Cerca TO riunione_app;', 'GRANT EXECUTE ON riunione.Cerca TO riunione_app;\nGRANT SELECT ON riunione.Foto TO riunione_app;'),
  6: t => sostituisci(t, "THROW 61030, 'La storia delle foto per la riunione non si modifica e non si cancella.', 1;", 'RETURN;'),
  // Una vista si toglie: sparirebbe dallo storico.
  7: t => sostituisci(sostituisci(t, "        ELSE IF @Vista IS NOT NULL SET @Esito = N'gia_vista';\n        ELSE IF @Tolta IS NOT NULL SET @Esito = N'gia_tolta';", "        ELSE IF @Tolta IS NOT NULL SET @Esito = N'gia_tolta';"),
    '    CONSTRAINT CK_RiunioneFoto_Una CHECK (VistaIl IS NULL OR ToltaIl IS NULL)\n', '    CONSTRAINT CK_RiunioneFoto_Una CHECK (ID > 0)\n'),
  8: t => sostituisci(t, "ELSE IF @DiPrima <> @Codice SET @Esito = N'cantiere_diverso';", ''),
  // Le nuove in fondo.
  9: t => sostituisci(t, 'ORDER BY SegnataIl DESC, ID DESC;', 'ORDER BY SegnataIl, ID;'),
  // Il secondo che segna prende il posto del primo.
  10: t => sostituisci(t, 'UPDATE riunione.Foto SET Riga = @Riga WHERE ID = @ID;', 'UPDATE riunione.Foto SET Riga = @Riga, SegnataDa = @Chi, SegnataIl = @Quando WHERE ID = @ID;'),
  // L'annullo ritentato riporta fra le da vedere una foto vista di nuovo.
  12: t => sostituisci(sostituisci(t, `${RITENTATO} SET @Esito = N'gia_presente';\n        ELSE IF @ID IS NULL OR`, "IF 1 = 0 SET @Esito = N'gia_presente';\n        ELSE IF @ID IS NULL OR"), 'CONSTRAINT UQ_RiunioneCambi_Richiesta UNIQUE (RigaFoto, IdRichiesta)', 'CONSTRAINT CK_RiunioneCambi_Niente CHECK (ID > 0)'),
  // L'annullo non lascia traccia.
  13: t => sostituisci(t, "            INSERT INTO riunione.Cambi (RigaFoto, IdRichiesta, Cambio, Chi, Quando) VALUES (@ID, @IdRichiesta, N'rimessa', @Chi, @Ora);\n", ''),
  // Una tolta si rimette: tornerebbe senza che nessuno l'abbia segnata.
  14: t => sostituisci(t, "ELSE IF @ID IS NULL OR @Tolta IS NOT NULL SET @Esito = N'foto_non_segnata';\n        ELSE IF @Vista IS NULL SET @Esito = N'gia_da_vedere';", "ELSE IF @ID IS NULL SET @Esito = N'foto_non_segnata';"),
  // Le tolte restano nell'elenco.
  11: t => sostituisci(t, 'VistaIl IS NULL AND ToltaIl IS NULL AND', 'VistaIl IS NULL AND'),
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

let contatore = 0;
const nuovoId = () => { contatore += 1; return crypto.createHash('sha256').update(`riunione ${contatore}`).digest('hex').slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5'); };
const JPEG = n => Buffer.concat([Buffer.from([0xFF, 0xD8, 0xFF, 0xE0]), Buffer.from(`foto ${n}`), Buffer.from([0xFF, 0xD9])]);
const registro = [];
const registra = (passo, e) => registro.push(`${passo}: ${e && e.message}`);
// Chi firma lo dice il campo `chi`: la firma e i permessi li provano i collaudi delle funzioni.
const identita = {
  async verifica(d) { return { riga: { chi: d.chi } }; },
  async contestoDi(riga) { return { registrato: true, firma: riga.chi, moduli: riga.chi === 'Riunione' ? [] : ['foto'] }; },
  async ultimoUso() {},
};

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
  await admin.interroga("INSERT INTO gruppo.Commesse (Codice, AltroNomeDi) VALUES (N'AAA', NULL), (N'CCC', NULL), (N'BBB1.1', NULL), (N'BBB', N'BBB1.1')");

  // --- A. Il file SQL -------------------------------------------------------------
  const oggetti = async () => (await admin.interroga("SELECT COUNT(*) AS N FROM sys.objects WHERE schema_id = SCHEMA_ID('riunione')")).righe[0].N;
  await eseguiFile(admin, SQL, cambia);
  const prima = await oggetti();
  const secondo = await eseguiFile(admin, SQL, cambia);
  caso('A1 il file si rilancia senza errori e senza oggetti nuovi', await oggetti() === prima, `${prima} oggetti, ${secondo.pezzi} pezzi`);
  const riscontro = Object.fromEntries(secondo.righe.map(r => [r.cosa, r.valore]));
  caso('A2 riscontro: 2 tabelle, 7 procedure, 1 trigger, 7 permessi, 0 oltre EXECUTE',
    uguali(riscontro, { tabelle: '2', procedure: '7', trigger: '1', permessi: '7', 'permessi oltre EXECUTE': '0', 'righe Foto': '0', 'righe Cambi': '0' }), JSON.stringify(riscontro));

  await admin.interroga('CREATE USER prova_app WITHOUT LOGIN; ALTER ROLE riunione_app ADD MEMBER prova_app;');
  const app = await apri({ utente: 'prova_app', connessioni: 4 });
  const archivio = creaDatabaseRiunione({ interroga: app.interroga });
  const raccolta = creaMemoria();
  const orologio = Date.parse('2026-12-29T15:00:00Z');
  const servizio = creaRiunione({ identita, archivio, raccolta, token: TOKEN, accesa: true, ora: () => orologio });
  const chiedi = (azione, parametri = {}, chi = 'Persona Uno') => servizio.gestisci({ token: TOKEN, azione, parametri, chi }, { registra });
  const segno = (idFoto, campi = {}) => ({ idFoto, commessa: 'AAA', riga: '', dataSegno: '2026-12-29T10:00:00+01:00', idRichiesta: nuovoId(), ...campi });
  const conta = async (tabella, dove = '1 = 1') => (await admin.interroga(`SELECT COUNT(*) AS N FROM riunione.${tabella} WHERE ${dove}`)).righe[0].N;
  const cambi = id => conta('Cambi', `RigaFoto IN (SELECT ID FROM riunione.Foto WHERE IdFoto = '${id}')`);
  const inElenco = async (chi = 'Persona Uno') => (await chiedi('elenco', {}, chi)).corpo.cantieri.flatMap(c => c.foto);
  const trova = async id => (await inElenco()).find(f => f.idFoto === id);
  const manda = (idFoto, commessa = 'AAA', giorniFa = 0) => {
    const ref = `/sites/Prova/FotoCantiere/${idFoto}.jpg`;
    raccolta.fileFoto.set(ref, JPEG(idFoto));
    raccolta.invii.foto.push({ IdClient: idFoto, Commessa: commessa, Fase: 'Murature', Operatore: 'Persona Uno', DataScatto: '20261229095500', Genere: 'foto', Created: new Date(orologio - giorniFa * 86400000).toISOString(), FileRef: ref, File: { Length: String(JPEG(idFoto).length) } });
  };

  const diretti = [];
  for (const t of ['Foto', 'Cambi']) for (const q of [`SELECT * FROM riunione.${t}`, `INSERT INTO riunione.${t} DEFAULT VALUES`, `UPDATE riunione.${t} SET Riga = N'x'`, `DELETE FROM riunione.${t}`]) diretti.push(await numeroErrore(() => app.interroga(q)));
  caso('A3 l\'app non tocca le tabelle: 8 negati su 8', diretti.every(n => n === 229), diretti.join(' '));

  // --- B. I casi della previsione ---------------------------------------------------
  const F1 = nuovoId();
  const s1 = segno(F1, { riga: 'diametro diverso dal progetto?' });
  manda(F1);
  const r1 = await chiedi('segna', s1);
  const v1 = await trova(F1);
  caso('B1 segnata e mandata: 1 riga, 1 cambio, 1 foto nell\'elenco con cantiere, autore, data e riga', r1.stato === 200 && r1.corpo.esito === 'ok' && await conta('Foto') === 1 && await cambi(F1) === 1
    && (await inElenco()).length === 1 && uguali([v1.commessa, v1.segnataDa, v1.segnataIl, v1.riga, v1.foto.stato, v1.foto.operatore, v1.foto.fase], ['AAA', 'Persona Uno', '2026-12-29T09:00:00.000Z', 'diametro diverso dal progetto?', 'arrivata', 'Persona Uno', 'Murature']), JSON.stringify(v1));
  const r2 = await chiedi('segna', s1);
  caso('B2 stesso segno due volte: gia_presente, sempre 1, 1, 1', r2.corpo.esito === 'gia_presente' && await conta('Foto') === 1 && await cambi(F1) === 1 && (await inElenco()).length === 1, `${r2.stato} ${r2.corpo.esito}, cambi ${await cambi(F1)}`);
  const r3 = await chiedi('segna', segno(F1, { riga: 'da vedere col progettista', dataSegno: '2026-12-29T11:00:00+01:00' }), 'Persona Due');
  const v3 = await trova(F1);
  caso('B3 la segna anche un altro: 1 riga, resta il primo, la riga scritta è l\'ultima, 2 cambi', r3.stato === 200 && r3.corpo.esito === 'gia_segnata' && await conta('Foto') === 1 && await cambi(F1) === 2
    && uguali([v3.segnataDa, v3.segnataIl, v3.riga], ['Persona Uno', '2026-12-29T09:00:00.000Z', 'da vedere col progettista']), JSON.stringify([v3.segnataDa, v3.segnataIl, v3.riga]));

  const F2 = nuovoId();
  await chiedi('segna', segno(F2, { dataSegno: '2026-12-29T11:00:00+01:00' }));
  const v2 = await trova(F2);
  caso('B4 senza rete: arrivato 5 ore dopo, vale l\'ora del tocco', v2.segnataIl === '2026-12-29T10:00:00.000Z', v2.segnataIl);
  caso('C1 il segno prima della foto: la riga c\'è e dice «non arrivata»', uguali(v2.foto, { stato: 'non_arrivata' }), JSON.stringify(v2.foto));
  const senzaFoto = await chiedi('foto', { idFoto: F2, formato: 'intera' }, 'Riunione');
  manda(F2);
  caso('C1 arrivata la foto, la stessa riga cambia da sé: 0 cambi in più', (await trova(F2)).foto.stato === 'arrivata' && senzaFoto.corpo.esito === 'foto_non_arrivata' && await cambi(F2) === 1);

  const F3 = nuovoId();
  manda(F3);
  const nonSegnata = await chiedi('foto', { idFoto: F3, formato: 'intera' }, 'Riunione');
  caso('B5 foto non segnata: 0 righe, non compare e da qui non si legge', await conta('Foto', `IdFoto = '${F3}'`) === 0 && !(await trova(F3)) && nonSegnata.stato === 404, `${nonSegnata.stato} ${nonSegnata.corpo.esito}`);

  const F4 = nuovoId();
  manda(F4, 'CCC', 30);
  await chiedi('segna', segno(F4, { commessa: 'ccc', dataSegno: '2026-11-29T10:00:00+01:00' }));
  const v4 = await trova(F4);
  const intera = await chiedi('foto', { idFoto: F4, formato: 'intera' }, 'Riunione');
  caso('C2 foto di 30 giorni: nell\'elenco, e si legge con gli stessi byte', v4.foto.stato === 'arrivata' && intera.stato === 200 && Buffer.compare(intera.binario, JPEG(F4)) === 0, `${v4.foto.arrivatoIl}, ${intera.stato}`);
  caso('D1 il cantiere si scrive con la grafia dell\'elenco', v4.commessa === 'CCC', v4.commessa);

  const elenco = (await chiedi('elenco', {}, 'Riunione')).corpo;
  caso('D2 l\'elenco è per cantiere, con le nuove per prime', uguali(elenco.cantieri.map(c => [c.commessa, c.foto.map(f => f.idFoto)]), [['AAA', [F2, F1]], ['CCC', [F4]]]), JSON.stringify(elenco.cantieri.map(c => [c.commessa, c.foto.length])));
  const solo = (await chiedi('elenco', { commessa: 'CCC' })).corpo;
  caso('D2 un cantiere solo', solo.totale === 1 && solo.cantieri[0].foto[0].idFoto === F4);

  // «Vista»: il giorno lo dà il server; per provare «il giorno dopo» si sposta indietro la prima.
  const vista1 = await chiedi('vista', { idFoto: F1 }, 'Riunione');
  await admin.interroga(`UPDATE riunione.Foto SET VistaIl = '2026-12-28T23:30:00' WHERE IdFoto = '${F1}'`);
  const vista2 = await chiedi('vista', { idFoto: F1 }, 'Persona Due');
  const storico = (await chiedi('storico', {}, 'Riunione')).corpo;
  caso('B6 «Vista»: esce dall\'elenco, resta nello storico col giorno italiano', vista1.corpo.esito === 'ok' && !(await trova(F1)) && uguali(storico.giorni.map(g => [g.giorno, g.foto.map(f => f.idFoto)]), [['2026-12-29', [F1]]]), JSON.stringify(storico.giorni.map(g => [g.giorno, g.foto.length])));
  caso('B6 «Vista» ripetuta: stesso giorno e stesso nome, 1 cambio solo', vista2.stato === 200 && uguali([vista2.corpo.esito, vista2.corpo.vistaIl, vista2.corpo.vistaDa], ['gia_vista', '2026-12-28T23:30:00.000Z', 'Riunione'])
    && await conta('Cambi', "Cambio = N'vista'") === 1, JSON.stringify(vista2.corpo));
  const [ieri, oggi] = [(await chiedi('storico', { giorno: '2026-12-28' })).corpo.totale, (await chiedi('storico', { giorno: '2026-12-29' })).corpo.totale];
  caso('B7 storico di un giorno: le 23:30 UTC del 28 sono il 29', ieri === 0 && oggi === 1, `il 28 ${ieri}, il 29 ${oggi}`);
  const rifiuti = [await chiedi('togli', { idFoto: F1, idRichiesta: nuovoId() }), await chiedi('segna', segno(F1)), await chiedi('vista', { idFoto: nuovoId() }), await chiedi('togli', { idFoto: nuovoId(), idRichiesta: nuovoId() })];
  caso('B8 una vista non si toglie e non si risegna; una mai segnata non si tocca', uguali(rifiuti.map(r => `${r.stato} ${r.corpo.esito}`), ['409 gia_vista', '409 gia_vista', '409 foto_non_segnata', '409 foto_non_segnata']) && (await chiedi('storico')).corpo.totale === 1,
    rifiuti.map(r => `${r.stato} ${r.corpo.esito}`).join('; '));

  // «Vista» toccata per errore: torna fra le da vedere, e nella storia restano tutte e due.
  const annulla = { idFoto: F1, idRichiesta: nuovoId() };
  const mai = [await chiedi('rimetti', { idFoto: nuovoId(), idRichiesta: nuovoId() }, 'Riunione'), await chiedi('rimetti', { idFoto: F2, idRichiesta: nuovoId() }, 'Riunione')];
  const rimessa = await chiedi('rimetti', annulla, 'Riunione');
  const tornata = await trova(F1);
  const nelloStorico = (await chiedi('storico')).corpo.totale;
  const ancora = await chiedi('rimetti', { idFoto: F1, idRichiesta: nuovoId() });
  const storiaF1 = async () => (await admin.interroga(`SELECT c.Cambio, c.Chi FROM riunione.Cambi c JOIN riunione.Foto f ON f.ID = c.RigaFoto WHERE f.IdFoto = '${F1}' ORDER BY c.ID`)).righe.map(r => `${r.Cambio} ${r.Chi}`);
  caso('B10 «Vista» annullata: torna nell\'elenco com\'era, esce dallo storico, la storia tiene vista e rimessa', rimessa.stato === 200 && uguali(rimessa.corpo, { esito: 'ok', idFoto: F1 }) && nelloStorico === 0
    && uguali([tornata && tornata.segnataDa, tornata && tornata.segnataIl, tornata && tornata.riga, tornata && 'vistaIl' in tornata], ['Persona Uno', '2026-12-29T09:00:00.000Z', 'da vedere col progettista', false])
    && uguali((await storiaF1()).slice(-2), ['vista Riunione', 'rimessa Riunione']), `${JSON.stringify(rimessa.corpo)} ${(await storiaF1()).join(', ')}`);
  caso('B11 annullare ciò che è da vedere non fa niente; una mai segnata è rifiutata', uguali([...mai, ancora].map(r => `${r.stato} ${r.corpo.esito}`), ['409 foto_non_segnata', '200 gia_da_vedere', '200 gia_da_vedere']) && (await storiaF1()).filter(x => x.startsWith('rimessa')).length === 1,
    [...mai, ancora].map(r => `${r.stato} ${r.corpo.esito}`).join('; '));
  const divista = await chiedi('vista', { idFoto: F1 }, 'Persona Due');
  await admin.interroga(`UPDATE riunione.Foto SET VistaIl = '2026-12-29T14:00:00' WHERE IdFoto = '${F1}'`);
  const tardi = await chiedi('rimetti', annulla, 'Riunione');
  caso('B12 vista di nuovo: vale il giorno nuovo, e l\'annullo vecchio ritentato non la riporta fuori', divista.corpo.esito === 'ok' && uguali([tardi.stato, tardi.corpo.esito, tardi.corpo.vistaDa], [200, 'gia_presente', 'Persona Due'])
    && !(await trova(F1)) && (await chiedi('storico', {})).corpo.totale === 1, `${divista.corpo.esito}, ${JSON.stringify(tardi.corpo)}`);

  // Una foto sparita dalla raccolta, e il segno che si toglie.
  raccolta.invii.foto.splice(raccolta.invii.foto.findIndex(f => f.IdClient === F2), 1);
  const conSparita = await inElenco('Riunione');
  caso('C3 foto tolta dalla raccolta: l\'elenco c\'è tutto, e lei dice «non arrivata»', uguali(conSparita.map(f => [f.idFoto, f.foto.stato]), [[F2, 'non_arrivata'], [F4, 'arrivata']]), JSON.stringify(conSparita.map(f => f.foto.stato)));
  const F5 = nuovoId();
  const vecchio = segno(F5);
  await chiedi('segna', vecchio);
  const togli = { idFoto: F5, idRichiesta: nuovoId() };
  const tolte = [await chiedi('togli', { idFoto: F2, idRichiesta: nuovoId() }), await chiedi('togli', togli), await chiedi('togli', togli), await chiedi('togli', { idFoto: F5, idRichiesta: nuovoId() }), await chiedi('vista', { idFoto: F5 }), await chiedi('rimetti', { idFoto: F5, idRichiesta: nuovoId() })];
  caso('C3 e il segno si toglie: fuori dall\'elenco, la riga resta con chi l\'ha tolta', uguali(tolte.map(r => `${r.stato} ${r.corpo.esito}`), ['200 ok', '200 ok', '200 gia_presente', '200 gia_tolta', '409 foto_non_segnata', '409 foto_non_segnata'])
    && !(await trova(F2)) && !(await trova(F5)) && await conta('Foto', `IdFoto = '${F2}' AND ToltaDa = N'Persona Uno'`) === 1, tolte.map(r => `${r.stato} ${r.corpo.esito}`).join('; '));
  const ritentato = await chiedi('segna', vecchio);
  const restaTolta = !(await trova(F5));
  const dinuovo = await chiedi('segna', segno(F5), 'Persona Due');
  const togliVecchio = await chiedi('togli', togli);
  caso('B9 il segno vecchio ritentato non la rimette; uno nuovo sì, e la tolta vecchia non la ritoglie', ritentato.corpo.esito === 'gia_presente' && restaTolta && dinuovo.corpo.esito === 'ok'
    && togliVecchio.corpo.esito === 'gia_presente' && (await trova(F5) || {}).segnataDa === 'Persona Due' && await conta('Foto', `IdFoto = '${F5}'`) === 1, `${ritentato.corpo.esito}, tolta ${restaTolta}, ${dinuovo.corpo.esito}, ${togliVecchio.corpo.esito}`);

  const primaDeiCantieri = await conta('Foto');
  const cantieri = [await chiedi('segna', segno(nuovoId(), { commessa: 'ZZZ' })), await chiedi('segna', segno(nuovoId(), { commessa: 'BBB' })), await chiedi('segna', segno(F4, { commessa: 'AAA' }))];
  caso('D3 cantiere fuori elenco, altro nome, o diverso da quello già segnato: rifiutati, 0 righe', uguali(cantieri.map(r => `${r.stato} ${r.corpo.esito}`), ['409 cantiere_sconosciuto', '409 cantiere_sconosciuto', '409 cantiere_diverso'])
    && await conta('Foto') === primaDeiCantieri && (await trova(F4)).commessa === 'CCC', cantieri.map(r => `${r.stato} ${r.corpo.esito}`).join('; '));

  // «Insieme» davvero: le quattro connessioni aspettano lo stesso istante e poi partono.
  let traguardo = '';
  const insieme = creaDatabaseRiunione({ interroga: (testo, p) => app.interroga(`WAITFOR TIME '${traguardo}'; ${testo}`, p) });
  const via = () => { const d = new Date(Date.now() + 500); traguardo = `${[d.getHours(), d.getMinutes(), d.getSeconds()].map(x => String(x).padStart(2, '0')).join(':')}.${String(d.getMilliseconds()).padStart(3, '0')}`; };
  const esiti = { ok: 0, gia_presente: 0, altro: 0 };
  const errori = {};
  const codici = [];
  for (let i = 0; i < 10; i += 1) {
    const p = { idFoto: nuovoId(), commessa: 'AAA', riga: '', chi: 'Persona Uno', quando: new Date(orologio), idRichiesta: nuovoId() };
    codici.push(p.idFoto);
    via();
    for (const r of await Promise.allSettled([1, 2, 3, 4].map(() => insieme.segna(p)))) {
      const e = r.status === 'fulfilled' ? r.value.esito : 'altro';
      esiti[e in esiti ? e : 'altro'] += 1;
      if (r.status !== 'fulfilled') { const quale = `${r.reason.number || ''} ${r.reason.message}`.slice(0, 80); errori[quale] = (errori[quale] || 0) + 1; }
    }
  }
  const scritte = await conta('Foto', `IdFoto IN (${codici.map(c => `'${c}'`).join(',')})`);
  caso('E1 lo stesso segno insieme da 4 connessioni, 10 volte: 10 righe, 10 ok, 30 gia_presente, 0 errori', scritte === 10 && uguali(esiti, { ok: 10, gia_presente: 30, altro: 0 }), `${scritte} righe, ${JSON.stringify(esiti)} ${JSON.stringify(errori)}`);

  const storia = [await numeroErrore(() => admin.interroga("UPDATE riunione.Cambi SET Chi = N'x'")), await numeroErrore(() => admin.interroga('DELETE FROM riunione.Cambi'))];
  caso('A4 la storia non si modifica, nemmeno da amministratore', uguali(storia, [61030, 61030]), storia.join(' '));
  const impronte = async () => {
    const r = {};
    for (const t of ['Foto', 'Cambi']) r[t] = (await admin.interroga(`SELECT COUNT(*) AS N, CONVERT(char(64), HASHBYTES('SHA2_256', ISNULL((SELECT * FROM riunione.${t} ORDER BY ID FOR XML RAW), '')), 2) AS H FROM riunione.${t}`)).righe[0];
    return r;
  };
  const [righePrima, oggettiPrima] = [await impronte(), await oggetti()];
  await eseguiFile(admin, SQL, cambia);
  const righeDopo = await impronte();
  caso('A5 rilanciato con le righe dentro: nessuna riga toccata, 0 oggetti nuovi', uguali(righePrima, righeDopo) && await oggetti() === oggettiPrima && righeDopo.Foto.N > 10, `Foto ${righeDopo.Foto.N}, Cambi ${righeDopo.Cambi.N}`);
} catch (e) {
  caso('il collaudo arriva in fondo', false, e.message);
} finally {
  await Promise.all(ponti.map(p => p.chiudi()));
  await master.interroga(TOGLI);
  await master.chiudi();
}
if (rossi && registro.length) console.log(`Registro delle regole:\n  ${registro.slice(-12).join('\n  ')}`);
console.log(`\n${verdi} verdi, ${rossi} rossi${guasto ? ` (guasto ${guasto})` : ''}`);
process.exitCode = rossi ? 1 : 0;
