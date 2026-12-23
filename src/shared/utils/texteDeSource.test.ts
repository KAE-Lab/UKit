import { describe, expect, it } from 'vitest';

import { formatDescription } from './formatUtils';
import { texteDeSource } from './texteDeSource';

describe('texteDeSource', () => {
    it('retire la mise en forme que PRONOTE ecrit dans un iCalendar', () => {
        // Les deux formes mesurees le 2026-12-23 sur l'export de l'IUT de Bordeaux.
        expect(texteDeSource('<span style="font-weight:bold;">Shark Tank pitch</span>')).toBe('Shark Tank pitch');
        expect(texteDeSource('<span  style="color: Silver;"><span style="font-weight:normal; font-style:italic;">Sans titre</span></span>')).toBe('Sans titre');
    });

    it('garde les sauts de ligne et le texte d un lien', () => {
        const brut = '<span style="text-decoration:underline;">Progression</span><br /><a href="https://exemple.fr/j/1?a=1&copy=2">https://exemple.fr/j/1?a=1&copy=2</a>';
        expect(texteDeSource(brut)).toBe('Progression\nhttps://exemple.fr/j/1?a=1&copy=2');
        expect(texteDeSource('<p>Salle 12</p><p>Apporter un casque</p>').split('\n').filter((l) => l !== '')).toEqual(['Salle 12', 'Apporter un casque']);
    });

    it('n efface pas un groupe nomme entre chevrons, ni une comparaison', () => {
        const groupes = '<INFO_BUT_S5><TD>INFO S5B, <INFO_BUT_S5><Groupes FI>INFO FI X';
        expect(texteDeSource(groupes)).toBe(groupes);
        expect(texteDeSource('si x < 3 et y > 2, <3')).toBe('si x < 3 et y > 2, <3');
        expect(texteDeSource('<INFO_BUT_S5><TD 1>INFO S5B')).toBe('<INFO_BUT_S5><TD 1>INFO S5B');
        expect(texteDeSource('a <b et c> d')).toBe('a <b et c> d');
    });

    it('garde l adresse d un lien dont le texte la tait, et lit un saut qui porte un attribut', () => {
        expect(texteDeSource('<a href="https://visio.exemple.fr/j/1">Rejoindre</a><br clear="all">Salle 4')).toBe('Rejoindre https://visio.exemple.fr/j/1\nSalle 4');
    });

    it('lit les balises en capitales quand elles se referment ou portent un attribut', () => {
        expect(texteDeSource('<B>Examen</B> <FONT color="red">final</FONT><BR>Salle 4')).toBe('Examen final\nSalle 4');
    });

    it('decode les entites une seule fois, apres les balises', () => {
        expect(texteDeSource('Bases &amp; donn&#233;es&nbsp;: l&#39;index')).toBe("Bases & données : l'index");
        expect(texteDeSource('la balise &lt;b&gt;')).toBe('la balise <b>');
    });

    it('jette une feuille de style avec son contenu', () => {
        expect(texteDeSource('<style>p{color:red}</style>Rendez-vous<!-- note -->')).toBe('Rendez-vous');
    });

    it('rend un texte nu tel quel', () => {
        expect(texteDeSource('R5.03 Animation\n203  BUT3B')).toBe('R5.03 Animation\n203  BUT3B');
    });
});

describe('formatDescription (Celcat)', () => {
    it('garde `<br />` comme separateur de champs, et retire toute autre balise', () => {
        const brut = 'TP\r\n\r\n<br />\r\n\r\n4TGA911U  Dimensionnement avanc&#233;\r\n\r\n<br />\r\n\r\n<b>MARTIN Alice</b>';
        expect(formatDescription(brut).split(';')).toEqual(['TP', '4TGA911U  Dimensionnement avancé', 'MARTIN Alice']);
    });
});
