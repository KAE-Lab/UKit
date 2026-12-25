# Campus — socle et tableau de bord

L'onglet Campus regroupe tout ce qui concerne la vie sur le campus, en quatre sous-domaines
documentés séparément :

| Sous-domaine | Document |
|---|---|
| Restaurants universitaires | [campus-crous.md](campus-crous.md) |
| Bibliothèques universitaires | [campus-bibliotheques.md](campus-bibliotheques.md) |
| Salles libres | [campus-salles-libres.md](campus-salles-libres.md) |
| Annonces (section « Vie étudiante » jusqu'au 2026-08-30) | [campus-vie-etudiante.md](campus-vie-etudiante.md) |

Le présent document décrit ce qu'ils **partagent** : le tableau de bord, le socle de liste, les hooks
communs et les services transverses.

## Parcours utilisateur

L'onglet ouvre sur un **tableau de bord** composé de quatre sections empilées, chacune présentant un
aperçu horizontal de son domaine et un bouton « voir tout » menant à l'écran de liste complet. Les
sections sont ordonnées par priorité éditoriale : annonces, restaurants, bibliothèques, salles libres.

Chaque écran de liste offre la même mécanique : recherche textuelle, filtre par catégorie accessible
depuis l'en-tête, mise en favori, tri automatique (favoris d'abord, puis par distance).

## Le tableau de bord

[`CampusDashboard.tsx`](../../src/features/Campus/Dashboard/CampusDashboard.tsx) est délibérément
mince : il pose l'en-tête animé, résout **une seule fois** la position de l'utilisateur, transmet les
coordonnées à ses sections, lit **une seule fois** les annonces, et porte le tirer-pour-rafraîchir.

```text
CampusDashboard
  ├─ useCampusPosition()                      la position, partagée avec les listes
  ├─ useRafraichissementTableauDeBord()       le tirer : une revision, un spinner (rafraichissement.tsx)
  ├─ EnTeteDOnglet                            l'en-tête fixe, la teinte de Campus, le fondu du contenu (7-J)
  └─ Reanimated.ScrollView + RefreshControl
       └─ AnnoncesDuTableauProvider           useBdeAnnonces(), lu une fois (annonces.tsx)
            ├─ BdeSection                     les annonces du contexte
            ├─ CrousSection      (lat, lon)   useCrousRestaurants()     + cartes spéciales
            ├─ LibrarySection    (lat, lon)   useNearbyLibraries()      + cartes spéciales, bandeau si partiel
            └─ FreeRoomSection   (lat, lon)   CampusDataManager         + cartes spéciales
```

**Chaque section charge ses propres données.** C'est une entorse assumée au principe « un composant
ne va pas chercher ses données » ([conventions.md](../conventions.md)) : elle rend les sections
indépendantes et permet à l'une d'échouer sans priver l'utilisateur des trois autres. **Les annonces
font exception depuis 7-I** : elles vivent aussi dans les carrousels de lieux, en cartes spéciales, et
le tableau de bord les lit une fois pour les quatre sections
([`annonces.tsx`](../../src/features/Campus/Dashboard/annonces.tsx)). La position,
elle, est mutualisée — c'est la ressource coûteuse et intrusive, on ne la demande qu'une fois, et
depuis 6.1-C une fois **pour tout le Campus** : les listes lisent la même résolution que le tableau de
bord ([`useCampusLocation`](#usecampuslocation)).

**Ce qui se rejoue, et quand** — décidé en 6.1-C, parce que l'onglet ne se démonte jamais et qu'un
contenu publié ne l'atteignait qu'au lancement suivant
([defauts-fonctionnels.md](../defauts-fonctionnels.md)) :

| Source | Au retour au premier plan | Au tirer | Pourquoi |
|---|---|---|---|
| les annonces (notre base) | **relues** | relues | une requête légère, et c'est là qu'une publication doit arriver |
| restaurants, bibliothèques, salles libres (sources tierces) | gardent leur contenu | **relues** | quatre appels réseau silencieux à chaque bascule d'application seraient un arbitrage produit, pas un correctif |

Le tirer-pour-rafraîchir vit dans
[`Dashboard/rafraichissement.tsx`](../../src/features/Campus/Dashboard/rafraichissement.tsx) : le
tableau de bord bouscule une `revision` que chaque hook de section prend en dépendance, chaque
section déclare sa lecture en vol, et le spinner tombe quand plus aucune ne l'est. Une relecture qui
a déjà quelque chose à montrer **ne repasse pas par l'attente** : le contenu reste, puis change —
c'est ce que rend `enCours` à côté de `loading` dans les hooks. Le « retour au premier plan » est le
vrai, après un passage en arrière-plan : un centre de contrôle tiré ou une invite système n'en est
pas un ([`shared/services/premierPlan.ts`](../../src/shared/services/premierPlan.ts)).

**Une section et sa liste complète partagent leur hook.** Le carrousel du tableau de bord et l'écran
dédié lisent la même source avec la même machinerie — chargement, échec, nouvel essai. L'écrire une
fois évite qu'ils divergent : c'est le motif posé par `useBdeAnnonces` en
[6-B](../phase-6/6-b-supabase.md), étendu aux restaurants et aux bibliothèques en
[6-D](../phase-6/6-d-campus.md). Un échec reste **discret** sur le tableau de bord — le carrousel
disparaît, le journal dit pourquoi — et **explicite** sur l'écran dédié, qui a la place de le dire.

Chaque section suit le même gabarit : un titre, un bouton « voir tout », une liste horizontale de
cartes, et un squelette à la forme de ses cartes pendant qu'elle charge.

![Le tableau de bord du Campus : les annonces en tête, puis les restaurants en carrousel, chacun avec sa distance et ses horaires](../screenshots/campus-dashboard.png)

## Une section vide dit pourquoi, et propose un geste

Un carrousel sans carte n'affichait **rien du tout** : un en-tête de section, son chevron, et le vide
en dessous. Ça se lit comme une application cassée — d'autant que la cause la plus fréquente est un
**filtre**, donc quelque chose que l'utilisateur a posé lui-même et peut défaire.
[`SectionEtatVide`](../../src/features/Campus/Dashboard/components/SectionEtatVide.tsx) distingue
trois causes, et surtout trois **gestes** :

| Cause | Ce qui s'affiche | Le geste |
|---|---|---|
| le filtre masque tout | « Tout est masqué par ton filtre. » | **Tout afficher**, ici même |
| la source a échoué | une **carte en panne**, au gabarit des cartes de la section : le titre de la famille d'échec, « Service indisponible », et sa phrase | **Réessayer** si la famille le justifie, sinon **Voir tout** vers l'écran dédié |
| il n'y a légitimement rien | « Aucun restaurant à proximité. » | aucun — il n'y en a pas |

La décision du tableau de bord ne change pas : **ce n'est pas ici qu'on explique une panne**, c'est
sur l'écran dédié, où vivent le message complet et le bouton Réessayer. Mais ne rien afficher n'était
pas « rester discret », c'était laisser croire à un bug. La ligne renvoie donc là où l'explication se
trouve.

Le bouton Réessayer n'apparaît que si la famille d'échec est réessayable : c'est la table de
[`failures.ts`](../../src/shared/aetherius/failures.ts) qui décide, pas la section.

Le filtre et l'absence sont une [`CampusNotice`](../../src/features/Campus/components/CampusLayoutComponents.tsx) —
le bandeau de couverture partielle, généralisé quand ce second usage est apparu. C'est une **ligne**,
pas un état plein écran : elle laisse la place à la donnée, alors qu'un `EmptyState` **est** l'écran.

**La panne, elle, est une carte depuis 7-I**
([`CarteEnPanne`](../../src/features/Campus/Dashboard/components/CarteEnPanne.tsx)). Une ligne de
36 points à la place d'un carrousel de 260 faisait remonter tout ce qui était dessous, puis
redescendre au Réessayer. La carte en panne prend le gabarit de la carte qu'elle remplace — une
carte de lieu, ou une affiche pour les annonces — en se posant sur le corps masqué de la vraie
carte, rendu invisible : la hauteur est la même par construction. Son visuel porte le filigrane du
nuage barré, à six pour cent ; la carte entière est le geste, et son libellé s'écrit à la place de
l'étoile. Un filtre et une absence restent une ligne : l'un est un geste de l'utilisateur, l'autre
la géographie ([theme.md](../theme.md#le-mouvement)).

## Le mouvement du tableau de bord

L'écran fondateur du vocabulaire du mouvement ([7-I](../phase-7/7-i-releve-et-vocabulaire.md)) : ce
qui y est décidé fait règle pour les autres écrans ([theme.md](../theme.md#le-mouvement)). Le relevé
de ce qui sautait, avant, est dans [inventaire-mouvement.md](../inventaire-mouvement.md#5-le-tableau-de-bord-campus--ce-qui-saute).

- **Une section garde sa hauteur.** Elle attend sous un squelette à la forme exacte de ses cartes
  ([`SqueletteDeCarrousel`](../../src/features/Campus/Dashboard/components/SqueletteDeCarrousel.tsx)),
  bâti avec les composants des vraies cartes en mode masque et balayé d'un reflet ; ses cartes le
  remplacent, et une panne prend le même gabarit.
- **Les données sont prêtes avant le premier rendu.** Une section de lieux attend sa source, ses
  favoris, son filtre et la première lecture des annonces : triées sans les favoris, ses cartes se
  retriaient sous les yeux ; une carte spéciale arrivée après coup poussait tout le carrousel.
- **Les cartes entrent en cascade**, décalées de 40 ms par rang, et **une section qui change de
  hauteur fait glisser les suivantes** au ressort de l'application
  ([`SectionDuTableau`](../../src/features/Campus/Dashboard/components/SectionDuTableau.tsx)). La
  section des annonces, quand la base n'a rien, se retire en fondu au lieu de disparaître d'un coup ; et
  si la dernière lecture connue était déjà vide, elle ne paraît pas du tout, ni titre ni squelette, le
  temps de la suivante ou si elle échoue.
- **L'en-tête et le défilement sont en Reanimated**, sur le fil de l'interface. Depuis 7-J, c'est
  l'en-tête partagé des onglets ([`EnTeteDOnglet`](../../src/shared/ui/EnTeteDOnglet.tsx)) : fixe,
  et le contenu passe dessous en fondu (deuxième passe) ; il s'écrivait sous l'heure du téléphone. Le calage iOS du tirer-pour-rafraîchir —
  l'en-tête en retrait de contenu — et le spinner du système sont gardés tels quels.

## Les cartes spéciales

Une annonce choisit ses carrousels dans la console, par ses `emplacements`
([campus-vie-etudiante.md](campus-vie-etudiante.md)). Dans un carrousel de lieux, elle est une
**carte spéciale** : placée **en tête**, dans l'ordre que `ordonner()` a donné aux annonces, et rendue
**au gabarit de ses voisines** — la largeur d'une carte de lieu et son visuel de 160 points, l'image en
« couvrir » autour de sa focale, le badge de son type, le kicker et le titre. Les cartes d'une section
ont la même hauteur, et c'est ce qui a tranché contre le cadre 4:5 de l'aperçu de la console
(décision du 2026-09-26).

- Elle ouvre la **fiche** de l'annonce, comme partout ; c'est la fiche qui porte le lien d'un partenaire.
- Elle compte une **impression**, un lieu jamais : la mesure lit l'annonce d'un élément, et rien pour
  un lieu ([`carrouselMixte.ts`](../../src/features/Campus/Dashboard/carrouselMixte.ts)).
- Elle n'est **jamais seule** : une section sans lieu à montrer dit pourquoi, et une annonce à la place
  ferait croire à un contenu de la section.

La composition vit une fois, dans
[`CarrouselDeLieux`](../../src/features/Campus/Dashboard/components/CarrouselDeLieux.tsx) ; la section
garde ses lieux, filtrés et triés, et la carte d'un lieu.

## Le socle de liste

[`CampusListLayout.tsx`](../../src/features/Campus/components/CampusListLayout.tsx) est le composant
générique dont dérivent les trois écrans de liste (CROUS, bibliothèques, salles libres). Il porte
l'intégralité de la mise en page commune :

| Responsabilité | Détail |
|---|---|
| Liste | `Animated.FlatList` avec rembourrage de zone sûre et de barre d'onglets |
| Chargement | indicateur centré tant que `loading` est vrai |
| Recherche | barre flottante en bas (`CampusSearchBar`), optionnelle via `hasSearch` — et **affichée seulement s'il y a quelque chose à chercher** |
| Filtres | icône dans l'en-tête + modale (`CampusFilterModal`), affichées si `filterOptions` est non vide |
| État vide | `CampusListEmptyState` dans un [`ScreenState`](../../src/shared/ui/ScreenState.tsx), dont le message distingue « aucune donnée » de « aucun résultat pour ce filtre » |
| Grille | `numColumns` optionnel, une colonne par défaut. Les annonces rangent leurs affiches à deux par rangée ; les listes de lieux restent une carte par rangée |
| Défilement | `onAnimatedScroll` transmis, pour l'animation d'en-tête ([navigation.md](../navigation.md)) |

L'écran consommateur ne fournit que la donnée déjà filtrée, son `renderItem`, et le **couple
titre + message** de son état vide. Un nouvel écran de liste Campus **doit** passer par ce composant :
c'est ce qui garantit que les quatre listes se comportent identiquement.

### La barre de recherche, et quand elle n'est pas là

Elle reste **flottante en bas**, à portée de pouce. Ce qui la rendait discrète n'était pas sa hauteur
mais sa couleur : elle prenait `greyBackground`, c'est-à-dire un fond, et un champ de la couleur d'un
fond ne se voit pas. Elle porte désormais la surface d'une carte, un filet et l'ombre partagée — un
objet **posé sur** la liste plutôt qu'un creux dedans. Depuis le 2026-08-30, elle partage **le fond
et le gabarit des pieds d'action flottants**
([`PiedFlottant`](../../src/shared/ui/PiedFlottant.tsx)) : la **fumée de flou** — le contenu
transparaît flouté et s'estompe sans couture —, la hauteur 50, et **l'assise de la barre
d'onglets** (`inset − 15`, plancher `sm`), jugée parfaite sur appareil et qui fait loi pour tous les
flottants. La zone sûre entière a été essayée entre les deux : les objets remontaient trop et
laissaient un trou dessous.

**Deux choses la séparent du clavier, et il faut les deux.** Le clavier d'iOS est posé *par-dessus*
l'application, avec des coins supérieurs arrondis et un fond qui laisse passer ce qu'il y a derrière :
sans une **dalle opaque** de la couleur de la page, à la hauteur exacte du clavier, ce sont les cartes
de la liste qui apparaissent dans ces coins. Elle est rendue **hors** du `KeyboardAvoidingView`, qui
translate ses enfants vers le haut — une dalle qui monterait avec eux ne couvrirait justement pas la
zone du clavier. Et la marge de zone sûre, qui ne sert qu'à dégager l'indicateur d'accueil, tombe
quand le clavier est ouvert : le clavier le masque déjà, et la garder laissait un ruban de vingt
points qu'on lit comme un trou. Sous Android la fenêtre se redimensionne, rien de tout cela ne se
produit, et le mécanisme y est explicitement inactif.

Elle n'apparaît qu'à partir d'un **seuil d'éléments** (`seuilRecherche`, 4 par défaut — le double,
8, pour la grille d'annonces à deux par rangée) **ou** si une requête est saisie, et le rembourrage
de pied de liste suit la même condition. Le seuil a remplacé le simple « liste non vide » le
2026-08-30 : chercher parmi trois cartes n'apporte rien, et la fumée de la barre n'a rien à voiler
sur une liste qui tient à l'écran — elle flottait sur un aplat nu. La seconde moitié reste non
négociable : taper une recherche sans résultat ferait disparaître le champ, et avec lui la croix qui
l'efface — on serait enfermé.

Un cas se distingue et il est délibéré : quand la **couverture est partielle** et la liste vide, le
bandeau `CampusPartialNotice` reste affiché au-dessus de l'état vide. Il vivait dans l'en-tête de la
liste, qui n'existe plus dans ce cas ; le taire ferait passer « on n'a pas pu tout interroger » pour
« il n'y a rien ».

> **Capture attendue** — `campus-liste-filtres.png` : la modale de filtres ouverte sur un écran de
> liste.
>
> **Capture attendue** — `campus-liste-vide.png` : l'état vide d'une liste dont le filtre ne renvoie
> rien.

[`useCampusListHeader.tsx`](../../src/features/Campus/components/hooks/useCampusListHeader.tsx)
complète le dispositif en installant l'icône de filtre dans l'en-tête, colorée différemment quand un
filtre est actif, et animée comme le reste de l'en-tête via `globalScrollValues`.

[`CampusCard.tsx`](../../src/features/Campus/components/CampusCard.tsx) est la carte de base des
**lieux** : image ou visuel de repli, titre, sous-titre, badge de distance, étoile de favori,
contenu libre en enfant. Les trois types de lieux (restaurant, BU, bâtiment) l'habillent
différemment ; les annonces, qui affichent des affiches 1:1 et non des photos de lieux, ont leur
propre carte ([campus-vie-etudiante.md](campus-vie-etudiante.md)).

Depuis le jalon [6-K](../phase-6/6-k-socle-visuel.md), sa **surface** vient de
[`Card`](../../src/shared/ui/Card.tsx) et son corps se compose de
[`MetaRow`](../../src/shared/ui/MetaRow.tsx) et [`Badge`](../../src/shared/ui/Badge.tsx) : la même
déclaration était écrite six fois. Ce qui reste propre à Campus — la distance à pied formatée,
l'affluence d'une bibliothèque, le titre et son étoile — vit dans
[`CampusCardParts.tsx`](../../src/features/Campus/components/CampusCardParts.tsx), et **pas** dans le
socle : celui-ci n'a aucune raison de connaître les bibliothèques.

## Les hooks partagés

### `useCampusLocation`

[`useCampusLocation.ts`](../../src/features/Campus/hooks/useCampusLocation.ts) — obtient la position
de l'utilisateur, avec une stratégie en trois temps :

1. la permission en avant-plan se **lit** (`getForegroundPermissionsAsync`), et ne se **demande** que
   si personne n'a encore répondu (`undetermined`) ;
2. `getLastKnownPositionAsync()` d'abord — instantané, suffisant pour calculer une distance à
   quelques centaines de mètres près ;
3. `getCurrentPositionAsync({ accuracy: Balanced })` seulement si aucune position récente n'existe.

**Sans position, aucune position** — décision du propriétaire du produit, le 2026-11-10. Une
permission refusée ou une lecture qui échoue rendent `null`, et rien ne s'affiche à la place d'une
distance. Jusque-là, le repli était le centre de Talence (44.8048, −0.5954), choisi pour garder les
listes triées sur un émulateur ou sans permission ; mais la distance comptée depuis lui s'affichait
comme celle de l'étudiant (« 360 m » de l'A28, vu à l'audit du lot 1), ce qui est faux pour quiconque
n'est pas au milieu de Talence. Les listes restent peuplées : seuls la distance et l'ordre de proximité
disparaissent ([`ordreDesLieux`](../../src/features/Campus/services/ordreDesLieux.ts)).

**Un refus ne se redemande pas.** La permission était redemandée à chaque visite du Campus, et
Android 9 reposait la question tant que « Ne plus demander » n'était pas coché. Expo retient qu'une
demande a eu lieu (`denied` et non plus `undetermined`), ce qui donne la règle sans clé de stockage à
nous ; iOS ne repose jamais la question de lui-même. Une permission accordée ensuite dans les réglages
du système se lit à la visite suivante.

**La résolution est partagée** depuis 6.1-C : la dernière position vaut cinq minutes pour toutes
les instances du hook — tableau de bord et listes —, et une résolution en vol est rendue telle quelle
à qui la demande en même temps. Chaque écran de liste demandait la sienne à l'ouverture : une
permission vérifiée et une lecture GPS par écran, pour une valeur qui n'avait pas bougé. Une absence
n'est jamais gardée : la visite suivante relit la permission et la position, sans les redemander.

[`useCampusPosition.ts`](../../src/features/Campus/hooks/useCampusPosition.ts) rend trois états :
non résolue (les lectures attendent), résolue sans coordonnées (elles partent sans distance), résolue
avec. Un hook de données qui attendait des coordonnées attendrait pour toujours un étudiant sans
position : c'est la raison de l'indicateur `resolue`.
### `useFavorites`

[`useFavorites.ts`](../../src/features/Campus/hooks/useFavorites.ts) — liste d'identifiants persistée
sous la clé passée en paramètre (`crous_favorites`, `library_favorites`, `freeroom_favorites`).
Rechargée à chaque prise de focus (`useFocusEffect`), pour qu'un changement fait sur l'écran de détail
soit visible au retour sur la liste.

### `useSavedFilter`

[`useSavedFilter.ts`](../../src/features/Campus/hooks/useSavedFilter.ts) — filtre courant persisté,
chargé une fois au montage. Retourne un couple `[valeur, setter]` façon `useState`, ce qui rend son
adoption transparente.

## Services transverses

| Service | Rôle |
|---|---|
| [`CampusApiService.ts`](../../src/features/Campus/services/CampusApiService.ts) | Celcat côté salles : liste des salles (`resType=102`), reconstruction des bâtiments, occupation d'une journée |
| [`CampusDataManager.ts`](../../src/features/Campus/services/CampusDataManager.ts) | manager observable : liste des bâtiments en cache 7 jours |
| [`CrousService.ts`](../../src/features/Campus/services/CrousService.ts) | API Croustillant |
| [`LibraryService.ts`](../../src/features/Campus/services/LibraryService.ts) | API Affluences |
| [`BdeService.ts`](../../src/features/Campus/services/BdeService.ts) | annonces de la [base de publication](../backend.md) |
| [`FreeRoomService.ts`](../../src/features/Campus/services/FreeRoomService.ts) | contrats des salles libres |
| [`distance.ts`](../../src/features/Campus/services/distance.ts) | la distance à vol d'oiseau (Haversine), pure — partagée par les restaurants, les bibliothèques et les salles libres |
| [`distance.test.ts`](../../src/features/Campus/services/distance.test.ts) | ses tests, joués par `npm test` |
| [`ordreDesLieux.ts`](../../src/features/Campus/services/ordreDesLieux.ts) · [`ordreDesLieux.test.ts`](../../src/features/Campus/services/ordreDesLieux.test.ts) | pur : l'ordre des listes et des carrousels — favoris, distance connue, nom |

## Décisions de conception

**La distance est toujours recalculée localement.** Les fournisseurs renvoient parfois une distance,
mais relative à leur propre point de référence. Une formule de Haversine locale est appliquée dans les
trois services concernés, à partir de la position réelle. Sans position, aucune distance, pas même
celle du fournisseur, qui ne sert de repli que pour un site sans coordonnées.

**Le tri est uniforme** sur les trois listes et les trois carrousels
([`ordreDesLieux`](../../src/features/Campus/services/ordreDesLieux.ts)) : favoris d'abord, puis les
distances connues du plus proche au plus lointain, puis le nom. Sans position, c'est l'ordre
alphabétique, qui ne prétend rien. Une distance inconnue comptait pour zéro jusqu'au 2026-11-10, et un
lieu sans coordonnées passait devant le plus proche. Le tri est appliqué dans un `useMemo` avant le
filtrage, jamais dans le rendu.

**Le carrousel suit la carte qu'on étoile** (deuxième passe de 7-J) : elle remonte en tête du tri, et
le carrousel, resté où il était, la perdait de vue. `useFavorites` retient le dernier ajout
(`dernierAjout`, avec un rang pour distinguer deux ajouts du même lieu), et
[`CarrouselDeLieux`](../../src/features/Campus/Dashboard/components/CarrouselDeLieux.tsx) défile
jusqu'à son rang (`rangDuLieu`, cartes spéciales comprises), une fois par geste. Retirer un favori ne
déplace pas le carrousel.

**Aucune donnée Campus n'est mise en cache**, à l'exception de la liste des bâtiments. Affluence,
menus, annonces et occupation sont rechargés à chaque montage : une valeur périmée serait pire qu'un
temps de chargement.

## Vérifier

- Ouvrir l'onglet Campus avec la géolocalisation autorisée : les quatre sections doivent se remplir,
  les distances être plausibles.
- Refuser la géolocalisation : les listes doivent rester peuplées, **sans aucune pastille de
  distance**, rangées par nom après les favoris. Quitter le Campus et y revenir : la permission ne se
  redemande pas (Android 9 compris). L'accorder dans les réglages du système : les distances
  reviennent à la visite suivante.
- Mettre un élément en favori depuis la liste, revenir au tableau de bord : l'étoile doit être à jour.
- Appliquer un filtre, quitter l'écran, y revenir : le filtre doit être conservé.
- **Appliquer un filtre qui ne laisse rien, puis revenir au tableau de bord** : la section doit dire
  que tout est masqué et proposer « Tout afficher ». Toucher le bouton doit **repeupler le carrousel
  immédiatement**. C'est la sonde du défaut corrigé le 2026-08-21
  ([defauts-fonctionnels.md](../defauts-fonctionnels.md)) : le tableau de bord est un onglet qui ne se
  démonte jamais, et il restait sur le filtre lu au lancement de l'application.
- Réseau coupé depuis le [menu flottant](../qualite.md) — pas le mode avion, qui coupe aussi Metro :
  chaque section doit afficher un état vide propre, sans plantage.
- Sur une liste (CROUS, BU, salles libres) : réseau coupé, la **barre de recherche doit disparaître** ;
  réseau rétabli, elle revient ; une recherche sans résultat la laisse en place, croix comprise.
- Comparer l'écran d'une liste hors ligne et celui d'une recherche sans résultat : **ils doivent être
  différents**, jusqu'à la teinte du carré d'icône — rouge pâle pour la panne, gris pour l'absence.
  S'ils se ressemblent, la vérification n'a rien vérifié.
- Sur une recherche sans résultat, toucher **« Tout afficher »** : la requête et le filtre doivent se
  retirer ensemble et la liste revenir entière.
- Clavier ouvert sur une liste, dans les **deux thèmes** : aucune zone découverte entre la barre de
  recherche et le clavier, y compris dans ses coins supérieurs arrondis.

## Limites connues

- **Quatre chargements réseau concurrents au montage du tableau de bord**, chacun potentiellement
  multiple (les bibliothèques lancent trois requêtes de découverte depuis 6.1-C — douze avant —, plus
  une par site pour l'affluence). L'onglet reste le plus coûteux de l'application au démarrage.
- **`CampusListLayout` désactive la règle `complexity`** : le composant accumule les options.
- **La position partagée vaut cinq minutes.** Un étudiant qui change de quartier pendant ce délai
  garde ses distances d'avant jusqu'à la prochaine résolution ; c'est le prix d'une seule lecture GPS
  pour tout l'onglet.

## Carte des fichiers

| Fichier | Rôle |
|---|---|
| [`Dashboard/CampusDashboard.tsx`](../../src/features/Campus/Dashboard/CampusDashboard.tsx) | écran d'onglet : défilement Reanimated, position partagée, tirer-pour-rafraîchir, empilement des sections |
| [`Dashboard/annonces.tsx`](../../src/features/Campus/Dashboard/annonces.tsx) | les annonces du tableau de bord, lues une fois pour leur section et les cartes spéciales ; si leur première lecture est faite (7-I) |
| [`Dashboard/carrouselMixte.ts`](../../src/features/Campus/Dashboard/carrouselMixte.ts) · [`carrouselMixte.test.ts`](../../src/features/Campus/Dashboard/carrouselMixte.test.ts) | pur : les cartes spéciales d'un carrousel, leur place en tête, jamais seules, et l'annonce qu'un élément montre (7-I) |
| [`Dashboard/components/SectionDuTableau.tsx`](../../src/features/Campus/Dashboard/components/SectionDuTableau.tsx) | l'enveloppe d'une section : son reflux au ressort quand une voisine change de hauteur, sa sortie en fondu (7-I) |
| [`Dashboard/components/gabarits.ts`](../../src/features/Campus/Dashboard/components/gabarits.ts) | les mesures des cartes du tableau de bord, en un seul endroit : largeurs d'une carte de lieu et d'une affiche, hauteur du visuel (7-I) |
| [`Dashboard/components/SqueletteDeCarrousel.tsx`](../../src/features/Campus/Dashboard/components/SqueletteDeCarrousel.tsx) | les squelettes des deux carrousels, lieux et affiches, bâtis avec les briques des vraies cartes ; le corps masqué d'une carte de lieu (7-I) |
| [`Dashboard/components/CarteEnPanne.tsx`](../../src/features/Campus/Dashboard/components/CarteEnPanne.tsx) | la panne d'une section, au gabarit de ses cartes : filigrane, titre de la famille, phrase, geste (7-I) |
| [`Dashboard/components/CarrouselDeLieux.tsx`](../../src/features/Campus/Dashboard/components/CarrouselDeLieux.tsx) | le carrousel d'une section de lieux et ses cartes spéciales en tête, avec leurs impressions (7-I) |
| [`Dashboard/rafraichissement.tsx`](../../src/features/Campus/Dashboard/rafraichissement.tsx) | le tirer-pour-rafraîchir : la révision que les sections prennent en dépendance, les lectures en vol qu'elles déclarent, le spinner qui les attend |
| [`Dashboard/components/BdeSection.tsx`](../../src/features/Campus/Dashboard/components/BdeSection.tsx) | section annonces : le carrousel d'affiches 4:5, son squelette, sa panne, son absence quand la base n'a rien |
| [`Dashboard/components/CrousSection.tsx`](../../src/features/Campus/Dashboard/components/CrousSection.tsx) | section restaurants |
| [`Dashboard/components/CrousSectionCard.tsx`](../../src/features/Campus/Dashboard/components/CrousSectionCard.tsx) | carte large d'un restaurant dans le carrousel du tableau de bord |
| [`Dashboard/components/LibrarySection.tsx`](../../src/features/Campus/Dashboard/components/LibrarySection.tsx) | section bibliothèques : liste + affluence par site |
| [`Dashboard/components/LibrarySectionCard.tsx`](../../src/features/Campus/Dashboard/components/LibrarySectionCard.tsx) | carte d'une BU avec son indicateur d'affluence |
| [`Dashboard/components/FreeRoomSection.tsx`](../../src/features/Campus/Dashboard/components/FreeRoomSection.tsx) | section salles libres : déclenche le chargement des bâtiments si le cache est vide, ou au tirer ; « Réessayer » relit la source |
| [`Dashboard/components/FreeRoomSectionCard.tsx`](../../src/features/Campus/Dashboard/components/FreeRoomSectionCard.tsx) | carte d'un bâtiment |
| [`Dashboard/components/SectionEtatVide.tsx`](../../src/features/Campus/Dashboard/components/SectionEtatVide.tsx) | ce qu'une section montre quand son carrousel n'a rien : une ligne pour un filtre ou une absence, une carte pour une panne |
| [`Dashboard/components/CarrouselDeSection.tsx`](../../src/features/Campus/Dashboard/components/CarrouselDeSection.tsx) | le carrousel des quatre sections, aimanté au pas des cartes — le même bloc était écrit quatre fois (6.2.x) ; depuis 7-D, il passe à sa liste le couple de visibilité de la mesure des impressions |
| [`components/CampusListLayout.tsx`](../../src/features/Campus/components/CampusListLayout.tsx) | socle générique des écrans de liste : liste, recherche, filtres, états, et depuis 7-D le couple de visibilité de la mesure |
| [`components/CampusLayoutComponents.tsx`](../../src/features/Campus/components/CampusLayoutComponents.tsx) | `CampusSearchBar`, `CampusFilterModal`, `CampusListEmptyState`, `CampusFailureNotice`, `CampusPartialNotice` |
| [`components/CampusCard.tsx`](../../src/features/Campus/components/CampusCard.tsx) | carte de base commune aux trois types de lieux ; sa surface vient de `shared/ui/Card` |
| [`components/CampusCardParts.tsx`](../../src/features/Campus/components/CampusCardParts.tsx) | `CardTitleRow` (titre + étoile), `DistanceBadge` (distance formatée), `LibraryStatusRow` (état et jauge d'affluence) — du domaine Campus, partagé entre la liste et le tableau de bord |
| [`components/CampusMapSection.tsx`](../../src/features/Campus/components/CampusMapSection.tsx) | la section « S'y rendre » d'une fiche : la carte du lieu en bannière, partagée par les fiches de restaurant et de BU ([cartographie.md](../cartographie.md)) |
| [`components/CampusSectionHeader.tsx`](../../src/features/Campus/components/CampusSectionHeader.tsx) | la tête d'un chapitre d'annonce : son icône en gris, puis le titre. Elle titrait toutes les sections de fiche dans un carré teinté, une couleur par section, jusqu'à la deuxième passe de 7-J ; les fiches prennent depuis l'intertitre commun (`SectionHeader`) |
| [`components/hooks/useCampusListHeader.tsx`](../../src/features/Campus/components/hooks/useCampusListHeader.tsx) | installe l'icône de filtre animée dans l'en-tête de l'écran |
| [`hooks/useCampusLocation.ts`](../../src/features/Campus/hooks/useCampusLocation.ts) · [`useCampusLocation.test.ts`](../../src/features/Campus/hooks/useCampusLocation.test.ts) | position de l'utilisateur, ou aucune — résolue une fois et partagée par tout le Campus pendant cinq minutes ; la permission demandée une seule fois |
| [`hooks/useCampusPosition.ts`](../../src/features/Campus/hooks/useCampusPosition.ts) | la même position, rendue en état (non résolue, absente, connue), pour le tableau de bord et les trois listes |
| [`hooks/useCrousRestaurants.ts`](../../src/features/Campus/hooks/useCrousRestaurants.ts) | restaurants : chargement, échec, nouvel essai — partagés par la liste et le carrousel |
| [`hooks/useNearbyLibraries.ts`](../../src/features/Campus/hooks/useNearbyLibraries.ts) | bibliothèques et affluences, plus la couverture du balayage |
| [`hooks/useFavorites.ts`](../../src/features/Campus/hooks/useFavorites.ts) | favoris persistés, rechargés au focus |
| [`hooks/useSavedFilter.ts`](../../src/features/Campus/hooks/useSavedFilter.ts) | filtre de liste persisté |
| [`services/CampusApiService.ts`](../../src/features/Campus/services/CampusApiService.ts) | Celcat salles : liste, reconstruction des bâtiments, occupation journalière |
| [`services/CampusDataManager.ts`](../../src/features/Campus/services/CampusDataManager.ts) | manager observable des bâtiments, cache 7 jours |
