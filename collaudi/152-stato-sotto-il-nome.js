// Collaudo 152 — Bolle e Foto: lo stato della riga sta sotto il nome del cantiere; le parole nuove (Designer, 29/12/2026
// 09:23). DATI INVENTATI: autori e note di prova, i cantieri dell'elenco dell'app.
//
// PREVISIONE, scritta prima di girarlo sul codice di 2c22b8a:
//   1  a 360 e a 390, in tutti gli stati («Si invia appena c’è rete», «Invio in corso», inviata con «Correggi», errore con
//      «Riprova») la frase sta sotto il nome del cantiere, allineata al nome, col suo segno (rosso: stava a destra);
//   2  il cantiere si legge intero, al più su due righe, per tutti i cantieri dell'elenco, anche con «pag. 1/3» (rosso);
//   3  la riga non cambia forma fra uno stato e l'altro senza pulsanti: stessa altezza (rosso); niente scorre di lato;
//   4  da PC (1366) la stessa forma (rosso);
//   5  le frasi di memoria piena coi numeri 0, 1 e 2 e quella delle Segnalazioni (rosse: non c'erano);
//   6  Magazzino: «Manca dal nuovo archivio: …; avvisa Francesco.» (rosso); quella dell'impostazione (verde anche prima);
//   7  «avvisa Francesco» in una forma sola nell'app, salvo le due del Giro fatture sulla commessa fuori elenco, che
//      fra le decisioni di Francesco del 19/12/2026 sono scritte per esteso (rosso: quattro forme lunghe).
// Con SCHERMATE=<cartella> salva la tavola di Bolle senza rete a 360 (TIMBRO nel nome).
const fs = require('fs');
const path = require('path');
const { nuovoTelefono, configura, materiale } = require('./aiuto');

const RADICE = path.join(__dirname, '..');
const SPAZIO = 'Libera spazio (foto e video della galleria) e riprova.';
const MODULI = {
  bolle: { archivio: 'llitalia-bolle', campo: 'cantiere', contatori: '#bolle-contatori' },
  foto: { archivio: 'llitalia-foto', campo: 'commessa', contatori: '#foto-contatori' },
};
const PAROLE = { in_coda: 'Si invia appena c’è rete', invio: 'Invio in corso', inviata: /^(✓ )?Inviata$/, errore: 'Errore' };

module.exports = {
  nome: 'Bolle e Foto: lo stato sotto il nome del cantiere, e le parole nuove',

  async esegui({ browser, app, flow, registro, aiuto }) {
    const jpeg = fs.readFileSync(materiale('bolla.jpg')).toString('base64');
    const { contesto, pagina, errori } = await nuovoTelefono(browser, { viewport: { width: 360, height: 800 }, timezoneId: 'Europe/Rome' });
    await configura(pagina, app.indirizzo, {
      bolle: { endpoint: flow.endpoint('bolle'), token: 'PROVA', conservaUltime: 99 },
      foto: { endpoint: flow.endpoint('foto'), token: 'PROVA', conservaUltime: 99, limiteMB: 20 },
    });
    await aiuto.attendiInstallazione(pagina);
    const cantieri = await pagina.evaluate(async () => (await import('./core/cantieri.js')).CANTIERI.map(c => c.codice));

    // Le righe si scrivono a pagina aperta e senza rete: il motore non le tocca e ogni stato resta com'è.
    const metti = (modulo, righe) => pagina.evaluate(async ({ m, archivio, campo, righe: r, b64 }) => {
      const blob = new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });
      const db = await new Promise((ok, ko) => { const x = indexedDB.open(archivio); x.onsuccess = () => ok(x.result); x.onerror = () => ko(x.error); });
      const tx = db.transaction('foto', 'readwrite');
      tx.objectStore('foto').clear();
      r.forEach((riga, i) => tx.objectStore('foto').put({
        id: `prova-${i}`, stato: riga.stato, [campo]: riga.cantiere, autore: 'Operaio Uno', fase: '', nota: '', foto: blob, byte: blob.size,
        anteprima: blob, miniatura: null, tipo: 'ARCHIVIO', genere: 'foto', estensione: 'jpg', mime: 'image/jpeg', nome: `prova${i}.jpg`,
        creatoIl: Date.now() - i * 1000, accodatoIl: Date.now(), inviatoIl: riga.stato === 'inviata' ? Date.now() : null, tentativi: riga.stato === 'errore' ? 1 : 0,
        ultimoErrore: riga.stato === 'errore' ? 'Errore del server: 503' : '', erroreStato: riga.stato === 'errore' ? 503 : 0, progressivo: i + 1,
        idBolla: `bolla-${i}`, pagina: 1, pagine: riga.pagine || 1, impronta: '', qualita: 'ok', timestampDispositivo: '2026-12-29T10:00:00+01:00', dataScatto: '2026-12-29T10:00:00+01:00', scattoStimato: 'NO',
      }));
      await new Promise((ok, ko) => { tx.oncomplete = ok; tx.onerror = () => ko(tx.error); });
      db.close();
      window.dispatchEvent(new Event('offline'));
    }, { m: modulo, archivio: MODULI[modulo].archivio, campo: MODULI[modulo].campo, righe, b64: jpeg });

    const leggi = () => pagina.$$eval('#lista-coda > li', voci => voci.map(li => {
      const nome = li.querySelector('.coda-cantiere');
      const stato = li.querySelector('.badge');
      const sotto = li.querySelector('.coda-sotto');
      const testo = document.createRange();
      testo.selectNodeContents(nome);
      // Una riga nuova comincia sotto la metà di quella prima: «pag. 1/3» è scritto più piccolo e sta qualche pixel più in
      // basso del nome sulla stessa riga, quindi contare i bordi alti diversi dava tre righe dove se ne vedono due.
      const righe = [...testo.getClientRects()].filter(r => r.width > 0).sort((a, b) => a.top - b.top)
        .reduce((x, r) => (r.top > x.meta ? { n: x.n + 1, meta: r.top + r.height / 2 } : x), { n: 0, meta: -Infinity }).n;
      const n = nome.getBoundingClientRect();
      const s = stato.getBoundingClientRect();
      // Il testo vero (non la scatola) che finisce sotto un pulsante della riga.
      const coperti = [...li.querySelectorAll('button')].some(b => {
        const q = b.getBoundingClientRect();
        return [...li.querySelectorAll('.coda-cantiere, .badge, .coda-sotto, .errore-msg')].some(x => {
          const parole = document.createRange();
          parole.selectNodeContents(x);
          return [...parole.getClientRects()].some(p => p.width > 0 && p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 1 && p.bottom > q.top + 1);
        });
      });
      return {
        coperti,
        nome: nome.textContent.trim(), stato: stato.textContent.trim(), segno: getComputedStyle(stato, '::before').content,
        sinistra: Math.round(s.left - n.left), scarto: Math.round(s.top - n.bottom), primaDellOra: s.bottom <= sotto.getBoundingClientRect().top + 1,
        intero: nome.scrollHeight <= nome.clientHeight + 1 && nome.scrollWidth <= nome.clientWidth + 1, righe, statoIntero: stato.scrollWidth <= stato.clientWidth + 1 && s.right <= li.getBoundingClientRect().right + 1,
        pulsanti: [...li.querySelectorAll('button')].map(b => b.textContent.trim()), alta: Math.round(li.getBoundingClientRect().height),
      };
    }));
    const giusta = (r, atteso) => (atteso instanceof RegExp ? atteso.test(r.stato) : r.stato === atteso)
      && r.sinistra === 0 && r.scarto >= 0 && r.scarto <= 8 && r.primaDellOra && r.statoIntero && r.segno !== 'none' && r.segno !== 'normal';

    for (const modulo of ['bolle', 'foto']) {
      registro.titolo(`${modulo === 'bolle' ? 'Bolle' : 'Foto'}: lo stato sotto il nome`);
      await contesto.setOffline(false);
      await pagina.setViewportSize({ width: 360, height: 800 });
      await pagina.goto(`${app.indirizzo}/index.html#/${modulo}`);
      await pagina.waitForSelector(MODULI[modulo].contatori);
      await pagina.waitForTimeout(500);
      await contesto.setOffline(true);
      for (const larghezza of [360, 390, 1366]) {
        await pagina.setViewportSize({ width: larghezza, height: 800 });
        for (const stato of Object.keys(PAROLE)) {
          const righe = cantieri.flatMap(cantiere => [{ stato, cantiere }, ...(modulo === 'bolle' ? [{ stato, cantiere, pagine: 3 }] : [])]);
          await metti(modulo, righe);
          await aiuto.attendi(pagina, ({ n, s }) => { const v = [...document.querySelectorAll('#lista-coda .badge')]; return v.length === n && v.every(b => new RegExp(s).test(b.textContent)); },
            `${stato} a video`, 8000, { n: righe.length, s: PAROLE[stato] instanceof RegExp ? PAROLE[stato].source : PAROLE[stato] }).catch(() => false);
          const viste = await leggi();
          const storte = viste.filter(r => !giusta(r, PAROLE[stato]));
          registro.controlla(`${larghezza}, ${stato}: la frase sotto il nome, allineata, col suo segno`, viste.length === righe.length && storte.length === 0, `${storte.length} storte su ${viste.length}: ${JSON.stringify(storte[0] || '')}`);
          const tagliati = viste.filter(r => !r.intero || r.righe > 2);
          registro.controlla(`${larghezza}, ${stato}: il cantiere intero, al più su due righe`, viste.length > 0 && tagliati.length === 0, tagliati.map(r => `${r.nome} (${r.righe})`).join(' · '));
          if (stato === 'inviata' || stato === 'errore') {
            registro.controlla(`${larghezza}, ${stato}: resta il suo pulsante, e non copre niente`, viste.length > 0 && viste.every(r => !r.coperti && r.pulsanti.join() === (stato === 'inviata' ? 'Correggi' : 'Riprova')), JSON.stringify(viste[0] && viste[0].pulsanti));
          }
        }
        registro.controlla(`${larghezza}: niente scorre di lato`, await pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      }
      await pagina.setViewportSize({ width: 360, height: 800 });
      await metti(modulo, [{ stato: 'in_coda', cantiere: 'MNG' }, { stato: 'invio', cantiere: 'MNG' }]);
      await aiuto.attendi(pagina, () => document.querySelectorAll('#lista-coda > li').length === 2, 'due righe', 5000).catch(() => false);
      // Un pixel di tolleranza sull'altezza: l'ultima riga dell'elenco non ha il filo sotto (89 e 88).
      const due = await leggi();
      registro.controlla('fra «Si invia appena c’è rete» e «Invio in corso» la riga non cambia forma', due.length === 2 && Math.abs(due[0].alta - due[1].alta) <= 1 && due[0].righe === due[1].righe && due[0].stato !== due[1].stato, JSON.stringify(due.map(r => [r.stato, r.alta, r.righe])));
      if (modulo === 'bolle' && process.env.SCHERMATE) {
        fs.mkdirSync(process.env.SCHERMATE, { recursive: true });
        await metti(modulo, [{ stato: 'in_coda', cantiere: 'MNG' }, { stato: 'in_coda', cantiere: 'SNU' }, { stato: 'invio', cantiere: 'MAR' }, { stato: 'errore', cantiere: 'SNZ2.1' }, { stato: 'inviata', cantiere: 'BRU', pagine: 2 }]);
        await aiuto.attendi(pagina, () => document.querySelectorAll('#lista-coda > li').length === 5, 'cinque righe', 5000);
        const alto = await pagina.evaluate(() => Math.ceil(document.querySelector('#sezione-coda').getBoundingClientRect().bottom + 120));
        await pagina.setViewportSize({ width: 360, height: Math.max(800, alto) });
        await pagina.waitForTimeout(500);
        await pagina.screenshot({ path: path.join(process.env.SCHERMATE, `AppTavolaBolleSenzaRete360Chiaro${process.env.TIMBRO || ''}Claude.png`) });
        await pagina.setViewportSize({ width: 360, height: 800 });
      }
      await metti(modulo, []);
    }
    await contesto.setOffline(false);

    registro.titolo('Le frasi di memoria piena, coi numeri');
    const frasi = await pagina.evaluate(async () => {
      const e = await import('./core/errori.js');
      const f = (nome, ...x) => (typeof e[nome] === 'function' ? e[nome](...x) : 'non c\'è');
      return {
        invio: [[0, 0], [2, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 1], [2, 3]].map(([p, q]) => f('fraseMemoriaInvio', p, q)),
        segnalazioni: [0, 1, 2].map(n => f('fraseMemoriaSegnalazioni', n)),
      };
    });
    const piena = mezzo => `Memoria del telefono piena: ${mezzo}. ${SPAZIO}`;
    const attese = ['', '', piena('la foto è salva ma non parte'), piena('le foto sono salve ma non partono'),
      piena('1 foto è partita, 1 è salva ma non parte'), piena('1 foto è partita, 2 sono salve ma non partono'),
      piena('2 foto sono partite, 1 è salva ma non parte'), piena('2 foto sono partite, 3 sono salve ma non partono')];
    attese.forEach((a, i) => registro.controlla(a ? `«${a}»` : 'niente di fermo: nessuna frase', frasi.invio[i] === a, frasi.invio[i]));
    [['', 0], [piena('la segnalazione è salva ma non parte'), 1], [piena('le segnalazioni sono salve ma non partono'), 2]].forEach(([a, n]) =>
      registro.controlla(`Segnalazioni, ${n}: «${a}»`, frasi.segnalazioni[n] === a, frasi.segnalazioni[n]));

    registro.titolo('Magazzino e «avvisa Francesco»');
    const magazzino = await pagina.evaluate(async () => {
      const { fraseDi } = await import('./modules/magazzino/servizio.js');
      return ['carichi_non_copiati', 'archivio_non_configurato'].map(caso => String(fraseDi({ caso, lista: 'carichi', stato: 502 })).split(' [')[0]);
    });
    registro.controlla('«Manca dal nuovo archivio: l\'elenco dei carichi; avvisa Francesco.»', magazzino[0].startsWith('Manca dal nuovo archivio: l\'elenco dei carichi; avvisa Francesco.'), magazzino[0]);
    registro.controlla('«L\'archivio dei carichi non è impostato bene: avvisa Francesco.»', magazzino[1].startsWith('L\'archivio dei carichi non è impostato bene: avvisa Francesco.'), magazzino[1]);
    const lunghe = [];
    const cerca = cartella => {
      for (const v of fs.readdirSync(cartella, { withFileTypes: true })) {
        const dove = path.join(cartella, v.name);
        if (v.isDirectory()) cerca(dove);
        else if (v.name.endsWith('.js')) {
          fs.readFileSync(dove, 'utf8').split('\n').forEach(riga => {
            if (!/^\s*\/\//.test(riga) && /avvisa Francesco Lando/i.test(riga)) lunghe.push(`${path.relative(RADICE, dove).split(path.sep).join('/')}: ${(/Commessa non presente/.exec(riga) || ['altra'])[0]}`);
          });
        }
      }
    };
    for (const c of ['core', 'modules']) cerca(path.join(RADICE, c));
    registro.controlla('una forma sola, salvo le due del Giro sulla commessa fuori elenco',
      lunghe.sort().join(' | ') === 'modules/giro-fatture/index.js: Commessa non presente | modules/giro-fatture/servizio.js: Commessa non presente', lunghe.join(' | '));

    registro.titolo('Console');
    registro.controllaConsole(errori, ['Failed to load resource', 'ERR_INTERNET_DISCONNECTED']);
    await contesto.close();
  },
};
