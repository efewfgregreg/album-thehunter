# Renomeia as fotos dos Great Ones do Taruca: tira o "_lendário" do nome do arquivo.
# Ex.: great_taruca_eclipse_lendário_chifre_1.png  ->  great_taruca_eclipse_chifre_1.png
# COMO USAR: coloque este arquivo DENTRO da pasta animais\pelagens e rode (botão direito > Executar com o PowerShell).
$pasta = Split-Path -Parent $MyInvocation.MyCommand.Path
$n = 0
Get-ChildItem -LiteralPath $pasta -File -Filter 'great_taruca_*' | ForEach-Object {
    $novo = $_.Name -replace '_lend[^_.]*rio', ''
    if ($novo -ne $_.Name) {
        if (Test-Path -LiteralPath (Join-Path $pasta $novo)) {
            Write-Host "PULADO (ja existe): $novo" -ForegroundColor Yellow
        } else {
            Rename-Item -LiteralPath $_.FullName -NewName $novo
            Write-Host "$($_.Name)  ->  $novo"
            $n++
        }
    }
}
Write-Host ""
Write-Host "$n arquivo(s) renomeado(s)." -ForegroundColor Green
Read-Host "Pressione Enter para fechar"
