/**
 * Le harnais du widget Examens : la page capturee le 2026-12-03 et anonymisee
 * (fixtures/bordeaux-examens.html), ses variantes, et le Blueprint joue dessus comme l'agent embarque le
 * jouerait. A part du test du Blueprint pour servir aussi a l'application, qui relit les colonnes de la
 * version 3 (src/shared/examens/epreuves.test.ts) : la meme page, de bout en bout.
 *
 * Les lectures du step `planning` passent par l'analyseur CSS du moteur (`extractHtml` : htmlparser2 et
 * css-select, du CSS standard comme `querySelectorAll`), en reprenant la semantique de l'agent embarque —
 * `count` compte, `list` lit chaque correspondance sans lever (`item: html` rend le contenu de la
 * cellule), `text` lit la premiere — ; les `outputs` sont rendus par le moteur de gabarits lui-meme.
 *
 * Le texte visible approche `innerText().trim()` : balises retirees, entites decodees, blancs reduits.
 * Assez pour des cellules de tableau, pas pour une mise en page ; le banc juge le reste. L'analyseur
 * serialise les accents en entites (`&#xe2;`) la ou un navigateur les ecrit tels quels.
 *
 * Le step `passees` est joue tel qu'il est ecrit dans le fichier, sur les lignes du tableau et a une heure
 * donnee : ce qu'il marque se retrouve dans la page que `planning` lit ensuite.
 */

import { extractHtml, renderValue } from '@aetherius/engine';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

import blueprint from './ukit-portail-bordeaux-examens.blueprint.json';

// Relatif a la racine du depot, ou vitest est lance : la meme convention que socle.test.ts.
export const PAGE = readFileSync('blueprints/portails/fixtures/bordeaux-examens.html', 'utf8');

/** Le tableau sans ligne, derive de la capture. */
export const TABLEAU_VIDE = PAGE.replace(/<tbody>[\s\S]*<\/tbody>/, '<tbody>\n        </tbody>');

/** Le tableau dont la seule ligne est un message, la forme habituelle d'un tableau vide. Jamais vue. */
export const LIGNE_DE_MESSAGE = PAGE.replace(
    /<tbody>[\s\S]*<\/tbody>/,
    '<tbody>\n<tr><td colspan="8">Message inventé</td></tr>\n</tbody>',
);

/**
 * Le gabarit sans tableau, derive de la capture : la forme que prendrait la page vide, ou un message
 * d'erreur, si le serveur remplace le tableau par une alerte de sa feuille de style. Jamais vue.
 */
export const SANS_TABLEAU = PAGE.replace(
    /<div class="ps-table-toolbar">[\s\S]*?<\/table>\s*<\/div>/,
    '<div class="ps-alert ps-alert-info">Message inventé</div>',
);

/**
 * La page d'erreur du frontal, relevee pendant la panne du 2026-12-03. Elle arrivait au bout de 50 s,
 * apres le plafond du `navigate` (30 s) qui cede le premier ; un frontal qui la rendrait plus vite
 * tomberait sur l'attente d'ouverture, et c'est ce cas-la que la suite verifie.
 */
export const PROXY_502 = `<!DOCTYPE HTML PUBLIC "-//IETF//DTD HTML 2.0//EN">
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
    readonly script?: string;
    readonly outputs?: Readonly<Record<string, SpecLecture>>;
}

export const STEPS = blueprint.steps as readonly Step[];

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
export function lire(html: string, selecteur: string, item: string, attribut?: string): string[] {
    if (item === 'attr') {
        return extractHtml(html, { x: { from: 'html', selector: `${selecteur}::attr(${attribut})` } }).x as string[];
    }
    return (extractHtml(html, { x: { from: 'html', selector: selecteur } }).x as string[]).map(texteVisible);
}

/** Le step `extract` nomme, joue sur une page comme l'agent embarque le jouerait. */
export function jouerExtraction(html: string, id: string): Record<string, unknown> {
    const step = STEPS.find((candidat) => candidat.id === id);
    if (step?.outputs === undefined) throw new Error(`pas de step extract « ${id} »`);

    const sorties: Record<string, unknown> = {};
    for (const [nom, spec] of Object.entries(step.outputs)) {
        const as = spec.as ?? 'text';
        if (as === 'count') {
            sorties[nom] = lire(html, spec.selector, 'text').length;
        } else if (as === 'list' && spec.item === 'html') {
            // `innerHTML` : le contenu de la cellule, balises comprises, comme l'agent le rend.
            sorties[nom] = (extractHtml(html, { x: { from: 'html', selector: spec.selector } }).x as string[])
                .map((cellule) => cellule.replace(/^<[^>]+>/, '').replace(/<\/[^>]+>$/, ''));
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

/** Le jour ou la page a ete capturee : ses six epreuves sont a venir. */
export const JOUR_DE_LA_CAPTURE = new Date(2026, 11, 3, 14, 30);

/** La page apres le step `passees`, joue a l'instant donne sur les lignes du tableau. */
export function marquerLesPassees(html: string, maintenant: Date): string {
    const script = STEPS.find((step) => step.action === 'evaluate')?.script;
    if (script === undefined) throw new Error('pas de step evaluate');

    return html.replace(/<tbody>[\s\S]*?<\/tbody>/, (corps) => {
        const lignes = [...corps.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, contenu]) => ({
            contenu,
            marques: [] as string[],
            cells: [...contenu.matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)].map(([, attributs, cellule]) => ({
                textContent: cellule.replace(/<[^>]+>/g, ''),
                getAttribute: (nom: string) => new RegExp(`${nom}="([^"]*)"`).exec(attributs)?.[1] ?? null,
            })),
            setAttribute(nom: string, valeur: string) { this.marques.push(`${nom}="${valeur}"`); },
        }));
        class Horloge extends Date {
            static override now(): number { return maintenant.getTime(); }
        }
        const document = { querySelectorAll: () => lignes };
        (runInNewContext(`(${script})`, { document, Date: Horloge }) as () => unknown)();
        return `<tbody>${lignes.map(({ contenu, marques }) => `<tr${marques.map((m) => ` ${m}`).join('')}>${contenu}</tr>`).join('\n')}</tbody>`;
    });
}

/** Les `outputs` du fichier, rendus par le moteur apres le marquage et les lectures du step `planning`. */
export function sorties(html: string, maintenant: Date = JOUR_DE_LA_CAPTURE): Record<string, unknown> {
    const page = marquerLesPassees(html, maintenant);
    return renderValue(blueprint.outputs, { steps: { planning: jouerExtraction(page, 'planning') } }) as Record<string, unknown>;
}

/** L'attente qui precede la lecture : l'union « le formulaire, ou la page utile ». */
export function attenteDOuverture(): string {
    const attente = STEPS.find((step) => step.action === 'wait_for' && step.selector?.includes('#username'));
    if (attente?.selector === undefined) throw new Error('pas d attente d ouverture');
    return attente.selector;
}
