/**
 * La publication sur l'appareil : une seule requete pour tous les modules, rien quand la derniere est
 * recente, la base tout de suite sur un geste, et un echec qui ne perd rien. La base est simulee avec
 * la meme regle que la fonction SQL : elle ne rend que les sections dont l'empreinte n'est pas connue.
 *
 *     npm test
 */

import { beforeEach, describe, expect, test, vi } from 'vitest';

import { SECTIONS, type NomDeSection } from './etat';

const stockage = new Map<string, string>();
const appels: Record<string, string>[] = [];
let base: Record<NomDeSection, unknown[]>;
let enPanne = false;
let reponseBrute: unknown;

function repondre(connues: Record<string, string>): unknown {
    const sections: Record<string, unknown> = {};
    for (const nom of SECTIONS) {
        const empreinte = JSON.stringify(base[nom]);
        if (connues[nom] !== empreinte) sections[nom] = { empreinte, lignes: base[nom] };
    }
    return { relire_dans: 900, manifeste: 'm1', sections };
}

vi.mock('@react-native-async-storage/async-storage', () => ({
    default: {
        getItem: async (cle: string) => stockage.get(cle) ?? null,
        setItem: async (cle: string, valeur: string) => { stockage.set(cle, valeur); },
    },
}));
vi.mock('../supabase', async () => ({
    ...(await vi.importActual<typeof import('../supabase/failures')>('../supabase/failures')),
    getSupabase: () => ({}),
    appeler: async (_client: unknown, _fonction: string, args: { p_connues: Record<string, string> }) => {
        appels.push(args.p_connues);
        if (enPanne) return { data: null, error: { message: 'Network request failed' } };
        return { data: reponseBrute ?? repondre(args.p_connues), error: null };
    },
}));

/** Un module neuf : l'application relancee, qui ne sait que ce que le disque garde. */
async function relancer() {
    vi.resetModules();
    return import('./index');
}

beforeEach(() => {
    stockage.clear();
    appels.length = 0;
    enPanne = false;
    reponseBrute = undefined;
    base = Object.fromEntries(SECTIONS.map((nom) => [nom, [{ id: `${nom}-1` }]])) as Record<NomDeSection, unknown[]>;
    vi.useFakeTimers({ now: Date.parse('2026-12-01T09:00:00Z') });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('la publication', () => {
    test('huit modules qui lisent ensemble ne font qu’une requete', async () => {
        const m = await relancer();
        const lues = await Promise.all(SECTIONS.map((nom) => m.lireLaSection(nom)));
        expect(appels).toEqual([{}]);
        expect(lues.map((l) => l.ok === true && l.lignes)).toEqual(SECTIONS.map((nom) => base[nom]));
    });

    test('la derniere lecture se connait sans attendre, et une panne n’y touche pas', async () => {
        const premier = await relancer();
        expect(premier.dernieresLignes('annonces')).toBeNull();
        base.annonces = [];
        await premier.lireLaSection('annonces');
        expect(premier.dernieresLignes('annonces')).toEqual([]);

        // Relancee hors ligne : le disque suffit a savoir qu'il n'y avait rien.
        vi.advanceTimersByTime(60 * 60_000);
        enPanne = true;
        const relance = await relancer();
        expect((await relance.lireLaSection('annonces')).ok).toBe(false);
        expect(relance.dernieresLignes('annonces')).toEqual([]);
    });

    test('une reouverture dans le quart d’heure ne lit rien, une suivante n’envoie que des empreintes', async () => {
        await (await relancer()).lireLaSection('batiments');
        vi.advanceTimersByTime(14 * 60_000);
        expect(await (await relancer()).lireLaSection('annonces')).toEqual({ ok: true, lignes: base.annonces });
        expect(appels).toHaveLength(1);

        vi.advanceTimersByTime(60_000);
        base.annonces = [{ id: 'neuve' }];
        expect(await (await relancer()).lireLaSection('annonces')).toEqual({ ok: true, lignes: [{ id: 'neuve' }] });
        expect(Object.keys(appels[1]).sort()).toEqual([...SECTIONS].sort());
        // Une section que la base n'a pas rendue garde ses lignes.
        expect(await (await relancer()).lireLaSection('batiments')).toEqual({ ok: true, lignes: base.batiments });
    });

    test('un geste relit la base meme si la derniere lecture est recente', async () => {
        const m = await relancer();
        await m.lireLaSection('service_messages');
        base.service_messages = [{ id: 'incident' }];
        expect(await m.lireLaSection('service_messages', true)).toEqual({ ok: true, lignes: [{ id: 'incident' }] });
        expect(appels).toHaveLength(2);
    });

    test('une section videe par l’equipe se vide sur l’appareil', async () => {
        const m = await relancer();
        await m.lireLaSection('annonces');
        base.annonces = [];
        expect(await m.lireLaSection('annonces', true)).toEqual({ ok: true, lignes: [] });
    });

    test('une base injoignable est un echec, et la lecture suivante reprend la ou l’appareil en etait', async () => {
        const m = await relancer();
        await m.lireLaSection('batiments');
        vi.advanceTimersByTime(60 * 60_000);
        enPanne = true;
        expect((await m.lireLaSection('batiments')).ok).toBe(false);
        expect(await m.empreinteDuManifeste()).toBeNull();
        enPanne = false;
        expect(await m.lireLaSection('batiments')).toEqual({ ok: true, lignes: base.batiments });
        expect(await m.empreinteDuManifeste()).toBe('m1');
    });

    test.each([
        ['illisible', 'une page de portail captif'],
        ['sans une section que l’appareil n’a pas', { relire_dans: 900, sections: {} }],
    ])('une reponse %s est un echec, jamais une table vide', async (_nom, reponse) => {
        reponseBrute = reponse;
        const m = await relancer();
        expect((await m.lireLaSection('batiments')).ok).toBe(false);
        expect(stockage.size).toBe(0);
    });

    test('un cache abime ou une horloge reculee font relire', async () => {
        stockage.set('publication@1', '{"luLe":');
        await (await relancer()).lireLaSection('batiments');
        expect(appels).toEqual([{}]);
        vi.setSystemTime(Date.parse('2026-11-01T09:00:00Z'));
        await (await relancer()).lireLaSection('batiments');
        expect(appels).toHaveLength(2);
    });
});
