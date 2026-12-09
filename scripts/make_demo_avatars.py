"""Genera avatares ILUSTRADOS ficticios (siluetas de colores, sin rostros reales) para el modo --demo."""
from PIL import Image, ImageDraw
from pathlib import Path
import random
OUT = Path(__file__).resolve().parent.parent / "site" / "demo" / "fotos"; OUT.mkdir(parents=True, exist_ok=True)
random.seed(11)
FONDOS = ["#78A66A", "#E6B84D", "#D58B58", "#245B45", "#8fb7c9", "#c9a0b8", "#a3b18a", "#e9c46a", "#b5838d", "#6d9dc5", "#9c6644", "#7f9c6b"]
PIEL = ["#f1c9a5", "#e0ac84", "#c68642", "#8d5524", "#ffdbac", "#a56b46"]
PELO = ["#2b1b12", "#5a3825", "#1c1c1c", "#8a5a2b", "#b8b8b8", "#3b2a20"]
ROPA = ["#245B45", "#D58B58", "#3d5a80", "#7a4e8c", "#c44536", "#2a9d8f"]
S = 480
for i in range(1, 13):
    im = Image.new("RGB", (S, S), FONDOS[(i - 1) % len(FONDOS)]); d = ImageDraw.Draw(im)
    piel, pelo, ropa = random.choice(PIEL), random.choice(PELO), random.choice(ROPA)
    d.ellipse([S*.12, S*.66, S*.88, S*1.3], fill=ropa)                       # hombros
    d.rectangle([S*.43, S*.56, S*.57, S*.72], fill=piel)                    # cuello
    corto = random.random() < .5
    if not corto: d.ellipse([S*.26, S*.2, S*.74, S*.78], fill=pelo)         # pelo largo (detrás)
    d.ellipse([S*.31, S*.2, S*.69, S*.64], fill=piel)                       # cara
    d.pieslice([S*.29, S*.16, S*.71, S*.5], 180, 360, fill=pelo)            # flequillo / pelo superior
    for x in (.42, .58): d.ellipse([S*(x-.02), S*.4, S*(x+.02), S*.44], fill="#222")  # ojos
    d.arc([S*.43, S*.46, S*.57, S*.55], 20, 160, fill="#8a3b2e", width=4)   # sonrisa
    im.save(OUT / f"a{i}.webp", quality=80)
print("Avatares:", len(list(OUT.glob("a*.webp"))))
