# One-step deploy for Windows (GDK Bedrock): extracts release/ai_companion.mcaddon into development packs.
# Usage (from repo root):  powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1 [-Clean] [-Force]
#   -Clean : also remove old copies (same manifest UUID) left in behavior_packs / resource_packs by double-click import
#   -Force : continue even if Minecraft is running (files may be locked)
param([switch]$Clean, [switch]$Force)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$addon = Join-Path $root "release\ai_companion.mcaddon"
if (-not (Test-Path $addon)) { throw "Not found: $addon (run 'git pull' first)" }

# Locate com.mojang: GDK (1.21.120+) first, then old UWP, then Preview.
$candidates = @(
  (Join-Path $env:APPDATA "Minecraft Bedrock\Users\Shared\games\com.mojang"),
  (Join-Path $env:LOCALAPPDATA "Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang"),
  (Join-Path $env:APPDATA "Minecraft Bedrock Preview\Users\Shared\games\com.mojang")
)
$com = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $com) { throw "com.mojang not found. Tried:`n  $($candidates -join "`n  ")" }
Write-Host "Using $com"

$running = Get-Process -Name "Minecraft.Windows" -ErrorAction SilentlyContinue
if ($running -and -not $Force) { throw "Minecraft is running. Close it first (or pass -Force)." }

$bpDir = Join-Path $com "development_behavior_packs"
$rpDir = Join-Path $com "development_resource_packs"
$tmp = Join-Path $env:TEMP "ai_companion_deploy"
try {
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $zip = Join-Path $tmp "pkg.zip"
  Copy-Item $addon $zip
  $x = Join-Path $tmp "x"
  Expand-Archive -Path $zip -DestinationPath $x

  # Validate BEFORE deleting anything.
  foreach ($n in @("ai_companion_BP", "ai_companion_RP")) {
    if (-not (Test-Path (Join-Path $x "$n\manifest.json"))) { throw "Package is missing $n\manifest.json; old packs left untouched." }
  }

  New-Item -ItemType Directory -Force -Path $bpDir, $rpDir | Out-Null
  foreach ($pair in @(@("ai_companion_BP", $bpDir, "behavior_packs"), @("ai_companion_RP", $rpDir, "resource_packs"))) {
    $dst = Join-Path $pair[1] $pair[0]
    if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
    Copy-Item -Recurse (Join-Path $x $pair[0]) $dst
    Write-Host "deployed $dst"
    if ($Clean) {
      # Imported packs get arbitrary folder names (e.g. "AICompanio(1)"), so match by header.uuid.
      $uuid = (Get-Content -Raw -Encoding UTF8 (Join-Path $dst "manifest.json") | ConvertFrom-Json).header.uuid
      $staleRoot = Join-Path $com $pair[2]
      if (Test-Path $staleRoot) {
        foreach ($d in Get-ChildItem -Directory $staleRoot) {
          $mf = Join-Path $d.FullName "manifest.json"
          if (-not (Test-Path $mf)) { continue }
          try { $u = (Get-Content -Raw -Encoding UTF8 $mf | ConvertFrom-Json).header.uuid } catch { continue }
          if ($u -eq $uuid) { Remove-Item -Recurse -Force $d.FullName; Write-Host "removed stale $($d.FullName)" }
        }
      }
    }
  }
} finally {
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue }
}
Write-Host "Done. Fully restart Minecraft, then check the chat for '[AI Companion] vX.Y.Z build ... loaded'."
