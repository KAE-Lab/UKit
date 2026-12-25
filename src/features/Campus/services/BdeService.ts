/**
 * Les annonces de vie etudiante, lues dans la base de publication.
 *
 * Premiere fonctionnalite alimentee par la base (jalon 6-B). Elle etait, au jalon 6-A, la premiere
 * source migree vers un Blueprint : le fichier reste dans blueprints/ comme temoin du format, mais il
 * n'est plus le chemin de production. **Ce qui vient de notre base se lit avec le client de notre
 * base** — un Blueprint sert a parler a une source *tierce* dont on ne controle ni le format ni la
 * disponibilite, et pour notre propre table l'indirection n'acheterait rien.
 *
 * Le repli sur jsDelivr est parti avec la bascule, et c'est une decision : le depot `ukit-data` cesse
 * d'etre ecrit, donc un repli servirait du contenu perime — et surtout il masquait toute panne, ce
 * qui rendait « la source est morte » et « il n'y a rien a afficher » indistinguables a l'ecran. La
 * parite du cas annonces est retiree du harnais en meme temps.
 *
 * Voir docs/features/campus-vie-etudiante.md et docs/phase-6/6-b-supabase.md.
 */

import type { UkitFailure } from '../../../shared/aetherius';
import { ordonner } from '../../../shared/annonces/ordre';
import { contexteDeCiblage, estCible } from '../../../shared/ciblage';
import { dernieresLignes, lireLaSection } from '../../../shared/publication';
import type { AnnonceRow } from '../../../shared/supabase';
import { maintenant } from '../../../shared/services/Temps';
import { appliquerVisuel } from '../../../shared/visuels';
import { avecImage, estValide, projeterAnnonce, type BdeAnnonce } from './BdeMapping';

export type { BdeAnnonce } from './BdeMapping';

/**
 * Ce qu'un ecran recoit : une liste, ou un echec deja traduit.
 *
 * Forme calquee sur `BlueprintRun` du socle Aetherius — meme union discriminee, meme `UkitFailure`.
 * Une seule grammaire d'echec dans l'application, quel que soit ce qui a echoue.
 *
 * **Se teste avec `resultat.ok === false`, jamais avec `!resultat.ok`** : sans `strictNullChecks`,
 * TypeScript ne restreint pas une union sur la simple veracite du discriminant. Voir
 * shared/aetherius/runBlueprint.ts.
 */
export type BdeAnnoncesResult =
    | { readonly ok: true; readonly annonces: BdeAnnonce[] }
    | { readonly ok: false; readonly failure: UkitFailure };

/** Celles que cet appareil voit a cet instant : ni expirees, ni ciblees ailleurs. */
function visibles(lignes: readonly AnnonceRow[], instant: Date): BdeAnnonce[] {
    const contexte = contexteDeCiblage();
    return lignes
        .map(projeterAnnonce)
        .map((annonce) => avecImage(annonce, appliquerVisuel('annonce', annonce.id, annonce.image_url)))
        .filter((annonce) => estValide(annonce, instant) && estCible(annonce.ciblage, contexte));
}

const BdeService = {
    /**
     * Les annonces publiees, dans l'ordre ou le carrousel les montre a cet instant.
     *
     * L'ordre est celui de `shared/annonces/ordre.ts` — les epinglees, un creneau actif, la priorite,
     * une rotation par heure —, le module avec lequel la console montre « l'ordre vu a telle heure ».
     * Il ne depend pas de l'ordre ou la base rend les lignes : a rang egal, l'identifiant departage
     * avant la rotation. La requete ne trie donc pas.
     *
     * La peremption est filtree deux fois — par la politique de lecture, qui protege la donnee, et
     * par `estValide`, qui protegera l'affichage le jour ou la donnee viendra d'un cache local.
     *
     * Le ciblage (jalon 6.1-B) se filtre **ici**, pas dans la base : la base ne sait ni la version de
     * l'application, ni l'etablissement choisi, ni si l'appareil est un testeur — et c'est voulu,
     * l'appareil ne lui dit rien de lui (shared/ciblage). Les ecrans ignorent qu'un filtre existe.
     *
     * Les lignes viennent de la publication, relue au plus tous les quarts d'heure ; `force`, le geste de
     * tirer pour rafraichir, relit la base tout de suite.
     */
    fetchAnnonces: async (force = false): Promise<BdeAnnoncesResult> => {
        const lecture = await lireLaSection('annonces', force);
        if (lecture.ok === false) return lecture;

        // Une liste vide est un resultat, pas un echec : la base a bien repondu, elle n'a rien a
        // publier aujourd'hui. C'est la distinction que toute la Phase 6 existe pour rendre visible.
        // `maintenant()` suit la simulation de date : c'est ce qui rend une annonce expiree
        // verifiable sans attendre son echeance (docs/qualite.md).
        const now = maintenant();
        // Ordonner apres les filtres, et au meme instant : la rotation tourne chaque groupe de
        // « l'heure modulo sa taille », et le panneau de la console (console/src/pages/Annonces/
        // visibles.ts) ordonne lui aussi ce qui reste une fois la visibilite et le ciblage appliques.
        // Ordonner avant changerait la taille des groupes, donc l'ordre.
        return { ok: true, annonces: ordonner(visibles(lecture.lignes, now), now, (annonce) => annonce.ordre) };
    },

    /**
     * La derniere lecture ne portait-elle aucune annonce pour cet appareil ? Connu sans attendre : le
     * tableau de bord n'ouvre pas une section pour la retirer aussitot. Faux tant que rien n'a ete lu.
     */
    aucuneConnue: (): boolean => {
        const lignes = dernieresLignes('annonces');
        return lignes !== null && visibles(lignes, maintenant()).length === 0;
    },

    /**
     * Les annonces d'evenement que cet appareil voit, datees (lot 5), sans ordre : le Planning les range
     * par jour. Les memes filtres que la liste — la politique de lecture, la peremption, le ciblage — :
     * un evenement que l'appareil ne voit pas dans le Campus ne s'affiche pas dans son Planning.
     */
    fetchEvenements: async (): Promise<BdeAnnoncesResult> => {
        const lecture = await lireLaSection('annonces');
        if (lecture.ok === false) return lecture;

        const now = maintenant();
        const contexte = contexteDeCiblage();
        const evenements = lecture.lignes
            .filter((ligne) => ligne.type === 'evenement')
            .map(projeterAnnonce)
            .filter((annonce) => annonce.evenement !== undefined && estValide(annonce, now) && estCible(annonce.ciblage, contexte));
        return { ok: true, annonces: evenements };
    },
};

export default BdeService;
