/**
 * Les epreuves d'Apogee sur l'appareil : le magasin, et ce que l'ecran des examens, le Planning et
 * l'agenda en tirent (phase 8, lot 8 ; docs/phase-8/8-examens-ecran-et-planning.md). Les regles vivent
 * dans `epreuves.ts` et `projection.ts`, purs et testes ; ce module ne fait que garder, lire et prevenir.
 *
 * **Rien ne part vers la base.** La liste arrive par le run du widget Examens, qui la lit sur la page en
 * meme temps que son compte (Blueprint, version 3) ; elle se garde au trousseau, cloisonnee par
 * etablissement, et se vide a la deconnexion comme les valeurs de widgets. Le reglage « Epreuves dans le
 * planning », allume par defaut (decision du 2026-12-03), vit dans AsyncStorage : ce n'est pas une donnee
 * de l'etudiant.
 *
 * `AppCore` et la synchronisation l'importent a la demande, comme celui des evenements ; les ecrans,
 * l'entretien et les widgets, directement. Son import ne lit rien : le trousseau ne s'ouvre qu'a la
 * premiere lecture.
 *
 * **Les gestes passent un par un** (`enFile`) : une lecture du widget qui finit au moment d'une
 * deconnexion ne doit pas reecrire, apres l'effacement, la liste du compte qu'on quitte.
 */

import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type moment from 'moment';

import type { PlanningEvent } from '../../features/Planning/services/PlanningAssembly';
import { getCodeEtablissementActif } from '../etablissements/catalogue';
import Translator from '../i18n/Translator';
import { getBuildingRef } from '../locations/referentiel';
import { SettingsManager } from '../services/AppCore';
import SecureStoreService from '../services/SecureStoreService';
import { maintenantMs } from '../services/Temps';
import { lireLesSorties, lireMemoire, memeTitulaire, numeroEtudiant, retenir, type Epreuve, type MemoireDesEpreuves } from './epreuves';
import { epreuvesDeLAgenda, epreuvesParJour, evenementDeLEpreuve, signatureDeLAgenda, type TextesDesEpreuves } from './projection';

const CLE_DU_REGLAGE = 'examens-planning@1';
/** La couleur des epreuves dans le Planning : une cle de `theme.courses`, qui suit le theme. */
export const COULEUR_DES_EPREUVES = 'epreuve';

/** La memoire de l'etablissement selectionne ; relue quand il change. Seule une lecture reussie se garde. */
let courant: { readonly code: string; readonly memoire: MemoireDesEpreuves | null } | null = null;
let lecture: { readonly code: string; readonly promesse: Promise<{ ok: true; memoire: MemoireDesEpreuves | null } | { ok: false }> } | null = null;
/** Les gestes qui changent la memoire, un a la fois. */
let file: Promise<void> = Promise.resolve();
/** Change a chaque oubli : une lecture commencee avant ne s'ecrit plus apres. */
let generation = 0;
let affichees = true;
let reglage: Promise<void> | null = null;
const abonnes = new Set<() => void>();
const abonnesDeLAgenda = new Set<() => void>();

/** Les libelles des epreuves, dans la langue de l'interface. */
export function textesDesEpreuves(): TextesDesEpreuves {
    return {
        libelle: Translator.get('EPREUVE'),
        place: (place) => Translator.get('EPREUVE_PLACE', place),
        batiment: (code) => Translator.get('EPREUVE_BATIMENT', code),
        source: Translator.get('EPREUVE_SOURCE'),
        titreDansLAgenda: (intitule) => Translator.get('EPREUVE_DANS_L_AGENDA', intitule),
    };
}

function point(batiment: string): { lat: number; lng: number } | null {
    const reference = getBuildingRef(batiment);
    return reference?.lat !== undefined && reference.lng !== undefined ? { lat: reference.lat, lng: reference.lng } : null;
}

/** Une epreuve sous la forme que la fiche du Planning lit : son badge, sa source, la carte de son batiment. */
export function ficheDeLEpreuve(epreuve: Epreuve): PlanningEvent {
    return evenementDeLEpreuve(epreuve, textesDesEpreuves(), { couleur: COULEUR_DES_EPREUVES, point });
}

/**
 * La memoire de l'etablissement selectionne, ou l'echec du trousseau. Un echec ne se garde pas : la
 * lecture suivante reessaie (une tache de fond, telephone verrouille, puis l'application ouverte).
 */
async function lire(): Promise<{ ok: true; memoire: MemoireDesEpreuves | null } | { ok: false }> {
    const code = getCodeEtablissementActif();
    if (courant !== null && courant.code === code) return { ok: true, memoire: courant.memoire };
    // Une lecture en vol pour un autre etablissement (une bascule) ne sert pas celui-ci.
    if (lecture === null || lecture.code !== code) {
        const promesse = SecureStoreService.getExamens()
            .then((lu) => {
                if (lu.ok === false) return { ok: false as const };
                const memoire = lireMemoire(lu.valeur);
                // L'etablissement a pu changer pendant la lecture : on ne garde que la sienne.
                if (getCodeEtablissementActif() === code) courant = { code, memoire };
                return { ok: true as const, memoire };
            })
            .finally(() => { if (lecture?.promesse === promesse) lecture = null; });
        lecture = { code, promesse };
    }
    return lecture.promesse;
}

/** Un geste apres l'autre : la file ne casse jamais sur un echec, chaque geste rend le sien. */
function enFile(geste: () => Promise<void>): Promise<void> {
    const suite = file.then(geste, geste);
    file = suite.catch(() => undefined);
    return suite;
}

async function lireLeReglage(): Promise<boolean> {
    reglage ??= AsyncStorage.getItem(CLE_DU_REGLAGE)
        .then((brut) => {
            const lu: unknown = brut === null ? null : JSON.parse(brut);
            affichees = !(typeof lu === 'object' && lu !== null && (lu as { affichees?: unknown }).affichees === false);
        })
        .catch((erreur: unknown) => {
            console.warn(`[examens] reglage illisible : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
        });
    await reglage;
    return affichees;
}

async function agenda(): Promise<{ ok: true; evenements: PlanningEvent[] } | { ok: false }> {
    const [lu, visibles] = await Promise.all([lire(), lireLeReglage()]);
    if (lu.ok === false) return lu;
    if (!visibles || lu.memoire === null) return { ok: true, evenements: [] };
    return { ok: true, evenements: epreuvesDeLAgenda(lu.memoire.epreuves, maintenantMs(), textesDesEpreuves()) };
}

async function signature(): Promise<string | null> {
    const ce = await agenda();
    return ce.ok === true ? signatureDeLAgenda(ce.evenements) : null;
}

/** Applique un changement, previent les ecrans, et l'agenda seulement si ce qu'il doit porter a change. */
async function changer(geste: () => Promise<void>): Promise<void> {
    const avant = await signature();
    await geste();
    for (const abonne of abonnes) abonne();
    if (avant !== (await signature())) for (const abonne of abonnesDeLAgenda) abonne();
}

/** Prevenu a chaque changement : le Planning se remele, l'ecran et la rangee se redessinent. */
export function abonnerAuxEpreuves(abonne: () => void): () => void {
    abonnes.add(abonne);
    return () => { abonnes.delete(abonne); };
}

/** Prevenu quand ce que l'agenda du telephone doit porter change, et seulement alors. */
export function abonnerALAgendaDesEpreuves(abonne: () => void): () => void {
    abonnesDeLAgenda.add(abonne);
    return () => { abonnesDeLAgenda.delete(abonne); };
}

/**
 * Une lecture du widget Examens a abouti : ses sorties deviennent la memoire de l'etablissement. Un run
 * qui ne porte pas la liste ne touche a rien ; une lecture sans epreuve lisible garde la liste connue.
 * Ne leve pas : c'est un rafraichissement d'arriere-plan.
 */
export function enregistrerUneLecture(sorties: Readonly<Record<string, unknown>>, luLe: number): Promise<void> {
    const nouvelle = lireLesSorties(sorties, luLe);
    if (nouvelle === null) return Promise.resolve();
    const depuis = generation;
    return enFile(async () => {
        // Une deconnexion est passee depuis la fin du run : la liste appartient au compte qu'on a quitte.
        if (depuis !== generation) return;
        const dossier: unknown = await SecureStoreService.getColdData();
        const numero = numeroEtudiant(typeof dossier === 'object' && dossier !== null ? (dossier as { studentNumber?: unknown }).studentNumber : null);
        await changer(async () => {
            const lu = await lire();
            // Un trousseau illisible : on n'ecrase pas une liste qu'on n'a pas pu lire.
            if (lu.ok === false) return;
            if (!memeTitulaire(nouvelle, numero)) {
                // Le planning d'un autre compte reste ouvert dans la session d'Apogee : il ne se garde pas, et
                // une liste deja gardee du meme autre compte (un dossier pas encore lu a l'epoque) s'en va. Ni
                // la liste, ni rien de son contenu au journal.
                console.warn('[examens] le planning lu n est pas celui du compte connecte : ecarte');
                if (lu.memoire !== null && lu.memoire.titulaire !== null && numero !== null && lu.memoire.titulaire !== numero) {
                    courant = { code: getCodeEtablissementActif(), memoire: null };
                    await SecureStoreService.deleteExamens();
                }
                return;
            }
            // Une liste gardee d'un autre titulaire que le dossier ne sert de base a rien, meme quand cette
            // lecture n'a pas d'en-tete pour le dire.
            const base = lu.memoire !== null && lu.memoire.titulaire !== null && numero !== null && lu.memoire.titulaire !== numero ? null : lu.memoire;
            const memoire = retenir(base, nouvelle);
            courant = { code: getCodeEtablissementActif(), memoire };
            await SecureStoreService.saveExamens(memoire);
        });
    }).catch((erreur: unknown) => {
        console.warn(`[examens] lecture non gardee : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    });
}

/** La memoire est-elle vide pour cet etablissement ? Le widget relit alors la page sans attendre sa peremption. */
export async function aucuneLectureGardee(): Promise<boolean> {
    const lu = await lire();
    return lu.ok === true && lu.memoire === null;
}

/** Les epreuves des jours donnes, par jour, si le reglage les montre : instantane, sans reseau. */
export async function epreuvesDuPlanning(jours: readonly moment.Moment[]): Promise<Map<string, PlanningEvent[]>> {
    const [lu, visibles] = await Promise.all([lire(), lireLeReglage()]);
    if (lu.ok === false || lu.memoire === null || !visibles) return new Map();
    return epreuvesParJour(lu.memoire.epreuves, jours, textesDesEpreuves(), { couleur: COULEUR_DES_EPREUVES, point });
}

/**
 * Ce que la synchronisation ecrit dans l'agenda : les epreuves a venir, si le reglage les montre. `ok:
 * false` quand le trousseau a refuse — la synchronisation garde alors celles qu'elle avait posees.
 */
export function epreuvesASynchroniser(): Promise<{ ok: true; evenements: PlanningEvent[] } | { ok: false }> {
    return agenda();
}

/**
 * La deconnexion, ou la reinitialisation (`toutes`) : les epreuves du compte s'en vont — le suivant ne
 * doit pas retrouver les salles et le numero d'anonymat du precedent —, et le reglage revient a son
 * defaut avec la reinitialisation seulement.
 */
export function oublierLesEpreuves(options: { readonly toutes?: boolean } = {}): Promise<void> {
    generation += 1;
    return enFile(() => changer(async () => {
        if (options.toutes !== true) await SecureStoreService.deleteExamens();
        courant = { code: getCodeEtablissementActif(), memoire: null };
        if (options.toutes === true) {
            affichees = true;
            reglage = Promise.resolve();
            try {
                await AsyncStorage.removeItem(CLE_DU_REGLAGE);
            } catch {
                // Le reglage par defaut en memoire suffit : la prochaine ecriture le remplace.
            }
        }
    })).catch((erreur: unknown) => {
        // La deconnexion ne s'arrete pas pour ca : la memoire en cours est videe quoi qu'il arrive.
        console.warn(`[examens] oubli incomplet : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
    });
}

/** Le reglage « Epreuves dans le planning ». */
export async function choisirLAffichage(visibles: boolean): Promise<void> {
    await lireLeReglage();
    await enFile(() => changer(async () => {
        affichees = visibles;
        try {
            await AsyncStorage.setItem(CLE_DU_REGLAGE, JSON.stringify({ affichees: visibles }));
        } catch (erreur) {
            console.warn(`[examens] reglage non ecrit : ${erreur instanceof Error ? erreur.message : String(erreur)}`);
        }
    }));
}

/** La memoire de l'etablissement, suivie : `undefined` tant que le trousseau n'a pas repondu. */
export function useMemoireDesEpreuves(): MemoireDesEpreuves | null | undefined {
    const [memoire, setMemoire] = useState<MemoireDesEpreuves | null | undefined>(undefined);
    useEffect(() => {
        let vivant = true;
        const relire = () => {
            // Un trousseau refuse vaut « rien de garde » a l'ecran : l'ecran mene alors a Apogee.
            void lire().then((lu) => { if (vivant) setMemoire(lu.ok === true ? lu.memoire : null); });
        };
        relire();
        const desabonner = abonnerAuxEpreuves(relire);
        // Une bascule d'etablissement change la memoire lue : celle de l'autre, cloisonnee.
        SettingsManager.on('etablissement', relire);
        return () => {
            vivant = false;
            desabonner();
            SettingsManager.unsubscribe('etablissement', relire);
        };
    }, []);
    return memoire;
}

/** Le reglage, suivi, et le geste qui le change. */
export function useEpreuvesDansLePlanning(): [boolean, (visibles: boolean) => void] {
    const [visibles, setVisibles] = useState(affichees);
    useEffect(() => {
        let vivant = true;
        const relire = () => { void lireLeReglage().then((lu) => { if (vivant) setVisibles(lu); }); };
        relire();
        const desabonner = abonnerAuxEpreuves(relire);
        return () => { vivant = false; desabonner(); };
    }, []);
    const choisir = useCallback((actif: boolean) => { void choisirLAffichage(actif); }, []);
    return [visibles, choisir];
}
