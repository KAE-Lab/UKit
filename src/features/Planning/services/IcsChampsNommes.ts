/**
 * Les descriptions **a champs nommes** de PRONOTE Campus, lues par leur cle.
 *
 * Sorti d'IcsMapping.ts, qui garde la projection d'ADE et l'assemblage : ce module ne connait ni
 * `ical.js` ni le contrat de l'emploi du temps, il recoit les lignes deja decoupees. Mesures sur les
 * exports d'abonnement de l'IUT de Bordeaux (2026-11-10) et de Bordeaux Montaigne (2026-11-11) ; ses
 * cas sont dans IcsChampsNommes.test.ts, qui les joue par la projection entiere.
 *
 * Voir docs/features/planning.md.
 */

import type { NatureDeLigne } from './PlanningAssembly';

/**
 * Une ligne de description **a champ nomme** : `Matière : R5.03 Animation de réunion`.
 *
 * C'est la forme de PRONOTE Campus, mesuree le 2026-11-10 sur l'export d'abonnement de l'IUT de
 * Bordeaux : chaque ligne porte sa cle — `Matière`, `Type`, `Salle` ou `Salles`, `Enseignant` ou
 * `Enseignants`, `Mémo` —, la ou ADE sert des valeurs nues dans un ordre a deviner. Le `SUMMARY`, lui,
 * empile tout (« Matiere - Type - Enseignants - Memo ») : c'est le defaut « intitules d'un iCalendar
 * colle » du registre, constate chez Bordeaux Montaigne, meme produit.
 *
 * La cle va jusqu'a soixante caracteres et la valeur peut manquer : l'export de Bordeaux Montaigne
 * (2026-11-11) ecrit ses annulations en cle seule, `Rattrapage (Annulation du ven. 09/10/2026 10h00) :`,
 * et une seule de ces lignes faisait retomber tout le cours sur l'intitule empile, enseignant en titre.
 */
const CHAMP_NOMME = /^([^:]{2,60}?)\s+:(?:\s+(.*))?$/;

/** Les champs que la projection interprete : le titre, la pastille, la salle, les enseignants. */
const INTERPRETES: readonly string[] = ['Matière', 'Type', 'Salle', 'Salles', 'Enseignant', 'Enseignants'];

/** Les champs qu'une description nommee porte, lus par leur cle et non par leur rang. */
export interface ChampsNommes {
    readonly matiere: string;
    readonly type: string;
    /** La cle telle que la source l'ecrit (`Salle`, `Salles`) et sa valeur. */
    readonly salle: { readonly cle: string; readonly valeur: string } | null;
    readonly enseignants: readonly string[];
    /** Le reste, cle comprise : on l'affiche sans savoir l'interpreter (`Mémo : DS R5.real.09`). */
    readonly autres: readonly string[];
}

/** Une valeur de PRONOTE sans ses doubles espaces : `203  BUT3B` s'affiche `203 BUT3B`. */
function resserrer(valeur: string): string {
    return valeur.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Une valeur nommee telle qu'elle s'affiche : resserree, sans le tiret qui l'ouvre, et, si c'est une
 * liste de codes, chaque code une seule fois.
 *
 * Mesure sur l'export de Bordeaux Montaigne (2026-11-11) : un CM ecrit son groupe `CM01` autant de fois
 * qu'il y a de groupes de TD reunis — trente-neuf —, et une note de deplacement commence par un tiret
 * (`Cours deplace :  - Rattrapage le jeu. 07/01/2027`). Le dedoublonnage ne vaut que pour une liste de
 * jetons sans espace : un memo `Coef 1,5` n'est pas une liste, et `-2 points` garde son signe (relecture
 * du lot). L'ordre des elements est garde.
 */
function valeurNommee(valeur: string): string {
    const propre = resserrer(valeur).replace(/^-\s+/, '');
    const elements = propre.split(',').map((element) => element.trim());
    const listeDeCodes = elements.length > 1 && elements.every((element) => element !== '' && !/\s/.test(element));
    return listeDeCodes ? [...new Set(elements)].join(', ') : propre;
}

/** Le champ ou PRONOTE range ce que l'enseignant a ecrit de la seance, et sa valeur quand il n'a rien ecrit. */
const CONTENU = 'Contenu pédagogique de cette séance';
const CONTENU_VIDE = 'Sans titre';

interface Champ {
    readonly cle: string;
    /** Une valeur par ligne : la source revient a la ligne dans un memo comme dans un contenu. */
    readonly valeurs: string[];
}

/** Les lignes qu'un champ non interprete affiche : la cle devant la premiere valeur, les suivantes telles quelles. */
function lignesDuChamp({ cle, valeurs }: Champ): string[] {
    const ecrites = valeurs.map(valeurNommee).filter((valeur) => valeur !== '' && !(cle === CONTENU && valeur === CONTENU_VIDE));
    if (cle === CONTENU) return ecrites.map((valeur, rang) => (rang === 0 ? `Contenu : ${valeur}` : valeur));
    // Une cle sans valeur se dit seule : `Rattrapage (Annulation du …)` porte tout son sens dans la
    // cle, et un deux-points final s'y lisait comme une valeur oubliee.
    return ecrites.length === 0 ? [cle] : ecrites.map((valeur, rang) => (rang === 0 ? `${cle} : ${valeur}` : valeur));
}

/**
 * Les champs d'une description nommee, ou `null` si elle n'en est pas une.
 *
 * La premiere ligne doit avoir une cle, et la matiere doit etre la : une description ADE dont une ligne
 * contiendrait un deux-points par hasard ne bascule pas. Hors de cette forme, rien ne change — la
 * projection d'ADE est celle que Bordeaux INP joue depuis 6-I.
 *
 * **Une ligne sans cle continue le champ qui la precede.** Toutes devaient en avoir une jusqu'au
 * 2026-12-23 ; PRONOTE ecrit le contenu d'une seance a la ligne sous sa cle, et le cours entier
 * retombait alors sur l'intitule empile, enseignant en titre (« … - TD_2h - Mme MARTIN »).
 */
export function champsNommes(lignesDecoupees: readonly string[]): ChampsNommes | null {
    const champs: Champ[] = [];
    for (const ligne of lignesDecoupees) {
        if (ligne === '') continue;
        const morceaux = CHAMP_NOMME.exec(ligne);
        if (morceaux !== null) {
            const valeur = (morceaux[2] ?? '').trim();
            champs.push({ cle: morceaux[1].trim(), valeurs: valeur === '' ? [] : [valeur] });
            continue;
        }
        if (champs.length === 0) return null;
        champs[champs.length - 1].valeurs.push(ligne);
    }

    const valeur = (...cles: string[]): string => champs.find(({ cle }) => cles.includes(cle))?.valeurs[0] ?? '';
    const matiere = valeur('Matière');
    if (matiere === '') return null;

    const salle = champs.find(({ cle }) => cle === 'Salle' || cle === 'Salles');
    const valeurDeSalle = valeurNommee(salle?.valeurs[0] ?? '');
    return {
        matiere,
        type: valeur('Type'),
        // Une salle nommee mais vide ne fait pas de ligne : « Salle » seul poserait une epingle sur rien.
        salle: salle === undefined || valeurDeSalle === '' ? null : { cle: salle.cle, valeur: valeurDeSalle },
        enseignants: [...new Set(valeur('Enseignant', 'Enseignants').split(',').map(resserrer))].filter((nom) => nom !== ''),
        autres: champs.flatMap((champ) => (INTERPRETES.includes(champ.cle) ? champ.valeurs.slice(1).map(resserrer) : lignesDuChamp(champ))),
    };
}

/**
 * Le type d'une description nommee, sans sa duree : `TD_2h` → `TD`, `Cours_2h` → `Cours`.
 *
 * La pastille et le compte des seances parlent d'un **type** ; la duree se lit deja sur le creneau, et
 * `TD_2h` et `TD_4h` sont le meme enseignement.
 */
export function typeNomme(type: string): string {
    return type.split('_')[0].trim();
}

/** Les types qui sont une epreuve : `DS_2h` a l'IUT. */
const TYPE_DEPREUVE = /^(?:DST?|Examen|Partiel)$/i;

/**
 * Un memo qui s'ouvre par le mot : « ÉVALUATION », « DST Examen CC », « Examen- Rattrapage ». En tete
 * seulement, un memo pouvant parler d'une epreuve sans en etre une (« Correction du DST ») ; et jamais
 * « Évaluation des enseignements », un questionnaire, ni une epreuve qui n'a plus lieu la. Dans le doute
 * le creneau reste un cours, son memo sous les yeux : une epreuve annoncee a tort est pire.
 */
const MEMO_DEPREUVE = /^Mémo : (?:DST?|Examens?|Partiel|[ÉEée]valuation(?!\s+(?:d|par\s)))(?![\p{L}\d])/iu;
const EPREUVE_DEFAITE = /annul|report|d[ée]plac|supprim|pas d/i;

/**
 * Ce creneau est-il une epreuve ? La source le dit ou non, rien ne se devine : son type a l'IUT, son
 * memo a Bordeaux Montaigne, qui ne publie pas de type. Mesure du 2026-12-23 sur les deux exports :
 * neuf et six creneaux, tous de vraies epreuves, sur 521.
 */
export function estUneEpreuve(nommes: ChampsNommes | null): boolean {
    if (nommes === null) return false;
    return TYPE_DEPREUVE.test(typeNomme(nommes.type)) || nommes.autres.some((ligne) => MEMO_DEPREUVE.test(ligne) && !EPREUVE_DEFAITE.test(ligne));
}

/**
 * La ligne de salle d'une description nommee : la valeur, precedee du mot de la source quand elle ne
 * nomme pas deja un lieu.
 *
 * `203 BUT3B` ne dit pas qu'il s'agit d'une salle, et la fiche reconnait une salle a son contenu
 * (CourseAnnotations.ts) — sans referentiel de lieux, comme a l'IUT, elle aurait pris l'icone d'un
 * groupe. `Salle 203 BUT3B` se lit et se reconnait ; `Amphi 2` se suffit.
 *
 * Bordeaux Montaigne (2026-11-11) nomme aussi des « salles » qui n'en sont pas, `A distance_Synchrone`
 * et `Hors UBM` : elles se disent sans le mot, et le tiret bas de PRONOTE devient une espace.
 */
export function ligneDeSalle(salle: { readonly cle: string; readonly valeur: string }): string {
    const valeur = salle.valeur.replace(/_/g, ' ');
    return /salle|amphi|distance|\bhors\b/i.test(valeur) ? valeur : `${salle.cle} ${valeur}`;
}

/**
 * La nature de chaque ligne que la description nommee produit, indexee par son texte : la salle, les
 * enseignants, et le reste en information (`TD : GRP03`, `Fermeture des bâtiments`).
 *
 * Indexee par le texte et non par le rang, parce que les ecrans rangent les lignes par importance et
 * qu'une meme ligne servie deux fois ne s'affiche qu'une fois (CourseAnnotations). Une ligne qui
 * serait a la fois la salle et un champ garde la nature de la salle, ecrite en dernier.
 */
export function naturesDesLignes(ligneSalle: string, nommes: ChampsNommes): Record<string, NatureDeLigne> {
    const natures: Record<string, NatureDeLigne> = {};
    for (const autre of nommes.autres) natures[autre] = 'information';
    for (const enseignant of nommes.enseignants) natures[enseignant] = 'enseignant';
    if (ligneSalle !== '') natures[ligneSalle] = 'salle';
    return natures;
}
