// Garmin Coach - ta pierre (la même que dans l'app téléphone, dessinée par web/src/lib/gemme3d.ts).
// Une image par grade, de Brut (0) à Éclipse (7) : grande dans l'appli, petite dans le cadran.
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.WatchUi;

module Pierre {
    var image = null;       // l'image du grade affiché, chargée une seule fois
    var stadeCharge = -1;

    // Dessine la pierre centrée sur (x, y). Sans grade connu (vieilles données), rien.
    function dessiner(dc as Dc, x as Number, y as Number, stade) as Void {
        if (stade == null || stade < 0 || stade > 7) { return; }
        if (image == null || stadeCharge != stade) {
            var ids = [Rez.Drawables.Pierre0, Rez.Drawables.Pierre1, Rez.Drawables.Pierre2, Rez.Drawables.Pierre3,
                       Rez.Drawables.Pierre4, Rez.Drawables.Pierre5, Rez.Drawables.Pierre6, Rez.Drawables.Pierre7];
            image = WatchUi.loadResource(ids[stade]);
            stadeCharge = stade;
        }
        dc.drawBitmap(x - image.getWidth() / 2, y - image.getHeight() / 2, image);
    }

    // Un éclat (petit losange) : plein = gagné, vide = à gagner
    function eclat(dc as Dc, x as Number, y as Number, couleur as Number, plein as Boolean) as Void {
        var pts = [[x, y - 8], [x + 5, y], [x, y + 8], [x - 5, y]];
        if (plein) {
            dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
            dc.fillPolygon(pts);
            return;
        }
        dc.setColor(Theme.GRIS, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(1);
        for (var i = 0; i < 4; i++) { dc.drawLine(pts[i][0], pts[i][1], pts[(i + 1) % 4][0], pts[(i + 1) % 4][1]); }
    }
}
