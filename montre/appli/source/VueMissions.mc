// Garmin Coach - les missions du jour au poignet : une mission par carte, glisse pour passer, touche pour cocher.
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

class VueMissions extends WatchUi.View {
    var i = 0;
    var pop = 0.0;          // petite animation quand tu coches
    var fete = false;       // journée parfaite !
    var minuteur = null;

    function initialize() {
        View.initialize();
        // On commence par la première mission pas encore faite
        var l = liste();
        for (var k = 0; k < l.size(); k++) {
            var m = l[k] as Dictionary;
            if (m["fait"] != true && m["auto"] != true) { i = k; break; }
        }
    }

    function onHide() as Void { if (minuteur != null) { minuteur.stop(); minuteur = null; } }

    function liste() as Array {
        var p = getApp().coach.paquet;
        return p != null && p["missions"] instanceof Array ? p["missions"] as Array : [];
    }

    function faites() as Number {
        var l = liste();
        var n = 0;
        for (var k = 0; k < l.size(); k++) { if ((l[k] as Dictionary)["fait"] == true) { n++; } }
        return n;
    }

    function changer(d as Number) as Void {
        var n = liste().size();
        if (n == 0) { return; }
        i = (i + d + n) % n;
        fete = false;
        WatchUi.requestUpdate();
    }

    function basculer() as Void {
        var l = liste();
        if (l.size() == 0) { return; }
        if (fete) { fete = false; WatchUi.requestUpdate(); return; }
        var m = l[i] as Dictionary;
        if (m["auto"] == true) {
            if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(20, 40)]); }
            return;   // validée toute seule (QCM, séance, montre...)
        }
        var fait = m["fait"] != true;
        getApp().coach.cocher(m["id"] as String, fait);
        if (Attention has :vibrate) {
            Attention.vibrate(fait ? [new Attention.VibeProfile(50, 60), new Attention.VibeProfile(0, 60), new Attention.VibeProfile(80, 120)] : [new Attention.VibeProfile(25, 50)]);
        }
        if (fait && faites() == l.size()) {
            fete = true;
            if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(100, 200), new Attention.VibeProfile(0, 100), new Attention.VibeProfile(100, 200), new Attention.VibeProfile(0, 100), new Attention.VibeProfile(100, 400)]); }
        }
        if (fait) {
            pop = 1.0;
            if (minuteur == null) { minuteur = new Timer.Timer(); }
            minuteur.start(method(:surTic), 40, true);
        }
        WatchUi.requestUpdate();
    }

    function surTic() as Void {
        pop -= 0.12;
        if (pop <= 0.0) { pop = 0.0; minuteur.stop(); }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);
        var l = liste();
        var n = l.size();
        if (n == 0) {
            Theme.texte(dc, cx, cy, Graphics.FONT_SMALL, "Aucune mission", Theme.GRIS);
            return;
        }
        var f = faites();
        // Progression de la journée tout autour de l'écran
        Theme.anneau(dc, cx, cy, cx - 8, 8, f == n ? Theme.OR : Theme.VERT, f.toFloat() / n);

        if (fete) {
            Icones.trophee(dc, cx, cy - 60, 34, Theme.OR);
            Theme.texte(dc, cx, cy + 20, Graphics.FONT_MEDIUM, "Journée parfaite !", Theme.OR);
            Theme.texte(dc, cx, cy + 60, Graphics.FONT_XTINY, n.toString() + "/" + n.toString() + " · +25 XP bonus", Theme.TEXTE);
            return;
        }

        var m = l[i] as Dictionary;
        var cc = Theme.couleurCategorie(m["categorie"]);
        Theme.etiquette(dc, cx, 66, "Mission " + (i + 1).toString() + "/" + n.toString(), Theme.GRIS);
        // Catégorie (pastille de couleur)
        Theme.pastille(dc, cx, 100, (m["categorie"] == null ? "" : m["categorie"]) as String, cc, false);
        // Titre
        Theme.paragraphe(dc, cx, cy - 8, Graphics.FONT_MEDIUM, m["titre"] as String, 300, 2, m["fait"] == true ? Theme.GRIS : Theme.TEXTE);

        // Le gros bouton coche
        var by = cy + 92;
        var r = 34 + (pop * 10).toNumber();
        if (m["fait"] == true) {
            dc.setColor(Theme.VERT, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(cx, by, r);
            Icones.coche(dc, cx, by, 16, Theme.FOND);
        } else {
            dc.setColor(Theme.sombre(Theme.VERT, 0.18), Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(cx, by, r);
            dc.setColor(Theme.VERT, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(3);
            dc.drawCircle(cx, by, r);
            dc.setPenWidth(1);
        }
        if (m["auto"] == true) {
            Theme.texte(dc, cx, by + 52, Graphics.FONT_XTINY, m["fait"] == true ? "validée toute seule" : "se valide toute seule", Theme.GRIS);
        }
    }
}

class DelegueMissions extends WatchUi.BehaviorDelegate {
    var vue;

    function initialize(v as VueMissions) {
        BehaviorDelegate.initialize();
        vue = v;
    }

    function onNextPage() as Boolean { vue.changer(1); return true; }
    function onPreviousPage() as Boolean { vue.changer(-1); return true; }
    function onSelect() as Boolean { vue.basculer(); return true; }
    function onTap(e as WatchUi.ClickEvent) as Boolean { vue.basculer(); return true; }
}
