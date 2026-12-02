<#
  Envoie la vitrine (dist-showcase\wattson) sur l'hébergement FTP OVH, dans /www/wattson/ (https://hagelste.in/wattson/).

  - Le mot de passe est demandé ici (saisie masquée), gardé en mémoire uniquement : il n'est écrit nulle part.
  - Avant d'écrire, le script regarde l'état du serveur. Si /www/wattson/ contient déjà des fichiers, il les sauvegarde
    en local (tools\backup-wattson-AAAAMMJJ-HHMMSS) et demande confirmation.
  - Un envoi = un fichier à la fois, avec sa destination complète, puis relecture du fichier côté serveur et comparaison octet par octet.
  - FTP simple (OVH refuse TLS), comme pour les autres projets.

  Usage :  powershell -ExecutionPolicy Bypass -File tools\deploy_showcase.ps1
#>
param(
    [string]$Server = $env:WATTSON_FTP_HOST,
    [string]$User = $env:WATTSON_FTP_USER,
    [string]$RemoteDir = "www/wattson",
    [string]$LocalDir = (Join-Path (Split-Path $PSScriptRoot -Parent) "dist-showcase\wattson"),
    [string]$PublicUrl = "https://hagelste.in/wattson/",
    [securestring]$Password,
    [switch]$Yes
)
$ErrorActionPreference = "Stop"

# Server and user are not kept in the repository: pass them, set WATTSON_FTP_HOST / WATTSON_FTP_USER,
# or put them in tools\deploy.local.json ({"server": "...", "user": "..."}, ignored by git).
$local = Join-Path $PSScriptRoot "deploy.local.json"
if (Test-Path $local) { $cfg = Get-Content $local -Raw | ConvertFrom-Json; if (-not $Server) { $Server = $cfg.server }; if (-not $User) { $User = $cfg.user } }
if (-not $Server) { $Server = Read-Host "Serveur FTP" }
if (-not $User) { $User = Read-Host "Utilisateur FTP" }

if (-not (Test-Path $LocalDir)) { throw "Dossier introuvable : $LocalDir (lance d'abord : python tools\build_showcase.py)" }
$files = Get-ChildItem $LocalDir -File
if (-not $files) { throw "Rien à envoyer dans $LocalDir" }
if (-not $Password) { $Password = Read-Host "Mot de passe FTP de $User@$Server" -AsSecureString }
$cred = New-Object System.Net.NetworkCredential($User, $Password)

function New-Ftp([string]$path, [string]$method) {
    $req = [System.Net.FtpWebRequest]::Create("ftp://$Server/$path")
    $req.Credentials = $cred; $req.Method = $method; $req.UseBinary = $true; $req.UsePassive = $true
    $req.EnableSsl = $false; $req.Timeout = 30000; $req.ReadWriteTimeout = 60000; $req.KeepAlive = $false
    return $req
}
function Get-Names([string]$path) {            # $null when the folder does not exist
    try {
        $resp = (New-Ftp $path ([System.Net.WebRequestMethods+Ftp]::ListDirectory)).GetResponse()
        $text = (New-Object System.IO.StreamReader($resp.GetResponseStream())).ReadToEnd(); $resp.Close()
        return @($text -split "\r?\n" | Where-Object { $_ } | ForEach-Object { ($_ -split "/")[-1] })
    } catch [System.Net.WebException] {
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode -eq [System.Net.FtpStatusCode]::ActionNotTakenFileUnavailable) { return $null }
        throw
    }
}
function Get-Bytes([string]$path) {            # re-read what the server holds (SIZE is refused by some servers)
    $resp = (New-Ftp $path ([System.Net.WebRequestMethods+Ftp]::DownloadFile)).GetResponse()
    $ms = New-Object System.IO.MemoryStream; $resp.GetResponseStream().CopyTo($ms); $resp.Close(); return $ms.ToArray()
}

# 1) regarder l'état du serveur avant d'écrire quoi que ce soit
Write-Host "Connexion à $Server..." -ForegroundColor Cyan
$root = Get-Names "www"
if ($null -eq $root) { throw "Le dossier /www est introuvable : ce n'est pas la structure attendue, je n'écris rien." }
Write-Host ("/www contient : " + ($root -join ", "))
if ($root -notcontains "sophears") { Write-Warning "Le dossier 'sophears' n'est pas dans /www : vérifie que c'est bien le bon hébergement." }

$existing = Get-Names $RemoteDir
if ($null -ne $existing -and $existing.Count -gt 0) {
    Write-Host "`n/$RemoteDir existe déjà et contient : $($existing -join ', ')" -ForegroundColor Yellow
    $backup = Join-Path $PSScriptRoot ("backup-wattson-" + (Get-Date -Format "yyyyMMdd-HHmmss")); New-Item -ItemType Directory -Path $backup | Out-Null
    foreach ($n in $existing) {
        try {
            $resp = (New-Ftp "$RemoteDir/$n" ([System.Net.WebRequestMethods+Ftp]::DownloadFile)).GetResponse()
            $fs = [System.IO.File]::Create((Join-Path $backup $n)); $resp.GetResponseStream().CopyTo($fs); $fs.Close(); $resp.Close()
        } catch { Write-Warning "Sauvegarde impossible pour $n ($($_.Exception.Message)) : probablement un sous-dossier." }
    }
    Write-Host "Copie de sauvegarde : $backup" -ForegroundColor Green
    if (-not $Yes -and (Read-Host "Remplacer ces fichiers par la vitrine ? (o/N)") -notmatch "^[oOyY]") { Write-Host "Abandon, rien n'a été modifié."; return }
} elseif ($null -eq $existing) {
    Write-Host "/$RemoteDir n'existe pas encore : je le crée."
    $resp = (New-Ftp $RemoteDir ([System.Net.WebRequestMethods+Ftp]::MakeDirectory)).GetResponse(); $resp.Close()
}

# 2) un fichier à la fois, destination complète, relecture et comparaison
$bad = @()
foreach ($f in $files) {
    $dest = "$RemoteDir/$($f.Name)"; $bytes = [System.IO.File]::ReadAllBytes($f.FullName)
    try {
        $req = New-Ftp $dest ([System.Net.WebRequestMethods+Ftp]::UploadFile); $req.ContentLength = $bytes.Length
        $s = $req.GetRequestStream(); $s.Write($bytes, 0, $bytes.Length); $s.Close(); $req.GetResponse().Close()
        $back = Get-Bytes $dest
        if ($back.Length -eq $bytes.Length -and [System.Linq.Enumerable]::SequenceEqual([byte[]]$back, [byte[]]$bytes)) { Write-Host ("  OK   {0,-14} {1,8:N0} octets (relu et identique)" -f $f.Name, $bytes.Length) -ForegroundColor Green }
        else { Write-Host ("  CONTENU DIFFÉRENT {0}: local {1} octets, serveur {2}" -f $f.Name, $bytes.Length, $back.Length) -ForegroundColor Red; $bad += $f.Name }
    } catch { Write-Host "  ÉCHEC $($f.Name) : $($_.Exception.Message)" -ForegroundColor Red; $bad += $f.Name }
}

# 3) vérification publique
if ($bad.Count -gt 0) { Write-Host "`nFichiers à renvoyer : $($bad -join ', ')" -ForegroundColor Red; exit 1 }
Write-Host "`nVérification de $PublicUrl ..." -ForegroundColor Cyan
try {
    $r = Invoke-WebRequest "${PublicUrl}?x=$(Get-Random)" -UseBasicParsing -TimeoutSec 20
    $ok = $r.StatusCode -eq 200 -and $r.Content -match "version vitrine"
    Write-Host ("HTTP {0} - page vitrine {1}" -f $r.StatusCode, $(if ($ok) { "reconnue" } else { "NON reconnue" })) -ForegroundColor $(if ($ok) { "Green" } else { "Yellow" })
} catch { Write-Host "Impossible de joindre $PublicUrl pour l'instant : $($_.Exception.Message)" -ForegroundColor Yellow }
Write-Host "`nTerminé : $PublicUrl" -ForegroundColor Green
