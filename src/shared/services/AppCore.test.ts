/**
 * Le choix de la cible de synchronisation, et la reparation au chargement d'une cible disparue.
 *
 * Le defaut d'origine (2026-12-04) : choisir un calendrier commencait par retirer les evenements de
 * l'ancienne cible, un seul evenement disparu faisait rejeter le tout, et la cible n'etait alors ni
 * changee ni enregistree. Ces tests jouent `SettingsManager` sur un agenda de telephone simule : le
 * stockage, l'agenda et les modules de plateforme sont remplaces, rien ne touche le disque ni le
 * reseau.
 *
 *     npm test
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';

const stockage = new Map<string, string>();
const lectureDeLAnnee = vi.fn();

/** L'agenda du telephone : ses calendriers, ses evenements, la permission, et les refus du fournisseur. */
const agenda = {
    plateforme: 'android' as 'android' | 'ios',
    permission: 'granted' as 'granted' | 'denied',
    calendriers: [] as { id: string; title: string; allowsModifications: boolean }[],
    evenements: new Set<string>(),
    refusants: new Set<string>(),
};

vi.mock('react-native', () => ({
    Appearance: { setColorScheme: () => undefined, getColorScheme: () => 'light' },
    Platform: { get OS() { return agenda.plateforme; } },
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
    default: {
        getItem: async (cle: string) => stockage.get(cle) ?? null,
        setItem: async (cle: string, valeur: string) => { stockage.set(cle, valeur); },
        removeItem: async (cle: string) => { stockage.delete(cle); },
    },
}));
vi.mock('expo-calendar/legacy', () => ({
    EntityTypes: { EVENT: 'event' },
    getCalendarPermissionsAsync: async () => ({ status: agenda.permission }),
    getCalendarsAsync: async () => agenda.calendriers,
    deleteCalendarAsync: async (id: string) => { agenda.calendriers = agenda.calendriers.filter((c) => c.id !== id); },
    // Comme Android : zero ligne supprimee rejette (« could not be deleted »).
    deleteEventAsync: async (id: string) => {
        if (!agenda.evenements.has(id) || agenda.refusants.has(id)) throw new Error(`Event with id '${id}' could not be deleted`);
        agenda.evenements.delete(id);
    },
    getEventAsync: async (id: string) => {
        if (!agenda.evenements.has(id)) throw new Error(`Event with id ${id} could not be found`);
        return { id };
    },
    // Comme Android : la mise a jour d'un evenement absent ne leve pas (zero ligne, sans verification).
    updateEventAsync: async (id: string) => id,
    createEventAsync: async () => {
        const id = `n${agenda.evenements.size + 1}`;
        agenda.evenements.add(id);
        return id;
    },
}));
vi.mock('@react-native-community/netinfo', () => ({ default: {} }));
vi.mock('../ui/Alerts', () => ({ ErrorAlert: class {} }));
vi.mock('../theme/Theme', () => ({ default: { colors: { brand: '#009ee0' } } }));
vi.mock('../../features/Planning/services/PlanningApiService', () => ({ PlanningApiService: { fetchCalendarForSynchronization: () => lectureDeLAnnee() } }));
vi.mock('../evenements', () => ({ evenementsASynchroniser: async () => [] }));
vi.mock('../examens', () => ({ epreuvesASynchroniser: async () => ({ ok: true, evenements: [] }) }));
vi.mock('../examens/projection', () => ({ sansLesCoursDesEpreuves: (cours: unknown[]) => cours }));
vi.mock('../etablissements/purge', () => ({}));
vi.mock('../messages/vus', () => ({}));
vi.mock('../mesure/reglage', () => ({}));
vi.mock('./NetworkMockService', () => ({ NetworkMockService: { isOffline: () => false } }));

const PERSO = { id: '2', title: 'Perso', allowsModifications: true };
const COURS = { id: 'c1', subject: 'Programmation fonctionnelle', schedule: '09:30 - 12:20', description: '', date: { start: '2026-12-07T08:30:00.000Z', end: '2026-12-07T11:20:00.000Z' } };
const UKIT = { id: '3', title: 'UKit', allowsModifications: true };

/** Un module neuf a chaque test, charge depuis le stockage comme au lancement. */
async function lancer() {
    vi.resetModules();
    const { SettingsManager } = await import('./AppCore');
    await SettingsManager.loadSettings();
    return SettingsManager;
}

function reglages(): Record<string, unknown> {
    return JSON.parse(stockage.get('settings') ?? '{}') as Record<string, unknown>;
}

/** Un telephone synchronise vers la cible `4`, puis la cible supprimee avec ses evenements. */
function telephoneBloque() {
    stockage.set('firstload', 'false');
    stockage.set('settings', JSON.stringify({ calendar: '4', calendarSyncEnabled: true, language: 'fr' }));
    stockage.set('previousSyncData', JSON.stringify({ 'cours-1': '1639', 'cours-2': '1640' }));
    stockage.set('previousSyncTime', String(Date.parse('2026-09-16T06:00:00Z')));
    stockage.set('calendarSyncAttempt', JSON.stringify({ at: Date.parse('2026-12-01T06:00:00Z'), ok: false, origine: 'manuel', cause: 'calendrier-introuvable' }));
    agenda.calendriers = [PERSO, UKIT];
}

beforeEach(() => {
    stockage.clear();
    lectureDeLAnnee.mockReset();
    agenda.plateforme = 'android';
    agenda.permission = 'granted';
    agenda.calendriers = [];
    agenda.evenements.clear();
    agenda.refusants.clear();
});

describe('setSyncCalendar', () => {
    test('le choix s’enregistre meme quand les evenements de l’ancienne cible ont disparu', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2', calendarSyncEnabled: true }));
        stockage.set('previousSyncData', JSON.stringify({ 'cours-1': '1639', 'cours-2': '1640' }));
        agenda.calendriers = [PERSO];
        const reglage = await lancer();
        const prevenus: unknown[] = [];
        reglage.on('calendar', (cible: unknown) => prevenus.push(cible));

        const bilan = await reglage.setSyncCalendar('UKit');

        expect(bilan).toEqual({ retires: 2, refuses: [] });
        expect(reglage.getSyncCalendar()).toBe('UKit');
        expect(reglages().calendar).toBe('UKit');
        expect(prevenus).toEqual(['UKit']);
        expect(stockage.has('previousSyncData')).toBe(false);
    });

    test('un vrai refus est rendu, sans empecher le choix ni garder la table', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2' }));
        stockage.set('previousSyncData', JSON.stringify({ 'cours-1': '10', 'cours-2': '11' }));
        agenda.calendriers = [PERSO];
        agenda.evenements = new Set(['10', '11']);
        agenda.refusants.add('11');
        const reglage = await lancer();

        const bilan = await reglage.setSyncCalendar('UKit');

        expect(bilan?.refuses).toEqual(['11']);
        expect([...agenda.evenements]).toEqual(['11']);
        expect(reglage.getSyncCalendar()).toBe('UKit');
        expect(stockage.has('previousSyncData')).toBe(false);
    });

    test('un retrait qui leve en chemin laisse quand meme le choix enregistre', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2' }));
        stockage.set('previousSyncData', JSON.stringify({ 'cours-1': '10' }));
        agenda.calendriers = [PERSO];
        const reglage = await lancer();
        const calendrier = await import('expo-calendar/legacy');
        vi.spyOn(calendrier, 'getCalendarPermissionsAsync').mockRejectedValueOnce(new Error('fournisseur indisponible'));

        await expect(reglage.setSyncCalendar('UKit')).resolves.toEqual({ retires: 0, refuses: [], raison: 'fournisseur indisponible' });
        expect(reglage.getSyncCalendar()).toBe('UKit');
        expect(reglages().calendar).toBe('UKit');
        expect(stockage.has('previousSyncData')).toBe(false);
    });

    test('« UKit » recree pendant la session est bien retire au choix suivant', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: 'UKit' }));
        agenda.calendriers = [PERSO];
        const reglage = await lancer();
        // Un passage le recree apres le chargement : la liste gardee par le service ne le connait pas.
        agenda.calendriers = [PERSO, UKIT];

        expect(await reglage.setSyncCalendar('2')).toEqual({ retires: 1, refuses: [] });
        expect(agenda.calendriers).toEqual([PERSO]);
    });

    test('deux choix rapproches se suivent : le dernier gagne, et l’ancienne cible n’est retiree qu’une fois', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: 'UKit' }));
        const AUTRE = { id: '5', title: 'Autre', allowsModifications: true };
        agenda.calendriers = [PERSO, UKIT, AUTRE];
        const reglage = await lancer();

        const premier = reglage.setSyncCalendar('2');
        const second = reglage.setSyncCalendar('5');

        expect(await premier).toEqual({ retires: 1, refuses: [] });
        expect(await second).toEqual({ retires: 0, refuses: [] });
        expect(reglage.getSyncCalendar()).toBe('5');
        expect(reglages().calendar).toBe('5');
    });

    test('un changement de cible attend le passage en cours, qui ne reecrit plus la table de l’ancienne', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2', favoriteGroups: { ubx: ['INF501A1'] }, etablissement: 'ubx' }));
        stockage.set('previousSyncData', JSON.stringify({ c1: 'e1' }));
        agenda.calendriers = [PERSO];
        agenda.evenements = new Set(['e1']);
        let rendre: (valeur: unknown) => void = () => undefined;
        lectureDeLAnnee.mockReturnValue(new Promise((resolve) => { rendre = resolve; }));
        const reglage = await lancer();

        const passage = reglage.syncCalendar('manuel');
        await new Promise((resolve) => setTimeout(resolve, 0));
        const changement = reglage.setSyncCalendar('UKit');
        rendre({ ok: true, courses: [COURS] });
        await Promise.all([passage, changement]);

        expect(reglage.getSyncCalendar()).toBe('UKit');
        expect(stockage.has('previousSyncData')).toBe(false);
        expect(agenda.evenements.size).toBe(0);
    });

    test('sans la permission, rien ne part pour disparu : tout est refuse', async () => {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2' }));
        stockage.set('previousSyncData', JSON.stringify({ 'cours-1': '10' }));
        agenda.evenements = new Set(['10']);
        const reglage = await lancer();
        agenda.permission = 'denied';

        const bilan = await reglage.setSyncCalendar('UKit');

        expect(bilan?.refuses).toEqual(['10']);
        expect(reglage.getSyncCalendar()).toBe('UKit');
    });
});

describe('la reparation au chargement', () => {
    test('une cible disparue est ramenee a UKit, et le telephone bloque repart de zero', async () => {
        telephoneBloque();
        const reglage = await lancer();

        expect(reglage.getSyncCalendar()).toBe('UKit');
        expect(reglage.getCibleRemplacee()).toBe(true);
        expect(reglage.getDerniereTentativeSynchro()).toBeNull();
        expect(reglage.getLastSyncDate()).toBeNull();
        expect(stockage.has('previousSyncData')).toBe(false);
        expect(stockage.has('calendarSyncAttempt')).toBe(false);
        expect(reglages()).toMatchObject({ calendar: 'UKit', cibleRemplacee: true, calendarSyncEnabled: true });
    });

    test('le message tient jusqu’au prochain choix, puis s’efface', async () => {
        telephoneBloque();
        const reglage = await lancer();
        expect((await lancer()).getCibleRemplacee()).toBe(true);

        await reglage.setSyncCalendar('2');

        expect(reglage.getCibleRemplacee()).toBe(false);
        expect(reglages().cibleRemplacee).toBe(false);
    });

    test('une cible presente n’est pas touchee', async () => {
        telephoneBloque();
        agenda.calendriers = [PERSO, UKIT, { id: '4', title: 'Agenda', allowsModifications: true }];
        const reglage = await lancer();

        expect(reglage.getSyncCalendar()).toBe('4');
        expect(reglage.getCibleRemplacee()).toBe(false);
        expect(stockage.has('previousSyncData')).toBe(true);
    });

    test('sur iOS, une absence de la liste ne prouve pas une suppression : rien ne bouge', async () => {
        telephoneBloque();
        agenda.plateforme = 'ios';
        const reglage = await lancer();

        expect(reglage.getSyncCalendar()).toBe('4');
        expect(stockage.has('previousSyncData')).toBe(true);
    });

    test('sans la permission, la liste n’est pas lue et rien ne prouve la disparition', async () => {
        telephoneBloque();
        agenda.permission = 'denied';
        const reglage = await lancer();

        expect(reglage.getSyncCalendar()).toBe('4');
        expect(stockage.has('previousSyncData')).toBe(true);
    });
});

describe('la purge finale d’un passage', () => {
    /** Le passage precedent a pose `c1` et `c2` ; la source ne rend plus que `c1`. */
    async function passageApresUnCoursRetire() {
        stockage.set('firstload', 'false');
        stockage.set('settings', JSON.stringify({ calendar: '2', calendarSyncEnabled: true, favoriteGroups: { ubx: ['INF501A1'] }, etablissement: 'ubx' }));
        stockage.set('previousSyncData', JSON.stringify({ c1: 'e1', c2: 'e2' }));
        agenda.calendriers = [PERSO];
        lectureDeLAnnee.mockResolvedValue({ ok: true, courses: [COURS] });
        return lancer();
    }

    test('un evenement supprime a la main de l’agenda ne fait plus echouer le passage', async () => {
        agenda.evenements = new Set(['e1']);
        const reglage = await passageApresUnCoursRetire();

        expect(await reglage.syncCalendar('manuel')).toBe(true);
        expect(JSON.parse(stockage.get('previousSyncData') ?? '{}')).toEqual({ c1: 'e1' });
    });

    test('un vrai refus se dit, et l’evenement reste dans la table pour etre retente', async () => {
        agenda.evenements = new Set(['e1', 'e2']);
        agenda.refusants.add('e2');
        const reglage = await passageApresUnCoursRetire();

        expect(await reglage.syncCalendar('manuel')).toBe(false);
        expect(reglage.getDerniereTentativeSynchro()).toMatchObject({ ok: false, cause: 'ecriture' });
        expect(JSON.parse(stockage.get('previousSyncData') ?? '{}')).toEqual({ c1: 'e1', c2: 'e2' });
    });
});
