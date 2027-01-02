# Compile only the selected Meila skins in temporary PSD2Live workspaces.
# Usage: .\Live2D\Meila\export.ps1 -Outfit A1,A2,B1 [-VerifyOnly]
[CmdletBinding()]
param(
    [ValidateSet('A1','A2','B1')]
    [string[]]$Outfit=@('A1','A2','B1'),
    [switch]$VerifyOnly
)
& (Join-Path $PSScriptRoot '../export-illustrated.ps1') -Operator Meila -Outfit $Outfit -VerifyOnly:$VerifyOnly
