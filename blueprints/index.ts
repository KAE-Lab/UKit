/**
 * Le socle embarque : ce que l'application sait jouer sans avoir jamais contacte le reseau.
 *
 * Le registre resout chaque Blueprint entre cette table et la surcouche publiee sur Supabase. Le
 * socle n'est jamais optionnel : une application doit fonctionner au premier lancement, hors ligne,
 * et un manifeste distant ne fait que le mettre a jour.
 *
 * La `version` decide de tout : le distant ne gagne que s'il est **strictement** superieur. Elle
 * s'incremente donc dans `versions.json` a chaque fois qu'un fichier change, sans quoi la correction
 * embarquee et la correction publiee ne pourraient plus etre departagees.
 *
 * Voir docs/blueprints.md et docs/phase-6/6-c-livraison.md.
 */

import type { BundledBlueprint } from '@aetherius/react-native';

import campusAnnonces from './ukit-campus-annonces.blueprint.json';
import campusBibliothequeAffluence from './ukit-campus-bibliotheque-affluence.blueprint.json';
import campusBibliothequeHoraires from './ukit-campus-bibliotheque-horaires.blueprint.json';
import campusBibliotheques from './ukit-campus-bibliotheques.blueprint.json';
import campusRestaurantMenu from './ukit-campus-restaurant-menu.blueprint.json';
import campusRestaurants from './ukit-campus-restaurants.blueprint.json';
import celcatAnnee from './ukit-celcat-annee.blueprint.json';
import celcatGroupes from './ukit-celcat-groupes.blueprint.json';
import celcatJour from './ukit-celcat-jour.blueprint.json';
import celcatOccupation from './ukit-celcat-occupation.blueprint.json';
import celcatSalles from './ukit-celcat-salles.blueprint.json';
import celcatSemaine from './ukit-celcat-semaine.blueprint.json';
import edtAbonnement from './ukit-edt-abonnement.blueprint.json';
import portailBordeauxDossier from './ukit-portail-bordeaux-dossier.blueprint.json';
import portailBordeauxDocuments from './ukit-portail-bordeaux-documents.blueprint.json';
import portailBordeauxExamens from './portails/ukit-portail-bordeaux-examens.blueprint.json';
import portailBordeauxMessagerie from './ukit-portail-bordeaux-messagerie.blueprint.json';
import portailBordeauxMoodle from './ukit-portail-bordeaux-moodle.blueprint.json';
import portailBordeauxInpDocuments from './portails/ukit-portail-bordeaux-inp-documents.blueprint.json';
import portailBordeauxInpDossier from './portails/ukit-portail-bordeaux-inp-dossier.blueprint.json';
import portailBordeauxInpEdt from './portails/ukit-portail-bordeaux-inp-edt.blueprint.json';
import portailBordeauxInpEdtAnnee from './portails/ukit-portail-bordeaux-inp-edt-annee.blueprint.json';
import portailBordeauxInpMessagerie from './portails/ukit-portail-bordeaux-inp-messagerie.blueprint.json';
import portailBordeauxIutEdtLien from './portails/ukit-portail-bordeaux-iut-edt-lien.blueprint.json';
import portailBordeauxMontaigneDocuments from './portails/ukit-portail-bordeaux-montaigne-documents.blueprint.json';
import portailBordeauxMontaigneDossier from './portails/ukit-portail-bordeaux-montaigne-dossier.blueprint.json';
import portailBordeauxMontaigneEdtLien from './portails/ukit-portail-bordeaux-montaigne-edt-lien.blueprint.json';
import portailBordeauxMontaigneMessagerie from './portails/ukit-portail-bordeaux-montaigne-messagerie.blueprint.json';
import portailBordeauxMontaigneMoodle from './portails/ukit-portail-bordeaux-montaigne-moodle.blueprint.json';
import portailDeconnexion from './ukit-portail-deconnexion.blueprint.json';
import portailVerification from './ukit-portail-verification.blueprint.json';
import versions from './versions.json';

/**
 * Une entree du socle : `{ version, document }`.
 *
 * Le type vient du paquet, et l'import est volontairement `import type` — il disparait a la
 * compilation, donc ce fichier reste lisible par Node sans tirer React Native (le harnais de parite
 * en depend).
 */
export type { BundledBlueprint };

/** Les noms, en un seul endroit : c'est par eux qu'un service demande un Blueprint au registre. */
export const BLUEPRINT = {
    CAMPUS_ANNONCES: 'ukit.campus.annonces',
    CAMPUS_RESTAURANTS: 'ukit.campus.restaurants',
    CAMPUS_RESTAURANT_MENU: 'ukit.campus.restaurant-menu',
    CAMPUS_BIBLIOTHEQUES: 'ukit.campus.bibliotheques',
    CAMPUS_BIBLIOTHEQUE_AFFLUENCE: 'ukit.campus.bibliotheque-affluence',
    CAMPUS_BIBLIOTHEQUE_HORAIRES: 'ukit.campus.bibliotheque-horaires',
    CELCAT_GROUPES: 'ukit.celcat.groupes',
    CELCAT_SALLES: 'ukit.celcat.salles',
    CELCAT_JOUR: 'ukit.celcat.jour',
    CELCAT_SEMAINE: 'ukit.celcat.semaine',
    CELCAT_ANNEE: 'ukit.celcat.annee',
    CELCAT_OCCUPATION: 'ukit.celcat.occupation',
    // Le repli universel du jalon 6-J. Il n'est **pas** sous `ukit.portail.` et c'est deliberé : il
    // n'appartient a aucun etablissement, il joue le lien que l'etudiant a colle, quel qu'il soit.
    EDT_ABONNEMENT: 'ukit.edt.abonnement',
    PORTAIL_BORDEAUX_DOSSIER: 'ukit.portail.bordeaux.dossier',
    PORTAIL_BORDEAUX_MESSAGERIE: 'ukit.portail.bordeaux.messagerie',
    // Le premier widget qui n'est pas la messagerie. Embarque parce que Bordeaux **est** au
    // socle : la regle du depot est que le binaire n'embarque un etablissement que s'il embarque
    // aussi ses Blueprints.
    PORTAIL_BORDEAUX_MOODLE: 'ukit.portail.bordeaux.moodle',
    PORTAIL_BORDEAUX_EXAMENS: 'ukit.portail.bordeaux.examens',
    // Bordeaux INP est arrive **sans release** (jalon 6-G) — ses fichiers ne vivaient que dans le
    // manifeste, et c'etait la preuve que le mecanisme tient. Depuis la 6.1, le socle embarque
    // toutes les lignes publiees a la date de la release, et la regle ci-dessus impose d'embarquer
    // aussi de quoi les jouer. Les fichiers restent dans `portails/`, ranges par etablissement ;
    // embarque ou non se lit ici, et un test de livraison exige que tout Blueprint nomme par le
    // socle du catalogue soit dans cette table.
    PORTAIL_BORDEAUX_INP_DOSSIER: 'ukit.portail.bordeaux-inp.dossier',
    PORTAIL_BORDEAUX_INP_MESSAGERIE: 'ukit.portail.bordeaux-inp.messagerie',
    PORTAIL_BORDEAUX_INP_DOCUMENTS: 'ukit.portail.bordeaux-inp.documents',
    PORTAIL_BORDEAUX_INP_EDT: 'ukit.portail.bordeaux-inp.edt',
    PORTAIL_BORDEAUX_INP_EDT_ANNEE: 'ukit.portail.bordeaux-inp.edt.annee',
    // L'IUT de Bordeaux partage le portail de l'universite (il nomme `ukit.portail.bordeaux.*`) ; ce
    // fichier est le seul qui lui soit propre : il lit l'adresse d'abonnement dans son PRONOTE, pour
    // que l'etudiant n'ait rien a coller (edt.abonnement.blueprint_lien, docs/campus/bordeaux-iut.md).
    // Embarque des la release qui embarque la ligne, par la regle du depot.
    PORTAIL_BORDEAUX_IUT_EDT_LIEN: 'ukit.portail.bordeaux-iut.edt.lien',
    // L'Universite Bordeaux Montaigne : un etablissement entier, ecrit de zero (docs/campus/bordeaux-
    // montaigne.md). Son CAS est un Apereo au theme de l'INP : la verification et la deconnexion
    // generiques le servent, et ces cinq fichiers portent le reste. Embarques des la release qui
    // embarque la ligne, par la regle du depot.
    PORTAIL_BORDEAUX_MONTAIGNE_DOSSIER: 'ukit.portail.bordeaux-montaigne.dossier',
    PORTAIL_BORDEAUX_MONTAIGNE_MESSAGERIE: 'ukit.portail.bordeaux-montaigne.messagerie',
    PORTAIL_BORDEAUX_MONTAIGNE_MOODLE: 'ukit.portail.bordeaux-montaigne.moodle',
    PORTAIL_BORDEAUX_MONTAIGNE_DOCUMENTS: 'ukit.portail.bordeaux-montaigne.documents',
    PORTAIL_BORDEAUX_MONTAIGNE_EDT_LIEN: 'ukit.portail.bordeaux-montaigne.edt.lien',
    // Le premier Blueprint du depot qui rapporte un FICHIER et non une donnee. Embarque pour la meme
    // raison que les autres : Bordeaux est l'etablissement du socle, et le binaire n'embarque un
    // etablissement que s'il embarque de quoi le jouer.
    PORTAIL_BORDEAUX_DOCUMENTS: 'ukit.portail.bordeaux.documents',
    // Generique et embarque, malgre son prefixe : `/logout` est le chemin d'Apereo CAS, le meme
    // produit chez les deux etablissements, et la racine arrive en entree depuis le catalogue. Il
    // ferme la session que `session.persist` garde ouverte — sans lui, se deconnecter effacerait le
    // trousseau en laissant un navigateur authentifie.
    PORTAIL_DECONNEXION: 'ukit.portail.deconnexion',
    // Generique et embarque, comme la deconnexion : il ne lit rien, il **prouve** un couple
    // d'identifiants aupres du CAS par `renew=true`. Voir sa description.
    PORTAIL_VERIFICATION: 'ukit.portail.verification',
} as const;

export type BlueprintName = (typeof BLUEPRINT)[keyof typeof BLUEPRINT];

/**
 * La table livree avec le binaire.
 *
 * Les fichiers viennent du jalon 3-G d'Aetherius, joues contre les vraies sources et verifies sur un
 * telephone. Chaque jalon de migration les decoupe selon les appels que l'application joue
 * reellement, et corrige ce que le branchement revele — voir blueprints/README.md. Le jalon 6-D a
 * ainsi remplace le fichier de reference `ukit.campus.affluence`, qui tenait la carte **et**
 * l'affluence, par les deux Blueprints que deux ecrans demandent a deux moments. Le jalon 6-E a fait
 * de meme avec `ukit.celcat.semaine`, qui portait la liste des groupes en plus de la semaine : il est
 * desormais reduit a son seul appel, et cinq freres portent les cinq autres. Le jalon 6-F a renomme
 * `ukit.scolarite.sso` en `ukit.scolarite.dossier` — `sso` nommait un mecanisme, `dossier` nomme
 * l'appel — et les deux fichiers de scolarite ont gagne la garde qui distingue un mot de passe
 * refuse d'une page qui n'arrive pas. Le jalon 6-G les a renommes une derniere fois,
 * `ukit.portail.bordeaux.*` : le prefixe n'est pas cosmetique, c'est **lui** que le registre autorise
 * a s'etendre, et c'est donc lui qui definit ce qu'un manifeste peut ajouter. Un second etablissement
 * arrive sous le meme prefixe, sans entrer dans cette table — c'est tout l'interet — puis la
 * release suivante l'y range, pour qu'une installation neuve le joue sans avoir jamais recu de
 * manifeste (6.1-A).
 *
 * Les versions vivent dans `versions.json` et non ici : le script de publication est un module Node
 * qui ne sait pas lire un fichier TypeScript, et une version que le publieur recopierait a la main
 * serait fausse un jour sur deux. Un manque dans ce fichier est une erreur de compilation, pas une
 * surprise a l'execution.
 */
export const BUNDLED: Readonly<Record<BlueprintName, BundledBlueprint>> = {
    [BLUEPRINT.CAMPUS_ANNONCES]: {
        version: versions[BLUEPRINT.CAMPUS_ANNONCES].version,
        document: campusAnnonces,
    },
    [BLUEPRINT.CAMPUS_RESTAURANTS]: {
        version: versions[BLUEPRINT.CAMPUS_RESTAURANTS].version,
        document: campusRestaurants,
    },
    [BLUEPRINT.CAMPUS_RESTAURANT_MENU]: {
        version: versions[BLUEPRINT.CAMPUS_RESTAURANT_MENU].version,
        document: campusRestaurantMenu,
    },
    [BLUEPRINT.CAMPUS_BIBLIOTHEQUES]: {
        version: versions[BLUEPRINT.CAMPUS_BIBLIOTHEQUES].version,
        document: campusBibliotheques,
    },
    [BLUEPRINT.CAMPUS_BIBLIOTHEQUE_AFFLUENCE]: {
        version: versions[BLUEPRINT.CAMPUS_BIBLIOTHEQUE_AFFLUENCE].version,
        document: campusBibliothequeAffluence,
    },
    [BLUEPRINT.CAMPUS_BIBLIOTHEQUE_HORAIRES]: {
        version: versions[BLUEPRINT.CAMPUS_BIBLIOTHEQUE_HORAIRES].version,
        document: campusBibliothequeHoraires,
    },
    [BLUEPRINT.CELCAT_GROUPES]: {
        version: versions[BLUEPRINT.CELCAT_GROUPES].version,
        document: celcatGroupes,
    },
    [BLUEPRINT.CELCAT_SALLES]: {
        version: versions[BLUEPRINT.CELCAT_SALLES].version,
        document: celcatSalles,
    },
    [BLUEPRINT.CELCAT_JOUR]: {
        version: versions[BLUEPRINT.CELCAT_JOUR].version,
        document: celcatJour,
    },
    [BLUEPRINT.CELCAT_SEMAINE]: {
        version: versions[BLUEPRINT.CELCAT_SEMAINE].version,
        document: celcatSemaine,
    },
    [BLUEPRINT.CELCAT_ANNEE]: {
        version: versions[BLUEPRINT.CELCAT_ANNEE].version,
        document: celcatAnnee,
    },
    [BLUEPRINT.CELCAT_OCCUPATION]: {
        version: versions[BLUEPRINT.CELCAT_OCCUPATION].version,
        document: celcatOccupation,
    },
    [BLUEPRINT.EDT_ABONNEMENT]: {
        version: versions[BLUEPRINT.EDT_ABONNEMENT].version,
        document: edtAbonnement,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_DOSSIER]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_DOSSIER].version,
        document: portailBordeauxDossier,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MESSAGERIE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MESSAGERIE].version,
        document: portailBordeauxMessagerie,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_DOCUMENTS]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_DOCUMENTS].version,
        document: portailBordeauxDocuments,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MOODLE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MOODLE].version,
        document: portailBordeauxMoodle,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_EXAMENS]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_EXAMENS].version,
        document: portailBordeauxExamens,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_INP_DOSSIER]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_INP_DOSSIER].version,
        document: portailBordeauxInpDossier,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_INP_MESSAGERIE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_INP_MESSAGERIE].version,
        document: portailBordeauxInpMessagerie,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_INP_DOCUMENTS]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_INP_DOCUMENTS].version,
        document: portailBordeauxInpDocuments,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_INP_EDT]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_INP_EDT].version,
        document: portailBordeauxInpEdt,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_INP_EDT_ANNEE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_INP_EDT_ANNEE].version,
        document: portailBordeauxInpEdtAnnee,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_IUT_EDT_LIEN]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_IUT_EDT_LIEN].version,
        document: portailBordeauxIutEdtLien,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_DOSSIER]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_DOSSIER].version,
        document: portailBordeauxMontaigneDossier,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_MESSAGERIE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_MESSAGERIE].version,
        document: portailBordeauxMontaigneMessagerie,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_MOODLE]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_MOODLE].version,
        document: portailBordeauxMontaigneMoodle,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_DOCUMENTS]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_DOCUMENTS].version,
        document: portailBordeauxMontaigneDocuments,
    },
    [BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_EDT_LIEN]: {
        version: versions[BLUEPRINT.PORTAIL_BORDEAUX_MONTAIGNE_EDT_LIEN].version,
        document: portailBordeauxMontaigneEdtLien,
    },
    [BLUEPRINT.PORTAIL_DECONNEXION]: {
        version: versions[BLUEPRINT.PORTAIL_DECONNEXION].version,
        document: portailDeconnexion,
    },
    [BLUEPRINT.PORTAIL_VERIFICATION]: {
        version: versions[BLUEPRINT.PORTAIL_VERIFICATION].version,
        document: portailVerification,
    },
};

/**
 * Le prefixe sous lequel un manifeste distant a le droit d'**ajouter** un Blueprint absent du
 * binaire — la seule garde levee, en opt-in, pour rendre le multi-etablissement possible.
 *
 * Il reste volontairement etroit : ouvrir `ukit.` rendrait toutes les sources de l'application
 * remplacables a distance, ce qui est precisement ce que la garde d'origine evite.
 * Voir docs/phase-6/6-g-etablissements.md.
 */
export const REMOTE_NAME_PREFIX = 'ukit.portail.';

/**
 * Un nom que le manifeste a le droit d'ajouter : la garde du registre, exprimee au compilateur.
 *
 * Les noms de portail viennent du **catalogue**, donc de la base : ils ne peuvent pas figurer dans
 * `BLUEPRINT`, qui n'enumere que ce que le binaire embarque. Ce type litteral les laisse passer sans
 * ouvrir la porte a n'importe quelle chaine — un nom hors prefixe ne compile pas, et l'erreur arrive
 * a l'ecriture plutot qu'au rafraichissement, la ou elle serait silencieuse.
 */
export type PortailBlueprintName = `${typeof REMOTE_NAME_PREFIX}${string}`;

/**
 * Les secrets que l'application sait fournir, et donc les seuls qu'un Blueprint — embarque ou
 * publie — a le droit de declarer. Sans cette borne, un fichier distant compromis pourrait reclamer
 * le trousseau et l'exfiltrer par une simple requete.
 *
 * Ils sont **neutres vis-a-vis de l'etablissement** depuis le jalon 6-G : `bordeaux_user` aurait
 * oblige chaque nouveau portail a declarer un nom que l'application ne connait pas, donc a passer
 * par une release — exactement ce que ce jalon supprime. Les cles du trousseau, elles, n'ont pas
 * bouge : personne n'est deconnecte (shared/aetherius/secrets.ts).
 *
 * C'est **aussi** le perimetre ouvert aux noms ajoutes a distance (`allowNew.secrets`), et le fait
 * que les deux valeurs coincident est une decision, pas une economie : un portail publie ne peut
 * reclamer que ce qu'un portail embarque reclame deja, c'est-a-dire les identifiants universitaires
 * de l'utilisateur, et rien d'autre.
 */
export const ALLOWED_SECRETS = ['portail_user', 'portail_pass'] as const;
