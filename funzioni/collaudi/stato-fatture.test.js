// La funzione dello Stato fatture (dalla 0.50.0, specifica 0.50.0 §3 e §6).
// Telefoni finti con chiavi P-256 generate qui, in memoria; tabella dei
// telefoni in memoria; lista finta con righe inventate (collaudi/lista-finta.js).
//
// PREVISIONE, scritta prima di girarlo:
//   - telefono sconosciuto: `cerca` 403 `telefono_sconosciuto`; in attesa: 403
//     `non_abilitato` (§6.1);
//   - A chiede → in-attesa col codice; F (amministratore) abilita col codice
//     giusto → A in `abilitati`; A cerca → 200 e 50 righe; F revoca → A in
//     `revocati` con la data, nessuna riga cancellata; A cerca → 403 (§6.2);
//   - B (non amministratore, abilitato) che firma `abilita` o `revoca` o
//     `elenco-telefoni`: 403 `non_amministratore`; codice sbagliato: 409 (§6.3);
//   - firma alterata 401 `firma_non_valida`; istante di 3 minuti fa 401
//     `istante_fuori_finestra`; nonce ripetuto 401 `nonce_ripetuto`; parametri
//     cambiati dopo la firma 401; chiave di un altro telefono 400 (§6.4);
//   - lista di 6.000 righe: per cantiere MNG (2.400) 48 pagine da 50, nessuna
//     sopra la soglia, ogni richiesta con `$top=50`; senza filtro: 400
//     `filtro_mancante`; il filtro per Commesse (non indicizzata) farebbe 500
//     (§6.7);
//   - lista senza `Totale`: 502 `lista_campi_mancanti` e nel registro «campi
//     mancanti nella lista StatoFatture: Totale» (§6.8);
//   - registro degli accessi: impronta, nome e filtri, nessun risultato.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  creaStatoFatture, testoDaFirmare, improntaDi, FINESTRA_MS, amministratoriDa, nuovoCodice,
} from '../src/stato-fatture.js';
import { creaTelefoniInMemoria, creaTelefoniTabelle } from '../src/tabelle.js';
import { creaListaStatoFatture, aggiornataDa, filtroDi, STATI, CAMPI, causaErroreLista, collegamentoValido } from '../src/lista-stato-fatture.js';
import { creaListaFinta, righeInventate, COPIA_FINTA } from './lista-finta.js';
import { suLista, lettoriDi } from './archivio-delle-fatture.js';

const TOKEN = 'LLI-SEGN-collaudo-0500';
const DESCRIZIONE = 'Estratto di prova, non è la fonte. Stato letto il 02/12/2026 16:08; lista aggiornata il 02/12/2026 21:00. Per correzioni: ufficio.';

function nuovoTelefono(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}

let orologio = Date.UTC(2026, 11, 3, 20, 0, 0);

function richiesta(tel, azione, parametri = {}, { istante = orologio, nonce = crypto.randomBytes(16).toString('base64url'), conChiave = azione === 'chiedi' } = {}) {
  const d = { token: TOKEN, azione, impronta: tel.impronta, istante, nonce, parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: tel.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (conChiave) d.chiavePubblica = tel.spki;
  return d;
}

function ambiente({ righe } = {}) {
  const finta = creaListaFinta(righe ? { righe } : {});
  finta.stato.descrizione = DESCRIZIONE;
  const { lista } = lettoriDi({ finta, sito: 'https://esempio.sharepoint.invalid/sites/prova', ora: () => orologio });
  const telefoni = creaTelefoniInMemoria();
  const F = nuovoTelefono('F');
  const registro = [];
  const accessi = [];
  const sf = creaStatoFatture({
    telefoni, lista, token: TOKEN, amministratori: [F.impronta],
    registra: (passo, e) => registro.push(`${passo}: ${e && e.message}`),
    accesso: t => accessi.push(t),
    ora: () => orologio,
  });
  return { finta, lista, telefoni, F, sf, registro, accessi };
}

async function abilitato(env, tel, nome = 'Persona di prova') {
  const c = await env.sf.gestisci(richiesta(tel, 'chiedi', { nome, idDispositivo: `disp-${tel.id}-0001` }));
  assert.equal(c.corpo.esito, 'in_attesa');
  const a = await env.sf.gestisci(richiesta(env.F, 'abilita', { telefono: tel.impronta, codice: c.corpo.codice }));
  assert.equal(a.corpo.esito, 'ok');
}

test('forme: impronta = SHA-256 della chiave pubblica in base64url; amministratori dall\'impostazione; codice di 6', () => {
  const t = nuovoTelefono('x');
  assert.match(t.impronta, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(t.impronta, crypto.createHash('sha256').update(Buffer.from(t.spki, 'base64url')).digest('base64url'));
  assert.deepEqual(amministratoriDa(` ${t.impronta} , non-valida,`), [t.impronta]);
  assert.match(nuovoCodice(), /^[A-HJKMNP-Z2-9]{6}$/);
  assert.equal(aggiornataDa(DESCRIZIONE), '02/12/2026 21:00');
  assert.equal(aggiornataDa('niente data'), '');
  assert.equal(filtroDi({ cantiere: 'MNG', stato: 'Da pagare', fornitori: ["L'Edile"] }), "Title eq 'L''Edile' and Commessa eq 'MNG' and Stato eq 'Da pagare'");
});

test('§6.1 un telefono non abilitato riceve 403 su cerca', async () => {
  const env = await ambiente();
  const X = nuovoTelefono('X');
  const r1 = await env.sf.gestisci(richiesta(X, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([r1.stato, r1.corpo.esito], [403, 'telefono_sconosciuto']);
  await env.sf.gestisci(richiesta(X, 'chiedi', { nome: 'Persona X', idDispositivo: 'disp-x-0001' }));
  const r2 = await env.sf.gestisci(richiesta(X, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([r2.stato, r2.corpo.esito], [403, 'non_abilitato']);
  const s = await env.sf.gestisci(richiesta(X, 'stato'));
  assert.deepEqual([s.corpo.abilitato, s.corpo.amministratore, s.corpo.partizione], [false, false, 'in-attesa']);
  assert.equal(env.accessi.length, 0, 'nessuna ricerca registrata: non è arrivata alla lista');
  assert.equal(env.finta.stato.richieste.length, 0, '0 letture della lista');
});

test('§6.2 chiedi → abilita → cerca; revoca → cerca 403; la riga si sposta e resta', async () => {
  const env = await ambiente();
  const A = nuovoTelefono('A');
  const c = await env.sf.gestisci(richiesta(A, 'chiedi', { nome: 'Persona A', idDispositivo: 'disp-a-0001' }));
  assert.deepEqual([c.stato, c.corpo.esito], [200, 'in_attesa']);
  const riga = env.telefoni.righe.get(`in-attesa|${A.impronta}`);
  assert.equal(riga.ChiavePubblica, A.spki);
  assert.equal(riga.Nome, 'Persona A');
  assert.equal(riga.Codice, c.corpo.codice);

  // L'amministratore deve aver chiesto anche lui: la sua chiave è nella tabella.
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  const sf = await env.sf.gestisci(richiesta(env.F, 'stato'));
  assert.deepEqual([sf.corpo.abilitato, sf.corpo.amministratore], [true, true]);
  // Dalla 0.58.1 il menù ha le cinque scelte del filtro, non i dieci valori della lista.
  assert.deepEqual(sf.corpo.stati, ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito']);

  const elenco = await env.sf.gestisci(richiesta(env.F, 'elenco-telefoni'));
  assert.equal(elenco.corpo.inAttesa.length, 1, 'l\'amministratore non è fra le richieste da abilitare');
  assert.deepEqual(elenco.corpo.abilitati.map(v => [v.nome, v.amministratore]), [['Francesco Lando', true]]);
  const voceA = elenco.corpo.inAttesa.find(v => v.telefono === A.impronta);
  assert.equal(voceA.nome, 'Persona A');
  // Il codice lo legge Francesco sullo schermo di A: il server non lo dà.
  assert.ok(!('codice' in voceA), 'nessun codice nell\'elenco');
  assert.ok(!JSON.stringify(elenco.corpo).includes(c.corpo.codice), 'il codice di A non viaggia verso l\'amministratore');
  assert.ok(!JSON.stringify(elenco.corpo).includes(A.spki), 'nessuna chiave pubblica verso il telefono');

  const a = await env.sf.gestisci(richiesta(env.F, 'abilita', { telefono: A.impronta, codice: c.corpo.codice }));
  assert.deepEqual([a.stato, a.corpo.esito, a.corpo.nome], [200, 'ok', 'Persona A']);
  assert.ok(env.telefoni.righe.has(`abilitati|${A.impronta}`) && !env.telefoni.righe.has(`in-attesa|${A.impronta}`));

  const r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.equal(r.stato, 200);
  assert.equal(r.corpo.righe.length, 50);
  assert.equal(r.corpo.aggiornata, '02/12/2026 21:00');
  assert.ok(r.corpo.continua, 'c\'è una pagina dopo');
  assert.ok(r.corpo.righe.every(x => x.commessa === 'MNG' && /^\d{4}-\d{2}-\d{2}$/.test(x.data) && typeof x.totale === 'number'));
  assert.ok(env.telefoni.righe.get(`abilitati|${A.impronta}`).UltimoUso, 'ultimo uso scritto');
  assert.equal(env.accessi.length, 1);
  assert.match(env.accessi[0], new RegExp(`^cerca impronta=${A.impronta} nome="Persona A" filtri=\\{"cantiere":"MNG"\\}$`));
  assert.ok(!env.accessi[0].includes('Fornitore di prova'), 'il registro non porta i risultati');

  const v = await env.sf.gestisci(richiesta(env.F, 'revoca', { telefono: A.impronta }));
  assert.deepEqual([v.stato, v.corpo.esito], [200, 'ok']);
  const revocata = env.telefoni.righe.get(`revocati|${A.impronta}`);
  assert.ok(revocata && revocata.Revocato && revocata.Abilitato && revocata.Nome === 'Persona A', 'la riga è spostata con le sue date');
  assert.equal([...env.telefoni.righe.keys()].filter(k => k.endsWith(A.impronta)).length, 1, 'una riga sola');
  const dopo = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([dopo.stato, dopo.corpo.esito], [403, 'non_abilitato']);

  // Revocato che chiede di nuovo: torna in attesa, con la data della revoca.
  const ancora = await env.sf.gestisci(richiesta(A, 'chiedi', { nome: 'Persona A', idDispositivo: 'disp-a-0001' }));
  assert.equal(ancora.corpo.esito, 'in_attesa');
  const inAttesa = env.telefoni.righe.get(`in-attesa|${A.impronta}`);
  assert.ok(inAttesa && inAttesa.Revocato && !env.telefoni.righe.has(`revocati|${A.impronta}`));
  // L'amministratore non si revoca da sé.
  const se = await env.sf.gestisci(richiesta(env.F, 'revoca', { telefono: env.F.impronta }));
  assert.deepEqual([se.stato, se.corpo.esito], [409, 'amministratore_non_revocabile']);
});

test('§6.3 abilita, revoca ed elenco firmati da un telefono non amministratore: rifiutati', async () => {
  const env = await ambiente();
  const B = nuovoTelefono('B');
  const C = nuovoTelefono('C');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, B, 'Persona B');
  const c = await env.sf.gestisci(richiesta(C, 'chiedi', { nome: 'Persona C', idDispositivo: 'disp-c-0001' }));
  for (const [azione, parametri] of [['abilita', { telefono: C.impronta, codice: c.corpo.codice }], ['revoca', { telefono: C.impronta }], ['elenco-telefoni', {}]]) {
    const r = await env.sf.gestisci(richiesta(B, azione, parametri));
    assert.deepEqual([r.stato, r.corpo.esito], [403, 'non_amministratore'], azione);
  }
  // C che si abilita da solo.
  const da = await env.sf.gestisci(richiesta(C, 'abilita', { telefono: C.impronta, codice: c.corpo.codice }));
  assert.equal(da.stato, 403);
  assert.ok(env.telefoni.righe.has(`in-attesa|${C.impronta}`), 'C resta in attesa');
  // Codice sbagliato, anche dall'amministratore.
  const sbagliato = c.corpo.codice === 'AAAAAA' ? 'BBBBBB' : 'AAAAAA';
  const r = await env.sf.gestisci(richiesta(env.F, 'abilita', { telefono: C.impronta, codice: sbagliato }));
  assert.deepEqual([r.stato, r.corpo.esito], [409, 'codice_diverso']);
});

test('§6.4 firma alterata, istante di 3 minuti fa, nonce ripetuto, parametri cambiati: rifiutati', async () => {
  const env = await ambiente();
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);

  const alterata = richiesta(A, 'cerca', { cantiere: 'MNG' });
  const byte = Buffer.from(alterata.firma, 'base64url');
  byte[10] ^= 0x01;
  alterata.firma = byte.toString('base64url');
  let r = await env.sf.gestisci(alterata);
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'firma_non_valida']);

  r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }, { istante: orologio - 3 * 60 * 1000 }));
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'istante_fuori_finestra']);
  r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }, { istante: orologio + 3 * 60 * 1000 }));
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'istante_fuori_finestra'], 'anche nel futuro');
  r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }, { istante: orologio - FINESTRA_MS + 1000 }));
  assert.equal(r.stato, 200, 'dentro i 2 minuti passa');

  const una = richiesta(A, 'cerca', { cantiere: 'MAR' });
  r = await env.sf.gestisci(una);
  assert.equal(r.stato, 200);
  r = await env.sf.gestisci({ ...una });
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'nonce_ripetuto']);

  const cambiata = richiesta(A, 'cerca', { cantiere: 'MAR' });
  cambiata.parametri = { cantiere: 'MNG' };
  r = await env.sf.gestisci(cambiata);
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'firma_non_valida'], 'parametri cambiati dopo la firma');

  // Firmata da un altro telefono con l'impronta di A.
  const altro = nuovoTelefono('Z');
  const finta = richiesta({ ...altro, impronta: A.impronta }, 'cerca', { cantiere: 'MNG' });
  r = await env.sf.gestisci(finta);
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'firma_non_valida']);
  // `chiedi` con una chiave che non è quella dell'impronta.
  const ladro = richiesta({ ...altro, impronta: A.impronta }, 'chiedi', { nome: 'Ladro', idDispositivo: 'disp-z-0001' });
  r = await env.sf.gestisci(ladro);
  assert.deepEqual([r.stato, r.corpo.esito], [400, 'impronta_diversa']);
  assert.ok(env.telefoni.righe.has(`abilitati|${A.impronta}`), 'A resta abilitato');
  // Token sbagliato.
  r = await env.sf.gestisci({ ...richiesta(A, 'cerca', { cantiere: 'MNG' }), token: 'altro' });
  assert.deepEqual([r.stato, r.corpo.esito], [401, 'token_non_valido']);
  // Firma di un nonce non firmato non riempie la memoria: il nonce resta usabile.
  const nonce = crypto.randomBytes(16).toString('base64url');
  const brutta = { ...richiesta(A, 'cerca', { cantiere: 'MNG' }, { nonce }), firma: 'A'.repeat(86) };
  r = await env.sf.gestisci(brutta);
  assert.equal(r.stato, 401);
  r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }, { nonce }));
  assert.equal(r.stato, 200, 'il nonce di una richiesta respinta per firma non è bruciato');
});

test('§6.7 lista di 6.000 righe: per cantiere a pagine da 50, mai sopra la soglia', async () => {
  const env = await ambiente();
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  assert.equal(env.finta.righe.length, 6000);
  const attese = env.finta.righe.filter(x => x.Commessa === 'MNG').length;
  let continua = '';
  let lette = 0;
  let pagine = 0;
  const viste = new Set();
  do {
    orologio += 1000;
    const r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG', ...(continua ? { continua } : {}) }));
    assert.equal(r.stato, 200, `pagina ${pagine + 1}: ${JSON.stringify(r.corpo)}`);
    assert.ok(r.corpo.righe.length <= 50);
    for (const x of r.corpo.righe) viste.add(x.numero);
    lette += r.corpo.righe.length;
    pagine += 1;
    continua = r.corpo.continua;
  } while (continua && pagine < 100);
  assert.equal(lette, attese, `righe di MNG: ${lette} su ${attese}`);
  assert.equal(viste.size, attese, 'nessuna riga due volte');
  assert.equal(pagine, Math.ceil(attese / 50));
  const letture = env.finta.stato.richieste.filter(u => u.includes('/items?'));
  assert.ok(letture.every(u => u.includes('$top=50')), 'ogni lettura con $top=50');
  assert.deepEqual(env.registro, [], 'nessun errore nel registro');

  // Senza filtri: rifiutato prima di toccare la lista.
  const r = await env.sf.gestisci(richiesta(A, 'cerca', {}));
  assert.deepEqual([r.stato, r.corpo.esito], [400, 'filtro_mancante']);
  // Fornitore corto.
  const corto = await env.sf.gestisci(richiesta(A, 'cerca', { fornitore: 'Fo' }));
  assert.deepEqual([corto.stato, corto.corpo.esito], [400, 'fornitore_corto']);
  // Fornitore (startswith su Title, indicizzata) e stato: passano la soglia.
  const forn = await env.sf.gestisci(richiesta(A, 'cerca', { fornitore: 'fornitore di prova 007' }));
  assert.equal(forn.stato, 200);
  assert.ok(forn.corpo.righe.length > 0 && forn.corpo.righe.every(x => x.fornitore === 'Fornitore di prova 007'));
  const st = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Da pagare', cantiere: 'MAR' }));
  assert.equal(st.stato, 200);
  assert.ok(st.corpo.righe.every(x => x.stato === 'Da pagare' && x.commessa === 'MAR'));
  // La lista finta fa davvero la soglia: un filtro su Commesse (non indicizzata) cade.
  await assert.rejects(env.finta.chiama("https://esempio.sharepoint.invalid/sites/prova/_api/web/lists/getbytitle('StatoFatture')/items?$select=Title&$filter=Commesse%20eq%20'MNG'&$top=50"), /threshold/);
  // Uno stato fuori elenco non arriva alla lista.
  const fuori = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Inventato' }));
  assert.deepEqual([fuori.stato, fuori.corpo.campo], [400, 'stato']);
  // Un continua che non è un skiptoken: rifiutato.
  const brutto = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG', continua: 'http://altrove/' }));
  assert.deepEqual([brutto.stato, brutto.corpo.campo], [400, 'continua']);
});

test('§6.8 un campo che manca nella lista: errore chiaro nel registro, non un elenco vuoto', async () => {
  const env = await ambiente();
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  // Una ricerca riuscita prima: i campi sono già stati letti (e tenuti per 10
  // minuti). La colonna sparisce dopo: deve dirlo lo stesso.
  assert.equal((await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }))).stato, 200);
  env.finta.stato.colonne.delete('Totale');
  const r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([r.stato, r.corpo.esito], [502, 'lista_campi_mancanti']);
  assert.equal(r.corpo.righe, undefined, 'nessun elenco');
  assert.deepEqual(env.registro, [suLista ? 'lista: campi mancanti nella lista StatoFatture: Totale' : "lista: database: Invalid column name 'Totale'."]);
  // Rimessa la colonna, la ricerca dopo la rilegge e risponde.
  env.finta.stato.colonne.add('Totale');
  const dopo = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.equal(dopo.stato, 200);
  // La lista che non risponde: 502 errore_lista, con la causa nel registro.
  env.finta.stato.guasto = 'rete';
  const giu = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MAR' }));
  assert.deepEqual([giu.stato, giu.corpo.esito], [502, 'errore_lista']);
  assert.match(env.registro[env.registro.length - 1], suLista ? /^lista: SharePoint GET 503/ : /^lista: database: connessione caduta/);
  // Ogni causa il suo esito, quindi la sua frase sul telefono.
  for (const [guasto, esito] of [['non_trovata', 'lista_non_trovata'], ['negato', 'lista_accesso_negato']]) {
    env.finta.stato.guasto = guasto;
    const x = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MAR' }));
    assert.deepEqual([x.stato, x.corpo.esito], [502, esito], guasto);
  }
  env.finta.stato.guasto = '';
  // La soglia: la lista finta la fa scattare su un filtro non indicizzato.
  const soglia = await env.finta.chiama("https://esempio.sharepoint.invalid/sites/prova/_api/web/lists/getbytitle('StatoFatture')/items?$select=Title&$filter=Commesse%20eq%20'MNG'&$top=50").catch(e => e);
  assert.equal(causaErroreLista(soglia), 'lista_soglia');
  assert.equal(causaErroreLista(new Error('rete')), 'errore_lista');
});

test('0.52.0: cinque stati di Francesco, scadenza e collegamento alla copia leggibile', async () => {
  // Gli stati nell'ordine di Francesco, poi i quattro delle fatture senza scadenza.
  // Il quinto, «Scaduta, autorizzata», viene subito dopo «Scaduta» (Francesco, 05/12).
  assert.deepEqual(STATI.slice(0, 5), ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata']);
  assert.ok(!STATI.includes('Autorizzata, non ancora pagata'), 'la parola vecchia non è più un filtro');
  // Il sesto valore, «Fuori da Matrix» (Francesco, 05/12), con «da» minuscolo.
  assert.ok(STATI.includes('Fuori da Matrix') && STATI.includes('Chiedere a Contabilità'));
  assert.ok(CAMPI.includes('Scadenza') && CAMPI.includes('Fattura'));
  // Solo indirizzi web interi passano; il resto diventa '' e il pulsante non c'è.
  assert.equal(collegamentoValido('http://server-di-prova.invalid/fatture/Prova%20Uno/P-1.pdf'), 'http://server-di-prova.invalid/fatture/Prova%20Uno/P-1.pdf');
  assert.equal(collegamentoValido('https://esempio.invalid/a.pdf'), 'https://esempio.invalid/a.pdf');
  // Il percorso di rete di Windows si compone qui (due barre rovesce, nomi
  // inventati): scritto per intero lo fermerebbe, giustamente, il collaudo 22.
  const reteWindows = ['', '', 'nome-inventato', 'cartella', 'a.pdf'].join(String.fromCharCode(92));
  for (const cattivo of ['', null, undefined, 'javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,<b>x</b>', reteWindows,
    'file:///C:/a.pdf', 'http://server di prova/a.pdf', 'non è un indirizzo', `http://x.invalid/${'a'.repeat(2001)}`]) {
    assert.equal(collegamentoValido(cattivo), '', String(cattivo).slice(0, 40));
  }
  // Dalla lista: la scadenza come AAAA-MM-GG e il collegamento ripulito.
  const righe = righeInventate(4, { MNG: 4 });
  righe[0].Stato = 'Scaduta';
  righe[0].Scadenza = '2026-11-30T12:00:00Z';
  righe[0].Fattura = COPIA_FINTA(1);
  righe[1].Fattura = 'javascript:alert(1)';
  righe[2].Fattura = '';
  righe[2].Scadenza = null;
  righe[3].Stato = 'Scaduta, autorizzata';
  // La colonna come «collegamento» di SharePoint: in REST `{ Description, Url }`.
  righe[3].Fattura = { Description: 'Apri PDF', Url: COPIA_FINTA(4) };
  righe[2].Stato = 'Fuori da Matrix';
  const env = await ambiente({ righe });
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Persona F', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  const r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.equal(r.stato, 200);
  const per = n => r.corpo.righe.find(x => x.numero === `P-${n}`);
  assert.deepEqual([per(1).stato, per(1).scadenza, per(1).fattura], ['Scaduta', '2026-11-30', COPIA_FINTA(1)]);
  assert.equal(per(2).fattura, '', 'javascript: scartato');
  assert.deepEqual([per(3).fattura, per(3).scadenza], ['', '']);
  assert.equal(per(4).fattura, COPIA_FINTA(4), 'colonna collegamento: si prende Url');
  // Il filtro «Scaduta» passa e, dalla 0.58.1, prende anche «Scaduta,
  // autorizzata» (prima trovava solo la sua: Francesco, 08/12/2026).
  const s = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Scaduta' }));
  assert.deepEqual([s.stato, s.corpo.righe.map(x => x.numero).sort()], [200, ['P-1', 'P-4']], '«Scaduta» prende anche «Scaduta, autorizzata»');
  // «Scaduta, autorizzata» e «Fuori da Matrix» restano valori della lista ma
  // non sono più scelte del filtro.
  for (const fuori of ['Scaduta, autorizzata', 'Fuori da Matrix']) {
    const r = await env.sf.gestisci(richiesta(A, 'cerca', { stato: fuori }));
    assert.deepEqual([r.stato, r.corpo.campo], [400, 'stato'], fuori);
  }
  const maiuscola = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Fuori Da Matrix' }));
  assert.deepEqual([maiuscola.stato, maiuscola.corpo.campo], [400, 'stato'], '«Da» maiuscolo non è il valore');
  const vecchia = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Autorizzata, non ancora pagata' }));
  assert.deepEqual([vecchia.stato, vecchia.corpo.campo], [400, 'stato']);
});

test('lista per id (LISTA_STATO_FATTURE_ID) e ultimo uso anche dell\'amministratore', async () => {
  const indirizzi = [];
  const l = creaListaStatoFatture({
    sito: 'https://esempio.sharepoint.invalid/sites/prova/', idLista: '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0',
    chiama: async u => { indirizzi.push(u); return u.includes('/fields') ? { value: CAMPI.map(c => ({ InternalName: c })) } : { value: [] }; },
  });
  await l.cerca({ cantiere: 'MNG' });
  assert.ok(indirizzi.every(u => u.startsWith("https://esempio.sharepoint.invalid/sites/prova/_api/web/lists(guid'0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0')")), indirizzi.join('\n'));
  assert.throws(() => creaListaStatoFatture({ sito: 'https://x.invalid', idLista: "x') or 1 eq 1", chiama: async () => ({}) }), /id della lista non valido/);

  const env = await ambiente();
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  assert.equal((await env.sf.gestisci(richiesta(env.F, 'cerca', { cantiere: 'MNG' }))).stato, 200);
  assert.ok(env.telefoni.righe.get(`in-attesa|${env.F.impronta}`).UltimoUso, 'ultimo uso dell\'amministratore scritto');
});

test('guasti della tabella: lettura → 500 errore_telefoni; ultimo uso non scritto → la ricerca risponde', async () => {
  const env = await ambiente();
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  env.telefoni.stato.guasto = 'aggiorna';
  const r = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.equal(r.stato, 200);
  assert.match(env.registro.join('|'), /telefoni_ultimo_uso: guasto simulato/);
  env.telefoni.stato.guasto = 'leggi';
  const g = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([g.stato, g.corpo.esito], [500, 'errore_telefoni']);
  // Spostamento fermato a metà (scritta la revoca, non tolta la riga di prima):
  // vale la revoca.
  env.telefoni.stato.guasto = 'sposta-a-meta';
  await env.sf.gestisci(richiesta(env.F, 'revoca', { telefono: A.impronta }));
  env.telefoni.stato.guasto = '';
  assert.equal([...env.telefoni.righe.keys()].filter(k => k.endsWith(A.impronta)).length, 2, 'due righe');
  const dopo = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG' }));
  assert.deepEqual([dopo.stato, dopo.corpo.esito], [403, 'non_abilitato'], 'con due righe vale la revoca');
});

test('tabella vera dei telefoni: richieste REST (PUT, MERGE, DELETE, filtro sulla RowKey)', async () => {
  const viste = [];
  const fetchFn = async (indirizzo, o) => {
    viste.push({ indirizzo: String(indirizzo), metodo: o.method, h: o.headers, corpo: o.body });
    if (o.method === 'GET') {
      return new Response(JSON.stringify({ value: [
        { PartitionKey: 'abilitati', RowKey: 'x'.repeat(43), Nome: 'N', Timestamp: 't' },
        { PartitionKey: 'revocati', RowKey: 'x'.repeat(43), Nome: 'N' },
      ] }));
    }
    if (o.method === 'POST') return new Response(null, { status: 409 });
    return new Response(null, { status: 204 });
  };
  const chiave = Buffer.from('chiave-inventata-0500').toString('base64');
  const t = creaTelefoniTabelle(`AccountName=contoprova;AccountKey=${chiave}`, { fetchFn });
  const imp = 'x'.repeat(43);
  const riga = await t.leggi(imp);
  assert.equal(riga.partizione, 'revocati', 'con due righe la più prudente');
  assert.equal(riga.Timestamp, undefined);
  assert.match(decodeURIComponent(viste[0].indirizzo), /TelefoniStatoFatture\(\)\?\$filter=RowKey eq 'x{43}'$/);
  await t.sposta({ partizione: 'in-attesa', impronta: imp, Nome: 'N' }, 'abilitati', { Abilitato: '2026-12-03T20:00:00.000Z' });
  const put = viste.find(v => v.metodo === 'PUT');
  assert.match(put.indirizzo, /TelefoniStatoFatture\(PartitionKey='abilitati',RowKey='x{43}'\)$/);
  assert.deepEqual(JSON.parse(put.corpo), { Nome: 'N', Abilitato: '2026-12-03T20:00:00.000Z' });
  const del = viste.find(v => v.metodo === 'DELETE');
  assert.match(del.indirizzo, /PartitionKey='in-attesa'/);
  assert.equal(del.h['If-Match'], '*');
  assert.ok(viste.findIndex(v => v.metodo === 'PUT') < viste.findIndex(v => v.metodo === 'DELETE'), 'prima si scrive, poi si toglie');
  await t.aggiorna('abilitati', imp, { UltimoUso: 'u' });
  assert.equal(viste[viste.length - 1].metodo, 'MERGE');
  await assert.rejects(t.scrivi('altra', imp, {}), /partizione/);
  assert.equal(await t.leggi('corta'), null);
});

// 0.58.1: il filtro «Stato» ha sei scelte (Francesco, 08/12/2026, col riquadro:
// «Quattro più note credito»; gli altri valori restano nella lista). «Scaduta»
// comprende anche «Scaduta, autorizzata»: `Stato` in OR, a ogni pagina.
//
// PREVISIONE, scritta prima di girarlo: col codice della 0.58.0 fallisce
// (`STATI_FILTRO` non c'è, «stato» manda i 10 valori, «Scaduta» trova solo le
// sue); con la 0.58.1 «Scaduta» su 6.000 righe trova tutte le scadute delle due
// parole, pagina dopo pagina, nessuna lettura sopra la soglia, e un valore
// fuori dai cinque è `stato_non_filtrabile` (400, campo stato).
test('0.58.1: filtro Stato a cinque valori (più «Tutti»), «Scaduta» comprende «Scaduta, autorizzata» a ogni pagina', async () => {
  const modulo = await import('../src/lista-stato-fatture.js');
  assert.deepEqual(modulo.STATI_FILTRO, ['Da pagare', 'Autorizzata, ancora da pagare', 'Scaduta', 'Pagata', 'Nota di credito']);
  // La lista e i suoi valori non cambiano: sono dell'area Fatture.
  assert.deepEqual(STATI, ['Pagata', 'Autorizzata, ancora da pagare', 'Da pagare', 'Scaduta', 'Scaduta, autorizzata',
    'Nota di credito', 'Annullata', 'Nulla da pagare', 'Fuori da Matrix', 'Chiedere a Contabilità']);
  assert.ok(modulo.STATI_FILTRO.every(s => STATI.includes(s)), 'ogni scelta del filtro è un valore della lista');
  assert.equal(filtroDi({ stato: 'Scaduta' }), "(Stato eq 'Scaduta' or Stato eq 'Scaduta, autorizzata')");
  assert.equal(filtroDi({ cantiere: 'MNG', stato: 'Scaduta' }), "Commessa eq 'MNG' and (Stato eq 'Scaduta' or Stato eq 'Scaduta, autorizzata')");
  assert.equal(filtroDi({ stato: 'Da pagare' }), "Stato eq 'Da pagare'");

  const env = await ambiente();
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Persona F', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  const s = await env.sf.gestisci(richiesta(A, 'stato'));
  assert.deepEqual(s.corpo.stati, modulo.STATI_FILTRO, 'il telefono riceve le cinque scelte, nell\'ordine');

  // «Scaduta» su tutta la lista finta (6.000 righe), pagina dopo pagina.
  const attese = env.finta.righe.filter(r => r.Stato === 'Scaduta' || r.Stato === 'Scaduta, autorizzata').map(r => r.Numero).sort();
  assert.ok(attese.length > 100, `abbastanza scadute per più pagine: ${attese.length}`);
  const viste = [];
  const perPagina = [];
  let continua = '';
  for (let giro = 0; giro < 50; giro += 1) {
    const r = await env.sf.gestisci(richiesta(A, 'cerca', { stato: 'Scaduta', ...(continua ? { continua } : {}) }));
    assert.equal(r.stato, 200, JSON.stringify(r.corpo));
    perPagina.push(new Set(r.corpo.righe.map(x => x.stato)));
    viste.push(...r.corpo.righe.map(x => x.numero));
    continua = r.corpo.continua;
    if (!continua) break;
  }
  assert.deepEqual([...viste].sort(), attese, 'tutte le scadute, delle due parole, una volta sola');
  assert.ok(perPagina.length >= 2, `più di una pagina: ${perPagina.length}`);
  for (const [i, stati] of perPagina.entries()) {
    assert.ok([...stati].every(x => x === 'Scaduta' || x === 'Scaduta, autorizzata'), `pagina ${i + 1}: ${[...stati]}`);
  }
  assert.ok(perPagina[1].has('Scaduta') && perPagina[1].has('Scaduta, autorizzata'), 'anche alla seconda pagina ci sono le due parole');
  const letture = env.finta.stato.richieste.filter(u => u.includes('/items?') && u.includes('$filter='));
  if (suLista) assert.ok(letture.length >= 2 && letture.every(u => decodeURIComponent(u).includes("(Stato eq 'Scaduta' or Stato eq 'Scaduta, autorizzata')") && u.includes('$top=50')),
    'ogni pagina rifà il filtro in OR, 50 righe per volta');

  // Con il cantiere: solo le scadute di MNG.
  const mng = await env.sf.gestisci(richiesta(A, 'cerca', { cantiere: 'MNG', stato: 'Scaduta' }));
  assert.equal(mng.stato, 200);
  assert.ok(mng.corpo.righe.length > 0 && mng.corpo.righe.every(x => x.commessa === 'MNG' && /^Scaduta/.test(x.stato)));

  // Un valore fuori dalle scelte (un'app vecchia o un link vecchio): il caso
  // preciso, non un errore generico.
  for (const fuori of ['Scaduta, autorizzata', 'Annullata', 'Fuori da Matrix', 'Chiedere a Contabilità', 'Nulla da pagare', 'Inventato']) {
    const r = await env.sf.gestisci(richiesta(A, 'cerca', { stato: fuori }));
    assert.deepEqual([r.stato, r.corpo.esito, r.corpo.campo], [400, 'stato_non_filtrabile', 'stato'], fuori);
  }
});

// Dalla 0.61.0 (Francesco, 08/12/2026: «spese tecniche e generali intendo.
// insomma UFF. Che non essendoci nemmeno come filtro commessa non ha senso che
// mostri le sue fatture. Nella versione desktop invece si»): il telefono manda
// `senzaUff` e il server toglie le fatture che sono tutte UFF. Una fattura con
// UFF e un'altra commessa resta; da PC (`senzaUff` assente) si vede tutto.
// Se una pagina intera è di UFF, il server legge la successiva (fino a 5).
test('0.61.0 senzaUff: al telefono niente fatture tutte UFF, le miste restano, da PC tutto', async () => {
  const base = righeInventate(200);
  const riga = (i, commessa, commesse, giorni) => ({
    ...base[0], ID: 9000 + i, Title: 'Fornitore UFF di prova', Numero: `U-${i}`, Commessa: commessa, Commesse: commesse,
    DataFattura: new Date(Date.UTC(2026, 10, 30) - giorni * 86400000).toISOString().replace('.000Z', 'Z'), Chiave: `ZZPROVA-U-${i}`,
  });
  // 60 tutte UFF, le più recenti: la prima pagina (50) è tutta da togliere.
  const uff = Array.from({ length: 60 }, (_, i) => riga(i, 'UFF', 'UFF', i));
  const altre = [riga(100, 'UFF', 'UFF; MNG', 70), riga(101, 'MNG', 'MNG', 71), riga(102, 'uff', '', 72)];
  const env = await ambiente({ righe: [...base, ...uff, ...altre] });
  const A = nuovoTelefono('A');
  await env.sf.gestisci(richiesta(env.F, 'chiedi', { nome: 'Francesco Lando', idDispositivo: 'disp-f-0001' }));
  await abilitato(env, A);
  const tel = await env.sf.gestisci(richiesta(A, 'cerca', { fornitore: 'Fornitore UFF', senzaUff: true }));
  assert.equal(tel.stato, 200);
  assert.deepEqual(tel.corpo.righe.map(r => r.numero), ['U-100', 'U-101'], 'al telefono restano la mista e la MNG');
  assert.equal(tel.corpo.continua, '', 'niente «Altre» vuote');
  const pc = await env.sf.gestisci(richiesta(A, 'cerca', { fornitore: 'Fornitore UFF' }));
  assert.equal(pc.corpo.righe.length, 50, 'da PC la prima pagina intera');
  assert.ok(pc.corpo.continua, 'da PC ce ne sono altre');
  const sbagliato = await env.sf.gestisci(richiesta(A, 'cerca', { fornitore: 'Fornitore UFF', senzaUff: 'sì' }));
  assert.deepEqual([sbagliato.stato, sbagliato.corpo.campo], [400, 'senzaUff']);
});
