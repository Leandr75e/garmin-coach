// Garmin Coach - l'accueil de l'appli montre : 4 pages qu'on fait défiler (comme les widgets Garmin)
//   0. Aujourd'hui : tes 3 anneaux (sommeil, récup + énergie, effort), coucher, missions
//   1. Séance du jour (adaptée à ta forme) → l'enregistrer (chrono actif / repos), même un jour de repos
//   2. Missions du jour → cocher
//   3. QCM du matin → répondre en 30 s
import Toybox.Activity;
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.SensorHistory;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.Timer;
import Toybox.WatchUi;

class VueAccueil extends WatchUi.View {
    var page = 0;
    const PAGES = 4;
    var anim = 0.0;        // 0 → 1 : les anneaux se remplissent à l'ouverture
    var minuteur = null;
    var rappelVisible = false;
    var debutRappel = 0;

    function initialize() {
        View.initialize();
    }

    function coach() as Coach {
        return getApp().coach as Coach;
    }

    function onShow() as Void {
        var c = coach();
        c.surAssociation = method(:surDissociee);
        var age = c.age();
        if (age == null || age >= 2 || !c.duJour()) { c.rafraichir(); }
        c.envoyerSuivant();
        anim = 0.0;
        demarrer(30);
        // Un rappel vient d'arriver ? On l'affiche en haut de l'écran
        var r = c.paquet != null ? c.paquet["rappel"] : null;
        if (r instanceof Dictionary && r["ageMin"] != null && (r["ageMin"] as Number) <= 20 && !r["id"].equals(Storage.getValue("rappelAffiche"))) {
            rappelVisible = true;
            debutRappel = System.getTimer();
            Storage.setValue("rappelAffiche", r["id"]);
        }
    }

    function onHide() as Void {
        if (minuteur != null) { minuteur.stop(); minuteur = null; }
    }

    function demarrer(ms as Number) as Void {
        if (minuteur != null) { minuteur.stop(); }
        minuteur = new Timer.Timer();
        minuteur.start(method(:surTic), ms, true);
    }

    function surTic() as Void {
        if (anim < 1.0) {
            anim += 0.06;
            if (anim >= 1.0) { anim = 1.0; demarrer(1000); }
        }
        if (rappelVisible && System.getTimer() - debutRappel > 6000) { rappelVisible = false; }
        WatchUi.requestUpdate();
    }

    function surDissociee() as Void {
        WatchUi.switchToView(new VueAppairage(), new DelegueAppairage(), WatchUi.SLIDE_DOWN);
    }

    function changerPage(d as Number) as Void {
        page = (page + d + PAGES) % PAGES;
        anim = 0.0;
        demarrer(30);
    }

    // Courbe douce (comme les animations de l'app)
    function doux(t as Float) as Float {
        var u = 1.0 - t;
        return 1.0 - u * u * u;
    }

    // Énergie : la Body Battery mesurée à l'instant par la montre (sinon l'estimation du serveur)
    function energie() {
        if ((Toybox has :SensorHistory) && (SensorHistory has :getBodyBatteryHistory)) {
            var it = SensorHistory.getBodyBatteryHistory({ :period => 1, :order => SensorHistory.ORDER_NEWEST_FIRST });
            if (it != null) {
                var s = it.next();
                if (s != null && s.data != null) { return s.data.toNumber(); }
            }
        }
        var p = coach().paquet;
        return p != null ? p["energie"] : null;
    }

    function onUpdate(dc as Dc) as Void {
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);
        var p = coach().paquet;
        if (p == null) {
            dessinerChargement(dc);
        } else if (page == 0) {
            dessinerJour(dc, p);
        } else if (page == 1) {
            dessinerSeance(dc, p);
        } else if (page == 2) {
            dessinerMissions(dc, p);
        } else {
            dessinerQcm(dc, p);
        }
        Icones.pages(dc, PAGES, page);
        if (rappelVisible && p != null && p["rappel"] instanceof Dictionary) { dessinerRappel(dc, p["rappel"] as Dictionary); }
    }

    function dessinerChargement(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var c = coach();
        Theme.etiquette(dc, cx, cy - 30, "Garmin Coach", Theme.GRIS);
        Theme.texte(dc, cx, cy + 10, Graphics.FONT_SMALL, c.erreur != null ? c.erreur : "Chargement...", c.erreur != null ? Theme.ROUGE : Theme.TEXTE);
    }

    // --- Page 0 : les 3 anneaux
    function dessinerJour(dc as Dc, p as Dictionary) as Void {
        var w = dc.getWidth();
        var cx = w / 2;
        var cy = dc.getHeight() / 2 - 8;
        var t = doux(anim);
        var info = Gregorian.info(Time.now(), Time.FORMAT_MEDIUM);
        Theme.etiquette(dc, cx, 52, info.day_of_week.toString() + " " + info.day.toString() + " " + info.month.toString(), Theme.GRIS);

        // Récupération (grand anneau) + énergie (anneau intérieur)
        var recup = p["recup"];
        var cr = Theme.couleurRecup(p["couleur"]);
        // Énergie (fin anneau extérieur) puis récupération (gros anneau)
        var en = energie();
        var ce = Theme.couleurEnergie(en);
        Theme.anneau(dc, cx, cy, 84, 5, ce, en == null ? 0.0 : t * en.toFloat() / 100.0);
        Theme.anneau(dc, cx, cy, 70, 13, cr, recup == null ? 0.0 : t * recup.toFloat() / 100.0);
        Theme.texte(dc, cx, cy - 10, Graphics.FONT_NUMBER_MEDIUM, recup == null ? "--" : (recup * t).toNumber().toString(), cr);
        Theme.etiquette(dc, cx, cy + 32, "Récup", Theme.GRIS);

        // Sommeil (à gauche) et effort (à droite)
        var xs = cx - 134;
        var xe = cx + 134;
        var y2 = cy + 12;
        var so = p["sommeil"];
        Theme.anneau(dc, xs, y2, 38, 8, Theme.VIOLET, so == null ? 0.0 : t * so.toFloat() / 100.0);
        Theme.texte(dc, xs, y2, Graphics.FONT_TINY, so == null ? "--" : so.toString() + "%", Theme.TEXTE);
        Theme.etiquette(dc, xs, y2 + 56, "Sommeil", Theme.VIOLET);
        var ef = p["effort"];
        Theme.anneau(dc, xe, y2, 38, 8, Theme.BLEU, ef == null ? 0.0 : t * ef.toFloat() / 21.0);
        Theme.texte(dc, xe, y2, Graphics.FONT_TINY, ef == null ? "--" : ef.toFloat().format("%.1f"), Theme.TEXTE);
        Theme.etiquette(dc, xe, y2 + 56, "Effort", Theme.BLEU);

        // Énergie maintenant (sous la récup)
        if (en != null) {
            Icones.eclair(dc, cx - 22, cy + 100, 9, ce);
            Theme.texte(dc, cx + 8, cy + 100, Graphics.FONT_XTINY, en.toString(), ce);
        }

        // Bas : coucher conseillé + missions
        var yb = cy + 140;
        var lit = Theme.heure(p["coucher"]);
        var mi = (p["missionsFaites"] == null ? 0 : p["missionsFaites"]).toString() + "/" + (p["missions"] instanceof Array ? (p["missions"] as Array).size() : p["missions"]).toString();
        var f = Graphics.FONT_XTINY;
        var l1 = dc.getTextWidthInPixels(lit, f);
        var l2 = dc.getTextWidthInPixels(mi, f);
        var total = 22 + l1 + 26 + 22 + l2;
        var x = cx - total / 2;
        Icones.lune(dc, x + 8, yb, 8, Theme.VIOLET);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + 22, yb, f, lit, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        x += 22 + l1 + 26;
        Icones.cible(dc, x + 8, yb, 8, Theme.VERT);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + 22, yb, f, mi, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);

        dessinerEtat(dc, cx, cy + 172);
    }

    // Petite ligne d'état : "à jour", "il y a 12 min", "hors ligne · 2 en attente"
    function dessinerEtat(dc as Dc, cx as Number, y as Number) as Void {
        var c = coach();
        var age = c.age();
        var t = c.charge ? "mise à jour..." : age == null ? "" : age < 2 ? "à jour" : age < 60 ? "il y a " + age.toString() + " min" : "il y a " + (age / 60).toString() + " h";
        if (c.erreur != null && !c.charge) { t = c.erreur; }
        var n = c.nbEnAttente();
        if (n > 0) { t += " · " + n.toString() + " en attente"; }
        Theme.texte(dc, cx, y, Graphics.FONT_XTINY, t, c.erreur != null ? Theme.ORANGE : Theme.sombre(Theme.GRIS, 0.8));
    }

    // --- Page 1 : séance du jour
    function dessinerSeance(dc as Dc, p as Dictionary) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var s = p["seance"];
        if (!(s instanceof Dictionary)) {
            // Jour de repos
            Theme.etiquette(dc, cx, 62, "Aujourd'hui", Theme.GRIS);
            Icones.lune(dc, cx, cy - 92, 18, Theme.VIOLET);
            Theme.texte(dc, cx, cy - 46, Graphics.FONT_LARGE, "Repos", Theme.TEXTE);
            var pr = p["prochaine"];
            if (pr instanceof Dictionary) {
                Theme.etiquette(dc, cx, cy + 6, "Prochaine séance", Theme.GRIS);
                Theme.texte(dc, cx, cy + 38, Graphics.FONT_XTINY, pr["nom"] + " · " + pr["jour"] + (pr["horaire"] != null ? " " + pr["horaire"] : ""), Theme.BLEU);
            }
            Theme.bouton(dc, cx, cy + 112, 190, "Séance libre", Theme.VERT);
            return;
        }
        var niveau = s["niveau"];
        var cn = "complete".equals(niveau) ? Theme.VERT : "allegee".equals(niveau) ? Theme.OR : Theme.ORANGE;
        var nomNiveau = "complete".equals(niveau) ? "Complète" : "allegee".equals(niveau) ? "Allégée" : "Remplacée";
        Theme.etiquette(dc, cx, 64, "Séance" + (p["horaire"] != null ? " · " + p["horaire"] : ""), Theme.GRIS);
        Icones.haltere(dc, cx, 96, 16, cn);
        Theme.texte(dc, cx, cy - 48, Graphics.FONT_LARGE, s["nom"] as String, Theme.TEXTE);
        Theme.texte(dc, cx, cy - 10, Graphics.FONT_XTINY, s["sousTitre"] as String, Theme.GRIS);
        var exos = s["exos"] as Array;
        var series = 0;
        for (var i = 0; i < exos.size(); i++) {
            var e = exos[i] as Dictionary;
            series += (e["series"] as Number) * (e["bras"] == true ? 2 : 1);
        }
        Theme.pastille(dc, cx, cy + 24, nomNiveau + " · " + exos.size().toString() + " exos · " + s["duree"].toString() + " min", cn, false);
        var raison = s["raison"];
        if (raison != null && !"".equals(raison)) {
            Theme.paragraphe(dc, cx, cy + 62, Graphics.FONT_XTINY, raison as String, 280, 1, Theme.GRIS);
        }
        if (p["seanceFaite"] == true) {
            Icones.coche(dc, cx - 50, cy + 100, 10, Theme.VERT);
            Theme.texte(dc, cx + 14, cy + 100, Graphics.FONT_SMALL, "Faite !", Theme.VERT);
            Theme.texte(dc, cx, cy + 138, Graphics.FONT_XTINY, "En refaire une", Theme.GRIS);
        } else {
            Theme.bouton(dc, cx, cy + 112, 190, "Démarrer", Theme.VERT);
        }
    }

    // --- Page 2 : missions du jour
    function dessinerMissions(dc as Dc, p as Dictionary) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var l = p["missions"] instanceof Array ? p["missions"] as Array : [];
        var n = l.size();
        var faites = p["missionsFaites"] == null ? 0 : p["missionsFaites"] as Number;
        var t = doux(anim);
        Theme.etiquette(dc, cx, 58, "Missions du jour", Theme.GRIS);
        var couleur = faites >= n && n > 0 ? Theme.OR : Theme.VERT;
        Theme.anneau(dc, cx, cy - 22, 70, 13, couleur, n == 0 ? 0.0 : t * faites.toFloat() / n.toFloat());
        Theme.texte(dc, cx, cy - 26, Graphics.FONT_NUMBER_MEDIUM, faites.toString() + "/" + n.toString(), Theme.TEXTE);
        // La prochaine mission à faire
        var prochaine = null;
        for (var i = 0; i < n; i++) {
            var m = l[i] as Dictionary;
            if (m["fait"] != true && m["auto"] != true) { prochaine = m; break; }
        }
        if (n > 0 && faites >= n) {
            Theme.texte(dc, cx, cy + 82, Graphics.FONT_SMALL, "Journée parfaite !", Theme.OR);
        } else if (prochaine != null) {
            Theme.etiquette(dc, cx, cy + 72, "Prochaine", Theme.GRIS);
            Theme.paragraphe(dc, cx, cy + 112, Graphics.FONT_XTINY, prochaine["titre"] as String, 250, 2, Theme.TEXTE);
        } else {
            Theme.texte(dc, cx, cy + 82, Graphics.FONT_XTINY, "Le reste se valide tout seul", Theme.GRIS);
        }
    }

    // --- Page 3 : QCM du matin
    function dessinerQcm(dc as Dc, p as Dictionary) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var fait = p["qcm"] == true;
        var serie = p["serie"] == null ? 0 : p["serie"] as Number;
        Theme.etiquette(dc, cx, 58, "QCM du matin", Theme.GRIS);
        if (fait) {
            Theme.anneau(dc, cx, cy - 30, 62, 12, Theme.VERT, doux(anim));
            Icones.coche(dc, cx, cy - 30, 22, Theme.VERT);
            Theme.texte(dc, cx, cy + 56, Graphics.FONT_SMALL, "Rempli", Theme.TEXTE);
        } else {
            Theme.anneau(dc, cx, cy - 30, 62, 12, Theme.OR, 0.0);
            Theme.texte(dc, cx, cy - 44, Graphics.FONT_NUMBER_MEDIUM, "30", Theme.OR);
            Theme.etiquette(dc, cx, cy + 4, "sec.", Theme.GRIS);
            Theme.bouton(dc, cx, cy + 112, 190, "Répondre", Theme.OR);
        }
        if (serie > 0) {
            var y = fait ? cy + 96 : cy + 60;
            Icones.flamme(dc, cx - 40, y, 11, Theme.ORANGE);
            Theme.texte(dc, cx + 10, y, Graphics.FONT_SMALL, serie.toString() + " j", fait ? Theme.TEXTE : Theme.ORANGE);
        }
    }

    // --- Le dernier rappel de ton coach, en bandeau
    function dessinerRappel(dc as Dc, r as Dictionary) as Void {
        var w = dc.getWidth();
        dc.setColor(Theme.CARTE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(40, 30, w - 80, 128, 24);
        dc.setColor(Theme.OR, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(40, 30, w - 80, 128, 24);
        Theme.texte(dc, w / 2, 58, Graphics.FONT_XTINY, r["titre"] as String, Theme.OR);
        Theme.paragraphe(dc, w / 2, 112, Graphics.FONT_XTINY, r["texte"] as String, w - 110, 2, Theme.TEXTE);
    }

    // Ouvre l'écran de la page en cours (ou celui du rappel affiché)
    function ouvrir() as Void {
        var p = coach().paquet;
        if (p == null) { coach().rafraichir(); return; }
        var cible = page;
        if (rappelVisible && p["rappel"] instanceof Dictionary) {
            var e = (p["rappel"] as Dictionary)["ecran"];
            cible = "seance".equals(e) ? 1 : "missions".equals(e) ? 2 : "qcm".equals(e) ? 3 : page;
            rappelVisible = false;
        }
        if (cible == 0) {
            coach().rafraichir();
        } else if (cible == 1) {
            // La séance prévue si elle est d'aujourd'hui et pas encore faite, sinon une séance libre
            var s = p["seance"];
            var prevue = s instanceof Dictionary && coach().duJour() && p["seanceFaite"] != true;
            var v = new VueSeance(prevue ? s["nom"] as String : "Séance libre");
            WatchUi.pushView(v, new DelegueSeance(v), WatchUi.SLIDE_UP);
        } else if (cible == 2) {
            var vm = new VueMissions();
            WatchUi.pushView(vm, new DelegueMissions(vm), WatchUi.SLIDE_UP);
        } else {
            var vq = new VueQcm(p);
            WatchUi.pushView(vq, new DelegueQcm(vq), WatchUi.SLIDE_UP);
        }
    }
}

class DelegueAccueil extends WatchUi.BehaviorDelegate {
    var vue;

    function initialize(v as VueAccueil) {
        BehaviorDelegate.initialize();
        vue = v;
    }

    function onNextPage() as Boolean { vue.changerPage(1); return true; }
    function onPreviousPage() as Boolean { vue.changerPage(-1); return true; }
    function onSelect() as Boolean { vue.ouvrir(); return true; }
    function onTap(e as WatchUi.ClickEvent) as Boolean { vue.ouvrir(); return true; }
}
