/** La fin d'un passage de synchronisation : ce qui quitte l'agenda, et ce qui y reste faute d'avoir pu le lire. */

import { describe, expect, it } from 'vitest';

import { purgeDuPassage } from './purge';

const PRECEDENTE = { 'cours-1': 'a', 'annonce:9': 'b', 'examen:4TIN305EX@x': 'c', 'cours-2': 'd' };

describe('purgeDuPassage', () => {
    it('retire ce que le passage n a pas reecrit, comme avant les epreuves', () => {
        expect(purgeDuPassage(PRECEDENTE, new Set(['a']))).toEqual({ aSupprimer: ['b', 'c', 'd'], gardees: {} });
    });

    it('garde les epreuves deja posees quand le trousseau a refuse de les lire', () => {
        const purge = purgeDuPassage(PRECEDENTE, new Set(['a']), (cle) => cle.startsWith('examen:'));

        expect(purge.aSupprimer).toEqual(['b', 'd']);
        expect(purge.gardees).toEqual({ 'examen:4TIN305EX@x': 'c' });
    });

    it('ne garde pas deux fois ce qui a ete reecrit', () => {
        expect(purgeDuPassage(PRECEDENTE, new Set(['a', 'b', 'c', 'd']), () => true)).toEqual({ aSupprimer: [], gardees: {} });
    });
});
