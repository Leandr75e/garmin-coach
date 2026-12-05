// Garmin Coach - premier lancement : la montre affiche son code, tu le tapes dans l'app (Profil > Ma montre).
import Toybox.Application;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;
import Toybox.Attention;

class VueAppairage extends WatchUi.View {
    var minuteur = null;
    var tic = 0;
    var enCours = false;
    var horsLigne = false;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        minuteur = new Timer.Timer();
        minuteur.start(method(:surTic), 500, true);
        verifier();
    }

    function onHide() as Void {
        if (minuteur != null) { minuteur.stop(); minuteur = null; }
    }

    function surTic() as Void {
        tic++;
        if (tic % 8 == 0) { verifier(); }   // toutes les 4 s
        WatchUi.requestUpdate();
    }

    // Demande au serveur si tu as tapé le code (et enregistre la demande la première fois)
    function verifier() as Void {
        if (enCours) { return; }
        enCours = true;
        Communications.makeWebRequest(Lien.URL, { "quoi" => "tout" }, Lien.options(false, "appli"), method(:surReponse));
    }

    function surReponse(code as Number, data as Dictionary or String or Null) as Void {
        enCours = false;
        horsLigne = code < 0;
        if (code == 200 && data instanceof Dictionary && data["appairage"] == null) {
            // Associée ! On garde les données et on passe à l'accueil
            Storage.setValue("associe", true);
            Storage.setValue("paquet", data);
            Storage.setValue("paquetLe", Time.now().value());
            var app = getApp();
            if (app.coach == null) { app.coach = new Coach(); }
            app.coach.paquet = data;
            if (Attention has :vibrate) { Attention.vibrate([new Attention.VibeProfile(60, 120), new Attention.VibeProfile(0, 80), new Attention.VibeProfile(90, 220)]); }
            var vue = new VueAccueil();
            WatchUi.switchToView(vue, new DelegueAccueil(vue), WatchUi.SLIDE_UP);
        }
    }

    function onUpdate(dc as Dc) as Void {
        var w = dc.getWidth();
        var cx = w / 2;
        var cy = dc.getHeight() / 2;
        dc.setColor(Theme.FOND, Theme.FOND);
        dc.clear();
        Theme.lisser(dc);

        // Un anneau menthe qui tourne doucement autour du code
        var a = 90.0 - (tic % 24) * 15.0;
        Theme.jauge(dc, cx, cy, cx - 14, 8, Theme.VERT, a, 70.0, 1.0, false);
        Theme.jauge(dc, cx, cy, cx - 14, 8, Theme.VIOLET, a - 120.0, 50.0, 1.0, false);
        Theme.jauge(dc, cx, cy, cx - 14, 8, Theme.BLEU, a - 240.0, 30.0, 1.0, false);

        Theme.etiquette(dc, cx, cy - 112, "Garmin Coach", Theme.GRIS);
        Theme.texte(dc, cx, cy - 72, Graphics.FONT_SMALL, "Associe ta montre", Theme.TEXTE);

        // Le code, en grand, dans une carte
        var f = Graphics.FONT_LARGE;
        var h = dc.getFontHeight(f) + 18;
        dc.setColor(Theme.CARTE, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(cx - 120, cy - h / 2 - 4, 240, h, 18);
        dc.setColor(Theme.LIGNE, Graphics.COLOR_TRANSPARENT);
        dc.drawRoundedRectangle(cx - 120, cy - h / 2 - 4, 240, h, 18);
        Theme.texte(dc, cx, cy - 4, f, Lien.codeAffiche(), Theme.OR);

        Theme.texte(dc, cx, cy + 58, Graphics.FONT_XTINY, "App Garmin Coach", Theme.TEXTE);
        Theme.texte(dc, cx, cy + 84, Graphics.FONT_XTINY, "Profil > Ma montre", Theme.GRIS);
        var etat = horsLigne ? "Téléphone introuvable" : "En attente" + ["", ".", "..", "..."][(tic / 2) % 4];
        Theme.texte(dc, cx, cy + 124, Graphics.FONT_XTINY, etat, horsLigne ? Theme.ROUGE : Theme.GRIS);
    }
}

class DelegueAppairage extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }
}
