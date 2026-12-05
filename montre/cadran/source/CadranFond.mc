// Garmin Coach - tâche de fond du cadran : récupère le petit résumé (anneaux, coucher, missions, séance).
import Toybox.Background;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.System;

(:background)
class CadranFond extends System.ServiceDelegate {
    function initialize() {
        ServiceDelegate.initialize();
    }

    function onTemporalEvent() as Void {
        if (Lien.jeton().equals("")) { Background.exit(null); return; }
        Communications.makeWebRequest(Lien.URL, { "quoi" => "fond" }, Lien.options(false, "cadran"), method(:surReponse));
    }

    function surReponse(code as Number, data as Dictionary or String or Null) as Void {
        if (code == 401) { Background.exit({ "associe" => false }); return; }
        if (code != 200 || !(data instanceof Dictionary)) { Background.exit(null); return; }
        data.remove("rappel");
        data.remove("nouveauRappel");
        Background.exit(data);
    }
}
