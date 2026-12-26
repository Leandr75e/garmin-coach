// Garmin Coach - la tâche de fond (toutes les 10 min, même appli fermée) :
// envoie ce qui attend encore (séance, QCM, missions), récupère le petit résumé, et si ton coach vient d'envoyer un rappel, fait vibrer ton poignet.
import Toybox.Application;
import Toybox.Background;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;

(:background)
class FondCoach extends System.ServiceDelegate {
    var envoi = null;      // ce qui est en train de partir
    var essais = 0;

    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        if (!Lien.associe()) {
            Background.exit(null);
            return;
        }
        suivant();
    }

    // D'abord tes envois en attente (5 au plus : la tâche de fond n'a que 30 s), puis le résumé
    function suivant() as Void {
        var a = Lien.attente();
        if (a.size() == 0 || essais >= 5) { resumer(); return; }
        essais++;
        envoi = a[0];
        Communications.makeWebRequest(Lien.URL, a[0], Lien.options(true, "appli"), method(:surEnvoi));
    }

    function surEnvoi(code as Number, data as Dictionary or String or Null) as Void {
        if (Lien.regle(code)) { Lien.retirer(envoi as Dictionary); suivant(); }
        else { resumer(); }
    }

    function resumer() as Void {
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
