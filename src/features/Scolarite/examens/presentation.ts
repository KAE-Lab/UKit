/**
 * Ce que la Scolarite montre des epreuves d'Apogee (phase 8, lot 8, seconde moitie) : la rangee Examens
 * et l'ecran qu'elle ouvre. Pur : l'instant arrive en parametre, la memoire vient de `shared/examens`.
 *
 * **La 7.0 compte elle-meme ce qui vient.** Le Blueprint compte les lignes de la page, passees comprises
 * si elle les garde (il n'a pas l'heure) ; l'application, qui recoit la liste, ne compte que ce qui n'est
 * pas fini a l'heure de l'appareil. Rien a venir n'est jamais « aucun examen » : la rangee redevient une
 * porte, et l'ecran dit ce qu'il a lu et quand.
 */

import moment from 'moment';

import { aVenir, joursAvant, parJour, type Epreuve, type MemoireDesEpreuves } from '../../../shared/examens/epreuves';
import type { PointWidget } from '../widgets/definitions';
import type { ValeursWidgets } from '../widgets/runner';

/** La premiere epreuve a venir, date et heure en tete, comme le detail du Blueprint : la ligne se tronque a droite. */
export function detailDeLEpreuve(epreuve: Epreuve): string {
    return `${moment(epreuve.debut).format('ddd D MMM HH:mm')} — ${epreuve.intitule}`;
}

/** Les lignes illisibles qu'aucune epreuve gardee ne represente : elles comptent a part. */
function inconnues(memoire: MemoireDesEpreuves): number {
    return Math.max(0, memoire.illisibles - memoire.retenues);
}

/**
 * Les valeurs des widgets, la rangee Examens recomptee sur la liste gardee : ce qui est a venir, et la
 * premiere. Une ligne illisible compte comme a venir — on ne sait pas quand elle tombe, et compter moins
 * que la page serait la pire erreur. Sans liste gardee, la valeur du Blueprint reste. Sans rien a venir ni
 * ligne illisible, ni nombre ni detail : la rangee redevient une porte.
 */
export function avecLesEpreuves(valeurs: ValeursWidgets, memoire: MemoireDesEpreuves | null | undefined, maintenant: number): ValeursWidgets {
    if (memoire === null || memoire === undefined) return valeurs;
    const prochaines = aVenir(memoire.epreuves, maintenant);
    const premiere = prochaines[0];
    return {
        ...valeurs,
        examens: {
            nombre: prochaines.length + inconnues(memoire) > 0 ? prochaines.length + inconnues(memoire) : null,
            detail: premiere === undefined ? null : detailDeLEpreuve(premiere),
            luLe: valeurs.examens?.luLe ?? new Date(memoire.sansEpreuveLe ?? memoire.luLe).toISOString(),
        },
    };
}

/**
 * Les echecs des widgets, sans celui d'Examens quand une liste est gardee : la rangee montre ce qu'elle
 * sait — le compte, la premiere epreuve — et ouvre l'ecran, qui dit l'echec sous la date de la lecture.
 * Une panne d'Apogee, ou le telephone hors ligne, ne cache pas des epreuves deja lues. Un echec qui
 * demande un geste (`reste`, les identifiants a ressaisir) reste sur la rangee : l'ecran n'y mene pas.
 */
export function echecsAvecLesEpreuves<E>(
    echecs: Readonly<Partial<Record<PointWidget, E>>>,
    memoire: MemoireDesEpreuves | null | undefined,
    reste: (echec: E) => boolean,
): Readonly<Partial<Record<PointWidget, E>>> {
    const rienDeGarde = memoire === null || memoire === undefined || (memoire.epreuves.length === 0 && memoire.illisibles === 0);
    if (rienDeGarde || echecs.examens === undefined || reste(echecs.examens)) return echecs;
    const sans = { ...echecs };
    delete sans.examens;
    return sans;
}

export interface JourDEpreuves {
    readonly jour: string;
    /** 0 aujourd'hui, 1 demain. */
    readonly dans: number;
    readonly epreuves: readonly Epreuve[];
}

export type EtatDeLEcran =
    /** Des epreuves a venir, rangees par jour. */
    | { readonly genre: 'liste'; readonly nombre: number; readonly jours: readonly JourDEpreuves[] }
    /** Rien de lisible a venir, mais des lignes que l'application n'a pas su lire : a voir sur Apogee. */
    | { readonly genre: 'illisibles'; readonly nombre: number }
    /** La derniere liste lue n'a plus rien a venir : elle le dit, sans conclure qu'il n'y aura rien. */
    | { readonly genre: 'passees'; readonly nombre: number }
    /** La page n'affichait aucune epreuve : « rien de publie », jamais « aucun examen ». */
    | { readonly genre: 'rien' };

export function etatDeLEcran(memoire: MemoireDesEpreuves, maintenant: number): EtatDeLEcran {
    const prochaines = aVenir(memoire.epreuves, maintenant);
    if (prochaines.length > 0) {
        return {
            genre: 'liste',
            nombre: prochaines.length,
            jours: parJour(prochaines).map(({ jour, epreuves }) => ({ jour, dans: joursAvant(epreuves[0].debut, maintenant), epreuves })),
        };
    }
    // Des lignes illisibles passent devant « passees » et « rien » : la page porte quelque chose, et
    // l'application ne sait pas le lire. Dire « rien de publie » serait faux.
    if (memoire.illisibles > 0) return { genre: 'illisibles', nombre: memoire.illisibles };
    return memoire.epreuves.length > 0 ? { genre: 'passees', nombre: memoire.epreuves.length } : { genre: 'rien' };
}

/** La derniere fois que la page a ete lue : la liste gardee, ou la lecture vide qui l'a suivie. */
export function derniereLecture(memoire: MemoireDesEpreuves): number {
    return memoire.sansEpreuveLe ?? memoire.luLe;
}
