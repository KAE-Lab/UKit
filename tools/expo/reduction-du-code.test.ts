import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

interface Propriete { type: string; key?: string; value: string }

const { corrigerAgp, activerOptimisation, garderLesVisibilites } = require('./reduction-du-code.js') as {
    corrigerAgp: (source: string) => string;
    activerOptimisation: (source: string) => string;
    garderLesVisibilites: (proprietes: readonly Propriete[]) => Propriete[];
};

const RACINE = `  dependencies {
    classpath('com.android.tools.build:gradle')
    classpath('com.facebook.react:react-native-gradle-plugin')
  }
`;

const APPLICATION = `        release {
            minifyEnabled enableMinifyInReleaseBuilds
            proguardFiles getDefaultProguardFile("proguard-android.txt"), "proguard-rules.pro"
        }
`;

describe('reduction-du-code', () => {
    it('demande un AGP dont Google Play lit les statistiques', () => {
        const source = corrigerAgp(RACINE);
        expect(source).toContain("classpath('com.android.tools.build:gradle:8.12.3')");
        expect(source).toContain("classpath('com.facebook.react:react-native-gradle-plugin')");
    });

    it('prend les regles qui optimisent, et garde celles du projet', () => {
        expect(activerOptimisation(APPLICATION)).toContain(
            'proguardFiles getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro"',
        );
    });

    it('laisse aux classes gardees leurs visibilites, dont depend la relecture des rappels', () => {
        const avant: Propriete[] = [{ type: 'property', key: 'hermesEnabled', value: 'true' }];
        expect(garderLesVisibilites(avant)).toEqual([
            ...avant,
            {
                type: 'property',
                key: 'systemProp.com.android.tools.r8.accessmodification.forcePackagePrivateAndProtected',
                value: 'false',
            },
        ]);
    });

    it('ne s\'applique qu\'une fois', () => {
        const racine = corrigerAgp(RACINE);
        const application = activerOptimisation(APPLICATION);
        expect(corrigerAgp(racine)).toBe(racine);
        expect(activerOptimisation(application)).toBe(application);
        const proprietes = garderLesVisibilites([]);
        expect(garderLesVisibilites(proprietes)).toEqual(proprietes);
    });

    it('refuse un gabarit qu\'il ne reconnait pas plutot que de livrer sans le reglage', () => {
        expect(() => corrigerAgp('buildscript {}')).toThrow(/introuvable/);
        expect(() => activerOptimisation('android {}')).toThrow(/introuvable/);
    });
});
