/**
 * Les epreuves d'Apogee dans le Planning et dans l'agenda du telephone (phase 8, lot 8 ;
 * docs/phase-8/8-examens-ecran-et-planning.md). Pur : les libelles traduits arrivent en
 * `TextesDesEpreuves`, le point d'un batiment par une fonction, l'instant en parametre.
 *
 * Une epreuve s'affiche comme un evenement du telephone (`source: 'telephone'`, le chemin du lot 5) :
 * hors des filtres d'UE, des rappels de cours et de l'appui long. `epreuve` dit d'ou elle vient.
 */

import moment from 'moment';

import { codesDUE, type CoursAvecUE } from '../../features/Planning/services/filtresUe';
import type { PlanningEvent } from '../../features/Planning/services/PlanningAssembly';
import { aVenir, type Epreuve } from './epreuves';

/** Les libelles que la projection ecrit, traduits par l'appelant. */
export interface TextesDesEpreuves {
    /** Le badge d'une epreuve dans le Planning : « Epreuve ». */
    readonly libelle: string;
    /** « Place 36 ». */
    readonly place: (place: string) => string;
    /** « Batiment A22 », quand la salle ne le nomme pas. */
    readonly batiment: (code: string) => string;
    /** La source, sur chaque epreuve : « Apogee ». */
    readonly source: string;
    /** Le titre dans l'agenda du telephone, ou une epreuve se confondrait avec le cours du meme nom. */
    readonly titreDansLAgenda: (intitule: string) => string;
}

/** La salle nomme-t-elle deja son batiment ? « Amphi A22 PAIR » oui, « Grand amphitheatre Est » non. */
function salleNommeLeBatiment(epreuve: Epreuve): boolean {
    if (epreuve.batiment === null) return true;
    const code = epreuve.batiment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^A-Za-z0-9])${code}($|[^A-Za-z0-9])`, 'i').test(epreuve.salle);
}

/** Les lignes d'une epreuve sous sa salle : le batiment quand la salle ne le nomme pas, la place, la source. */
export function lignesDeLEpreuve(epreuve: Epreuve, textes: TextesDesEpreuves): { batiment: string | null; place: string | null; source: string } {
    return {
        batiment: epreuve.batiment !== null && !salleNommeLeBatiment(epreuve) ? textes.batiment(epreuve.batiment) : null,
        place: epreuve.place === null ? null : textes.place(epreuve.place),
        source: textes.source,
    };
}

/** Le lieu en une ligne, pour l'agenda du telephone : la salle, et son batiment si elle ne le nomme pas. */
export function lieuEnUneLigne(epreuve: Epreuve, textes: TextesDesEpreuves): string {
    const { batiment } = lignesDeLEpreuve(epreuve, textes);
    return [epreuve.salle, batiment].filter((partie): partie is string => partie !== null && partie !== '').join(', ');
}

export interface OptionsDuPlanning {
    /** La couleur des epreuves, une cle de `theme.courses`. */
    readonly couleur: string;
    /** Le point du batiment dans le referentiel des lieux : la fiche le montre sur sa carte. */
    readonly point: (batiment: string) => { lat: number; lng: number } | null;
    /** Sans badge ni ligne de source : l'ecran des examens ne repete pas, a chaque rangee, ce qu'il est. */
    readonly sansMarque?: boolean;
}

/** Une epreuve, sous la forme que le Planning et sa fiche lisent. */
export function evenementDeLEpreuve(epreuve: Epreuve, textes: TextesDesEpreuves, options: OptionsDuPlanning): PlanningEvent {
    const debut = moment(epreuve.debut);
    const fin = moment(epreuve.fin);
    const { batiment, place, source } = lignesDeLEpreuve(epreuve, textes);
    const lignes = [batiment, place, options.sansMarque === true ? null : source].filter((ligne): ligne is string => ligne !== null);
    const natures: Record<string, 'salle' | 'place' | 'information'> = {};
    if (batiment !== null) natures[batiment] = 'salle';
    if (place !== null) natures[place] = 'place';
    if (options.sansMarque !== true) natures[source] = 'information';
    const point = epreuve.batiment === null ? null : options.point(epreuve.batiment);
    return {
        id: `examen:${epreuve.id}`,
        source: 'telephone',
        epreuve: epreuve.id,
        style: '',
        color: options.couleur,
        schedule: `${debut.format('HH:mm')}-${fin.format('HH:mm')}`,
        starttime: debut.format('HH:mm'),
        endtime: fin.format('HH:mm'),
        date: { start: debut.toISOString(), end: fin.toISOString() },
        subject: epreuve.intitule,
        description: lignes.join('\n'),
        natures,
        category: options.sansMarque === true ? '' : textes.libelle,
        group: '',
        toFilter: null,
        ...(epreuve.salle !== '' ? { lieu: epreuve.salle } : {}),
        ...(point !== null ? { point } : {}),
        // Le batiment que la page declare, comme Celcat declare les siens : midi cherche ou manger pres de lui.
        ...(epreuve.batiment !== null ? { sites: [epreuve.batiment] } : {}),
    };
}

/**
 * Les epreuves des jours donnes, par jour `YYYY-MM-DD`. Toutes, passees comprises : le Planning d'un jour
 * passe montre ce qui s'y est tenu, comme ses cours ; « a venir » se decide ailleurs (l'ecran, la carte du
 * jour, l'agenda).
 */
export function epreuvesParJour(
    epreuves: readonly Epreuve[],
    jours: readonly moment.Moment[],
    textes: TextesDesEpreuves,
    options: OptionsDuPlanning,
): Map<string, PlanningEvent[]> {
    const resultat = new Map<string, PlanningEvent[]>();
    const cles = new Set(jours.map((jour) => jour.format('YYYY-MM-DD')));
    for (const epreuve of epreuves) {
        const cle = moment(epreuve.debut).format('YYYY-MM-DD');
        if (!cles.has(cle)) continue;
        resultat.set(cle, [...(resultat.get(cle) ?? []), evenementDeLEpreuve(epreuve, textes, options)]);
    }
    return resultat;
}

/** FNV-1a sur 32 bits, en hexadecimal. */
function fnv1a(texte: string, graine: number): string {
    let h = graine >>> 0;
    for (let i = 0; i < texte.length; i += 1) {
        h ^= texte.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

/**
 * L'identifiant d'une epreuve dans l'agenda, `examen:<empreinte>` : stable d'un passage a l'autre, il
 * range l'epreuve dans `previousSyncData`, qu'AsyncStorage garde en clair — le code et l'heure de
 * l'epreuve n'y figurent pas. 64 bits, de deux graines : deux epreuves ne se confondent pas.
 */
export function idDansLAgenda(epreuve: Epreuve): string {
    return `examen:${fnv1a(epreuve.id, 0x811c9dc5)}${fnv1a(epreuve.id, 0x01000193)}`;
}

/**
 * Ce que la synchronisation ecrit dans l'agenda du telephone : les epreuves a venir, sous l'identifiant
 * `examen:<empreinte>` que `previousSyncData` range a cote des cours — une epreuve passee, retiree ou deplacee
 * quitte l'agenda au passage suivant, comme un cours. Le titre dit que c'est une epreuve ; le lieu
 * porte la salle, les notes la place et la source ; jamais le numero d'anonymat.
 */
export function epreuvesDeLAgenda(epreuves: readonly Epreuve[], maintenant: number, textes: TextesDesEpreuves): PlanningEvent[] {
    return aVenir(epreuves, maintenant).map((epreuve): PlanningEvent => {
        const debut = moment(epreuve.debut);
        const fin = moment(epreuve.fin);
        const { place, source } = lignesDeLEpreuve(epreuve, textes);
        const lieu = lieuEnUneLigne(epreuve, textes);
        return {
            id: idDansLAgenda(epreuve),
            source: 'telephone',
            epreuve: epreuve.id,
            style: '',
            color: 'default',
            schedule: `${debut.format('HH:mm')}-${fin.format('HH:mm')}`,
            starttime: debut.format('HH:mm'),
            endtime: fin.format('HH:mm'),
            date: { start: debut.toISOString(), end: fin.toISOString() },
            subject: textes.titreDansLAgenda(epreuve.intitule),
            description: [place, source].filter((ligne): ligne is string => ligne !== null).join('\n'),
            category: '',
            group: '',
            ...(lieu !== '' ? { lieu } : {}),
        };
    });
}

/** La racine qu'une UE et son epreuve partagent : `4TMA301U` et `4TMA301EX` donnent `4TMA301`. */
export function racineDuCode(code: string): string | null {
    const racine = /^(\d[A-Z]+\d+)[A-Z]+$/.exec(code.trim().toUpperCase());
    return racine === null ? null : racine[1];
}

/** Le code d'une epreuve, relu dans son identifiant (`<code>@<instant>`), ou `null` sans code. */
function racineDeLEpreuve(id: string): string | null {
    return racineDuCode(id.slice(0, id.lastIndexOf('@')));
}

type CoursDatable = CoursAvecUE & { readonly date: { readonly start: string; readonly end: string }; readonly source?: string };

/**
 * Les cours qu'une epreuve remplace, retires : meme UE — la racine du code — et des heures qui se
 * recouvrent. Celcat publie certaines epreuves comme des cours de type « Examens », une rangee par
 * amphitheatre (vu le 2026-12-03 sur un groupe de L3) ; l'epreuve d'Apogee dit la salle et la place de
 * l'etudiant, elle seule reste. Sans code commun, rien ne se retire : deux sources qui ne parlent pas de
 * la meme UE se montrent toutes les deux.
 */
export function sansLesCoursDesEpreuves<T extends CoursDatable>(cours: readonly T[], evenements: readonly PlanningEvent[]): T[] {
    const epreuves = evenements
        .filter((e) => e.epreuve !== undefined)
        .map((e) => ({ racine: racineDeLEpreuve(e.epreuve as string), debut: Date.parse(e.date.start), fin: Date.parse(e.date.end) }))
        .filter((e) => e.racine !== null && Number.isFinite(e.debut) && Number.isFinite(e.fin));
    if (epreuves.length === 0) return [...cours];
    return cours.filter((c) => {
        if (c.source === 'telephone') return true;
        const debut = Date.parse(c.date.start);
        const fin = Date.parse(c.date.end);
        const racines = (c.ues ?? codesDUE(c)).map(racineDuCode);
        return !epreuves.some((e) => debut < e.fin && e.debut < fin && racines.includes(e.racine));
    });
}

/** Ce que l'agenda doit porter, en une chaine : la synchronisation ne repasse que si elle change. */
export function signatureDeLAgenda(evenements: readonly PlanningEvent[]): string {
    return JSON.stringify(evenements.map((e) => [e.id, e.date.start, e.date.end, e.subject, e.lieu, e.description]));
}
