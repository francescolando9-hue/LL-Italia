# Ritorno a Cowork — App 0.62.0, ramo `lavoro0620-rinnovo` (rinnovo «Ordine quieto»)

- **Da:** sessione App · 0.62.0 · Rinnovo (Claude Code). Scritto il 09/12/2026 alle 02:05.
- **Per:**
  - App · Responsabile;
  - la principale «App · 0.62.0 · Sviluppo», che unisce i rami.
- **Base:** `84d476d`. **Testa:** vedi «Commit». Il ramo non è unito a main e non è stato rilasciato. La versione è ferma alla 0.61.0, in `sw.js` e `core/versione.js`, perché il numero lo mette la principale.

## Consegna eseguita

Riferimento: la consegna di App · Responsabile e le decisioni del Designer:
- elenco del rinnovo del 08/12 alle 21:52;
- emoji a 28 px, 23:22;
- riquadri spostabili, 23:30;
- testi delle 23:38;
- schermate da telefono del 09/12 alle 01:31;
- testi d'errore ed F6 alle 01:41;
- colore dell'errore in scuro alle 01:53.

**Divisione con la principale, concordata in chat:**
- io ho fatto struttura e CSS;
- lei porta i testi decisi;
- dove ho rifatto un markup ho lasciato le stringhe com'erano, salvo i casi elencati in «Testi cambiati».

## Commit (da 84d476d, esclusi)

| Commit | Cosa |
|---|---|
| 31ea850 | Collaudi: porta scelta con `COLLAUDI_PORTA` |
| 6fe5d08 | Rinnovo: tipografia a due pesi, titolo di pagina, barra e tessere con emoji a 28, segmenti di Stato fatture, distruttivi (P14) |
| 6270302 | Validazione da PC: elenco nella barra (V7, V8), «La tua validazione» ferma in fondo (V9), Precedente/Successiva |
| 71a8ff6 | Collaudi della forma B (53, 54, 56); «Importo €»; «Da fare» pieno; filtro delle girate a segmenti |
| 055e419 | Segnalazioni e Home (C7, C10, C14, H5, S1–S3), gestionale (GE3, P7), freccia dei menu |
| cbbf931 | Scheda «Oggi» in Bolle e Foto (P5, B5) |
| 721fb96 | Righe della fattura (R1–R7) |
| 23e6dcc | Collaudi 44, 45, 46 adeguati |
| cead025 | `core/riquadri.js`, il pezzo comune dei riquadri spostabili |
| ecd2d3e | Riquadri spostabili nella scheda della fattura da PC |
| 8768d1f | Correzioni dal revisore (vedi «Revisore») |
| 1a62d62 | README; ombra su gettone; commenti dei contatori |
| 87d092d | Collaudo 24: titolo di pagina |
| eb7b356 | Motivo dell'errore intero e rosso (dal collaudo da telefono) |
| 918f6b1 | Cantiere su due righe in «Oggi» (Designer 01:31, punto 3) |
| fca7944 | F6 (a): via «Ricarica dal server» dalla scheda di Foto; via «Nessun invio ancora.» |
| 2f461eb | Riga in errore: causa in parole e comando giusto, `core/riga-errore.js`, collaudo 57 — **in attesa della conferma di App · Responsabile**, vedi «Punti aperti» 1 |
| 442778a | «Apri le impostazioni» su due righe a 360 |
| 850062d | Errore su `app-distruttivo` (rosso anche in scuro); «Riprova tutti» solo se serve |

**File nuovi:**
- `core/riquadri.js`;
- `core/riga-errore.js`;
- `collaudi/57-riga-errore.js`.

I due file di `core/` sono già in `RISORSE` di `sw.js`. Per questo il rilascio deve portare `VERSIONE` e `VERSIONE_CODICE` a 0.62.0 insieme: senza, i telefoni già installati non li scaricano.

## Numeri del collaudo

**Suite intera su 850062d** (`node collaudi/esegui.js`, porta 8143):
- **57 collaudi, 56 verdi;**
- **3014 ✓, 1 ✗**;
- il rosso è il collaudo 42, «dopo Cerca a 360×800 la prima fattura sta nella metà alta», con la prima riga a 400 px su 800. Vedi «Punti aperti» 2.

**Collaudi visti fallire prima della correzione:**
- **53** sul commit ecd2d3e: dopo «Precedente» la scheda non deve ereditare la validazione;
- **24:**
  - su 31ea850: il titolo di pagina;
  - su 87d092d: il motivo dell'errore intero e rosso;
  - su eb7b356: il cantiere su due righe;
  - su fca7944: le frasi d'errore;
  - su 442778a: il rosso in scuro e «Riprova tutti»;
- **32 e 40** su 918f6b1: F6;
- **08** su fca7944: la frase al posto del codice;
- **57:** fallisce se si aggiunge un `new Error` senza frase. L'ho provato su una copia, con un errore inventato.

**Instabili, non riprodotti da soli:**
- il 37 (notifiche: «chiavi VAPID del collaudo valide») ha fallito una volta nella suite intera; da solo è verde, 20 su 20;
- il 40 («a 360 la freccia › sta a destra», 6 px invece di 8–24) ha fallito una volta; rilanciato è verde.

**Collaudo da telefono** (sotto-agente collaudo-mobile, 390×844 e 360×800, chiaro e scuro, 92 schermate):
- nessuno scorrimento orizzontale;
- nessun errore in console;
- «Disponi la pagina» assente al telefono;
- in fondo alla pagina la barra fissa non copre l'ultima riga.

I suoi rilievi o sono corretti, o li ha decisi il Designer (01:31), o stanno in «Punti aperti».

## Revisore

Esito del sotto-agente revisore, rilievi in ordine di gravità.

**Corretti (8768d1f, 1a62d62, 87d092d):**
1. **Bloccante:** dopo «Precedente» o «Successiva» la scheda nuova ereditava la validazione della fattura di prima.
2. Un trascinamento interrotto da un cambio di fascia perdeva il riquadro.
3. Il numero della barra non contava la stessa lista di «1 di N».
4. Il minimo del PDF era doppio: 360 e 420. Ora vale 420 da una fonte sola.
5. Il README non era aggiornato.
6. Il titolo di pagina non aveva un collaudo.

Corrette anche alcune osservazioni minori:
- disposizione salvata malformata;
- nome del riquadro senza escape;
- Tab bloccato con un riquadro preso;
- finestra che si stringe dentro la stessa fascia.

**Non corretti, da decidere:**
- **Larghezza minima del riquadro «Fattura».** DESIGN.md (riga 1144) dice «fattura 560»; il codice usa 440, la stessa minima della scheda. Da chiarire con il Designer.
- **Righe del CLAUDE.md sui contatori «in fondo».** Con P5 non valgono più, e così la tabella della specifica di Foto (riga 584). Il CLAUDE.md si cambia solo con una PR a parte.
- **Icona davanti a «Impostazioni del modulo …».** C6 e B5 si contraddicono; il codice mette l'emoji ⚙️.
- **Listener `resize` e `matchMedia` non rimossi** quando si esce dalla scheda: restano fino al primo evento dopo.

## Ingressi che cambiano comportamento

- **Validazione da PC:**
  - l'elenco sta nella barra di sinistra e segue da dove si arriva;
  - Precedente e Successiva scorrono la stessa lista;
  - i riquadri sono spostabili («Disponi la pagina»). La disposizione si salva in `localStorage`, `llitalia.riquadri.stato-fatture.scheda.<fascia>`.
- **Bolle e Foto:**
  - i conti stanno nella testata di «Oggi»;
  - l'errore a zero è nascosto;
  - la riga in errore dice la causa in parole, con «Riprova», «Apri le impostazioni» o nessun comando;
  - «Riprova tutti» c'è solo se almeno una riga ha «Riprova».
- **Foto:** «Ricarica dal server» non è più nella scheda. Resta la rilettura automatica all'apertura, quando la lista è vuota.
- **Record della coda:** due campi nuovi, `erroreCaso` ed `erroreStato`. `ultimoErrore` resta come prima ed è il motivo tecnico.

## Testi cambiati (per la principale)

**Di struttura, fatti da me:**
- «Coda invii» diventa «Oggi»;
- i conti «N scattata/e · N inviata/e · N in attesa · N errore/i», con l'errore solo se c'è;
- tolti:
  - la descrizione delle tessere;
  - l'h2 nelle schede;
  - la spunta dei segmenti;
  - «‹ Torna ai risultati» da PC;
  - la nota delle segnalazioni;
  - «Nessun invio ancora.»;
  - «Non trovi un invio fatto da questo telefono?» e «Ricarica dal server» in Foto;
- il titolo di pagina h1 su ogni pagina di un modulo («Bolle», «Foto cantiere», «Segnalazioni», «Stato fatture»…);
- «Importo €»;
- «Tutti gli stati» e «tutti i cantieri»;
- «Sono le prime N: restringi la ricerca.»;
- in testa all'elenco nella barra: «· N da fare» e «Girate»;
- l'emoji ⚙️ davanti a «Impostazioni del modulo Bolle/Foto».

**Nuovi:**
- «Disponi la pagina», «Disposizione di base», «Annulla», «Fatto», «Fattura», «Righe», «PDF»;
- «La tua disposizione non entra: c'è quella di base.»;
- le frasi dell'annuncio da tastiera («Righe: colonna 1 di 2, posto 1 di 2.», «… preso.», «… lasciato.», «… rimesso dov'era.», «…: da questa parte non c'è una colonna larga abbastanza.»).

**Per i lettori di schermo:**
- «Altre pagine del modulo Bolle/Foto»;
- «Risultati della ricerca»;
- «riquadro da spostare».

**Frasi d'errore della riga di «Oggi»:** sono i 27 casi del Designer delle 01:41, in `core/riga-errore.js`, controllati dal collaudo 57.

**Lasciati alla principale, decisi ma non fatti da me:**
- l'ora senza la data nella riga di «Oggi» («01:23 · Paolo Sanzarello»);
- H2, H6, B2, B8, V6 («Torna all'elenco»), SF11, GE6, P12, P13/C17, C18, C25, C19, «Fotografa», «Uso condiviso».

## Punti aperti

1. **Regola dei messaggi d'errore**, da confermare per App · Responsabile. Il CLAUDE.md vuole «fra parentesi il motivo tecnico»; il Designer vuole niente codici sullo schermo.
   - Il commit 2f461eb tiene una frase per ogni causa che chi usa l'app distingue. Il motivo tecnico resta nel record: `ultimoErrore`, `erroreCaso`, `erroreStato`.
   - Se la conferma non arriva, 2f461eb, 442778a e 850062d si tolgono con un revert. 850062d porta anche il rosso in scuro, che va rifatto a parte.
2. **Collaudo 42 a 360×800.** Il titolo di pagina al telefono spinge in basso la prima fattura.
   - Se il titolo è deciso, si adegua il collaudo; se no, si toglie il titolo al telefono.
   - Domanda fatta ad App · Responsabile, senza risposta alle 02:05.
3. **Per la 0.63.0:**
   - pagina «Foto inviate» (`#/foto/inviate`), con «Aggiorna l'elenco» e la frase da vuota;
   - «Correggi» sulla riga «Foto illeggibile»;
   - motivo tecnico dell'errore in Informazioni;
   - «Riprova tutti» che riprova solo le righe che hanno «Riprova»;
   - titoli delle segnalazioni oltre i 40 caratteri con «…». Il limite sta nei dati (`modules/segnalazioni/coda.js:100`), quindi chi mostra il titolo non sa che è stato tagliato;
   - riquadri spostabili in «Cerca le fatture» e nelle altre pagine.
4. **Del rinnovo, non fatti:**
   - B4, foto pronta;
   - P6;
   - GE2 e GE5;
   - V3, scheda corta;
   - P3: la colonna «Apri la fattura» che esce rompe i collaudi 42, 46, 48, 53 e 54;
   - S4–S7;
   - la linguetta «Girate 3»;
   - «tolte» nei conti (B5, «· 1 tolta»).
5. **Pulizia.** La copia di prova `scratchpad\prima` è un worktree registrato con `git worktree add --detach`, fuori dal repository. Non l'ho tolta: si chiude con `git worktree remove` quando non serve più.

## Riservatezza

Il controllo prima del commit è passato su ogni commit. I dati di prova sono inventati. Le schermate stanno in `collaudi/materiale/`, che git ignora.
