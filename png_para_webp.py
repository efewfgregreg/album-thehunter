# Converte todo .png que ainda NÃO tem .webp igual ao lado (mesmo nome).
# Uso (no terminal, dentro da pasta do projeto):
#   python png_para_webp.py animais            -> só a pasta animais e subpastas (inclui animais\pelagens)
#   python png_para_webp.py animais icones     -> várias pastas
# Requer: pip install pillow
import sys, os
from PIL import Image

pastas = sys.argv[1:] or ['animais']
novos = pulados = erros = 0
for pasta in pastas:
    for raiz, _, arquivos in os.walk(pasta):
        for nome in arquivos:
            if not nome.lower().endswith('.png'):
                continue
            png = os.path.join(raiz, nome)
            webp = os.path.splitext(png)[0] + '.webp'
            if os.path.exists(webp):
                pulados += 1
                continue
            try:
                Image.open(png).save(webp, 'WEBP', quality=90, method=6)   # mantém transparência
                novos += 1
                print('convertido:', webp)
            except Exception as e:
                erros += 1
                print('ERRO em', png, '->', e)
print(f'\nPronto: {novos} convertidos, {pulados} já tinham .webp, {erros} com erro.')
