# One-step deploy for Windows (GDK Bedrock): extracts release/ai_companion.mcaddon into development packs.
# Usage (from repo root):  powershell -ExecutionPolicy Bypass -File scripts\deploy.ps1
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$addon = Join-Path $root "release\ai_companion.mcaddon"
if (-not (Test-Path $addon)) { throw "Not found: $addon (run 'git pull' first)" }

$com = Join-Path $env:APPDATA "Minecraft Bedrock\Users\Shared\games\com.mojang"
if (-not (Test-Path $com)) { throw "com.mojang not found: $com (old UWP builds use %LOCALAPPDATA%\Packages\Microsoft.MinecraftUWP_8wekyb3d8bbwe\LocalState\games\com.mojang)" }

$bpDir = Join-Path $com "development_behavior_packs"
$rpDir = Join-Path $com "development_resource_packs"
New-Item -ItemType Directory -Force -Path $bpDir, $rpDir | Out-Null

$tmp = Join-Path $env:TEMP "ai_companion_deploy"
if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
New-Item -ItemType Directory -Force -Path $tmp | Out-Null
$zip = Join-Path $tmp "pkg.zip"
Copy-Item $addon $zip
Expand-Archive -Path $zip -DestinationPath (Join-Path $tmp "x")

foreach ($pair in @(@("ai_companion_BP", $bpDir), @("ai_companion_RP", $rpDir))) {
  $dst = Join-Path $pair[1] $pair[0]
  if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
  Copy-Item -Recurse (Join-Path $tmp "x\$($pair[0])") $dst
  Write-Host "deployed $dst"
}
Remove-Item -Recurse -Force $tmp
Write-Host "Done. Fully restart Minecraft, then check the chat for '[AI Companion] vX.Y.Z build ... loaded'."
