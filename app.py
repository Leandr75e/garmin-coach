"""
Garmin Coach - l'application (tableau de bord + QCM quotidien + conseils).

Faite avec Streamlit : du Python qui devient une page web, utilisable sur téléphone.
  - Sur ton PC (test) :  .venv\\Scripts\\streamlit run app.py
  - En ligne : hébergée sur Streamlit Cloud, données dans Supabase.

L'adresse de la base de données est dans .streamlit/secrets.toml (sur le PC)
ou dans les "Secrets" de Streamlit Cloud (en ligne).
"""

from datetime import date, timedelta

import pandas as pd
import streamlit as st
from sqlalchemy import text

from conseils import generer_conseils

st.set_page_config(page_title="Garmin Coach", page_icon="💚", layout="centered")

# --- Mot de passe (seulement s'il est défini dans les secrets) ----------------
if "mot_de_passe" in st.secrets and not st.session_state.get("connecte"):
    st.title("Garmin Coach")
    mdp = st.text_input("Mot de passe", type="password")
    if mdp:
        if mdp == st.secrets["mot_de_passe"]:
            st.session_state.connecte = True
            st.rerun()
        else:
            st.error("Mot de passe incorrect.")
    st.stop()

conn = st.connection("garmin", type="sql")

# Le tableau des réponses au QCM (créé automatiquement la première fois)
with conn.session as s:
    s.execute(text("""
        CREATE TABLE IF NOT EXISTS journal (
            jour TEXT PRIMARY KEY,
            energie INTEGER,              -- 1 à 5
            moral INTEGER,                -- stress / moral, 1 (mauvais) à 5 (top)
            douleurs TEXT,                -- ex. "poignets,épaules"
            douleur_intensite INTEGER,    -- 0 à 10
            seance_hier TEXT,             -- aucune, planche, OAHS, HSPU, course...
            rpe_hier INTEGER,             -- effort ressenti de la séance d'hier, 1 à 10
            alcool_verres INTEGER,
            boisson_energisante INTEGER,  -- 0 = non, 1 = oui
            nuit_blanche INTEGER,
            cafeine_tard INTEGER,
            ecran_tard INTEGER,
            repas_tard INTEGER,
            jeune_heures INTEGER,
            malade INTEGER,
            note TEXT
        )"""))
    if conn.engine.dialect.name == "postgresql":
        # Verrouillage du tableau vis-à-vis de l'API publique de Supabase
        s.execute(text("ALTER TABLE journal ENABLE ROW LEVEL SECURITY"))
    s.commit()


def lire(requete, **params):
    return conn.query(requete, params=params, ttl=0)


aujourd_hui = date.today()
debut = (aujourd_hui - timedelta(days=59)).isoformat()

recup = lire("SELECT * FROM recuperation WHERE jour >= :d ORDER BY jour", d=debut)
effort = lire("SELECT jour, score, niveau, activites FROM effort WHERE jour >= :d ORDER BY jour", d=debut)
sommeil = lire("""SELECT jour, score, duree_totale_min, profond_min, leger_min, paradoxal_min, eveille_min
                  FROM sommeil WHERE jour >= :d ORDER BY jour""", d=debut)
journal = lire("SELECT * FROM journal ORDER BY jour")

ligne_recup = recup[recup.jour == aujourd_hui.isoformat()]
recup_jour = ligne_recup.iloc[0].to_dict() if len(ligne_recup) else None
ligne_qcm = journal[journal.jour == aujourd_hui.isoformat()]


def qcm_en_dict(ligne):
    q = ligne.to_dict()
    q["douleurs"] = [d for d in (q.get("douleurs") or "").split(",") if d]
    for cle in ("malade", "nuit_blanche", "boisson_energisante", "cafeine_tard", "ecran_tard", "repas_tard"):
        q[cle] = bool(q.get(cle))
    return q


qcm_jour = qcm_en_dict(ligne_qcm.iloc[0]) if len(ligne_qcm) else None

# Historique utilisé par les règles
hist_journal = journal[journal.jour < aujourd_hui.isoformat()].tail(7)
historique = {
    "vfc": recup.vfc_ms.tolist(),
    "vfc_ref": recup.vfc_reference_ms.tolist(),
    "rpe": hist_journal.rpe_hier.tolist() + ([qcm_jour["rpe_hier"]] if qcm_jour else []),
    "douleurs": [[d for d in (x or "").split(",") if d] for x in hist_journal.douleurs],
    "sommeil_min": [x for x in sommeil[sommeil.jour == aujourd_hui.isoformat()].duree_totale_min],
}
effort_min, effort_max, liste_conseils = generer_conseils(recup_jour, qcm_jour, historique)

COULEURS = {"🟢": "#16c784", "🟡": "#f5c518", "🔴": "#ff4d4f"}

onglet_jour, onglet_qcm, onglet_tendances, onglet_seances = st.tabs(
    ["Aujourd'hui", "QCM du jour", "Tendances", "Séances"])

# =============================================================================
with onglet_jour:
    JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"]
    MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
            "septembre", "octobre", "novembre", "décembre"]
    st.caption(f"{JOURS[aujourd_hui.weekday()]} {aujourd_hui.day} {MOIS[aujourd_hui.month - 1]} {aujourd_hui.year}")
    if recup_jour:
        c = COULEURS[recup_jour["couleur"]]
        st.markdown(
            f"""<div style="display:flex;align-items:center;gap:18px;margin:6px 0 14px">
                <div style="width:110px;height:110px;border-radius:50%;flex:none;display:grid;place-items:center;
                     background:conic-gradient({c} {recup_jour['score']}%, #2a313c 0)">
                  <div style="width:86px;height:86px;border-radius:50%;background:var(--background-color, #0e1117);
                       display:grid;place-items:center;font-size:28px;font-weight:700">{recup_jour['score']}%</div>
                </div>
                <div><div style="opacity:.7;font-size:13px">EFFORT CONSEILLÉ</div>
                     <div style="font-size:30px;font-weight:700">{effort_min} à {effort_max} <span style="font-size:15px;opacity:.6">/21</span></div></div>
               </div>""",
            unsafe_allow_html=True)
    else:
        st.subheader(f"Effort conseillé : {effort_min} à {effort_max} /21")

    for niveau, texte in liste_conseils:
        st.markdown(f"{niveau} {texte}")

    if recup_jour:
        a, b, c3, d = st.columns(4)
        a.metric("VFC", f"{recup_jour['vfc_ms']:.0f} ms",
                 f"{recup_jour['vfc_ms'] - recup_jour['vfc_reference_ms']:+.0f} vs habitude")
        b.metric("FC repos", f"{recup_jour['fc_repos_bpm']:.0f} bpm",
                 f"{recup_jour['fc_repos_bpm'] - recup_jour['fc_reference_bpm']:+.0f}", delta_color="inverse")
        c3.metric("Sommeil", f"{recup_jour['note_sommeil']:.0f}/100")
        hier = effort[effort.jour == (aujourd_hui - timedelta(days=1)).isoformat()]
        d.metric("Effort hier", f"{hier.score.iloc[0]:.1f}" if len(hier) else "–")

    derniere = recup.jour.max() if len(recup) else "aucune"
    st.caption(f"Dernières données Garmin : {derniere}. Elles sont envoyées par ton PC lors de sa mise à jour.")
    st.caption("Conseils de coach, pas un avis médical.")

# =============================================================================
with onglet_qcm:
    st.subheader("Comment tu te sens ?")
    if qcm_jour:
        st.success("QCM du jour déjà rempli ✓ — tu peux le modifier ci-dessous.")
    q = qcm_jour or {}
    with st.form("qcm"):
        energie = st.select_slider("Énergie ce matin", options=[1, 2, 3, 4, 5], value=q.get("energie") or 3,
                                   format_func=lambda x: {1: "1 · à plat", 3: "3 · normal", 5: "5 · en feu"}.get(x, str(x)))
        moral = st.select_slider("Stress / moral", options=[1, 2, 3, 4, 5], value=q.get("moral") or 3,
                                 format_func=lambda x: {1: "1 · difficile", 3: "3 · ok", 5: "5 · top"}.get(x, str(x)))

        st.markdown("**Courbatures ou douleurs**")
        douleurs = st.multiselect("Où ?", ["poignets", "coudes", "épaules", "dos", "jambes", "autre"],
                                  default=q.get("douleurs") or [], label_visibility="collapsed",
                                  placeholder="Aucune")
        intensite = st.slider("Intensité (0 = rien, 10 = très forte)", 0, 10, q.get("douleur_intensite") or 0)

        st.markdown("**Séance d'hier**")
        types = ["aucune", "planche", "OAHS / handstand", "HSPU / push", "mixte cali", "course", "foot", "autre"]
        seance = st.selectbox("Type", types, index=types.index(q["seance_hier"]) if q.get("seance_hier") in types else 0)
        rpe = st.slider("Effort ressenti (1 = très facile, 10 = maximal)", 1, 10, q.get("rpe_hier") or 6)

        st.markdown("**Hier soir / cette nuit**")
        alcool = st.number_input("Verres d'alcool", 0, 30, q.get("alcool_verres") or 0)
        g1, g2 = st.columns(2)
        energisante = g1.checkbox("Boisson énergisante", q.get("boisson_energisante", False))
        nuit_blanche = g2.checkbox("Nuit blanche / couché très tard", q.get("nuit_blanche", False))
        cafeine = g1.checkbox("Café après 16h", q.get("cafeine_tard", False))
        ecran = g2.checkbox("Écrans au lit", q.get("ecran_tard", False))
        repas = g1.checkbox("Repas tard / lourd", q.get("repas_tard", False))
        malade = g2.checkbox("Je me sens malade", q.get("malade", False))
        jeune = st.number_input("Heures de jeûne (depuis le dernier repas)", 0, 72, q.get("jeune_heures") or 0)
        note = st.text_input("Note libre (facultatif)", q.get("note") or "")

        if st.form_submit_button("Enregistrer", type="primary", use_container_width=True):
            valeurs = dict(
                jour=aujourd_hui.isoformat(), energie=energie, moral=moral, douleurs=",".join(douleurs),
                douleur_intensite=intensite if douleurs else 0, seance_hier=seance,
                rpe_hier=rpe if seance != "aucune" else None, alcool_verres=alcool,
                boisson_energisante=int(energisante), nuit_blanche=int(nuit_blanche), cafeine_tard=int(cafeine),
                ecran_tard=int(ecran), repas_tard=int(repas), jeune_heures=jeune, malade=int(malade), note=note)
            colonnes = ", ".join(valeurs)
            marqueurs = ", ".join(f":{k}" for k in valeurs)
            maj = ", ".join(f"{k} = excluded.{k}" for k in valeurs if k != "jour")
            with conn.session as s:
                s.execute(text(f"INSERT INTO journal ({colonnes}) VALUES ({marqueurs}) "
                               f"ON CONFLICT (jour) DO UPDATE SET {maj}"), valeurs)
                s.commit()
            st.rerun()

# =============================================================================
with onglet_tendances:
    if len(recup):
        df = recup.set_index("jour")
        st.markdown("**Récupération (%)**")
        st.bar_chart(df[["score"]], color="#16c784", height=200)
        st.markdown("**VFC (ms) et ton habitude**")
        st.line_chart(df[["vfc_ms", "vfc_reference_ms"]].rename(
            columns={"vfc_ms": "VFC", "vfc_reference_ms": "Habitude"}), color=["#16c784", "#8b949e"], height=220)
        st.markdown("**FC au repos (bpm) et ton habitude**")
        st.line_chart(df[["fc_repos_bpm", "fc_reference_bpm"]].rename(
            columns={"fc_repos_bpm": "FC repos", "fc_reference_bpm": "Habitude"}), color=["#ff4d4f", "#8b949e"], height=220)
    if len(effort):
        st.markdown("**Effort du jour (0-21)**")
        st.bar_chart(effort.set_index("jour")[["score"]], color="#4ea1ff", height=200)
    if len(sommeil):
        st.markdown("**Sommeil (heures par phase)**")
        s_df = sommeil.set_index("jour")[["profond_min", "paradoxal_min", "leger_min", "eveille_min"]] / 60
        s_df.columns = ["Profond", "Paradoxal", "Léger", "Éveillé"]
        st.bar_chart(s_df, color=["#3b5bdb", "#a371f7", "#74c0fc", "#ff8787"], height=240)

    # Ce que tes habitudes changent (dès qu'il y a assez de réponses)
    st.markdown("### Ce que tes habitudes changent")
    fusion = journal.merge(recup, on="jour")
    trouve = False
    for col, nom in [("alcool_verres", "après une soirée avec alcool"), ("nuit_blanche", "après une nuit blanche"),
                     ("ecran_tard", "après des écrans au lit"), ("repas_tard", "après un repas tard"),
                     ("cafeine_tard", "après un café après 16h")]:
        oui = fusion[fusion[col].fillna(0) > 0]
        non = fusion[fusion[col].fillna(0) == 0]
        if len(oui) >= 3 and len(non) >= 3:
            trouve = True
            ecart_vfc = oui.vfc_ms.mean() - non.vfc_ms.mean()
            ecart_rec = oui.score.mean() - non.score.mean()
            st.markdown(f"- **{nom.capitalize()}** ({len(oui)} fois) : VFC {ecart_vfc:+.0f} ms, "
                        f"récupération {ecart_rec:+.0f} points en moyenne.")
    if not trouve:
        st.caption("Il faut au moins 3 jours « avec » et 3 jours « sans » pour chaque habitude. "
                   "Continue à remplir le QCM : les premiers résultats apparaîtront d'ici quelques semaines.")

# =============================================================================
with onglet_seances:
    seances = lire("""SELECT jour, debut, type, duree_min, distance_km, fc_moy, fc_max FROM activites
                      WHERE type != 'meditation' ORDER BY debut DESC LIMIT 20""")
    # L'effort ressenti noté le lendemain dans le QCM
    rpe_par_jour = {
        (date.fromisoformat(j) - timedelta(days=1)).isoformat(): (t, r)
        for j, t, r in zip(journal.jour, journal.seance_hier, journal.rpe_hier)
    }
    seances["séance"] = [rpe_par_jour.get(j, (None,))[0] or ("Calisthénie" if t == "strength_training" else t)
                         for j, t in zip(seances.jour, seances.type)]
    seances["ressenti /10"] = [rpe_par_jour.get(j, (None, None))[1] for j in seances.jour]
    seances = seances.merge(effort[["jour", "score"]].rename(columns={"score": "effort /21"}), on="jour", how="left")
    st.dataframe(
        seances[["debut", "séance", "duree_min", "distance_km", "fc_moy", "fc_max", "ressenti /10", "effort /21"]]
        .rename(columns={"debut": "date", "duree_min": "min", "distance_km": "km", "fc_moy": "FC moy", "fc_max": "FC max"}),
        hide_index=True, use_container_width=True)
