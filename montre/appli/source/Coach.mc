// Garmin Coach - les données de l'appli montre : chargement, copie hors ligne, envois en attente.
// Tout ce que tu fais au poignet (mission cochée, QCM, séance) part tout de suite si le téléphone
// est là, sinon attend sur la montre et part dès que le lien revient. Rien n'est perdu.
import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Time;
import Toybox.WatchUi;

class Coach {
    var paquet = null;         // dernières données reçues (Dictionary), gardées sur la montre
    var charge = false;        // chargement en cours
    var envoiEnCours = false;
    var envoi = null;          // ce qui est en train de partir
    var reportes = 0;          // envois remis à la fin de la file (le serveur a eu un souci)
    var erreur = null;         // "hors ligne", "erreur 500"...
    var surAssociation = null; // méthode appelée quand la montre vient d'être dissociée

    function initialize() {
        paquet = Storage.getValue("paquet");
    }

    // Âge des données en minutes (null si jamais reçues)
    function age() {
        var le = Storage.getValue("paquetLe");
        if (le == null) { return null; }
        return (Time.now().value() - (le as Number)) / 60;
    }

    // Les données sont-elles bien celles d'aujourd'hui ?
    function duJour() as Boolean {
        if (paquet == null) { return false; }
        return aujourdhui().equals(paquet["jour"]);
    }

    function rafraichir() as Void {
        if (charge || donneesDemo() != null) { return; }
        charge = true;
        Communications.makeWebRequest(Lien.URL, { "quoi" => "tout" }, Lien.options(false, "appli"), method(:surPaquet));
    }

    function surPaquet(code as Number, data as Dictionary or String or Null) as Void {
        charge = false;
        if (Lien.enAttente(code, data)) {
            Storage.setValue("associe", false);
            erreur = "non associée";
            if (surAssociation != null) { surAssociation.invoke(); }
        } else if (code == 200 && data instanceof Dictionary) {
            paquet = data;
            paquet["effortLe"] = Time.now().value();
            reappliquerAttente();
            Storage.setValue("paquet", paquet);
            Storage.setValue("paquetLe", Time.now().value());
            Storage.setValue("associe", true);
            erreur = null;
            envoyerSuivant();
        } else {
            erreur = code < 0 ? "hors ligne" : "erreur " + code.toString();
        }
        WatchUi.requestUpdate();
    }

    // --- Ce que tu fais au poignet

    // Coche / décoche une mission (affichage immédiat, envoi ensuite)
    function cocher(id as String, fait as Boolean) as Void {
        changerMission(id, fait);
        Storage.setValue("paquet", paquet);
        ajouter({ "action" => "mission", "id" => id, "fait" => fait, "jour" => aujourdhui() });
    }

    function envoyerQcm(reponses as Dictionary) as Void {
        reponses["action"] = "qcm";
        reponses["jour"] = aujourdhui();
        if (paquet != null) {
            paquet["qcm"] = true;
            changerMission("qcm", true);
            Storage.setValue("paquet", paquet);
        }
        ajouter(reponses);
    }

    // Points d'effort de la journée, maintenant (null si on ne les connaît pas) : les derniers reçus + ta journée depuis
    function pointsEffort() {
        if (!duJour() || paquet["effortPoints"] == null || paquet["effortLe"] == null) { return null; }
        var heures = (Time.now().value() - (paquet["effortLe"] as Number)) / 3600.0;
        var rythme = paquet["effortRythme"] == null ? 0.0 : paquet["effortRythme"].toFloat();
        return paquet["effortPoints"].toFloat() + heures * rythme;
    }

    function noterEffort(points as Float) as Void {
        paquet["effortPoints"] = points;
        paquet["effortLe"] = Time.now().value();
        paquet["effort"] = Theme.effort21(points);
    }

    // total = les points de la journée une fois la séance finie (null si inconnus)
    function envoyerSeance(s as Dictionary, total) as Void {
        s["action"] = "seance";
        if (paquet != null) {
            if (total != null && duJour()) { noterEffort(total); }
            paquet["seanceFaite"] = true;
            changerMission("plan", true);
            Storage.setValue("paquet", paquet);
        }
        ajouter(s);
    }

    function changerMission(id as String, fait as Boolean) as Void {
        if (paquet == null || !(paquet["missions"] instanceof Array)) { return; }
        var l = paquet["missions"] as Array;
        var n = 0;
        for (var i = 0; i < l.size(); i++) {
            var m = l[i] as Dictionary;
            if (id.equals(m["id"])) { m["fait"] = fait; }
            if (m["fait"] == true) { n++; }
        }
        paquet["missionsFaites"] = n;
    }

    // Après un rechargement : ce qui attend encore d'être envoyé reste visible (pas de retour en arrière)
    function reappliquerAttente() as Void {
        var a = attente();
        for (var i = 0; i < a.size(); i++) {
            var e = a[i] as Dictionary;
            if (!aujourdhui().equals(e["jour"])) { continue; }
            if ("mission".equals(e["action"])) { changerMission(e["id"] as String, e["fait"] == true); }
            if ("qcm".equals(e["action"])) { paquet["qcm"] = true; changerMission("qcm", true); }
            if ("seance".equals(e["action"])) {
                paquet["seanceFaite"] = true;
                changerMission("plan", true);
                if (e["points"] != null && paquet["effortPoints"] != null) { noterEffort(paquet["effortPoints"].toFloat() + e["points"].toFloat()); }
            }
        }
    }

    // --- File d'envoi (gardée sur la montre, voir Lien.mc ; appli fermée, la tâche de fond prend le relais)
    function attente() as Array { return Lien.attente(); }

    function ajouter(e as Dictionary) as Void {
        var a = attente();
        // Une mission recochée remplace la demande précédente pour la même mission
        if ("mission".equals(e["action"])) {
            var b = [];
            for (var i = 0; i < a.size(); i++) {
                var x = a[i] as Dictionary;
                if (!("mission".equals(x["action"]) && e["id"].equals(x["id"]))) { b.add(x); }
            }
            a = b;
        }
        a.add(e);
        Storage.setValue("envois", a);
        envoyerSuivant();
    }

    function envoyerSuivant() as Void {
        if (envoiEnCours || !Lien.associe()) { return; }
        if (donneesDemo() != null) { Storage.setValue("envois", []); return; }   // démo : rien ne part
        var a = attente();
        if (a.size() == 0) { return; }
        envoiEnCours = true;
        envoi = a[0];
        Communications.makeWebRequest(Lien.URL, a[0], Lien.options(true, "appli"), method(:surEnvoi));
    }

    function surEnvoi(code as Number, data as Dictionary or String or Null) as Void {
        envoiEnCours = false;
        // 200 = bien reçu ; 400 = refusé pour de bon (mission d'un autre jour...) : on ne réessaie pas
        if (Lien.regle(code)) {
            Lien.retirer(envoi as Dictionary);
            if (code == 200 && data instanceof Dictionary && data["records"] instanceof Array) {
                Storage.setValue("derniersRecords", data["records"]);
            }
            envoyerSuivant();
        } else if (code >= 500 && reportes < attente().size() - 1) {
            // Le serveur bute sur celui-ci : il passe derrière, pour ne pas bloquer les autres
            reportes++;
            Lien.retirer(envoi as Dictionary);
            var a = attente();
            a.add(envoi);
            Storage.setValue("envois", a);
            envoyerSuivant();
        } else {
            reportes = 0;
        }
        // Sinon (pas de réseau) : la tâche de fond réessaie toutes les 10 min, même appli fermée
    }

    function nbEnAttente() as Number {
        return attente().size();
    }
}

// "AAAA-MM-JJ" d'aujourd'hui (heure de la montre)
function aujourdhui() as String {
    var i = Toybox.Time.Gregorian.info(Time.now(), Time.FORMAT_SHORT);
    return i.year.toString() + "-" + (i.month as Number).format("%02d") + "-" + i.day.format("%02d");
}
