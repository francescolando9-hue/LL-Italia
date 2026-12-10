#Requires -Version 7.0
<#
.SYNOPSIS
    Crea sul sito Cantieri LL la lista GiriEsiti (lo stato dei giri delle aree, app LL Italia dalla
    0.64.0) e la gemella GiriEsitiProva, e da' i permessi: «write» alle app dei giri che ci
    scrivono, «read» all'identita' delle funzioni dell'app. Rieseguibile.

.DESCRIPTION
    Consegna 0.64.0, parte B §1. Sul modello di CreaListeSal.ps1 (repository del giro SAL): le
    colonne stanno in GiriEsiti.psm1, qui accanto (unica fonte; le usa anche Add-GiroEsito).

    LO LANCIA FRANCESCO, con il proprio accesso interattivo (le credenziali le digita lui nella
    pagina di Microsoft; lo script non le vede). Nella pagina del consenso NON spuntare
    «Consenso per conto dell'organizzazione». Permessi delegati chiesti: Sites.Manage.All (liste e
    colonne) e, solo con la fase Permessi, Sites.FullControl.All (dare permessi su una lista).

    Fasi (-Fase, anche piu' d'una, in quest'ordine):
      Gemella    GiriEsitiProva: per la prova, prima della lista vera.
      Lista      GiriEsiti: la lista vera.
      Permessi   sulle liste create: «write» a ogni app di -AppGiri, «read» a -AppIdFunzioni.
                 Un permesso dato a una lista ne rompe l'ereditarieta': per questo l'identita'
                 delle funzioni (che ha Sites.Selected sul sito) va nominata anche qui.
      Verifica   rilegge colonne, tipi, indici, unicita', scelte e permessi; stampa gli Id.

    Su una lista che esiste gia': le colonne che mancano si aggiungono, le scelte si portano a quelle
    del modulo. Niente si toglie, niente si cancella. Due liste con lo stesso nome: si ferma.
    Codici di uscita: 0 tutto come previsto; 1 errore o una verifica mancata.

.PARAMETER Sito
    L'indirizzo del sito Cantieri LL (https://<tenant>.sharepoint.com/sites/<sito>). Non ha un
    valore predefinito: nel repository non si scrivono gli indirizzi del tenant.

.PARAMETER AppGiri
    Gli Id applicazione (client id) delle app dei giri che scrivono la riga di fine giro.

.PARAMETER AppIdFunzioni
    L'Id applicazione dell'identita' gestita delle funzioni dell'app (portale: Function App →
    Identita' → Id oggetto, poi in Entra «Applicazioni aziendali» il suo Id applicazione).

.EXAMPLE
    pwsh -NoProfile -File .\CreaListeGiriEsiti.ps1 -Sito '<indirizzo del sito>' -Fase Gemella,Lista,Permessi,Verifica -AppGiri '<id1>','<id2>' -AppIdFunzioni '<id>'
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string[]] $Fase,
    [Parameter(Mandatory)] [string] $Sito,
    [string[]] $AppGiri = @(),
    [string] $AppIdFunzioni = '',
    # In alternativa a -AppIdFunzioni (0.64.0, sessione A): il nome della Function App; l'Id applicazione della sua
    # identità gestita lo trova lo script (chiede anche Application.Read.All, sola lettura).
    [string] $NomeFunctionApp = '',
    [switch] $AccessoConCodice
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'GiriEsiti.psm1') -Force

$fasiAmmesse = @('Gemella', 'Lista', 'Permessi', 'Verifica')
$Fase = [string[]]@($Fase | ForEach-Object { ([string]$_).Split(',') } | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })
$sconosciute = @($Fase | Where-Object { $fasiAmmesse -notcontains $_ })
if ($Fase.Count -eq 0 -or $sconosciute.Count -gt 0) { Write-Host "ERRORE: fase sconosciuta o mancante ($($sconosciute -join ', ')): ammesse $($fasiAmmesse -join ', ')" -ForegroundColor Red; exit 1 }
$guid = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
if ($Fase -contains 'Permessi') {
    # Dalla 0.64.0 -AppGiri è facoltativo: senza, il permesso va solo alle funzioni, e le app dei giri si aggiungono
    # rilanciando lo script con -AppGiri (niente si toglie).
    if (@($AppGiri | Where-Object { $_ -notmatch $guid }).Count -gt 0) { Write-Host 'ERRORE: -AppGiri vuole gli Id applicazione (GUID) delle app dei giri.' -ForegroundColor Red; exit 1 }
    if ($AppGiri.Count -eq 0) { Write-Host 'Nessuna app dei giri indicata: il permesso va solo alle funzioni; le app dei giri si aggiungono dopo.' -ForegroundColor Yellow }
    if ($AppIdFunzioni -notmatch $guid -and $NomeFunctionApp.Trim() -eq '') { Write-Host "ERRORE: con Permessi serve -AppIdFunzioni o -NomeFunctionApp (l'identita' delle funzioni dell'app)." -ForegroundColor Red; exit 1 }
}

$urlGraph = 'https://graph.microsoft.com/v1.0'
$versioneModuloGraph = '2.39.0'
$script:Mancate = 0
function Get-Valore { param($O, [string] $N) if ($null -eq $O) { return $null }; if ($O -is [System.Collections.IDictionary]) { if ($O.Contains($N)) { return $O[$N] }; return $null }; if ($null -eq $O.PSObject.Properties[$N]) { return $null }; return $O.$N }
function Write-Esito { param([string] $T) Write-Host "   $T" }
function Test-Previsione {
    param([string] $Cosa, $Atteso, $Misurato)
    $ok = [string]$Atteso -ceq [string]$Misurato
    if (-not $ok) { $script:Mancate++ }
    Write-Host ('   {0} {1}: atteso {2}, misurato {3}' -f $(if ($ok) { 'OK' } else { 'NO' }), $Cosa, $Atteso, $Misurato) -ForegroundColor $(if ($ok) { 'Green' } else { 'Red' })
}
function Invoke-Mg { param([string] $Metodo, [string] $Percorso, $Corpo = $null)
    $p = @{ Method = $Metodo; Uri = "$urlGraph/$Percorso"; OutputType = 'PSObject' }
    if ($null -ne $Corpo) { $p.Body = ($Corpo | ConvertTo-Json -Depth 20); $p.ContentType = 'application/json' }
    return Invoke-MgGraphRequest @p
}
function Find-Lista { param([string] $IdS, [string] $Nome)
    $t = @(@(Get-Valore (Invoke-Mg GET "sites/$IdS/lists?`$select=id,name,displayName&`$top=999") 'value') | Where-Object { (Get-Valore $_ 'displayName') -ceq $Nome -or (Get-Valore $_ 'name') -ceq $Nome })
    if ($t.Count -gt 1) { throw "$($t.Count) liste con il nome '$Nome': va risolto a mano" }
    if ($t.Count -eq 0) { return $null }
    return $t[0]
}
function Get-Colonne { param([string] $IdS, [string] $IdL) return @(Get-Valore (Invoke-Mg GET "sites/$IdS/lists/$IdL/columns?`$top=999") 'value') }

function Set-ListaGiri { param([string] $IdS, [string] $Nome)
    $l = Find-Lista $IdS $Nome
    if ($null -eq $l) { $l = Invoke-Mg POST "sites/$IdS/lists" @{ displayName = $Nome; list = @{ template = 'genericList' } }; Write-Esito "creata la lista '$Nome' ($(Get-Valore $l 'id'))" }
    else { Write-Esito "la lista '$Nome' esiste gia' ($(Get-Valore $l 'id'))" }
    $idL = [string](Get-Valore $l 'id')
    $presenti = Get-Colonne $IdS $idL
    foreach ($c in Get-DefinizioneGiriEsiti) {
        $col = @($presenti | Where-Object { (Get-Valore $_ 'name') -ceq $c.Nome })
        if ($c.Nome -eq 'Title') {
            $d = $col[0]
            if ([string](Get-Valore $d 'displayName') -cne $c.Intestazione -or -not [bool](Get-Valore $d 'indexed') -or -not [bool](Get-Valore $d 'enforceUniqueValues')) {
                Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$(Get-Valore $d 'id')" @{ displayName = $c.Intestazione; indexed = $true; enforceUniqueValues = $true } | Out-Null
                Write-Esito "Title: «$($c.Intestazione)», indicizzata e unica"
            }
            continue
        }
        $def = ConvertTo-ColonnaGiriGraph -Campo $c
        if ($col.Count -eq 0) { Invoke-Mg POST "sites/$IdS/lists/$idL/columns" $def | Out-Null; Write-Esito "$($c.Nome): colonna aggiunta ($($c.Tipo))"; continue }
        if ($c.Tipo -eq 'scelta') {
            $attuali = @(Get-Valore (Get-Valore $col[0] 'choice') 'choices')
            if (($attuali -join '|') -cne (@($c.Scelte) -join '|')) { Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$(Get-Valore $col[0] 'id')" @{ choice = $def.choice } | Out-Null; Write-Esito "$($c.Nome): scelte portate a [$(@($c.Scelte) -join ' · ')]" }
        }
        if ([bool]$c.Indice -and -not [bool](Get-Valore $col[0] 'indexed')) { Invoke-Mg PATCH "sites/$IdS/lists/$idL/columns/$(Get-Valore $col[0] 'id')" @{ indexed = $true } | Out-Null; Write-Esito "$($c.Nome): indice aggiunto" }
    }
    return $idL
}

function Get-PermessiLista { param([string] $IdS, [string] $IdL)
    $mappa = @{}
    foreach ($p in @(Get-Valore (Invoke-Mg GET "sites/$IdS/lists/$IdL/permissions") 'value')) {
        foreach ($chi in @(Get-Valore $p 'grantedToIdentitiesV2') + @(Get-Valore $p 'grantedToIdentities')) {
            $app = Get-Valore $chi 'application'
            if ($null -ne $app) { $mappa[[string](Get-Valore $app 'id')] = @(Get-Valore $p 'roles') }
        }
    }
    return $mappa
}
function Set-PermessoLista { param([string] $IdS, [string] $IdL, [string] $Nome, [string] $AppId, [string] $Ruolo)
    $attuali = Get-PermessiLista $IdS $IdL
    if ($attuali.ContainsKey($AppId) -and @($attuali[$AppId]) -contains $Ruolo) { Write-Esito "$Nome`: $AppId ha gia' $Ruolo"; return }
    Invoke-Mg POST "sites/$IdS/lists/$IdL/permissions" @{ roles = @($Ruolo); grantedToIdentities = @(@{ application = @{ id = $AppId; displayName = $AppId } }) } | Out-Null
    Write-Esito "$Nome`: $Ruolo a $AppId"
}

$codice = 0
try {
    if (-not (Get-Module -ListAvailable -Name Microsoft.Graph.Authentication | Where-Object { $_.Version -eq [version]$versioneModuloGraph })) {
        throw "manca il modulo Microsoft.Graph.Authentication $versioneModuloGraph in questo pwsh: pwsh -NoProfile -Command `"Install-Module Microsoft.Graph.Authentication -RequiredVersion $versioneModuloGraph -Scope CurrentUser`""
    }
    Import-Module Microsoft.Graph.Authentication -RequiredVersion $versioneModuloGraph
    $ambiti = @('Sites.Manage.All') + $(if ($Fase -contains 'Permessi') { @('Sites.FullControl.All') } else { @() }) + $(if ($NomeFunctionApp.Trim() -ne '' -and $AppIdFunzioni -notmatch $guid) { @('Application.Read.All') } else { @() })
    Write-Host "== Accesso interattivo a Microsoft Graph ($($ambiti -join ', ')). NON spuntare «Consenso per conto dell'organizzazione»." -ForegroundColor Cyan
    $parametri = @{ Scopes = $ambiti; ContextScope = 'Process'; NoWelcome = $true }
    if ($AccessoConCodice) { $parametri.UseDeviceCode = $true }
    Connect-MgGraph @parametri | Out-Host
    try {
        if ($Sito -notmatch '^https://([^/]+)(/.+)$') { throw "indirizzo del sito non riconosciuto: $Sito" }
        $idS = [string](Get-Valore (Invoke-Mg GET "sites/$($Matches[1]):$($Matches[2])?`$select=id") 'id')
        Write-Esito "idSito $idS"
        if ($AppIdFunzioni -notmatch $guid -and $NomeFunctionApp.Trim() -ne '') {
            $filtro = [uri]::EscapeDataString("servicePrincipalType eq 'ManagedIdentity' and displayName eq '$($NomeFunctionApp.Trim())'")
            $trovate = @(Get-Valore (Invoke-Mg GET "servicePrincipals?`$filter=$filtro&`$select=appId,displayName") 'value')
            if ($trovate.Count -ne 1) { throw "identità gestita «$NomeFunctionApp»: trovate $($trovate.Count), attesa 1" }
            $script:AppIdFunzioni = [string](Get-Valore $trovate[0] 'appId')
            $AppIdFunzioni = $script:AppIdFunzioni
            Write-Esito "identità delle funzioni «$NomeFunctionApp» trovata"
        }
        $nomi = @()
        if ($Fase -contains 'Gemella') { $nomi += Get-NomiListeGiriEsiti -Modalita Prova }
        if ($Fase -contains 'Lista') { $nomi += Get-NomiListeGiriEsiti -Modalita Esercizio }
        foreach ($n in $nomi) { Write-Host "== Lista '$n'" -ForegroundColor Cyan; $null = Set-ListaGiri $idS $n }
        $esistenti = @(foreach ($m in 'Prova', 'Esercizio') { $n = Get-NomiListeGiriEsiti -Modalita $m; $l = Find-Lista $idS $n; if ($null -ne $l) { [pscustomobject]@{ Nome = $n; Id = [string](Get-Valore $l 'id') } } })
        if ($Fase -contains 'Permessi') {
            foreach ($l in $esistenti) {
                Write-Host "== Permessi su '$($l.Nome)'" -ForegroundColor Cyan
                foreach ($a in $AppGiri) { Set-PermessoLista $idS $l.Id $l.Nome $a 'write' }
                Set-PermessoLista $idS $l.Id $l.Nome $AppIdFunzioni 'read'
            }
        }
        if ($Fase -contains 'Verifica') {
            Write-Host '== Verifica' -ForegroundColor Cyan
            foreach ($l in $esistenti) {
                $presenti = Get-Colonne $idS $l.Id
                $ok = 0; $def = @(Get-DefinizioneGiriEsiti)
                foreach ($c in $def) {
                    $col = @($presenti | Where-Object { (Get-Valore $_ 'name') -ceq $c.Nome })
                    if ($col.Count -ne 1) { Test-Previsione "$($l.Nome).$($c.Nome)" 'presente' 'assente'; continue }
                    $tipo = switch ($c.Tipo) { 'testo' { 'text' } 'nota' { 'text' } 'dataora' { 'dateTime' } 'numero' { 'number' } 'scelta' { 'choice' } }
                    $difetti = @()
                    if ($null -eq (Get-Valore $col[0] $tipo)) { $difetti += "tipo diverso da $tipo" }
                    if ([bool]$c.Indice -and -not [bool](Get-Valore $col[0] 'indexed')) { $difetti += 'senza indice' }
                    if ($c.Tipo -eq 'scelta' -and ((@(Get-Valore (Get-Valore $col[0] 'choice') 'choices') -join '|') -cne (@($c.Scelte) -join '|'))) { $difetti += 'scelte diverse' }
                    if ($difetti.Count -gt 0) { Test-Previsione "$($l.Nome).$($c.Nome)" 'come il modulo' ($difetti -join ', ') } else { $ok++ }
                }
                Test-Previsione "colonne di '$($l.Nome)'" $def.Count $ok
                if ($Fase -contains 'Permessi') {
                    $perm = Get-PermessiLista $idS $l.Id
                    foreach ($a in $AppGiri) { Test-Previsione "$($l.Nome): write a $a" 'True' ([string](@($perm[$a]) -contains 'write')) }
                    Test-Previsione "$($l.Nome): read alle funzioni" 'True' ([string]((@($perm[$AppIdFunzioni]) -contains 'read') -or (@($perm[$AppIdFunzioni]) -contains 'write')))
                }
                Write-Esito "idLista $($l.Nome) = $($l.Id)"
            }
        }
    }
    finally { Disconnect-MgGraph | Out-Null; Write-Esito 'accesso interattivo chiuso' }
    if ($script:Mancate -gt 0) { Write-Host "Verifiche mancate: $script:Mancate" -ForegroundColor Red; $codice = 1 }
}
catch {
    Write-Host "ERRORE: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.InvocationInfo) { Write-Host "   (riga $($_.InvocationInfo.ScriptLineNumber))" }
    $codice = 1
}
exit $codice
