/**
 * « Midi », dans la carte du jour : replie par defaut, et comme on l'a laisse ensuite.
 *
 * Qui dejeune chez soi n'a pas a voir deux restaurants chaque matin (Kylian, 2026-12-25) ; qui s'en
 * sert l'ouvre une fois, et la carte le retient. Hors de `SettingsManager`, comme l'interrupteur de la
 * mesure (shared/mesure/reglage.ts) : l'etat d'une carte n'est pas un reglage. La valeur vit en
 * memoire, pour qu'un jour qu'on quitte et qu'on retrouve ne clignote pas.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

const CLE = 'planning-midi-deplie@1';

let deplie = false;
let relecture: Promise<void> | null = null;
/** Un geste pendant la relecture l'emporte sur ce que le disque disait. */
let touche = false;
const abonnes = new Set<() => void>();

function poser(valeur: boolean): void {
    if (valeur === deplie) return;
    deplie = valeur;
    for (const abonne of [...abonnes]) abonne();
}

function avertir(geste: string, erreur: unknown): void {
    console.warn(`[planning] repli de midi ${geste} : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
}

export function midiEstDeplie(): boolean {
    return deplie;
}

/** Relit l'etat garde, une fois par ouverture. Une valeur absente ou illisible vaut « replie ». */
export function relireLeRepliDeMidi(): Promise<void> {
    relecture ??= AsyncStorage.getItem(CLE)
        .then((brut) => { if (!touche) poser(brut === 'true'); })
        .catch((erreur: unknown) => avertir('illisible', erreur));
    return relecture;
}

export async function basculerMidi(): Promise<void> {
    touche = true;
    poser(!deplie);
    try {
        await AsyncStorage.setItem(CLE, String(deplie));
    } catch (erreur) {
        avertir('non enregistre', erreur);
    }
}

function abonner(abonne: () => void): () => void {
    abonnes.add(abonne);
    return () => { abonnes.delete(abonne); };
}

export function useMidiDeplie(): boolean {
    useEffect(() => { void relireLeRepliDeMidi(); }, []);
    return useSyncExternalStore(abonner, midiEstDeplie);
}
