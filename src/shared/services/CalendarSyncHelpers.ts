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
import type { PlanningEvent } from '../../features/Planning/services/PlanningApiService';
import { resoudreCible, type CauseEchecSynchro } from './calendrier/cible';
import { purgeDuPassage } from './calendrier/purge';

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
 * Retire de l'agenda tout ce qu'un passage de synchronisation y a ecrit, et oublie la table.
 *
 * Deux formes de cible : le calendrier dedie « UKit », supprime entier avec ses evenements ; un
 * calendrier du systeme, dont seuls les evenements de `previousSyncData` partent — il appartient a
 * l'utilisateur. Dans les deux cas la table et l'horodatage s'effacent : la date d'une
 * synchronisation qui n'existe plus survivait a la premiere forme (6.1-C).
 */
export async function retirerEvenementsSynchronises(calendar: string | number, calendars: readonly Calendar.Calendar[]): Promise<void> {
    if (calendar === 'UKit') {
        const ukitCalendar = calendars.find((cal) => cal.title === 'UKit');
        if (ukitCalendar) await Calendar.deleteCalendarAsync(ukitCalendar.id);
    } else {
        let existingCalendarEvents: Record<string, unknown> = {};
        try {
            const data = await AsyncStorage.getItem('previousSyncData');
            existingCalendarEvents = data === null ? {} : JSON.parse(data) || {};
        } catch { existingCalendarEvents = {}; }
        await Promise.all(Object.values(existingCalendarEvents).map((id) => Calendar.deleteEventAsync(id as string)));
    }
    await AsyncStorage.removeItem('previousSyncData');
    await AsyncStorage.removeItem('previousSyncTime');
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
export async function avecLesEvenementsEtLesEpreuves(cours: PlanningEvent[]): Promise<ContenuDuPassage> {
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
 * d'evenement, que l'appelant persiste pour le passage suivant.
 */
export async function ecrireEvenementsDansCalendrier(
    calendarId: string,
    events: PlanningEvent[],
    existingCalendarEvents: Record<string, string>,
    aGarder?: (cle: string) => boolean,
): Promise<Record<string, string>> {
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
    if (aSupprimer.length) {
        await Promise.all(aSupprimer.map((id) => Calendar.deleteEventAsync(id)));
    }

    return { ...gardees, ...nextExistingCalendarEvents };
}
