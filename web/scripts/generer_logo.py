"""Logo Garmin Coach : éclipse « bague de diamant » avec aura, sur fond noir et aurores.
Rendu en 2048 px (calcul pixel par pixel), puis réduit aux tailles d'icônes.
Usage (depuis le dossier web) : ../.venv/Scripts/python scripts/generer_logo.py public
(aperçu 1024 px enregistré à côté du script, ignoré par git)"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

N = 2048
sortie = Path(sys.argv[1])
y, x = np.mgrid[0:N, 0:N].astype(np.float32) / N
cx, cy = 0.5, 0.5
dx, dy = x - cx, y - cy
r = np.hypot(dx, dy)
ang = np.arctan2(dy, dx)                       # -pi..pi, 0 = droite, sens horaire (y vers le bas)

def c(hexa): return np.array([int(hexa[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def gauss(px, py, s): return np.exp(-((x - px) ** 2 + (y - py) ** 2) / (2 * s * s))

lum = np.zeros((N, N, 3), np.float32)          # lumière ajoutée (avant compression des hautes lumières)

# --- Fond : presque noir + deux aurores très discrètes
fond = c('#030405')
lum += gauss(0.10, 0.06, 0.30)[..., None] * c('#3a2f8f') * 0.22
lum += gauss(0.94, 0.96, 0.28)[..., None] * c('#0f6b5a') * 0.20

# --- Couronne : couleur qui tourne autour du disque (or -> orange -> violet -> menthe discrète)
R = 0.255
# Palette cyclique : le dernier arrêt = le premier + 2π, pour un tour complet sans raccord
couleurs = [(-2.6, c('#9888f0')), (-1.6, c('#b39cff')), (-0.9, c('#e6c178')), (-0.35, c('#f0a35e')),
            (0.5, c('#e6c178')), (1.4, c('#9888f0')), (2.3, c('#3ddc97')), (-2.6 + 2 * np.pi, c('#9888f0'))]
def teinte(a):
    out = np.zeros(a.shape + (3,), np.float32)
    a = np.where(a < couleurs[0][0], a + 2 * np.pi, a)
    for (a0, c0), (a1, c1) in zip(couleurs, couleurs[1:]):
        m = (a >= a0) & (a < a1)
        t = ((a - a0) / (a1 - a0))[m][:, None]
        out[m] = c0 * (1 - t) + c1 * t
    return out
col = teinte(ang)
# Plus lumineux en haut à droite (là où la lumière « perce »), plus sourd en bas à gauche
force = 0.22 + 0.78 * (0.5 + 0.5 * np.cos(ang + 0.85)) ** 1.6
dehors = np.clip(r - R, 0, None)
aura = np.exp(-dehors / 0.04) * 1.05 + np.exp(-dehors / 0.11) * 0.28      # aura proche + halo large
aura = np.where(r < R, np.exp(-(R - r) / 0.006) * 1.2, aura)                # léger débordement à l'intérieur du bord
lum += (aura * force)[..., None] * col

# --- Liseré net sur le bord du disque
lisere = np.exp(-((r - R) / 0.0035) ** 2) * (0.25 + 0.9 * (0.5 + 0.5 * np.cos(ang + 0.85)) ** 3)
lum += lisere[..., None] * c('#ffe9c4') * 1.4

# --- Le « diamant » : point de lumière intense sur le bord, avec un éclat
ad = -0.85                                     # en haut à droite
px, py = cx + R * np.cos(ad), cy + R * np.sin(ad)
lum += (gauss(px, py, 0.012) * 3.0 + gauss(px, py, 0.035) * 0.9 + gauss(px, py, 0.09) * 0.25)[..., None] * c('#fff4dc')
for ax, ay, l in ((1, 0, 0.16), (0, 1, 0.16), (0.707, -0.707, 0.07), (0.707, 0.707, 0.07)):   # rayons de l'éclat
    t = (x - px) * ax + (y - py) * ay
    perp = np.abs((x - px) * -ay + (y - py) * ax)
    lum += (np.exp(-np.abs(t) / (l * 0.35)) * np.exp(-perp / 0.0022) * 0.9)[..., None] * c('#fff1d6')

# --- Composition : compression douce des hautes lumières, puis disque noir par-dessus
img = fond + (1 - np.exp(-lum * 1.1))
disque = np.clip((R - 0.0015 - r) / 0.002, 0, 1)[..., None]                # bord anti-aliasé
interieur = c('#020203') + gauss(px, py, 0.16)[..., None] * c('#2a2235') * 0.35   # le disque reçoit un reflet ténu
img = img * (1 - disque) + interieur * disque
img = np.clip(img, 0, 1) ** (1 / 1.05)
grand = Image.fromarray((img * 255 + 0.5).astype(np.uint8), 'RGB')

grand.resize((1024, 1024), Image.LANCZOS).save(Path(__file__).parent / 'logo-apercu.png', optimize=True)
for taille in (512, 192, 180):
    grand.resize((taille, taille), Image.LANCZOS).save(sortie / f'icone-{taille}.png', optimize=True)
print('ok')
