/**
 * Quelle icone accompagne une ligne de description de cours.
 *
 * C'etait une regle **positionnelle** jusqu'au jalon 6-I — la premiere ligne un groupe, la deuxieme
 * un enseignant, la troisieme une salle — recopiee a l'identique dans la carte et dans la fiche. Elle
 * tenait tant que Celcat etait la seule source, parce que ce serveur sert toujours ses lignes dans
 * cet ordre. Avec un export iCalendar elle designe n'importe quoi : mesure sur appareil le
 * 2026-08-15, la salle `CD-O204` portait l'icone « groupe » et le type `TD` portait l'icone « lieu ».
 *
 * La regle est donc devenue une lecture du **contenu**, et elle n'a plus aucune notion de rang. La
 * salle se reconnait par le referentiel des lieux lui-meme — c'est-a-dire par la donnee
 * d'etablissement que ce jalon a introduite —, ce qui est plus sur que n'importe quel mot-cle : une
 * ligne qui designe un batiment connu **est** une ligne de salle.
 *
 * Les descriptions bordelaises rendent exactement les memes icones qu'avant, et un test le verrouille.
 *
 * Voir docs/features/planning.md et docs/phase-6/6-i-planning-universel.md.
 */

import { getLocations } from '../../../shared/locations/salles';
import type { NatureDeLigne } from '../services/PlanningAssembly';

export type IconeAnnotation = 'info-outline' | 'date-range' | 'room' | 'group' | 'person' | 'event-seat';

/** Une enumeration de semaines : `3,5-7,9-11,13-14`, ou `Semaines : 3-7`. */
const SEMAINES = /^([sS]emaines?\s*:?\s*)?[\d\s,\-]+$/;

/**
 * Un code de module : `COG7-CILAN`, `EMU9-EANGL`, `JPB1-OPTIQ`, `ESE7-INFS2`.
 *
 * Trois lettres, un chiffre, un tiret, cinq caracteres — **exactement** la forme mesuree, et pas une
 * approximation. Un motif plus large (`[A-Z]{2,4}\d?-[A-Z0-9]{3,8}`) attrape aussi les codes de
 * salle de l'INP, `CD-O204` en tete, et une salle prise pour un module reperd l'icone qu'on vient de
 * corriger.
 *
 * Present dans les descriptions iCalendar, absent de celles de Celcat — la ou le code d'UE vit dans
 * le titre du cours et non dans sa description.
 */
const CODE_MODULE = /^[A-Z]{3}\d-[A-Z0-9]{5}$/;

/**
 * Un nom d'enseignant : un patronyme en capitales, puis un prenom capitalise.
 *
 * `GAVOILLE Cyril` chez Celcat, `FARRELL Flora` chez ADE — les deux sources ecrivent la meme forme,
 * et c'est ce qui permet de la reconnaitre sans savoir de laquelle on vient.
 */
const ENSEIGNANT = /^[A-ZÀ-Ý][A-ZÀ-Ý'\- ]+\s+[A-ZÀ-Ý][a-zà-ÿ]/;

/**
 * Un enseignant nomme par sa civilite : `M. DUPONT`, `Mme MARTIN`. C'est la forme de PRONOTE, mesuree
 * le 2026-11-10 sur l'export de l'IUT de Bordeaux — un patronyme sans prenom, que le motif precedent
 * ne reconnait pas.
 */
const ENSEIGNANT_CIVILITE = /^(M\.|Mme|Mlle|Dr)\s+[A-ZÀ-Ý]/;

/**
 * Un champ que la source nomme et que la projection n'interprete pas (`Mémo : DS R5.real.09`,
 * IcsMapping.ts) : une information, pas un groupe. Une cle courte, puis ` : ` — les semaines, qui ont
 * la meme forme, sont reconnues avant.
 */
const CHAMP_NOMME = /^[^:]{2,24}\s:\s/;

/**
 * Les semaines d'un cours sans leur mot, pour que la fiche le dise dans la langue du telephone : Celcat
 * sert « 1 » ou « 3,5-7 », et un « 1 » seul sur sa ligne ne se comprenait pas.
 */
export function semainesDuCours(ligne: string): { texte: string; plusieurs: boolean } {
    const texte = ligne.replace(/^semaines?\s*:?\s*/i, '').trim().replace(/\s*,\s*/g, ', ');
    return { texte, plusieurs: /[,-]/.test(texte) };
}

/** Les mots qui trahissent une salle quand le referentiel ne la connait pas. */
function nommeUnLieu(ligne: string): boolean {
    const bas = ligne.toLowerCase();
    return (
        bas.includes('salle') ||
        bas.includes('bât') ||
        bas.includes('bat') ||
        bas.includes('amphi') ||
        bas.includes('cremi')
    );
}

/**
 * L'icone d'une ligne, deduite de ce qu'elle **dit**.
 *
 * L'ordre des tests compte, et il a ete corrige par un test plutot que devine :
 *
 *   1. une enumeration de semaines, qui ne ressemble a rien d'autre ;
 *   2. le **code de module**, avant la salle — le motif de salle d'un etablissement peut le
 *      reconnaitre par accident. Celui de Bordeaux, `([A-Z][0-9]+)`, trouve `B1` dans `JPB1-OPTIQ`,
 *      et `B1` est un vrai batiment bordelais : la ligne aurait porte l'icone d'un lieu. Le champ
 *      nomme d'une description PRONOTE suit, pour la meme raison (`Mémo : rendu en salle 101`) ;
 *   3. la salle, verifiee contre le referentiel lui-meme — c'est la seule forme qu'on sache confirmer
 *      contre une donnee plutot que contre une expression ;
 *   4. l'enseignant ;
 *   5. le groupe en repli, qui est ce que la source dit le plus souvent quand elle ne dit rien de
 *      particulier.
 */
export function iconeDAnnotation(ligne: string): IconeAnnotation {
    const texte = ligne.trim();
    if (texte === '') return 'info-outline';

    if (SEMAINES.test(texte)) return 'date-range';
    if (CODE_MODULE.test(texte)) return 'info-outline';
    if (CHAMP_NOMME.test(texte)) return 'info-outline';
    if (getLocations(texte).length > 0 || nommeUnLieu(texte)) return 'room';
    if (ENSEIGNANT.test(texte) || ENSEIGNANT_CIVILITE.test(texte)) return 'person';
    return 'group';
}

/**
 * L'ordre dans lequel une carte de cours montre ses lignes (7-J) : ce qu'on cherche d'abord vient en
 * premier. La salle, puis l'enseignant, puis le groupe, puis le reste ; les semaines ferment la
 * marche. La source sert ses lignes dans son ordre a elle, et la salle tombait en quatrieme position
 * sur six, au meme poids que le code d'UE (releve du 2026-11-05).
 */
const PRIORITE: Readonly<Record<IconeAnnotation, number>> = {
    room: 0,
    // La place d'une epreuve suit sa salle : c'est la seconde chose qu'on cherche devant l'amphi (lot 8).
    'event-seat': 0,
    person: 1,
    group: 2,
    'info-outline': 3,
    'date-range': 4,
};

export interface LigneDeCreneau {
    readonly texte: string;
    readonly icone: IconeAnnotation;
}

/** L'icone d'une ligne dont la source a dit la nature. */
const ICONE_DE_NATURE: Readonly<Record<NatureDeLigne, IconeAnnotation>> = {
    salle: 'room',
    enseignant: 'person',
    information: 'info-outline',
    place: 'event-seat',
};

/**
 * Les lignes d'un cours, rangees par importance et sans doublon.
 *
 * Le lieu d'un rendez-vous du telephone d'abord, s'il en a un : c'est un lieu, quoi qu'il dise. Une
 * ligne servie deux fois par la source — Celcat repete l'enseignant quand il est aussi le
 * responsable — ne s'affiche qu'une fois. A priorite egale, l'ordre de la source tient.
 *
 * `natures` vient de la projection quand la source nomme ses champs (PRONOTE) : une ligne qu'elle
 * couvre prend l'icone de sa nature, les autres se devinent comme avant.
 */
export function lignesDuCreneau(
    description: string | undefined,
    lieu?: string,
    natures?: Readonly<Record<string, NatureDeLigne>>,
): LigneDeCreneau[] {
    const vues = new Set<string>();
    const lignes: { texte: string; icone: IconeAnnotation; rang: number }[] = [];
    const ajouter = (brut: string, icone?: IconeAnnotation) => {
        const texte = brut.trim();
        if (texte === '' || vues.has(texte)) return;
        vues.add(texte);
        const nature = natures?.[texte];
        lignes.push({ texte, icone: icone ?? (nature === undefined ? iconeDAnnotation(texte) : ICONE_DE_NATURE[nature]), rang: lignes.length });
    };
    if (lieu !== undefined) ajouter(lieu, 'room');
    for (const ligne of (description ?? '').split('\n')) ajouter(ligne);
    return lignes
        .sort((a, b) => PRIORITE[a.icone] - PRIORITE[b.icone] || a.rang - b.rang)
        .map(({ texte, icone }) => ({ texte, icone }));
}

/**
 * La pastille d'un cours : son type, ou `null` quand il n'en a pas a dire. Une epreuve de l'emploi du
 * temps dont la source ne donne pas de type (Bordeaux Montaigne) prend le libelle de celles d'Apogee, que
 * l'appelant traduit : ce module ne lit pas `Translator`.
 */
export function pastilleDuCours({ category, subject, epreuve, source }: {
    readonly category: string;
    readonly subject: string;
    readonly epreuve?: string;
    readonly source?: 'telephone';
}, libelleDEpreuve: string): string | null {
    if (category !== '') return category === subject ? null : category;
    return epreuve !== undefined && source !== 'telephone' ? libelleDEpreuve : null;
}
