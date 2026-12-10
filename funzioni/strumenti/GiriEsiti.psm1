#Requires -Version 7.0
<#
    Lo stato dei giri delle aree (app LL Italia dalla 0.64.0, consegna 0.64.0 parte B §1).

    UNICA fonte delle colonne della lista GiriEsiti (e della gemella GiriEsitiProva): le usano
    CreaListeGiriEsiti.ps1 per crearla e Add-GiroEsito per scriverci. La funzione `giri`
    dell'app (funzioni/src/liste-giri.js) copia i nomi che legge, e il suo collaudo li
    confronta con questo file.

    Ogni area, A FINE GIRO, scrive UNA riga con Add-GiroEsito, gia' collegata a Graph con la
    propria app (app-only, certificato): la sua app deve avere «write» sulla lista (lo da'
    CreaListeGiriEsiti.ps1, fase Permessi). Il giro si scrive in PAROLE, come lo legge Francesco, mai con un
    codice: «Controllo delle fatture della sera», non «CF-SERA».

    Esempio, in fondo al giro:

        Import-Module '<cartella>\GiriEsiti.psm1'
        Add-GiroEsito -IdSito $idSito -IdLista $idListaGiriEsiti -Area 'Fatture' `
            -Giro 'Controllo delle fatture della sera' -Inizio $inizio -Fine (Get-Date) `
            -Esito 'Con avvisi' -Riepilogo '12 fatture lette, 1 da guardare' `
            -DaFare 'Una fattura senza ordine: la guarda chi supervisiona' -CadenzaOre 24

    Un guasto della scrittura NON deve fermare il giro: Add-GiroEsito non lancia eccezioni,
    restituisce $false e scrive il motivo con Write-Warning.
#>
Set-StrictMode -Version Latest

$script:EsitiGiro = @('Ok', 'Con avvisi', 'Fermo')

function Get-NomiListeGiriEsiti {
    param([ValidateSet('Prova', 'Esercizio')][string] $Modalita)
    if ($Modalita -eq 'Prova') { return 'GiriEsitiProva' }
    return 'GiriEsiti'
}

function Get-DefinizioneGiriEsiti {
    <# Le colonne, nell'ordine. Title e' la corsa: «Area|Giro|AAAAMMGGHHMM», unica e indicizzata. #>
    return @(
        [pscustomobject]@{ Nome = 'Title'; Tipo = 'testo'; Intestazione = 'Corsa'; Indice = $true; Unica = $true }
        [pscustomobject]@{ Nome = 'Area'; Tipo = 'testo'; Indice = $true }
        [pscustomobject]@{ Nome = 'Giro'; Tipo = 'testo'; Indice = $false }
        [pscustomobject]@{ Nome = 'Inizio'; Tipo = 'dataora'; Indice = $true }
        [pscustomobject]@{ Nome = 'Fine'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'Esito'; Tipo = 'scelta'; Scelte = @('Ok', 'Con avvisi', 'Fermo'); Indice = $false }
        [pscustomobject]@{ Nome = 'Riepilogo'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'DaFare'; Tipo = 'nota'; Indice = $false }
        [pscustomobject]@{ Nome = 'UltimoAggiornamento'; Tipo = 'dataora'; Indice = $false }
        [pscustomobject]@{ Nome = 'CadenzaOre'; Tipo = 'numero'; Indice = $false }
    )
}

function ConvertTo-ColonnaGiriGraph {
    <# La definizione di una colonna per Graph (POST sites/{id}/lists/{id}/columns). #>
    param($Campo)
    $c = [ordered]@{ name = $Campo.Nome; displayName = $Campo.Nome; indexed = [bool]$Campo.Indice }
    switch ($Campo.Tipo) {
        'testo'   { $c.text = @{ maxLength = 255 } }
        'nota'    { $c.text = @{ allowMultipleLines = $true; linesForEditing = 4; textType = 'plain' } }
        'dataora' { $c.dateTime = @{ format = 'dateTime'; displayAs = 'standard' } }
        'numero'  { $c.number = @{ decimalPlaces = 'automatic' } }
        'scelta'  { $c.choice = @{ choices = @($Campo.Scelte); displayAs = 'dropDownMenu'; allowTextEntry = $false } }
        default   { throw "tipo di colonna sconosciuto: $($Campo.Tipo)" }
    }
    return $c
}

function Add-GiroEsito {
    <#
        Scrive la riga di fine giro. La connessione a Graph c'e' gia' (Connect-MgGraph app-only
        del giro). Restituisce $true se la riga c'e' (scritta ora o gia' presente per la stessa
        corsa), $false se no; non lancia eccezioni.
    #>
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)] [string] $IdSito,
        [Parameter(Mandatory)] [string] $IdLista,
        [Parameter(Mandatory)] [string] $Area,
        [Parameter(Mandatory)] [string] $Giro,
        [Parameter(Mandatory)] [datetime] $Inizio,
        [datetime] $Fine = (Get-Date),
        [Parameter(Mandatory)] [ValidateSet('Ok', 'Con avvisi', 'Fermo')] [string] $Esito,
        [string] $Riepilogo = '',
        [string] $DaFare = '',
        [double] $CadenzaOre = 24
    )
    try {
        if ($Giro -cmatch '^[A-Z0-9_-]{2,12}$') { Write-Warning "Il giro va scritto in parole, non col codice: '$Giro'." }
        $corsa = '{0}|{1}|{2}' -f $Area, $Giro, $Inizio.ToString('yyyyMMddHHmm')
        if ($corsa.Length -gt 255) { $corsa = $corsa.Substring(0, 255) }
        $campi = [ordered]@{
            Title               = $corsa
            Area                = $Area
            Giro                = $Giro
            Inizio              = $Inizio.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Fine                = $Fine.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            Esito               = $Esito
            Riepilogo           = $(if ($Riepilogo.Length -gt 1000) { $Riepilogo.Substring(0, 1000) } else { $Riepilogo })
            DaFare              = $(if ($DaFare.Length -gt 1000) { $DaFare.Substring(0, 1000) } else { $DaFare })
            UltimoAggiornamento = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
            CadenzaOre          = $CadenzaOre
        }
        $corpo = @{ fields = $campi } | ConvertTo-Json -Depth 5
        Invoke-MgGraphRequest -Method POST -Uri "https://graph.microsoft.com/v1.0/sites/$IdSito/lists/$IdLista/items" `
            -Body $corpo -ContentType 'application/json' -OutputType PSObject | Out-Null
        return $true
    }
    catch {
        # La stessa corsa scritta due volte: Title e' unica, la riga c'e' gia'.
        if ("$($_.Exception.Message) $($_.ErrorDetails)" -match 'unique|duplicat|univoc') { return $true }
        Write-Warning "Riga di fine giro non scritta in GiriEsiti: $($_.Exception.Message)"
        return $false
    }
}

# --- Permessi sulle liste (0.64.0) ------------------------------------------------------------
# Stesso corpo e stesso giro di strumenti/decisioni/CreaListeDecisioni.ps1 (Set-PermessoFunzioni),
# che con Francesco ha funzionato: POST con grantedToV2.application {id, displayName}, col nome
# vero dell'identita' e non il suo Id; i ruoli si leggono permesso per permesso (l'elenco non li
# porta sempre); se l'app ha gia' un permesso si cambia il ruolo con PATCH, non se ne crea un
# secondo. Cosi' la seconda corsa, con liste e permessi gia' presenti, non fa doppioni.
# La prima versione mandava grantedToIdentities con l'Id al posto del nome: Graph rispondeva
# 400 Bad Request (10/12/2026, corsa di Francesco).
$script:Graph = 'https://graph.microsoft.com/v1.0'
function Get-ValoreGiri { param($O, [string] $N) if ($null -eq $O) { return $null }; if ($O -is [System.Collections.IDictionary]) { if ($O.Contains($N)) { return $O[$N] }; return $null }; if ($null -eq $O.PSObject.Properties[$N]) { return $null }; return $O.$N }
function Invoke-GraphGiri { param([string] $Metodo, [string] $Percorso, $Corpo = $null)
    $p = @{ Method = $Metodo; Uri = "$script:Graph/$Percorso"; OutputType = 'PSObject' }
    if ($null -ne $Corpo) { $p.Body = ($Corpo | ConvertTo-Json -Depth 20); $p.ContentType = 'application/json' }
    return Invoke-MgGraphRequest @p
}
function Get-TuttiGiri { param([string] $Percorso)
    $tutti = @(); $dopo = "$script:Graph/$Percorso"
    while ($dopo) {
        $r = Invoke-MgGraphRequest -Method GET -Uri $dopo -OutputType PSObject
        $tutti += @(Get-ValoreGiri $r 'value')
        $dopo = [string](Get-ValoreGiri $r '@odata.nextLink')
    }
    return $tutti
}
function Get-IdApplicazioniPermesso {
    param($Permesso)
    $ids = @()
    foreach ($n in 'grantedToIdentitiesV2', 'grantedToIdentities') { foreach ($g in @(Get-ValoreGiri $Permesso $n)) { $a = Get-ValoreGiri $g 'application'; if ($a) { $ids += [string](Get-ValoreGiri $a 'id') } } }
    $g2 = Get-ValoreGiri $Permesso 'grantedToV2'; if ($g2) { $a = Get-ValoreGiri $g2 'application'; if ($a) { $ids += [string](Get-ValoreGiri $a 'id') } }
    return @($ids | Where-Object { $_ -ne '' })
}
function Resolve-IdentitaGiri {
    <# appId -> { appId, displayName } dalle identita' del tenant (Application.Read.All). #>
    param([string] $AppId)
    $filtro = [uri]::EscapeDataString("appId eq '$AppId'")
    $t = @(Get-ValoreGiri (Invoke-GraphGiri GET "servicePrincipals?`$filter=$filtro&`$select=appId,displayName") 'value')
    if ($t.Count -ne 1) { throw "identita' con appId $AppId`: trovate $($t.Count), attesa 1" }
    return [pscustomobject]@{ appId = [string](Get-ValoreGiri $t[0] 'appId'); displayName = [string](Get-ValoreGiri $t[0] 'displayName') }
}
function Get-RuoliListaGiri {
    <# appId -> ruoli, letti permesso per permesso. #>
    param([string] $IdSito, [string] $IdLista)
    $base = "sites/$IdSito/lists/$IdLista/permissions"
    $mappa = @{}
    foreach ($p in @(Get-TuttiGiri $base)) {
        $ruoli = @(Get-ValoreGiri (Invoke-GraphGiri GET "$base/$((Get-ValoreGiri $p 'id'))") 'roles')
        foreach ($id in @(Get-IdApplicazioniPermesso $p)) { $mappa[$id] = @(@($mappa[$id]) + $ruoli | Where-Object { $_ }) }
    }
    return $mappa
}
function Set-PermessoListaGiri {
    <#
        Da' a un'identita' il ruolo su una lista, senza doppioni. Ruolo 'read' o 'write'; chi ha gia'
        un ruolo uguale o piu' alto (write, owner, fullcontrol) resta com'e'. Restituisce la frase per
        lo schermo.
    #>
    param([string] $IdSito, [string] $IdLista, [string] $NomeLista, $Identita, [ValidateSet('read', 'write')][string] $Ruolo)
    $appId = [string](Get-ValoreGiri $Identita 'appId')
    $nome = [string](Get-ValoreGiri $Identita 'displayName')
    $base = "sites/$IdSito/lists/$IdLista/permissions"
    $suoi = @(Get-TuttiGiri $base | Where-Object { @(Get-IdApplicazioniPermesso $_) -contains $appId })
    if ($suoi.Count -eq 0) {
        Invoke-GraphGiri POST $base @{ roles = @($Ruolo); grantedToV2 = @{ application = @{ id = $appId; displayName = $nome } } } | Out-Null
        return "${NomeLista}: ruolo $Ruolo concesso a «$nome»"
    }
    $bastano = if ($Ruolo -eq 'read') { @('read', 'write', 'owner', 'fullcontrol') } else { @('write', 'owner', 'fullcontrol') }
    $frasi = @()
    foreach ($p in $suoi) {
        $idP = [string](Get-ValoreGiri $p 'id')
        $ruoli = @(Get-ValoreGiri (Invoke-GraphGiri GET "$base/$idP") 'roles')
        if (@($ruoli | Where-Object { $bastano -contains $_ }).Count -gt 0) { $frasi += "${NomeLista}: «$nome» ha gia' $($ruoli -join ',')" }
        else {
            Invoke-GraphGiri PATCH "$base/$idP" @{ roles = @($Ruolo) } | Out-Null
            $frasi += "${NomeLista}: ruolo di «$nome» portato da $($ruoli -join ',') a $Ruolo"
        }
    }
    return ($frasi -join '; ')
}

Export-ModuleMember -Function Get-NomiListeGiriEsiti, Get-DefinizioneGiriEsiti, ConvertTo-ColonnaGiriGraph, Add-GiroEsito, `
    Get-IdApplicazioniPermesso, Resolve-IdentitaGiri, Get-RuoliListaGiri, Set-PermessoListaGiri
