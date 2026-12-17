#Requires -Version 7.0
<#
.SYNOPSIS
    Fasi, attivita e lavorazioni sul database (schema "codifica"): funzioni comuni di
    CodificaCarica.ps1 e CodificaConfronta.ps1. Solo ASCII.

.DESCRIPTION
    - Read-MasterCodifica       legge UN file del master UNA volta sola: impronta (SHA-256) e testo
                                vengono dagli stessi byte (copia ferma).
    - Test-MasterCodifica       gli stessi controlli delle procedure del database, sul file, e la
                                previsione dei numeri del carico. Nessuna connessione.
    - Get-TokenCodifica         token Entra per il database: da "az" (chi lancia) o passato.
    - Invoke-ProceduraCodifica  chiama una procedura di carico (o un esecutore finto nei collaudi).
    - Export-TabelleCodifica    legge le tabelle del database nella stessa forma dell'esportazione.
    - Compare-CodificaTabella   confronto master <-> tabella, chiave per chiave, in binario.
    - Compare-CodificaListe     confronto master <-> liste SharePoint esportate, chiave per chiave.
    Nessun nome di server, database o identita' qui: si passano come parametri (repository pubblico).
#>
Set-StrictMode -Version Latest

$script:Ordinale = [System.StringComparer]::Ordinal

function Read-MasterCodifica {
    <# Legge il file una volta: byte -> SHA-256 minuscola, byte -> testo UTF-8 (senza BOM) -> oggetto. #>
    param([Parameter(Mandatory)][string] $Percorso)
    if (-not (Test-Path -LiteralPath $Percorso -PathType Leaf)) { throw "file del master non trovato: $Percorso" }
    $byte = [System.IO.File]::ReadAllBytes($Percorso)
    $sha = [System.Security.Cryptography.SHA256]::HashData($byte)
    $impronta = -join ($sha | ForEach-Object { $_.ToString('x2') })
    $inizio = 0
    if ($byte.Length -ge 3 -and $byte[0] -eq 0xEF -and $byte[1] -eq 0xBB -and $byte[2] -eq 0xBF) { $inizio = 3 }
    $utf8 = New-Object System.Text.UTF8Encoding($false, $true)   # rifiuta byte non UTF-8
    $testo = $utf8.GetString($byte, $inizio, $byte.Length - $inizio)
    $dati = $testo | ConvertFrom-Json -Depth 20
    [pscustomobject]@{
        Percorso     = $Percorso
        Nome         = [System.IO.Path]::GetFileName($Percorso)
        Byte         = $byte.Length
        ImprontaFile = $impronta
        Testo        = $testo
        Dati         = $dati
    }
}

function Get-Campo($Oggetto, [string] $Nome) {
    $p = $Oggetto.PSObject.Properties[$Nome]
    if ($null -eq $p) { return $null }
    return $p.Value
}

function Test-MasterCodifica {
    <#
    Gli stessi controlli delle due procedure (CodificaDatabase.sql, THROW 50001-50112), in binario,
    e la previsione del carico su una tabella vuota. Restituisce { Errori, Previsione }.
    #>
    param(
        [Parameter(Mandatory)] $Fasi,          # oggetto di Read-MasterCodifica per FasiAttivita.json
        [Parameter(Mandatory)] $Lavorazioni    # oggetto di Read-MasterCodifica per Lavorazioni.json
    )
    $err = [System.Collections.Generic.List[string]]::new()
    $f = $Fasi.Dati; $l = $Lavorazioni.Dati

    foreach ($c in 'versione', 'impronta') {
        if (-not (Get-Campo $f $c)) { $err.Add("FasiAttivita.json: manca $c") }
        if (-not (Get-Campo $l $c)) { $err.Add("Lavorazioni.json: manca $c") }
    }
    $basato = Get-Campo $l 'basatoSu'
    $basatoImpronta = if ($basato) { Get-Campo $basato 'impronta' } else { $null }
    if (-not $basatoImpronta) { $err.Add('Lavorazioni.json: manca basatoSu.impronta') }
    elseif (-not $script:Ordinale.Equals([string]$basatoImpronta, [string](Get-Campo $f 'impronta'))) {
        $err.Add("Lavorazioni.json: e' scritto su un'altra versione di FasiAttivita.json (basatoSu $basatoImpronta, master delle fasi $(Get-Campo $f 'impronta'))")
    }

    $ambiti = @('cantiere', 'urbanizzazione', 'generale')
    $nomiFasi = [System.Collections.Generic.HashSet[string]]::new($script:Ordinale)
    $coppie = [System.Collections.Generic.HashSet[string]]::new($script:Ordinale)
    $perAmbito = [ordered]@{}
    $nAttivita = 0
    $fasiElenco = @(Get-Campo $f 'fasi')
    if ($fasiElenco.Count -eq 0) { $err.Add('FasiAttivita.json: nessuna fase') }
    foreach ($fa in $fasiElenco) {
        $nome = Get-Campo $fa 'nome'; $amb = Get-Campo $fa 'ambito'; $uso = Get-Campo $fa 'inUso'
        if (-not $nome -or -not $amb -or $null -eq $uso -or $nome.Length -gt 60) { $err.Add("FasiAttivita.json: fase senza nome, ambito o inUso, o nome oltre 60 caratteri: '$nome'"); continue }
        if ($nome -cne $nome.Trim()) { $err.Add("FasiAttivita.json: fase con spazi in testa o in coda: '$nome'") }
        if ($ambiti -cnotcontains $amb) { $err.Add("FasiAttivita.json: ambito fuori elenco nella fase '$nome': '$amb'") }
        if (-not $nomiFasi.Add($nome)) { $err.Add("FasiAttivita.json: fase doppia: '$nome'") }
        $perAmbito[$amb] = 1 + [int]($perAmbito[$amb] ?? 0)
        $nomiAtt = [System.Collections.Generic.HashSet[string]]::new($script:Ordinale)
        foreach ($a in @(Get-Campo $fa 'attivita')) {
            $nAttivita++
            $an = Get-Campo $a 'nome'; $au = Get-Campo $a 'inUso'; $ao = Get-Campo $a 'origine'
            if (-not $an -or $null -eq $au -or $an.Length -gt 120 -or ($ao -and $ao.Length -gt 40)) { $err.Add("FasiAttivita.json: attivita senza nome o inUso, o testo troppo lungo, nella fase '$nome': '$an'"); continue }
            if ($an -cne $an.Trim()) { $err.Add("FasiAttivita.json: attivita con spazi in testa o in coda: '$nome | $an'") }
            if (-not $nomiAtt.Add($an)) { $err.Add("FasiAttivita.json: attivita doppia nella fase: '$nome | $an'") }
            $null = $coppie.Add("$nome|$an")
        }
    }

    $tipi = @('Lavorazione', 'Fornitura', 'Posa', 'Consumo')
    $codici = [System.Collections.Generic.HashSet[string]]::new($script:Ordinale)
    $lavElenco = @(Get-Campo $l 'lavorazioni')
    if ($lavElenco.Count -eq 0) { $err.Add('Lavorazioni.json: nessuna lavorazione') }
    foreach ($x in $lavElenco) { $c = Get-Campo $x 'codice'; if ($c) { if (-not $codici.Add($c)) { $err.Add("Lavorazioni.json: codice doppio: $c") } } }
    $legami = 0; $conPiuFasi = 0; $inUso = 0; $conSost = 0
    foreach ($x in $lavElenco) {
        $c = Get-Campo $x 'codice'; $att = Get-Campo $x 'attivita'; $nm = Get-Campo $x 'nome'; $um = Get-Campo $x 'um'
        $tp = Get-Campo $x 'tipo'; $or = Get-Campo $x 'origine'; $iu = Get-Campo $x 'inUso'; $sd = Get-Campo $x 'sostituitaDa'
        if (-not $c -or $c -cnotmatch '^LAV[0-9]{5}$' -or -not $att -or -not $nm -or $null -eq $um -or -not $tp -or $null -eq $iu `
            -or $nm.Length -gt 200 -or $att.Length -gt 120 -or $um.Length -gt 10 -or ($or -and $or.Length -gt 40)) {
            $err.Add("Lavorazioni.json: lavorazione con un campo mancante, un codice fuori forma o un testo troppo lungo: '$c'"); continue
        }
        if ($tipi -cnotcontains $tp) { $err.Add("Lavorazioni.json: tipo fuori elenco in $c`: '$tp'") }
        if ($iu) { $inUso++ }
        if ($sd) { $conSost++; if (-not $codici.Contains($sd)) { $err.Add("Lavorazioni.json: sostituitaDa di $c punta a un codice che non c'e': $sd") } }
        $fs = @(Get-Campo $x 'fasi')
        if ($fs.Count -eq 0) { $err.Add("Lavorazioni.json: lavorazione senza fase: $c") }
        if ($fs.Count -gt 1) { $conPiuFasi++ }
        $visteFasi = [System.Collections.Generic.HashSet[string]]::new($script:Ordinale)
        foreach ($fx in $fs) {
            $legami++
            if (-not $visteFasi.Add($fx)) { $err.Add("Lavorazioni.json: $c ha la fase '$fx' due volte") }
            if (-not $coppie.Contains("$fx|$att")) { $err.Add("Lavorazioni.json: $c, la coppia '$fx | $att' non c'e' nel master delle fasi") }
        }
    }

    [pscustomobject]@{
        Errori     = @($err)
        Previsione = [pscustomobject]@{
            VersioneFasi        = Get-Campo $f 'versione'
            VersioneLavorazioni = Get-Campo $l 'versione'
            Fasi                = $nomiFasi.Count
            FasiPerAmbito       = (($perAmbito.GetEnumerator() | ForEach-Object { "$($_.Key) $($_.Value)" }) -join ', ')
            Attivita            = $nAttivita
            Lavorazioni         = $lavElenco.Count
            LavorazioniInUso    = $inUso
            ConSostituitaDa     = $conSost
            ConPiuFasi          = $conPiuFasi
            Legami              = $legami
        }
    }
}

function Get-TokenCodifica {
    <# Il token resta in memoria: non si stampa e non si scrive. #>
    param([string] $Token)
    if ($Token) { return $Token }
    $j = az account get-access-token --resource https://database.windows.net/ -o json
    if ($LASTEXITCODE -ne 0) { throw 'az non ha dato il token: lancia "az login" e riprova' }
    return ($j | Out-String | ConvertFrom-Json).accessToken
}

function New-ConnessioneCodifica {
    param([Parameter(Mandatory)][string] $Server, [Parameter(Mandatory)][string] $Database, [Parameter(Mandatory)][string] $Token)
    $cs = "Server=tcp:$Server,1433;Database=$Database;Encrypt=True;TrustServerCertificate=False;Connect Timeout=30"
    $conn = New-Object System.Data.SqlClient.SqlConnection $cs
    $conn.AccessToken = $Token
    $conn.Open()
    return $conn
}

function Invoke-ProceduraCodifica {
    <#
    Chiama codifica.CaricaFasiAttivita o codifica.CaricaLavorazioni col testo e l'impronta del master.
    -Esecutore: solo collaudo, uno scriptblock finto { param($Procedura, $Json, $ImprontaFile) } che
    restituisce una hashtable come la riga della procedura.
    #>
    param(
        $Connessione,
        [Parameter(Mandatory)][ValidateSet('codifica.CaricaFasiAttivita', 'codifica.CaricaLavorazioni')][string] $Procedura,
        [Parameter(Mandatory)] $Master,
        [scriptblock] $Esecutore
    )
    if ($Esecutore) { return (& $Esecutore $Procedura $Master.Testo $Master.ImprontaFile) }
    $cmd = $Connessione.CreateCommand()
    $cmd.CommandText = $Procedura
    $cmd.CommandType = [System.Data.CommandType]::StoredProcedure
    $cmd.CommandTimeout = 120
    $p1 = $cmd.Parameters.Add('@Json', [System.Data.SqlDbType]::NVarChar, -1); $p1.Value = $Master.Testo
    $p2 = $cmd.Parameters.Add('@ImprontaFile', [System.Data.SqlDbType]::Char, 64); $p2.Value = $Master.ImprontaFile
    $tab = New-Object System.Data.DataTable
    $rd = $cmd.ExecuteReader(); $tab.Load($rd); $rd.Close()
    $riga = [ordered]@{}
    if ($tab.Rows.Count -gt 0) { foreach ($col in $tab.Columns) { $riga[$col.ColumnName] = $tab.Rows[0][$col.ColumnName] } }
    return $riga
}

function Export-TabelleCodifica {
    <# Le tabelle del database nella forma dell'esportazione usata dal confronto. Sola lettura. #>
    param([Parameter(Mandatory)] $Connessione)
    function Leggi([string] $sql) {
        $cmd = $Connessione.CreateCommand(); $cmd.CommandText = $sql; $cmd.CommandTimeout = 60
        $t = New-Object System.Data.DataTable; $rd = $cmd.ExecuteReader(); $t.Load($rd); $rd.Close(); return , $t
    }
    $tf = Leggi 'SELECT Nome, Ambito, InUso, NelMaster FROM codifica.Fasi'
    $ta = Leggi 'SELECT Fase, Nome, InUso, NelMaster, Origine FROM codifica.Attivita'
    $tl = Leggi 'SELECT Codice, Attivita, Nome, UM, Tipo, Origine, InUso, NelMaster, SostituitaDa FROM codifica.Lavorazioni'
    $tlf = Leggi 'SELECT Codice, Fase FROM codifica.LavorazioniFasi WHERE NelMaster = 1'
    $fasiDi = @{}
    foreach ($r in $tlf.Rows) { $k = $r.Codice.Trim(); if (-not $fasiDi.ContainsKey($k)) { $fasiDi[$k] = [System.Collections.Generic.List[string]]::new() }; $fasiDi[$k].Add($r.Fase) }
    $nul = { param($v) if ($v -is [System.DBNull]) { $null } else { $v } }
    [pscustomobject]@{
        fasi = @($tf.Rows | ForEach-Object { [pscustomobject]@{ nome = $_.Nome; ambito = $_.Ambito; inUso = [bool]$_.InUso; nelMaster = [bool]$_.NelMaster } })
        attivita = @($ta.Rows | ForEach-Object { [pscustomobject]@{ fase = $_.Fase; nome = $_.Nome; inUso = [bool]$_.InUso; nelMaster = [bool]$_.NelMaster; origine = (& $nul $_.Origine) } })
        lavorazioni = @($tl.Rows | ForEach-Object {
            $c = $_.Codice.Trim(); $s = & $nul $_.SostituitaDa
            [pscustomobject]@{ codice = $c; attivita = $_.Attivita; nome = $_.Nome; um = $_.UM; tipo = $_.Tipo; origine = (& $nul $_.Origine)
                               inUso = [bool]$_.InUso; nelMaster = [bool]$_.NelMaster; sostituitaDa = $(if ($s) { $s.Trim() } else { $null })
                               fasi = @($(if ($fasiDi.ContainsKey($c)) { $fasiDi[$c] } else { @() })) }
        })
    }
}

function Format-Valore($v) { if ($null -eq $v) { return '(vuoto)' }; return "'$v'" }

function Compare-CodificaTabella {
    <#
    Master <-> tabella, chiave per chiave, in binario (Ordinal). Le righe della tabella con
    nelMaster = false contano come assenti. Restituisce le differenze, una frase per differenza.
    #>
    param([Parameter(Mandatory)] $Fasi, [Parameter(Mandatory)] $Lavorazioni, [Parameter(Mandatory)] $Tabella)
    $d = [System.Collections.Generic.List[string]]::new()
    $O = $script:Ordinale
    # Fasi
    $mf = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Fasi.Dati.fasi)) { $mf[$x.nome] = $x }
    $tf = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Tabella.fasi)) { if ($x.nelMaster) { $tf[$x.nome] = $x } }
    foreach ($k in $mf.Keys) {
        if (-not $tf.ContainsKey($k)) { $d.Add("fase solo nel master: '$k'"); continue }
        $a = $mf[$k]; $b = $tf[$k]
        if (-not $O.Equals([string]$a.ambito, [string]$b.ambito)) { $d.Add("fase '$k': ambito master $(Format-Valore $a.ambito), tabella $(Format-Valore $b.ambito)") }
        if ([bool]$a.inUso -ne [bool]$b.inUso) { $d.Add("fase '$k': inUso master $($a.inUso), tabella $($b.inUso)") }
    }
    foreach ($k in $tf.Keys) { if (-not $mf.ContainsKey($k)) { $d.Add("fase solo nella tabella: '$k'") } }
    # Attivita
    $ma = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($fa in @($Fasi.Dati.fasi)) { foreach ($x in @($fa.attivita)) { $ma["$($fa.nome) | $($x.nome)"] = $x } }
    $ta = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Tabella.attivita)) { if ($x.nelMaster) { $ta["$($x.fase) | $($x.nome)"] = $x } }
    foreach ($k in $ma.Keys) {
        if (-not $ta.ContainsKey($k)) { $d.Add("attivita solo nel master: '$k'"); continue }
        $a = $ma[$k]; $b = $ta[$k]
        if ([bool]$a.inUso -ne [bool]$b.inUso) { $d.Add("attivita '$k': inUso master $($a.inUso), tabella $($b.inUso)") }
        $ao = Get-Campo $a 'origine'
        if (-not $O.Equals([string]$ao, [string]$b.origine)) { $d.Add("attivita '$k': origine master $(Format-Valore $ao), tabella $(Format-Valore $b.origine)") }
    }
    foreach ($k in $ta.Keys) { if (-not $ma.ContainsKey($k)) { $d.Add("attivita solo nella tabella: '$k'") } }
    # Lavorazioni e legami con le fasi
    $ml = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Lavorazioni.Dati.lavorazioni)) { $ml[$x.codice] = $x }
    $tl = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Tabella.lavorazioni)) { if ($x.nelMaster) { $tl[$x.codice] = $x } }
    foreach ($k in $ml.Keys) {
        if (-not $tl.ContainsKey($k)) { $d.Add("lavorazione solo nel master: $k"); continue }
        $a = $ml[$k]; $b = $tl[$k]
        foreach ($campo in 'attivita', 'nome', 'um', 'tipo', 'origine', 'sostituitaDa') {
            $va = Get-Campo $a $campo; $vb = Get-Campo $b $campo
            if (-not $O.Equals([string]$va, [string]$vb)) { $d.Add("lavorazione $k, $campo`: master $(Format-Valore $va), tabella $(Format-Valore $vb)") }
        }
        if ([bool]$a.inUso -ne [bool]$b.inUso) { $d.Add("lavorazione $k, inUso: master $($a.inUso), tabella $($b.inUso)") }
        $fa = [System.Collections.Generic.HashSet[string]]::new([string[]]@($a.fasi), $O)
        $fb = [System.Collections.Generic.HashSet[string]]::new([string[]]@($b.fasi), $O)
        foreach ($x in $fa) { if (-not $fb.Contains($x)) { $d.Add("lavorazione $k, fase solo nel master: '$x'") } }
        foreach ($x in $fb) { if (-not $fa.Contains($x)) { $d.Add("lavorazione $k, fase solo nella tabella: '$x'") } }
    }
    foreach ($k in $tl.Keys) { if (-not $ml.ContainsKey($k)) { $d.Add("lavorazione solo nella tabella: $k") } }
    return , @($d)
}

function Compare-CodificaListe {
    <#
    Master <-> liste SharePoint "Fasi" e "Attivita", da un'esportazione JSON:
      { "fasi": [ { "Title": "...", "InUso": true } ], "attivita": [ { "Fase": "...", "Title": "...", "InUso": true } ] }
    (la scrive chi legge le liste, con la sua identita'). Chiave per chiave, in binario. Le voci della
    lista con InUso falso che il master non ha sono differenze anche loro: si contano, non si nascondono.
    #>
    param([Parameter(Mandatory)] $Fasi, [Parameter(Mandatory)] $Liste)
    $d = [System.Collections.Generic.List[string]]::new()
    $O = $script:Ordinale
    $mf = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Fasi.Dati.fasi)) { $mf[$x.nome] = $x }
    $lf = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Liste.fasi)) { $lf[$x.Title] = $x }
    foreach ($k in $mf.Keys) {
        if (-not $lf.ContainsKey($k)) { $d.Add("fase solo nel master: '$k'"); continue }
        $iu = Get-Campo $lf[$k] 'InUso'
        if ($null -ne $iu -and [bool]$iu -ne [bool]$mf[$k].inUso) { $d.Add("fase '$k': inUso master $($mf[$k].inUso), lista $iu") }
    }
    foreach ($k in $lf.Keys) { if (-not $mf.ContainsKey($k)) { $d.Add("fase solo nella lista: '$k' (InUso $(Get-Campo $lf[$k] 'InUso'))") } }
    $ma = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($fa in @($Fasi.Dati.fasi)) { foreach ($x in @($fa.attivita)) { $ma["$($fa.nome) | $($x.nome)"] = $x } }
    $la = [System.Collections.Generic.Dictionary[string, object]]::new($O)
    foreach ($x in @($Liste.attivita)) { $la["$($x.Fase) | $($x.Title)"] = $x }
    foreach ($k in $ma.Keys) {
        if (-not $la.ContainsKey($k)) { $d.Add("attivita solo nel master: '$k'"); continue }
        $iu = Get-Campo $la[$k] 'InUso'
        if ($null -ne $iu -and [bool]$iu -ne [bool]$ma[$k].inUso) { $d.Add("attivita '$k': inUso master $($ma[$k].inUso), lista $iu") }
    }
    foreach ($k in $la.Keys) { if (-not $ma.ContainsKey($k)) { $d.Add("attivita solo nella lista: '$k'") } }
    return , @($d)
}

Export-ModuleMember -Function Read-MasterCodifica, Test-MasterCodifica, Get-TokenCodifica, New-ConnessioneCodifica,
    Invoke-ProceduraCodifica, Export-TabelleCodifica, Compare-CodificaTabella, Compare-CodificaListe
