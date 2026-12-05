// Garmin Coach - le lien entre la montre et ton app (via le Bluetooth du téléphone).
// La montre crée elle-même un jeton secret (jamais affiché) et un code court à 6 caractères.
// Tu tapes le code dans l'app (Profil > Ma montre) : le serveur accepte alors ce jeton.
import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;

(:background :glance)
module Lien {
    const URL = "https://garmin-coach-sigma.vercel.app/api/montre";
    const ALPHABET = "ACDEFGHJKLMNPQRTUVWXY34679";   // sans 0/O, 1/I, 2/Z, 5/S, 8/B : impossible à confondre
    const HEX = "0123456789abcdef";

    // À appeler au premier plan (pas depuis la tâche de fond) : crée jeton et code s'ils n'existent pas
    function preparer() as Void {
        if (Storage.getValue("jeton") == null) {
            Storage.setValue("jeton", aleatoire(HEX, 32));
        }
        if (Storage.getValue("code") == null) {
            Storage.setValue("code", aleatoire(ALPHABET, 6));
        }
    }

    function jeton() as String {
        var j = Storage.getValue("jeton");
        return j == null ? "" : j as String;
    }

    function code() as String {
        var c = Storage.getValue("code");
        return c == null ? "" : c as String;
    }

    // Le code affiché, plus lisible : "K7P 2QX"
    function codeAffiche() as String {
        var c = code();
        if (c.length() != 6) { return c; }
        return c.substring(0, 3) + " " + c.substring(3, 6);
    }

    function associe() as Boolean {
        return Storage.getValue("associe") == true;
    }

    // Tirage au hasard (générateur cryptographique de la montre si disponible)
    function aleatoire(alphabet as String, n as Number) as String {
        var t = "";
        var octets = null;
        if (Toybox has :Cryptography) {
            octets = Toybox.Cryptography.randomBytes(n);
        } else {
            Math.srand(System.getTimer() + Time.now().value());
        }
        var l = alphabet.length();
        for (var i = 0; i < n; i++) {
            var v = octets != null ? octets[i] : Math.rand();
            var k = (v.toNumber() & 0x7FFFFFFF) % l;
            t += alphabet.substring(k, k + 1);
        }
        return t;
    }

    // Options d'une requête vers le serveur (appli = "appli" ou "cadran")
    function options(post as Boolean, appli as String) as Dictionary {
        var entetes = {
            "X-Montre" => jeton(),
            "X-Appli" => appli
        };
        if (!associe()) { entetes["X-Code"] = code(); }
        if (post) { entetes["Content-Type"] = Communications.REQUEST_CONTENT_TYPE_JSON; }
        return {
            :method => post ? Communications.HTTP_REQUEST_METHOD_POST : Communications.HTTP_REQUEST_METHOD_GET,
            :headers => entetes,
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        };
    }

    // Réponse du serveur = "pas encore associée" ?
    function enAttente(code as Number, data) as Boolean {
        if (code == 401) { return true; }
        return code == 200 && data instanceof Dictionary && data["appairage"] != null;
    }
}
