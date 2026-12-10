#Requires -Version 7.0
<#
.SYNOPSIS
    Crea sul sito Cantieri LL la lista «Decisioni» del modulo Decisioni dell'app LL Italia e la gemella «DecisioniProva», con
    colonne e indici, e dà all'identità gestita delle funzioni dell'app il ruolo «write» su tutte e due. Rieseguibile.

.DESCRIPTION
    Consegna 0.64.0, parte A §1 (Responsabile App, 10/12/2026); regola 15, punto 1 bis. Sul modello di CreaListeSal.ps1 del giro SAL.
    Le colonne stanno in Decisioni.psm1 (unica fonte lato PowerShell; il collaudo delle funzioni la confronta con
    funzioni/src/liste-decisioni.js).

    LO LANCIA FRANCESCO, con il proprio accesso interattivo (le credenziali le digita lui nella pagina di Microsoft; lo script non le
    vede). Nella pagina del consenso NON spuntare «Consenso per conto dell'organizzazione». Permessi delegati chiesti:
    Sites.FullControl.All (creare liste e colonne, e dare un permesso su una lista) e Application.Read.All (trovare l'identità
    gestita delle funzioni). Nessun permesso nuovo all'identità: si legge soltanto quali ruoli applicativi ha.

    Fasi (-Fase, anche più d'una, in quest'ordine):
      Gemelle    DecisioniProva: solo dati di prova, per il collaudo dopo la distribuzione.
      Liste      Decisioni: la lista vera (le funzioni la usano solo con DECISIONI_LISTE=esercizio).
      Permesso   ruolo «write» per lista all'identità gestita delle funzioni (la Function App si indica con -NomeFunctionApp
                 o -IdOggettoFunzioni; senza, lo script elenca le identità gestite e chiede quale) e a ogni app di -AppAree
                 (le app con cui i giri delle aree scrivono le decisioni).
      Verifica   rilegge colonne, tipi, indici, scelte e il ruolo delle funzioni; stampa i nomi, non gli Id.

    Su una lista che esiste già: le colonne che mancano si aggiungono, le scelte di Stato si portano a quelle del modulo, Title
    prende l'intestazione «Domanda». Niente si toglie, niente si cancella. Due liste con lo stesso nome: si ferma.

    Codici di uscita: 0 tutto come previsto; 1 errore o una verifica mancata.

.EXAMPLE
    pwsh -NoProfile -File .\strumenti\decisioni\CreaListeDecisioni.ps1 -Sito <indirizzo del sito Cantieri LL> -Fase Gemelle,Liste,Permesso,Verifica -NomeFunctionApp <nome della Function App>
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string[]] $Fase,
    [Parameter(Mandatory)] [string] $Sito,
    [string] $NomeFunctionApp = '',
    [string] $IdOggettoFunzioni = '',
    # Le app con cui i giri delle aree scrivono le decisioni (Id applicazione): ruolo «write» su tutte e due le liste.
    # Un permesso dato a una lista ne rompe l'ereditarietà: chi scrive va nominato qui (le stesse app dei giri di GiriEsiti).
    [string[]] $AppAree = @(),
    [switch] $AccessoConCodice
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'Decisioni.psm1') -Force

$fasiAmmesse = @('Gemelle', 'Liste', 'Permesso', 'Verifica')
$Fase = [string[]]@($Fase | ForEach-Object { ([string]$_).Split(',') } | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
$sconosciute = @($Fase | Where-Object { $fasiAmmesse -notcontains $_ })
if ($Fase.Count -eq 0 -or $sconosciute.Count -gt 0) { Write-Host "ERRORE: fase sconosciuta o mancante ($($sconosciute -join ', ')): ammesse $($fasiAmmesse -join ', ')" -ForegroundColor Red; exit 1 }
$AppAree = [string[]]@($AppAree | ForEach-Object { ([string]$_).Split(',') } | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
if (@($AppAree | Where-Object { $_ -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' }).Count -gt 0) { Write-Host 'ERRORE: -AppAree vuole gli Id applicazione (GUID) delle app dei giri.' -ForegroundColor Red; exit 1 }

$urlGraph = 'https://graph.microsoft.com/v1.0'
$versioneModuloGraph = '2.39.0'
$script:Mancate = 0
function Write-Passo { param([string] $Testo) Write-Host ''; Write-Host "== $Testo" -ForegroundColor Cyan }
function Write-Esito { param([string] $Testo) Write-Host "   $Testo" }
function Test-Previsione {
    param([string] $Cosa, $Atteso, $Misurato)
    $ok = [string]$Atteso -ceq [string]$Misurato
    if (-not $ok) { $script:Mancate++ }
    Write-Host ('   {0} {1}: atteso {2}, misurato {3}' -f $(if ($ok) { 'OK' } else { 'NO' }), $Cosa, $Atteso, $Misurato) -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}
function Get-ValoreGraph {
    # Proprietà di una risposta di Graph, $null se manca: Graph omette le proprietà vuote (stesso aiuto di CreaListeSal.ps1).
    param($Oggetto, [string] $Nome)
    if ($null -eq $Oggetto) { return $null }
    if ($Oggetto -is [System.Collections.IDictionary]) { if ($Oggetto.Contains($Nome)) { return $Oggetto[$Nome] }; return $null }
    if ($null -eq $Oggetto.PSObject.Properties[$Nome]) { return $null }
    return $Oggetto.$Nome
}
function Invoke-Mg {
    param([string] $Metodo, [string] $Percorso, $Corpo = $null)
    $p = @{ Method = $Metodo; Uri = "$urlGraph/$Percorso"; OutputType = 'PSObject' }
    if ($null -ne $Corpo) { $p.Body = ($Corpo | ConvertTo-Json -Depth 20); $p.ContentType = 'application/json' }
    return Invoke-MgGraphRequest @p
}
function Get-Tutti {
    param([string] $Percorso)
    $fuori = [System.Collections.Generic.List[object]]::new()
    $r = Invoke-Mg GET $Percorso
    while ($true) {
        foreach ($x in @(Get-ValoreGraph $r 'value')) { if ($null -ne $x) { $fuori.Add($x) } }
        $dopo = [string](Get-ValoreGraph $r '@odata.nextLink')
        if ($dopo -eq '') { break }
        $r = Invoke-MgGraphRequest -Method GET -Uri $dopo -OutputType PSObject
    }
    return @($fuori)
}
function Find-Lista {
    param([string] $IdS, [string] $Nome)
    $t = @(Get-Tutti "sites/$IdS/lists?`$select=id,name,displayName&`$top=999" | Where-Object { (Get-ValoreGraph $_ 'displayName') -ceq $Nome -or (Get-ValoreGraph $_ 'name') -ceq $Nome })
    if ($t.Count -gt 1) { throw "$($t.Count) liste con il nome '$Nome': va risolto a mano" }
    if ($t.Count -eq 0) { return $null }
    return $t[0]
}
function Get-Colonne { param([string] $IdS, [string] $IdL) return @(Get-Tutti "sites/$IdS/lists/$IdL/columns?`$top=999") }

function Set-ListaDecisioni {
    param([string] $IdS, [string] $Nome)
    $l = Find-Lista $IdS $Nome
    if ($null -eq $l) {
        $l = Invoke-Mg POST "sites/$IdS/lists" @{ displayName = $Nome; list = @{ template = 'genericList' } }
        Write-Esito "creata la lista '$Nome'"
    } else { Write-Esito "la lista '$Nome' esiste già" }
    $idL = [string](Get-ValoreGraph $l 'id')
    $presenti = Get-Colonne $IdS $idL
    foreach ($c in (Get-ColonneDecisioni)) {
        $col = @($presenti | Where-Object { (Get-ValoreGraph $_ 'name') -ceq $c.Nome })
        if ($c.Nome -eq 'Title') {
            if ($col.Count -ne 1) { throw "lista '$Nome': colonna Title assente" }
            if ([string](Get-ValoreGraph $col[0] 'displayName') -cne $c.Intestazione) {
                Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$((Get-ValoreGraph $col[0] 'id'))" @{ displayName = $c.Intestazione } | Out-Null
                Write-Esito "Title: intestazione «$($c.Intestazione)»"
            }
            continue
        }
        $def = ConvertTo-ColonnaGraphDecisioni -Colonna $c
        if ($col.Count -eq 0) {
            Invoke-Mg POST "sites/$IdS/lists/$idL/columns" $def | Out-Null
            Write-Esito "$($c.Nome): colonna aggiunta ($($c.Tipo)$(if ($c.Indice) { ', indicizzata' }))"
            continue
        }
        if ($c.Tipo -eq 'scelta') {
            $attuali = @((Get-ValoreGraph (Get-ValoreGraph $col[0] 'choice') 'choices'))
            if (($attuali -join '|') -cne (@($c.Scelte) -join '|')) {
                Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$((Get-ValoreGraph $col[0] 'id'))" @{ choice = $def.choice } | Out-Null
                Write-Esito "$($c.Nome): scelte portate a [$(@($c.Scelte) -join ' · ')]"
            }
        }
        if ([bool]$c.Indice -and -not [bool](Get-ValoreGraph $col[0] 'indexed')) {
            Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$((Get-ValoreGraph $col[0] 'id'))" @{ indexed = $true } | Out-Null
            Write-Esito "$($c.Nome): indice aggiunto"
        }
    }
    return $idL
}

function Test-ListaDecisioni {
    param([string] $IdS, [string] $Nome)
    $l = Find-Lista $IdS $Nome
    if ($null -eq $l) { Test-Previsione "lista '$Nome'" 'presente' 'assente'; return $null }
    $presenti = Get-Colonne $IdS ([string](Get-ValoreGraph $l 'id'))
    $colonne = @(Get-ColonneDecisioni)
    $ok = 0
    foreach ($c in $colonne) {
        $col = @($presenti | Where-Object { (Get-ValoreGraph $_ 'name') -ceq $c.Nome })
        if ($col.Count -ne 1) { Test-Previsione "$Nome.$($c.Nome)" 'presente' 'assente'; continue }
        $d = $col[0]
        $tipoGraph = switch ($c.Tipo) { 'chiave' { 'text' } 'testo' { 'text' } 'nota' { 'text' } 'numero' { 'number' } 'data' { 'dateTime' } 'dataora' { 'dateTime' } 'sino' { 'boolean' } 'scelta' { 'choice' } }
        $difetti = @()
        if ($null -eq (Get-ValoreGraph $d $tipoGraph)) { $difetti += "tipo diverso da $tipoGraph" }
        if ([bool]$c.Indice -and -not [bool](Get-ValoreGraph $d 'indexed')) { $difetti += 'senza indice' }
        if ($c.Tipo -eq 'scelta' -and ((@((Get-ValoreGraph (Get-ValoreGraph $d 'choice') 'choices')) -join '|') -cne (@($c.Scelte) -join '|'))) { $difetti += 'scelte diverse' }
        if ($c.Tipo -eq 'nota' -and -not [bool](Get-ValoreGraph (Get-ValoreGraph $d 'text') 'allowMultipleLines')) { $difetti += 'non su più righe' }
        if ($difetti.Count -gt 0) { Test-Previsione "$Nome.$($c.Nome)" 'come il modulo' ($difetti -join ', ') } else { $ok++ }
    }
    Test-Previsione "colonne di '$Nome' come il modulo" $colonne.Count $ok
    return [string](Get-ValoreGraph $l 'id')
}

function Resolve-IdentitaFunzioni {
    <# L'identità gestita della Function App: per Id oggetto, per nome, o scelta da Francesco fra quelle del tenant. #>
    $campi = '$select=id,appId,displayName,servicePrincipalType'
    if ($IdOggettoFunzioni.Trim() -ne '') {
        if ($IdOggettoFunzioni -notmatch '^[0-9a-fA-F-]{36}$') { throw 'Id oggetto non valido' }
        $t = Invoke-Mg GET "servicePrincipals/$($IdOggettoFunzioni.Trim())?$campi"
        return $t
    }
    $tutte = @(Get-Tutti "servicePrincipals?`$filter=$([uri]::EscapeDataString("servicePrincipalType eq 'ManagedIdentity'"))&$campi&`$top=100" | Sort-Object { [string](Get-ValoreGraph $_ 'displayName') })
    if ($NomeFunctionApp.Trim() -ne '') {
        $t = @($tutte | Where-Object { [string](Get-ValoreGraph $_ 'displayName') -ceq $NomeFunctionApp.Trim() })
        if ($t.Count -eq 1) { return $t[0] }
        Write-Esito "nessuna identità gestita col nome indicato: scegli dall'elenco"
    }
    if ($tutte.Count -eq 0) { throw 'nessuna identità gestita nel tenant' }
    for ($i = 0; $i -lt $tutte.Count; $i++) { Write-Host ("   {0}. {1}" -f ($i + 1), (Get-ValoreGraph $tutte[$i] 'displayName')) }
    $n = Read-Host "   Numero della Function App dell'app LL Italia (quella delle segnalazioni; invio vuoto = salta il permesso)"
    if ([string]$n -eq '') { return $null }
    if (-not ([int]::TryParse($n, [ref]$null)) -or [int]$n -lt 1 -or [int]$n -gt $tutte.Count) { throw "numero non valido: $n" }
    return $tutte[[int]$n - 1]
}

function Set-PermessoFunzioni {
    param([string] $IdS, [string] $IdL, [string] $Nome, $Identita)
    $appId = [string](Get-ValoreGraph $Identita 'appId')
    $nomeId = [string](Get-ValoreGraph $Identita 'displayName')
    $base = "sites/$IdS/lists/$IdL/permissions"
    $suoi = @(Get-Tutti $base | Where-Object { @(Get-IdApplicazioni $_) -contains $appId })
    if ($suoi.Count -eq 0) {
        Invoke-Mg POST $base @{ roles = @('write'); grantedToV2 = @{ application = @{ id = $appId; displayName = $nomeId } } } | Out-Null
        Write-Esito "${Nome}: ruolo write concesso a «$nomeId»"
        return
    }
    foreach ($p in $suoi) {
        $ruoli = @((Get-ValoreGraph (Invoke-Mg GET "$base/$((Get-ValoreGraph $p 'id'))") 'roles'))
        if ($ruoli -contains 'write' -or $ruoli -contains 'owner' -or $ruoli -contains 'fullcontrol') { Write-Esito "${Nome}: le funzioni hanno già $($ruoli -join ',')" }
        else {
            Invoke-Mg PATCH "$base/$((Get-ValoreGraph $p 'id'))" @{ roles = @('write') } | Out-Null
            Write-Esito "${Nome}: ruolo delle funzioni portato da $($ruoli -join ',') a write"
        }
    }
}
function Get-IdApplicazioni {
    param($Permesso)
    $ids = @()
    foreach ($n in 'grantedToIdentitiesV2', 'grantedToIdentities') { foreach ($g in @(Get-ValoreGraph $Permesso $n)) { $a = Get-ValoreGraph $g 'application'; if ($a) { $ids += [string](Get-ValoreGraph $a 'id') } } }
    $g2 = Get-ValoreGraph $Permesso 'grantedToV2'; if ($g2) { $a = Get-ValoreGraph $g2 'application'; if ($a) { $ids += [string](Get-ValoreGraph $a 'id') } }
    return @($ids | Where-Object { $_ -ne '' })
}

$codice = 0
try {
    if (-not (Get-Module -ListAvailable -Name Microsoft.Graph.Authentication | Where-Object { $_.Version -eq [version]$versioneModuloGraph })) {
        throw "manca il modulo Microsoft.Graph.Authentication $versioneModuloGraph in questo pwsh: pwsh -NoProfile -Command `"Install-Module Microsoft.Graph.Authentication -RequiredVersion $versioneModuloGraph -Scope CurrentUser`""
    }
    Import-Module Microsoft.Graph.Authentication -RequiredVersion $versioneModuloGraph
    $scope = @('Sites.FullControl.All') + $(if ($Fase -contains 'Permesso' -or $Fase -contains 'Verifica') { @('Application.Read.All') } else { @() })
    Write-Passo "Accesso interattivo a Microsoft Graph ($($scope -join ', '))"
    Write-Esito "Nella pagina del consenso NON spuntare «Consenso per conto dell'organizzazione»."
    $parametri = @{ Scopes = $scope; ContextScope = 'Process'; NoWelcome = $true }
    if ($AccessoConCodice) { $parametri.UseDeviceCode = $true }
    Connect-MgGraph @parametri | Out-Host
    try {
        Write-Esito "collegato come $((Get-MgContext).Account)"
        if ($Sito -notmatch '^https://([^/]+)(/.+?)/?$') { throw "indirizzo del sito non riconosciuto: $Sito" }
        $idS = [string](Get-ValoreGraph (Invoke-Mg GET "sites/$($Matches[1]):$($Matches[2])?`$select=id") 'id')
        $nomi = Get-NomiListeDecisioni
        $idListe = @{}
        if ($Fase -contains 'Gemelle') { Write-Passo "Gemelle: lista '$($nomi.Prova)'"; $idListe[$nomi.Prova] = Set-ListaDecisioni -IdS $idS -Nome $nomi.Prova }
        if ($Fase -contains 'Liste') { Write-Passo "Liste: lista '$($nomi.Esercizio)'"; $idListe[$nomi.Esercizio] = Set-ListaDecisioni -IdS $idS -Nome $nomi.Esercizio }
        $identita = $null
        if ($Fase -contains 'Permesso' -or ($Fase -contains 'Verifica' -and ($NomeFunctionApp -ne '' -or $IdOggettoFunzioni -ne ''))) {
            Write-Passo "Identità gestita delle funzioni dell'app"
            $identita = Resolve-IdentitaFunzioni
            if ($null -ne $identita) {
                Write-Esito "identità «$((Get-ValoreGraph $identita 'displayName'))» ($((Get-ValoreGraph $identita 'servicePrincipalType')))"
                # Sola lettura: che ruoli applicativi ha (un ruolo per lista vale con Lists.SelectedOperations.Selected).
                $ass = @(Get-Tutti "servicePrincipals/$((Get-ValoreGraph $identita 'id'))/appRoleAssignments")
                Write-Esito "ruoli applicativi: $(if ($ass.Count) { @($ass | ForEach-Object { "$((Get-ValoreGraph $_ 'resourceDisplayName'))" }) -join ', ' } else { 'nessuno' }) ($($ass.Count))"
            }
        }
        if ($Fase -contains 'Permesso') {
            Write-Passo 'Permesso: ruolo write per lista alle funzioni'
            if ($null -eq $identita) { Write-Esito 'saltato: nessuna identità scelta'; $script:Mancate++ }
            else {
                foreach ($n in @($nomi.Prova, $nomi.Esercizio)) {
                    $l = Find-Lista $idS $n
                    if ($null -eq $l) { Write-Esito "lista '$n' non ancora creata: permesso non dato"; continue }
                    Set-PermessoFunzioni -IdS $idS -IdL ([string](Get-ValoreGraph $l 'id')) -Nome $n -Identita $identita
                }
            }
            foreach ($a in $AppAree) {
                foreach ($n in @($nomi.Prova, $nomi.Esercizio)) {
                    $l = Find-Lista $idS $n
                    if ($null -eq $l) { continue }
                    Set-PermessoFunzioni -IdS $idS -IdL ([string](Get-ValoreGraph $l 'id')) -Nome $n -Identita ([pscustomobject]@{ appId = $a; displayName = "app delle aree $a" })
                }
            }
        }
        if ($Fase -contains 'Verifica') {
            Write-Passo 'Verifica'
            foreach ($n in @($nomi.Prova, $nomi.Esercizio)) {
                $idL = Test-ListaDecisioni -IdS $idS -Nome $n
                if ($null -ne $idL -and $null -ne $identita) {
                    $suoi = @(Get-Tutti "sites/$idS/lists/$idL/permissions" | Where-Object { @(Get-IdApplicazioni $_) -contains [string](Get-ValoreGraph $identita 'appId') })
                    $ruoli = @($suoi | ForEach-Object { @((Get-ValoreGraph (Invoke-Mg GET "sites/$idS/lists/$idL/permissions/$((Get-ValoreGraph $_ 'id'))") 'roles')) })
                    Test-Previsione "ruolo delle funzioni su '$n'" 'write' ($(if ($ruoli -contains 'write') { 'write' } else { ($ruoli -join ',') + '(nessuno)' }))
                }
                if ($null -ne $idL) {
                    foreach ($a in $AppAree) {
                        $suoi = @(Get-Tutti "sites/$idS/lists/$idL/permissions" | Where-Object { @(Get-IdApplicazioni $_) -contains $a })
                        $ruoli = @($suoi | ForEach-Object { @((Get-ValoreGraph (Invoke-Mg GET "sites/$idS/lists/$idL/permissions/$((Get-ValoreGraph $_ 'id'))") 'roles')) })
                        Test-Previsione "ruolo dell'app delle aree $a su '$n'" 'write' ($(if ($ruoli -contains 'write') { 'write' } else { ($ruoli -join ',') + '(nessuno)' }))
                    }
                }
            }
            Write-Esito 'la concessione non prova l''effetto: la prova vera è la verifica dall''app dopo la distribuzione'
        }
    }
    finally { Disconnect-MgGraph | Out-Null; Write-Esito 'accesso interattivo chiuso' }
    if ($script:Mancate -gt 0) { Write-Host ''; Write-Host "Verifiche mancate: $script:Mancate" -ForegroundColor Red; $codice = 1 }
    else { Write-Host ''; Write-Host 'Tutto come previsto.' -ForegroundColor Green }
}
catch {
    Write-Host ''; Write-Host "ERRORE: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.InvocationInfo) { Write-Host "   (riga $($_.InvocationInfo.ScriptLineNumber))" }
    $codice = 1
}
exit $codice
