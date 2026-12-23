/**
 * La publication gardee sur l'appareil, pure : ce qu'on garde, quand on relit, et ce qu'une reponse
 * change. L'instant arrive en parametre, rien ne touche au reseau ni au disque (index.ts le fait).
 */

import type { AnnonceRow, BatimentRow, EtablissementRow, SalutationRow, ServiceMessageRow, TesteurRow, VisuelRow } from '../supabase/types';

/** Ce que la fonction `publication` de la base rend, section par section (supabase/fonctions.sql). */
export const SECTIONS = ['batiments', 'visuels', 'etablissements', 'salutations', 'testeurs', 'service_messages', 'annonces', 'etats_officiels'] as const;
export type NomDeSection = (typeof SECTIONS)[number];

/** La forme que la base annonce, section par section : chaque module projette la sienne, defensivement. */
export interface LignesDeSection {
    readonly batiments: BatimentRow;
    readonly visuels: VisuelRow;
    readonly etablissements: EtablissementRow;
    readonly salutations: SalutationRow;
    readonly testeurs: TesteurRow;
    readonly service_messages: ServiceMessageRow;
    readonly annonces: AnnonceRow;
    readonly etats_officiels: Readonly<Record<string, unknown>>;
}

interface Section {
    readonly empreinte: string;
    readonly lignes: readonly unknown[];
}

export interface EtatDeLaPublication {
    readonly luLe: number;
    /** Combien de temps cette lecture suffit : la base le dit, pour que le rythme change sans release. */
    readonly relireDansMs: number;
    /** Le manifeste des Blueprints a-t-il bouge ? Son empreinte, ou `null` si la base ne la connait pas. */
    readonly manifeste: string | null;
    readonly sections: Readonly<Partial<Record<NomDeSection, Section>>>;
}

const RELIRE_PAR_DEFAUT_MS = 15 * 60_000;
/** Un delai publie trop long couperait l'application de tout message : une journee au plus. */
const RELIRE_AU_PLUS_MS = 24 * 60 * 60_000;

function objet(valeur: unknown): Record<string, unknown> | null {
    return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur) ? valeur as Record<string, unknown> : null;
}

function lireSection(valeur: unknown): Section | null {
    const brut = objet(valeur);
    if (brut === null || typeof brut.empreinte !== 'string' || !Array.isArray(brut.lignes)) return null;
    return { empreinte: brut.empreinte, lignes: brut.lignes.filter((ligne) => objet(ligne) !== null) };
}

function lireSections(valeur: unknown): Partial<Record<NomDeSection, Section>> {
    const brut = objet(valeur) ?? {};
    const sections: Partial<Record<NomDeSection, Section>> = {};
    for (const nom of SECTIONS) {
        const section = lireSection(brut[nom]);
        if (section !== null) sections[nom] = section;
    }
    return sections;
}

/** L'etat ecrit sur le disque, ou `null` s'il est absent ou illisible : la lecture suivante est alors complete. */
export function relireLEtat(texte: string | null): EtatDeLaPublication | null {
    if (texte === null) return null;
    try {
        const brut = objet(JSON.parse(texte));
        if (brut === null || typeof brut.luLe !== 'number' || typeof brut.relireDansMs !== 'number') return null;
        return {
            luLe: brut.luLe,
            relireDansMs: brut.relireDansMs,
            manifeste: typeof brut.manifeste === 'string' ? brut.manifeste : null,
            sections: lireSections(brut.sections),
        };
    } catch {
        return null;
    }
}

/** Une lecture est due : rien de garde, un delai ecoule, ou une date a venir (l'horloge a recule). */
export function estDue(etat: EtatDeLaPublication | null, maintenant: number): boolean {
    return etat === null || etat.luLe > maintenant || maintenant - etat.luLe >= etat.relireDansMs;
}

/** Ce que l'appareil a deja, en empreintes : la base ne rend que le reste. Le meme texte pour tout le monde. */
export function empreintesConnues(etat: EtatDeLaPublication | null): Record<string, string> {
    const connues: Record<string, string> = {};
    for (const nom of SECTIONS) {
        const section = etat?.sections[nom];
        if (section !== undefined) connues[nom] = section.empreinte;
    }
    return connues;
}

/**
 * La reponse fondue dans ce qu'on savait : une section rendue remplace la sienne, une section absente
 * n'a pas bouge. `null` si la reponse est illisible, ou si une section manque des deux cotes : mieux
 * vaut l'echec, que chaque module sait traiter, qu'une table vide prise pour une table videe.
 */
export function fusionner(etat: EtatDeLaPublication | null, reponse: unknown, maintenant: number): EtatDeLaPublication | null {
    const brut = objet(reponse);
    if (brut === null || objet(brut.sections) === null) return null;
    const sections = { ...etat?.sections, ...lireSections(brut.sections) };
    if (SECTIONS.some((nom) => sections[nom] === undefined)) return null;
    const delai = typeof brut.relire_dans === 'number' && brut.relire_dans >= 0 ? brut.relire_dans * 1000 : RELIRE_PAR_DEFAUT_MS;
    return {
        luLe: maintenant,
        relireDansMs: Math.min(delai, RELIRE_AU_PLUS_MS),
        manifeste: typeof brut.manifeste === 'string' ? brut.manifeste : null,
        sections,
    };
}
