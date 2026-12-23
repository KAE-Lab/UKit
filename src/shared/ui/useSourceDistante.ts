/**
 * La source d'une image distante : son adresse, puis rien si elle echoue — le composant montre alors
 * son repli.
 *
 * L'adresse est celle du fichier publie. Jusqu'a la 6.3 l'application demandait une version reduite au
 * service de transformation du plan Pro de Supabase ; les visuels sont reduits a la publication par la
 * console (console/src/lib/compression.ts), et l'application ne depend plus d'un service payant
 * (docs/backend.md).
 *
 * L'etat est indexe par l'adresse : une autre adresse repart de zero **au rendu meme**, sans passer par
 * un effet — un repli affiche une image de trop pendant un rendu, et c'est exactement le flash que
 * VisuelAvecRepli interdit (docs/theme.md).
 */

import { useCallback, useState } from 'react';
import type { ImageLoadEventData } from 'expo-image';

export interface SourceDistante {
    /** L'adresse a afficher, ou `null` : le composant montre alors son repli. */
    readonly source: { readonly uri: string } | null;
    /** A poser sur **une seule** image par source : deux gestionnaires feraient deux transitions. */
    readonly onError: () => void;
    /** Journalise, en developpement, d'ou l'image est venue — reseau, memoire ou disque (docs/qualite.md). */
    readonly onLoad: (evenement: ImageLoadEventData) => void;
}

export function useSourceDistante(uri: string | null | undefined): SourceDistante {
    const [enEchec, setEnEchec] = useState<string | null>(null);
    const onError = useCallback(() => setEnEchec(uri ?? null), [uri]);
    const onLoad = useCallback((evenement: ImageLoadEventData) => {
        // `none` = le reseau ; `disk` et `memory` = le cache. Un retour sur l'onglet Campus ne doit rien
        // redemander (7-C), et c'est dans Metro que cela se lit.
        if (__DEV__) console.info(`[visuels] ${evenement.cacheType} ${evenement.source.url}`);
    }, []);

    const affichable = typeof uri === 'string' && uri !== '' && uri !== enEchec;
    return { source: affichable ? { uri } : null, onError, onLoad };
}
