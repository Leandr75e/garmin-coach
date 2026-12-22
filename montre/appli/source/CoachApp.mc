// Garmin Coach - l'appli montre : tes anneaux, ta séance du jour au poignet, tes missions, le QCM, les rappels.
import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
import Toybox.WatchUi;

(:background)
class CoachApp extends Application.AppBase {
    var coach = null;   // l'état au premier plan (données, envois) : voir Coach.mc
    var visite = null;  // visite guidée de la démo
    var seance = null;  // l'écran de séance ouvert (pour ne jamais perdre une séance en cours)

    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        Lien.preparer();
        // Version démo (simulateur) : fausses données, comme si la montre était associée
        var demo = donneesDemo();
        if (demo != null) {
            Storage.setValue("associe", true);
            Storage.setValue("paquet", demo);
            Storage.setValue("paquetLe", Time.now().value());
            Storage.setValue("envois", []);
        }
        coach = new Coach();
        // Toutes les 10 min, en fond : rappels (vibration) et données du glance
        if (Background has :registerForTemporalEvent) {
            Background.registerForTemporalEvent(new Time.Duration(10 * 60));
        }
        if (!Lien.associe()) {
            return [new VueAppairage(), new DelegueAppairage()];
        }
        var vue = new VueAccueil();
        visite = demarrerVisite(vue);   // démo (simulateur) seulement
        return [vue, new DelegueAccueil(vue)];
    }

    // L'appli se ferme en pleine séance (batterie, fermeture forcée...) : on enregistre ce qui est fait
    function onStop(state) {
        if (seance != null && seance.enCours()) { seance.terminer(); }
    }

    (:glance :normal)
    function getGlanceView() {
        return [new CoachGlance()];
    }

    function getServiceDelegate() {
        return [new FondCoach()];
    }

    // Ce que la tâche de fond a ramené : gardé pour le glance, et affiché si l'appli est ouverte
    function onBackgroundData(data) {
        if (data instanceof Dictionary) {
            if (data["associe"] == false) {
                Storage.setValue("associe", false);
            } else {
                Storage.setValue("fond", data);
                Storage.setValue("fondLe", Time.now().value());
            }
            WatchUi.requestUpdate();
        }
    }
}

function getApp() as CoachApp {
    return Application.getApp() as CoachApp;
}
