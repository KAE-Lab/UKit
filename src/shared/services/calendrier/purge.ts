/**
 * Ce que la fin d'un passage de synchronisation retire de l'agenda du telephone, et ce qu'elle garde.
 *
 * La regle d'origine : tout evenement pose au passage precedent et que celui-ci n'a pas reecrit s'en va
 * — un cours disparu, un evenement du campus masque, une epreuve passee ou retiree d'Apogee. Elle
 * suppose que le passage sait tout ce qu'il doit porter. Les epreuves (phase 8, lot 8) font exception :
 * elles se lisent au trousseau, que iOS peut refuser a une tache de fond quand le telephone est
 * verrouille. Une epreuve qu'on n'a pas pu lire n'est pas une epreuve retiree : `aGarder` la laisse dans
 * l'agenda et dans la table, jusqu'au passage qui saura.
 *
 * Pur, sans `expo-calendar` : CalendarSyncHelpers supprime ce que ce module designe. Teste par purge.test.ts.
 */

export interface PurgeDuPassage {
    /** Les identifiants d'agenda a supprimer. */
    readonly aSupprimer: readonly string[];
    /** Les entrees gardees telles quelles : la cle du cours, l'identifiant de l'evenement d'agenda. */
    readonly gardees: Readonly<Record<string, string>>;
}

export function purgeDuPassage(
    precedente: Readonly<Record<string, string>>,
    reecrits: ReadonlySet<string>,
    aGarder: (cle: string) => boolean = () => false,
): PurgeDuPassage {
    const aSupprimer: string[] = [];
    const gardees: Record<string, string> = {};
    for (const [cle, id] of Object.entries(precedente)) {
        if (reecrits.has(id)) continue;
        if (aGarder(cle)) gardees[cle] = id;
        else aSupprimer.push(id);
    }
    return { aSupprimer, gardees };
}
