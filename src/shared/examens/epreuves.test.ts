/**
 * Les epreuves d'Apogee : la lecture des colonnes et ce que l'appareil garde d'une lecture a l'autre
 * (projection.test.ts dit ce que le Planning et l'agenda en recoivent). Valeurs inventees, de la forme de la page
 * (blueprints/portails/fixtures/bordeaux-examens.html) ; le fuseau est celui de vitest.config.ts.
 */

import { describe, expect, it } from 'vitest';

import { LIGNE_DE_MESSAGE, PAGE, SANS_TABLEAU, sorties as sortiesDeLaPage, TABLEAU_VIDE } from '../../../blueprints/portails/ukit-portail-bordeaux-examens.harnais';

import {
    aVenir,
    joursAvant,
    lireBatiment,
    lireDebut,
    lireDuree,
    lireIntitule,
    lireLesSorties,
    lireMemoire,
    memeTitulaire,
    numeroEtudiant,
    parJour,
    retenir,
    texteDuHtml,
    type LectureDesEpreuves,
} from './epreuves';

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

describe('les colonnes de la page', () => {
    it('lit la date et l heure de l attribut de tri, a l heure de l appareil', () => {
        expect(lireDebut('07/12/2026 08h30', '')).toBe(instant(7, 8, 30));
        // L'attribut sans heure : l'heure de la colonne voisine.
        expect(lireDebut('07/12/2026', '14h00')).toBe(instant(7, 14));
    });

    it('refuse une date qui deborde ou qui n a pas la forme de la page', () => {
        expect(lireDebut('31/02/2026 08h30', '')).toBeNull();
        expect(lireDebut('2026-12-07 08:30', '')).toBeNull();
        expect(lireDebut('07/12/2026', '')).toBeNull();
        expect(lireDebut('07/12/2026 25h00', '')).toBeNull();
    });

    it('lit la date dans la cellule quand l attribut de tri manque', () => {
        const sansAttribut = { ...sorties([ALGEBRE]), dates: [null], jours: ['07/12/2026'] };
        expect(lireLesSorties(sansAttribut, LU_LE)?.epreuves[0]?.debut).toBe(instant(7, 8, 30));
        expect(lireLesSorties({ ...sansAttribut, jours: undefined }, LU_LE)?.illisibles).toBe(1);
    });

    it('lit la duree, dont la page tire l heure de fin qu elle ne donne pas', () => {
        expect(lireDuree('1h30mn')).toBe(90);
        expect(lireDuree('3h00mn')).toBe(180);
        expect(lireDuree('2h')).toBe(120);
        expect(lireDuree('45mn')).toBe(45);
        expect(lireDuree('120mn')).toBe(120);
        expect(lireDuree('0h00mn')).toBeNull();
        expect(lireDuree('13h00mn')).toBeNull();
        expect(lireDuree('')).toBeNull();
        expect(lireDuree('deux heures')).toBeNull();
    });

    it('detache l intitule, la nature et le code', () => {
        expect(lireIntitule('Algèbre linéaire et géométrie EX (4TMA301EX)')).toEqual({ intitule: 'Algèbre linéaire et géométrie', nature: 'EX', code: '4TMA301EX' });
        expect(lireIntitule("Systèmes d'information (4TIN501EX)")).toEqual({ intitule: "Systèmes d'information", nature: null, code: '4TIN501EX' });
        expect(lireIntitule('Projet tutoré')).toEqual({ intitule: 'Projet tutoré', nature: null, code: null });
    });

    it('lit le code du batiment du referentiel apres le campus', () => {
        expect(lireBatiment('Collège ST_A22')).toBe('A22');
        expect(lireBatiment('B8')).toBe('B8');
        expect(lireBatiment('Collège ST_')).toBeNull();
        expect(lireBatiment('')).toBeNull();
    });

    it('rend le texte d une salle lue en HTML, sans les capitales de la feuille de style', () => {
        expect(texteDuHtml('<span class="ps-badge ps-badge-info">Bâtiment A29 Salle 101 à 104 n° impairs</span>')).toBe('Bâtiment A29 Salle 101 à 104 n° impairs');
        expect(texteDuHtml('Amphi &amp; salle&nbsp;3 &#233;tage')).toBe('Amphi & salle 3 étage');
        expect(texteDuHtml(null)).toBe('');
    });
});

describe('une lecture de la page', () => {
    it('donne les epreuves dans l ordre, la fin calculee, la salle decodee et l anonymat une fois', () => {
        const lecture = lire(PROG, ALGEBRE, PROBAS);

        expect(lecture.epreuves.map((e) => e.code)).toEqual(['4TMA301EX', '4TMA302EX', '4TIN305EX']);
        expect(lecture.epreuves[0]).toEqual({
            id: `4TMA301EX@${new Date(instant(7, 8, 30)).toISOString()}`,
            debut: instant(7, 8, 30),
            fin: instant(7, 10, 30),
            intitule: 'Algèbre linéaire et géométrie',
            nature: 'EX',
            code: '4TMA301EX',
            batiment: 'A22',
            salle: 'Amphi A22 PAIR',
            place: '37',
        });
        expect(lecture.anonymat).toBe('118');
        expect(lecture.illisibles).toBe(0);
        expect(lecture.luLe).toBe(LU_LE);
    });

    it('ne touche a rien quand le run ne porte pas la liste (un fichier d avant la version 3)', () => {
        expect(lireLesSorties({ repere: "Votre planning d'examens", nombre: 6, detail: '…' }, LU_LE)).toBeNull();
    });

    it('compte une ligne hors de sa forme sans la deviner, et garde les autres', () => {
        const casse = [...ALGEBRE] as unknown as typeof ALGEBRE;
        const lecture = lire(['07/12/2026 08h30', '08h30', 'deux heures', ...casse.slice(3)] as unknown as typeof ALGEBRE, PROBAS);

        expect(lecture.epreuves.map((e) => e.code)).toEqual(['4TMA302EX']);
        expect(lecture.illisibles).toBe(1);
    });

    it('n aligne pas des colonnes de longueurs differentes : toutes les lignes sont illisibles', () => {
        const brut = sorties([ALGEBRE, PROBAS]);
        const lecture = lireLesSorties({ ...brut, salles: ['Amphi A22 PAIR'] }, LU_LE);

        expect(lecture).toEqual({ epreuves: [], illisibles: 2, anonymat: null, titulaire: null, luLe: LU_LE });
    });

    it('dedoublonne une ligne servie deux fois', () => {
        expect(lire(ALGEBRE, ALGEBRE, PROBAS).epreuves).toHaveLength(2);
    });

    it('ne montre pas de numero d anonymat quand les lignes ne s accordent pas', () => {
        const autre = [...PROBAS.slice(0, 7), '119'] as unknown as typeof PROBAS;
        expect(lire(ALGEBRE, autre).anonymat).toBeNull();
    });
});

describe('ce que l appareil garde', () => {
    const premiere = lire(ALGEBRE, PROBAS, PROG);

    it('garde la premiere lecture telle quelle', () => {
        expect(retenir(null, premiere)).toEqual({ epreuves: premiere.epreuves, anonymat: '118', titulaire: null, luLe: LU_LE, sansEpreuveLe: null, illisibles: 0, retenues: 0 });
    });

    it('suit la page : une epreuve retiree s en va, une salle changee se reprend, une heure changee est une autre epreuve', () => {
        const memoire = retenir(null, premiere);
        const salleChangee = [...PROBAS.slice(0, 5), 'Amphi A29', ...PROBAS.slice(6)] as unknown as typeof PROBAS;
        const heureChangee = ['09/12/2026 14h00', '14h00', ...PROG.slice(2)] as unknown as typeof PROG;
        const suivante = retenir(memoire, { ...lire(salleChangee, heureChangee), luLe: LU_LE + 1 });

        expect(suivante.epreuves.map((e) => e.code)).toEqual(['4TMA302EX', '4TIN305EX']);
        expect(suivante.epreuves[0].salle).toBe('Amphi A29');
        expect(suivante.epreuves[0].id).toBe(memoire.epreuves[1].id);
        expect(suivante.epreuves[1].id).not.toBe(memoire.epreuves[2].id);
        expect(suivante.luLe).toBe(LU_LE + 1);
    });

    it('ne vide jamais une liste connue sur une lecture sans epreuve lisible : il le dit', () => {
        const memoire = retenir(null, premiere);
        const vide = retenir(memoire, { epreuves: [], illisibles: 0, anonymat: null, titulaire: null, luLe: LU_LE + 60_000 });

        expect(vide.epreuves).toEqual(memoire.epreuves);
        expect(vide.luLe).toBe(LU_LE);
        expect(vide.sansEpreuveLe).toBe(LU_LE + 60_000);

        // Des lignes illisibles : la page porte encore des epreuves, la liste connue les represente, et
        // l'ecran ne dit pas qu'elles ont disparu d'Apogee.
        const illisible = retenir(memoire, { epreuves: [], illisibles: 3, anonymat: null, titulaire: null, luLe: LU_LE + 60_000 });
        expect(illisible.epreuves).toEqual(memoire.epreuves);
        expect(illisible).toMatchObject({ illisibles: 3, retenues: 3, sansEpreuveLe: null });

        // La page qui se remplit de nouveau redevient la verite.
        expect(retenir(vide, { ...premiere, luLe: LU_LE + 120_000 }).sansEpreuveLe).toBeNull();
    });

    it('garde une epreuve connue dont la ligne est devenue illisible : elle reste dans le Planning et l agenda', () => {
        const memoire = retenir(null, premiere);
        const probasIllisible = [...PROBAS.slice(0, 2), 'à définir', ...PROBAS.slice(3)] as unknown as typeof PROBAS;
        const suivante = retenir(memoire, { ...lire(ALGEBRE, probasIllisible, PROG), luLe: LU_LE + 1 });

        expect(suivante).toMatchObject({ illisibles: 1, retenues: 1 });
        expect(suivante.epreuves.map((e) => e.code)).toEqual(['4TMA301EX', '4TMA302EX', '4TIN305EX']);
        // Sans ligne illisible, la page redevient la verite : l'epreuve absente s'en va.
        expect(retenir(suivante, { ...lire(ALGEBRE, PROG), luLe: LU_LE + 2 }).epreuves.map((e) => e.code)).toEqual(['4TMA301EX', '4TIN305EX']);
    });

    it('reconnait une epreuve deplacee a son code, ou a son intitule sans code, et pas deux epreuves du meme code', () => {
        const sansCode = ['09/12/2026 10h00', '10h00', '2h30mn', 'Projet tutoré', 'Collège ST_B8', 'Salle B8-101', '91', '118'] as const;
        const deplace = ['10/12/2026 10h00', '10h00', '2h30mn', 'Projet tutoré', 'Collège ST_B8', 'Salle B8-101', '91', '118'] as const;
        const casse = [...PROBAS.slice(0, 2), 'à définir', ...PROBAS.slice(3)] as unknown as typeof PROBAS;
        const memoire = retenir(null, lire(ALGEBRE, PROBAS, sansCode));
        expect(retenir(memoire, lire(ALGEBRE, casse, deplace)).epreuves.filter((e) => e.intitule === 'Projet tutoré')).toHaveLength(1);

        // Deux parties d'une meme epreuve, meme code, deux heures : celle dont la ligne devient illisible reste.
        const partie2 = ['07/12/2026 16h00', '16h00', '1h00mn', ALGEBRE[3], ...ALGEBRE.slice(4)] as unknown as typeof ALGEBRE;
        const partie2Illisible = ['07/12/2026 16h00', '16h00', 'à définir', ALGEBRE[3], ...ALGEBRE.slice(4)] as unknown as typeof ALGEBRE;
        const deuxParties = retenir(null, lire(ALGEBRE, partie2));
        expect(retenir(deuxParties, lire(ALGEBRE, partie2Illisible)).epreuves).toHaveLength(2);
    });

    it('ne garde jamais la liste d un autre compte a la place de la nouvelle, meme vide', () => {
        const deA = retenir(null, { ...premiere, titulaire: '00000001' });
        const videDeB = { epreuves: [], illisibles: 0, anonymat: null, titulaire: '00000002', luLe: LU_LE + 1 };

        expect(retenir(deA, videDeB)).toMatchObject({ epreuves: [], titulaire: '00000002', sansEpreuveLe: null });
        // Du meme compte, une lecture vide garde la liste, et le titulaire suit.
        expect(retenir(deA, { ...videDeB, titulaire: '00000001' })).toMatchObject({ titulaire: '00000001', sansEpreuveLe: LU_LE + 1 });
        expect(retenir(deA, { ...videDeB, titulaire: '00000001' }).epreuves).toHaveLength(3);
    });

    it('garde une lecture vide quand rien n etait connu : la page a repondu sans epreuve', () => {
        expect(retenir(null, { epreuves: [], illisibles: 0, anonymat: null, titulaire: null, luLe: LU_LE })).toEqual({
            epreuves: [], anonymat: null, titulaire: null, luLe: LU_LE, sansEpreuveLe: null, illisibles: 0, retenues: 0,
        });
    });

    it('relit le trousseau defensivement', () => {
        const memoire = retenir(null, premiere);
        expect(lireMemoire(JSON.parse(JSON.stringify(memoire)))).toEqual(memoire);
        expect(lireMemoire(null)).toBeNull();
        expect(lireMemoire([])).toBeNull();
        expect(lireMemoire({ epreuves: [] })).toBeNull();
        const abimee = lireMemoire({ ...memoire, epreuves: [memoire.epreuves[0], { id: 'x', debut: 2, fin: 1, intitule: 'Inversée' }, 'rien'] });
        expect(abimee?.epreuves).toEqual([memoire.epreuves[0]]);
    });
});

describe('ce qui est a venir, a l heure de l appareil', () => {
    const { epreuves } = lire(ALGEBRE, PROBAS, PROG);

    it('ecarte une epreuve finie et garde celle qui est en cours', () => {
        expect(aVenir(epreuves, instant(7, 9)).map((e) => e.code)).toEqual(['4TMA301EX', '4TMA302EX', '4TIN305EX']);
        expect(aVenir(epreuves, instant(7, 10, 30)).map((e) => e.code)).toEqual(['4TMA302EX', '4TIN305EX']);
        expect(aVenir(epreuves, instant(10, 8))).toEqual([]);
    });

    it('range les epreuves par jour et compte les jours qui les separent d aujourd hui', () => {
        expect(parJour(epreuves).map(({ jour, epreuves: du }) => [jour, du.length])).toEqual([['2026-12-07', 2], ['2026-12-09', 1]]);
        expect(joursAvant(instant(7, 8, 30), instant(7, 23, 59))).toBe(0);
        expect(joursAvant(instant(9, 10), instant(7, 23, 59))).toBe(2);
    });
});



describe('sur la page capturee, de bout en bout : le Blueprint, puis cette lecture', () => {
    it('devient six epreuves, la fin calculee, la salle telle que le service l ecrit', () => {
        const lecture = lireLesSorties(sortiesDeLaPage(PAGE), LU_LE);

        expect(lecture?.epreuves).toHaveLength(6);
        expect(lecture?.illisibles).toBe(0);
        expect(lecture?.anonymat).toBe('118');
        // L'analyseur du harnais serialise les accents en entites (`B&#xe2;timent`), un navigateur non : les deux se decodent.
        expect(lecture?.epreuves[1]).toMatchObject({
            intitule: 'Probabilités et statistiques',
            code: '4TMA302EX',
            batiment: 'A29',
            salle: 'Bâtiment A29 Salle 101 à 104 n° impairs',
            place: '203',
            debut: instant(7, 14),
            fin: instant(7, 15),
        });
    });

    it.each([
        ['un tableau sans ligne', TABLEAU_VIDE],
        ['un tableau dont la seule ligne est un message', LIGNE_DE_MESSAGE],
        ['une page sans tableau', SANS_TABLEAU],
    ])('%s ne rend aucune epreuve, ce qui ne vide pas une liste connue', (_cas, page) => {
        const lecture = lireLesSorties(sortiesDeLaPage(page), LU_LE);

        expect(lecture).toMatchObject({ epreuves: [], illisibles: 0, anonymat: null, luLe: LU_LE });
        const connue = retenir(null, lireLesSorties(sortiesDeLaPage(PAGE), LU_LE - 1) as LectureDesEpreuves);
        expect(retenir(connue, lecture as LectureDesEpreuves).epreuves).toHaveLength(6);
    });
});

describe('le titulaire de la liste', () => {
    const lecture = (titulaire: unknown) => lireLesSorties({ ...sorties([ALGEBRE]), titulaire }, LU_LE) as LectureDesEpreuves;

    it('lit le numero etudiant de l en-tete, en chiffres', () => {
        expect(numeroEtudiant(['N° 00012345'])).toBe('00012345');
        expect(numeroEtudiant('N° 12345678')).toBe('12345678');
        expect(numeroEtudiant([])).toBeNull();
        expect(numeroEtudiant('N° 12')).toBeNull();
        expect(lecture(['N° 00012345']).titulaire).toBe('00012345');
    });

    it('ecarte le planning d un autre compte reste ouvert dans la session d Apogee', () => {
        expect(memeTitulaire(lecture(['N° 00012345']), '00099999')).toBe(false);
        expect(memeTitulaire(lecture(['N° 00012345']), '00012345')).toBe(true);
    });

    it('garde la liste quand l un des deux numeros manque : on ne sait pas, on ne retire rien', () => {
        expect(memeTitulaire(lecture([]), '00012345')).toBe(true);
        expect(memeTitulaire(lecture(['N° 00012345']), null)).toBe(true);
    });
});
