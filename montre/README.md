# ⌚ Garmin Coach sur la montre (Vivoactive 5)

Deux applis Connect IQ, dans la même charte que l'app téléphone :

| Dossier | Quoi | Ce qu'elle fait |
|---|---|---|
| `appli/` | **Appli Garmin Coach** + son **glance** | **ta pierre** et tes 3 anneaux, **enregistrer une séance** (chrono actif / repos, BPM, zone cardiaque et effort du jour en direct, qui vibre quand la cible est atteinte ; bilan du cœur à la fin, comparé à la séance d'avant ; bouton du haut = démarrer / pause, bouton du bas = actif ↔ repos ; écran vert = actif, bleu = repos ; vibre à chaque changement, puis à 1 min 30, 3 min 30 et 4 min de repos, et s'arrête seule à 6 min ; enregistrée comme vraie activité Garmin et envoyée dans l'app), **missions** à cocher, **QCM** en 30 s, **rappels** de ton coach qui font vibrer le poignet |
| `cadran/` | **Cadran Garmin Coach** | l'heure entourée de tes 3 anneaux (récup, sommeil, effort), énergie et cœur **en direct**, prochaine séance ou heure de coucher, **ta pierre** entourée d'un éclat par mission |
| `commun/` | code partagé | couleurs, anneaux, icônes, ta pierre, lien avec le serveur |

Les deux parlent au serveur (`web/api/montre.ts`) par le Bluetooth de ton téléphone (l'app Garmin Connect fait le pont).
Rien à installer de plus sur le téléphone.

## Installer (une seule fois)

1. **Vercel** → ton projet → *Settings* → *Environment Variables* → ajoute
   `GARMIN_COACH_DB_URL` = la **même adresse** que le secret GitHub `SUPABASE_DB_URL` → *Save* → *Redeploy*.
2. **Kit Garmin** : installe le *Connect IQ SDK Manager* (developer.garmin.com/connect-iq/sdk),
   connecte-toi avec ton compte Garmin, télécharge le dernier **SDK** (*Use as current SDK*) puis,
   onglet *Devices*, le **vívoactive 5**.
3. Claude compile les deux applis (`appli.prg`, `cadran.prg`) avec la clé de développeur rangée
   hors du projet (`%USERPROFILE%\.garmin-coach\developer_key.der`, jamais sur GitHub).
4. **Copie sur la montre** : branche-la en USB, copie les deux `.prg` dans le dossier `GARMIN\APPS`
   de la montre, débranche.
5. Sur la montre : choisis le cadran (appui long sur l'écran → *Cadrans*), ouvre l'appli
   (bouton du haut → *Garmin Coach*). Chacune affiche un **code** : tape-le dans l'app téléphone,
   *Profil → ⌚ Ma montre → Associer*. C'est tout.

## Les images de la pierre

`resources/drawables/pierre0.png` à `pierre7.png` (un par grade) sortent du dessin de l'app téléphone
(`dessiner` dans `web/src/lib/gemme3d.ts`, sur fond noir : 128 px pour l'appli, 72 px pour le cadran).
Si la pierre change dans l'app, il faut les redessiner.

## Compiler (pour Claude)

```powershell
$sdk = (Get-Content "$env:APPDATA\Garmin\ConnectIQ\current-sdk.cfg").Trim()
& "$sdk\bin\monkeyc.bat" -f montre\appli\monkey.jungle -d vivoactive5 -o montre\appli\bin\appli.prg -y "$env:USERPROFILE\.garmin-coach\developer_key.der"
& "$sdk\bin\monkeyc.bat" -f montre\cadran\monkey.jungle -d vivoactive5 -o montre\cadran\bin\cadran.prg -y "$env:USERPROFILE\.garmin-coach\developer_key.der"
```

Simulateur : `& "$sdk\bin\connectiq.bat"` puis `& "$sdk\bin\monkeydo.bat" montre\appli\bin\appli.prg vivoactive5`.
