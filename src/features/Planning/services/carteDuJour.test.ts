/** La journee en une carte : ce qu'elle montre, et quand elle se tait (lot 6). */

import { describe, expect, it } from 'vitest';

import { composerLaCarte, trousDuJour } from './carteDuJour';
import type { Changement } from './changements';
import { minutesDe } from './frise';

const h = (heure: string) => minutesDe(heure) as number;
const el = (starttime: string, endtime: string, morceaux: { source?: 'telephone'; journeeEntiere?: boolean; epreuve?: string; subject?: string; lieu?: string } = {}) => ({ starttime, endtime, ...morceaux });
const epreuve = (starttime: string, endtime: string) => el(starttime, endtime, { source: 'telephone', epreuve: `4TIN305EX@${starttime}`, subject: 'Programmation fonctionnelle', lieu: 'Amphi A28 IMPAIR' });
const journee = [el('08:00', '10:00'), el('10:15', '12:00'), el('13:30', '15:30'), el('16:30', '17:30')];
const retire: Changement = { genre: 'retire', cours: { id: 'x', sujet: 'Anglais', type: 'TD', debut: '10:15', fin: '12:00', salle: '' } };

describe('trousDuJour', () => {
    it('ne compte que les ecarts de 45 minutes ou plus', () => {
        expect(trousDuJour(journee).map((t) => [t.debut, t.fin])).toEqual([[h('12:00'), h('13:30')], [h('15:30'), h('16:30')]]);
    });

    it('ignore une journee entiere et une heure illisible', () => {
        expect(trousDuJour([el('08:00', '09:00'), el('', '', { journeeEntiere: true }), el('Invalid date', '11:00'), el('11:00', '12:00')])).toHaveLength(1);
    });
});

describe('composerLaCarte', () => {
    it('nomme une epreuve de l\'emploi du temps avec sa salle, sans la compter comme un cours', () => {
        const ds = { ...el('14:00', '16:00', { epreuve: 'uid-1', subject: 'Devoir surveillé' }), natures: { 'Mme MARTIN': 'enseignant', 'Salle 105': 'salle' } };
        const carte = composerLaCarte([el('08:00', '10:00'), ds], h('07:00'), []);
        expect(carte).toMatchObject({ nombreDeCours: 1, nombreDEpreuves: 1 });
        expect(carte?.epreuves).toEqual([{ debut: h('14:00'), fin: h('16:00'), intitule: 'Devoir surveillé', lieu: 'Salle 105' }]);
    });

    it('dit la journee : ses bornes, ses segments, ses cours et ses trous', () => {
        const carte = composerLaCarte(journee, h('07:00'), []);
        expect(carte?.jauge).toMatchObject({ debut: h('08:00'), fin: h('17:30'), maintenant: null });
        expect(carte?.jauge?.segments[0]).toEqual({ debut: h('08:00'), fin: h('10:00') });
        expect(carte?.nombreDeCours).toBe(4);
        expect(carte?.trous).toHaveLength(2);
        expect(carte?.dureeDesTrous).toBe(150);
    });

    it('fond les cours superposes en une plage, et garde distincts ceux qui se touchent', () => {
        const carte = composerLaCarte([el('09:30', '12:20'), el('09:30', '12:20'), el('12:20', '13:00'), el('14:00', '16:50'), el('15:30', '17:30')], h('07:00'), []);
        expect(carte?.jauge?.segments).toEqual([
            { debut: h('09:30'), fin: h('12:20') }, { debut: h('12:20'), fin: h('13:00') }, { debut: h('14:00'), fin: h('17:30') },
        ]);
    });

    it('pose l heure dans la journee', () => {
        expect(composerLaCarte(journee, h('12:40'), [])?.jauge?.maintenant).toBe(h('12:40'));
    });

    it('ne compte pas les evenements du telephone parmi les cours', () => {
        expect(composerLaCarte([el('08:00', '10:00'), el('12:00', '13:00', { source: 'telephone' })], h('07:00'), [])?.nombreDeCours).toBe(1);
    });

    it('se tait un jour sans element, une journee finie, un cours seul, une journee sans trou', () => {
        expect(composerLaCarte([], h('07:00'), [])).toBeNull();
        expect(composerLaCarte(journee, h('17:30'), [])).toBeNull();
        expect(composerLaCarte([el('08:00', '10:00')], h('07:00'), [])).toBeNull();
        expect(composerLaCarte([el('08:00', '10:00'), el('10:15', '12:00')], h('07:00'), [])).toBeNull();
    });

    it('nomme l epreuve du jour, seule dans la journee comme au milieu des cours, tant qu elle n est pas finie', () => {
        expect(composerLaCarte([epreuve('14:00', '15:00')], h('09:00'), [])).toMatchObject({
            jauge: null,
            nombreDeCours: 0,
            nombreDEpreuves: 1,
            epreuves: [{ debut: h('14:00'), fin: h('15:00'), intitule: 'Programmation fonctionnelle', lieu: 'Amphi A28 IMPAIR' }],
        });
        // Une journee sans trou se tait d'habitude ; une epreuve la garde, sans compter parmi les cours.
        const avecCours = composerLaCarte([el('08:00', '10:00'), el('10:15', '12:00'), epreuve('12:15', '13:45')], h('07:00'), []);
        expect(avecCours?.nombreDeCours).toBe(2);
        expect(avecCours?.epreuves).toHaveLength(1);
        // En cours, elle se nomme encore ; finie, elle ne se nomme plus.
        expect(composerLaCarte([epreuve('14:00', '15:00')], h('14:30'), [])?.epreuves).toHaveLength(1);
        expect(composerLaCarte([el('08:00', '10:00'), el('10:15', '12:00'), epreuve('08:30', '09:30')], h('10:00'), [])).toBeNull();
    });

    it('dit un cours retire meme la journee finie, ou sans plage horaire', () => {
        expect(composerLaCarte(journee, h('18:00'), [retire])).toMatchObject({ jauge: null, trous: [], epreuves: [], changements: [retire] });
        expect(composerLaCarte([el('', '', { journeeEntiere: true })], h('09:00'), [retire])?.changements).toEqual([retire]);
    });

    it('parle pour une journee sans trou quand quelque chose a change', () => {
        expect(composerLaCarte([el('08:00', '10:00'), el('10:15', '12:00')], h('07:00'), [retire])?.jauge?.segments).toHaveLength(2);
    });

    it('parle pour un cours seul quand quelque chose a change', () => {
        const carte = composerLaCarte([el('08:00', '10:00')], h('07:00'), [retire]);
        expect(carte?.jauge).toBeNull();
        expect(carte?.changements).toEqual([retire]);
    });
});
