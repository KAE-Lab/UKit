/**
 * Retirer de l'agenda du telephone des evenements que la synchronisation y a poses, sans qu'un seul
 * evenement disparu bloque tout le reste.
 *
 * Les suppressions partaient par `Promise.all` : sur Android, `deleteEventAsync` rejette un evenement
 * qui n'existe plus (« could not be deleted », zero ligne supprimee), et un seul rejet faisait echouer
 * le tout. Constate au banc le 2026-12-04, sur un Pixel 6a rapporte bloque depuis septembre : la cible
 * avait disparu avec ses evenements, et choisir un autre calendrier passait d'abord par la suppression
 * de ces evenements morts. Le changement de cible rejetait, l'ancien identifiant restait enregistre, et
 * chaque synchronisation echouait sur lui (`calendrier-introuvable`).
 *
 * La regle : un evenement **disparu** est retire, par definition. Un evenement qui existe encore et
 * que le telephone refuse de supprimer est un vrai echec : il est rendu, pour etre dit et retente.
 * La difference se lit en demandant l'evenement apres coup, pas dans le message de l'erreur, qui
 * change d'une plateforme a l'autre.
 *
 * Pur : les deux gestes natifs sont passes par l'appelant (CalendarSyncHelpers). Teste par retrait.test.ts.
 */

export interface BilanDuRetrait {
    /** Les evenements supprimes, ou deja absents de l'agenda. */
    readonly retires: number;
    /** Ceux qui existent encore et n'ont pas pu etre supprimes : un vrai echec. */
    readonly refuses: readonly string[];
    /** La premiere raison d'un refus, pour la trace. */
    readonly raison?: string;
}

export const RETRAIT_VIDE: BilanDuRetrait = { retires: 0, refuses: [] };

function messageDe(erreur: unknown): string {
    return erreur instanceof Error ? erreur.message : String(erreur);
}

/**
 * Supprime chaque evenement, en parallele, et classe les rejets.
 *
 * `existe` ne doit pas lever : une lecture qui echoue compte comme « absent ». L'appelant s'assure
 * avant d'appeler que la permission est accordee, sans quoi toute lecture echouerait aussi et un
 * refus passerait pour une disparition.
 */
export async function retirerLesEvenements(
    ids: readonly string[],
    supprimer: (id: string) => Promise<unknown>,
    existe: (id: string) => Promise<boolean>,
): Promise<BilanDuRetrait> {
    const issues = await Promise.allSettled(ids.map((id) => supprimer(id)));
    const verdicts = await Promise.all(issues.map(async (issue, index): Promise<string | null> => {
        if (issue.status === 'fulfilled') return null;
        return (await existe(ids[index])) ? messageDe(issue.reason) : null;
    }));

    const refuses = ids.filter((_, index) => verdicts[index] !== null);
    const raison = verdicts.find((verdict) => verdict !== null);
    return { retires: ids.length - refuses.length, refuses, ...(raison !== undefined ? { raison } : {}) };
}
