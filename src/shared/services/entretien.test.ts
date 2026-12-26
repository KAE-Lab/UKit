/**
 * La tache de fond, application fermee : le systeme reveille le JavaScript sans monter `App.tsx`.
 *
 * Le defaut d'origine (releve au banc le 2026-12-26) : la tache lisait les reglages par defaut, donc
 * ne synchronisait rien et ne posait aucun rappel, en se disant reussie. Ces tests partent d'un
 * stockage rempli et de reglages non lus, et jouent la fonction que le systeme appelle.
 *
 *     npm test
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const stockage = new Map<string, string>();
const lireLaSemaine = vi.fn();
const lireLAnnee = vi.fn();
const deposerLeJeton = vi.fn();
const demanderLaPermission = vi.fn();
const chargerLesBatiments = vi.fn(async () => undefined);
const poses = new Map<string, { content: { data: Record<string, unknown> } }>();
let tache: () => Promise<number>;

vi.mock('react-native', () => ({
    Appearance: { setColorScheme: () => undefined, getColorScheme: () => 'light' },
    DeviceEventEmitter: { emit: () => undefined },
    Platform: { OS: 'android' },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
    default: {
        getItem: async (cle: string) => stockage.get(cle) ?? null,
        setItem: async (cle: string, valeur: string) => { stockage.set(cle, valeur); },
        removeItem: async (cle: string) => { stockage.delete(cle); },
    },
}));
vi.mock('expo', () => ({ isRunningInExpoGo: () => false }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 1, Failed: 2 }, BackgroundTaskStatus: {} }));
vi.mock('expo-task-manager', () => ({ defineTask: (_nom: string, jouer: () => Promise<number>) => { tache = jouer; } }));
vi.mock('expo-calendar/legacy', () => ({
    EntityTypes: { EVENT: 'event' },
    getCalendarPermissionsAsync: async () => ({ status: 'granted' }),
    getCalendarsAsync: async () => [{ id: '3', title: 'UKit', allowsModifications: true }],
    createEventAsync: async () => 'n1',
}));
vi.mock('@react-native-community/netinfo', () => ({ default: {} }));
vi.mock('react-native-root-toast', () => ({ default: { show: () => undefined, durations: {}, positions: {} } }));
vi.mock('../ui/Alerts', () => ({ ErrorAlert: class {} }));
vi.mock('../theme/Theme', () => ({ default: { colors: { brand: '#009ee0' }, Theme: { light: {} } } }));
vi.mock('../../features/Planning/services/PlanningApiService', () => ({
    PlanningApiService: { fetchCalendarWeek: (...args: unknown[]) => lireLaSemaine(...args), fetchCalendarForSynchronization: () => lireLAnnee() },
}));
vi.mock('../../features/Planning/components/ScheduleListUtils', () => ({ groupOverlappingCourses: (cours: unknown[]) => cours.map((c) => [c]) }));
vi.mock('../../features/Planning/components/CourseGroupCarousel', () => ({ indexConsulte: () => 0, memoireCarrouselChargee: Promise.resolve() }));
vi.mock('./SecureStoreService', () => ({ default: { getEdtLiens: async () => null, getEdtsPersonnels: async () => null } }));
vi.mock('./NetworkMockService', () => ({ NetworkMockService: { isOffline: () => false } }));
vi.mock('./premierPlan', () => ({ onRetourAuPremierPlan: () => undefined }));
vi.mock('./notificationsNatives', () => ({
    notificationsNatives: async () => ({
        SchedulableTriggerInputTypes: { DATE: 'date' },
        getPermissionsAsync: async () => ({ status: 'denied', canAskAgain: true }),
        requestPermissionsAsync: async () => { demanderLaPermission(); return { status: 'granted' }; },
        getAllScheduledNotificationsAsync: async () => [...poses].map(([identifier, { content }]) => ({ identifier, content })),
        cancelScheduledNotificationAsync: async (id: string) => { poses.delete(id); },
        cancelAllScheduledNotificationsAsync: async () => { poses.clear(); },
        scheduleNotificationAsync: async (demande: { content: { data: Record<string, unknown> } }) => { poses.set(`r${poses.size + 1}`, demande); },
    }),
}));
vi.mock('../push', () => ({ deposerLeJeton: () => deposerLeJeton(), retirerLeJeton: async () => 'retire' }));
vi.mock('../mesure', () => ({ envoyerLesMesures: async () => 'trop-tot' }));
vi.mock('../mesure/reglage', () => ({}));
vi.mock('../retours', () => ({ viderLaBoite: async () => undefined, relireLesReponses: async () => undefined }));
vi.mock('../evenements', () => ({ abonnerALAgenda: () => undefined, evenementsASynchroniser: async () => [] }));
vi.mock('../examens', () => ({ abonnerALAgendaDesEpreuves: () => undefined, epreuvesASynchroniser: async () => ({ ok: true, evenements: [] }) }));
vi.mock('../examens/projection', () => ({ sansLesCoursDesEpreuves: (cours: unknown[]) => cours }));
vi.mock('../etablissements/purge', () => ({}));
vi.mock('../locations', () => ({ loadBuildings: () => chargerLesBatiments() }));
vi.mock('../messages', () => ({ chargerMessages: async () => undefined }));
vi.mock('../messages/vus', () => ({}));
vi.mock('../testeur', () => ({ chargerStatutTesteur: async () => undefined }));
vi.mock('../visuels', () => ({ loadVisuels: async () => undefined }));

const cours = (id: string, start: string) => ({ id, subject: 'Programmation', schedule: '', description: 'Salle 12', date: { start, end: start } });

/** Le processus neuf que le systeme reveille : modules vierges, stockage rempli. */
async function reveiller() {
    vi.resetModules();
    await import('./entretien');
    const { SettingsManager } = await import('./AppCore');
    return { SettingsManager, verdict: await tache() };
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-09-15T18:00:00') });
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    stockage.clear();
    poses.clear();
    [lireLaSemaine, lireLAnnee, deposerLeJeton, demanderLaPermission].forEach((espion) => espion.mockReset());
    chargerLesBatiments.mockReset().mockResolvedValue(undefined);
    lireLaSemaine.mockResolvedValue({ ok: true, week: [{ courses: [cours('mercredi', '2026-09-16T08:00:00')] }] });
    lireLAnnee.mockResolvedValue({ ok: true, courses: [cours('mercredi', '2026-09-16T08:00:00')] });
    stockage.set('firstload', 'false');
    stockage.set('settings', JSON.stringify({
        calendar: '3', calendarSyncEnabled: true, language: 'fr', etablissement: 'bordeaux',
        favoriteGroups: { bordeaux: ['INF-A1'] }, filters: { bordeaux: [] }, courseNotificationsEnabled: true, messagesEnNotification: false,
    }));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('la tâche de fond, application fermée', () => {
    test('synchronise et pose les rappels avec les réglages de l’utilisateur', async () => {
        const { verdict } = await reveiller();
        expect(verdict).toBe(1);
        expect(lireLAnnee).toHaveBeenCalledTimes(1);
        expect(lireLaSemaine.mock.calls.map(([groupes]) => groupes)).toEqual([['INF-A1']]);
        expect([...poses.values()].map(({ content }) => content.data.courseId)).toEqual(['mercredi']);
    });

    test('ne touche au jeton qu’avec le vrai réglage des messages', async () => {
        const vus: boolean[] = [];
        vi.resetModules();
        await import('./entretien');
        const { SettingsManager } = await import('./AppCore');
        deposerLeJeton.mockImplementation(async () => { vus.push(SettingsManager.getMessagesEnNotification()); return 'inchange'; });
        await tache();
        expect(vus).toEqual([false]);
    });

    test('ne demande jamais une permission sans écran', async () => {
        await reveiller();
        expect(demanderLaPermission).not.toHaveBeenCalled();
        expect(stockage.has('permission-notifications@1')).toBe(false);
    });

    test('un chargement impossible l’arrête, sans toucher aux rappels', async () => {
        poses.set('garde', { content: { data: {} } });
        chargerLesBatiments.mockRejectedValue(new Error('stockage illisible'));
        const { verdict } = await reveiller();
        expect(verdict).toBe(2);
        expect(lireLAnnee).not.toHaveBeenCalled();
        expect([...poses.keys()]).toEqual(['garde']);
    });

    test('une semaine illisible laisse ses rappels en place', async () => {
        await reveiller();
        expect(poses.size).toBe(1);
        lireLaSemaine.mockResolvedValue({ ok: false, failure: { kind: 'unavailable' } });
        await reveiller();
        expect(poses.size).toBe(1);
    });
});

test('un chargement demandé pendant un autre le rejoint', async () => {
    vi.resetModules();
    const { assurerLesReglages, chargerLesReglages } = await import('./chargement');
    await Promise.all([chargerLesReglages(), assurerLesReglages(), chargerLesReglages()]);
    expect(chargerLesBatiments).toHaveBeenCalledTimes(1);
    await assurerLesReglages();
    expect(chargerLesBatiments).toHaveBeenCalledTimes(1);
});
