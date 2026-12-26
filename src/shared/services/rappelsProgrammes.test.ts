/**
 * Le partage des rappels : ce qu'une lecture du Planning remplace, et ce qu'elle laisse en place.
 *
 *     npm test
 */

import moment from 'moment';
import { describe, expect, test } from 'vitest';

import { couvertureDe, repartirLesRappels, semainesDesRappels, signatureDesRappels, type RappelPose } from './rappelsProgrammes';

const SIGNATURE = signatureDesRappels('bordeaux', ['INF-A1'], [], 15);
const LUNDI = couvertureDe([moment('2026-09-14')]);

const pose = (id: string, debut: string, pour = SIGNATURE): RappelPose => ({ id, donnees: { courseId: id, debut, pour } });
const partager = (poses: RappelPose[], debuts: string[], couverture: typeof LUNDI | 'tout' = LUNDI, plafond = 20) => {
    const { annuler, poser } = repartirLesRappels(poses, debuts.map((debut) => ({ debut })), { couverture: couverture === 'tout' ? undefined : couverture, signature: SIGNATURE, plafond });
    return { annuler: annuler.sort(), poser: poser.map(({ debut }) => debut) };
};

describe('repartirLesRappels', () => {
    test('ouvrir la journée de lundi garde les rappels de mardi', () => {
        expect(partager([pose('lundi', '2026-09-14T08:00:00'), pose('mardi', '2026-09-15T08:00:00')], []))
            .toEqual({ annuler: ['lundi'], poser: [] });
    });

    test('la journée relue remplace la sienne', () => {
        expect(partager([pose('ancien', '2026-09-14T08:00:00'), pose('mardi', '2026-09-15T08:00:00')], ['2026-09-14T10:00:00']))
            .toEqual({ annuler: ['ancien'], poser: ['2026-09-14T10:00:00'] });
    });

    test('sans couverture, la lecture vaut pour tout', () => {
        expect(partager([pose('mardi', '2026-09-15T08:00:00')], ['2026-09-16T08:00:00'], 'tout'))
            .toEqual({ annuler: ['mardi'], poser: ['2026-09-16T08:00:00'] });
    });

    test('un cours hors des jours lus ne se pose pas : son rappel est déjà là', () => {
        expect(partager([pose('mardi', '2026-09-15T08:00:00')], ['2026-09-15T08:00:00'])).toEqual({ annuler: [], poser: [] });
    });

    test('un rappel posé sous d’autres réglages, ou avant la trace, ne reste jamais', () => {
        const autreDelai = signatureDesRappels('bordeaux', ['INF-A1'], [], 30);
        const autreGroupe = signatureDesRappels('bordeaux', ['INF-A2'], [], 15);
        expect(partager([
            pose('delai', '2026-09-15T08:00:00', autreDelai),
            pose('groupe', '2026-09-15T08:00:00', autreGroupe),
            { id: 'ancien', donnees: { courseId: 'ancien' } },
            { id: 'vide', donnees: null },
        ], [])).toEqual({ annuler: ['ancien', 'delai', 'groupe', 'vide'], poser: [] });
    });

    test('le jour est celui de Paris, pas celui de l’heure universelle', () => {
        // 22 h 30 en heure universelle le dimanche : lundi, 0 h 30, a Paris.
        expect(partager([pose('nuit', '2026-09-13T22:30:00.000Z')], [])).toEqual({ annuler: ['nuit'], poser: [] });
    });

    test('le plafond garde les plus proches, anciens et nouveaux confondus', () => {
        expect(partager(
            [pose('mardi', '2026-09-15T08:00:00'), pose('jeudi', '2026-09-17T08:00:00')],
            ['2026-09-14T14:00:00', '2026-09-14T08:00:00'],
            LUNDI, 3,
        )).toEqual({ annuler: ['jeudi'], poser: ['2026-09-14T08:00:00', '2026-09-14T14:00:00'] });
    });

    test('quoi qu’on lise, jamais plus que le plafond, et jamais deux fois le même jour relu', () => {
        for (let essai = 0; essai < 200; essai += 1) {
            const jour = (n: number) => `2026-09-${String(14 + ((essai * 7 + n * 5) % 14)).padStart(2, '0')}T${String(8 + (n % 10)).padStart(2, '0')}:00:00`;
            const poses = Array.from({ length: essai % 21 }, (_, n) => pose(`p${n}`, jour(n)));
            const debuts = Array.from({ length: (essai * 3) % 25 }, (_, n) => jour(n + 3));
            const couverture = couvertureDe([moment('2026-09-14'), moment('2026-09-14').add(essai % 7, 'days')]);
            const { annuler, poser } = partager(poses, debuts, couverture);
            const restent = poses.filter(({ id }) => !annuler.includes(id));
            expect(restent.length + poser.length).toBeLessThanOrEqual(20);
            const jours = restent.map(({ donnees }) => (donnees as { debut: string }).debut.slice(0, 10));
            expect(jours.every((j) => j < couverture.debut || j > couverture.fin)).toBe(true);
        }
    });
});

describe('semainesDesRappels', () => {
    test('du lundi au mercredi, la semaine en cours suffit', () => {
        expect(semainesDesRappels('2026-09-16T20:00:00')).toEqual([{ year: 2026, week: 38 }]);
    });

    test('du jeudi au dimanche, la suivante aussi : lundi doit sonner', () => {
        expect(semainesDesRappels('2026-09-17T07:00:00')).toEqual([{ year: 2026, week: 38 }, { year: 2026, week: 39 }]);
        expect(semainesDesRappels('2026-09-20T21:00:00')).toEqual([{ year: 2026, week: 38 }, { year: 2026, week: 39 }]);
    });

    test('le passage d’une année suit l’année ISO', () => {
        expect(semainesDesRappels('2027-01-03T12:00:00')).toEqual([{ year: 2026, week: 53 }, { year: 2027, week: 1 }]);
    });
});

test('la signature ne dépend pas de l’ordre des favoris ni des filtres', () => {
    expect(signatureDesRappels('bordeaux', ['a', 'b'], ['x', 'y'], 15)).toBe(signatureDesRappels('bordeaux', ['b', 'a'], ['y', 'x'], 15));
});
