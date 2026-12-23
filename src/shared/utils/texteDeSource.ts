/**
 * Le texte lisible d'un champ que sa source ecrit parfois en HTML.
 *
 * PRONOTE Campus met du HTML dans un champ iCalendar qui n'en porte pas : le contenu d'une seance s'y
 * ecrit `<span style="font-weight:bold;">Shark Tank pitch</span>`, et la fiche du cours affichait la
 * balise (signale par un etudiant de l'IUT de Bordeaux, mesure le 2026-12-23). Les notes d'un
 * calendrier de telephone en portent aussi, quand elles ont ete ecrites depuis le web.
 *
 * **Seules les balises HTML connues partent.** Le meme PRONOTE nomme ses groupes entre chevrons
 * (`<INFO_BUT_S5><TD>INFO S5B`) : une expression « tout ce qui est entre chevrons » les effacerait.
 * Un nom en capitales, sans attribut et jamais referme, est un groupe et non une balise ; et ce qui suit
 * un nom n'est un attribut qu'avec un `=` (`<TD 1>` est un groupe).
 */

import { decode } from 'html-entities';

const EN_LIGNE = 'a|abbr|b|big|code|em|font|i|img|label|mark|s|small|span|strike|strong|sub|sup|tt|u';
const EN_BLOC = 'address|article|blockquote|body|center|div|dd|dl|dt|footer|h[1-6]|head|header|html|li|main|ol|p|pre|section|table|tbody|td|tfoot|th|thead|tr|ul';

/** Ce qui se jette avec son contenu : une feuille de style n'est pas une note. */
const INVISIBLE = /<(style|script|title)\b[^>]*>[\s\S]*?<\/\1\s*>|<!--[\s\S]*?-->/gi;
const ATTRIBUTS = '\\s+[^<>]*=[^<>]*|\\s*';
const SAUT = new RegExp(`</?(?:br|hr)(?:${ATTRIBUTS})/?>`, 'gi');
/** Un lien dont le texte tait l'adresse : « Rejoindre » sans son `https://` ne mene plus nulle part. */
const LIEN = /<a\s[^<>]*?href\s*=\s*(["'])(https?:[^"']+)\1[^<>]*>([\s\S]*?)<\/a\s*>/gi;
const BALISE = new RegExp(`<(/?)(${EN_LIGNE}|${EN_BLOC})(${ATTRIBUTS})/?>`, 'gi');
const BLOC = new RegExp(`^(?:${EN_BLOC})$`, 'i');

export function texteDeSource(brut: string): string {
    if (!brut.includes('<') && !brut.includes('&')) return brut;

    const minuscules = brut.toLowerCase();
    const sansBalises = brut
        .replace(INVISIBLE, '')
        .replace(SAUT, '\n')
        .replace(LIEN, (_lien, _guillemet: string, adresse: string, texte: string) => (decode(texte).includes(decode(adresse)) ? texte : `${texte} ${adresse}`))
        .replace(BALISE, (balise, fermante: string, nom: string, attributs: string) => {
            const nommeUnGroupe = fermante === ''
                && attributs.trim() === ''
                && nom === nom.toUpperCase()
                && !minuscules.includes(`</${nom.toLowerCase()}>`);
            if (nommeUnGroupe) return balise;
            return BLOC.test(nom) ? '\n' : '';
        });

    // Les entites apres les balises : `&lt;b&gt;` est un texte qui parle d'une balise, pas une balise.
    // `strict` exige le point-virgule : sans lui, `?a=1&copy=2` dans un lien devenait `?a=1©=2`.
    return decode(sansBalises, { scope: 'strict' }).replace(/\u00a0/g, ' ');
}
