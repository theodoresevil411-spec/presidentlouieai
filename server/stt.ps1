param([Parameter(Mandatory = $true)][string]$WavPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$culture = [System.Globalization.CultureInfo]::GetCultureInfo('en-US')
$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine($culture)
$engine.LoadGrammar((New-Object System.Speech.Recognition.DictationGrammar))
$engine.SetInputToWaveFile($WavPath)
$texts = @()
while ($true) {
  $result = $engine.Recognize()
  if ($null -eq $result) { break }
  if ($result.Text) { $texts += $result.Text }
}
$engine.Dispose()
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Write-Output ($texts -join ' ')
