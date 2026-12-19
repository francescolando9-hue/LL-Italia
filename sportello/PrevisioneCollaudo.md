# Sportello dei file — previsione del collaudo

Scritta il 19/12/2026 alle 16:29, **prima** di scrivere il codice, dalla tabella del §4 del disegno e dalle richieste cattive della consegna. Si confronta con i numeri veri nel ritorno. Un numero diverso si spiega prima di andare avanti.

Dati di prova: tutti inventati, in cartelle temporanee create dal collaudo. Niente percorsi, nomi o chiavi veri.

## A. Programma sullo sportello (richieste vere, attraverso un relay finto locale)

Il relay finto parla come il relay di Azure (control channel, `request`, rendezvous per le risposte sopra 64 kB). Non è Azure: prova il protocollo come scritto nella pagina Microsoft letta il 19/12/2026, non il servizio.

| # | Caso | Atteso |
|---|---|---|
| B1 | PDF piccolo, tipo `pdf` | 200, byte uguali (impronta) |
| B2 | Excel, tipo `bozza` | 200, byte uguali |
| B3 | Excel, tipo `conteggio` | 200, byte uguali |
| B4 | file di 100 kB (risposta su rendezvous) | 200, byte uguali |
| B5 | file di esattamente 8 MiB (rendezvous) | 200, byte uguali, sotto 3 s in locale |
| B6 | richiesta buona dopo aver tolto il file di fermo | 200 |
| C1 | chiave con formato non valido | 400 `richiesta_non_valida` |
| C2 | tipo non ammesso | 400 `tipo_non_ammesso` |
| C3 | riferimento con `..` | 403 `percorso_non_ammesso` |
| C4 | riferimento con lettera di unità | 403 `percorso_non_ammesso` |
| C5 | riferimento di rete (doppia barra) | 403 `percorso_non_ammesso` |
| C6 | riferimento con flusso alternativo (`:`) | 403 `percorso_non_ammesso` |
| C7 | nome riservato di Windows | 403 `percorso_non_ammesso` |
| C8 | cartella `Soci` | 403 `cartella_esclusa` |
| C9 | cartella `Amministrazione` | 403 `cartella_esclusa` |
| C10 | cartella `Configurazione` | 403 `cartella_esclusa` |
| C11 | cartella fuori dall'elenco | 403 `cartella_non_ammessa` |
| C12 | sottocartella dentro una SL | 403 `cartella_non_ammessa` |
| C13 | estensione `.docx` | 403 `estensione_non_ammessa` |
| C14 | estensione `.xlsm` | 403 `estensione_non_ammessa` |
| C15 | tipo `pdf` su un `.xlsx` | 403 `estensione_non_ammessa` |
| C16 | giunzione di cartella che porta fuori | 403 `collegamento_fuori` |
| C17 | collegamento a file che porta fuori | 403 `collegamento_fuori` (saltato e dichiarato se il sistema non lascia crearlo) |
| C18 | file mancante | 404 `file_non_trovato` |
| C19 | file di 8 MiB + 1 byte | 413 `file_troppo_grande` |
| C20 | `.pdf` che dentro non è un PDF | 422 `contenuto_non_valido` |
| C21 | sigillo mancante | 401 `sigillo_mancante` |
| C22 | sigillo sbagliato | 401 `sigillo_non_valido` |
| C23 | sigillo scaduto (10 minuti prima) | 401 `sigillo_scaduto` |
| C24 | stessa richiesta ripetuta (stesso nonce) | 401 `sigillo_ripetuto` |
| C25 | file di fermo presente | 503 `sportello_fermato` |
| C26 | corpo che non è JSON | 400 `richiesta_non_valida` |
| C27 | metodo GET | 405 |
| C28 | corpo oltre 8 kB | 400 `richiesta_non_valida` |

**Conti attesi:** 6 buone e 28 cattive = **34 richieste, 34 righe nel registro del giorno** (33 e 33 se C17 non si può creare), una per richiesta, anche per quelle rifiutate prima di leggere il corpo. Righe con esito `ok`: 6. Righe con motivo di rifiuto: 28. Nessun file scritto fuori dalla cartella dei registri. Nessuna scrittura sulle cartelle servite (confronto dell'elenco e delle date prima e dopo).

## B. Funzione `documento` (relay finto, liste finte, identità finta)

| # | Caso | Atteso | Chiamate al relay |
|---|---|---|---|
| F1 | persona abilitata, `bozza` | 200, byte uguali; la richiesta porta un sigillo valido e un riferimento senza lettera di unità | 1 |
| F2 | persona abilitata, `pdf` emesso (per chiave del conteggio, il più recente) | 200 | 1 |
| F3 | persona abilitata, `conteggio` | 200 | 1 |
| F4 | conteggio inesistente | 404 `conteggio_non_trovato` | 0 |
| F5 | tipo non ammesso | 400 `payload_incompleto` | 0 |
| F6 | persona del SAL ma non abilitata allo sportello | 403 `sportello_non_abilitato` | 0 |
| F7 | telefono non registrato | rifiuto dell'identità (403) | 0 |
| F8 | firma mancante | 400 `payload_incompleto` | 0 |
| F9 | codice di accesso sbagliato | 401 `token_non_valido` | 0 |
| F10 | interruttore spento | 503 `sportello_non_attivo` | 0 |
| F11 | relay risponde 502 (PC spento) | 503 `sportello_spento`, sotto 5 s | 1 |
| F12 | relay risponde 504 | 504 `sportello_scaduto` | 1 |
| F13 | il PC risponde `file_non_trovato` | 404 `file_non_trovato` | 1 |
| F14 | campo del file vuoto nella lista | 404 `documento_non_disponibile` | 0 |
| F15 | campo con percorso di rete, non su unità | 422 `percorso_non_ammesso` | 0 |
| F16 | il client manda un `riferimento` nei parametri | 400 `payload_incompleto` (campo `riferimento`) | 0 |
| F17 | il relay risponde con un tipo non ammesso | 502 `risposta_non_valida` | 1 |
| F18 | il relay risponde con più di 8 MiB | 413 `documento_troppo_grande` | 1 |

**Conti attesi:** 18 casi, **8 chiamate al relay** in tutto (F1–F3, F11–F13, F17, F18), 10 casi a zero chiamate. Scritture sulle liste: **0**. Richieste di rete dalla funzione: solo verso l'indirizzo del relay (0 verso SharePoint).

## C. Prove di pezzi (sigillo, configurazione, protocollo)

- Sigillo: 6 prove (valido, manomesso in un campo, istante passato, istante futuro, nonce ripetuto, confronto a tempo costante).
- Configurazione: 5 prove (chiavi mancanti, cartella ammessa che contiene un nome escluso, tetto fuori scala, file di esempio che si legge, valori del repository che non contengono percorsi veri).
- Protocollo del relay: 6 prove (ascolto, risposta piccola sul canale, risposta grande sul rendezvous, rinnovo del gettone, riconnessione dopo una caduta, indirizzo di rendezvous fuori dallo spazio rifiutato).

## D. Serie intera

- Funzioni: oggi **397 su 397** (misurato oggi, prima di scrivere). Attese: 397 + 18 + 11 = **426 su 426** circa; le funzioni esistenti non cambiano esito.
- Sportello: 34 + 17 = **51 su 51** (50 se C17 è saltato).
- App (`node collaudi/esegui.js`): la serie di oggi, tutta verde, più i casi del pulsante (visibile solo a chi è abilitato; per gli altri non c'è).
- `riservatezza`: verde, e nessun percorso vero nel repository.

## E. Ciò che questo collaudo non può misurare (resta da fare col relay vero, dopo l'ok di Francesco)

- Tempo dal tocco al PDF su 4G (previsto sotto 4 s) e 8 MB entro 20 s: richiedono rete e Azure veri.
- PC spento: 502 dal relay vero entro 5 s (in locale lo simulo, non lo misuro).
- Che la 443 in uscita dal PC 24/7 arrivi al relay, che l'account gestito veda la condivisione e attraversi le cartelle sopra le SL, che le sole SL siano leggibili e Clienti no.
- Copia temporanea del PDF su iPhone.
