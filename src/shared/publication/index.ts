/**
 * La publication : tout ce que l'equipe publie, lu en une requete (docs/backend.md, « Ce que coute une
 * ouverture »).
 *
 * Jusqu'a la 6.3, chaque ouverture relisait sept tables qui ne changent presque jamais, une requete
 * chacune : 12,8 Ko, dont plus de la moitie d'en-tetes. Ici, l'appareil envoie les empreintes de ce
 * qu'il a deja ; la base ne rend que les sections qui ont bouge, et dit combien de temps la reponse
 * suffit. Les modules (batiments, messages, annonces…) gardent leur projection et leur propre cache :
 * ils demandent leur section au lieu de leur table.
 *
 * Ces empreintes disent quel contenu l'appareil a lu, jamais qui il est : elles sont les memes pour
 * tous ceux qui sont a jour.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { UkitFailure } from '../aetherius/failures';
import { appeler, baseNonConfiguree, describeSupabaseFailure, getSupabase, reportSupabaseFailure } from '../supabase';
import { empreintesConnues, estDue, fusionner, relireLEtat, type EtatDeLaPublication, type LignesDeSection, type NomDeSection } from './etat';

const CLE = 'publication@1';

export type LectureDeSection<N extends NomDeSection> =
    | { readonly ok: true; readonly lignes: readonly LignesDeSection[N][] }
    | { readonly ok: false; readonly failure: UkitFailure };

type Lecture =
    | { readonly ok: true; readonly etat: EtatDeLaPublication }
    | { readonly ok: false; readonly failure: UkitFailure };

let connu: EtatDeLaPublication | null = null;
let chargement: Promise<void> | null = null;
let requete: Promise<Lecture> | null = null;

/** L'etat du disque, une fois. Illisible, il vaut « rien » : la lecture suivante est complete. */
function charger(): Promise<void> {
    chargement ??= AsyncStorage.getItem(CLE)
        .catch(() => null)
        .then((texte) => { connu ??= relireLEtat(texte); });
    return chargement;
}

function echec(failure: UkitFailure): Lecture {
    reportSupabaseFailure('publication', failure);
    return { ok: false, failure };
}

async function demander(): Promise<Lecture> {
    const supabase = getSupabase();
    if (supabase === null) return echec(baseNonConfiguree());
    const { data, error } = await appeler(supabase, 'publication', { p_connues: empreintesConnues(connu) });
    if (error !== null) return echec(describeSupabaseFailure(error));
    // L'horloge reelle : l'age d'un cache est une trace, pas une date a montrer (shared/services/Temps.ts).
    const neuf = fusionner(connu, data, Date.now());
    if (neuf === null) return echec(describeSupabaseFailure({ message: 'publication illisible' }));
    connu = neuf;
    await AsyncStorage.setItem(CLE, JSON.stringify(neuf)).catch((erreur: unknown) => {
        console.warn(`[publication] non gardee : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    });
    return { ok: true, etat: neuf };
}

/**
 * La publication, relue si elle est due ou si `force` le demande — un geste, une notification ouverte.
 * Les modules appellent tous au meme instant : ils partagent la requete qui court. Ne leve jamais.
 */
async function lire(force: boolean): Promise<Lecture> {
    await charger();
    if (requete === null && !force && connu !== null && !estDue(connu, Date.now())) return { ok: true, etat: connu };
    requete ??= demander()
        .catch((erreur: unknown) => echec(describeSupabaseFailure({ message: erreur instanceof Error ? erreur.message : String(erreur) })))
        .finally(() => { requete = null; });
    return requete;
}

/** Les lignes d'une section, telles que la base les publie. Un echec laisse chaque module sur son cache. */
export async function lireLaSection<N extends NomDeSection>(nom: N, force = false): Promise<LectureDeSection<N>> {
    const lecture = await lire(force);
    if (lecture.ok === false) return lecture;
    return { ok: true, lignes: (lecture.etat.sections[nom]?.lignes ?? []) as readonly LignesDeSection[N][] };
}

/**
 * Les lignes de la derniere lecture, sans attendre ni rien demander ; `null` tant qu'aucune n'est connue.
 * De quoi savoir, avant le reseau, si une section aura quelque chose a montrer.
 */
export function dernieresLignes<N extends NomDeSection>(nom: N): readonly LignesDeSection[N][] | null {
    return (connu?.sections[nom]?.lignes ?? null) as readonly LignesDeSection[N][] | null;
}

/** L'empreinte du manifeste des Blueprints, ou `null` quand on ne la connait pas : il faut alors le lire. */
export async function empreinteDuManifeste(): Promise<string | null> {
    const lecture = await lire(false);
    return lecture.ok === false ? null : lecture.etat.manifeste;
}
