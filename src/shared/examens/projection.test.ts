/**
 * Les epreuves d'Apogee dans le Planning et dans l'agenda du telephone, et les rangees de Celcat qu'elles
 * remplacent. Valeurs inventees, de la forme de la page (blueprints/portails/fixtures/bordeaux-examens.html) ;
 * le fuseau est celui de vitest.config.ts.
 */

import moment from 'moment';
import { describe, expect, it } from 'vitest';

import { lireLesSorties, type Epreuve, type LectureDesEpreuves } from './epreuves';
import {
    epreuvesDeLAgenda,
    epreuvesParJour,
    evenementDeLEpreuve,
    idDansLAgenda,
    racineDuCode,
    sansLesCoursDesEpreuves,
    signatureDeLAgenda,
    type TextesDesEpreuves,
} from './projection';

const TEXTES: TextesDesEpreuves = {
    libelle: 'Épreuve',
    place: (place) => `Place ${place}`,
    batiment: (code) => `Bâtiment ${code}`,
    source: 'Apogée',
    titreDansLAgenda: (intitule) => `Épreuve : ${intitule}`,
};

const LU_LE = new Date(2026, 11, 3, 14, 30).getTime();

/** Les huit colonnes du Blueprint, une ligne par epreuve. */
function sorties(lignes: readonly (readonly [string, string, string, string, string, string, string, string])[]): Record<string, unknown> {
    const colonne = (i: number) => lignes.map((ligne) => ligne[i]);
    return {
        repere: "Votre planning d'examens",
        nombre: lignes.length,
        detail: '',
        dates: colonne(0),
        heures: colonne(1),
        durees: colonne(2),
        intitules: colonne(3),
        batiments: colonne(4),
        salles: colonne(5),
        places: colonne(6),
        anonymats: colonne(7),
    };
}

const ALGEBRE = ['07/12/2026 08h30', '08h30', '2h00mn', 'Algèbre linéaire et géométrie EX (4TMA301EX)', 'Collège ST_A22', '<span class="ps-badge ps-badge-info">Amphi A22 PAIR</span>', '37', '118'] as const;
const PROBAS = ['07/12/2026 14h00', '14h00', '1h00mn', 'Probabilités et statistiques EX (4TMA302EX)', 'Collège ST_A29', '<span class="ps-badge ps-badge-info">Bâtiment A29 Salle 101 à 104 n° impairs</span>', '203', '118'] as const;
const PROG = ['09/12/2026 10h00', '10h00', '2h30mn', 'Programmation fonctionnelle EX (4TIN305EX)', 'Collège ST_B8', '<span class="ps-badge ps-badge-info">Grand amphithéâtre Est</span>', '91', '118'] as const;

function lire(...lignes: (readonly [string, string, string, string, string, string, string, string])[]): LectureDesEpreuves {
    const lecture = lireLesSorties(sorties(lignes), LU_LE);
    if (lecture === null) throw new Error('la lecture porte la liste');
    return lecture;
}

const instant = (jour: number, heure: number, minute = 0) => new Date(2026, 11, jour, heure, minute).getTime();

describe('dans le Planning', () => {
    const { epreuves } = lire(ALGEBRE, PROBAS, PROG);
    const options = { couleur: 'epreuve', point: (code: string) => (code === 'A22' ? { lat: 44.8, lng: -0.6 } : null) };

    it('s affiche comme un evenement du telephone, marque comme epreuve, jamais comme un cours', () => {
        const evenement = evenementDeLEpreuve(epreuves[0], TEXTES, options);

        expect(evenement).toMatchObject({
            id: `examen:${epreuves[0].id}`,
            source: 'telephone',
            epreuve: epreuves[0].id,
            color: 'epreuve',
            starttime: '08:30',
            endtime: '10:30',
            schedule: '08:30-10:30',
            subject: 'Algèbre linéaire et géométrie',
            category: 'Épreuve',
            lieu: 'Amphi A22 PAIR',
            description: 'Place 37\nApogée',
            natures: { 'Place 37': 'place', Apogée: 'information' },
            point: { lat: 44.8, lng: -0.6 },
        });
        expect(evenement.toFilter).toBeNull();
    });

    it('nomme le batiment quand la salle ne le dit pas', () => {
        const evenement = evenementDeLEpreuve(epreuves[2], TEXTES, options);

        expect(evenement.description).toBe('Bâtiment B8\nPlace 91\nApogée');
        expect(evenement.natures).toMatchObject({ 'Bâtiment B8': 'salle' });
        expect(evenement.point).toBeUndefined();
    });

    it('sans marque, pour l ecran des examens : ni badge ni source a chaque rangee', () => {
        const evenement = evenementDeLEpreuve(epreuves[0], TEXTES, { ...options, sansMarque: true });

        expect(evenement.category).toBe('');
        expect(evenement.description).toBe('Place 37');
    });

    it('se range au jour de l epreuve, passee comprise, et seulement les jours demandes', () => {
        const jours = [moment('2026-12-07'), moment('2026-12-08')];
        const parJours = epreuvesParJour(epreuves, jours, TEXTES, options);

        expect([...parJours.keys()]).toEqual(['2026-12-07']);
        expect(parJours.get('2026-12-07')?.map((e) => e.subject)).toEqual(['Algèbre linéaire et géométrie', 'Probabilités et statistiques']);
    });
});

describe('dans l agenda du telephone', () => {
    const { epreuves } = lire(ALGEBRE, PROBAS, PROG);

    it('ne pose que les epreuves a venir, titrees comme epreuves, le lieu complet, sans numero d anonymat', () => {
        const agenda = epreuvesDeLAgenda(epreuves, instant(7, 12), TEXTES);

        expect(agenda.map((e) => e.id)).toEqual([idDansLAgenda(epreuves[1]), idDansLAgenda(epreuves[2])]);
        // L'identifiant range l'epreuve dans `previousSyncData`, en clair : ni son code ni son heure.
        expect(agenda[0].id).toMatch(/^examen:[0-9a-f]{16}$/);
        expect(idDansLAgenda(epreuves[1])).toBe(idDansLAgenda({ ...epreuves[1] }));
        expect(new Set(epreuves.map(idDansLAgenda)).size).toBe(3);
        expect(agenda[1]).toMatchObject({
            subject: 'Épreuve : Programmation fonctionnelle',
            lieu: 'Grand amphithéâtre Est, Bâtiment B8',
            description: 'Place 91\nApogée',
        });
        expect(JSON.stringify(agenda)).not.toContain('118');
    });

    it('change de signature quand une salle change, pas quand rien ne bouge', () => {
        const avant = signatureDeLAgenda(epreuvesDeLAgenda(epreuves, instant(7, 12), TEXTES));
        const pareil = signatureDeLAgenda(epreuvesDeLAgenda(lire(ALGEBRE, PROBAS, PROG).epreuves, instant(7, 12), TEXTES));
        const deplacees: Epreuve[] = epreuves.map((e) => (e.code === '4TIN305EX' ? { ...e, salle: 'Amphi B8' } : e));

        expect(pareil).toBe(avant);
        expect(signatureDeLAgenda(epreuvesDeLAgenda(deplacees, instant(7, 12), TEXTES))).not.toBe(avant);
    });
});

describe('un cours que l epreuve remplace', () => {
    const { epreuves } = lire(ALGEBRE, PROBAS, PROG);
    const options = { couleur: 'epreuve', point: () => null };
    const dansLePlanning = epreuves.map((e) => evenementDeLEpreuve(e, TEXTES, options));
    const cours = (id: string, ues: string[], debut: number, fin: number) => ({
        id, ues, subject: 'Algèbre', category: 'Examens', date: { start: new Date(debut).toISOString(), end: new Date(fin).toISOString() },
    });

    it('lit la racine commune a une UE et a son epreuve', () => {
        expect(racineDuCode('4TMA301U')).toBe('4TMA301');
        expect(racineDuCode('4TMA301EX')).toBe('4TMA301');
        expect(racineDuCode('Projet tutoré')).toBeNull();
    });

    it('retire les rangees « Examens » de Celcat de la meme UE, aux memes heures, une par amphitheatre', () => {
        const amphiG = cours('g', ['4TMA301U'], instant(7, 8, 30), instant(7, 10, 30));
        const amphiD = cours('d', ['4TMA301U'], instant(7, 8, 30), instant(7, 10, 30));
        const td = cours('td', ['4TMA399U'], instant(7, 8, 30), instant(7, 10, 30));
        const apres = cours('apres', ['4TMA301U'], instant(7, 11), instant(7, 12));

        expect(sansLesCoursDesEpreuves([amphiG, amphiD, td, apres], dansLePlanning).map((c) => c.id)).toEqual(['td', 'apres']);
    });

    it('ne retire rien sans epreuve, ni un evenement du telephone', () => {
        const rendezVous = { ...cours('tel', ['4TMA301U'], instant(7, 8, 30), instant(7, 10, 30)), source: 'telephone' };
        expect(sansLesCoursDesEpreuves([rendezVous], dansLePlanning)).toHaveLength(1);
        expect(sansLesCoursDesEpreuves([cours('g', ['4TMA301U'], instant(7, 8, 30), instant(7, 10, 30))], [])).toHaveLength(1);
    });
});
