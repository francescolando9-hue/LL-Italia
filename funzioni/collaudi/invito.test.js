// La registrazione con un invito (0.58.0, aggiunta alla consegna
// AppConsegnaAggiuntaInvito0580: «Invito con un QR»). Dispositivi finti con
// chiavi P-256 generate qui; tabelle in memoria; persone inventate.
//
// PREVISIONE, scritta prima di girarlo:
//   - chi amministra invita «Mario Rossi»: 200 con l'invito (43 caratteri) e la
//     scadenza a 15 minuti; nella tabella c'è solo l'impronta dell'invito, mai
//     l'invito; il registro dice «invito creato»;
//   - un dispositivo nuovo accetta: 200, abilitato a nome di Mario Rossi, col
//     nome di riconoscimento che ha dato; `stato` lo dice registrato; il
//     registro dice «invito usato»;
//   - lo stesso invito una seconda volta: 409 `invito_usato`; dopo 16 minuti un
//     invito mai usato: 410 `invito_scaduto`; annullato: 410 `invito_annullato`
//     (e il registro «invito annullato»); inventato: 404 `invito_non_valido`;
//   - due dispositivi insieme con lo stesso invito: uno solo abilitato, l'altro
//     409 `invito_usato`;
//   - chi non amministra non crea inviti (403 `non_amministratore`) né li annulla;
//   - un dispositivo già registrato che apre un invito: 200 `gia_abilitato`, e
//     l'invito resta buono per un altro;
//   - l'elenco del gestionale mostra gli inviti aperti (non gli usati, gli
//     scaduti, gli annullati), senza l'invito.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { PERSONE_DELLA_SEMINA } from './persone-della-semina.js';
import { creaAccesso, SCADENZA_INVITO_MS } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';

const TOKEN = 'LLI-SEGN-collaudo-0580-invito';
let orologio = Date.UTC(2026, 11, 7, 20, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}) {
  const d = { token: TOKEN, azione, impronta: dev.impronta, istante: orologio, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi' || azione === 'accetta') d.chiavePubblica = dev.spki;
  return d;
}

async function ambiente() {
  const dispositivi = creaTelefoniInMemoria();
  const gestione = creaTabellaInMemoria();
  const F = nuovoDispositivo('F');
  void dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    personeIniziali: PERSONE_DELLA_SEMINA,
    dispositivi, persone: creaTabellaInMemoria(), gestione, senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => orologio,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => orologio });
  const fai = (dev, azione, p) => accesso.gestisci(richiesta(dev, azione, p));
  const nuova = await fai(F, 'persona', { nome: 'Mario Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] });
  assert.equal(nuova.corpo.esito, 'ok', JSON.stringify(nuova.corpo));
  return { identita, accesso, gestione, dispositivi, F, fai, mario: nuova.corpo.persona.id };
}

const accetta = (env, dev, invito, nome = `Telefono di prova ${dev.id}`) => env.fai(dev, 'accetta', { invito, nome, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` });

test('invito valido: abilitato a nome della persona; nella tabella solo l\'impronta dell\'invito', async () => {
  const env = await ambiente();
  const i = await env.fai(env.F, 'invita', { persona: env.mario });
  assert.equal(i.stato, 200, JSON.stringify(i.corpo));
  assert.match(i.corpo.invito, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(i.corpo.persona, 'Mario Rossi');
  assert.equal(Date.parse(i.corpo.scade) - orologio, SCADENZA_INVITO_MS);
  assert.equal(SCADENZA_INVITO_MS, 15 * 60 * 1000);
  const tutto = JSON.stringify([...env.gestione.righe.values()]);
  assert.ok(!tutto.includes(i.corpo.invito), 'l\'invito non è scritto in tabella');
  const D = nuovoDispositivo('D');
  const a = await accetta(env, D, i.corpo.invito, 'Telefono di Mario');
  assert.deepEqual([a.stato, a.corpo.esito, a.corpo.persona, a.corpo.nome], [200, 'ok', 'Mario Rossi', 'Telefono di Mario']);
  const s = await env.fai(D, 'stato');
  assert.deepEqual([s.corpo.registrato, s.corpo.persona && s.corpo.persona.nome, s.corpo.moduli], [true, 'Mario Rossi', ['bolle', 'foto', 'magazzino']]);
  const azioni = (await env.fai(env.F, 'registro')).corpo.registro.map(r => r.azione);
  assert.ok(azioni.includes('invito creato') && azioni.includes('invito usato'), azioni.join(','));
});

test('usato, scaduto, annullato, inventato: ciascuno il suo esito', async () => {
  const env = await ambiente();
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  assert.equal((await accetta(env, nuovoDispositivo('A'), i.invito)).corpo.esito, 'ok');
  const due = await accetta(env, nuovoDispositivo('B'), i.invito);
  assert.deepEqual([due.stato, due.corpo.esito], [409, 'invito_usato']);

  const vecchio = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  orologio += 16 * 60 * 1000;
  try {
    const s = await accetta(env, nuovoDispositivo('C'), vecchio.invito);
    assert.deepEqual([s.stato, s.corpo.esito], [410, 'invito_scaduto']);
  } finally {
    orologio -= 16 * 60 * 1000;
  }

  const annullato = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const an = await env.fai(env.F, 'annullaInvito', { invito: annullato.id });
  assert.equal(an.corpo.esito, 'ok', JSON.stringify(an.corpo));
  const x = await accetta(env, nuovoDispositivo('E'), annullato.invito);
  assert.deepEqual([x.stato, x.corpo.esito], [410, 'invito_annullato']);
  assert.ok((await env.fai(env.F, 'registro')).corpo.registro.some(r => r.azione === 'invito annullato'));

  const finto = await accetta(env, nuovoDispositivo('G'), crypto.randomBytes(32).toString('base64url'));
  assert.deepEqual([finto.stato, finto.corpo.esito], [404, 'invito_non_valido']);
  const rovinato = await accetta(env, nuovoDispositivo('H'), 'corto');
  assert.deepEqual([rovinato.stato, rovinato.corpo.esito], [400, 'invito_non_valido']);
});

test('due dispositivi insieme con lo stesso invito: uno solo passa', async () => {
  const env = await ambiente();
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const X = nuovoDispositivo('X');
  const Y = nuovoDispositivo('Y');
  const [rx, ry] = await Promise.all([accetta(env, X, i.invito), accetta(env, Y, i.invito)]);
  const esiti = [rx.corpo.esito, ry.corpo.esito].sort();
  assert.deepEqual(esiti, ['invito_usato', 'ok']);
  const registrati = [];
  for (const d of [X, Y]) if ((await env.fai(d, 'stato')).corpo.registrato) registrati.push(d.id);
  assert.equal(registrati.length, 1, registrati.join(','));
});

test('chi non amministra non crea né annulla inviti; un registrato non consuma l\'invito', async () => {
  const env = await ambiente();
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const M = nuovoDispositivo('M');
  assert.equal((await accetta(env, M, i.invito)).corpo.esito, 'ok');
  // M è di Mario, che non amministra.
  const no = await env.fai(M, 'invita', { persona: env.mario });
  assert.deepEqual([no.stato, no.corpo.esito], [403, 'non_amministratore']);
  const altro = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const no2 = await env.fai(M, 'annullaInvito', { invito: altro.id });
  assert.deepEqual([no2.stato, no2.corpo.esito], [403, 'non_amministratore']);
  // M è già registrato: l'invito non si consuma, e un altro dispositivo lo usa.
  const gia = await accetta(env, M, altro.invito);
  assert.deepEqual([gia.stato, gia.corpo.esito], [200, 'gia_abilitato']);
  assert.equal((await accetta(env, nuovoDispositivo('N'), altro.invito)).corpo.esito, 'ok');
  // Una persona che non c'è: 404.
  const nessuno = await env.fai(env.F, 'invita', { persona: 'persona-inventata' });
  assert.deepEqual([nessuno.stato, nessuno.corpo.esito], [404, 'persona_sconosciuta']);
});

test('un invito aperto per persona: il nuovo annulla il vecchio, e lo scrive nel registro', async () => {
  const env = await ambiente();
  const primo = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const secondo = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const x = await accetta(env, nuovoDispositivo('V1'), primo.invito);
  assert.deepEqual([x.stato, x.corpo.esito], [410, 'invito_annullato']);
  assert.equal((await accetta(env, nuovoDispositivo('V2'), secondo.invito)).corpo.esito, 'ok');
  const reg = (await env.fai(env.F, 'registro')).corpo.registro;
  assert.ok(reg.some(r => r.azione === 'invito annullato' && r.dettaglio === 'sostituito da uno nuovo'), JSON.stringify(reg.map(r => r.azione)));
});

// Decisione di Francesco del 07/12/2026 (D6 del revisore): disattivare la persona
// annulla i suoi inviti aperti, con una riga nel registro; l'accetta, se trova
// la persona disattivata, lo dice («La persona non è più attiva.» nell'app).
// PREVISIONE: dopo la disattivazione l'invito non è più fra gli aperti, il
// registro ha «invito annullato» / «persona disattivata», l'accetta risponde 409
// `invito_persona_disattivata`; riattivata, l'invito vecchio resta annullato.
test('persona disattivata: i suoi inviti si annullano, e l\'accetta lo dice', async () => {
  const env = await ambiente();
  const mario = { id: env.mario, nome: 'Mario Rossi', ufficio: '', tipo: 'persona', moduli: ['bolle', 'foto'], ruoli: ['firma'] };
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const spenta = await env.fai(env.F, 'persona', { ...mario, attiva: false });
  assert.equal(spenta.corpo.esito, 'ok', JSON.stringify(spenta.corpo));
  const el = (await env.fai(env.F, 'elenco')).corpo;
  assert.ok(!el.inviti.some(x => x.id === i.id), 'l\'invito non è più fra gli aperti');
  const reg = (await env.fai(env.F, 'registro')).corpo.registro;
  assert.ok(reg.some(r => r.azione === 'invito annullato' && r.dettaglio === 'persona disattivata'), JSON.stringify(reg.map(r => [r.azione, r.dettaglio])));
  const x = await accetta(env, nuovoDispositivo('PD'), i.invito);
  assert.deepEqual([x.stato, x.corpo.esito], [409, 'invito_persona_disattivata']);
  // Riattivata: l'invito vecchio resta annullato.
  await env.fai(env.F, 'persona', { ...mario, attiva: true });
  const y = await accetta(env, nuovoDispositivo('PR'), i.invito);
  assert.deepEqual([y.stato, y.corpo.esito], [410, 'invito_annullato']);
});

test('persona disattivata senza che l\'invito sia stato annullato: l\'accetta lo dice comunque', async () => {
  const env = await ambiente();
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  // Scritta direttamente in tabella, come se la disattivazione arrivasse fra
  // la lettura degli inviti e l'accetta: l'invito è ancora aperto.
  const p = await env.identita.persona(env.mario);
  await env.identita.salvaPersona({ ...p, attiva: false });
  const x = await accetta(env, nuovoDispositivo('PX'), i.invito);
  assert.deepEqual([x.stato, x.corpo.esito], [409, 'invito_persona_disattivata']);
});

test('un dispositivo che leggeva lo Stato fatture, accettato l\'invito, continua a leggerlo (§3)', async () => {
  const env = await ambiente();
  const S = nuovoDispositivo('S');
  // Migrato dalla 0.50.0: abilitato senza persona, leggeva lo Stato fatture.
  await env.dispositivi.scrivi('abilitati', S.impronta, {
    ChiavePubblica: S.spki, IdDispositivo: 'disp-S-0001', NomeDichiarato: 'Inventato', Abilitato: '2026-12-04T10:05:00.000Z', Migrato: true, LeggevaStatoFatture: true,
  });
  const i = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const a = await accetta(env, S, i.invito);
  assert.deepEqual([a.stato, a.corpo.esito, a.corpo.acceso], [200, 'ok', 'stato-fatture'], JSON.stringify(a.corpo));
  const s = (await env.fai(S, 'stato')).corpo;
  assert.ok(s.registrato && s.moduli.includes('stato-fatture'), JSON.stringify(s.moduli));
});

test('il gestionale elenca solo gli inviti aperti, senza l\'invito', async () => {
  const env = await ambiente();
  // Nell'ordine: un invito nuovo annulla quello aperto della stessa persona.
  const usato = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  await accetta(env, nuovoDispositivo('U'), usato.invito);
  const annullato = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  await env.fai(env.F, 'annullaInvito', { invito: annullato.id });
  const aperto = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  const el = (await env.fai(env.F, 'elenco')).corpo;
  assert.deepEqual(el.inviti.map(x => x.id), [aperto.id]);
  assert.equal(el.inviti[0].persona, 'Mario Rossi');
  assert.ok(!JSON.stringify(el).includes(aperto.invito), 'l\'elenco non porta l\'invito');
  orologio += 16 * 60 * 1000;
  try {
    assert.deepEqual((await env.fai(env.F, 'elenco')).corpo.inviti, []);
  } finally {
    orologio -= 16 * 60 * 1000;
  }
});

// 0.59.0 (consegna dell'08/12/2026, punto 4; O4 del revisore della 0.58.0):
// le tabelle degli inviti non si puliscono (non si cancella niente), ma il
// server legge solo gli inviti con la scadenza negli ultimi 30 giorni e gli usi
// dello stesso periodo. PREVISIONE: con un invito usato e uno annullato di 31
// giorni fa e uno aperto di adesso, l'elenco del gestionale legge 1 riga di
// `inviti` e 0 di `inviti-usati`, mostra l'aperto, e le righe vecchie sono
// ancora in tabella. Prima della 0.59.0 le righe lette erano 3 e 1.
test('inviti di più di 30 giorni: non si leggono più, ma restano in tabella', async () => {
  const env = await ambiente();
  const vecchio = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  await accetta(env, nuovoDispositivo('V'), vecchio.invito);
  const annullato = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  await env.fai(env.F, 'annullaInvito', { invito: annullato.id });
  const indietro = 31 * 24 * 60 * 60 * 1000;
  orologio += indietro;
  try {
    const aperto = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
    const lette = {};
    const elenca = env.gestione.elenca.bind(env.gestione);
    env.gestione.elenca = async (pk, o) => {
      const r = await elenca(pk, o);
      lette[pk] = r.length;
      return r;
    };
    const el = (await env.fai(env.F, 'elenco')).corpo;
    env.gestione.elenca = elenca;
    assert.deepEqual(el.inviti.map(x => x.id), [aperto.id]);
    assert.deepEqual([lette.inviti, lette['inviti-usati']], [1, 0], JSON.stringify(lette));
    const inTabella = [...env.gestione.righe.values()].filter(r => r.pk === 'inviti' || r.pk === 'inviti-usati').length;
    assert.equal(inTabella, 4, 'le righe vecchie restano: tre inviti e un uso');
  } finally {
    orologio -= indietro;
  }
});

// 0.59.0, vincolo del Responsabile App (08/12/2026): ogni invito letto si porta
// dietro il suo uso. PREVISIONE: un invito usato appena creato, guardato quando
// la sua scadenza è 1 minuto dentro i 30 giorni, ha l'uso 14 minuti FUORI dai 30
// giorni: lo si legge lo stesso (margine di 15 minuti), quindi 1 riga di
// `inviti` e 1 di `inviti-usati`, e non torna fra gli aperti.
test('invito usato al bordo dei 30 giorni: il suo uso si legge, e non torna aperto', async () => {
  const env = await ambiente();
  const usato = (await env.fai(env.F, 'invita', { persona: env.mario })).corpo;
  assert.equal((await accetta(env, nuovoDispositivo('W'), usato.invito)).corpo.esito, 'ok');
  const avanti = SCADENZA_INVITO_MS + 30 * 24 * 60 * 60 * 1000 - 60 * 1000;
  orologio += avanti;
  try {
    const lette = {};
    const elenca = env.gestione.elenca.bind(env.gestione);
    env.gestione.elenca = async (pk, o) => {
      const r = await elenca(pk, o);
      lette[pk] = r.length;
      return r;
    };
    const el = (await env.fai(env.F, 'elenco')).corpo;
    env.gestione.elenca = elenca;
    assert.deepEqual([lette.inviti, lette['inviti-usati']], [1, 1], JSON.stringify(lette));
    assert.deepEqual(el.inviti, []);
  } finally {
    orologio -= avanti;
  }
});
