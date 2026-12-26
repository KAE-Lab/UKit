/**
 * Quels rappels de cours restent, lesquels partent, lesquels se posent. Pur, donc joue sous Node.
 *
 * Une lecture du Planning ne connait que ses jours : la journee affichee, ou la semaine. Elle ne
 * remplace donc que les rappels **de ces jours-la**. Elle effacait tout jusqu'au 2026-12-26 : ouvrir
 * UKit le lundi soir, en vue jour, retirait les rappels de toute la semaine.
 *
 * Ce qu'un rappel garde de son cours voyage dans ses donnees (`TraceDeRappel`), et non dans son
 * declencheur : iOS et Android ne le rendent pas sous la meme forme.
 */

import moment from 'moment';

import { semaineIsoDe, type SemaineIso } from '../../features/Planning/services/PlanningAssembly';

/** Les jours qu'une lecture couvre, bornes comprises, en `AAAA-MM-JJ` locaux. */
export interface Couverture {
    readonly debut: string;
    readonly fin: string;
}

/** La couverture d'une suite de jours, dans l'ordre et jamais vide. */
export function couvertureDe(jours: readonly moment.Moment[]): Couverture {
    return { debut: jours[0].format('YYYY-MM-DD'), fin: jours[jours.length - 1].format('YYYY-MM-DD') };
}

export interface TraceDeRappel {
    /** Le debut du cours, tel que lu. */
    readonly debut: string;
    /** Les reglages qui l'ont pose (`signatureDesRappels`). */
    readonly pour: string;
}

export interface RappelPose {
    readonly id: string;
    /** Les donnees de la notification, relues du systeme : un rappel d'avant le 2026-12-26 n'a pas de trace. */
    readonly donnees: unknown;
}

interface Contexte {
    /** Absente : la lecture vaut pour tout, et rien de ce qui est pose ne reste. */
    readonly couverture?: Couverture;
    readonly signature: string;
    readonly plafond: number;
}

/** Le jeudi, la semaine suivante entre dans les rappels : lundi doit sonner sans avoir rouvert UKit. */
const JOUR_DE_LA_SEMAINE_SUIVANTE = 4;

/** Les semaines a lire pour poser les rappels : la courante, et la suivante a partir du jeudi. */
export function semainesDesRappels(maintenant: moment.MomentInput): SemaineIso[] {
    const jour = moment(maintenant);
    const courante = semaineIsoDe(jour);
    return jour.isoWeekday() < JOUR_DE_LA_SEMAINE_SUIVANTE
        ? [courante]
        : [courante, semaineIsoDe(jour.clone().add(1, 'week'))];
}

/**
 * Ce dont un rappel depend. Un favori, un filtre, un delai ou un campus qui change invalide d'un coup
 * les rappels poses avant lui, sans quoi un groupe retire continuerait de sonner.
 */
export function signatureDesRappels(etablissement: string, favoris: readonly string[], filtres: readonly string[], delai: number): string {
    return JSON.stringify([etablissement, [...favoris].sort(), [...filtres].sort(), delai]);
}

export function estCouvert(debut: string, couverture: Couverture | undefined): boolean {
    if (couverture === undefined) return true;
    const jour = moment(debut).format('YYYY-MM-DD');
    return jour >= couverture.debut && jour <= couverture.fin;
}

function lireTrace(donnees: unknown): TraceDeRappel | null {
    if (typeof donnees !== 'object' || donnees === null) return null;
    const { debut, pour } = donnees as Partial<TraceDeRappel>;
    return typeof debut === 'string' && typeof pour === 'string' ? { debut, pour } : null;
}

/**
 * Le partage. `nouveaux` porte le debut de chaque cours a rappeler ; seuls les plus proches, anciens et
 * nouveaux confondus, tiennent sous le plafond.
 */
export function repartirLesRappels<T extends { readonly debut: string }>(
    poses: readonly RappelPose[],
    nouveaux: readonly T[],
    { couverture, signature, plafond }: Contexte,
): { annuler: string[]; poser: T[] } {
    const annuler: string[] = [];
    const candidats: { instant: number; pose?: RappelPose; nouveau?: T }[] = [];

    for (const pose of poses) {
        const trace = lireTrace(pose.donnees);
        if (trace === null || trace.pour !== signature || estCouvert(trace.debut, couverture)) annuler.push(pose.id);
        else candidats.push({ instant: moment(trace.debut).valueOf(), pose });
    }
    for (const nouveau of nouveaux) {
        if (estCouvert(nouveau.debut, couverture)) candidats.push({ instant: moment(nouveau.debut).valueOf(), nouveau });
    }

    candidats.sort((a, b) => a.instant - b.instant);
    const poser: T[] = [];
    candidats.forEach(({ pose, nouveau }, rang) => {
        if (nouveau !== undefined && rang < plafond) poser.push(nouveau);
        if (pose !== undefined && rang >= plafond) annuler.push(pose.id);
    });
    return { annuler, poser };
}
