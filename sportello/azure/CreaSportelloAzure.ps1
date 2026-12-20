<#
.SYNOPSIS
  Prepara in Azure il relay dello sportello dei file. NON E' STATO LANCIATO.

.DESCRIPTION
  Quattro fasi, una per volta, ognuna col suo ok di Francesco Lando:

    Piano     (predefinita) Solo lettura. Dice cosa esiste gia', cosa verrebbe
              creato, quanto costa, come si spegne, e mostra due punti da
              decidere: chi ha ruoli di scrittura sul gruppo di risorse e la
              regola di gestione che Azure crea da sola nello spazio dei nomi.
              Non cambia niente.
    Provider  Registra il provider Microsoft.Relay sulla sottoscrizione.
              Passo SEPARATO: serve il suo ok.
    Crea      PRIMA controlla i permessi della cartella delle chiavi del PC
              (ereditarieta' disattivata, solo SYSTEM, Administrators, chi
              lancia lo script e l'account del servizio): se non tornano, si
              ferma SENZA creare niente. Poi crea lo spazio dei nomi del relay
              (Standard), la connessione ibrida (autorizzazione del client
              obbligatoria) e due regole: "ascolta" (solo Listen, per il PC) e
              "chiedi" (solo Send, per la funzione).
              Nella cartella del PC scrive SOLO RelayAscolta.chiave e
              Sigillo.chiave. La chiave "chiedi" e il sigillo vanno DIRETTAMENTE
              nelle impostazioni della funzione (SPORTELLO_RELAY_CHIAVE,
              SPORTELLO_SIGILLO) senza restare in nessun file: la chiave "chiedi"
              non tocca mai il PC. Il sigillo e' la stessa chiave nei due posti.
              Non stampa nessuna chiave.
    Spegni    Elimina lo spazio dei nomi (e con lui connessione e regole).
              Cancella: serve l'ok di Francesco e -ConfermaNome col nome esatto.

  COSTO (pagina dei prezzi di Azure Relay, letta il 20/12/2026): Hybrid
  Connections si paga PER ASCOLTATORE (listener) collegato, a ore (la pagina
  dice 730 ore al mese per il calcolo mensile), non per spazio dei nomi; 5 GB di
  traffico al mese inclusi e condivisi, poi un prezzo per GB; ogni connessione
  di un ascoltatore conta 64 KB; un ascoltatore fermo manda circa 1 KB al minuto
  (meno di 0,05 dollari al mese). Gli importi nella pagina letta erano oscurati:
  la cifra di circa 8,9 euro al mese IVA esclusa (0,0122 euro/ora, listino letto
  il 19/12/2026) vale per UN ascoltatore sempre acceso; a sportello fermo
  (programma spento) non ci sono ascoltatori e il costo atteso e' vicino a zero:
  DA RISCONTRARE SULLA PRIMA FATTURA. Le due pagine non concordano sul passo di
  fatturazione (un'ora intera o 5 minuti). Rileggi il listino prima di Crea.

  COME SI SPEGNE (dal piu' rapido): file di fermo sul server; impostazione
  SPORTELLO_ATTIVO delle funzioni diversa da "si"; rigenerare la chiave
  "ascolta" in Azure; Disable-ScheduledTask sul PC; fase Spegni.

  CHIAVI: nella cartella del PC solo RelayAscolta.chiave e Sigillo.chiave.
  Nessuna chiave viene stampata. Cambiare i permessi della cartella e'
  un passo a parte, con l'ok di Francesco, mai con /T insieme a /inheritance:r.

  Impostare le impostazioni della funzione riavvia la funzione: la fase Crea lo
  fa solo per le cinque impostazioni di collegamento (SPORTELLO_RELAY_SPAZIO,
  _CONNESSIONE, _REGOLA, _CHIAVE e SPORTELLO_SIGILLO) e verifica per nome che le
  altre impostazioni siano rimaste le stesse. NON accende lo sportello
  (SPORTELLO_ATTIVO) e non abilita nessuna persona (SPORTELLO_PERSONE).

  Richiede Azure CLI (az) gia' collegata con l'account giusto (az login).
  Il repository e' pubblico: qui non c'e' nessun identificativo.

.EXAMPLE
  # Solo il piano (non cambia niente):
  .\CreaSportelloAzure.ps1 -Sottoscrizione <ID> -GruppoRisorse <GRUPPO> -NomeSpazio <NOME> -CartellaChiavi <CARTELLA> -AppFunzioni <APP>
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)] [string] $Sottoscrizione,
  [Parameter(Mandatory = $true)] [string] $GruppoRisorse,
  [Parameter(Mandatory = $true)] [ValidatePattern('^[A-Za-z][A-Za-z0-9-]{4,48}[A-Za-z0-9]$')] [string] $NomeSpazio,
  [Parameter(Mandatory = $true)] [string] $CartellaChiavi,
  [Parameter(Mandatory = $true)] [string] $AppFunzioni,
  [ValidateSet('Piano', 'Provider', 'Crea', 'Spegni')] [string] $Fase = 'Piano',
  [string] $Regione = 'italynorth',
  [ValidatePattern('^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$')] [string] $NomeConnessione = 'sportello',
  [string] $AccountServizio = 'svc.sportello$',
  [string] $ConfermaNome = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# I nomi dei file delle chiavi: gli stessi che legge il programma (sportello/src/configurazione.js,
# NOMI_CHIAVI). Un collaudo li confronta.
$NomeFileAscolta = 'RelayAscolta.chiave'
$NomeFileSigillo = 'Sigillo.chiave'

# --- Funzioni di servizio ------------------------------------------------------------
# Lancia az e si ferma se il codice di uscita non e' 0. Restituisce l'oggetto JSON (o $null).
function Invoke-Az {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti, [switch] $SenzaJson)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -ne 0) { throw "az ha fallito (codice ${LASTEXITCODE}): $($Argomenti[0..3] -join ' ')" }
  if ($SenzaJson) { return $null }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# Come sopra ma restituisce $null se la risorsa non c'e' (per i controlli di esistenza).
function Get-AzSeEsiste {
  param([Parameter(Mandatory = $true)] [string[]] $Argomenti)
  $ErrorActionPreference = 'Continue' # az scrive avvisi su stderr: non devono fermare lo script
  $uscita = & az @Argomenti '--subscription' $Sottoscrizione '-o' 'json' 2>&1
  if ($LASTEXITCODE -ne 0) { return $null }
  $testo = ($uscita | Where-Object { $_ -isnot [System.Management.Automation.ErrorRecord] }) -join "`n"
  if ([string]::IsNullOrWhiteSpace($testo)) { return $null }
  return ($testo | ConvertFrom-Json)
}

# I permessi di una cartella di chiavi: ereditarieta' disattivata e nessuna identita'
# oltre a quelle consentite. Restituisce l'elenco dei problemi (vuoto = a posto).
function Get-ProblemiPermessi {
  param([Parameter(Mandatory = $true)] [string] $Cartella, [string[]] $Consentite)
  $problemi = @()
  $acl = Get-Acl -LiteralPath $Cartella
  if (-not $acl.AreAccessRulesProtected) { $problemi += 'l''ereditarieta'' dei permessi e'' attiva' }
  foreach ($regola in $acl.Access) {
    $nome = $regola.IdentityReference.Value
    $ok = $false
    foreach ($c in $Consentite) {
      if ($c -and ($nome -ieq $c -or $nome -ilike "*\$c")) { $ok = $true }
    }
    if (-not $ok) { $problemi += "identita' non consentita: $nome" }
  }
  return $problemi
}

# Le identita' consentite: SYSTEM, Administrators, chi lancia lo script, l'account del servizio.
function Get-IdentitaConsentite {
  param([string] $Servizio)
  $io = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  return @('NT AUTHORITY\SYSTEM', 'BUILTIN\Administrators', 'CREATOR OWNER', $io, $Servizio)
}

# Scrive un segreto in un file di testo senza a capo, solo ASCII. Non lo stampa.
function Write-Segreto {
  param([string] $Percorso, [string] $Valore)
  if (Test-Path -LiteralPath $Percorso) { throw "Il file esiste gia': ${Percorso}. Non lo sovrascrivo (spostalo in archivio se va rifatto)." }
  [System.IO.File]::WriteAllText($Percorso, $Valore, (New-Object System.Text.ASCIIEncoding))
}

# Un segreto per le impostazioni della funzione: passa da un file temporaneo del profilo di
# chi lancia lo script (non dalla riga di comando), riscritto con zeri e tolto subito dopo.
function Set-ImpostazioniFunzione {
  param([hashtable] $Valori)
  $temp = [System.IO.Path]::GetTempFileName()
  try {
    # Formato del file: elenco di oggetti name/value/slotSetting, lo stesso che restituisce `appsettings list`
    # (la pagina Microsoft dice solo "@{file}": il formato va riscontrato alla prima prova).
    $elenco = @(foreach ($k in $Valori.Keys) { @{ name = $k; value = [string] $Valori[$k]; slotSetting = $false } })
    [System.IO.File]::WriteAllText($temp, (ConvertTo-Json -InputObject $elenco -Compress), (New-Object System.Text.ASCIIEncoding))
    Invoke-Az -Argomenti @('functionapp', 'config', 'appsettings', 'set', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni, '--settings', "@$temp") -SenzaJson | Out-Null
  } finally {
    if (Test-Path -LiteralPath $temp) {
      $lunghezza = (Get-Item -LiteralPath $temp).Length
      [System.IO.File]::WriteAllBytes($temp, (New-Object byte[] $lunghezza))
      [System.IO.File]::Delete($temp)
    }
  }
}

if (-not (Get-Command az -ErrorAction SilentlyContinue)) { throw 'Azure CLI (az) non trovata nel PATH.' }

# --- Stato attuale (sola lettura, comune a tutte le fasi) --------------------------------
$stato = Get-AzSeEsiste -Argomenti @('provider', 'show', '--namespace', 'Microsoft.Relay')
$registrazione = if ($null -eq $stato) { 'sconosciuto' } else { [string] $stato.registrationState }
$spazio = Get-AzSeEsiste -Argomenti @('relay', 'namespace', 'show', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio)
$gruppo = Get-AzSeEsiste -Argomenti @('group', 'show', '--name', $GruppoRisorse)

Write-Host ''
Write-Host "Provider Microsoft.Relay : $registrazione"
Write-Host "Gruppo di risorse        : $(if ($null -ne $gruppo) { 'esiste' } else { 'NON esiste (lo script non lo crea)' })"
Write-Host "Spazio dei nomi del relay: $(if ($null -ne $spazio) { 'esiste gia' } else { 'non esiste' })"

switch ($Fase) {

  'Piano' {
    Write-Host ''
    Write-Host 'PIANO (nessuna modifica fatta). Con la fase Crea verrebbe creato:'
    Write-Host "  - spazio dei nomi del relay '$NomeSpazio', SKU Standard, regione $Regione"
    Write-Host "  - connessione ibrida '$NomeConnessione', con autorizzazione del client obbligatoria"
    Write-Host "  - regola 'ascolta' (solo Listen) e regola 'chiedi' (solo Send)"
    Write-Host "  - due file di chiave in '$CartellaChiavi' ($NomeFileAscolta, $NomeFileSigillo)"
    Write-Host "  - cinque impostazioni nella funzione '$AppFunzioni' (collegamento al relay e sigillo; la chiave chiedi non passa da nessun file)"
    Write-Host 'Costo: a ore PER ASCOLTATORE collegato (non per spazio); circa 8,9 euro/mese IVA esclusa con un ascoltatore sempre acceso; 5 GB/mese inclusi. Da riscontrare sulla prima fattura se a sportello fermo e'' zero.'
    Write-Host 'Si spegne: file di fermo; SPORTELLO_ATTIVO; chiave "ascolta" rigenerata; Disable-ScheduledTask; fase Spegni.'
    if ($registrazione -ne 'Registered') { Write-Host 'Prima serve la fase Provider (passo separato, con il suo ok).' }

    Write-Host ''
    Write-Host 'PUNTO DA DECIDERE 1 - chi puo'' leggere le chiavi: ruoli sul gruppo di risorse (anche ereditati)'
    $ruoli = Get-AzSeEsiste -Argomenti @('role', 'assignment', 'list', '--resource-group', $GruppoRisorse, '--include-inherited')
    if ($null -eq $ruoli) { Write-Host '  (elenco non leggibile: serve un account che puo'' leggere le assegnazioni di ruolo)' }
    else {
      foreach ($r in @($ruoli)) { Write-Host "  - $($r.principalName) [$($r.principalType)] : $($r.roleDefinitionName)" }
    }
    Write-Host '  Chi ha un ruolo che permette di elencare le chiavi (Owner, Contributor, Azure Service Bus Data Owner...) puo'' leggere tutte le chiavi dello spazio.'

    Write-Host ''
    Write-Host 'PUNTO DA DECIDERE 2 - regola di gestione dello spazio dei nomi'
    Write-Host '  Azure crea da sola, a livello di spazio dei nomi, la regola RootManageSharedAccessKey (Manage, Send, Listen): chi ne ha la chiave puo'' tutto.'
    Write-Host '  Le due regole della connessione bastano; valuta di toglierla dopo la creazione (da provare: non e'' detto che Azure lo consenta).'
    if ($null -ne $spazio) {
      $regoleSpazio = Get-AzSeEsiste -Argomenti @('relay', 'namespace', 'authorization-rule', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio)
      if ($null -ne $regoleSpazio) { foreach ($r in @($regoleSpazio)) { Write-Host "  - regola presente: $($r.name) ($(@($r.rights) -join ', '))" } }
    }

    Write-Host ''
    Write-Host 'PERMESSI DELLA CARTELLA DELLE CHIAVI (controllo che Crea fa prima di scrivere):'
    if (Test-Path -LiteralPath $CartellaChiavi -PathType Container) {
      $p = @(Get-ProblemiPermessi -Cartella $CartellaChiavi -Consentite (Get-IdentitaConsentite -Servizio $AccountServizio))
      if ($p.Count -eq 0) { Write-Host '  a posto' } else { foreach ($x in $p) { Write-Host "  PROBLEMA: $x" } }
    } else { Write-Host '  la cartella non esiste' }
  }

  'Provider' {
    if ($registrazione -eq 'Registered') { Write-Host 'Provider gia'' registrato: niente da fare.'; break }
    Invoke-Az -Argomenti @('provider', 'register', '--namespace', 'Microsoft.Relay') -SenzaJson | Out-Null
    Write-Host 'Registrazione avviata. Si completa in qualche minuto: rilancia il Piano per vedere "Registered".'
  }

  'Crea' {
    if ($registrazione -ne 'Registered') { throw 'Microsoft.Relay non e'' registrato: serve prima la fase Provider.' }
    if ($null -eq $gruppo) { throw "Il gruppo di risorse '$GruppoRisorse' non esiste: lo script non lo crea." }
    if ($null -ne $spazio) { throw "Lo spazio dei nomi '$NomeSpazio' esiste gia': non lo tocco." }
    if (-not (Test-Path -LiteralPath $CartellaChiavi -PathType Container)) { throw "La cartella delle chiavi non esiste: ${CartellaChiavi}" }
    foreach ($n in @($NomeFileAscolta, $NomeFileSigillo)) {
      if (Test-Path -LiteralPath (Join-Path $CartellaChiavi $n)) { throw "Esiste gia' ${n} in ${CartellaChiavi}: non lo sovrascrivo." }
    }
    # I permessi PRIMA di creare qualunque cosa: se la cartella non e' protetta, nessuna chiave nasce.
    $problemi = @(Get-ProblemiPermessi -Cartella $CartellaChiavi -Consentite (Get-IdentitaConsentite -Servizio $AccountServizio))
    if ($problemi.Count -gt 0) { throw "La cartella delle chiavi non e' protetta, non creo niente:`n  - $($problemi -join "`n  - ")" }
    $funzione = Get-AzSeEsiste -Argomenti @('functionapp', 'show', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni)
    if ($null -eq $funzione) { throw "La funzione '$AppFunzioni' non si trova nel gruppo '$GruppoRisorse': non creo niente." }
    $prima = @(Invoke-Az -Argomenti @('functionapp', 'config', 'appsettings', 'list', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni) | ForEach-Object { $_.name })

    Write-Host 'Creo lo spazio dei nomi...'
    Invoke-Az -Argomenti @('relay', 'namespace', 'create', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio, '--location', $Regione, '--sku', 'Standard') -SenzaJson | Out-Null
    Write-Host 'Creo la connessione ibrida...'
    Invoke-Az -Argomenti @('relay', 'hyco', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--name', $NomeConnessione, '--requires-client-authorization', 'true') -SenzaJson | Out-Null
    Write-Host 'Creo le due regole...'
    Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'ascolta', '--rights', 'Listen') -SenzaJson | Out-Null
    Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'create', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'chiedi', '--rights', 'Send') -SenzaJson | Out-Null

    # Le chiavi: "ascolta" nel file del PC; "chiedi" e il sigillo direttamente nella funzione.
    $kAscolta = Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'keys', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'ascolta')
    if ($null -eq $kAscolta -or [string]::IsNullOrWhiteSpace([string] $kAscolta.primaryKey)) { throw 'Chiave della regola ascolta non letta.' }
    $kChiedi = Invoke-Az -Argomenti @('relay', 'hyco', 'authorization-rule', 'keys', 'list', '--resource-group', $GruppoRisorse, '--namespace-name', $NomeSpazio, '--hybrid-connection-name', $NomeConnessione, '--name', 'chiedi')
    if ($null -eq $kChiedi -or [string]::IsNullOrWhiteSpace([string] $kChiedi.primaryKey)) { throw 'Chiave della regola chiedi non letta.' }
    $casuale = New-Object byte[] 32
    $generatore = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $generatore.GetBytes($casuale)
    $generatore.Dispose()
    $sigillo = [Convert]::ToBase64String($casuale).TrimEnd('=').Replace('+', '-').Replace('/', '_')

    Write-Segreto -Percorso (Join-Path $CartellaChiavi $NomeFileAscolta) -Valore ([string] $kAscolta.primaryKey)
    Write-Segreto -Percorso (Join-Path $CartellaChiavi $NomeFileSigillo) -Valore $sigillo
    Write-Host 'Imposto la funzione (la riavvia)...'
    Set-ImpostazioniFunzione -Valori @{
      SPORTELLO_RELAY_SPAZIO = $NomeSpazio
      SPORTELLO_RELAY_CONNESSIONE = $NomeConnessione
      SPORTELLO_RELAY_REGOLA = 'chiedi'
      SPORTELLO_RELAY_CHIAVE = [string] $kChiedi.primaryKey
      SPORTELLO_SIGILLO = $sigillo
    }
    $dopo = @(Invoke-Az -Argomenti @('functionapp', 'config', 'appsettings', 'list', '--resource-group', $GruppoRisorse, '--name', $AppFunzioni) | ForEach-Object { $_.name })
    $perse = @($prima | Where-Object { $dopo -notcontains $_ })
    $nuove = @($dopo | Where-Object { $prima -notcontains $_ })
    Write-Host "Impostazioni della funzione: prima $($prima.Count), dopo $($dopo.Count); nuove: $($nuove -join ', '); perse: $(if ($perse.Count -eq 0) { 'nessuna' } else { $perse -join ', ' })"
    if ($perse.Count -gt 0) { Write-Host 'ATTENZIONE: qualche impostazione risulta persa: controlla subito.' }

    Write-Host ''
    Write-Host "Fatto. Scritti $NomeFileAscolta e $NomeFileSigillo nella cartella del PC (non stampati); la chiave chiedi e il sigillo sono solo nella funzione."
    Write-Host 'NON acceso: SPORTELLO_ATTIVO e SPORTELLO_PERSONE restano da impostare, ognuno con l''ok di Francesco.'
    foreach ($n in @($NomeFileAscolta, $NomeFileSigillo)) {
      $a = Get-Acl -LiteralPath (Join-Path $CartellaChiavi $n)
      Write-Host "Permessi di ${n}: $(($a.Access | ForEach-Object { $_.IdentityReference.ToString() }) -join ', ')"
    }
  }

  'Spegni' {
    if ($null -eq $spazio) { Write-Host 'Lo spazio dei nomi non esiste: niente da spegnere.'; break }
    if ($ConfermaNome -ne $NomeSpazio) { throw "Per eliminare scrivi -ConfermaNome $NomeSpazio (serve l'ok di Francesco: l'eliminazione non si annulla)." }
    Invoke-Az -Argomenti @('relay', 'namespace', 'delete', '--resource-group', $GruppoRisorse, '--name', $NomeSpazio) -SenzaJson | Out-Null
    Write-Host 'Spazio dei nomi eliminato: il costo si ferma. Le impostazioni SPORTELLO_* della funzione e i file delle chiavi sul PC non servono piu'': vanno tolti e spostati in archivio.'
  }
}
