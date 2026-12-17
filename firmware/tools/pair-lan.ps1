param([string]$Port = 'COM9')

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$python = Join-Path $env:USERPROFILE '.platformio/penv/Scripts/python.exe'
$script = Join-Path $PSScriptRoot 'pair_lan.py'
if (-not (Test-Path -LiteralPath $python)) { throw 'No se encontró el Python de PlatformIO.' }
[System.Windows.Forms.Application]::EnableVisualStyles()
$form = [System.Windows.Forms.Form]@{
    Text = 'Brisa · Vincular ESP32'
    StartPosition = 'CenterScreen'
    ClientSize = [System.Drawing.Size]::new(410, 224)
    FormBorderStyle = 'FixedDialog'
    MaximizeBox = $false
}
$ssidLabel = [System.Windows.Forms.Label]@{ Text = 'Nombre de tu Wi-Fi de 2,4 GHz'; Bounds = [Drawing.Rectangle]::new(18, 18, 375, 22) }
$ssid = [System.Windows.Forms.TextBox]@{ Bounds = [Drawing.Rectangle]::new(18, 41, 375, 24); MaxLength = 32 }
$passwordLabel = [System.Windows.Forms.Label]@{ Text = 'Contraseña de tu Wi-Fi'; Bounds = [Drawing.Rectangle]::new(18, 75, 375, 22) }
$password = [System.Windows.Forms.TextBox]@{
    Bounds = [Drawing.Rectangle]::new(18, 99, 375, 24)
    MaxLength = 63
    UseSystemPasswordChar = $true
}
$status = [System.Windows.Forms.Label]@{ Bounds = [Drawing.Rectangle]::new(18, 135, 375, 50) }
$pair = [System.Windows.Forms.Button]@{ Text = 'Vincular'; Bounds = [Drawing.Rectangle]::new(308, 185, 85, 27) }
$form.Controls.AddRange(@($ssidLabel, $ssid, $passwordLabel, $password, $status, $pair))
$form.AcceptButton = $pair
$pair.Add_Click({
    $pair.Enabled = $false
    $status.Text = 'Conectando el ESP32 al Wi-Fi…'
    $form.Refresh()
    $OutputEncoding = [Text.UTF8Encoding]::new($false)
    try {
        $credentials = @{ ssid = $ssid.Text; password = $password.Text } | ConvertTo-Json -Compress
        $result = $credentials | & $python -B $script --port $Port 2>&1
        $status.Text = ($result | Out-String).Trim()
        if ($LASTEXITCODE -eq 0) {
            $password.Clear()
            $ssid.Enabled = $false
            $password.Enabled = $false
        } else {
            $pair.Enabled = $true
        }
    } catch {
        $status.Text = 'No se pudo abrir la conexión con el ESP32.'
        $pair.Enabled = $true
    }
})
[void]$form.ShowDialog()
