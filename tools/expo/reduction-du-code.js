/**
 * `reduction-du-code` — les trois reglages de R8 qu'`expo-build-properties` ne sait pas poser. Les deux
 * premiers font passer la regle de Google Play (25 % au moins de code retire, optimise et renomme,
 * developer.android.com/google/play/vitals/code-optimization), le dernier garde les rappels.
 *
 * **L'optimisation.** Le gabarit d'Expo 57 emploie `proguard-android.txt`, qui contient
 * `-dontoptimize` : R8 retire et renomme, mais n'optimise rien, et ce score-la reste a zero.
 * `proguard-android-optimize.txt` est le meilleur des deux fichiers livres par Android, et le seul qui
 * reste a partir d'AGP 9.
 *
 * **Les scores.** Google les lit dans le `r8.json` du bundle, et ignore celui des versions d'AGP dont
 * les statistiques debordent, 8.12.0 comprise, celle de React Native 0.86. 8.12.3 est le correctif de
 * la meme serie. Gradle retient la plus haute des versions demandees : l'ecrire ici suffit, sans
 * toucher a React Native.
 *
 * **Les rappels programmes.** expo-notifications les range en objets Java serialises, que Java ne relit
 * que si la classe a garde son identifiant, calcule sur ses methodes et leur visibilite. Par defaut R8
 * rend publiques les methodes `protected`, meme d'une classe sous `-keep` : l'identifiant change, et
 * les rappels poses avant la mise a jour se perdent jusqu'a la prochaine ouverture. Cette propriete lui
 * fait respecter les classes gardees. Elle n'est pas documentee : a chaque montee d'AGP, refaire l'essai
 * d'un rappel a travers la mise a jour (docs/plateforme.md, « R8 »).
 *
 * A la montee de SDK : si React Native apporte AGP 8.12.3 ou plus, la version sort d'ici.
 */

const { withAppBuildGradle, withGradleProperties, withProjectBuildGradle } = require('expo/config-plugins');

const MARQUE = 'reduction-du-code';
const VERSION_AGP = '8.12.3';

const AGP_SANS_VERSION = "classpath('com.android.tools.build:gradle')";
const AGP_CORRIGE = `classpath('com.android.tools.build:gradle:${VERSION_AGP}')`;
const REGLES_SANS_OPTIMISATION = 'getDefaultProguardFile("proguard-android.txt")';
const REGLES_AVEC_OPTIMISATION = 'getDefaultProguardFile("proguard-android-optimize.txt")';
const VISIBILITE_FORCEE = 'systemProp.com.android.tools.r8.accessmodification.forcePackagePrivateAndProtected';

/** Remplace une ligne du gabarit ; un gabarit qui a change ne livre pas un binaire sans le reglage, en silence. */
function remplacer(source, avant, apres) {
    if (source.includes(apres)) return source;
    if (!source.includes(avant)) {
        throw new Error(`[${MARQUE}] ${avant} introuvable : le gabarit d'Expo a change, le plugin est a reprendre.`);
    }
    return source.replace(avant, apres);
}

const corrigerAgp = (source) => remplacer(source, AGP_SANS_VERSION, AGP_CORRIGE);
const activerOptimisation = (source) => remplacer(source, REGLES_SANS_OPTIMISATION, REGLES_AVEC_OPTIMISATION);

/** Les proprietes Gradle, avec celle qui laisse aux classes gardees la visibilite de leurs methodes. */
const garderLesVisibilites = (proprietes) => [
    ...proprietes.filter((propriete) => propriete.key !== VISIBILITE_FORCEE),
    { type: 'property', key: VISIBILITE_FORCEE, value: 'false' },
];

module.exports = function reductionDuCode(config) {
    const avecAgp = withProjectBuildGradle(config, (mod) => {
        mod.modResults.contents = corrigerAgp(mod.modResults.contents);
        return mod;
    });
    const avecRegles = withAppBuildGradle(avecAgp, (mod) => {
        mod.modResults.contents = activerOptimisation(mod.modResults.contents);
        return mod;
    });
    return withGradleProperties(avecRegles, (mod) => {
        mod.modResults = garderLesVisibilites(mod.modResults);
        return mod;
    });
};

module.exports.corrigerAgp = corrigerAgp;
module.exports.activerOptimisation = activerOptimisation;
module.exports.garderLesVisibilites = garderLesVisibilites;
