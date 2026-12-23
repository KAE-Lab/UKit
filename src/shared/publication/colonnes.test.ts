/**
 * Chaque colonne que l'application declare lire (types.ts) est rendue par la fonction `publication` de
 * la base. Oubliee dans la fonction, une colonne n'arrive jamais et rien n'echoue : une ligne publiee
 * remplace l'entree du socle, donc la valeur disparait. Arrive deux fois, avant ce test.
 *
 *     npm test
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, test } from 'vitest';

import { SECTIONS, type NomDeSection } from './etat';

const MIGRATIONS = 'supabase/migrations';

const TYPE_DE_SECTION: Partial<Record<NomDeSection, string>> = {
    batiments: 'BatimentRow',
    visuels: 'VisuelRow',
    etablissements: 'EtablissementRow',
    salutations: 'SalutationRow',
    testeurs: 'TesteurRow',
    service_messages: 'ServiceMessageRow',
    annonces: 'AnnonceRow',
};

/** Declarees dans le type, jamais lues par l'application : la politique de lecture en a deja decide. */
const NON_LUES: Partial<Record<NomDeSection, readonly string[]>> = { annonces: ['publiee_le', 'creee_le', 'statut'] };

function definition(sql: string): string | null {
    return sql.match(/create or replace function public\.publication\([\s\S]*?\n\$\$;/)?.[0] ?? null;
}

/** La derniere migration qui definit la fonction : c'est elle qui est en production. */
function definitionEnVigueur(): string {
    const definitions = readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()
        .map((f) => definition(readFileSync(join(MIGRATIONS, f), 'utf8')))
        .filter((d): d is string => d !== null);
    return definitions[definitions.length - 1];
}

function colonnesRendues(nom: NomDeSection): string[] {
    const bloc = definitionEnVigueur().match(new RegExp(`select ([a-z_,\\s]+?)\\s+from public\\.${nom}\\)`));
    return (bloc?.[1] ?? '').split(',').map((colonne) => colonne.trim());
}

function colonnesDuType(type: string): string[] {
    const corps = readFileSync('src/shared/supabase/types.ts', 'utf8').match(new RegExp(`export interface ${type} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
    return [...corps.matchAll(/^ {4}readonly (\w+):/gm)].map((trouve) => trouve[1]);
}

describe('la fonction publication', () => {
    test.each(Object.entries(TYPE_DE_SECTION) as [NomDeSection, string][])('%s rend toutes les colonnes de %s', (nom, type) => {
        const attendues = colonnesDuType(type).filter((colonne) => NON_LUES[nom]?.includes(colonne) !== true);
        expect(attendues.length).toBeGreaterThan(0);
        expect(colonnesRendues(nom).sort()).toEqual(attendues.sort());
    });

    test('rend exactement les sections que l’application connait', () => {
        const rendues = [...definitionEnVigueur().matchAll(/select '([a-z_]+)', \(select jsonb_agg/g)].map((trouve) => trouve[1]);
        expect(rendues.sort()).toEqual([...SECTIONS].sort());
    });

    test('est la meme dans la vue lisible', () => {
        expect(definition(readFileSync('supabase/fonctions.sql', 'utf8'))).toBe(definitionEnVigueur());
    });
});
