#!/usr/bin/env python3
"""Gera assets/print.png e assets/demo.gif do ARA 633.

Cena: corredor de almoxarifado — três vãos de porta-paletes (loja,
site, marketplace) com caixas de papelão etiquetadas por SKU
(anunciado → alvo, dados reais da demo) e a prancheta com a ficha de
contagem. No GIF, os ajustes da ficha vão sendo ticados um a um e os
saldos das caixas da MOCH-003 (oversell) descem até o alvo.
Só PIL + fontes DejaVu do sistema; determinístico.
"""
import os

from PIL import Image, ImageDraw, ImageFont

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
ASSETS = os.path.join(RAIZ, "assets")
W, H = 1020, 560

SERIF = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
SERIF_R = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
MONO_B = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def fonte(caminho, tamanho):
    return ImageFont.truetype(caminho, tamanho)


# (sku, anunciado/alvo por canal loja/site/marketplace, cor do carimbo)
SKUS = [
    ("BON-005", [(0, 0), (0, 0), (0, 0)], (90, 86, 72)),
    ("CAM-001", [(15, 15), (13, 13), (8, 8)], (63, 109, 78)),
    ("GAR-004", [(1, 0), (2, 0), (0, 0)], (138, 90, 43)),
    ("MEI-006", [(25, 32), (27, 27), (18, 18)], (176, 125, 43)),
    ("MOCH-003", [(3, 0), (4, 0), (4, 0)], (163, 22, 33)),
    ("TEN-002", [(4, 4), (5, 3), (2, 0)], (176, 125, 43)),
]
CANAIS = [("LOJA FÍSICA", "40%"), ("SITE", "35%"), ("MARKETPLACE", "25%")]
FICHA = [
    "1. MOCH-003 loja 3→0",
    "2. MOCH-003 site 4→0",
    "3. MOCH-003 mkt  4→0",
    "4. GAR-004  loja 1→0",
    "5. GAR-004  site 2→0",
    "6. TEN-002  site 5→3",
    "7. TEN-002  mkt  2→0",
    "8. MEI-006  loja 25→32",
]

PAREDE = (221, 210, 184)
PAPELAO = (198, 154, 99)
PAPELAO_ESC = (164, 122, 70)
ACO = (70, 97, 122)
LARANJA = (201, 95, 36)
TINTA = (51, 48, 42)


def caixa(d, x, y, w, sku, anunciado, alvo, cor):
    d.rectangle([x, y, x + w, y + 46], fill=PAPELAO, outline=(138, 101, 53), width=2)
    d.rectangle([x, y + 36, x + w, y + 46], fill=PAPELAO_ESC)
    # fita adesiva no topo
    d.rectangle([x + w // 2 - 16, y, x + w // 2 + 16, y + 9], fill=(240, 230, 200))
    # etiqueta
    d.rectangle([x + 8, y + 12, x + 118, y + 40], fill=(253, 250, 240),
                outline=(179, 168, 136))
    d.text((x + 13, y + 15), sku, font=fonte(MONO_B, 12), fill=TINTA)
    d.text((x + 13, y + 29), f"{anunciado} → {alvo}", font=fonte(MONO, 12), fill=TINTA)
    # carimbo do ajuste
    dif = anunciado - alvo
    selo = "confere" if dif == 0 else (f"-{dif}" if dif > 0 else f"+{-dif}")
    d.rectangle([x + w - 62, y + 22, x + w - 8, y + 40], outline=cor, width=2,
                fill=(253, 250, 240))
    d.text((x + w - 35, y + 31), selo, font=fonte(MONO_B, 11), fill=cor, anchor="mm")


def cena(ticados=8, moch_extra=(0, 0, 0)):
    img = Image.new("RGB", (W, H), PAREDE)
    d = ImageDraw.Draw(img)
    # placa pendurada
    d.line([(140, 0), (140, 22)], fill=(107, 93, 63), width=4)
    d.line([(880, 0), (880, 22)], fill=(107, 93, 63), width=4)
    d.rectangle([90, 22, 930, 92], fill=(244, 237, 216), outline=(107, 93, 63), width=3)
    d.text((W // 2, 44), "ARA 633 · Ponte de Estoque", font=fonte(SERIF, 26),
           fill=TINTA, anchor="mm")
    d.text((W // 2, 74), "três prateleiras, um saldo só — conferência de 2026-12-15 (demo)",
           font=fonte(SERIF_R, 14), fill=(107, 93, 63), anchor="mm")

    # três vãos de porta-paletes
    for ci, (nome, pct) in enumerate(CANAIS):
        x = 28 + ci * 238
        d.rectangle([x, 112, x + 222, 492], fill=(185, 172, 140))
        d.rectangle([x, 112, x + 10, 492], fill=ACO)
        d.rectangle([x + 212, 112, x + 222, 492], fill=ACO)
        d.rectangle([x + 16, 120, x + 206, 150], fill=(247, 241, 222),
                    outline=(107, 93, 63), width=2)
        d.text((x + 111, 135), f"{nome} · {pct}", font=fonte(MONO_B, 13),
               fill=TINTA, anchor="mm")
        for si, (sku, saldos, cor) in enumerate(SKUS):
            anunciado, alvo = saldos[ci]
            if sku == "MOCH-003":
                anunciado = max(alvo, anunciado - moch_extra[ci])
            caixa(d, x + 16, 158 + si * 52, 190, sku, anunciado, alvo, cor)
        d.rectangle([x + 4, 472, x + 218, 486], fill=LARANJA, outline=(143, 63, 18), width=2)

    # prancheta com a ficha de contagem
    px = 752
    d.rectangle([px, 112, px + 240, 492], fill=(138, 101, 53))
    d.rounded_rectangle([px + 75, 118, px + 165, 138], radius=4,
                        fill=(154, 160, 164), outline=(95, 102, 107), width=2)
    d.rectangle([px + 12, 142, px + 228, 480], fill=(253, 250, 240))
    for i in range(12):
        y = 196 + i * 24
        d.line([(px + 12, y), (px + 228, y)], fill=(217, 226, 234))
    d.text((px + 120, 160), "Ficha de contagem", font=fonte(SERIF, 16),
           fill=TINTA, anchor="mm")
    d.text((px + 120, 180), "plano de ajustes (8)", font=fonte(MONO, 11),
           fill=(107, 99, 83), anchor="mm")
    for i, linha in enumerate(FICHA):
        y = 206 + i * 24
        d.rectangle([px + 20, y - 7, px + 34, y + 7], outline=TINTA, width=1)
        if i < ticados:
            d.line([(px + 21, y), (px + 26, y + 6)], fill=(63, 109, 78), width=3)
            d.line([(px + 26, y + 6), (px + 34, y - 8)], fill=(63, 109, 78), width=3)
        d.text((px + 42, y), linha, font=fonte(MONO, 12), fill=TINTA, anchor="lm")
    d.text((px + 120, 420), "risco de oversell: 1", font=fonte(MONO_B, 12),
           fill=(163, 22, 33), anchor="mm")
    d.text((px + 120, 442), "anunciado 131 → alvo 120", font=fonte(MONO, 11),
           fill=TINTA, anchor="mm")
    d.text((px + 120, 462), "só 127.0.0.1:6330", font=fonte(MONO, 11),
           fill=(107, 99, 83), anchor="mm")

    # piso do corredor com faixa zebrada
    d.rectangle([0, 492, W, H], fill=(183, 171, 141))
    for x in range(0, W, 68):
        d.rectangle([x, 518, x + 34, 526], fill=(216, 185, 58))
        d.rectangle([x + 34, 518, x + 68, 526], fill=TINTA)
    return img


def main():
    os.makedirs(ASSETS, exist_ok=True)
    cena().save(os.path.join(ASSETS, "print.png"))
    quadros = []
    # 12 quadros: tica um ajuste por quadro (8) e segura o final;
    # nos 3 primeiros, os saldos da MOCH-003 descem até o alvo.
    passos_moch = [(0, 0, 0), (3, 0, 0), (3, 4, 0), (3, 4, 4)]
    for i in range(12):
        ticados = min(i, 8)
        moch = passos_moch[min(i, 3)]
        quadros.append(cena(ticados=ticados, moch_extra=moch))
    quadros[0].save(
        os.path.join(ASSETS, "demo.gif"),
        save_all=True,
        append_images=quadros[1:],
        duration=420,
        loop=0,
    )
    print("assets/print.png e assets/demo.gif gerados")


if __name__ == "__main__":
    main()
