/**
 * Les pieces « calendrier systeme » de la synchronisation : la projection d'un cours vers un
 * evenement, la creation du calendrier UKit, et l'ecriture d'un passage complet.
 *
 * Elles vivaient dans `AppCore.tsx`, sorties chaque fois que ce fichier a franchi la limite de 400
 * lignes que le projet s'impose (jalon 6-E, la passe finale de la v6, puis 6.1.x-D). Ce sont des fonctions
 * de module, sans etat, qui ne touchent que `expo-calendar` : les sortir est le decoupage que la
 * regle prescrit, et il ne change rien au comportement — `SettingsManager.syncCalendar` les appelle
 * exactement comme avant.
 *
 * Voir docs/features/settings.md et docs/architecture.md.
 */

import { Platform } from 'react-native';
// `expo-calendar/legacy`, et non la racine : depuis le SDK 57, la racine du paquet porte l'API
// orientee objet (`ExpoCalendar`, `ExpoCalendarEvent`) et n'expose plus les fonctions historiques que
// sous forme de souches qui LEVENT a l'appel — `tsc` les accepte, l'appareil les refuse. Le sous-chemin
// `/legacy` est le meme code qu'en SDK 54 ; la migration vers l'API objet est un travail a part
// (docs/features/settings.md, limites).
import * as Calendar from 'expo-calendar/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';

import style from '../theme/Theme';
import { PlanningApiService, type PlanningEvent } from '../../features/Planning/services/PlanningApiService';
import { coursASynchroniser } from '../../features/Planning/services/filtresUe';
import { causeDeLaSource, cibleDisparue, resoudreCible, type CauseEchecSynchro } from './calendrier/cible';
import { origineDuRun, type OrigineSynchro, type TentativeSynchro } from './calendrier/tentative';
import { purgeDuPassage } from './calendrier/purge';
import { RETRAIT_VIDE, retirerLesEvenements, type BilanDuRetrait } from './calendrier/retrait';

/** Un cours, tel que le calendrier systeme l'attend. */
export function formatCalendarEventData(event: PlanningEvent): Record<string, unknown> {
    return {
        title: event.subject,
        startDate: event.date && event.date.start ? new Date(event.date.start) : new Date(),
        endDate: event.date && event.date.end ? new Date(event.date.end) : new Date(),
        timeZone: 'Europe/Paris',
        endTimeZone: 'Europe/Paris',
        notes: event.schedule + '\n' + event.description,
        // Le lieu d'un evenement du campus (lot 5) ; un cours n'en porte jamais, ses salles sont dans la description.
        ...(event.lieu !== undefined && event.lieu !== '' ? { location: event.lieu } : {}),
    };
}

/**
 * Cree le calendrier « UKit ».
 *
 * iOS n'accepte pas un calendrier local sans source : il faut lui en designer une existante, d'ou la
 * branche et son echec explicite quand aucune ne convient.
 */
export async function createUKitCalendar(calendars: Calendar.Calendar[]): Promise<string> {
    let calendar: Partial<Calendar.Calendar> | Record<string, unknown> = {
        title: `UKit`,
        name: `UKit`,
        color: style.colors.brand,
        entityType: Calendar.EntityTypes.EVENT,
        allowsModifications: true,
        source: { isLocalAccount: true, name: 'UKit', type: Calendar.SourceType.LOCAL },
        ownerAccount: 'ukit',
        timeZone: 'Europe/Paris',
        isVisible: true,
        isPrimary: false,
        isSynced: false,
        allowedAvailabilities: ['busy', 'free'],
        allowedReminders: ['default', 'alert', 'email'],
        accessLevel: 'owner',
        allowedAttendeeTypes: ['none', 'required', 'optional'],
    };

    if (Platform.OS === 'ios') {
        const local = calendars.filter(
            (fetchedCalendar) =>
                fetchedCalendar.source &&
                (fetchedCalendar.source.type === Calendar.CalendarType.LOCAL ||
                    (fetchedCalendar.source.type === Calendar.CalendarType.CALDAV &&
                        fetchedCalendar.source.name === 'iCloud')),
        );
        if (local.length < 1) throw new Error('Impossible to find a source calendar');

        calendar = {
            title: `UKit`,
            color: style.colors.brand,
            entityType: Calendar.EntityTypes.EVENT,
            allowsModifications: true,
            allowedAvailabilities: [],
            sourceId: local[0].source.id,
        };
    }
    return await Calendar.createCalendarAsync(calendar as Calendar.Calendar);
}

/**
 * La cible d'un passage, resolue **avant** de lire l'emploi du temps et sur la liste relue : un
 * calendrier supprime, passe en lecture seule ou une permission retiree depuis le lancement se disent
 * par leur cause, au lieu d'une exception native au milieu de l'ecriture (calendrier/cible.ts).
 *
 * `recree` : le calendrier UKit vient d'etre (re)cree, il est vide. `ukit` : la cible est lui.
 * `calendriers` : la liste relue, que l'appelant garde.
 */
export async function preparerCibleDeSynchro(cible: string | number): Promise<
    | { readonly kind: 'refus'; readonly cause: CauseEchecSynchro }
    | { readonly kind: 'prete'; readonly id: string; readonly recree: boolean; readonly ukit: boolean; readonly calendriers: Calendar.Calendar[] }
> {
    if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') return { kind: 'refus', cause: 'permission' };
    const calendriers = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    const resolue = resoudreCible(cible, calendriers);
    if (resolue.kind === 'refus') return resolue;
    if (resolue.kind === 'ecrire') return { kind: 'prete', id: resolue.id, recree: false, ukit: resolue.ukit, calendriers };
    return { kind: 'prete', id: await createUKitCalendar(calendriers), recree: true, ukit: true, calendriers };
}

/**
 * Supprime des evenements de l'agenda : un evenement deja disparu compte comme retire, un refus d'un
 * evenement qui existe encore est rendu (calendrier/retrait.ts). Sans la permission, rien ne part et
 * tout est refuse : une lecture refusee ferait passer chaque evenement pour disparu.
 */
async function supprimerEvenements(ids: readonly string[]): Promise<BilanDuRetrait> {
    if (ids.length === 0) return RETRAIT_VIDE;
    if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') {
        return { retires: 0, refuses: [...ids], raison: 'permission calendrier absente' };
    }
    return retirerLesEvenements(
        ids,
        (id) => Calendar.deleteEventAsync(id),
        (id) => Calendar.getEventAsync(id).then((evenement) => Boolean(evenement), () => false),
    );
}

/**
 * Retire de l'agenda tout ce qu'un passage de synchronisation y a ecrit, et oublie la table.
 *
 * Deux formes de cible : le calendrier dedie « UKit », supprime entier avec ses evenements ; un
 * calendrier du systeme, dont seuls les evenements de `previousSyncData` partent — il appartient a
 * l'utilisateur. Dans les deux cas la table et l'horodatage s'effacent : la date d'une
 * synchronisation qui n'existe plus survivait a la premiere forme (6.1-C).
 *
 * La table s'efface **meme sur un refus**, et le bilan le rend : la garder ferait reecrire, au passage
 * suivant, des evenements de l'ancien calendrier au lieu d'en poser dans le nouveau. Un evenement
 * disparu — ou son calendrier entier — ne fait plus echouer le retrait (2026-12-04). Ne leve jamais :
 * le changement de cible en depend (`SettingsManager.setSyncCalendar`). Le bilan porte une `raison`
 * des que quelque chose est reste en place : un refus, ou un retrait interrompu.
 */
export async function retirerEvenementsSynchronises(calendar: string | number): Promise<BilanDuRetrait> {
    let bilan: BilanDuRetrait;
    try {
        bilan = await retirerLesEvenementsDe(calendar);
    } catch (erreur) {
        // Un retrait interrompu n'est pas un retrait vide : la raison le dit, et l'ecran avec elle.
        bilan = { retires: 0, refuses: [], raison: erreur instanceof Error ? erreur.message : String(erreur) };
    }
    if (bilan.raison !== undefined) {
        console.warn(`[calendrier] retrait incomplet de la cible ${String(calendar)} (${bilan.refuses.length} refus) : ${bilan.raison}`);
    }
    try {
        await oublierLaTable();
    } catch (erreur) {
        console.warn(`[calendrier] table du passage non oubliee : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
    return bilan;
}

/**
 * « UKit » se cherche dans la liste **relue** : celle que garde `SettingsManager` date d'avant sa
 * recreation par un passage, et le calendrier recree restait alors en place avec tous ses cours,
 * pendant que la nouvelle cible les recevait aussi (relecture du 2026-12-04).
 */
async function retirerLesEvenementsDe(calendar: string | number): Promise<BilanDuRetrait> {
    if (calendar === 'UKit') {
        const calendriers = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        const ukitCalendar = calendriers.find((cal) => cal.title === 'UKit');
        if (ukitCalendar === undefined) return RETRAIT_VIDE;
        try {
            await Calendar.deleteCalendarAsync(ukitCalendar.id);
            return { retires: 1, refuses: [] };
        } catch (erreur) {
            return { retires: 0, refuses: [ukitCalendar.id], raison: erreur instanceof Error ? erreur.message : String(erreur) };
        }
    }
    let existingCalendarEvents: Record<string, unknown> = {};
    try {
        const data = await AsyncStorage.getItem('previousSyncData');
        existingCalendarEvents = data === null ? {} : JSON.parse(data) || {};
    } catch { existingCalendarEvents = {}; }
    return supprimerEvenements(Object.values(existingCalendarEvents).map(String));
}

/** La table d'un passage et sa date, oubliees : ce qu'elles decrivent n'est plus dans l'agenda. */
async function oublierLaTable(): Promise<void> {
    await AsyncStorage.removeItem('previousSyncData');
    await AsyncStorage.removeItem('previousSyncTime');
}

/**
 * Une cible disparue du telephone : ses evenements sont partis avec elle, la table s'oublie sans rien
 * supprimer — un par un, chaque suppression rejetterait (calendrier/retrait.ts). Rend `true` si la
 * cible a disparu.
 *
 * **Android seulement.** Un identifiant y est une ligne du fournisseur : absent de la liste, le
 * calendrier a ete supprime avec ses evenements. Sur iOS, un compte desactive un temps dans les
 * Reglages sort de la liste puis revient avec ses evenements, et un identifiant peut changer apres
 * une resynchronisation complete : ramener la cible a « UKit » y laisserait des cours orphelins, en
 * double. Un iPhone dans ce cas se debloque en choisissant une cible, ce qui marche desormais.
 */
export async function oublierSiDisparue(cible: string | number, calendriers: readonly Calendar.Calendar[]): Promise<boolean> {
    if (Platform.OS !== 'android' || !cibleDisparue(cible, calendriers)) return false;
    console.warn(`[calendrier] cible ${String(cible)} disparue du telephone : ramenee a UKit`);
    await oublierLaTable();
    return true;
}

/**
 * Ecrit un passage dans la cible resolue et le persiste : la table du passage precedent, sauf si
 * « UKit » vient d'etre recree — ses anciens evenements sont partis avec lui, et les supprimer un par
 * un viserait des identifiants morts —, les cours, les evenements du campus et les epreuves
 * (`avecLesEvenementsEtLesEpreuves`), puis la nouvelle table et sa date.
 *
 * Rend `null`, ou la raison d'un vrai refus de la purge finale : des evenements perimes que le
 * telephone refuse de supprimer restent dans la table pour le passage suivant, et l'echec se dit.
 */
async function ecrireLePassage(cible: { readonly id: string; readonly recree: boolean }, cours: PlanningEvent[]): Promise<string | null> {
    let existingCalendarEvents: Record<string, string> = {};
    if (!cible.recree) {
        try {
            const data = await AsyncStorage.getItem('previousSyncData');
            existingCalendarEvents = data === null ? {} : JSON.parse(data) || {};
        } catch { existingCalendarEvents = {}; }
    }

    const passage = await avecLesEvenementsEtLesEpreuves(cours);
    const ecrit = await ecrireEvenementsDansCalendrier(cible.id, passage.evenements, existingCalendarEvents, passage.aGarder);
    await AsyncStorage.setItem('previousSyncData', JSON.stringify(ecrit.table));
    await AsyncStorage.setItem('previousSyncTime', String(Date.now()));

    if (ecrit.purge.refuses.length === 0) return null;
    const raison = `${ecrit.purge.refuses.length} evenement(s) perime(s) non retire(s) : ${ecrit.purge.raison ?? 'raison inconnue'}`;
    console.warn(`[calendrier] ${raison}`);
    return raison;
}

/**
 * Lit l'emploi du temps des favoris et l'ecrit dans la cible deja resolue (`preparerCibleDeSynchro`).
 * Rend la tentative a enregistrer, et si les cours ont ete ecrits. Sorti d'`AppCore.tsx`, avec
 * l'ecriture du passage, quand ce fichier a de nouveau frole ses 400 lignes (2026-12-04).
 *
 * `resultat.ok === false` et non `!resultat.ok` : sans `strictNullChecks`, TypeScript ne restreint pas
 * une union sur la veracite du discriminant (shared/aetherius/runBlueprint.ts). Une synchronisation
 * qui echoue laisse le calendrier tel quel et repassera dans 12 h : purger les evenements deja poses
 * sur la foi d'une source injoignable serait pire que ne rien faire.
 *
 * Le planning **agrege** des favoris, pas le premier seul (6.1-C) : un etudiant qui agrege deux
 * groupes attend les deux dans son agenda. Un cours commun aux deux porte le meme identifiant Celcat,
 * et c'est par cet identifiant que `previousSyncData` est indexee — il n'est ecrit qu'une fois. Les
 * filtres d'UE s'appliquent ici comme a l'ecran (6.2.x) : la purge finale retire d'elle-meme, au
 * passage suivant, les cours qu'un filtre vient de masquer.
 */
export async function synchroniserVers(
    cible: { readonly id: string; readonly recree: boolean },
    favoris: string[],
    filtres: string[],
    origine: OrigineSynchro,
): Promise<{ readonly ecrit: boolean; readonly tentative: TentativeSynchro }> {
    const resultat = await PlanningApiService.fetchCalendarForSynchronization(favoris, { origine: origineDuRun(origine) });
    if (resultat.ok === false) {
        const kind = resultat.failure.kind;
        return { ecrit: false, tentative: { at: Date.now(), ok: false, origine, raison: `source : ${kind}`, cause: causeDeLaSource(kind) } };
    }
    const refus = await ecrireLePassage(cible, coursASynchroniser(resultat.courses, filtres));
    // Un refus de la purge finale : les cours sont ecrits, mais des evenements perimes restent.
    const tentative: TentativeSynchro = refus === null ? { at: Date.now(), ok: true, origine } : { at: Date.now(), ok: false, origine, raison: refus, cause: 'ecriture' };
    return { ecrit: true, tentative };
}

/**
 * Un evenement ne se pose dans le calendrier que **borne** : debut et fin valides, dans l'ordre.
 *
 * Celcat sert des cours sans heure de fin ; la projection porte alors `end: null`
 * (`moment(null).toISOString()`), et le repli de `formatCalendarEventData` posait « maintenant » a
 * la place — la fin passait AVANT le debut de tout cours futur, et le calendrier systeme refusait
 * l'ecriture (« The start date must be before the end date »). Avant que la synchronisation soit
 * sous `try/finally`, cette exception non rattrapee gelait le bouton indefiniment.
 */
function estBornable(event: PlanningEvent): boolean {
    if (!event.date || !event.date.start || !event.date.end) return false;
    const debut = new Date(event.date.start).getTime();
    const fin = new Date(event.date.end).getTime();
    return !Number.isNaN(debut) && !Number.isNaN(fin) && debut <= fin;
}

/** Ce qu'un passage ecrit, et les entrees deja posees qu'il garde sans pouvoir les relire. */
export interface ContenuDuPassage {
    readonly evenements: PlanningEvent[];
    readonly aGarder: (cle: string) => boolean;
}

/**
 * Les cours d'un passage, suivis des evenements du campus ajoutes un par un (phase 8, lot 5) — jamais
 * ceux de l'abonnement — et des epreuves d'Apogee a venir, si le reglage les montre (lot 8). Les modules
 * s'importent a la demande : `AppCore`, qui appelle ce fichier, ne tire jamais la base a son import (son
 * en-tete), le module des evenements la tire par `BdeService`, celui des epreuves le trousseau.
 *
 * Un trousseau qui refuse les epreuves (une tache de fond, iOS verrouille) garde celles deja posees :
 * elles ne quittent l'agenda que sur une lecture qui sait (calendrier/purge.ts).
 */
async function avecLesEvenementsEtLesEpreuves(cours: PlanningEvent[]): Promise<ContenuDuPassage> {
    const [{ evenementsASynchroniser }, { epreuvesASynchroniser }, { sansLesCoursDesEpreuves }] = await Promise.all([
        import('../evenements'), import('../examens'), import('../examens/projection'),
    ]);
    const [evenements, epreuves] = await Promise.all([evenementsASynchroniser(), epreuvesASynchroniser()]);
    const posees = epreuves.ok === true ? epreuves.evenements : [];
    return {
        // Une epreuve remplace les rangees de Celcat de la meme UE, comme dans le Planning : l'agenda ne
        // porte pas trois fois le meme examen.
        evenements: [...sansLesCoursDesEpreuves(cours, posees), ...evenements, ...posees],
        aGarder: epreuves.ok === true ? () => false : (cle) => cle.startsWith('examen:'),
    };
}

/**
 * Ecrit un passage de synchronisation complet dans le calendrier cible.
 *
 * Met a jour les evenements deja poses, cree les nouveaux, puis retire ceux dont le cours a disparu
 * — y compris un evenement devenu non bornable, qui tombe du meme coup dans la purge finale.
 * Sequentiel a dessein — la boucle qu'elle remplace l'etait — et rend la table id de cours vers id
 * d'evenement, que l'appelant persiste pour le passage suivant, avec le bilan de la purge.
 *
 * La purge finale suit la regle du retrait (calendrier/retrait.ts) : un evenement supprime a la main
 * de l'agenda ne fait plus echouer le passage entier, ce qui laissait aussi la table non ecrite et
 * dupliquait au passage suivant les cours deja crees. Un vrai refus reste dans la table, pour etre
 * retente, et l'appelant le dit.
 */
async function ecrireEvenementsDansCalendrier(
    calendarId: string,
    events: PlanningEvent[],
    existingCalendarEvents: Record<string, string>,
    aGarder?: (cle: string) => boolean,
): Promise<{ readonly table: Record<string, string>; readonly purge: BilanDuRetrait }> {
    const updatedEvents: string[] = [];
    const nextExistingCalendarEvents: Record<string, string> = {};

    await events.filter(estBornable).reduce((p, event) => {
        return p.then(async () => {
            const eventToCreate = formatCalendarEventData(event);
            const existingInternalEventId = existingCalendarEvents[String(event.id)];

            if (existingInternalEventId) {
                try {
                    await Calendar.updateEventAsync(existingInternalEventId, eventToCreate);
                    updatedEvents.push(existingInternalEventId);
                    nextExistingCalendarEvents[String(event.id)] = existingInternalEventId;
                } catch {
                    nextExistingCalendarEvents[String(event.id)] = await Calendar.createEventAsync(calendarId, eventToCreate);
                }
            } else {
                nextExistingCalendarEvents[String(event.id)] = await Calendar.createEventAsync(calendarId, eventToCreate);
            }
        });
    }, Promise.resolve());

    const { aSupprimer, gardees } = purgeDuPassage(existingCalendarEvents, new Set(updatedEvents), aGarder);
    const purge = await supprimerEvenements(aSupprimer);
    const refuses = new Set(purge.refuses);
    const aRetenter = Object.fromEntries(Object.entries(existingCalendarEvents).filter(([, id]) => refuses.has(id)));

    return { table: { ...aRetenter, ...gardees, ...nextExistingCalendarEvents }, purge };
}
