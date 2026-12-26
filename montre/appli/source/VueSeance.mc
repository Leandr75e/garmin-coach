// Garmin Coach - enregistrer une séance, simple comme une activité Garmin :
//   un chrono Actif / Repos, tes battements et ta zone cardiaque. Rien à saisir.
//   Bouton du haut : démarrer, puis pause (reprendre, terminer, supprimer).
//   Bouton du bas (ou le bouton à l'écran) : passer d'actif (écran vert) à repos (écran bleu).
//   Trop de repos : la montre vibre à 1 min 30, 3 min 30 et 4 min. À 6 min, tu as oublié d'arrêter : elle termine toute seule.
// L'effort de ta journée (0 à 21) monte en direct en bas de l'écran, et la montre vibre quand la cible est atteinte.
// À la fin : une vraie activité Garmin (un tour par phase) + la séance envoyée dans l'app + un bilan de ton cœur.
import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Application;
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
    const RAPPELS_REPOS = [90000, 210000, 240000];   // ms de repos : 1, 2 puis 3 vibrations
    const REPOS_MAX = 360000;                        // ms de repos : séance oubliée, on l'arrête
    const PAR_MINUTE = 3.0; // points d'effort par minute de calisthénie, au minimum (comme effort.py et l'app)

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

    // Effort du jour en direct
    var base = null;        // points déjà faits aujourd'hui avant la séance (null : inconnus, on n'affiche rien)
    var effortMin = null;   // la cible conseillée ce matin
    var effortMax = null;
    var palier = 0;         // 1 = cible atteinte, 2 = maximum conseillé atteint
    var message = null;
    var finMessage = 0;

    var rappelsFaits = 0;   // vibrations déjà données pendant ce repos
    var finFlash = 0;       // l'écran entier annonce le nouveau mode jusqu'à cet instant
    var oubliee = false;    // arrêtée toute seule après 6 min de repos

    // Cœur pendant la séance
    var tempsZones = [0, 0, 0, 0, 0, 0];   // ms passées sous la zone 1, puis dans les zones 1 à 5
    var derniereMesure = 0;
    var sommeBpm = 0.0;     // battements x secondes, pour la moyenne
    var secondesBpm = 0.0;
    var pic = 0;            // le plus haut depuis le début du repos
    var suiviRepos = false; // on attend la mesure à 1 min de ce repos
    var chutes = [];        // battements perdus en 1 min de repos, un par repos
    var chute = null;       // leur moyenne, calculée à la fin
    var avant = null;       // le bilan de la séance précédente
    var pageBilan = 0;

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
    // En pleine séance, le chrono continue même si un autre écran passe devant : les vibrations du repos en dépendent
    function onHide() as Void { if (!enCours()) { arreterMinuteur(); } }
    function arreterMinuteur() as Void { if (minuteur != null) { minuteur.stop(); minuteur = null; } }
    function surTic() as Void {
        mesurer();
        if (!surveillerRepos()) { surveillerEffort(); }
        WatchUi.requestUpdate();
    }

    // Une fois par seconde : range le temps passé dans ta zone, et suit la descente du cœur au repos
    function mesurer() as Void {
        if (!enCours() || enPause) { return; }
        var t = System.getTimer();
        var ms = t - derniereMesure;
        derniereMesure = t;
        var b = bpm();
        if (b == null || ms <= 0) { return; }
        sommeBpm += b * (ms / 1000.0);
        secondesBpm += ms / 1000.0;
        if (zones != null) { tempsZones[zone(b)] += ms; }
        if (etat == :repos && suiviRepos) {
            // Le cœur monte encore un peu juste après la série : on part de son plus haut
            if (phase() < 60000) { if (b > pic) { pic = b; } }
            else { suiviRepos = false; if (pic > b) { chutes.add(pic - b); } }
        }
    }

    // --- Effort du jour : ce que tu avais déjà + cette séance (minutes par zone, avec le minimum de la calisthénie)
    function pointsSeance() as Float {
        var parZones = 0.0;
        for (var i = 1; i <= 5; i++) { parZones += i * tempsZones[i] / 60000.0; }
        var minimum = PAR_MINUTE * total() / 60000.0;
        return parZones > minimum ? parZones : minimum;
    }
    function effort() { return base == null ? null : Theme.effort21(base + pointsSeance()); }

    function lireEffort() as Void {
        var c = getApp().coach;
        base = c.pointsEffort();
        effortMin = base == null ? null : c.paquet["effortMin"];
        effortMax = base == null ? null : c.paquet["effortMax"];
    }

    function palierDe(e as Float) as Number {
        if (effortMin == null || effortMax == null) { return 0; }
        return e >= effortMax ? 2 : effortMin > 0 && e >= effortMin ? 1 : 0;
    }

    function surveillerEffort() as Void {
        if (!enCours() || enPause || base == null) { return; }
        // Pas de vibration en plein équilibre : on attend le repos (ou 90 s d'effort continu, comme une course)
        if (etat == :actif && phase() < 90000) { return; }
        var p = palierDe(effort());
        if (p <= palier) { return; }
        palier = p;
        message = p == 2 ? "Effort max atteint" : "Cible atteinte";
        finMessage = System.getTimer() + 10000;
        if (Attention has :vibrate) {
            var v = [];
            for (var i = 0; i < p + 1; i++) { v.add(new Attention.VibeProfile(100, 350)); v.add(new Attention.VibeProfile(0, 200)); }
            Attention.vibrate(v);
        }
    }

    // Le repos s'éternise ? Renvoie vrai si la montre vient de vibrer
    function surveillerRepos() as Boolean {
        if (etat != :repos || enPause) { return false; }
        var ms = phase();
        if (ms >= REPOS_MAX) {
            // Ces 6 minutes ne sont pas du repos : elles ne comptent pas dans la séance envoyée à l'app
            oubliee = true;
            cumul = 0;
            t0 = System.getTimer();
            terminer();
            return true;
        }
        var n = 0;
        while (n < RAPPELS_REPOS.size() && ms >= RAPPELS_REPOS[n]) { n++; }
        if (n <= rappelsFaits) { return false; }
        rappelsFaits = n;
        message = n == 1 ? "1 min 30 de repos" : n == 2 ? "On y retourne ?" : "Allez, série !";
        finMessage = System.getTimer() + 10000;
        coups(n, 450);
        return true;
    }

    // n vibrations bien nettes, et l'écran s'allume
    function coups(n as Number, ms as Number) as Void {
        if (Attention has :vibrate) {
            var v = [];
            for (var i = 0; i < n; i++) {
                if (i > 0) { v.add(new Attention.VibeProfile(0, 200)); }
                v.add(new Attention.VibeProfile(100, ms));
            }
            Attention.vibrate(v);
        }
        if (Attention has :backlight) { try { Attention.backlight(true); } catch (ex) {} }
    }

    // Changement de mode : 2 coups = à toi de jouer, 1 coup long = repos. Tout l'écran l'annonce.
    function annoncer() as Void {
        message = null;
        rappelsFaits = 0;
        finFlash = System.getTimer() + 1500;
        if (etat == :actif) { coups(2, 250); } else { coups(1, 700); }
    }

    // L'écran se ferme : on éteint le capteur
    function fermer() as Void {
        arreterMinuteur();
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
        lireEffort();
        if (base != null) { palier = palierDe(effort()); }   // déjà atteint avant la séance : pas d'alerte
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
        derniereMesure = t0;
        cumul = 0;
        annoncer();
        WatchUi.requestUpdate();
    }

    // Range la phase qui se termine dans les totaux
    function clorePhase() as Void {
        mesurer();
        var ms = phase();
        suiviRepos = etat == :actif && ms >= BLOC_MIN * 1000;
        pic = 0;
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
        annoncer();
        WatchUi.requestUpdate();
    }

    function pause() as Void {
        if (!enCours() || enPause) { return; }
        mesurer();
        suiviRepos = false;   // le cœur redescend pendant la pause : ce repos ne se mesure plus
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
        derniereMesure = t0;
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
        if (fcMoyenne == null && secondesBpm > 0) { fcMoyenne = (sommeBpm / secondesBpm).toNumber(); }
        faireBilan();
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
            "repos" => totalRepos / 1000,
            "points" => pointsSeance().toNumber()
        }, base == null ? null : base + pointsSeance());
        if (oubliee) { coups(4, 500); } else { vibrer(100, 300); }
        WatchUi.requestUpdate();
    }

    // Le bilan de ton cœur, gardé sur la montre pour comparer la prochaine fois (à partir de 5 min de séance)
    function faireBilan() as Void {
        if (chutes.size() > 0) {
            var s = 0;
            for (var i = 0; i < chutes.size(); i++) { s += chutes[i]; }
            chute = (s.toFloat() / chutes.size() + 0.5).toNumber();
        }
        avant = Storage.getValue("bilan");
        if (totalActif + totalRepos >= 300000 && secondesBpm > 0) {
            Storage.setValue("bilan", { "zones" => tempsZones, "bpm" => fcMoyenne, "chute" => chute });
        }
    }
    function nbPages() as Number { return secondesBpm > 0 ? 2 : 1; }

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
        // Vert = tu travailles, bleu = tu souffles : tout l'écran le dit
        var actif = etat == :actif;
        var c = enPause ? Theme.GRIS : actif ? Theme.VERT : Theme.BLEU;
        if (enCours() && !enPause) {
            if (System.getTimer() < finFlash) { dessinerFlash(dc, cx, cy, actif, c); return; }
            dc.setColor(c, Theme.sombre(c, 0.2));
            dc.clear();
        }
        dessinerZones(dc, cx, cy, b);
        if (etat == :pret) {
            Theme.paragraphe(dc, cx, cy - 92, Graphics.FONT_SMALL, titre as String, 270, 1, Theme.TEXTE);
            dessinerCoeur(dc, cx, cy - 20, b, Graphics.FONT_NUMBER_HOT);
            lireEffort();
            dessinerEffort(dc, cx, cy);
            if (effortMax != null) {
                Theme.texte(dc, cx, cy + 54, Graphics.FONT_XTINY, "Effort conseillé " + effortMin.toString() + " à " + effortMax.toString(), Theme.GRIS);
            }
            Theme.bouton(dc, cx, cy + 124, 190, "Démarrer", Theme.VERT);
            return;
        }
        Theme.texte(dc, cx, cy - 146, Graphics.FONT_XTINY, Theme.chrono(total() / 1000), enPause ? Theme.GRIS : Theme.TEXTE);
        dessinerMode(dc, cx, cy - 108, enPause ? "PAUSE" : actif ? "ACTIF" : "REPOS", c);
        // Au-delà d'une heure, le grand chiffre déborderait sur les zones
        var t = Theme.chrono(phase() / 1000);
        Theme.texte(dc, cx, cy - 36, t.length() > 5 ? Graphics.FONT_NUMBER_HOT : Graphics.FONT_NUMBER_THAI_HOT, t, c);
        dessinerCoeur(dc, cx, cy + 42, b, Graphics.FONT_NUMBER_MEDIUM);
        if (!enPause) { dessinerEffort(dc, cx, cy); }
        // Le bouton dit ce qu'il fait, pas le nom de l'autre mode
        Theme.bouton(dc, cx, cy + 132, 170, enPause ? "Reprendre" : actif ? "Fin de série" : "Je repars", enPause ? Theme.VERT : actif ? Theme.BLEU : Theme.VERT);
    }

    // Le mode en cours, en gros dans une pastille pleine
    function dessinerMode(dc as Dc, cx as Number, y as Number, t as String, c as Number) as Void {
        var f = Graphics.FONT_SMALL;
        var l = dc.getTextWidthInPixels(t, f) + 44;
        var h = dc.getFontHeight(f) + 2;
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(cx - l / 2, y - h / 2, l, h, h / 2);
        Theme.texte(dc, cx, y, f, t, Theme.FOND);
    }

    // Une seconde et demie en plein écran à chaque changement
    function dessinerFlash(dc as Dc, cx as Number, cy as Number, actif as Boolean, c as Number) as Void {
        dc.setColor(c, c);
        dc.clear();
        Theme.texte(dc, cx, cy - 22, Graphics.FONT_LARGE, actif ? "ACTIF" : "REPOS", Theme.FOND);
        Theme.texte(dc, cx, cy + 36, Graphics.FONT_SMALL, actif ? "Fais ta série" : "Souffle", Theme.FOND);
    }

    // L'effort du jour le long du bas de l'écran (0 à 21), avec la cible conseillée en plus clair
    function dessinerEffort(dc as Dc, cx as Number, cy as Number) as Void {
        var e = effort();
        if (etat != :pret) { dessinerInfo(dc, cx, cy + 82, e); }
        if (e == null) { return; }
        var p = palierDe(e);
        var c = p == 2 ? Theme.ORANGE : p == 1 ? Theme.VERT : Theme.BLEU;
        arcEffort(dc, cx, cy, 0.0, 21.0, Theme.sombre(Theme.BLEU, 0.25));
        if (effortMin != null && effortMax != null) { arcEffort(dc, cx, cy, effortMin.toFloat(), effortMax.toFloat(), Theme.sombre(Theme.VERT, 0.5)); }
        arcEffort(dc, cx, cy, 0.0, e, c);
    }

    // La ligne sous le cœur : un message, sinon la fin automatique qui approche, sinon l'effort du jour
    function dessinerInfo(dc as Dc, cx as Number, y as Number, e) as Void {
        var t = null;
        var c = Theme.TEXTE;
        if (message != null && System.getTimer() < finMessage) { t = message; }
        else if (etat == :repos && phase() >= 240000) {
            t = "Arrêt auto dans " + Theme.minSec((REPOS_MAX - phase()) / 1000);
            c = Theme.ORANGE;
        } else if (e != null) {
            var p = palierDe(e);
            t = "Effort " + e.format("%.1f");
            c = p == 2 ? Theme.ORANGE : p == 1 ? Theme.VERT : Theme.BLEU;
        }
        if (t != null) { Theme.texte(dc, cx, y, Graphics.FONT_XTINY, t, c); }
    }

    function arcEffort(dc as Dc, cx as Number, cy as Number, de as Float, a as Float, c as Number) as Void {
        if (a - de < 0.2) { return; }
        dc.setPenWidth(7);
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.drawArc(cx, cy, cx - 9, Graphics.ARC_COUNTER_CLOCKWISE, 214.0 + 112.0 * de / 21.0, 214.0 + 112.0 * a / 21.0);
        dc.setPenWidth(1);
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
        if (nbPages() > 1) { Icones.pages(dc, 2, pageBilan); }
        if (pageBilan == 1) { dessinerBilanCoeur(dc, cx, cy); return; }
        Icones.coche(dc, cx, cy - 138, 16, Theme.VERT);
        Theme.texte(dc, cx, cy - 102, oubliee ? Graphics.FONT_XTINY : Graphics.FONT_SMALL, oubliee ? "Arrêtée : 6 min de repos" : "Enregistrée", Theme.TEXTE);
        Theme.texte(dc, cx, cy - 38, Graphics.FONT_NUMBER_HOT, Theme.chrono((totalActif + totalRepos) / 1000), Theme.TEXTE);
        ligne(dc, cx, cy + 28, "Actif", Theme.chrono(totalActif / 1000), Theme.VERT);
        ligne(dc, cx, cy + 60, "Repos", Theme.chrono(totalRepos / 1000), Theme.BLEU);
        ligne(dc, cx, cy + 92, "Séries", blocs.size().toString(), Theme.TEXTE);
        var e = effort();
        if (e != null) { ligne(dc, cx, cy + 124, "Effort", e.format("%.1f"), Theme.VIOLET); }
        if (getApp().coach.nbEnAttente() > 0) {
            Theme.texte(dc, cx, cy + 156, Graphics.FONT_XTINY, "Envoi en attente", Theme.GRIS);
        }
    }

    // Deuxième page : temps par zone, battements moyens, descente du cœur au repos (et la séance d'avant)
    function dessinerBilanCoeur(dc as Dc, cx as Number, cy as Number) as Void {
        Theme.texte(dc, cx, cy - 148, Graphics.FONT_SMALL, "Ton coeur", Theme.TEXTE);
        var zAvant = avant != null && avant["zones"] instanceof Array ? avant["zones"] as Array : null;
        var max = 1;
        for (var i = 1; i <= 5; i++) {
            if (tempsZones[i] > max) { max = tempsZones[i]; }
            if (zAvant != null && zAvant[i] > max) { max = zAvant[i]; }
        }
        for (var i = 5; i >= 1; i--) {
            var y = cy - 108 + (5 - i) * 29;
            var c = couleurZone(i);
            dc.setColor(c, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx - 122, y, Graphics.FONT_XTINY, "Z" + i.toString(), Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
            var x = cx - 84;
            var l = 136;
            dc.setColor(Theme.sombre(c, 0.25), Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x, y - 5, l, 10, 5);
            var n = (l * (tempsZones[i].toFloat() / max)).toNumber();
            if (tempsZones[i] >= 1000) {
                dc.setColor(c, Graphics.COLOR_TRANSPARENT);
                dc.fillRoundedRectangle(x, y - 5, n < 10 ? 10 : n, 10, 5);
            }
            if (zAvant != null) {
                dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
                dc.fillRectangle(x + ((l - 3) * (zAvant[i].toFloat() / max)).toNumber(), y - 9, 3, 18);
            }
            dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx + 124, y, Graphics.FONT_XTINY, Theme.chrono(tempsZones[i] / 1000), Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
        }
        if (fcMoyenne != null) { ligneEcart(dc, cx, cy + 48, "BPM moyen", fcMoyenne, "bpm", false); }
        ligneEcart(dc, cx, cy + 80, "Récup 1 min", chute, "chute", true);
        if (avant != null) { 
            Theme.texte(dc, cx, cy + 120, Graphics.FONT_XTINY, "Traits blancs et ( ) :", Theme.GRIS);
            Theme.texte(dc, cx, cy + 146, Graphics.FONT_XTINY, "la séance d'avant", Theme.GRIS);
        }
    }

    // "BPM moyen    128 (124)" : la valeur, puis celle de la séance d'avant
    function ligneEcart(dc as Dc, cx as Number, y as Number, nom as String, v, cle as String, moins as Boolean) as Void {
        var signe = moins ? "-" : "";
        var t = v == null ? "--" : signe + v.toString();
        var a = avant != null ? avant[cle] : null;
        if (v != null && a != null) { t += " (" + signe + a.toString() + ")"; }
        dc.setColor(Theme.GRIS, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx - 140, y, Graphics.FONT_XTINY, nom, Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER);
        dc.setColor(Theme.TEXTE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx + 140, y, Graphics.FONT_XTINY, t, Graphics.TEXT_JUSTIFY_RIGHT | Graphics.TEXT_JUSTIFY_VCENTER);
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
            else if (vue.etat == :bravo) { suite(); }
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
        if (vue.etat == :bravo) { suite(); return true; }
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
        var d = e.getDirection();
        if (!vue.enCours() && d == WatchUi.SWIPE_RIGHT) { quitter(); }
        else if (vue.etat == :bravo && vue.nbPages() > 1 && (d == WatchUi.SWIPE_UP || d == WatchUi.SWIPE_DOWN)) {
            vue.pageBilan = d == WatchUi.SWIPE_UP ? 1 : 0;
            WatchUi.requestUpdate();
        }
        return true;
    }

    // Fin de séance : le résumé, puis le bilan du cœur, puis l'accueil
    function suite() as Void {
        if (vue.pageBilan + 1 < vue.nbPages()) { vue.pageBilan++; WatchUi.requestUpdate(); }
        else { quitter(); }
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
