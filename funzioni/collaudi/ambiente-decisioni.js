// L'ambiente dei collaudi delle Decisioni con l'archivio scelto da chi chiama (dalla 0.68.0):
// gestionale in memoria, dispositivi finti con chiavi P-256 generate qui, quattro persone
// inventate. È lo stesso di collaudi/decisioni.test.js, con l'archivio passato da fuori, così
// le stesse richieste vanno alla lista finta e al database finto e i risultati si confrontano.
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { creaIdentita, creaNonceTabella, testoDaFirmare, improntaDi } from '../src/identita.js';
import { creaAccesso } from '../src/accesso.js';
import { creaTelefoniInMemoria, creaTabellaInMemoria } from '../src/tabelle.js';
import { creaDecisioni } from '../src/decisioni.js';

export const TOKEN = 'LLI-SEGN-collaudo-0680';
export const OROLOGIO = Date.UTC(2026, 11, 10, 9, 0, 0);

function nuovoDispositivo(id) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
  return { id, privateKey, spki, impronta: improntaDi(spki) };
}
function richiesta(dev, azione, parametri = {}, { token = TOKEN } = {}) {
  const d = { token, azione, impronta: dev.impronta, istante: OROLOGIO, nonce: crypto.randomBytes(16).toString('base64url'), parametri };
  d.firma = crypto.sign('sha256', Buffer.from(testoDaFirmare(d), 'utf8'), { key: dev.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  if (azione === 'chiedi') d.chiavePubblica = dev.spki;
  return d;
}

const PERSONE = [
  { nome: 'Amministratore di prova', ufficio: '', tipo: 'persona', moduli: ['stato-fatture', 'decisioni'], ruoli: ['amministra'] },
  { nome: 'Persona Uno', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Persona Due', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
  { nome: 'Persona Tre', ufficio: '', tipo: 'persona', moduli: ['bolle', 'decisioni'], ruoli: [] },
];

export async function ambienteDecisioni(liste) {
  const dispositivi = creaTelefoniInMemoria();
  const F = nuovoDispositivo('F');
  await dispositivi.scrivi('in-attesa', F.impronta, { ChiavePubblica: F.spki, Nome: 'PC inventato', Richiesta: '2026-12-01T09:00:00.000Z' });
  const identita = creaIdentita({
    dispositivi, persone: creaTabellaInMemoria(), gestione: creaTabellaInMemoria(), senzaRegistrazione: creaTabellaInMemoria(),
    nonce: creaNonceTabella(creaTabellaInMemoria()), amministratori: [F.impronta], ora: () => OROLOGIO, personeIniziali: PERSONE,
  });
  const accesso = creaAccesso({ identita, token: TOKEN, ora: () => OROLOGIO });
  const registro = [];
  const accessi = [];
  const dec = creaDecisioni({ identita, liste, token: TOKEN, ora: () => OROLOGIO });
  const chiedi = (dev, azione, parametri, opz) => dec.gestisci(richiesta(dev, azione, parametri, opz), {
    registra: (p, e) => registro.push(`${p}: ${e && e.message}`), accesso: t => accessi.push(t),
  });
  const registra = async (dev, persona) => {
    const c = await accesso.gestisci(richiesta(dev, 'chiedi', { nome: `Telefono ${dev.id}`, tipo: 'telefono', idDispositivo: `disp-${dev.id}-0001` }));
    assert.equal(c.corpo.esito, 'in_attesa', JSON.stringify(c.corpo));
    const a = await accesso.gestisci(richiesta(F, 'abilita', { dispositivo: dev.impronta, codice: c.corpo.codice, persona }));
    assert.equal(a.corpo.esito, 'ok', JSON.stringify(a.corpo));
  };
  const A = nuovoDispositivo('A'); await registra(A, 'amministratore-di-prova');
  const U1 = nuovoDispositivo('U1'); await registra(U1, 'persona-uno');
  const U2 = nuovoDispositivo('U2'); await registra(U2, 'persona-due');
  const U3 = nuovoDispositivo('U3'); await registra(U3, 'persona-tre');
  return { chiedi, registro, accessi, A, U1, U2, U3 };
}
