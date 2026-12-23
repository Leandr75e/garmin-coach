// Garmin Coach - le glance (la petite carte de la liste des widgets) :
//   GARMIN COACH
//   82 · 3/6 · lit 23h35          (récup en couleur, missions, coucher / séance)
//   ▬▬▬ ▬▬▬ ▬▬▬                    (récup, sommeil, effort en 3 petites barres)
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

(:glance)
class CoachGlance extends WatchUi.GlanceView {
    function initialize() {
        GlanceView.initialize();
    }

    // Les données les plus récentes : celles de la tâche de fond ou celles de l'appli
    function donnees() {
        var a = Storage.getValue("fond");
        var b = Storage.getValue("paquet");
        var ta = Storage.getValue("fondLe");
        var tb = Storage.getValue("paquetLe");
        if (a == null) { return b; }
        if (b == null) { return a; }
        return (ta != null && tb != null && (ta as Number) > (tb as Number)) ? a : b;
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var f = Graphics.FONT_GLANCE;
        var fh = dc.getFontHeight(f);
        var y1 = h / 2 - fh / 2 - 6;
        var y2 = h / 2 + fh / 2 - 6;
        Theme.lisser(dc);
        var p = donnees();
        dc.setColor(p == null ? Theme.GRIS : Theme.couleurPierre(p["pierre"]), Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, y1, f, "GARMIN COACH", Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        if (p == null || Storage.getValue("associe") != true) {
            dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(0, y2, f, "À associer", Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
            return;
        }

        // Ligne 2 : récup (en couleur) puis missions et la prochaine chose à faire
        var recup = p["recup"];
        var cr = Theme.couleurRecup(p["couleur"]);
        var t1 = recup == null ? "--" : recup.toString();
        dc.setColor(cr, Graphics.COLOR_TRANSPARENT);
        dc.drawText(0, y2, f, t1, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        var x = dc.getTextWidthInPixels(t1, f);
        var n = p["missions"] instanceof Array ? (p["missions"] as Array).size() : p["missions"];
        var reste = " · " + (p["missionsFaites"] == null ? "0" : p["missionsFaites"].toString()) + "/" + (n == null ? "-" : n.toString());
        var suite = "";
        if (p["seance"] != null && p["seanceFaite"] != true) {
            var s = p["seance"];
            suite = " · " + (s instanceof Dictionary ? (s as Dictionary)["nom"] : s).toString();
        } else if (p["coucher"] != null) {
            suite = " · lit " + Theme.heure(p["coucher"]);
        }
        if (x + dc.getTextWidthInPixels(reste + suite, f) <= w) { reste += suite; }
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y2, f, reste, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        // 3 petites barres : récup, sommeil, effort
        var yb = y2 + fh / 2 + 6;
        var lb = (w - 16) / 3;
        var so = p["sommeil"];
        var ef = p["effort"];
        barre(dc, 0, yb, lb, cr, recup == null ? 0.0 : recup.toFloat() / 100.0);
        barre(dc, lb + 8, yb, lb, Theme.VIOLET, so == null ? 0.0 : so.toFloat() / 100.0);
        barre(dc, 2 * (lb + 8), yb, lb, Theme.BLEU, ef == null ? 0.0 : ef.toFloat() / 21.0);
    }

    function barre(dc as Dc, x as Number, y as Number, l as Number, c as Number, part as Float) as Void {
        if (part > 1.0) { part = 1.0; }
        dc.setColor(Theme.sombre(c, 0.25), Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x, y, l, 6, 3);
        if (part > 0.0) {
            dc.setColor(c, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x, y, (l * part).toNumber() < 6 ? 6 : (l * part).toNumber(), 6, 3);
        }
    }
}
