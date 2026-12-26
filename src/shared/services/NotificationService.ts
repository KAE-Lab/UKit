import type * as Notifications from 'expo-notifications';
import moment from 'moment';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-root-toast';
import { SettingsManager } from './AppCore';
import { notificationsNatives } from './notificationsNatives';
import { TimeMockService } from './TimeMockService';
import style from '../theme/Theme';
import Translator from '../i18n/Translator';
import { PlanningEvent, PlanningWeekDay } from '../../features/Planning/services/PlanningApiService';
import { groupOverlappingCourses } from '../../features/Planning/components/ScheduleListUtils';
import { indexConsulte, memoireCarrouselChargee } from '../../features/Planning/components/CourseGroupCarousel';
import { repartirLesRappels, signatureDesRappels, type Couverture, type TraceDeRappel } from './rappelsProgrammes';

/** Pour rester sous la limite du systeme : 64 notifications programmees sur iOS. */
const PLAFOND_DES_RAPPELS = 20;

// Le gestionnaire d'affichage au premier plan est pose par `notificationsNatives`, au premier
// chargement du module : l'importer ici, statiquement, faisait tomber l'application sous Expo Go
// Android (voir l'en-tete de ce module-la). Seuls les **types** viennent encore d'expo-notifications.

function extractRoomFromDescription(description?: string): string {
    if (!description) return '';
    const annotations = description.split('\n').map((l: string) => l.trim()).filter((l: string) => l);
    
    // Recherche d'une ligne correspondant à une salle (comme dans CourseCard)
    const rooms = annotations.filter(line => {
        const lowerLine = line.toLowerCase();
        return lowerLine.includes('salle') || lowerLine.includes('bât') || lowerLine.includes('bat') || lowerLine.includes('amphi') || lowerLine.includes('cremi');
    });
    
    if (rooms.length > 0) {
        return rooms.join(' - ');
    }
    // Si aucune salle explicite n'est trouvée, on cherche la localisation typique
    const nonWeekLines = annotations.filter(line => !/^([sS]emaines?\s*:?\s*)?[\d\s,\-]+$/.test(line));
    if (nonWeekLines.length > 2) return nonWeekLines[2]; // Index typique d'une salle sur un cours classique
    if (nonWeekLines.length > 0) return nonWeekLines[nonWeekLines.length - 1];
    
    return '';
}

function computeRealTriggerTime(triggerTime: Date): Date {
    if (!TimeMockService.isMockActive()) {
        return triggerTime;
    }
    
    let realTriggerTime = new Date(triggerTime.getTime() - TimeMockService.offset);
    
    // Sécurité pour l'OS : si le temps calculé est trop proche ou dans le passé
    if (realTriggerTime.getTime() <= Date.now() + 1000) {
        realTriggerTime = new Date(Date.now() + 2000);
    }
    
    return realTriggerTime;
}

function flattenScheduleData(scheduleData: (PlanningEvent | PlanningWeekDay)[]): PlanningEvent[] {
    let courses: PlanningEvent[] = [];
    if (!Array.isArray(scheduleData)) return courses;
    
    for (const item of scheduleData) {
        if (item && Array.isArray((item as PlanningWeekDay).courses)) {
            courses.push(...(item as PlanningWeekDay).courses);
        } else if (item && (item as PlanningEvent).category !== 'nocourse') {
            courses.push(item as PlanningEvent);
        }
    }
    // Un rendez-vous du telephone ne se notifie pas a la place de l'agenda (6.1.x-D). Le Planning
    // planifie sur les cours seuls ; la garde tient si un autre appelant lui passe la fusion.
    return courses.filter((course) => course.source !== 'telephone');
}

/**
 * Un creneau a plusieurs cours ne notifie que le cours **consulte** dans le carrousel.
 *
 * Sans ce filtre, chaque cours d'un groupe superpose partait en notification — plusieurs a la meme
 * minute (constate sur appareil le 2026-08-31). Le groupement par chevauchement est celui de
 * l'ecran (`groupOverlappingCourses`, aux heures du jour), donc il se calcule PAR JOURNEE ; l'index
 * retenu est celui que le carrousel a memorise, le premier cours sinon.
 */
function neGarderQueLeCoursConsulte(courses: PlanningEvent[]): PlanningEvent[] {
    const parJour = new Map<string, PlanningEvent[]>();
    for (const course of courses) {
        const jour = (course.date?.start ?? '').slice(0, 10);
        const duJour = parJour.get(jour);
        if (duJour) duJour.push(course);
        else parJour.set(jour, [course]);
    }

    const retenus: PlanningEvent[] = [];
    for (const duJour of parJour.values()) {
        for (const groupe of groupOverlappingCourses(duJour)) {
            retenus.push(groupe[Math.min(indexConsulte(groupe), groupe.length - 1)]);
        }
    }
    return retenus;
}

interface RappelAPoser {
    course: PlanningEvent;
    debut: string;
    triggerTime: Date;
}

function getFutureCourses(courses: PlanningEvent[], delayInMinutes: number, now: moment.Moment): RappelAPoser[] {
    const futureCourses: RappelAPoser[] = [];
    for (const course of courses) {
        if (!course.date || !course.date.start) continue;
        // Une journee entiere — vacances, ferie, d'un export iCalendar — n'a pas d'heure : son debut est
        // minuit, et la rappeler annoncerait un « cours dans 15 min » la veille a 23 h 45.
        if (course.journeeEntiere === true) continue;

        const courseStart = moment(course.date.start);
        const triggerTime = courseStart.clone().subtract(delayInMinutes, 'minutes');

        if (triggerTime.isAfter(now)) {
            futureCourses.push({
                course,
                debut: course.date.start,
                triggerTime: triggerTime.toDate(),
            });
        }
    }
    return futureCourses;
}

function showVisualFeedback(coursesToSchedule: Array<{ course: PlanningEvent, triggerTime: Date }>) {
    if (!TimeMockService.isMockActive() || coursesToSchedule.length === 0) return;
    
    const firstCourse = coursesToSchedule[0];
    let firstTrigger = firstCourse.triggerTime;
    firstTrigger = new Date(firstTrigger.getTime() - TimeMockService.offset);
    if (firstTrigger.getTime() <= Date.now() + 1000) {
        firstTrigger = new Date(Date.now() + 2000);
    }
    
    const seconds = Math.max(1, Math.round((firstTrigger.getTime() - Date.now()) / 1000));
    Toast.show(`Test Notif : Prévue dans ${seconds} secondes réelles.`, {
        duration: Toast.durations.LONG,
        position: Toast.positions.TOP,
        // Un retour de developpement, mais pas une raison de porter une seconde palette : le vert
        // vient du theme comme partout ailleurs (jalon 6-K).
        backgroundColor: style.Theme.light.success,
        textColor: style.colors.black,
        shadow: true,
        animation: true,
    });
}

/** La trace de l'unique invite de permission posee d'elle-meme. Voir `demanderPermissionSiJamaisDemandee`. */
const CLE_PERMISSION_DEMANDEE = 'permission-notifications@1';

class NotificationManagerService {
    /**
     * Demande la permission **une seule fois**, et seulement si elle n'a jamais ete demandee.
     *
     * Les deux reglages de notification sont actifs par defaut, et rien ne demandait la permission :
     * qui ne touchait jamais un interrupteur n'accordait jamais rien, donc ne recevait ni rappel de
     * cours ni message de service — il fallait eteindre puis rallumer pour que l'invite paraisse
     * (mesure sur iPhone le 2026-09-08).
     *
     * **« Jamais demandee » ne se lit pas dans le statut**, et c'est la mesure d'Android qui l'a
     * montre : la ou iOS rend `undetermined` avant la premiere invite, Android rend `denied` avec
     * `canAskAgain` vrai — un etat que rien ne distingue d'un refus recuperable. S'y fier laissait
     * l'invite muette sur Android (mesure sur appareil le 2026-09-08). La memoire est donc **la
     * notre** : une cle posee au moment ou l'on demande, et un seul passage par installation. Un
     * refus n'est jamais redemande ; seuls les Reglages du systeme le rouvrent.
     */
    async demanderPermissionSiJamaisDemandee(): Promise<boolean> {
        const natives = await notificationsNatives();
        if (natives === null) return false;
        const { status, canAskAgain } = await natives.getPermissionsAsync();
        if (status === 'granted') return true;
        if (!canAskAgain) return false;
        if ((await AsyncStorage.getItem(CLE_PERMISSION_DEMANDEE)) !== null) return false;
        await AsyncStorage.setItem(CLE_PERMISSION_DEMANDEE, String(Date.now()));
        return (await natives.requestPermissionsAsync()).status === 'granted';
    }

    async requestPermissionsAsync(): Promise<boolean> {
        const natives = await notificationsNatives();
        if (natives === null) return false;
        const { status: existingStatus } = await natives.getPermissionsAsync();
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
            const { status } = await natives.requestPermissionsAsync();
            finalStatus = status;
        }
        return finalStatus === 'granted';
    }

    /**
     * La file des passages de programmation : un seul a la fois.
     *
     * Chaque passage annule puis reprogramme. Trois appelants (les deux vues du planning au
     * chargement, les reglages au changement) pouvaient donc s'entrelacer : annule, annule,
     * programme tout, programme tout — et chaque cours notifiait DEUX fois (constate sur appareil
     * le 2026-08-31). Les passages se suivent desormais ; l'etat final est celui du dernier appel.
     */
    private _passageEnCours: Promise<void> = Promise.resolve();

    /**
     * Pose les rappels de `scheduleData`. `couverture` dit les jours que la lecture connait : les rappels
     * des autres jours restent. Sans elle, la lecture vaut pour tout.
     */
    scheduleCourseNotifications(scheduleData: (PlanningEvent | PlanningWeekDay)[], couverture?: Couverture): Promise<void> {
        const passage = this._passageEnCours.then(() => this._reprogrammer(scheduleData, couverture));
        // La file survit a un echec : le passage suivant repart d'une promesse resolue.
        this._passageEnCours = passage.catch(() => undefined);
        return passage;
    }

    private async _reprogrammer(scheduleData: (PlanningEvent | PlanningWeekDay)[], couverture?: Couverture): Promise<void> {
        // Sans le module natif — Expo Go sur Android —, il n'y a ni rien a annuler ni rien a poser.
        const natives = await notificationsNatives();
        if (natives === null) return;

        if (!SettingsManager.getCourseNotificationsEnabled()) {
            await natives.cancelAllScheduledNotificationsAsync();
            return;
        }

        const delayInMinutes = SettingsManager.getCourseNotificationDelay() || 15;
        const now = moment();

        // La memoire des carrousels se charge en asynchrone au demarrage : programmer avant sa
        // resolution filtrerait sur une memoire vide et notifierait le premier cours du groupe.
        await memoireCarrouselChargee;
        const courses = neGarderQueLeCoursConsulte(flattenScheduleData(scheduleData));
        const futureCourses = getFutureCourses(courses, delayInMinutes, now);

        const signature = signatureDesRappels(
            SettingsManager.getEtablissement(), SettingsManager.getFavoriteGroups(), SettingsManager.getFilters(), delayInMinutes,
        );
        const poses = (await natives.getAllScheduledNotificationsAsync()).map(({ identifier, content }) => ({ id: identifier, donnees: content.data }));
        const { annuler, poser: coursesToSchedule } = repartirLesRappels(
            poses, futureCourses, { couverture, signature, plafond: PLAFOND_DES_RAPPELS },
        );
        for (const id of annuler) await natives.cancelScheduledNotificationAsync(id);

        for (const item of coursesToSchedule) {
            const { course, triggerTime } = item;
            
            // Traduits comme le reste de l'interface : un rappel en francais sous une application en
            // anglais etait la derniere chaine visible hors des dictionnaires (docs/i18n.md).
            const subject = course.subject !== 'N/C' ? course.subject.trim() : Translator.get('NOTIFICATION_COURSE_FALLBACK');
            const roomText = extractRoomFromDescription(course.description);
            const locationString = roomText || Translator.get('NOTIFICATION_LOCATION_UNKNOWN');
            const realTriggerTime = computeRealTriggerTime(triggerTime);

            await natives.scheduleNotificationAsync({
                content: {
                    title: Translator.get('NOTIFICATION_COURSE_IN', delayInMinutes),
                    body: `${subject}\n${locationString}`,
                    data: { courseId: course.id, debut: item.debut, pour: signature } satisfies TraceDeRappel & { courseId: string },
                },
                trigger: { 
                    type: natives.SchedulableTriggerInputTypes.DATE, 
                    date: realTriggerTime.getTime() 
                } as Notifications.DateTriggerInput,
            });
        }

        // Feedback visuel pour le testeur en mode Dev
        showVisualFeedback(coursesToSchedule);
    }
}

export const NotificationManager = new NotificationManagerService();
