# Build a clean Chrome Web Store package for 花蓮縣公文自動填入小幫手.
# Leaves d:\Antigravity\hualien-Od-helper\extension\ untouched (pilot build stays intact).
param(
  [string]$Version = ''
)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$extSrc = Join-Path $root 'extension'
$outDir = Join-Path $root 'release'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }

$baseManifest = Get-Content (Join-Path $extSrc 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if (-not $Version) { $Version = [string]$baseManifest.version }

$stage = Join-Path $env:TEMP ("hualien-od-store-stage-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $stage -Force | Out-Null

try {
  Copy-Item -Path (Join-Path $extSrc '*') -Destination $stage -Recurse -Force

  # Remove non-store / single-school / unused files
  $removeList = @(
    'nss.js',
    'flps-intake.js',
    'native\flps-agent.cjs',
    'native\install-ai.cmd',
    'native\remove-ai.cmd'
  )
  foreach ($rel in $removeList) {
    $p = Join-Path $stage $rel
    if (Test-Path $p) { Remove-Item $p -Force }
  }

  # Build clean store manifest.json (county-wide *.hlc.edu.tw, no single-school domains, no flps-intake.js)
  $storeManifest = [ordered]@{
    manifest_version = 3
    name = '花蓮縣公文自動填入小幫手'
    short_name = '花蓮公文小幫手'
    version = $Version
    description = '協助花蓮縣國中小簡化公文簽辦、存檔命名、無障礙校網公告（XOOPS TadNews）、處務公告轉草稿與本機 Email 轉寄。全程本機執行，不接外部 AI，不讀取自然人憑證 PIN 碼。'
    permissions = @('storage', 'downloads', 'nativeMessaging')
    host_permissions = @(
      'https://*.hlc.edu.tw/*',
      'https://odis.hl.gov.tw/*',
      'https://edms.hl.gov.tw/*',
      'https://news.hlc.edu.tw/*'
    )
    background = [ordered]@{ service_worker = 'background.js' }
    options_ui = [ordered]@{ page = 'options.html'; open_in_tab = $true }
    action = [ordered]@{
      default_title = '花蓮縣公文自動填入小幫手：我的設定'
      default_icon = [ordered]@{ '16' = 'icons/icon16.png'; '48' = 'icons/icon48.png' }
    }
    icons = [ordered]@{
      '16' = 'icons/icon16.png'
      '48' = 'icons/icon48.png'
      '128' = 'icons/icon128.png'
    }
    content_scripts = @(
      [ordered]@{
        matches = @('https://*.hlc.edu.tw/modules/tadnews/post.php*')
        js = @('vendor/pdf.min.js', 'vendor/pdf.worker.min.js', 'parser.js', 'edition.js', 'diag.js', 'panel.js')
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://*.hlc.edu.tw/modules/tadnews/post.php*')
        js = @('bridge-main.js')
        world = 'MAIN'
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://*.hlc.edu.tw/modules/tadnews/*')
        js = @('school-news-fab.js')
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://odis.hl.gov.tw/*')
        js = @('edition.js', 'diag.js', 'sign-templates.js', 'sensitive-review.js', 'odis.js')
        all_frames = $true
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://edms.hl.gov.tw/DocEditorHome*')
        js = @('edition.js', 'diag.js', 'sign-templates.js', 'sensitive-review.js', 'local-ai.js', 'edms.js')
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://edms.hl.gov.tw/DocEditorHome*')
        js = @('edms-main.js')
        world = 'MAIN'
        run_at = 'document_idle'
      },
      [ordered]@{
        matches = @('https://news.hlc.edu.tw/*')
        js = @('hlc-news.js')
        run_at = 'document_idle'
      }
    )
  }

  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  [System.IO.File]::WriteAllText((Join-Path $stage 'manifest.json'), ($storeManifest | ConvertTo-Json -Depth 10), $utf8NoBom)

  # Safety audit inside staged folder
  $checkFiles = Get-ChildItem $stage -Recurse -File -Include '*.js','*.html','*.json','*.ps1'
  $badHits = $checkFiles | Select-String -Pattern 'flps-funding\.hcs1210\.chatgpt\.site|mgngigfchifffeiajgekeeadcoglcfbe|tycg\.gov\.tw|tyc\.edu\.tw|\bsmes\b|llps\.hlc\.edu\.tw|flps\.hlc\.edu\.tw|豐裡|送到校務站|flps-intake|flps-agent'
  if ($badHits) {
    Write-Output 'ERROR: forbidden single-school or residual references found in store stage:'
    $badHits | ForEach-Object { Write-Output "  $($_.Filename):$($_.LineNumber): $($_.Line.Trim())" }
    exit 1
  }
  if ($storeManifest.permissions -contains 'debugger') {
    Write-Output 'ERROR: debugger permission must NOT exist in store manifest!'
    exit 1
  }

  $zipPath = Join-Path $outDir "hualien-Od-helper-STORE-v$Version.zip"
  if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
  Compress-Archive -Path "$stage\*" -DestinationPath $zipPath -CompressionLevel Optimal

  $item = Get-Item $zipPath
  Write-Output "=== STORE PACKAGE READY ==="
  Write-Output "File   : $($item.FullName)"
  Write-Output "Version: $Version"
  Write-Output "Size   : $($item.Length) bytes"
  Write-Output "Audit  : PASS (no nss.js, no flps-intake.js, no flps-agent.cjs, no debugger, no single-school domains)"
} finally {
  if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
}
