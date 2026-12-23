// Garmin Coach - le cadran : tes 3 anneaux autour de l'heure, énergie et cœur en direct, coucher, missions.
import Toybox.Application;
import Toybox.Background;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

(:background)
class CadranApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    function getInitialView() {
        Lien.preparer();
        // Démo (simulateur seulement) : fausses données, et surtout pas de serveur qui les remplacerait
        if (preparerDemo()) { Background.deleteTemporalEvent(); return [new CadranVue()]; }
        // Toutes les 5 min tant qu'il n'est pas associé (pour réagir vite), puis toutes les 15 min
        if (Background has :registerForTemporalEvent) {
            Background.registerForTemporalEvent(new Time.Duration((Lien.associe() ? 15 : 5) * 60));
        }
        return [new CadranVue()];
    }

    function getServiceDelegate() {
        return [new CadranFond()];
    }

    function onBackgroundData(data) {
        if (!(data instanceof Dictionary)) { return; }
        if (data["appairage"] != null || data["associe"] == false) {
            Storage.setValue("associe", false);
        } else {
            var etaitAssocie = Lien.associe();
            Storage.setValue("associe", true);
            Storage.setValue("fond", data);
            Storage.setValue("fondLe", Time.now().value());
            // Tout juste associé : on passe au rythme normal
            if (!etaitAssocie && (Background has :registerForTemporalEvent)) {
                Background.registerForTemporalEvent(new Time.Duration(15 * 60));
            }
        }
        WatchUi.requestUpdate();
    }
}
