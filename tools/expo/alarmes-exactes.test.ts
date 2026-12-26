import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
type Permission = { $: Record<string, string> };
type Manifeste = { manifest: { 'uses-permission'?: Permission[] } };
const { permettreLesAlarmesExactes } = require('./alarmes-exactes.js') as {
    permettreLesAlarmesExactes: (manifeste: Manifeste) => Manifeste;
};

const EXACTES = [
    { $: { 'android:name': 'android.permission.USE_EXACT_ALARM' } },
    { $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' } },
];

describe('alarmes-exactes', () => {
    it('declare les deux permissions, la seconde bornee a Android 12', () => {
        expect(permettreLesAlarmesExactes({ manifest: {} }).manifest['uses-permission']).toEqual(EXACTES);
    });

    it('garde les autres permissions et remplace une declaration sans borne', () => {
        const agenda = { $: { 'android:name': 'android.permission.READ_CALENDAR' } };
        const manifeste = permettreLesAlarmesExactes({
            manifest: { 'uses-permission': [agenda, { $: { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM' } }] },
        });
        expect(manifeste.manifest['uses-permission']).toEqual([agenda, ...EXACTES]);
    });

    it('ne s\'applique qu\'une fois', () => {
        const une = permettreLesAlarmesExactes({ manifest: {} });
        expect(permettreLesAlarmesExactes(structuredClone(une))).toEqual(une);
    });
});
