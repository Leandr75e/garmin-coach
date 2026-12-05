// Garmin Coach - le QCM du matin au poignet, en 30 secondes (une question par écran).
// Glisse (ou touche les flèches) pour changer, touche le milieu / le bouton pour valider.
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class VueQcm extends WatchUi.View {
    var questions = [];     // [cle, titre, choix (Array), valeurs (Array), couleurs (Array)]
    var q = 0;
    var choix = {};         // cle → index choisi
    var fini = false;

    const ROUGE_VERT = [0xF0697A, 0xF0A35E, 0xE6C178, 0x9FD9B0, 0x3DDC97];

    function initialize(p as Dictionary) {
        View.initialize();
        var v = p["qcmValeurs"];
        questions.add(["energie", "Énergie ce matin", ["Vidé", "Fatigué", "Moyen", "Bien", "À fond"], [1, 2, 3, 4, 5], ROUGE_VERT]);
        questions.add(["moral", "Stress / moral", ["Au plus bas", "Tendu", "Neutre", "Serein", "Au top"], [1, 2, 3, 4, 5], ROUGE_VERT]);
        questions.add(["douleur", "Courbatures, douleurs ?", ["Aucune", "Poignets", "Coudes", "Épaules", "Dos", "Jambes", "Autre"],
            [null, "poignets", "coudes", "épaules", "dos", "jambes", "autre"], null]);
        questions.add(["alcool", "Alcool hier soir", ["0 verre", "1 verre", "2 verres", "3 verres", "4 verres", "5 verres", "6 et +"], [0, 1, 2, 3, 4, 5, 6], null]);
        if (p["qcmHier"] instanceof Dictionary) {
            questions.add(["rpe", "Effort de ta séance d'hier", ["1 · très facile", "2 · facile", "3 · facile", "4 · modéré", "5 · modéré", "6 · soutenu", "7 · dur", "8 · très dur", "9 · extrême", "10 · max"],
                [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], null]);
            choix["rpe"] = ((p["qcmHier"] as Dictionary)["rpe"] as Number) - 1;
        }
        // Valeurs par défaut (ou celles déjà remplies sur le téléphone)
        choix["energie"] = v instanceof Dictionary && v["energie"] != null ? (v["energie"] as Number) - 1 : 2;
        choix["moral"] = v instanceof Dictionary && v["moral"] != null ? (v["moral"] as Number) - 1 : 2;
        choix["douleur"] = 0;
        choix["intensite"] = 2;
        choix["alcool"] = 0;
    }

    function question() as Array { return questions[q] as Array; }

    function changer(d as Number) as Void {
        if (fini) { return; }
        var qu = question();
        var n = (qu[2] as Array).size();
        var cle = qu[0];
        var x = (choix[cle] as Number) + d;
        if (x < 0) { x = 0; }
        if (x >= n) { x = n - 1; }
        choix[cle] = x;
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(15, 25)]); }
        WatchUi.requestUpdate();
    }

    function suivant() as Void {
        if (fini) { WatchUi.popView(WatchUi.SLIDE_DOWN); return; }
        var cle = question()[0];
        // Une douleur choisie : on demande son intensité juste après
        if ("douleur".equals(cle) && (choix["douleur"] as Number) > 0 && !aQuestion("intensite")) {
            questions.add(null);
            for (var k = questions.size() - 1; k > q + 1; k--) { questions[k] = questions[k - 1]; }
            questions[q + 1] = ["intensite", "Intensité de la douleur", ["1 · gêne", "2", "3", "4 · ça tire", "5", "6", "7 · ça fait mal", "8", "9", "10 · insupportable"], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], null];
        } else if ("douleur".equals(cle) && (choix["douleur"] as Number) == 0 && aQuestion("intensite")) {
            questions.remove(questions[q + 1]);
        }
        if (q < questions.size() - 1) {
            q++;
            if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(30, 40)]); }
        } else {
            envoyer();
        }
        WatchUi.requestUpdate();
    }

    function precedent() as Boolean {
        if (fini || q == 0) { return false; }
        q--;
        WatchUi.requestUpdate();
        return true;
    }

    function aQuestion(cle as String) as Boolean {
        for (var k = 0; k < questions.size(); k++) {
            if (questions[k] != null && cle.equals((questions[k] as Array)[0])) { return true; }
        }
        return false;
    }

    function valeurDe(cle as String) {
        for (var k = 0; k < questions.size(); k++) {
            var qu = questions[k] as Array;
            if (cle.equals(qu[0])) { return (qu[3] as Array)[choix[cle] as Number]; }
        }
        return null;
    }

    function envoyer() as Void {
        var r = {
            "energie" => valeurDe("energie"),
            "moral" => valeurDe("moral"),
            "douleur" => valeurDe("douleur"),
            "alcool" => valeurDe("alcool")
        };
        if (aQuestion("intensite")) { r["intensite"] = valeurDe("intensite"); }
        if (aQuestion("rpe")) { r["rpe"] = valeurDe("rpe"); }
        getApp().coach.envoyerQcm(r);
        fini = true;
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(60, 100), new Attention.VibeProfile(0, 60), new Attention.VibeProfile(90, 200)]); }
    }

    function onUpdate(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);

        if (fini) {
            Theme.anneau(dc, cx, cy - 34, 62, 12, Theme.VERT, 1.0);
            Icones.coche(dc, cx, cy - 34, 24, Theme.VERT);
            Theme.texte(dc, cx, cy + 56, Graphics.FONT_MEDIUM, "QCM rempli", Theme.TEXTE);
            Theme.texte(dc, cx, cy + 94, Graphics.FONT_XTINY, "Tes conseils du jour sont prêts", Theme.GRIS);
            return;
        }

        // Avancement : un arc par question le long du haut
        var n = questions.size();
        for (var k = 0; k < n; k++) {
            var a = 90.0 + (n - 1) * 8.0 - k * 16.0;
            Theme.jauge(dc, cx, cy, cx - 10, 6, k <= q ? Theme.OR : Theme.LIGNE, a + 6.0, 12.0, 1.0, false);
        }

        var qu = question();
        var liste = qu[2] as Array;
        var i = choix[qu[0]] as Number;
        var couleurs = qu[4];
        var c = couleurs != null ? (couleurs as Array)[i] as Number : Theme.TEXTE;
        if ("douleur".equals(qu[0])) { c = i == 0 ? Theme.VERT : Theme.ORANGE; }
        if ("alcool".equals(qu[0])) { c = i == 0 ? Theme.VERT : i <= 2 ? Theme.OR : Theme.ROUGE; }
        if ("rpe".equals(qu[0]) || "intensite".equals(qu[0])) { c = i <= 3 ? Theme.VERT : i <= 6 ? Theme.OR : Theme.ROUGE; }

        Theme.etiquette(dc, cx, 58, "Question " + (q + 1).toString() + "/" + n.toString(), Theme.GRIS);
        Theme.paragraphe(dc, cx, 94, Graphics.FONT_SMALL, qu[1] as String, 300, 1, Theme.TEXTE);
        // La roue : choix suivant (au-dessus) et précédent (en dessous), en petit et estompés
        if (i < liste.size() - 1) { Theme.texte(dc, cx, cy - 58, Graphics.FONT_XTINY, liste[i + 1] as String, Theme.sombre(Theme.GRIS, 0.6)); }
        Icones.chevron(dc, cx, cy - 34, 12, i < liste.size() - 1 ? Theme.GRIS : Theme.PISTE, true);
        Theme.texte(dc, cx, cy + 8, Graphics.FONT_LARGE, liste[i] as String, c);
        Icones.chevron(dc, cx, cy + 50, 12, i > 0 ? Theme.GRIS : Theme.PISTE, false);
        if (i > 0) { Theme.texte(dc, cx, cy + 76, Graphics.FONT_XTINY, liste[i - 1] as String, Theme.sombre(Theme.GRIS, 0.6)); }
        Theme.bouton(dc, cx, cy + 128, 170, q == n - 1 ? "Envoyer" : "Suivant", q == n - 1 ? Theme.VERT : Theme.OR);
    }
}

class DelegueQcm extends WatchUi.BehaviorDelegate {
    var vue;

    function initialize(v as VueQcm) {
        BehaviorDelegate.initialize();
        vue = v;
    }

    // Glisser vers le haut = choix suivant (comme une roue)
    function onNextPage() as Boolean { vue.changer(1); return true; }
    function onPreviousPage() as Boolean { vue.changer(-1); return true; }
    function onSelect() as Boolean { vue.suivant(); return true; }
    function onBack() as Boolean { return vue.precedent(); }

    function onTap(e as WatchUi.ClickEvent) as Boolean {
        var y = e.getCoordinates()[1];
        var h = System.getDeviceSettings().screenHeight;
        if (!vue.fini && y < h / 2 - 30 && y > 120) { vue.changer(1); return true; }
        if (!vue.fini && y > h / 2 + 24 && y < h / 2 + 96) { vue.changer(-1); return true; }
        vue.suivant();
        return true;
    }
}
