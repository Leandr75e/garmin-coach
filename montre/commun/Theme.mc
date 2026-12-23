// Garmin Coach - la charte graphique de la montre (mêmes couleurs que l'app téléphone)
// et les petits dessins réutilisés partout : anneaux à bouts ronds, icônes, textes.
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

(:glance)
module Theme {
    // Couleurs de l'app (fond noir profond, menthe, or, rouge, bleu effort, violet sommeil)
    const FOND = 0x000000;
    const CARTE = 0x121419;
    const PISTE = 0x1C1F26;
    const LIGNE = 0x2A2E36;
    const TEXTE = 0xE9EBEF;
    const GRIS = 0x7C828D;
    const VERT = 0x3DDC97;
    const OR = 0xE6C178;
    const ROUGE = 0xF0697A;
    const BLEU = 0x5AA9F0;
    const VIOLET = 0x9888F0;
    const ORANGE = 0xF0A35E;
    const TURQUOISE = 0x3FC9BB;

    // Couleur de la récupération ("v" vert, "j" jaune, "r" rouge)
    function couleurRecup(c) as Number {
        if (c == null) { return GRIS; }
        if (c.equals("v")) { return VERT; }
        if (c.equals("j")) { return OR; }
        if (c.equals("r")) { return ROUGE; }
        return GRIS;
    }

    // Couleur du grade de ta pierre, de Brut à Éclipse (les mêmes que web/src/lib/grades.ts)
    function couleurPierre(stade) as Number {
        var c = [0x8D929C, 0xCFC8EE, 0xF0A35E, 0x5AA9F0, 0x3DDC97, 0xF0697A, 0xB9F2FF, 0x8F74F7];
        return stade == null || stade < 0 || stade > 7 ? GRIS : c[stade];
    }

    // Points d'effort -> échelle 0 à 21 (la même formule que l'app)
    function effort21(points as Float) as Float {
        return (21.0 * (1.0 - Math.pow(Math.E, -points / 175.0))).toFloat();
    }

    // Couleur de l'énergie (Body Battery)
    function couleurEnergie(v) as Number {
        if (v == null) { return GRIS; }
        if (v >= 60) { return VERT; }
        if (v >= 30) { return OR; }
        return ROUGE;
    }

    // Couleur d'une catégorie de mission (comme dans l'app)
    function couleurCategorie(c) as Number {
        if (c == null) { return GRIS; }
        if (c.equals("Santé")) { return VERT; }
        if (c.equals("Sommeil") || c.equals("Esprit")) { return VIOLET; }
        if (c.equals("Sport")) { return BLEU; }
        if (c.equals("Social")) { return OR; }
        if (c.equals("Nutrition")) { return ORANGE; }
        if (c.equals("Finances")) { return TURQUOISE; }
        if (c.equals("Carrière")) { return ROUGE; }
        if (c.equals("Mental")) { return 0x7CC4F2; }
        return GRIS;
    }

    // Mélange une couleur avec le noir (f = 0..1) : sert pour les "pistes" des anneaux
    function sombre(couleur as Number, f as Float) as Number {
        var r = ((couleur >> 16) & 0xFF) * f;
        var g = ((couleur >> 8) & 0xFF) * f;
        var b = (couleur & 0xFF) * f;
        return (r.toNumber() << 16) | (g.toNumber() << 8) | b.toNumber();
    }

    function lisser(dc as Dc) as Void {
        if (dc has :setAntiAlias) { dc.setAntiAlias(true); }
    }

    // Point sur un cercle (angle en degrés, 0 = 3 h, sens inverse des aiguilles)
    function px(x as Number, r as Number, a as Float) as Number {
        return (x + r * Math.cos(Math.toRadians(a))).toNumber();
    }
    function py(y as Number, r as Number, a as Float) as Number {
        return (y - r * Math.sin(Math.toRadians(a))).toNumber();
    }

    // Arc "jauge" à bouts ronds : part de l'angle debut, dans le sens des aiguilles, sur longueur degrés.
    // part = 0..1 (portion remplie). La piste (fond) est dessinée en couleur sombre.
    function jauge(dc as Dc, x as Number, y as Number, r as Number, ep as Number, couleur as Number,
                   debut as Float, longueur as Float, part as Float, piste as Boolean) as Void {
        dc.setPenWidth(ep);
        if (piste) {
            var cp = sombre(couleur, 0.22);
            dc.setColor(cp, Graphics.COLOR_TRANSPARENT);
            if (longueur >= 359.9) {
                dc.drawCircle(x, y, r);
            } else {
                dc.drawArc(x, y, r, Graphics.ARC_CLOCKWISE, debut, debut - longueur);
                dc.fillCircle(px(x, r, debut), py(y, r, debut), ep / 2);
                dc.fillCircle(px(x, r, debut - longueur), py(y, r, debut - longueur), ep / 2);
            }
        }
        if (part <= 0.0) { return; }
        if (part > 1.0) { part = 1.0; }
        var fin = debut - longueur * part;
        dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
        if (longueur * part >= 359.5) {
            dc.drawCircle(x, y, r);
        } else {
            if (longueur * part >= 1.0) {
                dc.drawArc(x, y, r, Graphics.ARC_CLOCKWISE, debut, fin);
            }
            dc.fillCircle(px(x, r, debut), py(y, r, debut), ep / 2);
            dc.fillCircle(px(x, r, fin), py(y, r, fin), ep / 2);
        }
        dc.setPenWidth(1);
    }

    // Anneau complet qui part de midi (comme les anneaux de l'app)
    function anneau(dc as Dc, x as Number, y as Number, r as Number, ep as Number, couleur as Number, part as Float) as Void {
        jauge(dc, x, y, r, ep, couleur, 90.0, 360.0, part, true);
    }

    // Texte centré (horizontalement et verticalement)
    function texte(dc as Dc, x as Number, y as Number, police, t as String, couleur as Number) as Void {
        dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, police, t, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Petit texte en capitales espacées (étiquettes "RÉCUP", "SÉANCE DU JOUR"...)
    function etiquette(dc as Dc, x as Number, y as Number, t as String, couleur as Number) as Void {
        texte(dc, x, y, Graphics.FONT_XTINY, t.toUpper(), couleur);
    }

    // Pastille arrondie avec texte (badges "Complète", "Allégée"...)
    function pastille(dc as Dc, x as Number, y as Number, t as String, couleur as Number, plein as Boolean) as Void {
        var f = Graphics.FONT_XTINY;
        var l = dc.getTextWidthInPixels(t, f) + 26;
        var h = dc.getFontHeight(f) + 6;
        if (plein) {
            dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x - l / 2, y - h / 2, l, h, h / 2);
            texte(dc, x, y, f, t, FOND);
        } else {
            dc.setColor(sombre(couleur, 0.25), Graphics.COLOR_TRANSPARENT);
            dc.fillRoundedRectangle(x - l / 2, y - h / 2, l, h, h / 2);
            texte(dc, x, y, f, t, couleur);
        }
    }

    // Gros bouton (pilule) : renvoie rien, la zone touchable est gérée par la vue
    function bouton(dc as Dc, x as Number, y as Number, l as Number, t as String, couleur as Number) as Void {
        var f = Graphics.FONT_SMALL;
        var h = dc.getFontHeight(f) + 16;
        var lt = dc.getTextWidthInPixels(t, f) + 48;
        if (lt > l) { l = lt; }
        dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
        dc.fillRoundedRectangle(x - l / 2, y - h / 2, l, h, h / 2);
        texte(dc, x, y, f, t, FOND);
    }

    // Texte sur plusieurs lignes (coupé proprement avec "..." s'il est trop long)
    function paragraphe(dc as Dc, x as Number, y as Number, police, t as String, largeur as Number, lignes as Number, couleur as Number) as Void {
        var h = dc.getFontHeight(police) * lignes + 4;
        var ajuste = Graphics.fitTextToArea(t, police, largeur, h, true);
        if (ajuste == null) { ajuste = t; }
        dc.setColor(couleur, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, police, ajuste, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
    }

    // Heure "23h35" à partir de minutes depuis minuit
    function heure(m) as String {
        if (m == null) { return "--"; }
        var x = m.toNumber() % 1440;
        return (x / 60).toString() + "h" + (x % 60).format("%02d");
    }

    // Durée "7h42" à partir de minutes
    function duree(m) as String {
        if (m == null) { return "--"; }
        var x = m.toNumber();
        return (x / 60).toString() + "h" + (x % 60).format("%02d");
    }

    // "1:05", ou "1:02:05" au-delà d'une heure
    function chrono(s as Number) as String {
        if (s < 3600) { return minSec(s); }
        return (s / 3600).toString() + ":" + ((s / 60) % 60).format("%02d") + ":" + (s % 60).format("%02d");
    }

    // "1:05" à partir de secondes
    function minSec(s as Number) as String {
        if (s < 0) { s = 0; }
        return (s / 60).toString() + ":" + (s % 60).format("%02d");
    }
}
