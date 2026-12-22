// Garmin Coach - enregistrer une séance, simple comme une activité Garmin :
//   un chrono Actif / Repos, tes battements et ta zone cardiaque. Rien à saisir.
//   Bouton du haut : démarrer, puis pause (reprendre, terminer, supprimer).
//   Bouton du bas (ou le bouton à l'écran) : passer d'actif à repos.
// À la fin : une vraie activité Garmin (un tour par phase) + la séance envoyée dans l'app.
import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Attention;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Sensor;
import Toybox.System;
import Toybox.Time;
import Toybox.Timer;
import Toybox.UserProfile;
import Toybox.WatchUi;

class VueSeance extends WatchUi.View {
    const BLOC_MIN = 5;     // secondes : en dessous, c'est un appui par erreur, pas une série

    var titre;              // nom de la séance prévue (ou "Séance libre")
    var etat = :pret;       // :pret :actif :repos :bravo
    var enPause = false;
    var t0 = 0;             // début de la phase en cours, ou de la reprise après une pause (ms)
    var cumul = 0;          // temps de la phase déjà compté avant la dernière pause (ms)
    var totalActif = 0;     // phases terminées (ms)
    var totalRepos = 0;
    var blocs = [];         // durée de chaque série (s)
    var debut = null;       // heure de début (secondes)
    var session = null;     // l'activité Garmin
    var zones = null;       // [min z1, max z1, max z2, max z3, max z4, max z5]
    var fcMoyenne = null;
    var minuteur = null;

    function initialize(nom as String) {
        View.initialize();
        titre = nom;
        try {
            zones = UserProfile.getHeartRateZones(UserProfile.HR_ZONE_SPORT_GENERIC);
            if (zones != null && zones.size() < 6) { zones = null; }
        } catch (ex) { zones = null; }
        // Le capteur s'allume tout de suite : tes battements sont prêts quand tu démarres
        try { Sensor.setEnabledSensors([Sensor.SENSOR_HEARTRATE]); } catch (ex) {}
        getApp().seance = self;
    }

    function onShow() as Void {
        if (minuteur == null) {
            minuteur = new Timer.Timer();
            minuteur.start(method(:surTic), 1000, true);
        }
    }
    function onHide() as Void { if (minuteur != null) { minuteur.stop(); minuteur = null; } }
    function surTic() as Void { WatchUi.requestUpdate(); }

    // L'écran se ferme : on éteint le capteur
    function fermer() as Void {
        try { Sensor.setEnabledSensors([]); } catch (ex) {}
        getApp().seance = null;
    }

    function vibrer(force as Number, ms as Number) as Void {
        if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(force, ms)]); }
    }

    function enCours() as Boolean { return etat == :actif || etat == :repos; }

    // Temps de la phase en cours (ms), pauses exclues
    function phase() as Number { return enPause || !enCours() ? cumul : cumul + System.getTimer() - t0; }
    function total() as Number { return totalActif + totalRepos + phase(); }

    function demarrer() as Void {
        if (etat != :pret) { return; }
        debut = Time.now().value();
        try {
            session = ActivityRecording.createSession({
                :name => titre,
                :sport => Activity.SPORT_TRAINING,
                :subSport => Activity.SUB_SPORT_STRENGTH_TRAINING
            });
            session.start();
        } catch (ex) { session = null; }
        etat = :actif;
        t0 = System.getTimer();
        cumul = 0;
        vibrer(100, 250);
        WatchUi.requestUpdate();
    }

    // Range la phase qui se termine dans les totaux
    function clorePhase() as Void {
        var ms = phase();
        if (etat == :actif) {
            totalActif += ms;
            if (ms >= BLOC_MIN * 1000) { blocs.add(ms / 1000); }
        } else {
            totalRepos += ms;
        }
        cumul = 0;
        t0 = System.getTimer();
    }

    // Actif <-> repos
    function basculer() as Void {
        if (!enCours() || enPause) { return; }
        clorePhase();
        if (session != null) { try { session.addLap(); } catch (ex) {} }
        etat = etat == :actif ? :repos : :actif;
        // Une vibration longue pour y aller, courte pour souffler
        if (etat == :actif) { vibrer(100, 300); } else { vibrer(60, 120); }
        WatchUi.requestUpdate();
    }

    function pause() as Void {
        if (!enCours() || enPause) { return; }
        cumul = phase();
        enPause = true;
        if (session != null) { try { session.stop(); } catch (ex) {} }
        vibrer(50, 100);
        WatchUi.requestUpdate();
    }

    function reprendre() as Void {
        if (!enPause) { return; }
        enPause = false;
        t0 = System.getTimer();
        if (session != null) { try { session.start(); } catch (ex) {} }
        vibrer(50, 100);
        WatchUi.requestUpdate();
    }

    // Terminer : l'activité Garmin est enregistrée, la séance part dans l'app
    function terminer() as Void {
        if (!enCours()) { return; }
        clorePhase();
        enPause = false;
        etat = :bravo;
        var info = Activity.getActivityInfo();
        if (info != null) { fcMoyenne = info.averageHeartRate; }
        if (session != null) {
            try { session.stop(); session.save(); } catch (ex) {}
            session = null;
        }
        var min = (totalActif + totalRepos + 30000) / 60000;
        getApp().coach.envoyerSeance({
            "id" => Lien.aleatoire(Lien.HEX, 24),
            "jour" => aujourdhui(),
            "debut" => debut,
            "dureeMin" => min < 1 ? 1 : min,
            "blocs" => blocs,
            "repos" => totalRepos / 1000
        });
        vibrer(100, 300);
        WatchUi.requestUpdate();
    }

    function supprimer() as Void {
        if (session != null) {
            try { session.stop(); session.discard(); } catch (ex) {}
            session = null;
        }
        etat = :pret;
        enPause = false;
        fermer();
    }

    // --- Cœur
    function bpm() {
        var demo = bpmDemo();
        if (demo != null) { return demo; }
        var info = Activity.getActivityInfo();
        if (info != null && info.currentHeartRate != null) { return info.currentHeartRate; }
        var s = Sensor.getInfo();
        return s != null ? s.heartRate : null;
    }

    // Zone 1 à 5 (0 = en dessous de la zone 1), avec les zones réglées dans Garmin Connect
    function zone(b as Number) as Number {
        for (var i = 5; i >= 2; i--) { if (b > zones[i - 1]) { return i; } }
        return b >= zones[0] ? 1 : 0;
    }

    function couleurZone(z as Number) as Number {
        return z <= 1 ? Theme.GRIS : z == 2 ? Theme.BLEU : z == 3 ? Theme.VERT : z == 4 ? Theme.ORANGE : Theme.ROUGE;
    }

    // --- Dessin
    function onUpdate(dc as Dc) as Void {
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);
        if (etat == :bravo) { dessinerBravo(dc); return; }
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var b = bpm();
        dessinerZones(dc, cx, cy, b);
        if (etat == :pret) {
            Theme.paragraphe(dc, cx, cy - 92, Graphics.FONT_SMALL, titre as String, 270, 1, Theme.TEXTE);
            dessinerCoeur(dc, cx, cy - 14, b, Graphics.FONT_NUMBER_HOT);
            Theme.bouton(dc, cx, cy + 128, 190, "Démarrer", Theme.VERT);
            return;
        }
        var actif = etat == :actif;
        var c = enPause ? Theme.GRIS : actif ? Theme.VERT : Theme.BLEU;
        Theme.texte(dc, cx, cy - 142, Graphics.FONT_XTINY, Theme.chrono(total() / 1000), Theme.GRIS);
        Theme.texte(dc, cx, cy - 108, Graphics.FONT_SMALL, enPause ? "En pause" : actif ? "Actif" : "Repos", c);
        // Au-delà d'une heure, le grand chiffre déborderait sur les zones
        var t = Theme.chrono(phase() / 1000);
        Theme.texte(dc, cx, cy - 26, t.length() > 5 ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_NUMBER_THAI_HOT, t, enPause ? Theme.GRIS : Theme.TEXTE);
        dessinerCoeur(dc, cx, cy + 62, b, Graphics.FONT_NUMBER_MEDIUM);
        Theme.bouton(dc, cx, cy + 142, 170, enPause ? "Reprendre" : actif ? "Repos" : "Actif", enPause ? Theme.VERT : actif ? Theme.BLEU : Theme.VERT);
    }

    // Battements en grand + zone, côte à côte
    function dessinerCoeur(dc as Dc, cx as Number, y as Number, b, police) as Void {
        var t = b == null ? "--" : b.toString();
        var z = b == null || zones == null ? null : zone(b);
        var tz = z == null ? "" : z == 0 ? "Sous zone 1" : "Zone " + z.toString();
        var c = z == null ? Theme.ROUGE : couleurZone(z);
        var fz = Graphics.FONT_SMALL;
        var l1 = dc.getTextWidthInPixels(t, police);
        var l2 = "".equals(tz) ? 0 : dc.getTextWidthInPixels(tz, fz) + 18;
        var x = cx - (30 + l1 + l2) / 2;
        Icones.coeur(dc, x + 10, y, 11, Theme.ROUGE);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x + 30, y, police, t, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        if (l2 > 0) {
            dc.setColor(z <= 1 ? Theme.TEXTE : c, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x + 30 + l1 + 18, y, fz, tz, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    // Les 5 zones le long du bord, la tienne allumée, un point blanc à ta position exacte
    function dessinerZones(dc as Dc, cx as Number, cy as Number, b) as Void {
        if (zones == null) { return; }
        var r = cx - 9;
        var z = b == null ? 0 : zone(b);
        var arc = 42.0;     // longueur d'une zone (degrés), 5 entre deux
        for (var i = 1; i <= 5; i++) {
            var a = 205.0 - (i - 1) * 47.0;
            var c = couleurZone(i);
            dc.setPenWidth(i == z ? 12 : 7);
            dc.setColor(i == z ? c : Theme.sombre(c, 0.35), Graphics.COLOR_TRANSPARENT);
            dc.drawArc(cx, cy, r, Graphics.ARC_CLOCKWISE, a, a - arc);
        }
        dc.setPenWidth(1);
        if (z == 0) { return; }
        var bas = zones[z - 1];
        var haut = zones[z];
        var part = haut > bas ? (b - bas).toFloat() / (haut - bas) : 0.0;
        if (part > 1.0) { part = 1.0; }
        if (part < 0.0) { part = 0.0; }
        var a = 205.0 - (z - 1) * 47.0 - arc * part;
        dc.setColor(Theme.FOND, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(Theme.px(cx, r, a), Theme.py(cy, r, a), 11);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(Theme.px(cx, r, a), Theme.py(cy, r, a), 7);
    }

    function dessinerBravo(dc as Dc) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        Icones.coche(dc, cx, cy - 138, 16, Theme.VERT);
        Theme.texte(dc, cx, cy - 102, Graphics.FONT_SMALL, "Enregistrée", Theme.TEXTE);
        Theme.texte(dc, cx, cy - 38, Graphics.FONT_NUMBER_HOT, Theme.chrono((totalActif + totalRepos) / 1000), Theme.TEXTE);
        ligne(dc, cx, cy + 28, "Actif", Theme.chrono(totalActif / 1000), Theme.VERT);
        ligne(dc, cx, cy + 60, "Repos", Theme.chrono(totalRepos / 1000), Theme.BLEU);
        ligne(dc, cx, cy + 92, "Séries", blocs.size().toString(), Theme.TEXTE);
        if (fcMoyenne != null) { ligne(dc, cx, cy + 124, "BPM moyen", fcMoyenne.toString(), Theme.ROUGE); }
        if (getApp().coach.nbEnAttente() > 0) {
            Theme.texte(dc, cx, cy + 156, Graphics.FONT_XTINY, "Envoi en attente", Theme.GRIS);
        }
    }

    function ligne(dc as Dc, cx as Number, y as Number, nom as String, valeur as String, c as Number) as Void {
        dc.setColor(Theme.GRIS, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx - 100, y, Graphics.FONT_XTINY, nom, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx + 100, y, Graphics.FONT_XTINY, valeur, Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
    }
}

// Boutons et écran, sans les "comportements" Garmin : ils confondent un appui sur l'écran avec le bouton du haut
class DelegueSeance extends WatchUi.InputDelegate {
    var vue;

    function initialize(v as VueSeance) {
        InputDelegate.initialize();
        vue = v;
    }

    function onKey(e as WatchUi.KeyEvent) as Boolean {
        var k = e.getKey();
        if (k == WatchUi.KEY_ENTER) {
            if (vue.etat == :pret) { vue.demarrer(); }
            else if (vue.etat == :bravo) { quitter(); }
            else { ouvrirPause(); }
            return true;
        }
        if (k == WatchUi.KEY_ESC) {
            if (vue.enPause) { ouvrirPause(); }
            else if (vue.enCours()) { vue.basculer(); }
            else { quitter(); }
            return true;
        }
        if (k == WatchUi.KEY_MENU && vue.enCours()) { ouvrirPause(); return true; }
        return false;
    }

    // Pendant la séance, seul le bouton dessiné en bas répond : un poignet qui frotte ne change rien
    function onTap(e as WatchUi.ClickEvent) as Boolean {
        if (vue.etat == :bravo) { quitter(); return true; }
        var y = e.getCoordinates()[1];
        var h = System.getDeviceSettings().screenHeight;
        if (y < h * 3 / 4) { return true; }
        if (vue.etat == :pret) { vue.demarrer(); }
        else if (vue.enPause) { vue.reprendre(); }
        else { vue.basculer(); }
        return true;
    }

    // Glisser vers la droite = retour : jamais pendant la séance (elle serait perdue)
    function onSwipe(e as WatchUi.SwipeEvent) as Boolean {
        if (!vue.enCours() && e.getDirection() == WatchUi.SWIPE_RIGHT) { quitter(); }
        return true;
    }

    function quitter() as Void {
        vue.fermer();
        WatchUi.popView(WatchUi.SLIDE_DOWN);
    }

    function ouvrirPause() as Void {
        vue.pause();
        var menu = new WatchUi.Menu2({ :title => "En pause" });
        menu.addItem(new WatchUi.MenuItem("Reprendre", null, :reprendre, null));
        menu.addItem(new WatchUi.MenuItem("Terminer", "et enregistrer", :terminer, null));
        menu.addItem(new WatchUi.MenuItem("Supprimer", "rien n'est gardé", :supprimer, null));
        WatchUi.pushView(menu, new DeleguePause(vue), WatchUi.SLIDE_UP);
    }
}

class DeleguePause extends WatchUi.Menu2InputDelegate {
    var vue;

    function initialize(v as VueSeance) {
        Menu2InputDelegate.initialize();
        vue = v;
    }

    function onSelect(item as WatchUi.MenuItem) as Void {
        var id = item.getId();
        if (id == :supprimer) {
            // On demande confirmation : une séance supprimée ne revient pas
            var menu = new WatchUi.Menu2({ :title => "Supprimer ?" });
            menu.addItem(new WatchUi.MenuItem("Non, reprendre", null, :reprendre, null));
            menu.addItem(new WatchUi.MenuItem("Oui, supprimer", null, :confirmer, null));
            WatchUi.switchToView(menu, new DeleguePause(vue), WatchUi.SLIDE_LEFT);
            return;
        }
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        if (id == :terminer) {
            vue.terminer();
        } else if (id == :confirmer) {
            vue.supprimer();
            WatchUi.popView(WatchUi.SLIDE_DOWN);
        } else {
            vue.reprendre();
        }
    }

    // Retour depuis le menu = on reprend
    function onBack() as Void {
        WatchUi.popView(WatchUi.SLIDE_DOWN);
        vue.reprendre();
    }
}
