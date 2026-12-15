// Il to do dalle segnalazioni (dalla 0.48.0, specifica 0.48.0 §2 e §4).
//
// PREVISIONE, scritta prima di girarlo (previsione 0.48.0 del 03/12/2026
// 13:55): lo stesso to do mandato due volte → 1 riga e 1 valore in TaskRif;
// il passaggio → riga -02; IdTask e Origine con la data della segnalazione;
// SNU, TN1 e MRS → todo_non_previsto e 0 righe; il nome senza indirizzo va a
// Paolo col nome nel titolo; un indirizzo fuori dalle scelte → 400; Scadenza
// testo di 8 cifre o assente; guasto sulla riga → TaskRif vuoto; guasto fra
// riga e TaskRif → al nuovo tentativo 1 riga e TaskRif scritto; scadenza
// cambiata: ok, valore di prima diverso → 409, Annullato → 409, etag cambiato
// → 409, nessun altro campo toccato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { riceviPasso as riceviPassoVero, leggi } from '../src/regole.js';
import { creaMemoria, SCELTE_TASK } from '../src/memoria.js';
import {
  idTaskDi, scadenzaValida, INDIRIZZI_TASK, COMMESSE_CON_PIANO, COMMESSE_SENZA_PIANO, titoloTodo,
} from '../src/todo.js';
import { identitaDiPrima } from './identita-di-prima.js';

// Dalla 0.63.0 (consegna §12) senza identità non chiude e non riapre nessuno:
// qui l'operatore è una persona registrata coi ruoli di prima (identita-di-prima.js).
const DI_PRIMA = identitaDiPrima();
const riceviPasso = (d, a, o = {}) => riceviPassoVero(d, a, { identita: DI_PRIMA, ...o });

const TOKEN = 'token-di-prova-lungo-abbastanza';
let contatore = 0;
const id = () => `id-${String(++contatore).padStart(8, '0')}`;
const SEG = 'a1b2c3d4-0000-4000-8000-000000000001';

async function apri(a, campi = {}) {
  const passo = {
    token: TOKEN, azione: 'apertura', idClient: id(), idSegnalazione: SEG, operatore: 'Paolo Sanzarello', passaA: '',
    titolo: 'Umidità e muffa', testo: 'muffa sul soffitto del bagno', commessa: 'MAR', ambito: 'Alloggio', piano: 'P1',
    unita: '1A', parteComune: '', dataIntervento: '2026-12-03T12:45:07+01:00', foto: [], ...campi,
  };
  const r = await riceviPasso(passo, a, { token: TOKEN });
  assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
  return passo;
}

function todo(passo, campi = {}) {
  return {
    token: TOKEN, azione: 'todo', idClient: id(), idSegnalazione: passo.idSegnalazione, idPasso: passo.idClient,
    operatore: passo.operatore, assegnatario: 'paolo.sanzarello@llitalia.com', perConto: '', scadenza: '20261215', ...campi,
  };
}
const manda = (a, d) => riceviPasso(d, a, { token: TOKEN });

test('IdTask: Segnalazione + 8 lettere o cifre dell\'id + data della segnalazione + -NN', () => {
  assert.equal(idTaskDi(SEG, '20261203124507', 1), 'Segnalazionea1b2c3d4202612031245-01');
  assert.equal(idTaskDi('prova-0290e1fa-32a3', '20261120195607', 2), 'Segnalazioneprova029202611201956-02');
  assert.equal(idTaskDi('ab-cd', '20261203124507', 1), '', 'meno di 8 lettere o cifre');
  assert.equal(idTaskDi(SEG, '2026120312', 1), '', 'data senza minuti');
});

test('Scadenza: testo di 8 cifre di un giorno che esiste, o niente', () => {
  assert.equal(scadenzaValida('20261215'), '20261215');
  assert.equal(scadenzaValida(''), '');
  assert.equal(scadenzaValida(undefined), '');
  for (const v of ['2026-12-15', '20261315', '20260230', '15122026', 20261215.5]) assert.equal(scadenzaValida(v), null, String(v));
});

test('apertura con il to do: una riga Pending coi campi del contratto, poi TaskRif', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const r = await manda(a, todo(p));
  assert.equal(r.stato, 200, JSON.stringify(r.corpo));
  assert.equal(r.corpo.idTask, 'Segnalazionea1b2c3d4202612031245-01');
  assert.equal(a.task.size, 1);
  const riga = [...a.task.values()][0];
  assert.equal(riga.Stato, 'Pending');
  assert.equal(riga.IdTaskPlanner, '');
  assert.equal(riga.Commessa, 'MAR');
  assert.equal(riga.Assegnatario, 'paolo.sanzarello@llitalia.com');
  assert.equal(riga.Scadenza, '20261215');
  assert.equal(typeof riga.Scadenza, 'string');
  assert.equal(riga.Origine, 'Segnalazione 202612031245', 'la data-ora della segnalazione, non quella dell\'invio');
  assert.equal(riga.Bucket, undefined, 'Bucket vuoto: vale Riunione');
  assert.equal(riga.Title, 'Umidità e muffa');
  assert.match(riga.Descrizione, /^MAR · alloggio 1A\n\nmuffa sul soffitto del bagno$/);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId, [riga.ID]);
  // Ordine delle scritture: prima la riga, poi TaskRif.
  assert.deepEqual(a.stato.scrittureTask.map(s => s.op), ['crea', 'taskrif']);
});

test('lo stesso to do mandato due volte (e da due tentativi diversi): una riga sola', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const d = todo(p);
  await manda(a, d);
  const r2 = await manda(a, d);
  const r3 = await manda(a, { ...d, idClient: id() });
  assert.equal(r2.stato, 200);
  assert.equal(r3.stato, 200);
  assert.equal(r3.corpo.nuova, false);
  assert.equal(a.task.size, 1);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId.length, 1);
  assert.equal(a.stato.scrittureTask.filter(s => s.op === 'taskrif').length, 1, 'TaskRif scritto una volta sola');
});

test('passaggio: secondo to do -02, TaskRif con due valori; la data resta quella della segnalazione', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  await manda(a, todo(p));
  const passaggio = {
    token: TOKEN, azione: 'passaggio', idClient: id(), idSegnalazione: SEG, operatore: 'Paolo Sanzarello', passaA: 'Domenico Caminiti',
    testo: '', commessa: 'MAR', dataIntervento: '2026-12-05T08:00:00+01:00', foto: [],
  };
  assert.equal((await manda(a, passaggio)).corpo.esito, 'ok');
  const r = await manda(a, todo(passaggio, { assegnatario: 'domenico.caminiti@llitalia.com', scadenza: '' }));
  assert.equal(r.corpo.idTask, 'Segnalazionea1b2c3d4202612031245-02');
  assert.equal(a.task.size, 2);
  const seconda = a.task.get(r.corpo.id);
  assert.equal(seconda.Assegnatario, 'domenico.caminiti@llitalia.com');
  assert.equal(seconda.Scadenza, undefined, 'senza data prevista (e senza «Entro il») la Scadenza non si scrive');
  assert.equal([...a.segnalazioni.values()][0].TaskRifId.length, 2);
});

// Decisione di Francesco del 15/12/2026 (0.66.7), che sostituisce quella del
// 03/12/2026 («nessuna scadenza alla nascita, la data si mette nella scheda»):
// la data prevista dell'intervento, se c'è, è la scadenza del to do. Nessun
// dato nuovo: l'app manda la data prevista col passo (`dataPrevista`, già
// accettata all'apertura) e la stessa data come `scadenza` del to do (già
// accettata dalla 0.48.0). Il flusso Power Automate legge la Scadenza di prima.
test('apertura con data prevista: DataPrevista nella segnalazione e la stessa data come Scadenza del to do', async () => {
  const a = creaMemoria();
  const p = await apri(a, { passaA: 'Domenico Caminiti', dataPrevista: '2026-12-22' });
  assert.equal([...a.segnalazioni.values()][0].DataPrevista, '2026-12-22T12:00:00Z', 'il server la accetta già all\'apertura');
  const r = await manda(a, todo(p, { assegnatario: 'domenico.caminiti@llitalia.com', scadenza: '20261222' }));
  assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
  assert.equal(a.task.get(r.corpo.id).Scadenza, '20261222');
});

// Decisione di Francesco del 03/12/2026 sul ritorno 0.48.0 (punto 3): «il to
// do si passa e si evolve». La riapertura crea un to do nuovo, col numero
// successivo, a chi tocca in quel momento; quello di prima non si riapre.
test('riapertura: un to do nuovo col numero successivo, a chi tocca adesso; il primo resta com\'è', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const primo = await manda(a, todo(p));
  const base = { token: TOKEN, idSegnalazione: SEG, testo: '', commessa: 'MAR', foto: [] };
  const chiusura = { ...base, azione: 'chiusura', idClient: id(), operatore: 'Paolo Sanzarello', passaA: '', dataIntervento: '2026-12-06T09:00:00+01:00' };
  assert.equal((await manda(a, chiusura)).corpo.esito, 'ok');
  a.task.get(primo.corpo.id).Stato = 'Creato';
  const riapertura = { ...base, azione: 'riapertura', idClient: id(), operatore: 'Francesco Lando', passaA: 'Rosario Incarbone', testo: 'perde ancora', dataIntervento: '2026-12-09T10:00:00+01:00' };
  assert.equal((await manda(a, riapertura)).corpo.esito, 'ok');
  const r = await manda(a, todo(riapertura, { perConto: 'Rosario Incarbone', scadenza: '20261220' }));
  assert.equal(r.corpo.esito, 'ok', JSON.stringify(r.corpo));
  assert.equal(r.corpo.idTask, 'Segnalazionea1b2c3d4202612031245-02', 'la chiusura non ha numero: la riapertura è il -02');
  assert.equal(a.task.size, 2);
  const riga = a.task.get(r.corpo.id);
  assert.equal(riga.Assegnatario, 'paolo.sanzarello@llitalia.com');
  assert.equal(riga.Title, 'Umidità e muffa — per Rosario Incarbone');
  assert.equal(riga.Stato, 'Pending');
  assert.equal(a.task.get(primo.corpo.id).Stato, 'Creato', 'il to do di prima non si tocca');
  assert.equal([...a.segnalazioni.values()][0].TaskRifId.length, 2);
  // E il passaggio dopo la riapertura è il -03.
  const passaggio = { ...base, azione: 'passaggio', idClient: id(), operatore: 'Paolo Sanzarello', passaA: 'Domenico Caminiti', dataIntervento: '2026-12-10T08:00:00+01:00' };
  assert.equal((await manda(a, passaggio)).corpo.esito, 'ok');
  const t = await manda(a, todo(passaggio, { assegnatario: 'domenico.caminiti@llitalia.com' }));
  assert.equal(t.corpo.idTask, 'Segnalazionea1b2c3d4202612031245-03');
});

test('chi non ha un indirizzo: il task va a Paolo col nome nel titolo', async () => {
  const a = creaMemoria();
  const p = await apri(a, { passaA: 'Rosario Incarbone' });
  const r = await manda(a, todo(p, { perConto: 'Rosario Incarbone' }));
  const riga = a.task.get(r.corpo.id);
  assert.equal(riga.Assegnatario, 'paolo.sanzarello@llitalia.com');
  assert.equal(riga.Title, 'Umidità e muffa — per Rosario Incarbone');
  assert.equal(titoloTodo({ Testo: 'x'.repeat(50) }, ''), `${'x'.repeat(40)}…`, 'senza titolo (0.45.0): l\'inizio del testo');
});

test('commessa senza piano o fuori elenco: nessuna riga, e il caso detto', async () => {
  for (const [commessa, motivo] of [['SNU', 'commessa_senza_piano'], ['TN1', 'commessa_senza_piano'], ['MRS', 'commessa_fuori_elenco']]) {
    const a = creaMemoria();
    const p = await apri(a, { commessa, idSegnalazione: `seg-${commessa.replace('.', '')}-0001` });
    const r = await manda(a, todo(p));
    assert.equal(r.stato, 200, commessa);
    assert.equal(r.corpo.esito, 'todo_non_previsto', commessa);
    assert.equal(r.corpo.motivo, motivo, commessa);
    assert.equal(a.task.size, 0, commessa);
    assert.equal(a.stato.scrittureTask.length, 0, commessa);
  }
  // Mai `Gruppo`, e le commesse con piano sono fra le scelte della colonna.
  assert.ok(!COMMESSE_CON_PIANO.includes('Gruppo'));
  for (const c of [...COMMESSE_CON_PIANO, ...COMMESSE_SENZA_PIANO]) assert.ok(SCELTE_TASK.Commessa.includes(c), c);
});

test('indirizzo fuori dalle scelte della colonna, N/D, scadenza non valida → 400, niente scritto', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  for (const [campi, campo] of [
    [{ assegnatario: 'rosario.incarbone@llitalia.com' }, 'assegnatario'],
    [{ assegnatario: 'N/D' }, 'assegnatario'],
    [{ scadenza: '2026-12-15' }, 'scadenza'],
    [{ idPasso: 'x' }, 'idPasso'],
  ]) {
    const r = await manda(a, todo(p, campi));
    assert.equal(r.stato, 400, JSON.stringify(campi));
    assert.equal(r.corpo.campo, campo);
  }
  assert.equal(a.task.size, 0);
  // Le scelte di Assegnatario sul sito sono INDIRIZZI_TASK più N/D.
  assert.deepEqual([...INDIRIZZI_TASK, 'N/D'], SCELTE_TASK.Assegnatario);
});

test('il to do prima del suo passo: 409 passo_non_arrivato, poi passa', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const d = todo(p, { idPasso: 'passo-non-ancora-arrivato' });
  assert.equal((await manda(a, d)).corpo.esito, 'passo_non_arrivato');
  assert.equal((await manda(a, { ...todo(p), idSegnalazione: 'seg-sconosciuta-1' })).corpo.esito, 'segnalazione_sconosciuta');
  assert.equal(a.task.size, 0);
});

test('guasto sulla scrittura della riga: TaskRif resta vuoto (nessun riferimento a una riga che non c\'è)', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  a.stato.guasto = 'creaTask';
  const r = await manda(a, todo(p));
  assert.equal(r.stato, 500);
  assert.equal(r.corpo.esito, 'errore_scrittura_task');
  assert.equal(a.task.size, 0);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId || [], [], 'TaskRif scritto senza la riga');
  assert.equal(a.stato.scrittureTask.filter(s => s.op === 'taskrif').length, 0);
  // Il nuovo tentativo scrive tutto.
  assert.equal((await manda(a, todo(p))).corpo.esito, 'ok');
  assert.equal(a.task.size, 1);
});

test('guasto fra la riga e TaskRif: il nuovo tentativo non raddoppia la riga e scrive TaskRif', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const d = todo(p);
  a.stato.guasto = 'collegaTask';
  assert.equal((await manda(a, d)).corpo.esito, 'errore_scrittura_taskrif');
  assert.equal(a.task.size, 1);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId || [], []);
  const r = await manda(a, d);
  assert.equal(r.corpo.esito, 'ok');
  assert.equal(a.task.size, 1);
  assert.deepEqual([...a.segnalazioni.values()][0].TaskRifId, [r.corpo.id]);
});

test('scadenza cambiata dalla scheda: MERGE del solo Scadenza, coi controlli', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const { corpo } = await manda(a, todo(p));
  const riga = a.task.get(corpo.id);
  const prima = JSON.stringify({ ...riga, Scadenza: undefined, versione: undefined });
  const cambia = campi => manda(a, {
    token: TOKEN, azione: 'scadenza', idTask: corpo.idTask, operatore: 'Paolo Sanzarello', scadenzaPrima: '20261215', scadenza: '20261220', ...campi,
  });
  assert.equal((await cambia({ scadenzaPrima: '20261201' })).corpo.esito, 'scadenza_cambiata', 'valore di prima diverso');
  assert.equal((await cambia({ operatore: 'Giovanni Lippolis' })).stato, 403);
  assert.equal((await cambia({ scadenza: '' })).corpo.campo, 'scadenza', 'la data non si toglie dall\'app');
  assert.equal((await cambia({ idTask: 'Claude202611151951-01' })).corpo.campo, 'idTask', 'solo i task nati da una segnalazione');
  const ok = await cambia();
  assert.equal(ok.corpo.esito, 'ok');
  assert.equal(riga.Scadenza, '20261220');
  assert.equal(JSON.stringify({ ...riga, Scadenza: undefined, versione: undefined }), prima, 'nessun altro campo toccato');
  assert.deepEqual(a.stato.scrittureTask.at(-1), { op: 'scadenza', id: corpo.id, campi: ['Scadenza'] });
  // Stato che non si tocca più.
  riga.Stato = 'Annullato';
  const annullato = await cambia({ scadenzaPrima: '20261220', scadenza: '20261222' });
  assert.equal(annullato.corpo.esito, 'task_non_modificabile');
  riga.Stato = 'Creato';
  // Etag cambiato fra la lettura e la scrittura (qualcun altro ha scritto).
  const originale = a.aggiornaScadenza;
  a.aggiornaScadenza = async (idRiga, valore) => originale(idRiga, valore, '"0"');
  const conflitto = await cambia({ scadenzaPrima: '20261220', scadenza: '20261222' });
  a.aggiornaScadenza = originale;
  assert.equal(conflitto.stato, 409);
  assert.equal(conflitto.corpo.esito, 'scadenza_cambiata');
  assert.equal(riga.Scadenza, '20261220');
});

test('la scheda riceve i to do con la storia, letti dalla riga Task (e la storia arriva anche se la lettura fallisce)', async () => {
  const a = creaMemoria();
  const p = await apri(a);
  const { corpo } = await manda(a, todo(p));
  const riga = a.task.get(corpo.id);
  riga.Stato = 'Errore';
  riga.Esito = 'Piano non trovato per la commessa';
  const r = await leggi({ token: TOKEN, idSegnalazione: SEG }, a, { token: TOKEN });
  assert.equal(r.corpo.modalita, 'storia');
  assert.deepEqual(r.corpo.todo, [{
    idTask: corpo.idTask, stato: 'Errore', scadenza: '20261215', esito: 'Piano non trovato per la commessa',
    assegnatario: 'paolo.sanzarello@llitalia.com', titolo: 'Umidità e muffa',
  }]);
  a.stato.guasto = 'taskDellaSegnalazione';
  const senza = await leggi({ token: TOKEN, idSegnalazione: SEG }, a, { token: TOKEN });
  assert.equal(senza.corpo.modalita, 'storia');
  assert.equal(senza.corpo.todo, null);
  assert.equal(senza.corpo.interventi.length, 1);
});

test('la tabella persona → indirizzo dell\'app (core/indirizzi.js) usa solo indirizzi della colonna', async () => {
  const qui = path.dirname(fileURLToPath(import.meta.url));
  const sorgente = fs.readFileSync(path.join(qui, '..', '..', 'core', 'indirizzi.js'), 'utf8');
  const indirizzi = [...sorgente.matchAll(/'([a-z.]+@llitalia\.com)'/g)].map(m => m[1]);
  assert.ok(indirizzi.length >= 6, `${indirizzi.length} indirizzi letti`);
  for (const i of indirizzi) assert.ok(INDIRIZZI_TASK.includes(i), i);
});
