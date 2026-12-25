/**
 * Le widget Examens du College ST, joue contre la page qu'il lit : le planning d'Apogee, capture le
 * 2026-12-03 en periode de partiels et anonymise (fixtures/bordeaux-examens.html).
 *
 * Le fichier joue une WebView sur l'appareil, que la suite ne peut pas monter. Ce qu'elle peut
 * verifier, c'est que **ses selecteurs lisent cette page-la** et que ses sorties deviennent la bonne
 * rangee — et, depuis la version 3, les huit colonnes de la liste. Le harnais
 * (ukit-portail-bordeaux-examens.harnais.ts) rejoue les lectures du step `planning` avec l'analyseur CSS
 * du moteur, puis rend les `outputs` du fichier avec son moteur de gabarits.
 */

import { renderValue } from '@aetherius/engine';
import { describe, expect, it } from 'vitest';

import { projeterWidget } from '../../src/features/Scolarite/widgets/projection';
import blueprint from './ukit-portail-bordeaux-examens.blueprint.json';
import {
    attenteDOuverture,
    jouerExtraction,
    LIGNE_DE_MESSAGE,
    lire,
    PAGE,
    PROXY_502,
    SANS_TABLEAU,
    sorties,
    TABLEAU_VIDE,
} from './ukit-portail-bordeaux-examens.harnais';

const LU_LE = '2026-12-03T14:30:00.000Z';

describe('ukit.portail.bordeaux.examens, sur le planning capture', () => {
    it('compte les six epreuves et nomme la premiere, date et heure en tete', () => {
        const rendu = sorties(PAGE);

        expect(rendu.repere).toBe("Votre planning d'examens");
        expect(rendu.nombre).toBe(6);
        expect(rendu.detail).toBe('07/12/2026 08h30 — Algèbre linéaire et géométrie EX (4TMA301EX)');
    });

    it('devient la rangee « 6 examens a venir », avec la premiere epreuve dessous', () => {
        expect(projeterWidget(sorties(PAGE), LU_LE)).toEqual({
            nombre: 6,
            detail: '07/12/2026 08h30 — Algèbre linéaire et géométrie EX (4TMA301EX)',
            luLe: LU_LE,
        });
    });

    it('lit la premiere ligne du serveur, deja chronologique : le script de la page ne retrie qu au clic', () => {
        const quand = lire(PAGE, 'table.ps-table tbody tr td:first-child', 'attr', 'data-sort-value');
        const cle = (valeur: string) => valeur.replace(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2})h(\d{2})$/, '$3$2$1$4$5');

        expect(quand).toHaveLength(6);
        expect([...quand].sort((a, b) => cle(a).localeCompare(cle(b)))).toEqual(quand);
    });

    // Zero n'est jamais une reponse : un tableau vide ou absent ne distingue pas « rien de prevu » de
    // « rien de publie encore ». Un « aucun examen » faux ferait manquer une epreuve ; une porte muette
    // ne trompe personne.
    it.each([
        ['un tableau sans ligne', TABLEAU_VIDE],
        ['un tableau dont la seule ligne est un message', LIGNE_DE_MESSAGE],
        ['une page sans tableau', SANS_TABLEAU],
    ])('%s ne dit jamais « aucun examen » : la rangee redevient une porte', (_cas, page) => {
        const rendu = sorties(page);

        expect(rendu).toMatchObject({ repere: '', nombre: null, detail: '' });
        expect(projeterWidget(rendu, LU_LE)).toEqual({ nombre: null, detail: null, luLe: LU_LE });
    });

    it('les deux pages derivees sont bien ce qu elles disent', () => {
        expect(lire(TABLEAU_VIDE, 'table.ps-table thead th', 'text')).toHaveLength(8);
        expect(lire(TABLEAU_VIDE, 'table.ps-table tbody tr', 'text')).toHaveLength(0);
        expect(SANS_TABLEAU).not.toContain('ps-table');
    });

    it('l attente d ouverture reconnait le planning, et pas la page du frontal en panne', () => {
        const attente = attenteDOuverture();

        expect(lire(PAGE, attente, 'text')).toHaveLength(1);
        expect(lire(PROXY_502, attente, 'text')).toHaveLength(0);
        // Sans titre de planning, le repere leve : le run echoue sur son attente nommee
        // (EXAMENS_INDISPONIBLE) bien avant, et la rangee ne dit rien de faux sur une panne.
        expect(() => jouerExtraction(PROXY_502, 'planning')).toThrow(/no element matched/);
    });

    it('ne lit que le contrat de widget, les huit colonnes et le numero etudiant, jamais le nom', () => {
        // Le numero sert a l'application a ecarter le planning d'un autre compte ; le nom reste sur la page.
        // Rien n'est journalise (`debug: false`).
        expect(Object.keys(blueprint.outputs).sort()).toEqual([
            'anonymats', 'batiments', 'dates', 'detail', 'durees', 'heures', 'intitules', 'jours', 'nombre', 'places', 'repere', 'salles', 'titulaire',
        ]);
        expect(JSON.stringify(blueprint.steps)).not.toMatch(/ps-user-name|ps-user-avatar/);
        expect(sorties(PAGE).titulaire).toEqual(['N° 00000000']);
        expect(blueprint.options.debug).toBe(false);
    });
});

describe('ukit.portail.bordeaux.examens, la liste des epreuves (version 3)', () => {
    const COLONNES = ['dates', 'jours', 'heures', 'durees', 'intitules', 'batiments', 'salles', 'places', 'anonymats'];

    it('rend huit colonnes paralleles, une valeur par epreuve, dans l ordre des lignes', () => {
        const rendu = sorties(PAGE);

        for (const colonne of COLONNES) expect(rendu[colonne], colonne).toHaveLength(6);
        expect((rendu.dates as string[])[1]).toBe('07/12/2026 14h00');
        expect((rendu.jours as string[])[1]).toBe('07/12/2026');
        expect((rendu.heures as string[])[1]).toBe('14h00');
        expect((rendu.durees as string[])[1]).toBe('1h00mn');
        expect((rendu.intitules as string[])[1]).toBe('Probabilités et statistiques EX (4TMA302EX)');
        expect((rendu.batiments as string[])[1]).toBe('Collège ST_A29');
        expect((rendu.places as string[])[1]).toBe('203');
        expect((rendu.anonymats as string[])[1]).toBe('118');
    });

    it('lit la salle en HTML, la ou la feuille de style la met en capitales a l ecran', () => {
        const salle = (sorties(PAGE).salles as string[])[0];

        expect(salle).toBe('<span class="ps-badge ps-badge-info">Amphi A22 PAIR</span>');
    });

    it.each([
        ['un tableau sans ligne', TABLEAU_VIDE],
        ['un tableau dont la seule ligne est un message', LIGNE_DE_MESSAGE],
        ['une page sans tableau', SANS_TABLEAU],
    ])('%s rend huit colonnes vides', (_cas, page) => {
        const rendu = sorties(page);

        for (const colonne of COLONNES) expect(rendu[colonne], colonne).toEqual([]);
    });

    it('une ligne de message au-dessus des epreuves ne decale aucune colonne, et la rangee nomme la premiere epreuve', () => {
        const page = PAGE.replace('<tbody>', '<tbody>\n<tr><td colspan="8">Message inventé</td></tr>');
        const rendu = sorties(page);

        for (const colonne of COLONNES) expect(rendu[colonne], colonne).toHaveLength(6);
        expect((rendu.dates as string[])[0]).toBe('07/12/2026 08h30');
        // La version 2 levait ici : `first` sur la cellule d'une premiere ligne qui n'avait pas de quatrieme.
        expect(rendu.detail).toBe('07/12/2026 08h30 — Algèbre linéaire et géométrie EX (4TMA301EX)');
    });
});

describe('ukit.portail.bordeaux.examens, les epreuves passees (version 4)', () => {
    const PREMIERE = '07/12/2026 08h30 — Algèbre linéaire et géométrie EX (4TMA301EX)';
    const DEUXIEME = '07/12/2026 14h00 — Probabilités et statistiques EX (4TMA302EX)';

    it.each([
        ['avant la premiere', new Date(2026, 11, 7, 8, 0), 6, PREMIERE],
        ['pendant la premiere, qui dure deux heures', new Date(2026, 11, 7, 10, 29), 6, PREMIERE],
        ['a sa derniere minute', new Date(2026, 11, 7, 10, 30), 5, DEUXIEME],
        ['entre les deux du meme jour', new Date(2026, 11, 7, 12, 0), 5, DEUXIEME],
    ])('%s, la rangee compte ce qui reste et nomme la suivante', (_cas, maintenant, nombre, detail) => {
        expect(sorties(PAGE, maintenant)).toMatchObject({ nombre, detail });
    });

    it('une fois toutes passees, la rangee redevient une porte, et la liste reste entiere pour l application', () => {
        const rendu = sorties(PAGE, new Date(2027, 0, 5));

        expect(rendu).toMatchObject({ repere: '', nombre: null, detail: '' });
        expect(projeterWidget(rendu, LU_LE)).toEqual({ nombre: null, detail: null, luLe: LU_LE });
        expect(rendu.dates).toHaveLength(6);
        expect(rendu.intitules).toHaveLength(6);
    });

    it('sans duree lisible une epreuve compte jusqu au soir, et sans date lisible elle compte toujours', () => {
        const sansDuree = PAGE.replace('2h00mn', '');
        expect(sorties(sansDuree, new Date(2026, 11, 7, 23, 59))).toMatchObject({ nombre: 5, detail: PREMIERE });
        expect(sorties(sansDuree, new Date(2026, 11, 8, 0, 0))).toMatchObject({ nombre: 4 });

        const sansDate = PAGE.replace('data-sort-value="07/12/2026 08h30"', 'data-sort-value="à fixer"').replace(/07\/12\/2026/, 'à fixer');
        expect(sorties(sansDate, new Date(2027, 0, 5))).toMatchObject({ nombre: 1, detail: 'à fixer — Algèbre linéaire et géométrie EX (4TMA301EX)' });
    });

    it('le script ne porte jamais deux accolades de suite : le moteur le rend comme un gabarit', () => {
        const script = blueprint.steps.find((step) => step.action === 'evaluate')?.script ?? '';
        expect(script).not.toBe('');
        expect(renderValue(script, {})).toBe(script);
    });
});
