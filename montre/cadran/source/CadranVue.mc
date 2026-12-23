// Garmin Coach - le dessin du cadran (écran AMOLED 390 × 390).
//
//        ╭── RÉCUP (arc du haut, couleur de ta forme) ──╮
//       VEN. 4 DÉC.
//          17:42            ← l'heure
//      ⚡ 64    ♥ 58        ← énergie (Body Battery) et cœur, mesurés à l'instant par la montre
//  SOMMEIL (arc bas gauche)        EFFORT (arc bas droit, 0-21)
//      🏋 OAH 2 17h45  /  ☾ lit 23h35
//        ◆◆◆ (pierre) ◇◇◇     ← ta pierre, et un éclat par mission du jour
//
// En veille (écran toujours allumé) : juste l'heure et des anneaux fins, qui se décalent un peu
// chaque minute pour protéger l'écran AMOLED (règle Garmin : moins de 10 % de pixels allumés).
import Toybox.Activity;
import Toybox.ActivityMonitor;
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;

class CadranVue extends WatchUi.WatchFace {
    var veille = false;

    // Les 3 arcs du bord : début (degrés), longueur
    const R_DEBUT = 138.0;   // récup : en haut
    const S_DEBUT = 258.0;   // sommeil : en bas à gauche
    const E_DEBUT = 18.0;    // effort : en bas à droite
    const LONGUEUR = 96.0;

    function initialize() {
        WatchFace.initialize();
    }

    function onEnterSleep() as Void { veille = true; WatchUi.requestUpdate(); }
    function onExitSleep() as Void { veille = false; WatchUi.requestUpdate(); }

    function donnees() {
        if (!Lien.associe()) { return null; }
        return Storage.getValue("fond");
    }

    // Body Battery mesurée par la montre (la plus récente)
    function energie() {
        if ((Toybox has :SensorHistory) && (SensorHistory has :getBodyBatteryHistory)) {
            var it = SensorHistory.getBodyBatteryHistory({ :period => 1, :order => SensorHistory.ORDER_NEWEST_FIRST });
            if (it != null) {
                var s = it.next();
                if (s != null && s.data != null) { return s.data.toNumber(); }
            }
        }
        var p = donnees();
        return p != null ? p["energie"] : null;
    }

    function coeur() {
        var info = Activity.getActivityInfo();
        if (info != null && info.currentHeartRate != null) { return info.currentHeartRate; }
        if ((Toybox has :SensorHistory) && (SensorHistory has :getHeartRateHistory)) {
            var it = SensorHistory.getHeartRateHistory({ :period => 1, :order => SensorHistory.ORDER_NEWEST_FIRST });
            if (it != null) {
                var s = it.next();
                if (s != null && s.data != null) { return s.data.toNumber(); }
            }
        }
        return null;
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);
        if (veille) { dessinerVeille(dc); } else { dessinerNormal(dc); }
    }

    function heureTexte() as String {
        var t = System.getClockTime();
        var h = t.hour;
        if (!System.getDeviceSettings().is24Hour) { h = h % 12; if (h == 0) { h = 12; } }
        return h.format("%02d") + ":" + t.min.format("%02d");
    }

    function dessinerNormal(dc as Dc) as Void {
        var w = dc.getWidth();
        var cx = w / 2;
        var cy = dc.getHeight() / 2;
        var rb = cx - 12;     // rayon des arcs du bord
        var p = donnees();

        // --- Les 3 arcs
        var recup = p != null ? p["recup"] : null;
        var cr = Theme.couleurRecup(p != null ? p["couleur"] : null);
        var so = p != null ? p["sommeil"] : null;
        var ef = p != null ? p["effort"] : null;
        Theme.jauge(dc, cx, cy, rb, 12, cr, R_DEBUT, LONGUEUR, recup == null ? 0.0 : recup.toFloat() / 100.0, true);
        Theme.jauge(dc, cx, cy, rb, 12, Theme.VIOLET, S_DEBUT, LONGUEUR, so == null ? 0.0 : so.toFloat() / 100.0, true);
        Theme.jauge(dc, cx, cy, rb, 12, Theme.BLEU, E_DEBUT, LONGUEUR, ef == null ? 0.0 : ef.toFloat() / 21.0, true);
        // Valeurs, juste à l'intérieur de chaque arc
        var ri = rb - 34;
        Theme.texte(dc, cx, cy - ri, Graphics.FONT_XTINY, recup == null ? "--" : recup.toString(), cr);
        Theme.texte(dc, Theme.px(cx, ri, 199.0), Theme.py(cy, ri, 199.0), Graphics.FONT_XTINY, so == null ? "--" : so.toString() + "%", Theme.VIOLET);
        Theme.texte(dc, Theme.px(cx, ri, 341.0), Theme.py(cy, ri, 341.0), Graphics.FONT_XTINY, ef == null ? "--" : ef.toFloat().format("%.1f"), Theme.BLEU);

        // --- Date et heure
        var info = Gregorian.info(Time.now(), Time.FORMAT_MEDIUM);
        Theme.texte(dc, cx, cy - 92, Graphics.FONT_XTINY, (info.day_of_week.toString() + " " + info.day.toString() + " " + info.month.toString()).toUpper(), Theme.GRIS);
        Theme.texte(dc, cx, cy - 22, Graphics.FONT_NUMBER_THAI_HOT, heureTexte(), Theme.TEXTE);

        // --- Énergie et cœur, en direct
        var y = cy + 46;
        var en = energie();
        var bpm = coeur();
        var ce = Theme.couleurEnergie(en);
        var f = Graphics.FONT_SMALL;
        Icones.eclair(dc, cx - 70, y, 10, ce);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx - 54, y, f, en == null ? "--" : en.toString(), Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        Icones.coeur(dc, cx + 20, y, 9, Theme.ROUGE);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx + 36, y, f, bpm == null ? "--" : bpm.toString(), Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        // --- Bas : la prochaine chose à faire (séance, sinon coucher) + missions
        if (p == null) {
            if (!Lien.associe()) {
                Theme.texte(dc, cx, cy + 92, Graphics.FONT_XTINY, "Code " + Lien.codeAffiche(), Theme.OR);
                Theme.texte(dc, cx, cy + 118, Graphics.FONT_XTINY, "App > Profil > Ma montre", Theme.GRIS);
            }
            return;
        }
        var maintenant = System.getClockTime().hour * 60 + System.getClockTime().min;
        var y2 = cy + 84;
        var deb = p["debutSeance"];
        if (p["seance"] != null && p["seanceFaite"] != true && deb != null && maintenant < (deb as Number) + 120) {
            ligne(dc, cx, y2, :haltere, p["seance"].toString() + (p["horaire"] != null ? "  " + p["horaire"] : ""), Theme.BLEU);
        } else if (p["coucher"] != null) {
            ligne(dc, cx, y2, :lune, "Lit " + Theme.heure(p["coucher"]), Theme.VIOLET);
        }
        var n = p["missions"];
        var faites = p["missionsFaites"];
        if (n != null && faites != null) {
            missions(dc, cx, cy + 134, faites as Number, n as Number, Theme.couleurPierre(p["pierre"]));
        }
        Pierre.dessiner(dc, cx, cy + 134, p["pierre"]);
    }

    // Les missions du jour autour de la pierre : un éclat plein par mission faite, dans l'ordre de gauche à droite
    function missions(dc as Dc, cx as Number, y as Number, faites as Number, n as Number, couleur as Number) as Void {
        if (n > 8) { n = 8; }
        var gauche = (n + 1) / 2;
        for (var i = 0; i < n; i++) {
            var x = i < gauche ? cx - 46 - (gauche - 1 - i) * 17 : cx + 46 + (i - gauche) * 17;
            Pierre.eclat(dc, x, y, couleur, i < faites);
        }
    }

    // Une ligne "icône + texte" centrée
    function ligne(dc as Dc, cx as Number, y as Number, icone as Symbol, t as String, couleur as Number) as Void {
        var f = Graphics.FONT_XTINY;
        var l = dc.getTextWidthInPixels(t, f) + 22;
        var x = cx - l / 2;
        if (icone == :haltere) { Icones.haltere(dc, x + 8, y, 9, couleur); }
        else { Icones.lune(dc, x + 8, y, 8, couleur); }
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + 22, y, f, t, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Veille : très peu de pixels, légèrement déplacés chaque minute
    function dessinerVeille(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var m = System.getClockTime().min;
        var dx = (m % 5) * 3 - 6;
        var dy = ((m / 5) % 5) * 3 - 6;
        var p = donnees();
        var rb = cx - 16;
        if (p != null) {
            var recup = p["recup"];
            var so = p["sommeil"];
            var ef = p["effort"];
            Theme.jauge(dc, cx + dx, cy + dy, rb, 3, Theme.sombre(Theme.couleurRecup(p["couleur"]), 0.6), R_DEBUT, LONGUEUR, recup == null ? 0.0 : recup.toFloat() / 100.0, false);
            Theme.jauge(dc, cx + dx, cy + dy, rb, 3, Theme.sombre(Theme.VIOLET, 0.6), S_DEBUT, LONGUEUR, so == null ? 0.0 : so.toFloat() / 100.0, false);
            Theme.jauge(dc, cx + dx, cy + dy, rb, 3, Theme.sombre(Theme.BLEU, 0.6), E_DEBUT, LONGUEUR, ef == null ? 0.0 : ef.toFloat() / 21.0, false);
        }
        Theme.texte(dc, cx + dx, cy - 10 + dy, Graphics.FONT_NUMBER_HOT, heureTexte(), 0x9A9EA6);
    }
}
