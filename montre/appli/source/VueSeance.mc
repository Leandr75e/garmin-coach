// Garmin Coach - le mode séance au poignet (téléphone rangé).
// Ta séance du jour, déjà adaptée à ta forme, série par série :
//   prêt → (3, 2, 1 → chrono de maintien) ou (répétitions) → résultat → repos avec vibrations → série suivante
//   → récap (records !) → effort ressenti → enregistrée comme une vraie activité Garmin + envoyée dans l'app.
import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

class VueSeance extends WatchUi.View {
    var s;                  // la séance (Dictionary envoyé par le serveur)
    var exos;               // Array des exercices
    var etapes = [];        // [indexExo, série, bras]
    var idx = 0;
    var etat = :pret;       // :pret :decompte :maintien :saisie :repos :fin :rpe :bravo
    var resultats = [];
    var valeur = 0;
    var t0 = 0;             // début de l'étape en cours (ms)
    var repos = 0;          // durée du repos en cours (s)
    var dernierBip = -1;
    var recordFete = false;
    var debut = null;       // heure de début de la séance (secondes)
    var session = null;     // l'activité Garmin enregistrée
    var rpe = 7;
    var records = [];       // nouveaux records de la séance
    var minuteur = null;
    var cadence = 0;
    var enregistree = false;

    function initialize(seance as Dictionary) {
        View.initialize();
        s = seance;
        exos = s["exos"] as Array;
        for (var i = 0; i < exos.size(); i++) {
            var e = exos[i] as Dictionary;
            for (var k = 1; k <= (e["series"] as Number); k++) {
                if (e["bras"] == true) {
                    etapes.add([i, k, "gauche"]);
                    etapes.add([i, k, "droit"]);
                } else {
                    etapes.add([i, k, null]);
                }
            }
        }
    }

    function onShow() as Void { rythme(); }
    function onHide() as Void { if (minuteur != null) { minuteur.stop(); minuteur = null; cadence = 0; } }

    // Le minuteur va plus vite pendant le chrono (dixièmes de seconde)
    function rythme() as Void {
        var ms = etat == :maintien ? 100 : (etat == :decompte || etat == :repos) ? 250 : 1000;
        if (ms == cadence && minuteur != null) { return; }
        if (minuteur != null) { minuteur.stop(); }
        minuteur = new Timer.Timer();
        minuteur.start(method(:surTic), ms, true);
        cadence = ms;
    }

    function ecoule() as Number { return System.getTimer() - t0; }   // ms

    function surTic() as Void {
        if (etat == :decompte) {
            var reste = 3 - ecoule() / 1000;
            if (reste != dernierBip && reste > 0) { dernierBip = reste; vibrer(40, 90); }
            if (ecoule() >= 3000) {
                etat = :maintien; t0 = System.getTimer(); recordFete = false; vibrer(100, 250); rythme();
            }
        } else if (etat == :maintien) {
            var sec = ecoule() / 1000;
            var rec = recordEtape();
            if (rec != null && !recordFete && sec > rec) { recordFete = true; vibrer(80, 120); vibrer(80, 120); }
        } else if (etat == :repos) {
            var reste = repos - ecoule() / 1000;
            if (reste != dernierBip) {
                dernierBip = reste;
                if (reste == 10) { vibrer(50, 150); }
                if (reste > 0 && reste <= 3) { vibrer(30, 60); }
            }
            if (reste <= 0) {
                vibrer(100, 400);
                if (Attention has :backlight) { try { Attention.backlight(true); } catch (ex) {} }
                etat = :pret; rythme();
            }
        }
        WatchUi.requestUpdate();
    }

    function vibrer(force as Number, ms as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(force, ms)]); }
    }

    function exo() as Dictionary { return exos[(etapes[idx] as Array)[0] as Number] as Dictionary; }
    function bras() { return (etapes[idx] as Array)[2]; }

    function recordEtape() {
        var e = exo();
        var b = bras();
        return b == null ? e["record"] : "gauche".equals(b) ? e["recordG"] : e["recordD"];
    }

    // --- L'activité Garmin (fréquence cardiaque, calories, durée) : démarrée à la première série
    function demarrerActivite() as Void {
        if (debut != null) { return; }
        debut = Time.now().value();
        if ((Toybox has :ActivityRecording) && session == null) {
            try {
                session = ActivityRecording.createSession({
                    :name => "Coach " + s["nom"],
                    :sport => Activity.SPORT_TRAINING,
                    :subSport => Activity.SUB_SPORT_STRENGTH_TRAINING
                });
                session.start();
            } catch (ex) { session = null; }
        }
    }

    // --- Actions
    function action() as Void {
        if (etat == :pret) {
            demarrerActivite();
            if ("s".equals(exo()["unite"])) {
                etat = :decompte; t0 = System.getTimer(); dernierBip = -1;
            } else {
                etat = :saisie; valeur = valeurParDefaut();
            }
        } else if (etat == :decompte) {
            etat = :pret;   // annulé
        } else if (etat == :maintien) {
            valeur = ecoule() / 1000;
            etat = :saisie; vibrer(60, 120);
        } else if (etat == :saisie) {
            valider();
        } else if (etat == :repos) {
            etat = :pret;   // repos écourté
        } else if (etat == :fin) {
            etat = :rpe;
        } else if (etat == :rpe) {
            enregistrer();
        } else if (etat == :bravo) {
            WatchUi.popView(WatchUi.SLIDE_DOWN);
            return;
        }
        rythme();
        WatchUi.requestUpdate();
    }

    // Dernière valeur faite sur cet exercice, sinon le haut de la cible
    function valeurParDefaut() as Number {
        for (var i = resultats.size() - 1; i >= 0; i--) {
            var r = resultats[i] as Dictionary;
            if (exo()["id"].equals(r["exo"])) { return r["valeur"] as Number; }
        }
        return exo()["max"] as Number;
    }

    function changer(d as Number) as Void {
        if (etat == :saisie) {
            valeur += d;
            if (valeur < 0) { valeur = 0; }
            if (valeur > 999) { valeur = 999; }
        } else if (etat == :rpe) {
            rpe += d;
            if (rpe < 1) { rpe = 1; }
            if (rpe > 10) { rpe = 10; }
        } else if (etat == :repos) {
            repos += d * 15;   // ±15 s
            if (repos < 0) { repos = 0; }
        } else {
            return;
        }
        vibrer(15, 25);
        WatchUi.requestUpdate();
    }

    function valider() as Void {
        var e = exo();
        resultats.add({ "exo" => e["id"], "serie" => (etapes[idx] as Array)[1], "bras" => bras(), "valeur" => valeur });
        var rec = recordEtape();
        if (rec != null && valeur > rec) {
            records.add([e["nom"] + (bras() != null ? " (" + bras() + ")" : ""), valeur, e["unite"]]);
        }
        passer(e["repos"] as Number);
    }

    // Étape suivante (avec repos), ou fin de séance
    function passer(reposSec as Number) as Void {
        var avant = (etapes[idx] as Array)[0];
        idx++;
        if (idx >= etapes.size()) { terminer(); return; }
        if (session != null && avant != (etapes[idx] as Array)[0]) { try { session.addLap(); } catch (ex) {} }
        // Entre bras gauche et bras droit : pas de repos (on enchaîne)
        if ("droit".equals(bras()) && reposSec > 0) { reposSec = 15; }
        if (reposSec > 0) {
            etat = :repos; repos = reposSec; t0 = System.getTimer(); dernierBip = -1;
        } else {
            etat = :pret;
        }
    }

    // Passer tout l'exercice en cours
    function passerExercice() as Void {
        var e = (etapes[idx] as Array)[0];
        while (idx < etapes.size() - 1 && (etapes[idx + 1] as Array)[0] == e) { idx++; }
        passer(0);
        rythme();
        WatchUi.requestUpdate();
    }

    function terminer() as Void {
        idx = etapes.size() - 1;
        etat = resultats.size() > 0 ? :fin : :bravo;
        if (resultats.size() == 0) { abandonner(); return; }
        vibrer(80, 200); vibrer(80, 200);
        rythme();
        WatchUi.requestUpdate();
    }

    function dureeMin() as Number {
        return debut == null ? 0 : (Time.now().value() - debut) / 60;
    }

    function enregistrer() as Void {
        if (enregistree) { return; }
        enregistree = true;
        if (session != null) {
            try { session.stop(); session.save(); } catch (ex) {}
            session = null;
        }
        getApp().coach.envoyerSeance({
            "id" => Lien.aleatoire(Lien.HEX, 24),
            "cle" => s["cle"], "plan" => s["plan"],
            "debut" => debut == null ? Time.now().value() : debut,
            "dureeMin" => dureeMin() < 1 ? 1 : dureeMin(),
            "rpe" => rpe,
            "series" => resultats
        });
        etat = :bravo;
        vibrer(100, 300);
    }

    function abandonner() as Void {
        if (session != null) {
            try { session.stop(); session.discard(); } catch (ex) {}
            session = null;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    function enCours() as Boolean {
        return debut != null && etat != :bravo;
    }

    // --- Dessin
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);
        if (etat == :pret) { dessinerPret(dc); }
        else if (etat == :decompte) { dessinerDecompte(dc); }
        else if (etat == :maintien) { dessinerMaintien(dc); }
        else if (etat == :saisie) { dessinerSaisie(dc); }
        else if (etat == :repos) { dessinerRepos(dc); }
        else if (etat == :fin) { dessinerFin(dc); }
        else if (etat == :rpe) { dessinerRpe(dc); }
        else { dessinerBravo(dc); }
    }

    // Fréquence cardiaque en haut de l'écran (pendant la séance)
    function dessinerCoeur(dc as Dc, cx as Number) as Void {
        var info = Activity.getActivityInfo();
        if (info == null || info.currentHeartRate == null) { return; }
        Icones.coeur(dc, cx - 22, 26, 8, Theme.ROUGE);
        Theme.texte(dc, cx + 6, 26, Graphics.FONT_XTINY, info.currentHeartRate.toString(), Theme.TEXTE);
    }

    // Barre de progression de la séance (arc fin le long du bord)
    function dessinerProgression(dc as Dc, cx as Number, cy as Number) as Void {
        Theme.jauge(dc, cx, cy, cx - 5, 4, Theme.VERT, 230.0, 280.0, idx.toFloat() / etapes.size(), true);
    }

    function cible(e as Dictionary) as String {
        var u = "s".equals(e["unite"]) ? " s" : "reps".equals(e["unite"]) ? " reps" : " essais";
        return (e["min"] == e["max"] ? e["min"].toString() : e["min"].toString() + "-" + e["max"].toString()) + u;
    }

    function dessinerEnTeteEtape(dc as Dc, cx as Number, y as Number) as Void {
        var et = etapes[idx] as Array;
        var e = exo();
        Theme.etiquette(dc, cx, y, "Exo " + ((et[0] as Number) + 1).toString() + "/" + exos.size().toString() + " · Série " + et[1].toString() + "/" + e["series"].toString(), Theme.GRIS);
        if (et[2] != null) {
            Theme.pastille(dc, cx, y + 30, "Bras " + et[2], "gauche".equals(et[2]) ? Theme.VIOLET : Theme.BLEU, false);
        }
    }

    function dessinerPret(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var e = exo();
        dessinerProgression(dc, cx, cy);
        dessinerCoeur(dc, cx);
        dessinerEnTeteEtape(dc, cx, 62);
        // Nom de l'exo : une ligne en grand si ça tient, sinon deux lignes plus petites
        var nom = e["nom"] as String;
        var fn = Graphics.FONT_SMALL;
        var nl = 1;
        if (dc.getTextWidthInPixels(nom, fn) > 290) { fn = Graphics.FONT_TINY; nl = 2; }
        var y = (etapes[idx] as Array)[2] != null ? 112 : 86;
        var hn = dc.getFontHeight(fn) * nl;
        Theme.paragraphe(dc, cx, y + hn / 2, fn, nom, 300, nl, Theme.TEXTE);
        y += hn;
        var hc = dc.getFontHeight(Graphics.FONT_MEDIUM);
        Theme.texte(dc, cx, y + hc / 2, Graphics.FONT_MEDIUM, cible(e), Theme.OR);
        y += hc + 14;
        var bas = cy + 104;   // au-delà : le bouton
        var rec = recordEtape();
        if (rec != null && y < bas) {
            var t = "Record " + rec.toString() + ("s".equals(e["unite"]) ? " s" : "");
            Icones.trophee(dc, cx - dc.getTextWidthInPixels(t, Graphics.FONT_XTINY) / 2 - 6, y, 9, Theme.OR);
            Theme.texte(dc, cx + 10, y, Graphics.FONT_XTINY, t, Theme.OR);
            y += 28;
        }
        if (e["conseil"] != null && y < bas) {
            Theme.paragraphe(dc, cx, y, Graphics.FONT_XTINY, e["conseil"] as String, 260, 1, Theme.GRIS);
        }
        Theme.bouton(dc, cx, cy + 140, 170, "s".equals(e["unite"]) ? "Tenir" : "Fait", Theme.VERT);
    }

    function dessinerDecompte(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var ms = ecoule();
        var reste = 3 - ms / 1000;
        if (reste < 1) { reste = 1; }
        var part = 1.0 - (ms % 1000) / 1000.0;
        Theme.anneau(dc, cx, cy, cx - 20, 14, Theme.OR, part);
        Theme.etiquette(dc, cx, cy - 110, "En position", Theme.GRIS);
        Theme.texte(dc, cx, cy, Graphics.FONT_NUMBER_THAI_HOT, reste.toString(), Theme.OR);
        Theme.paragraphe(dc, cx, cy + 96, Graphics.FONT_XTINY, exo()["nom"] as String, 240, 1, Theme.GRIS);
    }

    function dessinerMaintien(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var e = exo();
        var ms = ecoule();
        var sec = ms / 1000;
        var mini = e["min"] as Number;
        var maxi = e["max"] as Number;
        var rec = recordEtape();
        var but = rec != null && rec > maxi ? rec : maxi;
        var c = sec >= maxi ? Theme.VERT : sec >= mini ? Theme.OR : Theme.BLEU;
        if (recordFete) { c = Theme.OR; }
        Theme.anneau(dc, cx, cy, cx - 18, 16, c, ms.toFloat() / (but * 1000.0));
        // Repère du record sur l'anneau
        if (rec != null && rec > 0) {
            var a = 90.0 - 360.0 * rec.toFloat() / but.toFloat();
            dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(Theme.px(cx, cx - 18, a), Theme.py(cy, cx - 18, a), 5);
        }
        Theme.etiquette(dc, cx, cy - 100, recordFete ? "Nouveau record !" : "Tiens !", recordFete ? Theme.OR : Theme.GRIS);
        Theme.texte(dc, cx, cy - 4, Graphics.FONT_NUMBER_THAI_HOT, sec.toString(), Theme.TEXTE);
        Theme.texte(dc, cx, cy + 62, Graphics.FONT_SMALL, "," + ((ms % 1000) / 100).toString() + " s", Theme.GRIS);
        Theme.texte(dc, cx, cy + 112, Graphics.FONT_XTINY, rec != null ? "Objectif " + cible(e) + " · rec. " + rec.toString() : "Objectif " + cible(e), c);
    }

    function dessinerSaisie(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var e = exo();
        var unite = "s".equals(e["unite"]) ? "secondes" : "reps".equals(e["unite"]) ? "répétitions" : "essais réussis";
        Theme.etiquette(dc, cx, 58, "Résultat", Theme.GRIS);
        Theme.paragraphe(dc, cx, 90, Graphics.FONT_XTINY, e["nom"] as String, 280, 1, Theme.TEXTE);
        Icones.chevron(dc, cx, cy - 78, 14, Theme.GRIS, true);
        var rec = recordEtape();
        var c = rec != null && valeur > rec ? Theme.OR : valeur >= (e["min"] as Number) ? Theme.VERT : Theme.TEXTE;
        Theme.texte(dc, cx, cy - 8, Graphics.FONT_NUMBER_THAI_HOT, valeur.toString(), c);
        Theme.texte(dc, cx, cy + 50, Graphics.FONT_XTINY, rec != null && valeur > rec ? unite + " · record !" : unite, rec != null && valeur > rec ? Theme.OR : Theme.GRIS);
        Icones.chevron(dc, cx, cy + 80, 14, Theme.GRIS, false);
        Theme.bouton(dc, cx, cy + 140, 170, "Valider", Theme.VERT);
    }

    function dessinerRepos(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var ms = ecoule();
        var reste = repos * 1000 - ms;
        if (reste < 0) { reste = 0; }
        Theme.anneau(dc, cx, cy, cx - 18, 14, reste <= 10000 ? Theme.OR : Theme.BLEU, repos == 0 ? 0.0 : reste.toFloat() / (repos * 1000.0));
        dessinerCoeur(dc, cx);
        Theme.etiquette(dc, cx, cy - 104, "Repos", Theme.GRIS);
        Theme.texte(dc, cx, cy - 32, Graphics.FONT_NUMBER_HOT, Theme.minSec((reste + 999) / 1000), Theme.TEXTE);
        // La suite
        var e = exo();
        var et = etapes[idx] as Array;
        Theme.etiquette(dc, cx, cy + 20, "Ensuite", Theme.GRIS);
        Theme.paragraphe(dc, cx, cy + 48, Graphics.FONT_XTINY, e["nom"] as String, 280, 1, Theme.TEXTE);
        Theme.texte(dc, cx, cy + 76, Graphics.FONT_XTINY, "Série " + et[1].toString() + (et[2] != null ? " · " + et[2] : "") + " · " + cible(e), Theme.OR);
        Theme.texte(dc, cx, cy + 110, Graphics.FONT_XTINY, "Touche = passer", Theme.sombre(Theme.GRIS, 0.8));
    }

    function dessinerFin(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var tenu = 0;
        var reps = 0;
        for (var i = 0; i < resultats.size(); i++) {
            var r = resultats[i] as Dictionary;
            var e = null;
            for (var k = 0; k < exos.size(); k++) { if ((exos[k] as Dictionary)["id"].equals(r["exo"])) { e = exos[k]; } }
            if (e != null && "s".equals(e["unite"])) { tenu += r["valeur"] as Number; } else { reps += r["valeur"] as Number; }
        }
        Theme.anneau(dc, cx, cy, cx - 14, 8, records.size() > 0 ? Theme.OR : Theme.VERT, 1.0);
        Theme.etiquette(dc, cx, 64, "Terminé !", Theme.GRIS);
        Theme.texte(dc, cx, cy - 66, Graphics.FONT_NUMBER_MEDIUM, dureeMin().toString(), Theme.TEXTE);
        Theme.etiquette(dc, cx, cy - 26, "minutes", Theme.GRIS);
        var n = resultats.size();
        Theme.texte(dc, cx, cy + 6, Graphics.FONT_XTINY, n.toString() + " série" + (n > 1 ? "s" : "") + " · " + tenu.toString() + " s · " + reps.toString() + " reps", Theme.TEXTE);
        var y = cy + 32;
        for (var i = 0; i < records.size() && i < 2; i++) {
            var r = records[i] as Array;
            var f = Graphics.FONT_XTINY;
            var t = r[0] + " : " + r[1].toString() + ("s".equals(r[2]) ? " s" : "");
            var court = Graphics.fitTextToArea(t, f, 220, dc.getFontHeight(f) + 4, true);
            if (court != null) { t = court; }
            var l = dc.getTextWidthInPixels(t, f);
            Icones.trophee(dc, cx - l / 2 - 6, y, 9, Theme.OR);
            Theme.texte(dc, cx + 10, y, f, t, Theme.OR);
            y += 26;
        }
        if (records.size() == 0) { Theme.texte(dc, cx, y + 8, Graphics.FONT_XTINY, "Du travail propre", Theme.GRIS); }
        Theme.bouton(dc, cx, cy + 122, 170, "Suivant", Theme.VERT);
    }

    function dessinerRpe(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var c = rpe <= 4 ? Theme.VERT : rpe <= 7 ? Theme.OR : Theme.ROUGE;
        var mots = ["", "Très facile", "Facile", "Facile", "Modéré", "Modéré", "Soutenu", "Dur", "Très dur", "Extrême", "Max absolu"];
        Theme.etiquette(dc, cx, 112, "Effort ressenti", Theme.GRIS);
        // Les 10 crans en arc, le long du haut de l'écran (de gauche à droite)
        for (var i = 1; i <= 10; i++) {
            var a = 150.0 - (i - 1) * 13.33;
            var ci = i <= 4 ? Theme.VERT : i <= 7 ? Theme.OR : Theme.ROUGE;
            dc.setColor(i <= rpe ? ci : Theme.PISTE, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(Theme.px(cx, cx - 16, a), Theme.py(cy, cx - 16, a), i == rpe ? 9 : 6);
        }
        Icones.chevron(dc, cx, cy - 50, 14, Theme.GRIS, true);
        Theme.texte(dc, cx, cy - 2, Graphics.FONT_NUMBER_HOT, rpe.toString(), c);
        Theme.texte(dc, cx, cy + 50, Graphics.FONT_SMALL, mots[rpe], c);
        Icones.chevron(dc, cx, cy + 82, 14, Theme.GRIS, false);
        Theme.bouton(dc, cx, cy + 140, 190, "Enregistrer", Theme.VERT);
    }

    function dessinerBravo(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var c = records.size() > 0 ? Theme.OR : Theme.VERT;
        Theme.anneau(dc, cx, cy - 34, 64, 12, c, 1.0);
        if (records.size() > 0) { Icones.trophee(dc, cx, cy - 30, 26, Theme.OR); } else { Icones.coche(dc, cx, cy - 34, 26, Theme.VERT); }
        Theme.texte(dc, cx, cy + 58, Graphics.FONT_MEDIUM, records.size() > 0 ? "Record battu !" : "Bien joué !", Theme.TEXTE);
        var attente = getApp().coach.nbEnAttente() > 0;
        Theme.texte(dc, cx, cy + 96, Graphics.FONT_XTINY, attente ? "Envoi dès que le téléphone est là" : "Activité Garmin + app à jour", Theme.GRIS);
    }
}

class DelegueSeance extends WatchUi.BehaviorDelegate {
    var vue;

    function initialize(v as VueSeance) {
        BehaviorDelegate.initialize();
        vue = v;
    }

    function onSelect() as Boolean { vue.action(); return true; }
    function onNextPage() as Boolean { vue.changer(1); return true; }
    function onPreviousPage() as Boolean { vue.changer(-1); return true; }

    function onTap(e as WatchUi.ClickEvent) as Boolean {
        var y = e.getCoordinates()[1];
        var h = System.getDeviceSettings().screenHeight;
        var et = vue.etat;
        // Sur les écrans avec chevrons : haut = +1, bas = −1, bouton = valider
        if (et == :saisie || et == :rpe) {
            if (y < h / 2 - 50) { vue.changer(1); return true; }
            if (y > h / 2 + 50 && y < h / 2 + 108) { vue.changer(-1); return true; }
        }
        vue.action();
        return true;
    }

    // Retour : menu pause pendant la séance (pour ne jamais la perdre par erreur)
    function onBack() as Boolean {
        if (!vue.enCours()) {
            if (vue.etat == :bravo) { WatchUi.popView(WatchUi.SLIDE_DOWN); return true; }
            return false;
        }
        var menu = new WatchUi.Menu2({ :title => "Pause" });
        menu.addItem(new WatchUi.MenuItem("Reprendre", null, :reprendre, null));
        menu.addItem(new WatchUi.MenuItem("Passer l'exercice", null, :passer, null));
        menu.addItem(new WatchUi.MenuItem("Terminer la séance", "et enregistrer", :terminer, null));
        menu.addItem(new WatchUi.MenuItem("Abandonner", "rien n'est gardé", :abandonner, null));
        WatchUi.pushView(menu, new DeleguePause(vue), WatchUi.SLIDE_UP);
        return true;
    }

    function onMenu() as Boolean { return onBack(); }
}

class DeleguePause extends WatchUi.Menu2InputDelegate {
    var vue;

    function initialize(v as VueSeance) {
        Menu2InputDelegate.initialize();
        vue = v;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :passer) { vue.passerExercice(); }
        else if (id == :terminer) { vue.terminer(); }
        else if (id == :abandonner) { vue.abandonner(); }
    }
}
