/** Le retrait d'evenements de l'agenda : un evenement disparu ne bloque plus le reste, un vrai refus se rend. */

import { describe, expect, it } from 'vitest';

import { retirerLesEvenements } from './retrait';

/** Un agenda du telephone, reduit a ce que le retrait touche : ce qui existe, et ce qui refuse. */
function agenda(existants: string[], refusants: string[] = []) {
    const presents = new Set(existants);
    return {
        presents,
        supprimer: async (id: string) => {
            // Comme Android : zero ligne supprimee rejette, comme un refus du fournisseur.
            if (!presents.has(id)) throw new Error(`Event with id '${id}' could not be deleted`);
            if (refusants.includes(id)) throw new Error(`refus du fournisseur pour ${id}`);
            presents.delete(id);
        },
        existe: async (id: string) => presents.has(id),
    };
}

describe('retirerLesEvenements', () => {
    it('retire tout ce qui existe', async () => {
        const a = agenda(['1', '2', '3']);
        expect(await retirerLesEvenements(['1', '2', '3'], a.supprimer, a.existe)).toEqual({ retires: 3, refuses: [] });
        expect(a.presents.size).toBe(0);
    });

    it('tolere les evenements disparus avec leur calendrier : le cas du telephone bloque depuis septembre', async () => {
        const a = agenda([]);
        expect(await retirerLesEvenements(['1639', '1640', '1641'], a.supprimer, a.existe)).toEqual({ retires: 3, refuses: [] });
    });

    it('un evenement disparu au milieu n empeche pas de retirer les autres', async () => {
        const a = agenda(['1', '3']);
        expect(await retirerLesEvenements(['1', '2', '3'], a.supprimer, a.existe)).toEqual({ retires: 3, refuses: [] });
        expect(a.presents.size).toBe(0);
    });

    it('rend un vrai refus, avec sa raison, sans arreter les autres suppressions', async () => {
        const a = agenda(['1', '2', '3'], ['2']);
        const bilan = await retirerLesEvenements(['1', '2', '3'], a.supprimer, a.existe);

        expect(bilan).toEqual({ retires: 2, refuses: ['2'], raison: 'refus du fournisseur pour 2' });
        expect([...a.presents]).toEqual(['2']);
    });

    it('ne fait rien sur une liste vide', async () => {
        const a = agenda([]);
        expect(await retirerLesEvenements([], a.supprimer, a.existe)).toEqual({ retires: 0, refuses: [] });
    });
});
