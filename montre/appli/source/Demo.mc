// Garmin Coach - données de DÉMO pour le simulateur (jamais dans l'appli installée sur ta montre).
// Compilée seulement avec demo.jungle ; l'appli normale (monkey.jungle) exclut ce code.
import Toybox.Lang;

(:demo)
function donneesDemo() {
    return {"jour" => aujourdhui(), "recup" => 78, "couleur" => "v", "sommeil" => 92, "sommeilMin" => 452, "besoinMin" => 495, "effort" => 8.4, "effortPoints" => 89, "effortRythme" => 2.5, "effortLe" => Toybox.Time.now().value(), "pierre" => 4, "pierreNom" => "Émeraude Lunaire", "effortMin" => 10, "effortMax" => 14, "energie" => 64, "coucher" => 1415, "missionsFaites" => 2, "horaire" => "17h45", "debutSeance" => 1065, "seanceFaite" => false, "qcm" => false, "serie" => 12, "missions" => [{"id" => "qcm", "titre" => "Remplir le QCM du matin", "categorie" => "Santé", "auto" => true, "fait" => false}, {"id" => "plan", "titre" => "Suivre le plan d'entraînement", "categorie" => "Sport", "auto" => true, "fait" => false}, {"id" => "eau", "titre" => "Boire 2 L d'eau", "categorie" => "Santé", "auto" => false, "fait" => true}, {"id" => "ranger", "titre" => "Ranger ton espace 10 min", "categorie" => "Perso", "auto" => false, "fait" => true}, {"id" => "apprendre", "titre" => "Apprendre un truc nouveau 15 min", "categorie" => "Carrière", "auto" => false, "fait" => false}, {"id" => "proche", "titre" => "Envoyer un message à un proche", "categorie" => "Social", "auto" => false, "fait" => false}], "seance" => {"cle" => "oah2", "nom" => "OAH 2", "sousTitre" => "Consolidation & épaules", "niveau" => "complete", "raison" => "tu es prêt : séance complète", "plan" => "A", "duree" => 75, "prevue" => null, "exos" => [{"id" => "oah-candle-max", "nom" => "OAH candlestick max hold", "series" => 3, "min" => 5, "max" => 12, "unite" => "s", "repos" => 120, "bras" => true, "conseil" => "Cherche ton record de temps en candlestick.", "record" => null, "recordG" => 9, "recordD" => 7}, {"id" => "shrugs", "nom" => "Scapular shrugs en handstand", "series" => 3, "min" => 10, "max" => 10, "unite" => "reps", "repos" => 120, "bras" => false, "conseil" => "Bras verrouillés, épaules vers les oreilles puis repousse le sol au maximum.", "record" => null, "recordG" => null, "recordD" => null}]}, "prochaine" => null, "qcmHier" => {"type" => "planche", "rpe" => 7}, "qcmValeurs" => null, "rappel" => {"id" => 1, "titre" => "Ta séance OAH 2 dans 45 min", "texte" => "Ta full planche ne va pas venir te chercher en Uber.", "ecran" => "seance", "ageMin" => 3}};
}

(:normal)
function donneesDemo() {
    return null;
}

// Battements inventés, qui passent par toutes les zones
(:demo)
function bpmDemo() {
    return 90 + (Toybox.System.getTimer() / 400) % 100;
}

(:normal)
function bpmDemo() {
    return null;
}

// --- Visite guidée (démo seulement) : fait défiler tous les écrans tout seul, pour les captures
(:demo)
class Visite {
    var etape = 0;
    var accueil;
    var seance = null;
    var missions = null;
    var qcm = null;
    var minuteur;

    function initialize(a) {
        accueil = a;
        minuteur = new Toybox.Timer.Timer();
        minuteur.start(method(:suivante), 1800, true);
    }

    function suivante() as Void {
        etape++;
        if (etape <= 3) { accueil.changerPage(1); }
        else if (etape == 4) { accueil.changerPage(1); missions = new VueMissions(); Toybox.WatchUi.pushView(missions, new DelegueMissions(missions), Toybox.WatchUi.SLIDE_UP); }
        else if (etape == 5) { missions.changer(2); missions.basculer(); }
        else if (etape == 6) { Toybox.WatchUi.popView(Toybox.WatchUi.SLIDE_IMMEDIATE); qcm = new VueQcm(getApp().coach.paquet); Toybox.WatchUi.pushView(qcm, new DelegueQcm(qcm), Toybox.WatchUi.SLIDE_IMMEDIATE); }
        else if (etape == 7) { qcm.changer(1); }
        else if (etape == 8) { Toybox.Application.Storage.setValue("bilan", { "zones" => [0, 520000, 610000, 700000, 210000, 30000], "bpm" => 124, "chute" => 22 }); Toybox.WatchUi.popView(Toybox.WatchUi.SLIDE_IMMEDIATE); seance = new VueSeance("OAH 2"); Toybox.WatchUi.pushView(seance, new DelegueSeance(seance), Toybox.WatchUi.SLIDE_IMMEDIATE); }
        else if (etape == 9) { seance.demarrer(); }
        else if (etape == 10) { seance.t0 -= 1900000; }          // la cible d'effort est atteinte : annoncée au repos suivant
        else if (etape == 11) { seance.basculer(); }
        else if (etape == 13) { seance.basculer(); }
        else if (etape == 12) { seance.t0 -= 240000; }           // un repos trop long : la montre le dit
        else if (etape == 14) { seance.t0 -= 4000000; }          // une séance de plus d'une heure tient-elle à l'écran ?
        else if (etape == 15) { seance.pause(); }
        else if (etape == 16) { seance.reprendre(); seance.tempsZones = [90000, 480000, 730000, 820000, 390000, 45000]; seance.chutes = [26, 31, 24]; seance.basculer(); seance.t0 -= 360000; }   // séance oubliée : elle s'arrête seule
        else if (etape == 18) { seance.pageBilan = 1; }
        else if (etape == 20) {   // un jour de repos
            getApp().coach.paquet["seance"] = null;
            getApp().coach.paquet["prochaine"] = { "nom" => "Planche 1", "jour" => "demain", "horaire" => "17h45" };
            accueil.changerPage(1);
            Toybox.WatchUi.popView(Toybox.WatchUi.SLIDE_IMMEDIATE);
            minuteur.stop();
        }
    }
}

(:demo)
function demarrerVisite(a) { return new Visite(a); }

(:normal)
function demarrerVisite(a) { return null; }
