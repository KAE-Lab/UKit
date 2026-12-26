/**
 * `alarmes-exactes` — les rappels de cours sonnent a l'heure sur Android.
 *
 * Sans permission d'alarme exacte, expo-notifications confie l'heure au systeme, qui s'accorde jusqu'a
 * une heure de tolerance : un rappel « dans 15 minutes » pouvait sonner apres le debut du cours (mesure
 * au banc le 2026-12-26, `adb shell dumpsys alarm`). Declarees, les permissions suffisent : le module
 * regarde `canScheduleExactAlarms()` et passe de lui-meme a l'alarme exacte.
 *
 * Deux permissions, une par generation d'Android, et aucune ne demande de geste a l'etudiant :
 *
 *   - `USE_EXACT_ALARM`, depuis Android 13, accordee a l'installation. Google Play la reserve aux
 *     reveils et aux agendas qui notifient leurs evenements, ce qu'est UKit ; elle se declare dans la
 *     Play Console (docs/plateforme.md) ;
 *   - `SCHEDULE_EXACT_ALARM`, bornee a Android 12, ou elle est accordee d'office. Au-dela, il faudrait
 *     l'activer a la main dans les reglages du telephone.
 */

const { withAndroidManifest } = require('expo/config-plugins');

const PERMISSIONS = [
    { 'android:name': 'android.permission.USE_EXACT_ALARM' },
    { 'android:name': 'android.permission.SCHEDULE_EXACT_ALARM', 'android:maxSdkVersion': '32' },
];

/** Pose les deux permissions, en remplacant une declaration qui n'aurait pas la borne. */
function permettreLesAlarmesExactes(manifeste) {
    const racine = manifeste.manifest;
    const noms = PERMISSIONS.map((permission) => permission['android:name']);
    const autres = (racine['uses-permission'] ?? []).filter((p) => !noms.includes(p.$?.['android:name']));
    racine['uses-permission'] = [...autres, ...PERMISSIONS.map((permission) => ({ $: { ...permission } }))];
    return manifeste;
}

module.exports = function alarmesExactes(config) {
    return withAndroidManifest(config, (mod) => {
        mod.modResults = permettreLesAlarmesExactes(mod.modResults);
        return mod;
    });
};

module.exports.permettreLesAlarmesExactes = permettreLesAlarmesExactes;
