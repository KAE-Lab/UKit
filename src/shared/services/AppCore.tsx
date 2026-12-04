import React from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar/legacy';
import moment from 'moment';
import NetInfo from '@react-native-community/netinfo';

import { ErrorAlert } from '../ui/Alerts';
import { langueDuSysteme } from '../i18n/langueDuSysteme';
// Les modules purs, et non les portes d'entree `../locations` et `../etablissements` : celles-ci
// tirent AsyncStorage et la base, que ce fichier — charge avant le premier rendu — n'a aucune raison
// de mettre sur son chemin.
import {
    ETABLISSEMENT_DEFAUT,
    getCodeEtablissementActif,
    setCodeEtablissementActif,
} from '../etablissements/catalogue';
// `purge` et non la porte d'entree pour la meme raison : elle ne connait que le magasin local et le
// trousseau, la ou `../etablissements` tirerait le client de la base.
import { purgerDonneesCampusNationales, purgerDonneesEtablissement, purgerTrousseau } from '../etablissements/purge';
// Le module des vus seul, et non la porte d'entree des messages : elle tire le client de la base.
import { oublierVus } from '../messages/vus';
// Le reglage seul, et non l'index de la mesure : l'index importe ce fichier (7-D).
import { reinitialiserLaMesure } from '../mesure/reglage';
import { restaurerReglages } from './reglagesParEtablissement';
import { oublierSiDisparue, preparerCibleDeSynchro, retirerEvenementsSynchronises, synchroniserVers } from './CalendarSyncHelpers';
import { lireTentative, type OrigineSynchro, type TentativeSynchro } from './calendrier/tentative';
import { CALENDRIER_UKIT, type CauseEchecSynchro } from './calendrier/cible';
import { NetworkMockService } from './NetworkMockService';
import { estMasque, poserLesUE, preparerPourAffichage, type CoursAvecUE } from '../../features/Planning/services/filtresUe';
import type { ThemeKey } from '../theme/Theme';

// ── CONTEXTE & DEVICE ─────────────────────────────────
/**
 * Ce que tout ecran peut lire sans le demander a personne.
 *
 * `etablissement` y figure depuis le jalon 6-G, et pour une raison mesuree sur appareil : les ecrans
 * deja montes ne se redessinent pas tout seuls quand le catalogue change sous eux. La section des
 * salles libres restait masquee apres un retour a un etablissement qui en a, parce que le tableau de
 * bord n'avait aucune raison de rendre a nouveau. Porter le code ici suffit — tout consommateur du
 * contexte se redessine, et c'est deja par la que passent le theme et les groupes favoris.
 */
export const AppContext = React.createContext<{
    /** Toujours present : la valeur par defaut ci-dessous ne sert qu'a un rendu hors provider. */
    themeName: ThemeKey;
    favoriteGroups?: string[];
    filters?: string[];
    etablissement?: string;
    /**
     * Un compteur de revisions du **catalogue**, distinct du code selectionne.
     *
     * Les deux changent pour des raisons differentes : le code change quand l'utilisateur bascule, la
     * revision quand la base publie autre chose — un etablissement ajoute, ou retire. Sans elle, un
     * ecran deja monte ne voyait un retrait qu'au premier geste qui provoquait un rendu par ailleurs.
     */
    catalogue?: number;
}>({ themeName: 'light' });
export const AppContextProvider = AppContext.Provider;

/** La langue du telephone, lue par `getConstants()` sous la nouvelle architecture (langueDuSysteme.ts). */
export const languageFromDevice = langueDuSysteme;

export async function isConnected(): Promise<boolean | null> {
    // L'interrupteur du menu de developpement gagne : couper le reseau de l'application sans couper
    // celui de l'appareil est le seul moyen de verifier un chemin hors ligne sans perdre Metro
    // (docs/qualite.md). Il vaut `false` en dehors de toute verification manuelle.
    if (NetworkMockService.isOffline()) return false;

    const netInfo = await NetInfo.fetch();
    return netInfo.isConnected;
}

// ── UTILITAIRES DIVERS ───────────────────────────────────
export function treatTitle(str: string | string[]): string {
    if (Array.isArray(str)) {
        return 'Mon Planning';
    }
    str = str.replace(/_/g, ' ');
    if (str.length > 18) {
        return str.charAt(18) === ' ' ? `${str.substr(0, 18)}…` : `${str.substr(0, 18)} …`;
    }
    return str;
}

export function upperCaseFirstLetter(string: string): string {
    return string.charAt(0).toUpperCase() + string.slice(1);
}

export function isArraysEquals(a: unknown[], b: unknown[]): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

// La reconnaissance de salle a demenage dans `shared/locations/salles.ts` au jalon 6-I : la decoupe
// et le motif etaient des constantes bordelaises, ils sont devenus une donnee d'etablissement. Les
// deux fonctions restent exportees d'ici pour ne casser aucun appelant.
export { getLocations, getLocationsInText, lieuxDesSites, lieuxDuCours, ligneDeSalle } from '../locations/salles';

// ── GESTION DES COURS ───────────────────────────────
// La regle vit dans `features/Planning/services/filtresUe.ts`, pur donc jouable sous Node : un cours
// a plusieurs codes d'UE n'est masque que si toutes le sont (signalement du 2026-09-06). Ce fichier
// ne fait que la porter sous les noms que les ecrans connaissent.
export type { CoursAvecUE };

export const CourseManager = {
    /** Pose `UE` et `ues` sur le cours, en place. Idempotent. */
    computeCourseUE: poserLesUE,
    filterCourse: (isFavorite: boolean, course: CoursAvecUE, filtersList: unknown): boolean => {
        if (!isFavorite || !Array.isArray(filtersList)) return true;
        return !estMasque(course, filtersList);
    },
    /** Ce qu'un ecran affiche d'une liste de cours : les UE posees, puis le filtre des favoris. */
    preparerPourAffichage,
};

// ── GESTIONNAIRE DE PARAMÈTRES ────────────────────
// La tache de fond ne vit plus ici : `entretien.ts` la definit, l'arme sur l'evenement
// `calendarSyncEnabled` et la joue. Ce module ne sait que synchroniser, et dire ce qu'il en est.

/** La cle de la derniere tentative de synchronisation, a cote de `previousSyncTime`. */
const CLE_TENTATIVE = 'calendarSyncAttempt';

class SettingsManagerService {
    _calendar: string | number;
    _calendars: Calendar.Calendar[];
    _firstload: boolean;
    /** Un document de reglages existait-il au demarrage ? Distinct de « le parcours est termine ». */
    _reglagesEnregistres = false;
    /** L'ecriture des reglages est fermee jusqu'a la fin de `loadSettings` : voir `saveSettings`. */
    _chargementTermine = false;
    _theme: ThemeKey;
    _favoriteGroups: string[];
    _language: string;
    _filters: string[];
    _subscribers: Record<string, Function[]>;
    _calendarSyncEnabled: boolean;
    _isSynchronizingCalendar: boolean;
    _lastSyncDate: moment.Moment | null;
    /**
     * La derniere tentative, reussie ou non, **persistee** : un echec de la tache de fond, application
     * fermee, doit se voir a la relance. Effacee par l'interrupteur, dans les deux sens, parce que
     * c'est le geste qui remet la capacite a zero du point de vue de l'utilisateur (6.1.x-B).
     */
    _derniereTentative: TentativeSynchro | null;
    _courseNotificationsEnabled: boolean;
    _courseNotificationDelay: number;
    /** Le code d'etablissement **tel que ce module le connait** : ce qui a ete charge ou choisi. */
    _etablissement: string;
    /**
     * Les groupes favoris et les filtres d'UE, **cloisonnes par etablissement**.
     *
     * `_favoriteGroups` et `_filters` restent la vue de l'etablissement actif : tout le reste de
     * l'application les lit sans savoir qu'il en existe d'autres. Ces deux tables sont la memoire.
     */
    _favorisParEtablissement: Record<string, string[]>;
    _filtresParEtablissement: Record<string, string[]>;
    /** Les calendriers du telephone affiches dans le Planning (6.1.x-D) : des identifiants systeme, opt-in. */
    _calendriersAffiches: string[];
    /** Les messages de service en notification push (6.1.x-E) : actif par defaut, l'interrupteur retire le jeton. */
    _messagesEnNotification: boolean;
    /**
     * La cible enregistree avait disparu du telephone et le chargement l'a ramenee a « UKit »
     * (`reparerCibleDisparue`) : l'ecran le dit, jusqu'au prochain choix.
     */
    _cibleRemplacee = false;
    _groupName?: string;

    constructor() {
        this._calendar = -1;
        this._calendars = [];
        this._firstload = true;
        this._theme = 'light';
        this._favoriteGroups = [];
        this._language = 'fr';
        this._filters = [];
        this._subscribers = {};
        this._calendarSyncEnabled = false;
        this._isSynchronizingCalendar = false;
        this._lastSyncDate = null;
        this._derniereTentative = null;
        this._courseNotificationsEnabled = true;
        this._courseNotificationDelay = 15;
        this._etablissement = ETABLISSEMENT_DEFAUT;
        this._favorisParEtablissement = {};
        this._filtresParEtablissement = {};
        this._calendriersAffiches = [];
        this._messagesEnNotification = true;
    }

    on = (event: string, callback: Function) => {
        if (!this._subscribers[event]) this._subscribers[event] = [];
        this._subscribers[event].push(callback);
    };

    unsubscribe = (event: string, callback: Function) => {
        const abonnes = this._subscribers[event];
        if (!abonnes?.length) return;
        // Un `index` indefini passait la garde `!== -1`, et `splice(undefined, 1)` retirait l'abonne 0.
        const index = abonnes.indexOf(callback);
        if (index !== -1) abonnes.splice(index, 1);
    };

    notify = (event: string, ...args: unknown[]) => {
        this.saveSettings();
        if (!this._subscribers[event] || !args) return;
        this._subscribers[event].filter((e) => e !== null).forEach((fn) => fn(...args));
    };

    /** Des reglages ont-ils deja ete ecrits ? Le parcours d'accueil s'en sert pour ne pas ecraser un choix. */
    aDesReglagesEnregistres = (): boolean => this._reglagesEnregistres;

    getTheme = (): ThemeKey => this._theme;
    /**
     * Le theme choisi s'impose aussi au NATIF. Les alertes, le clavier, les selecteurs de date et les
     * feuilles du systeme suivent l'apparence de l'appareil, pas la palette de l'application : avec
     * `userInterfaceStyle: automatic` (app.config.ts) ils suivraient le telephone, et un telephone
     * sombre sous une application claire melangeait les deux (constate sous Expo Go le 2026-09-06).
     * `Appearance.setColorScheme` aligne l'apparence du systeme sur le choix de l'utilisateur.
     */
    setTheme = (newTheme: ThemeKey) => {
        this._theme = newTheme;
        Appearance.setColorScheme(newTheme);
        this.notify('theme', this._theme);
    };
    switchTheme = () => { this.setTheme(this._theme === 'light' ? 'dark' : 'light'); };
    getAutomaticTheme = () => Appearance.getColorScheme() === 'dark' ? 'dark' : 'light';

    isFirstLoad = () => this._firstload;
    setFirstLoad = (newState: boolean) => { this._firstload = newState; this.notify('firstload', this._firstload); };

    isSynchronizingCalendar = () => this._isSynchronizingCalendar;
    getFavoriteGroups = () => this._favoriteGroups;
    addFavoriteGroup = (newGroup: string) => {
        if (!newGroup || this._favoriteGroups.includes(newGroup)) return;
        this._favoriteGroups = [...this._favoriteGroups, newGroup];
        this.notify('favoriteGroups', this._favoriteGroups);
    };
    removeFavoriteGroup = (groupToRemove: string) => {
        if (!groupToRemove) return;
        this._favoriteGroups = this._favoriteGroups.filter((g) => g !== groupToRemove);
        this.notify('favoriteGroups', this._favoriteGroups);
    };
    
    getLanguage = () => this._language;
    setLanguage = (newLang: string) => { this._language = newLang; this.notify('language', this._language); };

    /**
     * L'etablissement selectionne.
     *
     * Le code est persiste ici, avec les autres reglages ; l'etablissement **resolu** vit dans
     * `shared/etablissements`, qui sait le lire dans le catalogue publie ou dans le socle embarque.
     * Les deux ne se confondent pas : un code peut survivre a l'etablissement qu'il designait.
     *
     * La purge de ce qui appartenait a l'etablissement quitte est faite par `changerEtablissement`
     * **avant** cet appel : ce setter ne fait que poser et notifier (docs/features/settings.md).
     */
    getEtablissement = (): string => getCodeEtablissementActif();
    setEtablissement = (code: string) => {
        setCodeEtablissementActif(code);
        const resolu = getCodeEtablissementActif();

        // Changer d'universite efface aussi les reglages qui lui appartenaient. La purge est ici, et
        // pas au point d'appel, parce qu'il y en a **deux** — l'accueil et les reglages — et qu'un
        // oubli dans l'un des deux est exactement ce qui a produit le defaut.
        //
        // La comparaison porte sur `_etablissement`, le code que **ce module** connait, et pas sur
        // celui du catalogue : `changerEtablissement` a deja pose ce dernier quand on arrive ici, donc
        // le lire rendrait la comparaison toujours fausse. C'est la bonne semantique de toute facon —
        // la question est « la selection de l'utilisateur a-t-elle change ? », et c'est ce module qui
        // la tient. `loadSettings` **restaure** ce champ sans purger : rouvrir l'application n'est pas
        // changer d'avis.
        if (this._etablissement !== resolu) {
            this.basculerReglagesEtablissement(resolu);
        }

        this.notify('etablissement', resolu);
    };

    /**
     * Les reglages qui appartiennent a **l'etablissement**, et qui n'ont aucun sens sous un autre.
     *
     * Les groupes favoris et les filtres d'UE nomment des groupes et des unites d'enseignement d'une
     * universite donnee. `purgerDonneesEtablissement` efface le magasin local et le trousseau, mais
     * ces deux-la vivent dans le document de reglages, que ce module est seul a tenir — d'ou cette
     * methode plutot qu'une ligne de plus dans `purge.ts`, qui ne doit pas dependre d'`AppCore`.
     *
     * **Le defaut qu'elle repare a ete trouve sur appareil au jalon 6-I**, et il est de la meme
     * famille que celui du jalon 6-G : la reinitialisation les effacait, le changement
     * d'etablissement non. Il etait invisible tant que le second etablissement n'avait pas d'emploi du
     * temps — les favoris bordelais ne rencontraient jamais rien. Des que Bordeaux INP en a eu un,
     * arriver sur l'onglet Planning affichait « ce groupe n'existe plus » pour un groupe qui existe
     * parfaitement, a l'universite qu'on vient de quitter.
     */
    /**
     * Change d'etablissement : range les reglages de celui qu'on quitte, ressort ceux qu'on retrouve.
     *
     * La premiere version **effacait** les groupes favoris et les filtres d'UE, et c'etait deja un
     * progres — avant elle, ils survivaient a la bascule et le planning agrege butait sur des groupes
     * d'une autre universite. Mais effacer repond a la mauvaise question : la regle de la phase est que
     * les donnees de deux facs ne se **melangent** pas, pas qu'il faille les oublier. Des favoris
     * cloisonnes ne melangent rien — a tout instant, seuls ceux de l'etablissement actif sont en jeu —
     * et ils evitent de tout reselectionner a chaque aller-retour.
     *
     * Ce qui **reste purge**, et pourquoi :
     *
     *   - le **cache de planning**, dont les cles portent des noms de groupe qui peuvent se ressembler
     *     d'une fac a l'autre. Le garder ferait courir un risque de collision pour economiser quelques
     *     secondes de rechargement ;
     *   - la **session universitaire**, qui est un identifiant et n'a rien a faire ailleurs ;
     *   - les **cours ecrits dans l'agenda systeme**, qui sont ceux de l'universite quittee.
     */
    basculerReglagesEtablissement = (nouveau: string) => {
        this._favorisParEtablissement[this._etablissement] = [...this._favoriteGroups];
        this._filtresParEtablissement[this._etablissement] = [...this._filters];

        this._etablissement = nouveau;
        this._favoriteGroups = [...(this._favorisParEtablissement[nouveau] ?? [])];
        this._filters = [...(this._filtresParEtablissement[nouveau] ?? [])];

        this.notify('favoriteGroups', this._favoriteGroups);
        this.notify('filter', this._filters);

        // L'agenda systeme porte les cours de l'universite quittee, et il faut le reecrire meme si des
        // favoris reviennent : ce ne sont pas les memes cours. Le retrait est asynchrone, ne retarde
        // pas la bascule, et ne leve jamais.
        void this.purgeCalendarEvents();
    };

    /**
     * La reinitialisation, elle, oublie **tous** les etablissements.
     *
     * C'est la difference avec une bascule : ici on ne va nulle part, on efface. Ne rien garder est le
     * seul comportement qui rende le parcours d'accueil honnete.
     */
    purgerReglagesEtablissement = () => {
        this._favorisParEtablissement = {};
        this._filtresParEtablissement = {};
        this._favoriteGroups = [];
        this.notify('favoriteGroups', this._favoriteGroups);
        this.resetFilter();
        void this.purgeCalendarEvents();
    };


    getLastSyncDate = () => this._lastSyncDate;
    getLastSyncFailed = () => this._derniereTentative !== null && !this._derniereTentative.ok;
    getDerniereTentativeSynchro = () => this._derniereTentative;

    /**
     * Ecrit la tentative — ou l'efface — puis previent : l'ecran des reglages ne lisait l'echec qu'au
     * rendu provoque par un autre evenement, et un geste qui l'effacait sans synchroniser n'aurait
     * rien repeint.
     */
    enregistrerTentativeSynchro = (tentative: TentativeSynchro | null) => {
        this._derniereTentative = tentative;
        if (tentative === null) void AsyncStorage.removeItem(CLE_TENTATIVE);
        else void AsyncStorage.setItem(CLE_TENTATIVE, JSON.stringify(tentative));
        this.notify('synchroCalendrier', tentative);
    };

    /** Un refus avant lecture : rien n'a ete ecrit, la cause dit quoi changer (cible.ts). */
    refuserSynchro = (origine: OrigineSynchro, cause: CauseEchecSynchro): false => {
        console.warn(`[calendrier] cible ${String(this._calendar)} refusee : ${cause}`);
        this.enregistrerTentativeSynchro({ at: Date.now(), ok: false, origine, raison: `cible : ${cause}`, cause });
        return false;
    };

    /** L'echec s'efface ; une reussite reste, elle date la derniere synchronisation. */
    effacerEchecSynchro = () => {
        if (this._derniereTentative !== null && !this._derniereTentative.ok) this.enregistrerTentativeSynchro(null);
    };
    getSyncCalendar = () => this._calendar;
    getCibleRemplacee = () => this._cibleRemplacee;
    /**
     * Le choix d'une cible **s'enregistre toujours**, quoi qu'il advienne du retrait de l'ancienne.
     *
     * Le retrait des anciens evenements est attendu avant de prevenir : l'entretien synchronise des
     * que la cible change (6.1.x-B), et une synchronisation partie pendant le retrait aurait lu une
     * table `previousSyncData` en train d'etre effacee. Mais le retrait rejetait sur un seul evenement
     * disparu, et la cible n'etait alors ni changee ni enregistree : l'ecran montrait le nouveau
     * choix, le service gardait l'ancien, et chaque synchronisation echouait sur un calendrier mort
     * (Pixel 6a, bloque de septembre a decembre 2026, reproduit au banc le 2026-12-04). Le retrait
     * tolere desormais les disparus, et la cible change dans un `finally`.
     *
     * Rend le bilan du retrait : un vrai refus — des cours restes dans l'ancien calendrier — est dit
     * par l'ecran. Le retrait ne leve pas (CalendarSyncHelpers) ; le `finally` tient quand meme.
     */
    setSyncCalendar = (newCalendar: string | number) => {
        // Apres le passage en cours, qui reecrirait sinon la table de l'ancienne cible une fois le
        // retrait fait, et apres le changement precedent : deux choix rapproches se suivent, le dernier
        // gagne. Le passage suivant attend la fin du changement (`syncCalendar`).
        const changement = Promise.all([this._synchroEnCours, this._changementDeCible]).then(() => this.deleteAllPreviousCalendarEntries(this._calendar))
            .finally(() => {
                this._calendar = newCalendar;
                this._cibleRemplacee = false;
                this.notify('calendar', this._calendar);
            });
        this._changementDeCible = changement.catch(() => null);
        return changement;
    };

    private _changementDeCible: Promise<unknown> = Promise.resolve();

    /** Le retrait vit dans CalendarSyncHelpers ; la date, elle, est un etat de ce module. */
    deleteAllPreviousCalendarEntries = async (calendar: string | number) => {
        if (calendar === -1) return null;
        const bilan = await retirerEvenementsSynchronises(calendar);
        this._lastSyncDate = null;
        return bilan;
    };

    /**
     * Une cible enregistree qui designe un calendrier disparu du telephone est ramenee a « UKit », au
     * chargement, sans geste.
     *
     * C'est ce qui debloque les telephones restes bloques par l'ancien `setSyncCalendar` : leur cible
     * morte etait enregistree, et chaque passage echouait sur `calendrier-introuvable` jusqu'a un choix
     * que l'ecran ne savait plus faire aboutir. Les evenements sont partis avec leur calendrier : la
     * table s'oublie sans rien supprimer, et la date et l'echec, qui parlaient de lui, s'effacent. La
     * synchronisation suivante recree « UKit » ; l'entretien la joue sans attendre l'echeance
     * (`entretien.ts`). Sur la liste lue avec la permission seulement : sans elle, rien ne prouve rien.
     */
    reparerCibleDisparue = async () => {
        if (!(await oublierSiDisparue(this._calendar, this._calendars))) return;
        this._calendar = CALENDRIER_UKIT;
        this._cibleRemplacee = true;
        this._lastSyncDate = null;
        // Enregistre aussi la cible : `notify` ecrit les reglages. Personne n'ecoute encore `calendar`.
        this.enregistrerTentativeSynchro(null);
    };

    getCalendriersAffiches = (): string[] => this._calendriersAffiches;
    /** Une bascule d'etablissement ne les touche pas : ce sont des calendriers du telephone, pas d'une universite. */
    setCalendriersAffiches = (identifiants: string[]) => {
        this._calendriersAffiches = [...identifiants];
        this.notify('calendriersAffiches', this._calendriersAffiches);
    };

    /**
     * Rend `false` si la synchronisation a **echoue** — l'ecran des reglages en fait un toast. Une
     * synchronisation sans cible ni favori n'echoue pas : elle n'a rien a ecrire — et elle efface un
     * echec anterieur, qui ne peut plus rien decrire.
     *
     * `origine` dit qui l'a demandee ; la tentative la garde pour le menu de developpement.
     */
    syncCalendar = (origine: OrigineSynchro = 'manuel'): Promise<boolean> => {
        // Un passage a la fois : deux passages paralleles lisent la meme table `previousSyncData` et
        // ecrivent chacun tous les cours — l'agenda les recevait en double, et la purge ne retirait
        // ensuite qu'un exemplaire. Vu au banc le 2026-11-10 (deux entretiens apres un rechargement
        // a chaud) ; l'entretien les coalesce deja, mais le service ne s'en protegeait pas lui-meme.
        if (this._synchroEnCours !== null) return this._synchroEnCours;
        this._synchroEnCours = this._changementDeCible.then(() => this.jouerSynchro(origine)).finally(() => { this._synchroEnCours = null; });
        return this._synchroEnCours;
    };

    private _synchroEnCours: Promise<boolean> | null = null;

    private jouerSynchro = async (origine: OrigineSynchro): Promise<boolean> => {
        if (this._calendar === -1 || this._favoriteGroups.length === 0) {
            this.effacerEchecSynchro();
            return true;
        }

        this._isSynchronizingCalendar = true;
        this.notify('isSynchronizingCalendar', true);

        /*
         * Tout le corps est sous `try/finally` : les ecritures dans le calendrier systeme peuvent
         * jeter (permission retiree, cible morte), et une exception laissait le drapeau leve — le
         * bouton tournait indefiniment, sans issue. La tentative persistee porte l'issue vers la pastille
         * d'etat des reglages : un echec silencieux etait indiscernable d'un bouton casse.
         */
        try {
        const cible = await preparerCibleDeSynchro(this._calendar);
        if (cible.kind === 'refus') return this.refuserSynchro(origine, cible.cause);
        this._calendars = cible.calendriers;
        // UKit garde sa valeur symbolique : resolu en identifiant, il visait pour toujours un
        // calendrier que l'utilisateur pouvait avoir supprime, au lieu de se recreer.
        if (cible.ukit) this._calendar = CALENDRIER_UKIT;

        // L'emploi du temps lu puis ecrit, dans CalendarSyncHelpers comme les autres pieces sans etat.
        const issue = await synchroniserVers(cible, this._favoriteGroups, this._filters, origine);
        if (issue.ecrit) this._lastSyncDate = moment();
        this.enregistrerTentativeSynchro(issue.tentative);
        return issue.tentative.ok;
        } catch (erreur) {
            const raison = erreur instanceof Error ? erreur.message : String(erreur);
            console.warn(`[calendrier] synchronisation interrompue : ${raison}`);
            this.enregistrerTentativeSynchro({ at: Date.now(), ok: false, origine, raison, cause: 'ecriture' });
            return false;
        } finally {
            this._isSynchronizingCalendar = false;
            this.notify('isSynchronizingCalendar', false);
        }
    };

    getCalendars = () => this._calendars;
    getCalendarSyncEnabled = () => this._calendarSyncEnabled;
    
    /**
     * L'interrupteur, dans les deux sens, **efface un echec** : c'est le geste que l'utilisateur
     * tente pour remettre la capacite a zero, et il ne pouvait rien (signalement du 2026-09-03).
     * La tache de fond suit l'evenement (`entretien.ts`) ; ce module ne l'enregistre plus lui-meme.
     */
    setCalendarSyncEnabled = (state: boolean) => {
        this._calendarSyncEnabled = state;
        this.effacerEchecSynchro();
        this.notify('calendarSyncEnabled', state);
    };

    /**
     * Eteindre la synchronisation **retire ce qu'elle a ecrit**.
     *
     * L'interrupteur ne faisait qu'arreter les passages suivants : les cours deja poses restaient dans
     * l'agenda personnel de l'utilisateur, sans aucun moyen de les enlever depuis l'application. Le
     * plus contrariant est que le nettoyage existait deja — `deleteAllPreviousCalendarEntries` — et
     * n'etait appele qu'en **changeant** de calendrier cible. Une capacite qu'on peut activer et pas
     * desactiver n'est pas un reglage, c'est un aller simple.
     *
     * La cible est remise a `-1` **si elle n'existe plus**, et pas systematiquement : le calendrier
     * dedie « UKit » est supprime avec ses evenements, la cible cesse alors d'exister et la garder
     * ferait echouer la synchronisation suivante sur un identifiant mort ; un calendrier du systeme,
     * lui, survit a la suppression de nos evenements, et effacer le choix de l'utilisateur serait une
     * perte gratuite. Verifier vaut mieux que deviner laquelle des deux on avait.
     */
    disableCalendarSync = async (): Promise<void> => {
        await this.purgeCalendarEvents();
        this.setCalendarSyncEnabled(false);
        this.saveSettings();
    };

    /**
     * Retire de l'agenda systeme tout ce que la synchronisation y a ecrit, sans l'eteindre.
     *
     * Deux gestes s'en servent, et ils n'ont pas la meme portee : **eteindre** la synchronisation, et
     * **changer d'universite**. Le second est le plus important des deux, parce qu'il est silencieux :
     * apres une bascule, les favoris sont purges, donc plus aucune synchronisation ne peut tourner, et
     * les cours de l'universite quittee restaient dans l'agenda **indefiniment** — jusqu'a ce que
     * quelqu'un choisisse un favori dans la nouvelle et attende un cycle. Pendant ce temps
     * l'application annoncait que tout etait efface et l'agenda affichait le contraire.
     *
     * La cible n'est remise a zero que si elle a **disparu** : le calendrier dedie « UKit » est
     * supprime avec ses evenements, donc la garder ferait echouer la synchronisation suivante sur un
     * identifiant mort ; un calendrier du systeme, lui, survit, et effacer le choix serait une perte
     * gratuite. Apres une premiere synchronisation `_calendar` porte un identifiant resolu et ne dit
     * plus lequel des deux c'etait : on verifie plutot que de deviner.
     *
     * Ne leve jamais. Un agenda qui refuse une suppression ne doit pas empecher une bascule
     * d'etablissement, sans quoi l'utilisateur resterait coince sur l'universite qu'il vient de
     * quitter (meme regle que `purgerDonneesEtablissement`).
     */
    purgeCalendarEvents = async (): Promise<void> => {
        try {
            await this.deleteAllPreviousCalendarEntries(this._calendar);

            await this.loadCalendars();
            const cible = String(this._calendar);
            if (!this._calendars.some((calendrier) => String(calendrier.id) === cible)) {
                this._calendar = -1;
                this.notify('calendar', this._calendar);
            }
        } catch (erreur) {
            console.warn(`[calendrier] purge incomplete : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
        }
        this.notify('lastSyncDate', this._lastSyncDate);
    };


    getMessagesEnNotification = (): boolean => this._messagesEnNotification;
    setMessagesEnNotification = (actif: boolean) => {
        this._messagesEnNotification = actif;
        this.notify('messagesEnNotification', actif);
    };
    getCourseNotificationsEnabled = () => this._courseNotificationsEnabled;
    setCourseNotificationsEnabled = (state: boolean) => { 
        this._courseNotificationsEnabled = state; 
        this.saveSettings(); 
        this.notify('courseNotificationsEnabled', state); 
    };

    getCourseNotificationDelay = () => this._courseNotificationDelay;
    setCourseNotificationDelay = (delay: number) => { 
        this._courseNotificationDelay = delay; 
        this.saveSettings(); 
        this.notify('courseNotificationDelay', delay); 
    };

    getFilters = () => this._filters;
    resetFilter = () => { this._filters = []; this.notify('filter', this._filters); };
    addFilters = (filter: string) => {
        if (filter && !this._filters.includes(filter)) this._filters.push(filter);
        this.notify('filter', this._filters);
    };
    removeFilters = (filter: string) => {
        if (filter) this._filters = this._filters.filter((e) => e !== filter);
        this.notify('filter', this._filters);
    };

    /** Rend `true` si la liste a ete lue : sans la permission, `_calendars` garde ce qu'il avait. */
    loadCalendars = async (): Promise<boolean> => {
        if ((await Calendar.getCalendarPermissionsAsync()).status !== 'granted') return false;
        this._calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
        return true;
    };

    /**
     * La reinitialisation : tout redevient ce qu'il etait au premier lancement.
     *
     * **Asynchrone depuis le jalon 6-G**, et ce n'est pas un raffinement. Elle rouvre le parcours
     * d'accueil, qui redemande l'etablissement — quelqu'un pouvait donc repartir sur une autre fac en
     * restant connecte au portail de la precedente. Constate sur appareil pendant la campagne de
     * verification, sur un chemin qui n'avait jamais efface le trousseau : le defaut est anterieur au
     * jalon, mais c'est le jalon qui le rend faux.
     *
     * La purge est **attendue** avant `setFirstLoad(true)` : ce dernier demonte la pile de navigation
     * et remonte le parcours d'accueil, et une session encore en memoire reecrirait ce qu'on efface.
     */
    resetSettings = async () => {
        this.setTheme('light');
        this.setLanguage('fr');
        this.purgerReglagesEtablissement();
        // Les memes donnees qu'un changement d'etablissement, et par le meme chemin : deux gestes qui
        // effacent la meme chose ne doivent pas avoir deux definitions de « la meme chose ».
        await purgerDonneesEtablissement();
        // Et ce qu'une bascule garde par decision (6-G) : les favoris et filtres de restaurants et de
        // bibliotheques pointent des sources nationales, ils survivent a un changement de fac. Pas a
        // une reinitialisation — quelqu'un qui efface tout s'attend a ce que tout parte (6.1-C).
        await purgerDonneesCampusNationales();
        // Et ce qu'une bascule, elle, **garde** : les liens d'abonnement et la session universitaire
        // sont cloisonnes par etablissement, donc un aller-retour les retrouve. Ici on ne va nulle
        // part, on efface — laisser un emploi du temps rempli, ou un compte connecte, a quelqu'un qui
        // vient de tout reinitialiser serait un residu.
        await purgerTrousseau();
        // Les messages de service deja vus reviennent : reinitialiser, c'est repartir comme apres une
        // reinstallation. L'identifiant d'installation, lui, reste — un testeur le demeure.
        await oublierVus();
        // Les statistiques anonymes reviennent a leur defaut, actif (7-D) : le module porte son reglage.
        await reinitialiserLaMesure();
        // Les calendriers du telephone survivent a une bascule d'etablissement, pas a un effacement.
        this.setCalendriersAffiches([]);
        // Les evenements du campus ajoutes, masques, l'abonnement : repartir comme apres une reinstallation (lot 5).
        await (await import('../evenements')).oublierLesEvenements();
        // Les epreuves d'Apogee sont parties avec le trousseau ; leur reglage revient a son defaut (lot 8).
        await (await import('../examens')).oublierLesEpreuves({ toutes: true });
        // Le parcours d'accueil redemande l'etablissement : le laisser sur le precedent afficherait un
        // choix deja fait a quelqu'un qui vient de tout effacer.
        this.setEtablissement(ETABLISSEMENT_DEFAUT);
        this.setFirstLoad(true);
    };

    saveSettings = () => {
        // Rien ne s'ecrit avant la fin du chargement : la restauration notifie en chemin (la langue
        // avant les favoris), et une sauvegarde partait alors avec des favoris **vides** — perdus au
        // demarrage suivant si aucun reglage ne notifiait ensuite. Signale comme « mes groupes
        // disparaissent parfois », amplifie par les recharges de developpement.
        if (!this._chargementTermine) return;

        // La vue active redescend dans sa table avant d'ecrire : c'est le seul endroit qui garde les
        // deux formes d'accord, et il est traverse a chaque `notify`.
        this._favorisParEtablissement[this._etablissement] = [...this._favoriteGroups];
        this._filtresParEtablissement[this._etablissement] = [...this._filters];

        AsyncStorage.setItem('firstload', JSON.stringify(this._firstload));
        AsyncStorage.setItem('settings', JSON.stringify({
            calendar: this._calendar, cibleRemplacee: this._cibleRemplacee, theme: this._theme, favoriteGroups: this._favorisParEtablissement,
            // `openAppOnFavoriteGroup` n'est plus ecrit (2026-11-06) : le reglage n'avait aucun effet, il
            // est retire. Une valeur deja enregistree reste dans le fichier, sans lecteur.
            language: this._language,
            filters: this._filtresParEtablissement, calendarSyncEnabled: this._calendarSyncEnabled,
            courseNotificationsEnabled: this._courseNotificationsEnabled, courseNotificationDelay: this._courseNotificationDelay,
            etablissement: getCodeEtablissementActif(), calendriersAffiches: this._calendriersAffiches,
            messagesEnNotification: this._messagesEnNotification,
        }));
    };

    applySettingsData = (settings: Record<string, unknown> | null, affichageSeulement = false) => {
        if (!settings) return;

        // **Le theme et la langue se restaurent toujours**, meme avant la fin du parcours d'accueil.
        // C'est la correction d'un defaut signale par un utilisateur : choisir le mode sombre pendant
        // la configuration, puis revenir dans l'application, la rendait en clair jusqu'au
        // redemarrage suivant. Ce sont des preferences d'affichage — elles n'attendent pas qu'un
        // parcours soit termine pour valoir.
        if (settings.theme) this._theme = settings.theme as ThemeKey;
        // Au chargement aussi, sans notifier : le theme restaure doit s'imposer au natif des le depart.
        Appearance.setColorScheme(this._theme);
        if (settings.language) this.setLanguage(settings.language as string);
        if (affichageSeulement) return;

        // Migration silencieuse vers le multi-etablissement (jalon 6-G) : une installation anterieure
        // n'a pas de code, et elle est **reputee** bordelaise — c'est la seule universite que
        // l'application ait jamais servie. Aucun ecran, aucune question : demander a un utilisateur
        // de confirmer quelque chose qu'il n'a jamais choisi serait inventer une decision.
        //
        // Ce code reste tant que des installations anciennes peuvent etre mises a jour. Il vit ici, a
        // cote de celui de `groupName` -> `favoriteGroups`, pour qu'on les retire ensemble le jour ou
        // on les retirera.
        setCodeEtablissementActif((settings.etablissement as string) || ETABLISSEMENT_DEFAUT);
        // Restaure sans purger : c'est un chargement, pas un changement d'avis.
        this._etablissement = getCodeEtablissementActif();

        // Les groupes favoris et les filtres d'UE, avec leurs trois formes historiques — `groupName`,
        // la liste d'avant le cloisonnement, et la table. Les migrations vivent ensemble, dans un
        // module jouable sous Node parce qu'une migration fausse perd des reglages sans rien dire.
        const restaures = restaurerReglages(settings, this._etablissement);
        this._favoriteGroups = restaures.favoris;
        this._filters = restaures.filtres;
        this._favorisParEtablissement = restaures.favorisParEtablissement;
        this._filtresParEtablissement = restaures.filtresParEtablissement;

        if (settings.calendar !== undefined) this._calendar = settings.calendar as string | number;
        this._cibleRemplacee = settings.cibleRemplacee === true;
        if (settings.calendarSyncEnabled) this._calendarSyncEnabled = true;
        if (settings.courseNotificationsEnabled !== undefined) {
            this._courseNotificationsEnabled = settings.courseNotificationsEnabled as boolean;
        }
        if (settings.courseNotificationDelay !== undefined) {
            this._courseNotificationDelay = settings.courseNotificationDelay as number;
        }
        if (Array.isArray(settings.calendriersAffiches)) {
            this._calendriersAffiches = settings.calendriersAffiches.filter((id): id is string => typeof id === 'string');
        }
        if (typeof settings.messagesEnNotification === 'boolean') this._messagesEnNotification = settings.messagesEnNotification;
    };

    loadSettings = async () => {
        const calendriersLus = await this.loadCalendars();
        try {
            const data = await AsyncStorage.getItem('firstload');
            const isFirstLoad = data ? JSON.parse(data) : null;
            this._firstload = isFirstLoad === null ? true : isFirstLoad;
        } catch { this._firstload = true; }

        const lastSync = this._firstload ? null : await AsyncStorage.getItem('previousSyncTime');
        if (lastSync !== null) this._lastSyncDate = moment(parseInt(lastSync, 10));
        this._derniereTentative = this._firstload ? null : lireTentative(await AsyncStorage.getItem(CLE_TENTATIVE));

        try {
            const data = await AsyncStorage.getItem('settings');
            const settings = data ? JSON.parse(data) : null;
            this._reglagesEnregistres = settings !== null;
            // Avant la fin du parcours, seul l'affichage se restaure : les groupes favoris, les
            // filtres et l'etablissement se choisissent dans le parcours lui-meme, et les restaurer
            // par-dessus lui reviendrait a repondre a sa place.
            this.applySettingsData(settings, this._firstload);
        } catch {
            // Traduit, et charge a la demande : `Translator` importe ce module, et l'importer d'ici a
            // l'evaluation creerait un cycle. A cet instant les deux sont charges. Le toast etait en
            // anglais, en dur, sur toutes les langues (audit du lot 1, 2026-11-10).
            void import('../i18n/Translator').then(({ default: Translator }) => {
                new ErrorAlert(Translator.get('SETTINGS_LOAD_ERROR')).show();
            });
        } finally {
            // Meme un chargement echoue rouvre l'ecriture, sinon plus rien ne se sauvegarderait.
            this._chargementTermine = true;
        }
        // Apres l'ouverture de l'ecriture : la cible reparee doit s'enregistrer.
        if (calendriersLus) await this.reparerCibleDisparue();
    };
}

export const SettingsManager = new SettingsManagerService();