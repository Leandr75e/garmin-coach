// Garmin Coach - petites icônes dessinées (les polices de la montre n'ont pas d'emojis)
// Chaque icône est centrée sur (x, y), de taille s (≈ demi-hauteur).
import Toybox.Graphics;
import Toybox.Lang;

(:glance)
module Icones {
    // Lune (sommeil, coucher) : un disque mordu par un disque de la couleur du fond
    function lune(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y, s);
        dc.setColor(Theme.FOND, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x + s * 5 / 10, y - s * 4 / 10, s * 8 / 10);
    }

    // Éclair (énergie)
    function eclair(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([
            [x + s * 3 / 10, y - s], [x - s * 6 / 10, y + s * 15 / 100], [x - s * 5 / 100, y + s * 15 / 100],
            [x - s * 3 / 10, y + s], [x + s * 6 / 10, y - s * 15 / 100], [x + s * 5 / 100, y - s * 15 / 100]
        ]);
    }

    // Cœur (fréquence cardiaque)
    function coeur(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        var r = s * 52 / 100;
        dc.fillCircle(x - r + 1, y - s / 4, r);
        dc.fillCircle(x + r - 1, y - s / 4, r);
        dc.fillPolygon([[x - s, y - s / 8], [x + s, y - s / 8], [x, y + s]]);
    }

    // Coche (mission faite)
    function coche(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        var ep = s / 3;
        if (ep < 2) { ep = 2; }
        dc.setPenWidth(ep);
        dc.drawLine(x - s * 7 / 10, y, x - s / 5, y + s / 2);
        dc.drawLine(x - s / 5, y + s / 2, x + s * 7 / 10, y - s / 2);
        dc.fillCircle(x - s * 7 / 10, y, ep / 2);
        dc.fillCircle(x - s / 5, y + s / 2, ep / 2);
        dc.fillCircle(x + s * 7 / 10, y - s / 2, ep / 2);
        dc.setPenWidth(1);
    }

    // Cible (missions)
    function cible(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawCircle(x, y, s);
        dc.drawCircle(x, y, s * 55 / 100);
        dc.fillCircle(x, y, s * 2 / 10 + 1);
        dc.setPenWidth(1);
    }

    // Haltère (séance)
    function haltere(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        var e = s / 4 + 1;
        dc.fillRectangle(x - s * 6 / 10, y - e / 2, s * 12 / 10, e);
        dc.fillRoundedRectangle(x - s, y - s * 6 / 10, s * 35 / 100, s * 12 / 10, 2);
        dc.fillRoundedRectangle(x + s * 65 / 100, y - s * 6 / 10, s * 35 / 100, s * 12 / 10, 2);
    }

    // Flamme (série de jours)
    function flamme(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y + s * 3 / 10, s * 65 / 100);
        dc.fillPolygon([[x - s * 6 / 10, y + s * 2 / 10], [x, y - s], [x + s * 6 / 10, y + s * 2 / 10]]);
        dc.setColor(Theme.FOND, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(x, y + s * 45 / 100, s * 25 / 100);
    }

    // Trophée (records)
    function trophee(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - s * 6 / 10, y - s, s * 12 / 10, s * 9 / 10, s / 3);
        dc.fillRectangle(x - s / 8, y - s / 10, s / 4 + 1, s * 5 / 10);
        dc.fillRoundedRectangle(x - s / 2, y + s * 6 / 10, s, s * 3 / 10 + 1, 2);
        dc.setPenWidth(2);
        dc.drawCircle(x - s * 6 / 10, y - s * 55 / 100, s * 3 / 10);
        dc.drawCircle(x + s * 6 / 10, y - s * 55 / 100, s * 3 / 10);
        dc.setPenWidth(1);
    }

    // Lecture (démarrer)
    function lecture(dc as Dc, x as Number, y as Number, s as Number, c as Number) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([[x - s * 6 / 10, y - s], [x + s, y], [x - s * 6 / 10, y + s]]);
    }

    // Chevrons haut / bas (pour changer une valeur)
    function chevron(dc as Dc, x as Number, y as Number, s as Number, c as Number, haut as Boolean) as Void {
        dc.setColor(c, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(3);
        var d = haut ? -1 : 1;
        dc.drawLine(x - s, y - d * s / 2, x, y + d * s / 2);
        dc.drawLine(x, y + d * s / 2, x + s, y - d * s / 2);
        dc.setPenWidth(1);
    }

    // Petits points de pagination, verticaux, sur le bord droit (comme les widgets Garmin)
    function pages(dc as Dc, n as Number, i as Number) as Void {
        var cx = dc.getWidth() / 2;
        var cy = dc.getHeight() / 2;
        var r = cx - 12;
        for (var k = 0; k < n; k++) {
            var a = (n - 1) * 5.0 - k * 10.0;   // centré sur 3 h, 10° entre deux points
            var x = Theme.px(cx, r, a);
            var y = Theme.py(cy, r, a);
            dc.setColor(k == i ? Theme.TEXTE : Theme.LIGNE, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(x, y, k == i ? 4 : 3);
        }
    }
}
