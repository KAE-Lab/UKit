/**
 * La rangee Examens et l'ecran qu'elle ouvre, sur une liste gardee inventee. Le fuseau est celui de
 * vitest.config.ts ; la langue des dates, le francais.
 */

import moment from 'moment';
import { beforeAll, describe, expect, it } from 'vitest';

import type { Epreuve, MemoireDesEpreuves } from '../../../shared/examens/epreuves';
import { avecLesEpreuves, derniereLecture, detailDeLEpreuve, echecsAvecLesEpreuves, etatDeLEcran } from './presentation';

const instant = (jour: number, heure: number, minute = 0) => new Date(2026, 11, jour, heure, minute).getTime();

function epreuve(code: string, debut: number, minutes: number): Epreuve {
    return { id: `${code}@${debut}`, debut, fin: debut + minutes * 60_000, intitule: `Matière ${code}`, nature: 'EX', code, batiment: 'A22', salle: 'Amphi A22', place: '12' };
}

const MEMOIRE: MemoireDesEpreuves = {
    epreuves: [epreuve('4TMA301EX', instant(7, 8, 30), 120), epreuve('4TMA302EX', instant(7, 14), 60), epreuve('4TIN305EX', instant(9, 10), 150)],
    anonymat: '118',
    titulaire: null,
    luLe: instant(3, 14, 30),
    sansEpreuveLe: null,
    illisibles: 0,
    retenues: 0,
};

const VALEUR_DU_BLUEPRINT = { nombre: 3, detail: '07/12/2026 08h30 — Matière 4TMA301EX EX (4TMA301EX)', luLe: new Date(instant(3, 14, 30)).toISOString() };

beforeAll(() => { moment.locale('fr'); });

describe('la rangee Examens', () => {
    it('compte ce qui est a venir a l heure de l appareil, et nomme la premiere epreuve', () => {
        const valeurs = avecLesEpreuves({ examens: VALEUR_DU_BLUEPRINT }, MEMOIRE, instant(7, 11));

        expect(valeurs.examens).toEqual({ nombre: 2, detail: 'lun. 7 déc. 14:00 — Matière 4TMA302EX', luLe: VALEUR_DU_BLUEPRINT.luLe });
    });

    it('ne dit jamais zero : une liste toute passee laisse la rangee redevenir une porte', () => {
        const valeurs = avecLesEpreuves({ examens: VALEUR_DU_BLUEPRINT }, MEMOIRE, instant(10, 8));

        expect(valeurs.examens).toEqual({ nombre: null, detail: null, luLe: VALEUR_DU_BLUEPRINT.luLe });
    });

    it('compte une ligne illisible comme a venir : la rangee ne dit jamais moins que la page', () => {
        expect(avecLesEpreuves({}, { ...MEMOIRE, illisibles: 2 }, instant(7, 11)).examens?.nombre).toBe(4);
        // Une epreuve gardee a la place d'une ligne illisible ne compte pas deux fois.
        expect(avecLesEpreuves({}, { ...MEMOIRE, illisibles: 1, retenues: 1 }, instant(6, 11)).examens?.nombre).toBe(3);
        expect(avecLesEpreuves({}, { ...MEMOIRE, epreuves: [], illisibles: 5 }, instant(7, 11)).examens).toMatchObject({ nombre: 5, detail: null });
    });

    it('garde la valeur du Blueprint tant qu aucune liste n est gardee', () => {
        const valeurs = { examens: VALEUR_DU_BLUEPRINT };

        expect(avecLesEpreuves(valeurs, null, instant(7, 11))).toBe(valeurs);
        expect(avecLesEpreuves(valeurs, undefined, instant(7, 11))).toBe(valeurs);
    });

    it('date la ligne de la lecture quand le widget n a pas encore de valeur', () => {
        expect(avecLesEpreuves({}, MEMOIRE, instant(7, 11)).examens?.luLe).toBe(new Date(instant(3, 14, 30)).toISOString());
    });

    it('ecrit la date et l heure en tete, dans la langue de l interface', () => {
        expect(detailDeLEpreuve(MEMOIRE.epreuves[2])).toBe('mer. 9 déc. 10:00 — Matière 4TIN305EX');
    });
});

describe('l echec de la rangee', () => {
    const ECHECS = { examens: 'hors ligne', messagerie: 'hors ligne' };
    const ressaisie = (echec: string) => echec === 'identifiants';

    it('ne cache pas des epreuves deja lues : la rangee garde le compte, l ecran dit l echec', () => {
        expect(echecsAvecLesEpreuves(ECHECS, MEMOIRE, ressaisie)).toEqual({ messagerie: 'hors ligne' });
    });

    it('reste quand rien n est garde, que la derniere liste etait vide, ou qu il demande de ressaisir', () => {
        expect(echecsAvecLesEpreuves(ECHECS, null, ressaisie)).toBe(ECHECS);
        expect(echecsAvecLesEpreuves(ECHECS, { ...MEMOIRE, epreuves: [] }, ressaisie)).toBe(ECHECS);
        const refus = { examens: 'identifiants' };
        expect(echecsAvecLesEpreuves(refus, MEMOIRE, ressaisie)).toBe(refus);
    });

    it('cede aussi a des lignes seulement illisibles : la rangee garde leur compte', () => {
        expect(echecsAvecLesEpreuves(ECHECS, { ...MEMOIRE, epreuves: [], illisibles: 5 }, ressaisie)).toEqual({ messagerie: 'hors ligne' });
    });
});

describe('l ecran des examens', () => {
    it('range les epreuves a venir par jour, avec le nombre de jours qui les separe d aujourd hui', () => {
        const etat = etatDeLEcran(MEMOIRE, instant(6, 20));

        expect(etat).toMatchObject({ genre: 'liste', nombre: 3 });
        expect(etat.genre === 'liste' ? etat.jours.map(({ jour, dans, epreuves }) => [jour, dans, epreuves.length]) : null)
            .toEqual([['2026-12-07', 1, 2], ['2026-12-09', 3, 1]]);
    });

    it('garde une epreuve en cours, et retire celle qui est finie', () => {
        const etat = etatDeLEcran(MEMOIRE, instant(7, 14, 30));

        expect(etat.genre === 'liste' ? etat.jours.flatMap((jour) => jour.epreuves.map((e) => e.code)) : null).toEqual(['4TMA302EX', '4TIN305EX']);
    });

    it('dit que les epreuves lues sont passees, sans conclure qu il n y en aura pas d autre', () => {
        expect(etatDeLEcran(MEMOIRE, instant(12, 8))).toEqual({ genre: 'passees', nombre: 3 });
    });

    it('ne dit jamais « rien de publie » sur une page dont les lignes n ont pas pu etre lues', () => {
        expect(etatDeLEcran({ ...MEMOIRE, epreuves: [], illisibles: 5 }, instant(7, 11))).toEqual({ genre: 'illisibles', nombre: 5 });
        expect(etatDeLEcran({ ...MEMOIRE, illisibles: 1 }, instant(12, 8))).toEqual({ genre: 'illisibles', nombre: 1 });
    });

    it('dit « rien de publie » sur une page qui n affichait aucune epreuve', () => {
        expect(etatDeLEcran({ ...MEMOIRE, epreuves: [] }, instant(7, 11))).toEqual({ genre: 'rien' });
    });

    it('date la derniere lecture, y compris celle qui n a rien rendu apres la liste gardee', () => {
        expect(derniereLecture(MEMOIRE)).toBe(instant(3, 14, 30));
        expect(derniereLecture({ ...MEMOIRE, sansEpreuveLe: instant(4, 9) })).toBe(instant(4, 9));
    });
});
