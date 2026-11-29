"""
Garmin Coach - Étape 4 : le tableau de bord visuel.

Ce script lit garmin.db et fabrique une page web : tableau_de_bord.html
(un simple fichier, sur ton ordinateur, qui s'ouvre dans ton navigateur).

Utilisation seule :  .venv\\Scripts\\python tableau_de_bord.py
(Il est aussi lancé automatiquement à la fin de recuperer_donnees.py,
 donc la page est remise à jour chaque soir à 20h.)
"""

import json
import sqlite3
import sys
import webbrowser
from datetime import date, datetime, timedelta
from pathlib import Path

DOSSIER = Path(__file__).parent
BASE_DE_DONNEES = DOSSIER / "garmin.db"
PAGE = DOSSIER / "tableau_de_bord.html"
NB_JOURS = 60  # nombre de jours affichés dans les graphiques

CONSEIL = {
    "🟢": ("14 à 18", "Tu es bien récupéré : bonne journée pour une séance exigeante (planche, OAHS, volume)."),
    "🟡": ("10 à 14", "Récupération moyenne : séance technique ou volume modéré, garde de la marge."),
    "🔴": ("0 à 10", "Mal récupéré : repos, mobilité ou séance très légère. Ménage poignets et épaules."),
}


def lire_donnees(con):
    debut = (date.today() - timedelta(days=NB_JOURS - 1)).isoformat()
    jours = [(date.today() - timedelta(days=k)).isoformat() for k in range(NB_JOURS - 1, -1, -1)]
    def table(requete):
        return {r[0]: r[1:] for r in con.execute(requete, (debut,))}
    rec = table("SELECT jour, score, couleur, vfc_ms, vfc_reference_ms, fc_repos_bpm, fc_reference_bpm FROM recuperation WHERE jour >= ?")
    eff = table("SELECT jour, score, niveau, activites FROM effort WHERE jour >= ?")
    som = table("SELECT jour, score, duree_totale_min, profond_min, leger_min, paradoxal_min, eveille_min FROM sommeil WHERE jour >= ?")
    vfc = table("SELECT jour, moyenne_nuit_ms FROM vfc WHERE jour >= ?")
    fc = table("SELECT jour, repos_bpm FROM frequence_cardiaque WHERE jour >= ?")
    stress = table("SELECT jour, moyen FROM stress WHERE jour >= ?")

    def col(dico, i):
        return [dico[j][i] if j in dico else None for j in jours]

    activites = [
        {"jour": j, "debut": (d or "")[11:16], "type": t, "nom": "Calisthénie" if t == "strength_training" else n,
         "duree": du, "distance": di, "fc_moy": fm, "fc_max": fx}
        for j, d, t, n, du, di, fm, fx in con.execute(
            """SELECT jour, debut, type, nom, duree_min, distance_km, fc_moy, fc_max FROM activites
               WHERE type != 'meditation' ORDER BY debut DESC LIMIT 15""")
    ]
    return {
        "jours": jours,
        "recup": col(rec, 0), "couleur": col(rec, 1),
        "vfc": [rec[j][2] if j in rec else (vfc[j][0] if j in vfc else None) for j in jours],
        "vfc_ref": col(rec, 3),
        "fc": [rec[j][4] if j in rec else (fc[j][0] if j in fc else None) for j in jours],
        "fc_ref": col(rec, 5),
        "effort": col(eff, 0),
        "sommeil_score": col(som, 0),
        "profond": col(som, 2), "leger": col(som, 3), "paradoxal": col(som, 4), "eveille": col(som, 5),
        "stress": col(stress, 0),
        "activites": activites,
    }


def cartes_du_jour(d):
    """Les chiffres affichés en haut : dernière valeur disponible."""
    def dernier(liste):
        for i in range(len(liste) - 1, -1, -1):
            if liste[i] is not None:
                return i, liste[i]
        return None, None
    i_rec, recup = dernier(d["recup"])
    couleur = d["couleur"][i_rec] if i_rec is not None else "🟡"
    hier = len(d["jours"]) - 2
    duree_sommeil = None
    if d["profond"][-1] is not None:
        duree_sommeil = sum(d[k][-1] or 0 for k in ("profond", "leger", "paradoxal"))
    return {
        "recup": recup, "recup_jour": d["jours"][i_rec] if i_rec is not None else None,
        "couleur": {"🟢": "vert", "🟡": "jaune", "🔴": "rouge"}[couleur],
        "conseil_effort": CONSEIL[couleur][0], "conseil_texte": CONSEIL[couleur][1],
        "effort_hier": d["effort"][hier],
        "sommeil_score": d["sommeil_score"][-1],
        "sommeil_duree": f"{duree_sommeil // 60}h{duree_sommeil % 60:02d}" if duree_sommeil else "–",
        "vfc": d["vfc"][-1], "vfc_ref": d["vfc_ref"][-1],
        "fc": d["fc"][-1], "fc_ref": d["fc_ref"][-1],
    }


MODELE = r"""<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Garmin Coach</title>
<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js"></script>
<style>
  :root { --fond:#0d1117; --carte:#161b22; --bord:#262c36; --texte:#e6edf3; --doux:#8b949e;
          --vert:#16c784; --jaune:#f5c518; --rouge:#ff4d4f; --bleu:#4ea1ff; --violet:#a371f7; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--fond); color:var(--texte);
         font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
  main { max-width:1150px; margin:0 auto; padding:24px 16px 48px; }
  header { display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:8px; }
  h1 { font-size:22px; margin:0; letter-spacing:.5px; }
  h2 { font-size:14px; font-weight:600; color:var(--doux); text-transform:uppercase; letter-spacing:1px; margin:0 0 12px; }
  .maj { color:var(--doux); font-size:13px; }
  .haut { display:grid; grid-template-columns:minmax(260px,1.2fr) 2fr; gap:16px; margin:20px 0; }
  .carte { background:var(--carte); border:1px solid var(--bord); border-radius:14px; padding:18px; }
  .recup { display:flex; gap:20px; align-items:center; }
  .anneau { --p:0; --c:var(--jaune); width:132px; height:132px; flex:none; border-radius:50%;
            background:conic-gradient(var(--c) calc(var(--p)*1%), #2a313c 0);
            display:grid; place-items:center; }
  .anneau div { width:104px; height:104px; border-radius:50%; background:var(--carte);
                display:grid; place-items:center; text-align:center; }
  .anneau b { font-size:34px; display:block; line-height:1; }
  .anneau span { font-size:11px; color:var(--doux); text-transform:uppercase; letter-spacing:1px; }
  .conseil b { font-size:20px; }
  .conseil p { margin:6px 0 0; color:var(--doux); }
  .chiffres { display:grid; grid-template-columns:repeat(4,1fr); gap:12px; }
  .chiffre { background:#0f141b; border-radius:10px; padding:12px; }
  .chiffre small { color:var(--doux); font-size:12px; display:block; }
  .chiffre b { font-size:24px; }
  .chiffre em { font-style:normal; color:var(--doux); font-size:12px; }
  .grille { display:grid; grid-template-columns:1fr 1fr; gap:16px; }
  .large { grid-column:1 / -1; }
  .graph { position:relative; height:240px; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  th, td { text-align:left; padding:8px 6px; border-bottom:1px solid var(--bord); white-space:nowrap; }
  th { color:var(--doux); font-weight:500; font-size:12px; text-transform:uppercase; }
  .tableau { overflow-x:auto; }
  @media (max-width:800px) {
    .haut, .grille { grid-template-columns:1fr; }
    .chiffres { grid-template-columns:repeat(2,1fr); }
  }
</style></head>
<body><main>
<header><h1>GARMIN COACH</h1><span class="maj">Mis à jour le __MAJ__</span></header>

<section class="haut">
  <div class="carte recup">
    <div class="anneau" id="anneau"><div><b id="recup">–</b><span>Récupération</span></div></div>
    <div class="conseil">
      <small class="maj" id="recup_jour"></small><br>
      Effort conseillé<br><b id="conseil_effort"></b>
      <p id="conseil_texte"></p>
    </div>
  </div>
  <div class="carte">
    <h2>Cette nuit</h2>
    <div class="chiffres">
      <div class="chiffre"><small>VFC</small><b id="vfc">–</b> <em>ms</em><br><em id="vfc_ref"></em></div>
      <div class="chiffre"><small>FC au repos</small><b id="fc">–</b> <em>bpm</em><br><em id="fc_ref"></em></div>
      <div class="chiffre"><small>Sommeil</small><b id="sommeil_score">–</b> <em>/100</em><br><em id="sommeil_duree"></em></div>
      <div class="chiffre"><small>Effort d'hier</small><b id="effort_hier">–</b> <em>/21</em></div>
    </div>
  </div>
</section>

<section class="grille">
  <div class="carte large"><h2>Récupération (%) et effort (0-21)</h2><div class="graph"><canvas id="g_recup"></canvas></div></div>
  <div class="carte"><h2>VFC de la nuit (ms)</h2><div class="graph"><canvas id="g_vfc"></canvas></div></div>
  <div class="carte"><h2>FC au repos (bpm)</h2><div class="graph"><canvas id="g_fc"></canvas></div></div>
  <div class="carte large"><h2>Sommeil (heures par phase)</h2><div class="graph"><canvas id="g_sommeil"></canvas></div></div>
  <div class="carte large"><h2>Dernières séances</h2><div class="tableau"><table>
    <thead><tr><th>Jour</th><th>Séance</th><th>Durée</th><th>Distance</th><th>FC moy.</th><th>FC max</th><th>Effort du jour</th></tr></thead>
    <tbody id="seances"></tbody></table></div></div>
</section>
</main>
<script>
const D = __DONNEES__;
const C = __CARTES__;
const couleurs = { "🟢":"#16c784", "🟡":"#f5c518", "🔴":"#ff4d4f" };

// --- Cartes du haut
const set = (id, v) => { document.getElementById(id).textContent = (v ?? "–"); };
set("recup", C.recup != null ? C.recup + "%" : "–");
set("conseil_effort", C.conseil_effort); set("conseil_texte", C.conseil_texte);
set("recup_jour", C.recup_jour ? "Score du " + new Date(C.recup_jour).toLocaleDateString("fr-FR", {weekday:"long", day:"numeric", month:"long"}) : "");
set("vfc", C.vfc != null ? Math.round(C.vfc) : null); set("fc", C.fc);
set("vfc_ref", C.vfc_ref ? "habitude : " + Math.round(C.vfc_ref) : "");
set("fc_ref", C.fc_ref ? "habitude : " + Math.round(C.fc_ref) : "");
set("sommeil_score", C.sommeil_score); set("sommeil_duree", C.sommeil_duree);
set("effort_hier", C.effort_hier);
const anneau = document.getElementById("anneau");
anneau.style.setProperty("--p", C.recup || 0);
anneau.style.setProperty("--c", {vert:"#16c784", jaune:"#f5c518", rouge:"#ff4d4f"}[C.couleur]);

// --- Tableau des séances
const effortDuJour = Object.fromEntries(D.jours.map((j, i) => [j, D.effort[i]]));
document.getElementById("seances").innerHTML = D.activites.map(a => `<tr>
  <td>${new Date(a.jour).toLocaleDateString("fr-FR", {weekday:"short", day:"numeric", month:"short"})} ${a.debut}</td>
  <td>${a.nom}</td><td>${Math.round(a.duree)} min</td><td>${a.distance ? a.distance.toFixed(1) + " km" : "–"}</td>
  <td>${a.fc_moy ?? "–"}</td><td>${a.fc_max ?? "–"}</td><td>${effortDuJour[a.jour] ?? "–"}</td></tr>`).join("");

// --- Graphiques (la bibliothèque Chart.js se charge depuis internet)
if (typeof Chart === "undefined") {
  document.querySelectorAll(".graph").forEach(g => g.innerHTML =
    '<p style="color:#8b949e;padding-top:90px;text-align:center">Graphique indisponible : pas de connexion internet.</p>');
  throw new Error("Chart.js non chargé");
}
Chart.defaults.color = "#8b949e";
Chart.defaults.borderColor = "#262c36";
Chart.defaults.font.family = "system-ui, Segoe UI, sans-serif";
const etiquettes = D.jours.map(j => new Date(j).toLocaleDateString("fr-FR", {day:"numeric", month:"short"}));
const base = (extra={}) => ({ responsive:true, maintainAspectRatio:false, interaction:{mode:"index", intersect:false},
  plugins:{ legend:{ labels:{ boxWidth:12 } } }, scales:{ x:{ grid:{ display:false }, ticks:{ maxTicksLimit:10 } } }, ...extra });

new Chart(g_recup, { data:{ labels:etiquettes, datasets:[
  { type:"bar", label:"Récupération", data:D.recup, backgroundColor:D.couleur.map(c => couleurs[c] || "#555"), yAxisID:"y", borderRadius:3 },
  { type:"line", label:"Effort", data:D.effort, borderColor:"#4ea1ff", backgroundColor:"#4ea1ff", yAxisID:"y2", tension:.3, pointRadius:2, spanGaps:true },
]}, options: base({ scales:{ x:{ grid:{display:false}, ticks:{maxTicksLimit:10} },
  y:{ min:0, max:100, title:{display:true, text:"%"} },
  y2:{ min:0, max:21, position:"right", grid:{display:false}, title:{display:true, text:"effort"} } } }) });

const ligne = (id, valeur, ref, nom, coul) => new Chart(id, { type:"line", data:{ labels:etiquettes, datasets:[
  { label:nom, data:valeur, borderColor:coul, backgroundColor:coul, tension:.3, pointRadius:2, spanGaps:true },
  { label:"Ton habitude (28 j)", data:ref, borderColor:"#8b949e", borderDash:[5,4], pointRadius:0, spanGaps:true },
]}, options: base() });
ligne(g_vfc, D.vfc, D.vfc_ref, "VFC", "#16c784");
ligne(g_fc, D.fc, D.fc_ref, "FC au repos", "#ff4d4f");

const h = l => l.map(m => m == null ? null : +(m/60).toFixed(2));
new Chart(g_sommeil, { type:"bar", data:{ labels:etiquettes, datasets:[
  { label:"Profond", data:h(D.profond), backgroundColor:"#3b5bdb" },
  { label:"Paradoxal (REM)", data:h(D.paradoxal), backgroundColor:"#a371f7" },
  { label:"Léger", data:h(D.leger), backgroundColor:"#74c0fc" },
  { label:"Éveillé", data:h(D.eveille), backgroundColor:"#ff8787" },
]}, options: base({ scales:{ x:{ stacked:true, grid:{display:false}, ticks:{maxTicksLimit:10} }, y:{ stacked:true, title:{display:true, text:"heures"} } } }) });

</script>
</body></html>
"""


def generer(con: sqlite3.Connection) -> Path:
    donnees = lire_donnees(con)
    page = (
        MODELE.replace("__DONNEES__", json.dumps(donnees, ensure_ascii=False))
        .replace("__CARTES__", json.dumps(cartes_du_jour(donnees), ensure_ascii=False))
        .replace("__MAJ__", datetime.now().strftime("%d/%m/%Y à %H:%M"))
    )
    PAGE.write_text(page, encoding="utf-8")
    return PAGE


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_DE_DONNEES)
    chemin = generer(con)
    con.close()
    print(f"Tableau de bord créé : {chemin}")
    webbrowser.open(chemin.as_uri())
