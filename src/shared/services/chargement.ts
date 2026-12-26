/**
 * Ce que l'application relit de son stockage avant de faire quoi que ce soit, ecran ou pas.
 *
 * Deux entrees en ont besoin : `App.tsx` au demarrage, et la tache de fond (`entretien.ts`), que le
 * systeme reveille sans monter aucun ecran. Tant que ce chargement ne vivait que dans `App.tsx`, la
 * tache lisait les reglages **par defaut** : synchronisation eteinte, aucun groupe, campus de
 * Bordeaux. Elle ne synchronisait rien, et redeposait le jeton de notification de quelqu'un qui avait
 * coupe les messages (releve au banc le 2026-12-26, sur la 6.4.0).
 *
 * L'ordre compte, et il est commente a chaque ligne. Rien ici ne va sur le reseau.
 */

import { loadEdtsPersonnels, loadEtablissements, loadLiensEdt } from '../etablissements';
import { loadBuildings } from '../locations';
import { chargerMessages } from '../messages';
import { chargerStatutTesteur } from '../testeur';
import { loadVisuels } from '../visuels';
import { SettingsManager } from './AppCore';

let enCours: Promise<void> | null = null;
let charge = false;

async function lire(): Promise<void> {
    // Les surcouches connues, depuis le cache et sans reseau : les batiments doivent etre complets des
    // le premier rendu, et le catalogue doit pouvoir resoudre l'etablissement que `loadSettings` va
    // poser juste apres. Les rafraichissements distants, eux, viennent apres (rootContainer).
    await loadEtablissements();
    await loadLiensEdt();
    // L'emploi du temps personnel trouve dans le dossier se fusionne au referentiel du catalogue : il
    // doit etre la avant que le premier ecran ne resolve un favori.
    await loadEdtsPersonnels();
    await loadBuildings();
    // Les visuels publies suivent les batiments, et pour la meme raison : une photo corrigee ne doit pas
    // redevenir fausse le temps qu'une requete revienne.
    await loadVisuels();
    // L'audience et les messages de service, depuis leur cache (jalon 6.1-B) : un incident en cours doit
    // se montrer des le premier rendu, pas une seconde apres. Le statut de testeur vient d'abord, parce
    // qu'il decide de ce que les messages laissent voir.
    await chargerStatutTesteur();
    await chargerMessages();
    // En dernier : c'est lui qui dit l'etablissement, donc a qui appartient tout ce qui se lira ensuite.
    await SettingsManager.loadSettings();
}

/** Relit tout. Un appel pendant un chargement le rejoint : deux restaurations croisees se marcheraient dessus. */
export function chargerLesReglages(): Promise<void> {
    enCours ??= lire()
        .then(() => { charge = true; })
        .finally(() => { enCours = null; });
    return enCours;
}

/** Le chargement s'il n'a pas encore eu lieu dans ce processus. Leve s'il echoue : l'appelant ne doit pas continuer sans. */
export async function assurerLesReglages(): Promise<void> {
    if (!charge) await chargerLesReglages();
}
