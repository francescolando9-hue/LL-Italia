#Requires -Version 7.0
<#
    Collaudo della copia iniziale delle segnalazioni e del ritorno indietro: SegnalazioniPassaggio.psm1
    e lo SQL veri, su un'istanza LocalDB di questo PC e una lista finta in memoria. Solo dati inventati,
    con la forma e i numeri della previsione (sezioni D e F). Crea il suo database, lo prova e lo toglie.

      pwsh -NoProfile -File funzioni\strumenti\CollaudoSegnalazioniPassaggio.ps1 [-Guasto 3|6]

    -Guasto rompe apposta una copia del modulo: 3 = ora italiana trattata sempre come "meno un'ora";
    6 = l'impronta delle foto copiate non si confronta. Un collaudo che non diventa rosso non prova niente.
#>
param([ValidateSet('', '3', '6')][string] $Guasto = '')
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$istanza = '(localdb)\SegnalazioniCollaudo'; $nomeDb = 'CollaudoPassaggio'
$lavoro = Join-Path ([System.IO.Path]::GetTempPath()) ('CollaudoPassaggio' + (Get-Date -Format 'yyyyMMddHHmmss'))
$null = New-Item -ItemType Directory -Path $lavoro

$testoModulo = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'SegnalazioniPassaggio.psm1'))
$rotture = @{
    '3' = @('[System.TimeZoneInfo]::ConvertTimeToUtc($locale, $script:Fuso)', '[datetime]::SpecifyKind($locale.AddHours(-1), ''Utc'')')
    '6' = @('$x.Vera -ceq $a[''Impronta''] -and $x.Impronta -ceq $a[''Impronta'']', '$true')
}
if ($Guasto) {
    if (-not $testoModulo.Contains($rotture[$Guasto][0])) { throw "guasto $Guasto non applicabile" }
    $testoModulo = $testoModulo.Replace($rotture[$Guasto][0], $rotture[$Guasto][1])
}
$modulo = Join-Path $lavoro 'SegnalazioniPassaggio.psm1'
[System.IO.File]::WriteAllText($modulo, $testoModulo)
Import-Module $modulo -Force

$script:verdi = 0; $script:rossi = 0
function Test-Caso([string] $Nome, [bool] $Vero, [string] $Dettaglio = '') {
    if ($Vero) { $script:verdi++ } else { $script:rossi++ }
    Write-Host ('{0} {1}{2}' -f $(if ($Vero) { 'VERDE' } else { 'ROSSO' }), $Nome, $(if ($Dettaglio) { " - $Dettaglio" } else { '' }))
}
function Get-Codice([string] $Seme) {
    $h = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData([System.Text.Encoding]::UTF8.GetBytes($Seme))).ToLowerInvariant()
    '{0}-{1}-{2}-{3}-{4}' -f $h.Substring(0, 8), $h.Substring(8, 4), $h.Substring(12, 4), $h.Substring(16, 4), $h.Substring(20, 12)
}

# --- La lista finta: valori come li da' PnP (date in UTC, testi vuoti a $null) ---------------------
function New-ListaFinta {
    $l = @{ segnalazioni = [System.Collections.Generic.List[hashtable]]::new(); interventi = [System.Collections.Generic.List[hashtable]]::new()
        task = [System.Collections.Generic.List[hashtable]]::new(); allegati = @{}; scritture = 0; guastoDopo = -1 }
    $utc = { param([datetime] $Locale, [int] $Ore) [datetime]::SpecifyKind($Locale.AddHours(-$Ore), 'Utc') }
    # Le aperture, in ora italiana; il fuso (1 o 2) e' scritto a mano: non viene dalla funzione da provare.
    $aperture = @(
        @('2026-10-20 08:15:10', 2), @('2026-10-22 11:40:05', 2), @('2026-10-23 16:02:59', 2), @('2026-10-24 17:20:00', 2), @('2026-10-25 02:30:00', 1),
        @('2026-10-26 07:55:12', 1), @('2026-11-20 14:05:33', 1), @('2026-11-24 09:31:47', 1), @('2026-12-01 10:00:00', 1), @('2026-12-09 23:59:59', 1),
        @('2027-01-07 00:00:01', 1), @('2027-03-26 12:12:12', 1), @('2027-03-29 08:08:08', 2), @('2027-04-15 18:45:30', 2))
    $passi = [System.Collections.Generic.List[hashtable]]::new()
    for ($k = 1; $k -le 14; $k++) {
        $quando = [datetime]::ParseExact($aperture[$k - 1][0], 'yyyy-MM-dd HH:mm:ss', [cultureinfo]::InvariantCulture); $ore = $aperture[$k - 1][1]
        $passi.Add(@{ K = $k; Azione = 'apertura'; Quando = $quando; Ore = $ore; Codice = Get-Codice "apertura $k" })
        # Minuti dopo l'apertura, per non cambiare fuso; la 5 sta tutta nel giorno del cambio, dopo le tre.
        $scarto = if ($k -eq 5) { 60 } else { 5 }
        $altri = @('passaggio') + $(if ($k -le 6) { 'passaggio', 'chiusura' }) + $(if ($k -in 5, 6) { 'riapertura' })
        $j = 0
        foreach ($a in $altri) { $j++; $passi.Add(@{ K = $k; Azione = $a; Quando = $quando.AddMinutes($scarto + $j); Ore = $ore; Codice = Get-Codice "$a $k $j" }) }
    }
    $foto = 0
    while ($foto -lt 49) {
        $k = ($foto % 13) + 1; $foto++
        $apre = @($passi | Where-Object { $_.K -eq $k -and $_.Azione -eq 'apertura' })[0]
        $scarto = if ($k -eq 5) { 90 } else { 20 }
        $passi.Add(@{ K = $k; Azione = 'foto'; Quando = $apre.Quando.AddMinutes($scarto + $foto); Ore = $apre.Ore; Codice = Get-Codice "foto $foto"; Passo = $apre.Codice })
    }
    $n = 0
    foreach ($p in @($passi | Sort-Object { $_.Quando.AddHours(-$_.Ore) })) {
        $n++; $p.ID = $n
        $dentro = $p.Azione -eq 'passaggio' -and $p.K -eq 2 -and @($l.interventi | Where-Object { $_.IdSegnalazione -eq (Get-Codice 'segnalazione 2') -and $_.Azione -eq 'passaggio' }).Count -eq 0
        $l.interventi.Add(@{ ID = $n; IdSegnalazione = Get-Codice "segnalazione $($p.K)"; IdClient = $p.Codice; Azione = $p.Azione; Title = $p.Azione; Operatore = 'Persona Uno'
            PassaA = $(if ($p.Azione -eq 'passaggio') { 'Persona Due' } else { $null }); Testo = $(if ($p.Azione -eq 'foto') { $p.Passo } elseif ($p.Azione -eq 'chiusura') { $null } else { "testo inventato $n`ncon l'accento: perch$([char]0xE9)" })
            DataIntervento = $p.Quando.ToString('yyyyMMddHHmmss'); NumeroFoto = $(if ($p.Azione -eq 'foto') { 1.0 } elseif ($dentro) { 3.0 } else { $null })
            IdDispositivo = 'dispositivo-1'; VersioneApp = '0.75.0'; Created = (& $utc $p.Quando $p.Ore).AddSeconds(4) })
        if ($p.Azione -eq 'foto') { $l.allegati["$($p.K)|$($p.Codice).jpg"] = [byte[]](0xFF, 0xD8, 0xFF) + [System.Text.Encoding]::UTF8.GetBytes("foto $n") }
        if ($dentro) { foreach ($q in 1..3) { $l.allegati["2|$($p.Codice.Substring(0, 8))-$q.jpg"] = [byte[]](0xFF, 0xD8, 0xFF) + [System.Text.Encoding]::UTF8.GetBytes("dentro $q") } }
    }
    $l.allegati['3|FotoMessaAMano.jpg'] = [byte[]](0xFF, 0xD8, 0xFF, 1, 2, 3)
    $legami = @{ 1 = 2; 2 = 2; 3 = 1; 4 = 1; 5 = 1; 6 = 1; 7 = 1; 8 = 1; 9 = 1; 10 = 1; 13 = 1 }
    for ($k = 1; $k -le 14; $k++) {
        $id = Get-Codice "segnalazione $k"
        $sue = @($passi | Where-Object { $_.K -eq $k -and $_.Azione -ne 'foto' } | Sort-Object { $_.ID }); $prima = $sue[0]; $ultima = $sue[-1]
        $chiusa = $k -le 4
        $rif = @()
        if ($legami.ContainsKey($k)) { foreach ($q in 1..$legami[$k]) {
            $rif += 100 + $l.task.Count
            $l.task.Add(@{ ID = 100 + $l.task.Count; IdTask = ('Segnalazione{0}{1}-{2:00}' -f $id.Replace('-', '').Substring(0, 8), $prima.Quando.ToString('yyyyMMddHHmm'), $q) })
        } }
        $l.segnalazioni.Add(@{ ID = $k; IdSegnalazione = $id; IdClient = $ultima.Codice; Title = "Titolo $k"; Titolo = "Titolo $k"; Commessa = $(if ($k -eq 14) { 'ZZZ' } else { 'AAA' }); Ambito = 'Alloggio'; Piano = 'P1'
            Unita = '1A'; ParteComune = $null; Testo = "testo inventato $k"; ApertaDa = 'Persona Uno'; ApertaIl = $prima.Quando.ToString('yyyyMMddHHmmss'); Stato = $(if ($chiusa) { 'Chiusa' } else { 'Aperta' })
            ToccaA = $(if ($chiusa) { $null } else { 'Persona Due' }); UltimoIntervento = $ultima.Quando.ToString('yyyyMMddHHmmss'); UltimoOperatore = 'Persona Uno'; UltimaNota = $null
            ChiusaDa = $(if ($chiusa) { 'Persona Uno' } else { $null }); ChiusaIl = $(if ($chiusa) { $ultima.Quando.ToString('yyyyMMddHHmmss') } else { $null })
            NumeroFoto = [double]@($l.allegati.Keys | Where-Object { $_.StartsWith("$k|") -and $_ -notlike '*AMano*' }).Count
            DataPrevista = $(if ($k -eq 13) { [datetime]::new(2027, 4, 1, 22, 0, 0, [System.DateTimeKind]::Utc) } elseif ($k -eq 9) { [datetime]::new(2026, 12, 13, 23, 0, 0, [System.DateTimeKind]::Utc) } else { $null })
            StatoCodifica = 'Nuova'; FotoArchiviate = $(if ($k % 2) { [double]@($l.allegati.Keys | Where-Object { $_.StartsWith("$k|") -and $_ -notlike '*AMano*' }).Count } else { $null }); CartellaFoto = $null
            TaskRif = $rif; Created = (& $utc $prima.Quando $prima.Ore).AddSeconds(3); Modified = (& $utc $ultima.Quando $ultima.Ore).AddMinutes(1); NotaRevisione = $null })
    }
    return $l
}
function New-AccessoFinto($Lista) {
    $scrivi = { param($a) if ($a.Lista.guastoDopo -eq 0) { throw 'guasto finto: la rete e'' caduta' }; $a.Lista.guastoDopo--; $a.Lista.scritture++ }
    return @{
        Lista = $Lista; Segna = $scrivi
        Campi = { param($a, [string] $Quale)
            $nomi = if ($Quale -eq 'segnalazioni') { @($a.Lista.segnalazioni[0].Keys) } elseif ($Quale -eq 'interventi') { @($a.Lista.interventi[0].Keys) } else { 'ID', 'IdTask' }
            foreach ($n in $nomi) { [pscustomobject]@{ Nome = $n; DelGruppo = $n -notin 'ID', 'Title', 'Created', 'Modified' } } }
        Leggi = { param($a, [string] $Quale, [string[]] $Nomi) foreach ($r in $a.Lista[$Quale].ToArray()) { $o = @{}; foreach ($n in $Nomi) { $o[$n] = $r[$n] }; $o } }
        Allegati = { param($a, [int] $Id) foreach ($k in @($a.Lista.allegati.Keys | Sort-Object)) { if ($k.StartsWith("$Id|")) { [pscustomobject]@{ Nome = $k.Split('|')[1]; Url = $k } } } }
        Scarica = { param($a, $Allegato, [string] $Percorso) [System.IO.File]::WriteAllBytes($Percorso, $a.Lista.allegati[$Allegato.Url]) }
        Aggiungi = { param($a, [string] $Quale, [hashtable] $Valori)
            & $a.Segna $a
            $id = 1 + ($a.Lista[$Quale] | ForEach-Object { $_.ID } | Measure-Object -Maximum).Maximum
            $r = @{}; foreach ($k in $a.Lista[$Quale][0].Keys) { $r[$k] = $null }
            $r.ID = [int]$id; $r.Created = [datetime]::UtcNow
            foreach ($k in $Valori.Keys) { if (-not $r.ContainsKey($k)) { throw "colonna sconosciuta $k" }; $r[$k] = & $a.Come $k $Valori[$k] }
            $a.Lista[$Quale].Add($r); $r.ID }
        Aggiorna = { param($a, [string] $Quale, [int] $Id, [hashtable] $Valori)
            & $a.Segna $a
            $r = @($a.Lista[$Quale] | Where-Object { $_.ID -eq $Id })[0]
            foreach ($k in $Valori.Keys) { if (-not $r.ContainsKey($k)) { throw "colonna sconosciuta $k" }; $r[$k] = & $a.Come $k $Valori[$k] } }
        Allega = { param($a, [int] $Id, [string] $Nome, [string] $Percorso)
            & $a.Segna $a
            if ($a.Lista.allegati.ContainsKey("$Id|$Nome")) { throw 'allegato che c''e'' gia''' }; $a.Lista.allegati["$Id|$Nome"] = [System.IO.File]::ReadAllBytes($Percorso) }
        # Come fa SharePoint: vuoto = niente; il giorno torna come mezzanotte italiana; l'a capo cambia segno.
        Come = { param($k, $v) if ('' -eq "$v") { return $null }
            if ($k -eq 'DataPrevista') { $g = $v.Date; return [datetime]::SpecifyKind($g.AddHours($(if ($g -ge [datetime]'2027-03-28') { -2 } else { -1 })), 'Utc') }
            if ($k -in 'Testo', 'UltimaNota') { return "$v" -replace "`r?`n", "`r`n" }
            return $v }
    }
}

# --- Il database -----------------------------------------------------------------------------------
$master = New-ConnessionePassaggio -Server $istanza -Database master
$togli = "IF DB_ID('$nomeDb') IS NOT NULL BEGIN ALTER DATABASE $nomeDb SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE $nomeDb; END"
$null = Invoke-ComandoPassaggio $master $null $togli
$null = Invoke-ComandoPassaggio $master $null "CREATE DATABASE $nomeDb"
$db = $null
try {
    $db = New-ConnessionePassaggio -Server $istanza -Database $nomeDb
    $null = Invoke-ComandoPassaggio $db $null "EXEC('CREATE SCHEMA gruppo'); CREATE TABLE gruppo.Commesse (Codice nvarchar(20) NOT NULL PRIMARY KEY, AltroNomeDi nvarchar(20) NULL); INSERT INTO gruppo.Commesse VALUES (N'AAA', NULL)"
    foreach ($pezzo in [regex]::Split([System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'SegnalazioniDatabase.sql')), '(?im)^\s*GO\s*$')) {
        if (@($pezzo -split "`n" | Where-Object { $_.Trim() -and -not $_.Trim().StartsWith('--') }).Count) { $null = Invoke-ComandoPassaggio $db $null $pezzo }
    }
    function Get-Conta { @(foreach ($t in 'Segnalazioni', 'Interventi', 'Foto', 'Codifica') { @(Read-RighePassaggio $db $null "SELECT COUNT(*) AS N FROM segnalazioni.$t")[0].N }) -join ' ' }

    $lista = New-ListaFinta; $accesso = New-AccessoFinto $lista
    $passi = $lista.interventi | Group-Object { $_.Azione } -AsHashTable -AsString
    Test-Caso 'i dati inventati hanno la forma prevista' ($lista.segnalazioni.Count -eq 14 -and $lista.interventi.Count -eq 91 -and $lista.allegati.Count -eq 53 -and $passi.apertura.Count -eq 14 -and
        $passi.passaggio.Count -eq 20 -and $passi.chiusura.Count -eq 6 -and $passi.riapertura.Count -eq 2 -and $passi.foto.Count -eq 49 -and $lista.task.Count -eq 13) "$($lista.segnalazioni.Count), $($lista.interventi.Count), $($lista.allegati.Count), $($lista.task.Count) legami"

    $cartella = Join-Path $lavoro 'lista'
    $esp = Export-ListaSegnalazioni -Accesso $accesso -Cartella $cartella
    Test-Caso 'esportazione: 14, 91, 53, 13 legami, 0 scritture sulla lista' ($esp.Segnalazioni -eq 14 -and $esp.Interventi -eq 91 -and $esp.Allegati -eq 53 -and $esp.Legami -eq 13 -and $lista.scritture -eq 0 -and $esp.ColonneNonPreviste -eq '')

    # D1
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db
    Test-Caso 'D1 prova a secco: i numeri, 0 righe scritte' ($r.Riuscita -and -not $r.Scritto -and $r.Numeri.Segnalazioni -eq 14 -and $r.Numeri.Interventi -eq 91 -and $r.Numeri.CodiciDistinti -eq 91 -and $r.Numeri.Nuove -eq 158 -and (Get-Conta) -eq '0 0 0 0') "$(($r.Numeri.GetEnumerator() | ForEach-Object { "$($_.Name) $($_.Value)" }) -join '; ')"

    # D4: un difetto alla volta, su una lista per volta.
    $difetti = [ordered]@{
        'codice d''invio doppio'   = { param($l) $l.interventi[40].IdClient = $l.interventi[7].IdClient.ToUpperInvariant() }
        'codice d''invio vuoto'    = { param($l) $l.interventi[40].IdClient = $null }
        'data illeggibile'         = { param($l) $l.interventi[40].DataIntervento = '2026121' }
        'ora inesistente'          = { param($l) $l.interventi[40].DataIntervento = '20270328023000' }
        'allegato mancante'        = $null
        'allegato cambiato'        = $null
        'azione fuori elenco'      = { param($l) $l.interventi[40].Azione = 'modifica' }
        'segnalazione doppia'      = { param($l) $l.segnalazioni[3].IdSegnalazione = $l.segnalazioni[2].IdSegnalazione }
        'numero oltre 10000'       = { param($l) $l.segnalazioni[13].ID = 10001 }
    }
    $k = 0
    foreach ($nome in $difetti.Keys) {
        $k++; $l = New-ListaFinta; if ($difetti[$nome]) { & $difetti[$nome] $l }
        $c = Join-Path $lavoro "difetto$k"; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
        if ($nome -like 'allegato*') {
            $f = Join-Path $c 'Allegati.json'
            if ($nome -eq 'allegato mancante') { [System.IO.File]::WriteAllText($f, [System.IO.File]::ReadAllText($f).Replace('Allegato0005.jpg', 'Allegato9999.jpg')) }
            else { [System.IO.File]::AppendAllText((Join-Path $c 'Allegati' 'Allegato0005.jpg'), 'x') }
        }
        $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db -Scrivi
        Test-Caso "D4 $($nome): arresto, 0 righe" (-not $r.Riuscita -and -not $r.Scritto -and $r.Arresti.Count -ge 1 -and (Get-Conta) -eq '0 0 0 0') $r.Arresti[0]
    }

    # D5: una riga nata nel database prima della copia.
    $null = Invoke-ComandoPassaggio $db $null "INSERT INTO segnalazioni.Segnalazioni (IdSegnalazione, Commessa, ApertaIl, Stato) VALUES (N'nata-qui', N'AAA', SYSUTCDATETIME(), N'Aperta')"
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D5 righe nate nel database: arresto, niente toccato' (-not $r.Riuscita -and (Get-Conta) -eq '1 0 0 0') $r.Arresti[0]
    $null = Invoke-ComandoPassaggio $db $null "DELETE FROM segnalazioni.Segnalazioni"

    # La foto guastata in viaggio: un trigger la cambia mentre entra. La copia se ne deve accorgere.
    $null = Invoke-ComandoPassaggio $db $null "CREATE TRIGGER segnalazioni.GuastoFinto ON segnalazioni.Foto AFTER INSERT AS UPDATE f SET Contenuto = 0x00 FROM segnalazioni.Foto f JOIN inserted i ON i.ID = f.ID WHERE f.RigaSegnalazione = 3"
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D2 foto cambiata in viaggio: la copia se ne accorge e non conferma niente' (-not $r.Riuscita -and (Get-Conta) -eq '0 0 0 0') "$($r.Arresti.Count) arresti"
    $null = Invoke-ComandoPassaggio $db $null 'DROP TRIGGER segnalazioni.GuastoFinto'
    if ((Get-Conta) -ne '0 0 0 0') { throw 'il guasto e'' entrato nel database: il resto del collaudo non ha senso' }

    # D2
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    $n = $r.Numeri
    Test-Caso 'D2 copia: 14, 91, 91 codici, 53 foto con la stessa impronta, 0 in Codifica' ($r.Riuscita -and $r.Scritto -and (Get-Conta) -eq '14 91 53 0' -and $n.CodiciDistinti -eq 91 -and $n.FotoStessaImpronta -eq 53) (Get-Conta)
    if (-not $r.Riuscita) { $r.Arresti | Select-Object -First 3 | ForEach-Object { Write-Host "    $_" }; throw 'copia non riuscita: il resto non ha senso' }
    Test-Caso 'D2 date uguali, 1 nell''ora doppia, 13 legami su 11, codici dei task 14 su 14' ($n.OraDoppia -eq 1 -and $n.Legami -eq 13 -and $n.SegnalazioniConLegami -eq 11 -and $n.CodiciTaskUguali -eq 14) "$($n.Date) date"
    $ore = @(Read-RighePassaggio $db $null "SELECT ID, ApertaIl, DataPrevista, CommessaDaSistemare FROM segnalazioni.Segnalazioni")
    $utc = @{}; foreach ($o in $ore) { $utc[$o.ID] = $o.ApertaIl.ToString('yyyy-MM-dd HH:mm:ss', [cultureinfo]::InvariantCulture) }
    Test-Caso 'D2 gli istanti veri in UTC, estate e inverno' ($utc[1] -eq '2026-10-20 06:15:10' -and $utc[5] -eq '2026-10-25 01:30:00' -and $utc[9] -eq '2026-12-01 09:00:00' -and $utc[13] -eq '2027-03-29 06:08:08') "$($utc[1]); $($utc[5]); $($utc[9]); $($utc[13])"
    Test-Caso 'D2 data prevista: il giorno giusto; commessa fuori elenco segnata' (@($ore | Where-Object { $_.ID -eq 13 })[0].DataPrevista -eq [datetime]'2027-04-02' -and @($ore | Where-Object { $_.ID -eq 9 })[0].DataPrevista -eq [datetime]'2026-12-14' -and @($ore | Where-Object { $_.CommessaDaSistemare }).Count -eq 1)
    $senza = @(Read-RighePassaggio $db $null "SELECT f.NomeFile, i.Azione FROM segnalazioni.Foto f LEFT JOIN segnalazioni.Interventi i ON i.IdClient = f.IdPasso WHERE i.Azione IS NULL OR i.Azione = N'foto'")
    Test-Caso 'D2 ogni foto sa il suo passo; quella messa a mano no' ($senza.Count -eq 1 -and $senza[0].NomeFile -eq 'FotoMessaAMano.jpg') "$($senza.Count) senza passo"

    # D3
    $r = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D3 rilanciata uguale: 0 nuove, 0 cambiate' ($r.Riuscita -and $r.Numeri.Nuove -eq 0 -and $r.Numeri.Cambiate -eq 0 -and (Get-Conta) -eq '14 91 53 0')
    $l = New-ListaFinta; $l.segnalazioni[8].ToccaA = 'Persona Uno'
    $c = Join-Path $lavoro 'cambiata'; $null = Export-ListaSegnalazioni -Accesso (New-AccessoFinto $l) -Cartella $c
    $r = Copy-CartellaNelDatabase -Cartella $c -Conn $db -Scrivi
    $r2 = Copy-CartellaNelDatabase -Cartella $cartella -Conn $db -Scrivi
    Test-Caso 'D3 una segnalazione cambiata nella lista: 1 cambiata; e si torna indietro' ($r.Riuscita -and $r.Numeri.Cambiate -eq 1 -and $r2.Riuscita -and $r2.Numeri.Cambiate -eq 1)
    & pwsh -NoProfile -File (Join-Path $PSScriptRoot 'SegnalazioniPassaggio.ps1') -Passo CopiaNelDatabase -Cartella $cartella -Server $istanza -Database $nomeDb | Out-Null
    $secco = $LASTEXITCODE
    & pwsh -NoProfile -File (Join-Path $PSScriptRoot 'SegnalazioniPassaggio.ps1') -Passo CopiaNelDatabase -Cartella $cartella -Server $istanza -Database $nomeDb -Scrivi | Out-Null
    Test-Caso 'lo script: a secco esce con 0, scrivere senza -Conferma con 2' ($secco -eq 0 -and $LASTEXITCODE -eq 2) "$secco $LASTEXITCODE"

    # D6 e le righe nuove, con le procedure vere.
    $passo = {
        param([string] $Codice, [string] $Segnalazione, [string] $Azione, [string] $Quando, [string] $Commessa = 'AAA')
        @(Read-RighePassaggio $db $null "EXEC segnalazioni.RegistraPasso @IdClient = @C, @IdSegnalazione = @S, @Azione = @A, @Operatore = N'Persona Uno', @PassaA = N'Persona Due', @Testo = N'nato qui', @DataIntervento = @Q, @DataPrevista = '2027-04-20', @Title = N't', @Titolo = N't', @Commessa = @M, @Ambito = N'Alloggio', @Piano = N'P1', @Unita = N'1A', @ParteComune = N''" @{ C = $Codice; S = $Segnalazione; A = $Azione; Q = [datetime]::Parse($Quando, [cultureinfo]::InvariantCulture); M = $Commessa })[0]
    }
    $vecchio = @($lista.interventi | Where-Object { $_.Azione -eq 'chiusura' })[0]
    $r = & $passo $vecchio.IdClient $vecchio.IdSegnalazione 'chiusura' '2027-04-16 08:00:00'
    Test-Caso 'D6 un passo vecchio rimandato: gia_presente, 91 righe' ($r.Esito -eq 'gia_presente' -and (Get-Conta) -eq '14 91 53 0') $r.Esito

    # F1
    $nuova = Get-Codice 'nuova'; $apre = Get-Codice 'apre nuova'
    $null = & $passo $apre $nuova 'apertura' '2027-04-16 08:00:00'
    foreach ($q in 1, 2) {
        $cod = Get-Codice "foto nuova $q"
        $null = Read-RighePassaggio $db $null "EXEC segnalazioni.RegistraFoto @IdClient = @C, @IdSegnalazione = @S, @IdPasso = @P, @Operatore = N'Persona Uno', @DataIntervento = '2027-04-16T08:01:00', @NomeFile = @N, @Contenuto = @B" @{ C = $cod; S = $nuova; P = $apre; N = "$cod.jpg"; B = [byte[]](0xFF, 0xD8, 0xFF, $q) }
    }
    $null = & $passo (Get-Codice 'passaggio dopo') (Get-Codice 'segnalazione 8') 'passaggio' '2027-04-16 09:00:00'
    $null = & $passo (Get-Codice 'chiusura dopo') (Get-Codice 'segnalazione 9') 'chiusura' '2027-04-16 10:00:00'
    $ritorno = Join-Path $lavoro 'ritorno'
    $esp = Export-DatabaseSegnalazioni -Conn $db -Cartella $ritorno
    Test-Caso 'F1 dal database escono 3 segnalazioni (1 nuova), 5 righe di storia, 2 foto' ($esp.Segnalazioni -eq 3 -and $esp.SegnalazioniNuove -eq 1 -and $esp.Interventi -eq 5 -and $esp.Allegati -eq 2) "$($esp.Segnalazioni) $($esp.SegnalazioniNuove) $($esp.Interventi) $($esp.Allegati)"
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno
    Test-Caso 'F1 prova a secco: dice cosa farebbe, 0 scritture' ($r.Riuscita -and -not $r.Scritto -and $lista.scritture -eq 0 -and $r.Numeri.RigheStoriaAggiunte -eq 5)
    # La rete cade a meta': si rilancia, e finisce il lavoro senza doppioni.
    $lista.guastoDopo = 4; $caduto = $false
    try { $null = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi } catch { $caduto = $true }
    $lista.guastoDopo = -1
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    Test-Caso 'F1 caduto a meta'' e rilanciato: 15 segnalazioni, 96 righe di storia, 55 allegati' ($caduto -and $r.Riuscita -and $lista.segnalazioni.Count -eq 15 -and $lista.interventi.Count -eq 96 -and $lista.allegati.Count -eq 55) "$($lista.segnalazioni.Count) $($lista.interventi.Count) $($lista.allegati.Count); $($r.Arresti -join '; ')"
    $chiusa = $lista.segnalazioni[8]; $agg = $lista.segnalazioni[14]
    Test-Caso 'F1 i codici di prima, le ore in ora italiana, lo stato giusto' (@($lista.interventi | ForEach-Object { $_.IdClient } | Sort-Object -Unique).Count -eq 96 -and $agg.IdSegnalazione -eq $nuova -and $agg.ApertaIl -eq '20270416100000' -and $agg.NumeroFoto -eq 2 -and
        $chiusa.Stato -eq 'Chiusa' -and $chiusa.ChiusaIl -eq '20270416120000' -and $null -eq $chiusa.ToccaA -and $null -eq $chiusa.DataPrevista) "n. $($agg.ID), $($agg.ApertaIl), $($chiusa.ChiusaIl)"
    # F2
    $prima = $lista.scritture
    $r = Restore-CartellaNellaLista -Accesso $accesso -Cartella $ritorno -Scrivi
    Test-Caso 'F2 rilanciato: 0 scritture' ($r.Riuscita -and $lista.scritture -eq $prima)
}
catch { Test-Caso 'il collaudo arriva in fondo' $false "$($_.Exception.Message) (riga $($_.InvocationInfo.ScriptLineNumber))" }
finally {
    if ($db) { $db.Dispose() }
    $null = Invoke-ComandoPassaggio $master $null $togli
    $master.Dispose()
}
Write-Host "`n$($script:verdi) verdi, $($script:rossi) rossi$(if ($Guasto) { " (guasto $Guasto)" }). Cartella di lavoro: $lavoro"
exit [int]($script:rossi -gt 0)
