// Garmin Coach - données de démonstration du cadran (version simulateur seulement : demo.jungle).
import Toybox.Application;
import Toybox.Lang;
import Toybox.Time;

(:demo)
function preparerDemo() as Boolean {
    Storage.setValue("associe", true);
    Storage.setValue("fond", {
        "recup" => 78, "couleur" => "v", "sommeil" => 92, "effort" => 8.4, "pierre" => 4, "energie" => 64,
        "coucher" => 1415, "missions" => 6, "missionsFaites" => 2,
        "seance" => "Planche 1", "horaire" => "17h45", "debutSeance" => 1065, "seanceFaite" => false
    });
    Storage.setValue("fondLe", Time.now().value());
    return true;
}

(:normal)
function preparerDemo() as Boolean { return false; }
