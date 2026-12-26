/**
 * Les rappels de cours, poses hors de l'ecran Planning : par l'entretien (reseau) et par les Reglages
 * (cache). Les memes cours que le Planning, les UE posees et le filtre des favoris applique.
 *
 * Chaque semaine lue ne remplace que la sienne (`rappelsProgrammes.ts`) : une panne sur l'une laisse
 * les rappels de l'autre en place.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import moment from 'moment';

import { PlanningApiService } from '../../features/Planning/services/PlanningApiService';
import { lundiDeSemaineIso, type PlanningEvent, type PlanningWeekDay, type SemaineIso } from '../../features/Planning/services/PlanningAssembly';
import { CourseManager, SettingsManager } from './AppCore';
import { origineDuRun, type OrigineSynchro } from './calendrier/tentative';
import { NotificationManager } from './NotificationService';
import { couvertureDe, semainesDesRappels } from './rappelsProgrammes';

export type IssueDesRappels = 'replanifies' | 'inactifs' | 'sans-cours' | 'echec';

function poser(semaine: SemaineIso, cours: PlanningEvent[]): Promise<void> {
    const lundi = lundiDeSemaineIso(semaine);
    return NotificationManager.scheduleCourseNotifications(
        CourseManager.preparerPourAffichage(cours, true, SettingsManager.getFilters()),
        couvertureDe([lundi, lundi.clone().add(6, 'days')]),
    );
}

async function relireEtPoser(semaine: SemaineIso, origine: OrigineSynchro): Promise<boolean> {
    const lue = await PlanningApiService.fetchCalendarWeek(SettingsManager.getFavoriteGroups(), semaine, { origine: origineDuRun(origine) });
    if (lue.ok === false) return false;
    await poser(semaine, lue.week.flatMap((jour) => jour.courses));
    return true;
}

/** Relit les semaines utiles et pose leurs rappels. Peut lever : l'appelant en fait un echec. */
export async function replanifierLesRappels(origine: OrigineSynchro): Promise<IssueDesRappels> {
    if (!SettingsManager.getCourseNotificationsEnabled()) return 'inactifs';
    if (SettingsManager.getFavoriteGroups().length === 0) {
        // Le dernier groupe retire emporte ses rappels.
        await NotificationManager.scheduleCourseNotifications([]);
        return 'sans-cours';
    }
    let toutes = true;
    for (const semaine of semainesDesRappels(moment())) {
        if (!(await relireEtPoser(semaine, origine))) toutes = false;
    }
    return toutes ? 'replanifies' : 'echec';
}

/**
 * Les cours d'une semaine en cache, sous la cle de `ScheduleList.cacheId`. `null` si elle n'y est pas. Le
 * cache garde des **jours** : passes tels quels au filtre des UE, ils le traversaient sans etre lus.
 */
async function semaineEnCache({ year, week }: SemaineIso): Promise<PlanningEvent[] | null> {
    const brut = await AsyncStorage.getItem(`${SettingsManager.getFavoriteGroups().join('+')}@Week${year}-${week}`);
    if (brut === null) return null;
    const cache: unknown = JSON.parse(brut);
    const data = typeof cache === 'object' && cache !== null ? (cache as { data?: unknown }).data : undefined;
    return Array.isArray(data) ? (data as PlanningWeekDay[]).flatMap((jour) => jour.courses ?? []) : null;
}

/**
 * Le geste des Reglages : allumer, eteindre, changer le delai. Repond tout de suite depuis le cache, et
 * lit une semaine qui n'y est pas — qui n'ouvre que la vue jour n'en a jamais une, et ses rappels
 * gardaient l'ancien delai.
 */
export async function appliquerLeReglageDesRappels(): Promise<void> {
    try {
        if (!SettingsManager.getCourseNotificationsEnabled()) {
            await NotificationManager.scheduleCourseNotifications([]);
            return;
        }
        if (SettingsManager.getFavoriteGroups().length === 0) return;
        for (const semaine of semainesDesRappels(moment())) {
            const cours = await semaineEnCache(semaine);
            if (cours !== null) await poser(semaine, cours);
            else await relireEtPoser(semaine, 'activation');
        }
    } catch (erreur) {
        console.warn(`[rappels] reglage non applique : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    }
}
