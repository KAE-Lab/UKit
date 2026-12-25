import { beforeEach, describe, expect, it, vi } from 'vitest';

const magasin = new Map<string, string>();
const disque = { panne: false };

vi.mock('@react-native-async-storage/async-storage', () => ({
    default: {
        getItem: async (cle: string) => {
            if (disque.panne) throw new Error('disque en panne');
            return magasin.get(cle) ?? null;
        },
        setItem: async (cle: string, valeur: string) => {
            if (disque.panne) throw new Error('disque en panne');
            magasin.set(cle, valeur);
        },
    },
}));

/** Une ouverture de l'application : le module repart de zero, le disque reste. */
async function ouvrir() {
    vi.resetModules();
    return import('./repliDeMidi');
}

describe('le repli de midi', () => {
    beforeEach(() => {
        magasin.clear();
        disque.panne = false;
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    });

    it('est replie tant que personne ne l’a ouvert', async () => {
        const midi = await ouvrir();
        await midi.relireLeRepliDeMidi();
        expect(midi.midiEstDeplie()).toBe(false);
    });

    it('se retrouve comme on l’a laisse a l’ouverture suivante', async () => {
        await (await ouvrir()).basculerMidi();
        const lendemain = await ouvrir();
        await lendemain.relireLeRepliDeMidi();
        expect(lendemain.midiEstDeplie()).toBe(true);

        await lendemain.basculerMidi();
        const surlendemain = await ouvrir();
        await surlendemain.relireLeRepliDeMidi();
        expect(surlendemain.midiEstDeplie()).toBe(false);
    });

    it('garde le geste fait pendant la relecture', async () => {
        const midi = await ouvrir();
        const relecture = midi.relireLeRepliDeMidi();
        const geste = midi.basculerMidi();
        await Promise.all([relecture, geste]);
        expect(midi.midiEstDeplie()).toBe(true);
    });

    it('reste replie, et se deplie quand meme, si le disque refuse', async () => {
        disque.panne = true;
        const midi = await ouvrir();
        await midi.relireLeRepliDeMidi();
        expect(midi.midiEstDeplie()).toBe(false);
        await midi.basculerMidi();
        expect(midi.midiEstDeplie()).toBe(true);
    });
});
