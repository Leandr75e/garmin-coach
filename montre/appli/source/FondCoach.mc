// Garmin Coach - la tâche de fond (toutes les 10 min, même appli fermée) :
// récupère le petit résumé, et si ton coach vient d'envoyer un rappel, fait vibrer ton poignet.
import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;

(:background)
class FondCoach extends System.ServiceDelegate {
    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        if (!Lien.associe()) {
            Background.exit(null);
            return;
        }
        Communications.makeWebRequest(Lien.URL, { "quoi" => "fond", "rappels" => "1" }, Lien.options(false, "appli"), method(:surReponse));
    }

    function surReponse(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 401) {
            Background.exit({ "associe" => false });
            return;
        }
        if (code != 200 || !(data instanceof Dictionary)) {
            Background.exit(null);
            return;
        }
        var r = data["nouveauRappel"];
        if (r instanceof Dictionary && r["titre"] != null) {
            // Le rappel arrive sur la montre : vibration + message, et un appui ouvre l'appli au bon écran
            Background.requestApplicationWake(r["titre"] as String);
        }
        // On ne garde que l'essentiel (la mémoire de la tâche de fond est minuscule)
        data.remove("nouveauRappel");
        Background.exit(data);
    }
}
