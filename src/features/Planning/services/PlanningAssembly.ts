/**
 * Le contrat de l'emploi du temps, et l'assemblage commun aux deux sources.
 *
 * Ce module ne connait **aucune** source : il recoit des `PlanningEvent` deja projetes et les range
 * — une journee triee, une semaine en six jours, une annee a plat. Il existe parce que le jalon 6-I
 * a ajoute une seconde source d'emploi du temps (l'export iCalendar) et que ce rangement-la est
 * exactement le meme des deux cotes : six colonnes du lundi au samedi, `dayNumber`, `dayTimestamp`,
 * puis le tri par heure et par sujet. Le recopier aurait fait deux endroits a corriger, donc un jour
 * un seul des deux.
 *
 * Ce qui **n'est pas** ici, et volontairement : tout ce qui depend de la source. Le rejet des
 * evenements `Vacances` et le refiltrage sur la date exacte sont propres a Celcat — le premier parce
 * que ce serveur sert les vacances comme des cours, le second parce qu'il deborde d'un jour — et ils
 * s'appliquent **avant** l'assemblage, dans `PlanningApiMapping`. Les monter ici en ferait des regles
 * generales qu'elles ne sont pas.
 *
 * Comme `PlanningApiMapping`, il n'importe rien de plateforme : ni le socle Aetherius, ni
 * `Translator`. C'est ce qui le rend testable.
 *
 * Voir docs/features/planning.md et docs/phase-6/6-i-planning-universel.md.
 */

import moment from 'moment';
import 'moment/locale/fr';

import { upperCaseFirstLetter } from '../../../shared/utils/formatUtils';

// La locale suivait deja ce module avant la migration : `Translator` la reglera sur la langue
// choisie au chargement, celle-ci n'est que la valeur de depart.
moment.locale('fr');

/** Ce qu'un ecran manipule. Les noms ne bougent pas : changer de source ne renomme pas un contrat. */
export interface PlanningEvent {
    id: string;
    style: string;
    color: string;
    schedule: string;
    starttime: string;
    endtime: string;
    date: { start: string; end: string };
    subject: string;
    description: string;
    category: string;
    group: string;
    toFilter?: string | null;
    day?: string;
    dayNumber?: string;
    /**
     * Les batiments que la source **declare**, tels quels (`Batiment A28`).
     *
     * Celcat publie ce champ structure ; la fiche de cours s'en sert avant de tenter l'heuristique de
     * description, qui devine un code de salle dans du texte libre. C'est la difference entre lire une
     * donnee et l'inferer, et elle se voit : deux cours de la meme journee n'avaient pas de carte, l'un
     * parce que la vue semaine ne rendait aucune description, l'autre parce qu'une double espace dans
     * `modules` decalait le rang de la ligne de salle.
     *
     * Absent d'un evenement iCalendar, et absent des caches ecrits avant ce champ : les deux
     * retombent sur l'heuristique, qui n'a pas bouge.
     */
    sites?: string[];
    /**
     * Les intitules de matiere que la source **declare**, dans l'ordre (`4TIN602U Techn algorithmiques`).
     *
     * Un cours peut en porter plusieurs — le meme TP sous son code francais et son code anglais — et
     * le sujet n'en garde que le premier. Sans ce champ, la seconde UE etait perdue a la projection :
     * un filtre sur la premiere masquait le cours a qui suit la seconde, et la seconde n'etait meme
     * pas proposee dans les suggestions. Facultatif, comme `sites`, et pour les memes raisons.
     */
    modules?: string[];
    /**
     * `telephone` quand l'evenement vient d'un calendrier de l'appareil (jalon 6.1.x-D), absent
     * pour un cours. Les ecrans s'en servent pour ne pas deviner : pas de carte, pas d'UE, pas de
     * rappel, et l'ouverture dans l'agenda du systeme. Facultatif, comme `sites`.
     */
    source?: 'telephone';
    /** Une journee entiere n'a pas d'heures : elle se rend en bandeau, jamais dans un carrousel. */
    journeeEntiere?: boolean;
    /**
     * Le lieu d'un rendez-vous du telephone, tel que l'utilisateur l'a ecrit (6.2.x). Jamais pose par
     * une source de cours : leurs lieux sont des batiments, dans `sites` ou devines dans la
     * description. La fiche le lit sans le resoudre, et l'ouvre dans l'application de plans.
     */
    lieu?: string;
    /**
     * L'identifiant de l'evenement dans le calendrier du systeme, tel qu'`openEventInCalendarAsync`
     * l'attend. `id` est composite — les occurrences d'un evenement recurrent partagent le sien.
     */
    idTelephone?: string;
    /**
     * L'annonce d'ou vient un evenement du campus (phase 8, lot 5) : il s'affiche comme un calendrier du
     * telephone — `source` le dit —, sans s'ouvrir dans l'agenda du systeme ; la fiche le masque.
     */
    annonce?: string;
    /**
     * L'epreuve d'Apogee d'ou vient l'evenement (phase 8, lot 8) : comme un evenement du campus, elle
     * s'affiche avec `source: 'telephone'` — ni rappel, ni filtre d'UE, ni appui long —, et ce champ la
     * marque comme epreuve la ou il le faut : son badge, sa carte, la carte du jour, sa fiche.
     *
     * Sans `source`, c'est un cours que l'emploi du temps lui-meme annonce comme une epreuve (IUT,
     * Bordeaux Montaigne : IcsChampsNommes.ts). Il garde ses rappels, ses filtres et sa salle.
     */
    epreuve?: string;
    /** Le point que l'annonce publie, ou celui du batiment d'une epreuve : la fiche le montre sur sa carte, sans geocoder le lieu. */
    point?: { lat: number; lng: number };
    /**
     * Ce qu'est chaque ligne de `description` quand la source le **dit** (PRONOTE nomme ses champs),
     * pour que l'icone ne se devine plus au contenu : chez Bordeaux Montaigne, un motif d'annulation
     * prenait l'epingle d'une salle (2026-11-11). Absent pour Celcat, ADE et les anciens caches.
     */
    natures?: Readonly<Record<string, NatureDeLigne>>;
    /**
     * Ce que le cours etait avant un changement detecte entre deux lectures (lot 6 de la 6.4,
     * changements.ts), ecrit pour sa carte : « 10:00–12:00, A22 ». Pose a l'affichage, jamais par une
     * source ni dans un cache.
     */
    avant?: string;
}

/** La nature d'une ligne de description que la source a nommee ; `place`, celle d'une epreuve (lot 8). */
export type NatureDeLigne = 'salle' | 'enseignant' | 'information' | 'place';

export interface PlanningWeekDay {
    dayNumber: string;
    dayTimestamp: number;
    courses: PlanningEvent[];
}

/** Le groupe interroge : une chaine, ou la liste des favoris pour le planning agrege. */
export type CibleGroupe = string | string[];

/**
 * Le code d'unite d'enseignement en tete d'un sujet : un chiffre, puis des caracteres dont **au moins
 * une lettre**.
 *
 * La lettre obligatoire est une correction du jalon 6-I, et elle vient d'une mesure. La regle
 * d'origine, `[0-9][A-Z0-9]+`, acceptait un nombre nu — ce qui allait tant que la seule source etait
 * Celcat, dont les codes ressemblent a `4TIN602U`. Les titres d'ADE commencent souvent par une annee :
 * `2025-2026 - Les rencontres du Reseau d'Ecoute` devenait un cours d'UE `2026` intitule
 * `- Les rencontres du Reseau d'Ecoute`, tiret orphelin compris. Seize matieres d'un seul groupe
 * etaient dans ce cas, mesure le 2026-08-15.
 */
const MOTIF_CODE = '[0-9][A-Z0-9]*[A-Z][A-Z0-9]*';
const CODE_UE = new RegExp(`(${MOTIF_CODE}) (.+)`, 'im');
/** Le meme motif, seul : un sujet qui n'est **que** son code, sans intitule derriere. */
const CODE_UE_SEUL = new RegExp(`^${MOTIF_CODE}$`, 'i');

/**
 * Ce texte est-il un code d'UE nu ?
 *
 * Le motif est celui de `CODE_UE`, monte a partir de la meme chaine : deux expressions ecrites
 * separement finiraient par diverger, et c'est exactement le defaut que le jalon 6-I a paye
 * (`indexerUes` gardait la regle d'avant la correction).
 */
export function estUnCodeDUE(valeur: string): boolean {
    return CODE_UE_SEUL.test(valeur.trim());
}

/**
 * Separe un sujet entre son code d'UE et son intitule, ou rend `null` s'il n'en porte pas.
 *
 * Une seule definition, parce qu'il y en avait deux — ici et dans `CourseManager.computeCourseUE` —
 * et que la seconde a garde le defaut trois heures de plus que la premiere aurait pu.
 */
export function separerCodeUE(sujet: string): { code: string; reste: string } | null {
    const trouve = CODE_UE.exec(sujet);
    // `trim` : Celcat sert parfois deux espaces apres le code (`4TIN606U  Histoire…`), et le titre du
    // cours commencait alors par une espace a l'ecran (audit du lot 1, 2026-11-10). Le tiret : PRONOTE
    // chez Bordeaux Montaigne ecrit `3ABCU22 - Cartographie`, et le titre commencait par « - » (2026-11-11).
    return trouve !== null && trouve.length === 3 ? { code: trouve[1], reste: trouve[2].trim().replace(/^[-–]\s+/, '') } : null;
}

/** Une unite d'enseignement rencontree dans un planning : son code, et son intitule. */
export interface UeRencontree {
    readonly code: string;
    readonly nom: string;
}

/**
 * Les UE rencontrees dans une liste de sujets, **avec leur intitule**.
 *
 * L'intitule etait jete : l'indexation lisait `([0-9][A-Z0-9]+) (.+)` et ne gardait que le premier
 * groupe, si bien que les reglages n'affichaient qu'un code — `4TIN606U` — que personne ne sait
 * relier a un cours sans ouvrir son planning. Il est la, il suffisait de le garder.
 *
 * Deux corrections viennent avec ce deplacement, et aucune n'est cosmetique :
 *
 *   - **une seule expression pour tout le depot.** L'indexation gardait la regle d'**avant** le jalon
 *     6-I, celle qui acceptait un nombre nu : `2025-2026 - Les rencontres…` y devenait une UE `2026`.
 *     Le defaut avait ete corrige dans `separerCodeUE` et pas ici, ce qui est exactement le risque que
 *     l'unification supprime ;
 *   - **l'intitule est nettoye.** Celcat sert parfois deux espaces apres le code (mesure du jalon
 *     6-K sur `4TIN606U  Histoire…`), et un intitule qui commence par une espace se voit a l'ecran.
 *
 * Cumulatif : la liste connue entre et ressort enrichie. Un code deja connu **garde** son premier
 * intitule — deux sujets d'une meme UE peuvent differer, et changer le libelle d'un rendu a l'autre
 * ferait clignoter l'ecran des reglages sans raison.
 */
export function indexerUes(sujets: readonly string[], connues: readonly UeRencontree[] = []): UeRencontree[] {
    const index = new Map(connues.map((ue) => [ue.code, ue.nom]));

    for (const sujet of sujets) {
        if (typeof sujet !== 'string' || sujet === '' || sujet === 'N/C') continue;
        const separe = separerCodeUE(sujet);
        if (separe === null || index.has(separe.code)) continue;
        index.set(separe.code, separe.reste.trim());
    }

    return [...index.entries()]
        .map(([code, nom]) => ({ code, nom }))
        .sort((gauche, droite) => (gauche.code < droite.code ? -1 : gauche.code > droite.code ? 1 : 0));
}

/** Une semaine ISO : son numero, et l'annee **ISO** a laquelle il appartient. */
export interface SemaineIso {
    readonly week: number;
    readonly year: number;
}

/**
 * La semaine ISO d'une date, annee ISO comprise.
 *
 * `year()` et non `isoWeekYear()` etiquetait mal les jours de frontiere : le vendredi 1er janvier
 * 2027 est dans la semaine 53 de **2026**, et `{ 53, 2027 }` designait une semaine qui n'existe pas —
 * que `isoWeek(53)` faisait deborder sur janvier 2028 (audit du lot 1, 2026-11-10).
 */
export function semaineIsoDe(date: moment.MomentInput): SemaineIso {
    const jour = moment(date);
    return { week: jour.isoWeek(), year: jour.isoWeekYear() };
}

/**
 * Le lundi d'une semaine ISO, a minuit local.
 *
 * Depuis le 4 janvier, toujours dans la semaine 1 de son annee ISO, et non depuis l'heure courante :
 * `moment().year(a).isoWeek(s)` partait de la semaine du jour et pouvait deborder d'une annee.
 */
export function lundiDeSemaineIso(semaine: SemaineIso): moment.Moment {
    return moment([semaine.year, 0, 4]).isoWeek(semaine.week).isoWeekday(1).startOf('day');
}

/** Ce qu'il faut d'un cours pour en indexer les UE : son sujet, et les modules que la source declare. */
export interface CoursIndexable {
    subject?: string;
    modules?: string[];
}

/**
 * Les sujets ou lire les UE d'une liste de cours, a plat ou rangee par jours (`{ courses }`).
 *
 * Les modules d'abord : un cours a plusieurs UE n'en montre qu'une dans son sujet, et la seconde
 * n'etait jamais proposee comme filtre (2026-09-06). Sorti du manager pour que la modale des
 * propositions lise les UE de l'annee des favoris **sans** les verser dans la liste accumulee.
 */
export function sujetsDesCours(cours: ReadonlyArray<{ courses?: CoursIndexable[] } & CoursIndexable>): string[] {
    const sujets: string[] = [];
    for (const item of Array.isArray(cours) ? cours : []) {
        for (const course of item.courses ? item.courses : [item]) {
            if (Array.isArray(course?.modules)) sujets.push(...course.modules);
            if (typeof course?.subject === 'string') sujets.push(course.subject);
        }
    }
    return sujets;
}

/**
 * Le tri d'affichage : heure de debut, puis sujet alphabetique **apres retrait du code d'UE**.
 *
 * `4TIN301U Algorithmique` se trie donc sur `Algorithmique`, sans quoi l'ordre suivrait des codes que
 * personne ne lit. Un sujet sans code d'UE — ce que rend l'export iCalendar, qui porte le code dans
 * sa description et non dans son titre — se trie simplement sur lui-meme.
 */
export function trierCours(
    gauche: { subject: string; starttime: string },
    droite: { subject: string; starttime: string },
): number {
    let sujetGauche = gauche.subject.toUpperCase();
    let sujetDroite = droite.subject.toUpperCase();
    sujetGauche = separerCodeUE(sujetGauche)?.reste ?? sujetGauche;
    sujetDroite = separerCodeUE(sujetDroite)?.reste ?? sujetDroite;

    if (gauche.starttime > droite.starttime) return 1;
    if (gauche.starttime < droite.starttime) return -1;
    else if (sujetGauche > sujetDroite) return 1;
    else if (sujetGauche < sujetDroite) return -1;
    return 0;
}

/** Une journee : le tri, et rien d'autre. Le filtrage appartient a la source. */
export function assemblerJour(evenements: PlanningEvent[]): PlanningEvent[] {
    return [...evenements].sort(trierCours);
}

/**
 * Une semaine, decoupee en six jours du lundi au samedi.
 *
 * Le dimanche est ecarte : l'application n'affiche que six colonnes. `lundi` arrive du service parce
 * que le deduire d'un numero de semaine ISO demande l'heure courante et la locale — deux choses qu'un
 * Blueprint n'a pas.
 *
 * Le jour d'un evenement se lit sur `date.start` et non sur la donnee brute : c'est le meme instant,
 * et c'est ce qui rend cet assemblage independant de la source. Une date invalide — la fin nulle d'un
 * evenement de vacances — rend `NaN`, que la borne 1..6 ecarte comme elle le faisait deja.
 */
export function assemblerSemaine(evenements: PlanningEvent[], lundi: moment.Moment): PlanningWeekDay[] {
    const semaine: PlanningWeekDay[] = Array.from({ length: 6 }).map((_, index) => ({
        dayNumber: String(index + 1),
        dayTimestamp: lundi.clone().startOf('day').add(index, 'day').unix(),
        courses: [],
    }));

    for (const evenement of evenements) {
        const debut = moment(evenement.date.start ?? null);
        const jourIso = debut.isoWeekday();
        if (jourIso < 1 || jourIso > 6) continue;

        evenement.day = upperCaseFirstLetter(debut.format('dddd L'));
        evenement.dayNumber = String(jourIso);
        semaine[jourIso - 1].courses.push(evenement);
    }

    for (const jour of semaine) {
        jour.courses.sort(trierCours);
    }

    return semaine;
}

/** La plage annuelle de la synchronisation calendrier : la meme decoration, a plat, sans decoupage. */
export function assemblerAnnee(evenements: PlanningEvent[]): PlanningEvent[] {
    for (const evenement of evenements) {
        const debut = moment(evenement.date.start ?? null);
        evenement.day = upperCaseFirstLetter(debut.format('dddd L'));
        evenement.dayNumber = String(debut.isoWeekday());
    }
    return [...evenements].sort(trierCours);
}
