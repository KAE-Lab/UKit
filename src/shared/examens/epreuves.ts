/**
 * Les epreuves d'Apogee (phase 8, lot 8 ; docs/phase-8/8-examens-ecran-et-planning.md) : ce que la
 * page donne, lu ligne a ligne, et ce que l'appareil en garde d'une lecture a l'autre. Pur :
 * l'instant arrive en parametre, le trousseau vit dans `index.ts`, et ce que le Planning et l'agenda en
 * montrent dans `projection.ts`.
 *
 * **La page ne donne pas l'heure de fin** : elle se calcule, debut plus duree. Elle ne dit pas non plus
 * ce qu'elle fait d'une epreuve passee (le 2026-12-03, aucune ne l'etait) : l'application ne compte donc
 * jamais sur elle pour dire ce qui est « a venir », elle le decide a l'heure de l'appareil.
 *
 * **Zero n'est jamais une reponse**, ici comme dans le Blueprint : une lecture sans epreuve lisible ne
 * remplace pas une liste connue. Un tableau vide peut vouloir dire « pas encore publie », une ligne
 * illisible un gabarit qui a change ; effacer sur leur foi une epreuve que l'etudiant a deja vue dans
 * son planning serait la pire sortie possible.
 */

import moment from 'moment';


/** Une epreuve lue sur la page, telle que l'appareil la garde. Jamais le numero d'anonymat : il est un par liste. */
export interface Epreuve {
    /** Le code et l'instant : deux lectures de la meme epreuve se reconnaissent, une epreuve deplacee est une autre. */
    readonly id: string;
    readonly debut: number;
    /** Calculee : debut plus duree. */
    readonly fin: number;
    /** L'intitule seul, la nature et le code detaches : « Algebre lineaire ». */
    readonly intitule: string;
    /** `EX` : la nature de l'epreuve, telle que la page l'ecrit. */
    readonly nature: string | null;
    readonly code: string | null;
    /** Le code du batiment apres `_` (« College ST_A22 ») : celui du referentiel des lieux. */
    readonly batiment: string | null;
    /** Texte libre du service des examens, tel quel : « Amphi A22 PAIR », une plage de salles, un nom long. */
    readonly salle: string;
    readonly place: string | null;
}

/** Une lecture de la page, une fois ses colonnes relues. */
export interface LectureDesEpreuves {
    /** Dans l'ordre chronologique, sans doublon. */
    readonly epreuves: readonly Epreuve[];
    /** Les lignes que l'application n'a pas su lire : une date, une heure ou une duree hors de leur forme. */
    readonly illisibles: number;
    /** Le meme sur toutes les lignes de la page ; `null` s'il manque ou s'il differe d'une ligne a l'autre. */
    readonly anonymat: string | null;
    /** Le numero etudiant de l'en-tete, en chiffres : il dit a qui est cette liste. */
    readonly titulaire: string | null;
    readonly luLe: number;
}

/** Ce que l'appareil garde, par etablissement. */
export interface MemoireDesEpreuves {
    readonly epreuves: readonly Epreuve[];
    readonly anonymat: string | null;
    /** Le numero etudiant de la page qui a donne cette liste : une liste d'un autre compte se reconnait. */
    readonly titulaire: string | null;
    /** La lecture qui a donne cette liste. */
    readonly luLe: number;
    /**
     * Une lecture posterieure qui n'a rendu aucune epreuve lisible, ou `null` : la liste gardee n'est plus
     * celle que la page montre, et l'ecran le dit au lieu de la vider.
     */
    readonly sansEpreuveLe: number | null;
    /** Les lignes illisibles de la derniere lecture. */
    readonly illisibles: number;
    /**
     * Les epreuves connues gardees a la place de lignes illisibles : elles sont deja dans la liste, et la
     * rangee ne les compte pas deux fois (`illisibles - retenues` lignes restent inconnues).
     */
    readonly retenues: number;
}

/** La date et l'heure de l'attribut de tri : `dd/mm/aaaa HHhMM`, l'heure facultative. */
const DATE = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{1,2})h(\d{2}))?$/;
const HEURE = /^(\d{1,2})h(\d{2})$/;
/** `1h30mn`, `3h00mn`, `2h`, `45mn`, `120mn` : des heures, des minutes, ou les deux. */
const DUREE = /^(?:(\d{1,2})\s*h)?\s*(?:(\d{1,3})\s*(?:mn|min)?)?$/;
/** « Libelle EX (4TMA301EX) » : l'intitule, la nature, le code. */
const AVEC_NATURE = /^(.+?)\s+([A-Z]{1,4})\s*\(([A-Z0-9]+)\)$/;
const AVEC_CODE = /^(.+?)\s*\(([A-Z0-9]+)\)$/;
/** Une epreuve de plus de douze heures est une colonne mal lue, pas une epreuve. */
const DUREE_MAX_MIN = 12 * 60;

const ENTITES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function texte(valeur: unknown): string {
    return typeof valeur === 'string' ? valeur.replace(/\s+/g, ' ').trim() : '';
}

/**
 * Le texte d'un fragment HTML : balises retirees, entites decodees, blancs reduits. La salle descend en
 * HTML parce que la feuille de style de la page la met en capitales et que `innerText` rend ce que l'oeil
 * voit (Blueprint, version 3) ; un navigateur ne serialise en entites que `&`, `<`, `>` et l'espace
 * insecable, les numeriques sont lues par prudence.
 */
export function texteDuHtml(html: unknown): string {
    if (typeof html !== 'string') return '';
    return html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (tout, code: string) => {
            if (/^#x/i.test(code)) return String.fromCodePoint(parseInt(code.slice(2), 16));
            if (code.startsWith('#')) return String.fromCodePoint(Number(code.slice(1)));
            return ENTITES[code.toLowerCase()] ?? tout;
        })
        .replace(/\s+/g, ' ')
        .trim();
}

function heureLue(heures: string | undefined, minutes: string | undefined): { h: number; m: number } | null {
    if (heures === undefined || minutes === undefined) return null;
    const h = Number(heures);
    const m = Number(minutes);
    return h <= 23 && m <= 59 ? { h, m } : null;
}

/** L'instant de debut, a l'heure de l'appareil, ou `null` hors de la forme de la page. */
export function lireDebut(date: unknown, heure: unknown): number | null {
    const d = DATE.exec(texte(date));
    if (d === null) return null;
    const h = HEURE.exec(texte(heure));
    const horaire = heureLue(d[4], d[5]) ?? (h === null ? null : heureLue(h[1], h[2]));
    if (horaire === null) return null;
    const [jour, mois, annee] = [Number(d[1]), Number(d[2]), Number(d[3])];
    const instant = new Date(annee, mois - 1, jour, horaire.h, horaire.m);
    // Le 31/02 deviendrait le 3 mars sans rien dire : une date qui deborde n'est pas une date.
    if (instant.getDate() !== jour || instant.getMonth() !== mois - 1) return null;
    return instant.getTime();
}

/** La duree en minutes, ou `null` : `1h30mn` vaut 90. */
export function lireDuree(valeur: unknown): number | null {
    const brut = texte(valeur);
    const d = DUREE.exec(brut);
    if (brut === '' || d === null || (d[1] === undefined && d[2] === undefined)) return null;
    const minutes = Number(d[1] ?? 0) * 60 + Number(d[2] ?? 0);
    return minutes > 0 && minutes <= DUREE_MAX_MIN ? minutes : null;
}

/** « Algebre lineaire EX (4TMA301EX) » en ses trois parties ; un libelle sans code reste un intitule. */
export function lireIntitule(valeur: unknown): { intitule: string; nature: string | null; code: string | null } {
    const brut = texte(valeur);
    const avecNature = AVEC_NATURE.exec(brut);
    if (avecNature !== null) return { intitule: avecNature[1], nature: avecNature[2], code: avecNature[3] };
    const avecCode = AVEC_CODE.exec(brut);
    if (avecCode !== null) return { intitule: avecCode[1], nature: null, code: avecCode[2] };
    return { intitule: brut, nature: null, code: null };
}

/** Le code du batiment : apres le dernier `_` (« College ST_A22 »), ou le texte entier. */
export function lireBatiment(valeur: unknown): string | null {
    const brut = texte(valeur);
    const code = brut.includes('_') ? brut.slice(brut.lastIndexOf('_') + 1).trim() : brut;
    return code === '' ? null : code;
}

function colonne(sorties: Readonly<Record<string, unknown>>, nom: string): unknown[] | null {
    const valeur = sorties[nom];
    return Array.isArray(valeur) ? valeur : null;
}

const COLONNES = ['dates', 'heures', 'durees', 'intitules', 'batiments', 'salles', 'places', 'anonymats'] as const;

/** Le texte de la cellule de date (« dd/mm/aaaa »), quand l'attribut de tri manque : `jours`, s'il est lu. */
function jourDeRepli(jours: unknown[] | null, i: number): unknown {
    return jours !== null && jours.length > i ? jours[i] : null;
}

/**
 * Les sorties d'un run du Blueprint, relues en epreuves ; `null` quand le run ne porte pas la liste (un
 * fichier d'avant la version 3) : l'appareil ne touche alors a rien de ce qu'il sait.
 *
 * Les huit colonnes sont paralleles — chacune ne lit que les lignes a huit cellules. Des longueurs qui
 * different ne s'alignent plus : toutes les lignes sont alors illisibles, aucune n'est devinee.
 */
export function lireLesSorties(sorties: Readonly<Record<string, unknown>>, luLe: number): LectureDesEpreuves | null {
    const colonnes = COLONNES.map((nom) => colonne(sorties, nom));
    if (colonnes.some((c) => c === null)) return null;
    const [dates, heures, durees, intitules, batiments, salles, places, anonymats] = colonnes as unknown[][];
    const jours = colonne(sorties, 'jours');
    const lignes = dates.length;
    if (colonnes.some((c) => (c as unknown[]).length !== lignes)) {
        return { epreuves: [], illisibles: Math.max(...colonnes.map((c) => (c as unknown[]).length)), anonymat: null, titulaire: numeroEtudiant(sorties.titulaire), luLe };
    }

    const parId = new Map<string, Epreuve>();
    let illisibles = 0;
    for (let i = 0; i < lignes; i += 1) {
        // L'attribut de tri d'abord, qui porte l'heure ; le texte de la cellule ensuite, et l'heure voisine.
        const debut = lireDebut(dates[i], heures[i]) ?? lireDebut(jourDeRepli(jours, i), heures[i]);
        const duree = lireDuree(durees[i]);
        const { intitule, nature, code } = lireIntitule(intitules[i]);
        if (debut === null || duree === null || intitule === '') {
            illisibles += 1;
            continue;
        }
        const id = `${code ?? intitule}@${new Date(debut).toISOString()}`;
        // Une ligne servie deux fois par la page ne fait qu'une epreuve.
        if (parId.has(id)) continue;
        const place = texte(places[i]);
        parId.set(id, {
            id,
            debut,
            fin: debut + duree * 60_000,
            intitule,
            nature,
            code,
            batiment: lireBatiment(batiments[i]),
            salle: texteDuHtml(salles[i]),
            place: place === '' ? null : place,
        });
    }

    const numeros = new Set(anonymats.map(texte).filter((numero) => numero !== ''));
    return {
        epreuves: [...parId.values()].sort((a, b) => a.debut - b.debut || a.intitule.localeCompare(b.intitule)),
        illisibles,
        anonymat: numeros.size === 1 ? [...numeros][0] : null,
        titulaire: numeroEtudiant(sorties.titulaire),
        luLe,
    };
}

/** Les chiffres d'un numero etudiant (« N° 12345678 »), d'une chaine ou du premier element d'une liste, ou `null`. */
export function numeroEtudiant(valeur: unknown): string | null {
    const brut = texte(Array.isArray(valeur) ? valeur[0] : valeur);
    const chiffres = /\d{5,}/.exec(brut);
    return chiffres === null ? null : chiffres[0];
}

/**
 * La liste est-elle celle du compte connecte ? Faux seulement quand les deux numeros sont connus et
 * different : la deconnexion ferme le CAS, pas la session d'Apogee, et un second compte sur le meme
 * telephone pourrait relire le planning du premier (docs/defauts-fonctionnels.md). Sans l'un des deux, on
 * ne sait pas, et on garde : un en-tete qui changerait de forme n'eteindrait pas l'ecran de tout le monde.
 */
export function memeTitulaire(lecture: LectureDesEpreuves, numeroDuDossier: string | null): boolean {
    return lecture.titulaire === null || numeroDuDossier === null || lecture.titulaire === numeroDuDossier;
}

/** Deux lectures sont-elles de comptes differents ? Seulement quand les deux numeros sont connus. */
function autreTitulaire(memoire: MemoireDesEpreuves, lecture: LectureDesEpreuves): boolean {
    return memoire.titulaire !== null && lecture.titulaire !== null && memoire.titulaire !== lecture.titulaire;
}

/** Ce qui reconnait une epreuve deplacee : son code, ou son intitule quand la page n'en donne pas. */
function cle(epreuve: Epreuve): string {
    return epreuve.code ?? epreuve.intitule;
}

/**
 * Une epreuve connue que la nouvelle lecture ne nomme pas : ni par son identifiant, ni par sa cle quand
 * elle est seule de sa cle des deux cotes (une epreuve deplacee). Deux epreuves du meme code ne se
 * reconnaissent que par leur identifiant : l'une ne fait pas disparaitre l'autre.
 */
function absenteDe(nouvelles: readonly Epreuve[], connues: readonly Epreuve[], connue: Epreuve): boolean {
    if (nouvelles.some((e) => e.id === connue.id)) return false;
    const seule = (liste: readonly Epreuve[]) => liste.filter((e) => cle(e) === cle(connue)).length === 1;
    return !(seule(connues) && seule(nouvelles));
}

/** Les epreuves connues qui restent faute de pouvoir lire leur ligne : aucune sans ligne illisible. */
function gardeesPourLesIllisibles(connue: MemoireDesEpreuves | null, lecture: LectureDesEpreuves): Epreuve[] {
    if (connue === null || lecture.illisibles === 0) return [];
    return connue.epreuves.filter((e) => absenteDe(lecture.epreuves, connue.epreuves, e));
}

/**
 * Ce que l'appareil garde apres une lecture. Une lecture qui porte au moins une epreuve lisible est la
 * verite : une epreuve qui en est absente s'en va, une epreuve changee prend ses nouvelles valeurs —
 * **sauf quand des lignes sont illisibles** : une epreuve connue que la lecture ne nomme plus est peut-etre
 * l'une d'elles, et elle reste, dans le Planning comme dans l'agenda, jusqu'a une lecture qui sait. Une
 * lecture sans epreuve lisible garde la liste connue et le dit (`sansEpreuveLe`). Une liste d'un autre
 * compte ne se garde jamais a la place de la nouvelle.
 */
export function retenir(memoire: MemoireDesEpreuves | null, lecture: LectureDesEpreuves): MemoireDesEpreuves {
    const connue = memoire !== null && memoire.epreuves.length > 0 && !autreTitulaire(memoire, lecture) ? memoire : null;
    const titulaire = lecture.titulaire ?? connue?.titulaire ?? null;
    if (connue === null || lecture.epreuves.length > 0) {
        const gardees = gardeesPourLesIllisibles(connue, lecture);
        return {
            epreuves: [...lecture.epreuves, ...gardees].sort((a, b) => a.debut - b.debut || a.intitule.localeCompare(b.intitule)),
            anonymat: lecture.anonymat ?? (gardees.length > 0 && connue !== null ? connue.anonymat : null),
            titulaire,
            luLe: lecture.luLe,
            sansEpreuveLe: null,
            illisibles: lecture.illisibles,
            retenues: gardees.length,
        };
    }
    // Rien de lisible : la liste connue reste. Des lignes illisibles disent que la page porte encore des
    // epreuves, que la liste connue represente ; sans elles, la page n'en montre plus, et l'ecran le dit.
    return lecture.illisibles > 0
        ? { ...connue, titulaire, sansEpreuveLe: null, illisibles: lecture.illisibles, retenues: connue.epreuves.length }
        : { ...connue, titulaire, sansEpreuveLe: lecture.luLe, illisibles: 0, retenues: 0 };
}

function lireEpreuve(brut: unknown): Epreuve | null {
    if (typeof brut !== 'object' || brut === null) return null;
    const e = brut as Record<string, unknown>;
    const chaine = (v: unknown) => (typeof v === 'string' && v.trim() !== '' ? v : null);
    const nombre = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const id = chaine(e.id);
    const intitule = chaine(e.intitule);
    const debut = nombre(e.debut);
    const fin = nombre(e.fin);
    if (id === null || intitule === null || debut === null || fin === null || fin <= debut) return null;
    return {
        id,
        debut,
        fin,
        intitule,
        nature: chaine(e.nature),
        code: chaine(e.code),
        batiment: chaine(e.batiment),
        salle: typeof e.salle === 'string' ? e.salle : '',
        place: chaine(e.place),
    };
}

/** Ce que le trousseau rend, lu defensivement : une epreuve illisible s'ignore, un document illisible vaut `null`. */
const chaineOuNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const entierPositif = (v: unknown): number => (typeof v === 'number' && v > 0 ? Math.floor(v) : 0);

export function lireMemoire(brut: unknown): MemoireDesEpreuves | null {
    if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) return null;
    const m = brut as Record<string, unknown>;
    if (typeof m.luLe !== 'number' || !Number.isFinite(m.luLe) || !Array.isArray(m.epreuves)) return null;
    const epreuves = (m.epreuves as unknown[]).map(lireEpreuve).filter((e): e is Epreuve => e !== null);
    return {
        epreuves,
        anonymat: chaineOuNull(m.anonymat),
        titulaire: chaineOuNull(m.titulaire),
        luLe: m.luLe,
        sansEpreuveLe: typeof m.sansEpreuveLe === 'number' && Number.isFinite(m.sansEpreuveLe) ? m.sansEpreuveLe : null,
        illisibles: entierPositif(m.illisibles),
        retenues: entierPositif(m.retenues),
    };
}

/** Les epreuves qui ne sont pas finies a l'instant donne, a l'heure de l'appareil : une epreuve en cours en est. */
export function aVenir(epreuves: readonly Epreuve[], maintenant: number): Epreuve[] {
    return epreuves.filter((epreuve) => epreuve.fin > maintenant);
}

/** Les epreuves par jour local, dans l'ordre : l'ecran les range comme une page d'agenda. */
export function parJour(epreuves: readonly Epreuve[]): { jour: string; epreuves: Epreuve[] }[] {
    const jours: { jour: string; epreuves: Epreuve[] }[] = [];
    for (const epreuve of [...epreuves].sort((a, b) => a.debut - b.debut)) {
        const jour = moment(epreuve.debut).format('YYYY-MM-DD');
        const dernier = jours[jours.length - 1];
        if (dernier !== undefined && dernier.jour === jour) dernier.epreuves.push(epreuve);
        else jours.push({ jour, epreuves: [epreuve] });
    }
    return jours;
}

/** Combien de jours du calendrier separent aujourd'hui du jour de l'epreuve : 0 aujourd'hui, 1 demain. */
export function joursAvant(debut: number, maintenant: number): number {
    return moment(debut).startOf('day').diff(moment(maintenant).startOf('day'), 'days');
}
