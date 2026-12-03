/**
 * Le widget Examens du College ST, joue contre la page qu'il lit : le planning d'Apogee, capture le
 * 2026-12-03 en periode de partiels et anonymise (fixtures/bordeaux-examens.html).
 *
 * Le fichier joue une WebView sur l'appareil, que la suite ne peut pas monter. Ce qu'elle peut
 * verifier, c'est que **ses selecteurs lisent cette page-la** et que ses sorties deviennent la bonne
 * rangee. Le harnais rejoue donc les lectures du step `planning` avec l'analyseur CSS du moteur
 * (`extractHtml` : htmlparser2 et css-select, du CSS standard comme `querySelectorAll`), en reprenant
 * la semantique de l'agent embarque — `count` compte, `list` lit chaque correspondance sans lever,
 * `text` lit la premiere —, puis rend les `outputs` du fichier avec le moteur de gabarits du moteur.
 *
 * Le texte visible approche `innerText().trim()` : balises retirees, entites decodees, blancs reduits.
 * Assez pour des cellules de tableau, pas pour une mise en page ; le banc juge le reste.
 */

import { extractHtml, renderValue } from '@aetherius/engine';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { projeterWidget } from '../../src/features/Scolarite/widgets/projection';
import blueprint from './ukit-portail-bordeaux-examens.blueprint.json';

// Relatif a la racine du depot, ou vitest est lance : la meme convention que socle.test.ts.
const PAGE = readFileSync('blueprints/portails/fixtures/bordeaux-examens.html', 'utf8');

/** Le tableau sans ligne, derive de la capture. */
const TABLEAU_VIDE = PAGE.replace(/<tbody>[\s\S]*<\/tbody>/, '<tbody>\n        </tbody>');

/** Le tableau dont la seule ligne est un message, la forme habituelle d'un tableau vide. Jamais vue. */
const LIGNE_DE_MESSAGE = PAGE.replace(
    /<tbody>[\s\S]*<\/tbody>/,
    '<tbody>\n<tr><td colspan="8">Message inventé</td></tr>\n</tbody>',
);

/**
 * Le gabarit sans tableau, derive de la capture : la forme que prendrait la page vide, ou un message
 * d'erreur, si le serveur remplace le tableau par une alerte de sa feuille de style. Jamais vue.
 */
const SANS_TABLEAU = PAGE.replace(
    /<div class="ps-table-toolbar">[\s\S]*?<\/table>\s*<\/div>/,
    '<div class="ps-alert ps-alert-info">Message inventé</div>',
);

/**
 * La page d'erreur du frontal, relevee pendant la panne du 2026-12-03. Elle arrivait au bout de 50 s,
 * apres le plafond du `navigate` (30 s) qui cede le premier ; un frontal qui la rendrait plus vite
 * tomberait sur l'attente d'ouverture, et c'est ce cas-la que la suite verifie.
 */
const PROXY_502 = `<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">
<html><head><title>502 Proxy Error</title></head><body><h1>Proxy Error</h1>
<p>The proxy server received an invalid response from an upstream server.</p></body></html>`;

interface SpecLecture {
    readonly selector: string;
    readonly as?: string;
    readonly item?: string;
    readonly attr?: string;
}

interface Step {
    readonly id?: string;
    readonly action: string;
    readonly selector?: string;
    readonly outputs?: Readonly<Record<string, SpecLecture>>;
}

const STEPS = blueprint.steps as readonly Step[];

const ENTITES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function texteVisible(html: string): string {
    return html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code: string) => {
            if (/^#x/i.test(code)) return String.fromCodePoint(parseInt(code.slice(2), 16));
            if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)));
            return ENTITES[code.toLowerCase()] ?? tout;
        })
        .replace(/[ \t\r\f\v ]+/g, ' ')
        .replace(/ ?\n ?/g, '\n')
        .trim();
}

/** Les correspondances d'un selecteur, rendues comme l'agent rendrait `item` (texte ou attribut). */
function lire(html: string, selecteur: string, item: string, attribut?: string): string[] {
    if (item === 'attr') {
        return extractHtml(html, { x: { from: 'html', selector: `${selecteur}::attr(${attribut})` } }).x as string[];
    }
    return (extractHtml(html, { x: { from: 'html', selector: selecteur } }).x as string[]).map(texteVisible);
}

/** Le step `extract` nomme, joue sur une page comme l'agent embarque le jouerait. */
function jouerExtraction(html: string, id: string): Record<string, unknown> {
    const step = STEPS.find((candidat) => candidat.id === id);
    if (step?.outputs === undefined) throw new Error(`pas de step extract « ${id} »`);

    const sorties: Record<string, unknown> = {};
    for (const [nom, spec] of Object.entries(step.outputs)) {
        const as = spec.as ?? 'text';
        if (as === 'count') {
            sorties[nom] = lire(html, spec.selector, 'text').length;
        } else if (as === 'list') {
            sorties[nom] = lire(html, spec.selector, spec.item ?? 'text', spec.attr);
        } else {
            const valeurs = lire(html, spec.selector, as, spec.attr);
            // `text` attend puis leve quand rien ne correspond : la suite le traduit par une exception.
            if (valeurs.length === 0) throw new Error(`extract: no element matched ${JSON.stringify(spec.selector)}`);
            sorties[nom] = valeurs[0];
        }
    }
    return sorties;
}

/** Les `outputs` du fichier, rendus par le moteur a partir des lectures du step `planning`. */
function sorties(html: string): Record<string, unknown> {
    return renderValue(blueprint.outputs, { steps: { planning: jouerExtraction(html, 'planning') } }) as Record<string, unknown>;
}

/** L'attente qui precede la lecture : l'union « le formulaire, ou la page utile ». */
function attenteDOuverture(): string {
    const attente = STEPS.find((step) => step.action === 'wait_for' && step.selector?.includes('#username'));
    if (attente?.selector === undefined) throw new Error('pas d attente d ouverture');
    return attente.selector;
}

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

        expect(rendu).toEqual({ repere: '', nombre: null, detail: '' });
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

    it('ne lit rien de la page que le contrat de widget ne demande pas', () => {
        // Le nom, le numero etudiant, la salle et le numero d'anonymat restent sur la page : la rangee
        // n'en a pas l'usage, et une sortie de run peut finir dans un journal.
        expect(Object.keys(blueprint.outputs).sort()).toEqual(['detail', 'nombre', 'repere']);
    });
});
