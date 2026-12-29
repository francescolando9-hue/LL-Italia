// La validazione delle fatture (dalla 0.60.0, specifica del pannello di
// validazione, §2 e §3, fase 1). Le azioni stanno nella funzione
// `stato-fatture` (stesse serrature: chiave, codice, firma del dispositivo):
//
//   validatori   (amministra) le persone attive con «Validazione fatture» accesa
//   gira         (amministra) { chiave, persona, nota?, idEvento }
//   da-validare  le fatture girate: a chi valida le sue; a chi amministra tutte
//   scheda       { chiave }: la fattura, le sue validazioni, le precedenti dello
//                stesso fornitore
//   valida       { chiave, esito, nota?, idEvento }
//   copia        { chiave, girata? }: il PDF della fattura (o di una precedente),
//                in binario, senza conservarlo (dalla decisione delle 15:31)
//
// Parole di Francesco (08/12/2026): «Giovanni e Domenico e Maurizio dall'app
// desktop dovrebbero poter validare alcune fatture di loro competenza che io
// gli giro»; «la loro validazione conta come suggerimento per il mio giro di
// autorizzazione finale». Col riquadro: chi vede «Girate + precedenti».
//
// Regole che fa valere il SERVER, non l'interfaccia (§3, «Sul server»):
//   - chi non amministra vede una fattura, e la sua scheda, SOLO se c'è una riga
//     di giro alla sua persona per quella chiave; il controllo si fa PRIMA di
//     leggere la fattura e prima di scrivere;
//   - le precedenti dello stesso fornitore solo dentro la scheda, quindi solo
//     per una fattura girata a lui;
//   - la validazione non cambia lo Stato: si scrive solo in ValidazioniFatture;
//   - una validazione nuova non cancella la vecchia: conta l'ultima;
//   - persona disattivata, modulo spento, dispositivo senza persona: rifiutati,
//     ognuno col suo caso.
import { firmaDi, ID_PERSONA } from './identita.js';
import { CHIAVE_FATTURA, ID_RIGA, causaErroreLista } from './lista-stato-fatture.js';
import { ESITI, NOTA_MAX, ID_EVENTO, causaErroreValidazioni } from './lista-validazioni.js';
import { STATO_COPIA } from './copia-fattura.js';
import { causaErroreRighe } from './lista-esiti-righe.js';

export const AZIONI_VALIDAZIONE = ['validatori', 'gira', 'da-validare', 'scheda', 'valida', 'copia'];
export const MODULO = 'validazione-fatture';
// Quante fatture al massimo nell'elenco «Da validare» (le più recenti girate).
export const MAX_ELENCO = 100;

const risposta = (stato, corpo) => ({ stato, corpo });
const testoValido = s => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f<>]/.test(s);

// Ordinate per tempo: prima `Quando`, a parità l'ID (l'ordine di scrittura).
const piuRecente = (a, b) => String(b.quando).localeCompare(String(a.quando)) || b.id - a.id;

// Per ogni coppia fattura+persona: il giro più recente e l'ultima validazione.
export function riassumi(righe) {
  const coppie = new Map();
  for (const r of [...righe].sort(piuRecente)) {
    if (r.numeroLinea !== null) continue; // la 0.60.0 valida la fattura intera
    const k = `${r.chiave}\u0000${r.idPersona}`;
    if (!coppie.has(k)) coppie.set(k, { chiave: r.chiave, idPersona: r.idPersona, persona: r.persona, giro: null, ultima: null });
    const c = coppie.get(k);
    if (!r.esito && !c.giro) c.giro = r;
    if (r.esito && !c.ultima) c.ultima = r;
  }
  return [...coppie.values()];
}

// `righe` (dalla 0.61.0): la lista EsitiRigheFatture (src/lista-esiti-righe.js),
// sola lettura; senza, la scheda arriva senza righe (`casoRighe`).
export function creaValidazione({ lista, validazioni, identita, copie = null, righe: esitiRighe = null, ora = () => Date.now() }) {
  // Chi supervisiona la Validazione fatture (dalla 0.63.0, §9 B, scelta 4: chi
  // amministrava ce l'ha dalla conversione): gira, vede tutte le validazioni,
  // apre ogni scheda. Fino alla 0.62.0 era «chi amministra». Un contesto senza
  // livelli (collaudi di prima) vale come prima.
  const sv = c => (Array.isArray(c.supervisiona) ? c.supervisiona.includes('validazione-fatture') : c.amministra === true);

  // Chi può usare la validazione, e perché no. `c` è il contesto dell'identità.
  function rifiutoDi(c) {
    if (sv(c)) return null;
    if (c.persona && !c.persona.attiva) return risposta(403, { esito: 'persona_non_attiva' });
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    if (!c.validaFatture) return risposta(403, { esito: 'validazione_spenta' });
    return null;
  }

  // `chiaveMassima` la dice il database; con le liste non c'è, e vale la sola forma.
  const chiaveDi = p => {
    const chiave = String(p.chiave || '');
    return CHIAVE_FATTURA.test(chiave) && !(chiave.length > validazioni?.chiaveMassima) ? chiave : '';
  };
  function notaDi(p) {
    const nota = String(p.nota === undefined || p.nota === null ? '' : p.nota).trim();
    if (nota.length > NOTA_MAX) return { rifiuto: risposta(400, { esito: 'nota_lunga', massimo: NOTA_MAX }) };
    if (!testoValido(nota)) return { rifiuto: risposta(400, { esito: 'payload_incompleto', campo: 'nota' }) };
    return { nota };
  }

  // Un errore della lista dello Stato fatture o di quella delle validazioni.
  function guastoLista(e, log, passo) {
    log.registra(passo, e);
    return risposta(502, { esito: causaErroreLista(e) });
  }
  function guastoValidazioni(e, log, passo) {
    log.registra(passo, e);
    // Un rifiuto del database (dato non valido, fattura assente, codice già usato) dice da sé la risposta.
    if (e && e.rifiuto) return risposta(e.rifiuto.stato, e.rifiuto.corpo);
    return risposta(502, { esito: causaErroreValidazioni(e) });
  }

  // Il giro alla persona per questa chiave, o null. Prima di ogni lettura della
  // fattura per chi non amministra.
  async function giroA(chiave, idPersona) {
    const righe = await validazioni.diPersona(idPersona);
    return riassumi(righe.filter(r => r.chiave === chiave)).find(x => x.giro) || null;
  }

  async function validatori(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_amministratore' });
    let persone;
    try {
      persone = await identita.elencoPersone();
    } catch (e) {
      log.registra('persone_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    return risposta(200, {
      esito: 'ok',
      persone: persone.filter(p => p.attiva && p.tipo === 'persona' && p.moduli.includes(MODULO))
        .map(p => ({ id: p.id, firma: firmaDi(p) }))
        .sort((a, b) => a.firma.localeCompare(b.firma, 'it')),
    });
  }

  async function gira(d, c, log) {
    if (!sv(c)) return risposta(403, { esito: 'non_amministratore' });
    const p = d.parametri || {};
    const chiave = chiaveDi(p);
    if (!chiave) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    if (!ID_PERSONA.test(String(p.persona || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'persona' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    let persona;
    try {
      persona = await identita.persona(p.persona);
    } catch (e) {
      log.registra('persone_lettura', e);
      return risposta(500, { esito: 'errore_telefoni' });
    }
    if (!persona) return risposta(404, { esito: 'persona_sconosciuta' });
    if (!persona.attiva) return risposta(409, { esito: 'persona_disattivata', persona: firmaDi(persona) });
    if (!persona.moduli.includes(MODULO)) return risposta(409, { esito: 'persona_senza_validazione', persona: firmaDi(persona) });
    let fattura;
    try {
      [fattura] = await lista.perChiavi([chiave]);
    } catch (e) {
      return guastoLista(e, log, 'lista');
    }
    if (!fattura) return risposta(404, { esito: 'fattura_non_trovata' });
    try {
      // La stessa richiesta ripetuta (rete caduta dopo la scrittura): è già fatta.
      const gia = await validazioni.perIdEvento(p.idEvento, { chiave, idPersona: persona.id });
      if (gia) return risposta(200, { esito: 'ok', gia: true, giratoIl: gia.giratoIl, persona: gia.persona });
      const prima = await giroA(chiave, persona.id);
      if (prima) return risposta(409, { esito: 'gia_girata', persona: firmaDi(persona), giratoIl: prima.giro.giratoIl });
      const adesso = new Date(ora()).toISOString();
      const scritta = await validazioni.scrivi({
        Title: p.idEvento, Chiave: chiave, IdPersona: persona.id, Persona: firmaDi(persona), Nota: n.nota,
        Quando: adesso, GiratoDa: c.firma || 'Amministratore', GiratoIl: adesso, Dispositivo: d.impronta,
      });
      // Due tocchi insieme: l'evento l'ha già scritto l'altro (`gia`).
      if (scritta && scritta.gia) return risposta(200, { esito: 'ok', gia: true, giratoIl: scritta.giratoIl, persona: scritta.persona });
      log.accesso(`gira impronta=${d.impronta} da=${JSON.stringify(c.firma || '')} a=${persona.id} chiave=${JSON.stringify(chiave)}`);
      return risposta(200, { esito: 'ok', persona: firmaDi(persona), giratoIl: adesso });
    } catch (e) {
      return guastoValidazioni(e, log, 'validazioni');
    }
  }

  async function daValidare(d, c, log) {
    const no = rifiutoDi(c);
    if (no) return no;
    let coppie;
    try {
      // Chi amministra: le ultime righe di tutti. Gli altri: SOLO le proprie
      // (filtro `IdPersona` nella lettura, non dopo).
      const righe = sv(c) ? await validazioni.ultime() : await validazioni.diPersona(c.persona.id);
      coppie = riassumi(righe).filter(x => x.giro && (sv(c) || x.idPersona === c.persona.id));
    } catch (e) {
      return guastoValidazioni(e, log, 'validazioni');
    }
    coppie.sort((a, b) => piuRecente(a.giro, b.giro));
    const oltre = Math.max(0, coppie.length - MAX_ELENCO);
    coppie = coppie.slice(0, MAX_ELENCO);
    let fatture;
    try {
      fatture = new Map((await lista.perChiavi(coppie.map(x => x.chiave))).map(f => [f.chiave, f]));
    } catch (e) {
      return guastoLista(e, log, 'lista');
    }
    log.accesso(`da-validare impronta=${d.impronta} persona=${JSON.stringify(c.firma || '')} righe=${coppie.length}`);
    return risposta(200, {
      esito: 'ok',
      amministra: sv(c),
      righe: coppie.map(x => ({
        ...(fatture.get(x.chiave) || { chiave: x.chiave }),
        nellaLista: fatture.has(x.chiave),
        persona: x.persona,
        idPersona: x.idPersona,
        giratoDa: x.giro.giratoDa,
        giratoIl: x.giro.giratoIl,
        notaGiro: x.giro.nota,
        validazione: x.ultima ? { esito: x.ultima.esito, nota: x.ultima.nota, quando: x.ultima.quando, persona: x.ultima.persona } : null,
      })),
      oltre,
    });
  }

  async function scheda(d, c, log) {
    const no = rifiutoDi(c);
    if (no) return no;
    const p = d.parametri || {};
    let chiave = chiaveDi(p);
    // Da un collegamento arriva il numero di riga: qui diventa la chiave, e i controlli sono gli stessi. A chi non
    // amministra un numero che non c'è risponde come uno di una fattura non sua.
    if (!chiave && ID_RIGA.test(String(p.id || ''))) {
      let trovata;
      try {
        trovata = await lista.perId(String(p.id));
      } catch (e) {
        return guastoLista(e, log, 'lista');
      }
      if (!trovata || !trovata.chiave) return sv(c) ? risposta(404, { esito: 'fattura_non_trovata' }) : risposta(403, { esito: 'non_girata' });
      chiave = trovata.chiave;
    }
    if (!chiave) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    let righe;
    try {
      // Il filtro per persona PRIMA di leggere la fattura.
      if (!sv(c) && !(await giroA(chiave, c.persona.id))) {
        log.accesso(`scheda rifiutata impronta=${d.impronta} persona=${JSON.stringify(c.firma)} chiave=${JSON.stringify(chiave)}`);
        return risposta(403, { esito: 'non_girata' });
      }
      righe = await validazioni.dellaFattura(chiave);
    } catch (e) {
      return guastoValidazioni(e, log, 'validazioni');
    }
    let fattura;
    let precedenti;
    try {
      [fattura] = await lista.perChiavi([chiave]);
      if (!fattura) return risposta(404, { esito: 'fattura_non_trovata' });
      precedenti = await lista.precedenti({ fornitore: fattura.fornitore, data: fattura.data, chiave });
    } catch (e) {
      return guastoLista(e, log, 'lista');
    }
    // Dalla 0.61.0 le righe colorate col motivo, il listino, il concordato e il
    // SAL (EsitiRigheFatture, scritta dal giro). Dopo il controllo del giro,
    // come la fattura. Se la lista non risponde la scheda si apre lo stesso, e
    // dice perché le righe mancano.
    let righeFattura = null;
    let casoRighe = esitiRighe ? '' : 'righe_non_configurate';
    if (esitiRighe) {
      try {
        righeFattura = await esitiRighe.dellaFattura(chiave);
      } catch (e) {
        log.registra('righe', e);
        casoRighe = causaErroreRighe(e);
      }
    }
    // Sulla fattura girata a lei, chi valida vede anche le validazioni degli
    // altri (decisione di Francesco del 08/12, riferita dal Designer). La nota
    // del giro, invece, la legge solo la persona a cui è scritta (e chi amministra).
    const tutte = righe.filter(r => r.numeroLinea === null).sort(piuRecente);
    const mia = idPersona => !sv(c) && idPersona === c.persona.id;
    log.accesso(`scheda impronta=${d.impronta} persona=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)}`);
    return risposta(200, {
      esito: 'ok',
      amministra: sv(c),
      fattura,
      girate: riassumi(tutte).filter(x => x.giro).map(x => ({
        persona: x.persona, idPersona: x.idPersona, mia: mia(x.idPersona), giratoDa: x.giro.giratoDa, giratoIl: x.giro.giratoIl,
        notaGiro: sv(c) || mia(x.idPersona) ? x.giro.nota : '',
        validazione: x.ultima ? { esito: x.ultima.esito, nota: x.ultima.nota, quando: x.ultima.quando } : null,
      })),
      storico: tutte.filter(r => r.esito).map(r => ({ persona: r.persona, mia: mia(r.idPersona), esito: r.esito, nota: r.nota, quando: r.quando })),
      precedenti,
      righe: righeFattura,
      ...(casoRighe ? { casoRighe } : {}),
    });
  }

  async function valida(d, c, log) {
    const no = rifiutoDi(c);
    if (no) return no;
    // Anche chi amministra valida da una persona: la validazione si firma.
    if (!c.registrato) return risposta(403, { esito: 'dispositivo_non_registrato' });
    const p = d.parametri || {};
    const chiave = chiaveDi(p);
    if (!chiave) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    if (!ESITI.includes(p.esito)) return risposta(400, { esito: 'esito_mancante' });
    if (!ID_EVENTO.test(String(p.idEvento || ''))) return risposta(400, { esito: 'payload_incompleto', campo: 'idEvento' });
    const n = notaDi(p);
    if (n.rifiuto) return n.rifiuto;
    try {
      const gia = await validazioni.perIdEvento(p.idEvento, { chiave, idPersona: c.persona.id });
      if (gia) return risposta(200, { esito: 'ok', gia: true, quando: gia.quando });
      // Il filtro per persona PRIMA di scrivere.
      const giro = await giroA(chiave, c.persona.id);
      if (!giro && !sv(c)) return risposta(403, { esito: 'non_girata' });
      if (!giro) {
        // Chi amministra valida anche una fattura non girata: deve esistere.
        let fattura;
        try {
          [fattura] = await lista.perChiavi([chiave]);
        } catch (e) {
          return guastoLista(e, log, 'lista');
        }
        if (!fattura) return risposta(404, { esito: 'fattura_non_trovata' });
      }
      const adesso = new Date(ora()).toISOString();
      const scritta = await validazioni.scrivi({
        Title: p.idEvento, Chiave: chiave, IdPersona: c.persona.id, Persona: c.firma, Esito: p.esito, Nota: n.nota,
        Quando: adesso, GiratoDa: giro ? giro.giro.giratoDa : '', GiratoIl: giro ? giro.giro.giratoIl : '', Dispositivo: d.impronta,
      });
      if (scritta && scritta.gia) return risposta(200, { esito: 'ok', gia: true, quando: scritta.quando });
      log.accesso(`valida impronta=${d.impronta} persona=${JSON.stringify(c.firma)} chiave=${JSON.stringify(chiave)} esito=${JSON.stringify(p.esito)}`);
      return risposta(200, { esito: 'ok', quando: adesso });
    } catch (e) {
      return guastoValidazioni(e, log, 'validazioni');
    }
  }

  // { chiave, girata? }: il PDF della fattura (decisione di Francesco del
  // 08/12/2026 15:31). Chi non amministra legge la fattura girata a lui o una
  // delle sue precedenti: per una precedente `girata` è la fattura girata, e
  // la precedente deve essere dello stesso fornitore e non più recente. Il
  // controllo del giro si fa PRIMA di leggere la lista e il file.
  async function copia(d, c, log) {
    const p = d.parametri || {};
    const senzaGirata = p.girata === undefined || p.girata === null || p.girata === '';
    // Dalla 0.61.0 (Francesco, 08/12/2026: «Tutti dovrebbero poterle vedere»):
    // da «Cerca le fatture» chi ha il modulo Stato fatture legge la copia di
    // qualsiasi fattura, come la trova nella ricerca. `statoFatture` è già
    // falso per la persona disattivata. Chi valida soltanto: solo le girate.
    const daCerca = senzaGirata && c.statoFatture;
    if (!daCerca) {
      const no = rifiutoDi(c);
      if (no) return no;
    }
    if (!copie) return risposta(503, { esito: 'validazione_non_configurata' });
    const chiave = chiaveDi(p);
    if (!chiave) return risposta(400, { esito: 'payload_incompleto', campo: 'chiave' });
    const girata = senzaGirata ? chiave : chiaveDi({ chiave: p.girata });
    if (!girata) return risposta(400, { esito: 'payload_incompleto', campo: 'girata' });
    try {
      if (!sv(c) && !daCerca && !(await giroA(girata, c.persona.id))) {
        log.accesso(`copia rifiutata impronta=${d.impronta} persona=${JSON.stringify(c.firma)} chiave=${JSON.stringify(chiave)}`);
        return risposta(403, { esito: 'non_girata' });
      }
    } catch (e) {
      return guastoValidazioni(e, log, 'validazioni');
    }
    let fattura;
    try {
      const righe = await lista.perChiavi(girata === chiave ? [chiave] : [chiave, girata]);
      fattura = righe.find(r => r.chiave === chiave);
      const base = righe.find(r => r.chiave === girata);
      if (!fattura || !base) return risposta(404, { esito: 'fattura_non_trovata' });
      if (girata !== chiave && (fattura.fornitore !== base.fornitore || String(fattura.data) > String(base.data))) {
        log.accesso(`copia rifiutata (non precedente) impronta=${d.impronta} chiave=${JSON.stringify(chiave)}`);
        return risposta(403, { esito: 'non_girata' });
      }
    } catch (e) {
      return guastoLista(e, log, 'lista');
    }
    try {
      const byte = await copie.leggi(fattura.fattura);
      log.accesso(`copia impronta=${d.impronta} persona=${JSON.stringify(c.firma || '')} chiave=${JSON.stringify(chiave)} byte=${byte.length}`);
      return { stato: 200, binario: byte, tipo: 'application/pdf' };
    } catch (e) {
      log.registra('copia', e);
      const caso = e && e.caso in STATO_COPIA ? e.caso : 'errore_copia';
      return risposta(STATO_COPIA[caso], { esito: caso });
    }
  }

  return {
    async gestisci(d, c, log) {
      switch (d.azione) {
        case 'validatori': return validatori(d, c, log);
        case 'gira': return gira(d, c, log);
        case 'da-validare': return daValidare(d, c, log);
        case 'scheda': return scheda(d, c, log);
        case 'copia': return copia(d, c, log);
        default: return valida(d, c, log);
      }
    },
  };
}
