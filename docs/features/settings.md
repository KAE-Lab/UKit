# Réglages

Le quatrième onglet : préférences d'affichage, filtres d'UE, notifications de cours, synchronisation
avec le calendrier du système, réinitialisation, et écran À propos.

Tout l'état de cet onglet est porté par `SettingsManager`
([donnees-et-persistance.md](../donnees-et-persistance.md)) : l'écran n'est qu'une surface de pilotage.

## Parcours utilisateur

L'écran est une suite de **groupes encadrés** ([7-J](../phase-7/7-j-ecrans.md), 2026-11-05) : une
carte par section, des rangées de 52 points séparées par un filet indenté sous le libellé, l'icône
blanche dans un carré de la couleur de sa famille
([`GroupeDeReglages`](../../src/shared/ui/GroupeDeReglages.tsx)). **Aucun texte
d'explication sous un réglage** (review du 2026-11-06) : ce qu'il faut savoir d'une page de détail
tient en un court paragraphe en tête, au-dessus des groupes
([`IntroDePage`](../../src/shared/ui/GroupeDeReglages.tsx)) ; l'accueil, qui ne
porte que des rangées qui mènent, n'en a pas. Le pied de groupe ne dit plus qu'un état, comme
l'établissement que le catalogue a retiré. Chaque réglage
était sa propre carte : la pile d'objets sans rapport que [theme.md](../theme.md) interdit. Le grand
titre reste fixe, et le contenu passe dessous en fondu
([`PageDesReglages`](../../src/features/Settings/components/PageDesReglages.tsx), `EnTeteDOnglet`).

**L'accueil ne bascule rien et n'explique rien** depuis la troisième passe de 7-J : des rangées qui
mènent, leur valeur à droite quand elle se dit en un mot. Il alignait interrupteurs, curseur et
paragraphes d'aide sous chaque groupe, une manie d'interface générée selon la review du 2026-11-06.
Chaque rangée de préférence ouvre sa page ([`pagesDeReglages.ts`](../../src/features/Settings/pagesDeReglages.ts)),
et c'est la page qui explique et qui bascule. Une page est servie par l'écran des Réglages lui-même
(route `Reglage`, paramètre `page`), qui en garde les gestes : permissions, confirmations, relecture
au retour sur l'accueil (`relireLesReglages`).

| Accueil | Contenu |
|---|---|
| **Établissement** | l'université sélectionnée (modale de choix, avec confirmation ; regroupée par campus et cherchée par alias dès six établissements), le compte, le lien d'emploi du temps, et **Soutenir UKit** quand le catalogue publie `services.soutien` — le don s'ouvre dans le navigateur du système, règle des stores |
| **Affichage** | langue (modale de choix), **Apparence** (page : Clair ou Sombre, coché), filtres d'UE (écran dédié) |
| **Préférences** | **Notifications** (valeur : le délai des rappels, ou Oui/Non), **Agenda** (Oui/Non), **Confidentialité** : une page chacune |
| *(seule)* | « Réinitialiser l'application », en rouge, avec confirmation |

| Page | Contenu |
|---|---|
| **Notifications** | interrupteur des messages de service en notification (6.1.x-E — le couper retire le jeton de la base), interrupteur des rappels de cours, et **le délai au pas, « − 15 min + »** ([`delaiVoisin`](../../src/features/Settings/pagesDeReglages.ts) : 5 à 60 minutes de 5 en 5, un ancien délai hors pas calé sur le voisin ; appui long pour défiler, enregistrement à la fin du geste). Les deux interrupteurs sont **actifs par défaut**, et c'est l'entretien qui demande la permission une fois ([plateforme.md](../plateforme.md#permissions)) |
| **Agenda** | interrupteur de synchronisation, choix du calendrier cible, date de dernière synchronisation — la pastille passe en avertissement quand le dernier passage a échoué, et un toast le dit quand c'est le geste « Forcer » qui a échoué (6.1-C) — et, depuis 6.1.x-D, la rangée **Calendriers du téléphone** vers l'écran de choix de ceux que le Planning affiche |
| **Confidentialité** | interrupteur « Statistiques anonymes » (7-D), **actif par défaut** : le couper arrête le comptage et vide la file locale ; « Réinitialiser l'application » le remet actif ([mesure.md](../mesure.md)) |

Le bouton d'action de la barre d'onglets mène à **À propos**.

![Les Réglages : quatre groupes (établissement, affichage, préférences, réinitialisation), une icône au trait par rangée, la valeur en gris à droite](../screenshots/reglages.png)

> **Capture attendue** — `reglages-langue.png` : la modale de langue.
>
## Le compte universitaire, et le lien d'emploi du temps

Deux lignes vivent dans la section **Établissement** depuis le jalon
[6-J](../phase-6/6-j-compte-et-sources-par-etablissement.md), et chacune n'apparaît que si elle a un
sens :

| Ligne | Visible quand | Ce qu'elle dit, ce qu'elle ouvre |
|---|---|---|
| **Compte universitaire** | l'établissement déclare un portail | *Connecté* / *Non connecté*, et mène aux réglages du compte — **ou au formulaire de connexion** quand il n'y a pas encore de compte |
| **Lien de l'emploi du temps** | l'établissement déclare un abonnement iCal | *Connecté* / *Non connecté*, et mène à la saisie du lien |

**La première est le rappel de l'étape sautée à l'accueil.** La spécification demandait une étape
« sautable **et rappelée** » : c'est ici que le rappel vit, à côté du réglage dont il dépend. Elle
disparaît chez un établissement sans portail — un compte qu'on ne peut pas connecter n'est pas un
réglage, c'est une promesse en l'air.

L'état est **relu à chaque retour sur l'écran** : le trousseau n'émet aucun événement, et l'écran des
identifiants — où l'on se déconnecte — est juste à côté. Le figer au montage afficherait « Connecté »
après une déconnexion, sans rien pour le corriger.

## Changer d'établissement

L'entrée est **en première position**, et pas par courtoisie : c'est le réglage dont tous les autres
dépendent — les groupes, le planning, la session universitaire, les points de balayage des
bibliothèques. Le nom affiché à droite vient du **catalogue** et n'est pas traduit ; c'est une donnée,
comme le nom d'un calendrier système trois sections plus bas
([6-G](../phase-6/6-g-etablissements.md)).

![La modale d'établissement, premier temps : les universités rangées par campus, l'actuelle cochée](../screenshots/reglages-etablissement.png)

La modale a **deux temps** : la liste, puis une confirmation qui annonce ce qui sera effacé. Une
bascule immédiate au premier toucher rendrait ce coût invisible jusqu'à ce qu'il soit payé. Toucher
l'établissement **déjà actif** ne déclenche rien — il n'y a rien à purger, et une confirmation pour un
non-changement apprend à la valider sans la lire.

**Elle n'appartient plus aux Réglages** depuis le jalon [6.1-A](../phase-6/6-1-a-robustesse-scolarite.md) :
le formulaire de connexion la propose aussi — « Tu es d'un autre campus ? » — à un étudiant venu de
la v5 qui n'a jamais revu l'accueil et voit le portail de Bordeaux sans autre indice que le logo. Deux
hôtes de deux domaines : la modale vit dans [`shared/ui/ChoixEtablissement`](../../src/shared/ui/ChoixEtablissement.tsx),
et la bascule elle-même — purge, adoucissement, sélection — est un service partagé,
[`basculerEtablissement`](../../src/shared/etablissements/bascule.ts), que l'accueil appelle aussi.
L'écran ne garde que ce qui lui revient : son libellé, et l'état de la ligne du compte.

Ce que la bascule efface, et **par quel chemin** — les deux ne sont pas au même endroit, et les
confondre a coûté un défaut :

| Effacé | Par | Pourquoi |
|---|---|---|
| `groupList`, `groupListTimestamp`, `groups` | [`purge.ts`](../../src/shared/etablissements/purge.ts) | ce sont des identifiants d'une université |
| **les groupes favoris et les filtres d'UE** | *rien — ils sont **rangés**, pas effacés* | voir « Des favoris par établissement » ci-dessous |
| **le lien d'abonnement à l'emploi du temps** | *rien — cloisonné, comme les favoris* | même règle, et voir ci-dessous |
| les caches de planning (`…@Week…`, `…@AAAA/MM/JJ`) | `purge.ts` | un planning gardé s'afficherait sous une autre fac sans que rien ne le dise |
| `buildingList`, `buildingListTimestamp`, la surcouche `batiments@1`, les favoris de salles libres | `purge.ts` | les bâtiments sont reconstruits depuis les salles de **cette** université |
| **les identifiants et les données froides du trousseau** | *rien — cloisonnés par établissement depuis le 2026-08-22* | un retour retrouve sa session ; rien ne se mélange, on ne lit que l'entrée de l'établissement actif ([`purge.ts`](../../src/shared/etablissements/purge.ts)) |
| **les cours écrits dans le calendrier système** | [`SettingsManager.purgeCalendarEvents()`](../../src/shared/services/AppCore.tsx) | ils sont ceux de l'université quittée, et **personne ne viendrait les chercher** : les favoris venant d'être purgés, plus aucune synchronisation ne peut tourner |

### Des favoris par établissement

Les groupes favoris et les filtres d'UE sont **cloisonnés par établissement** : basculer range ceux
qu'on quitte et ressort ceux qu'on retrouve. Revenir à son université d'origine y retrouve donc ses
groupes, sans rien reselectionner.

**Le lien d'abonnement à l'emploi du temps suit la même règle** depuis le jalon
[6-J](../phase-6/6-j-compte-et-sources-par-etablissement.md), et pour la même raison : la règle de la
phase est que les données de deux facs ne se **mélangent** pas, pas qu'il faille les oublier. Un lien
n'est lu que sous l'établissement qui le porte, donc rien ne se mélange à le garder — et faire recoller
à chaque aller-retour un lien que l'étudiant a déjà donné serait une punition sans raison. Il vit dans
le trousseau et non dans les réglages, parce qu'il ouvre un emploi du temps nominatif sans demander
d'identifiant : il vaut un mot de passe
([`lienEdt.ts`](../../src/shared/etablissements/lienEdt.ts)).

Ce n'est pas un assouplissement de la règle « les données de deux facs ne se mélangent pas » : cette
règle interdit le **mélange**, pas la mémoire. À tout instant, seuls les favoris de l'établissement
actif sont en jeu — `_favoriteGroups` reste la vue de l'actif, et le reste de l'application ignore
qu'il en existe d'autres.

La version précédente les **effaçait**, ce qui était déjà un progrès sur celle d'avant — où ils
survivaient à la bascule et faisaient buter le planning agrégé sur des groupes d'une autre université
(voir l'encadré ci-dessous). Effacer répondait simplement à la mauvaise question.

Trois choses restent purgées, et chacune pour une raison qui lui est propre :

| Toujours purgé | Pourquoi |
|---|---|
| le **cache de planning** | ses clés portent des noms de groupe qui peuvent se ressembler d'une fac à l'autre ; le garder ferait courir un risque de collision pour économiser quelques secondes de rechargement |
| la **session universitaire** | c'est un identifiant, il n'a rien à faire ailleurs |
| les **cours du calendrier système** | ce sont ceux de l'université quittée, et il faut les réécrire même si des favoris reviennent |

La lecture depuis le disque porte **trois formes historiques** — `groupName` d'avant les favoris
multiples, la liste d'avant le cloisonnement, et la table — rassemblées dans
[`reglagesParEtablissement.ts`](../../src/shared/services/reglagesParEtablissement.ts). Elles y vivent
plutôt que dans `AppCore` pour une raison précise : une migration qui se trompe perd les favoris de
quelqu'un **sans rien dire**, au premier lancement après une mise à jour. Là, elle est jouable sous
Node, donc verrouillée par des tests.

> **La deuxième ligne de ce tableau a été fausse pendant deux jalons.** Ce document annonçait
> l'effacement des favoris depuis le jalon 6-G ; le code ne le faisait pas — `resetSettings` les
> effaçait, la bascule non. Personne ne l'a vu parce que le défaut n'avait aucun symptôme : tant que
> Bordeaux INP n'avait pas d'emploi du temps, des favoris bordelais restés en place ne rencontraient
> jamais rien. Le jalon [6-I](../phase-6/6-i-planning-universel.md) lui en a donné un, et l'onglet
> Planning s'est mis à annoncer « ce groupe n'existe plus » pour un groupe qui existe parfaitement —
> à l'université qu'on venait de quitter. Une documentation en avance sur son code ne se distingue
> pas d'une documentation juste, et c'est ce qui rend ce genre d'écart cher.

Ce qui **reste**, et c'est délibéré : les favoris de restaurants et de bibliothèques. Ils pointent
Croustillant et Affluences, deux sources **nationales** — un étudiant qui passe d'une fac bordelaise à
l'autre garde la même bibliothèque préférée, et la lui effacer serait une régression déguisée en
propreté.

La purge court **avant** la sélection, jamais après : jouée après, elle courrait contre les écrans qui
se rechargent déjà sur le nouvel établissement, et l'un d'eux réécrirait ce qu'on efface.

**La réinitialisation passe par la même porte**, et c'est une correction du jalon 6-G. Elle n'avait
jamais touché au trousseau ; ce n'était pas faux tant que l'application ne connaissait qu'une
université, mais elle rouvre le parcours d'accueil — donc le choix de l'établissement — et quelqu'un
pouvait repartir sur une autre fac **en restant connecté au portail de la précédente**. Deux gestes
qui effacent la même chose ne doivent pas avoir deux définitions de « la même chose ».

**Le changement se propage aux écrans déjà montés**, et il a fallu le faire explicitement. Le code de
l'établissement passe par `AppContext` ([`AppCore.tsx`](../../src/shared/services/AppCore.tsx)), à côté
du thème et des groupes favoris : sans ça, un onglet monté ne rendait pas à nouveau et gardait l'état
de l'université précédente — la section des salles libres restait masquée après un retour à Bordeaux.
Le contexte de scolarité, lui, s'abonne directement à l'événement pour **oublier ce qu'il garde en
mémoire** : il est monté au-dessus de toute la pile, il ne se démonte donc pas à la bascule, et
l'onglet affichait encore le prénom de l'étudiant de l'autre fac alors que le trousseau était déjà
vide. Les deux ont été trouvés sur appareil.

**Un établissement retiré du catalogue ne bascule personne.** La politique de lecture le fait
disparaître de la liste ; l'appareil de quelqu'un qui l'avait choisi continue sur ce qu'il en sait et
affiche une phrase sous l'entrée. Basculer d'office au milieu d'une année serait pire que prévenir.

« Ce qu'il en sait » est littéral : le rafraîchissement **reporte** l'établissement sélectionné depuis
le cache précédent quand la base ne le publie plus. Sans ce report, il cessait de résoudre et
l'application retombait sur l'établissement historique — une bascule silencieuse, mesurée sur
appareil. Le report ne pouvant rien quand le cache a perdu l'entrée (réinstallation), l'avertissement
couvre **les deux causes** : reporté, ou irrésoluble. Le repli reste possible ; il n'est plus muet.

## Les interrupteurs sont dessinés

Depuis le jalon [6.1-E](../phase-6/6-1-e-finitions-interface.md), les interrupteurs ne sont plus les
contrôles **du système** mais celui du dépôt ([`Interrupteur`](../../src/shared/ui/Interrupteur.tsx)).
Le curseur de délai, dessiné aussi, est sorti à la troisième passe de 7-J ; la liste cochée de sept
durées qui l'a remplacé un temps (« dix boutons », review du 2026-11-06) a cédé la place à un réglage
au pas, deux boutons de part et d'autre de la valeur.

**Le contrôle est piloté** : la poignée suit la valeur passée, jamais l'appui. C'est ce qui rend
correct le cas de la synchronisation calendrier, où éteindre **ouvre une confirmation** au lieu de
basculer — l'interrupteur ne bouge qu'après `disableCalendarSync`.

## Les filtres d'UE

Un filtre masque les cours d'une UE dans le **planning des groupes favoris uniquement**
([planning.md](planning.md)) — à l'écran, dans les rappels, **et dans l'agenda synchronisé** depuis
6.2.x. Un utilisateur avait signalé par le formulaire que l'agenda recevait ce que l'écran masquait,
et c'était vrai : la synchronisation écrivait l'année entière sans consulter les filtres, pendant que
les rappels de l'entretien les appliquaient déjà. Elle passe désormais par
[`coursASynchroniser`](../../src/features/Planning/services/filtresUe.ts), qui filtre **sans** poser
les UE — `poserLesUE` retire le code du sujet, et le sujet titre l'événement de l'agenda : réutiliser
la préparation de l'écran aurait renommé toute l'année au passage suivant. Un filtre qui change
déclenche l'entretien comme un favori qui change (origine `filtres`), et la purge de fin d'écriture
retire d'elle-même les cours masqués. Les rappels reprogrammés depuis les Réglages — rallumer
l'interrupteur, changer le délai — passaient eux aussi le cache brut de la semaine ; ils passent par
[`appliquerLeReglageDesRappels`](../../src/shared/services/rappels.ts), les mêmes cours que l'entretien. Ils ont **leur écran** depuis le 2026-08-30
([`FiltersScreen`](../../src/features/Settings/screens/FiltersScreen.tsx), route `Filters`), poussé
comme les autres sous-pages : c'était une modale qui prenait tout l'écran — une sous-page qui ne
disait pas son nom, sans en-tête de navigation ni geste de retour. L'écran parle le vocabulaire des
Réglages dont il vient — intertitres en petites capitales, rangées-cartes — et corrige trois défauts
mesurés de la modale :

- **le retrait passait par un appui long** qu'aucun signe n'annonçait — et le texte français
  promettait une croix qui n'existait pas. La croix existe désormais, un vrai bouton par filtre ;
- **le champ de saisie gardait son code après l'ajout**, ce qui se lisait comme un ajout qui n'a pas
  pris. Les champs se vident ;
- **l'abonnement aux UE disponibles ne se désabonnait jamais** — il s'empilait à chaque ouverture.
  `PlanningDataManager` n'exposait littéralement pas de désabonnement ; il en a un maintenant, et
  l'écran s'en sert.

Deux moyens d'ajouter un filtre, inchangés :

- **saisie libre** d'un code, mis en majuscules automatiquement ; ce qui n'a pas la forme d'un code
  d'UE est refusé sur place, le texte gardé dans le champ
  ([`codeDeFiltreSaisi`](../../src/features/Planning/services/filtresUe.ts)) : un filtre se compare à
  des codes, et « BONJOUR » s'enregistrait comme un filtre actif qui ne masquait jamais rien. Une
  faute de frappe qui garde la forme d'un code passe encore, rien ne la distingue d'une UE pas encore
  vue ;
- **sélection dans la liste** des UE réellement rencontrées, alimentée par
  `PlanningDataManager.getUEs()` — celle-ci se remplit à mesure que des plannings sont chargés, par
  extraction du code d'UE des matières.

**Un filtre s'affiche avec l'intitulé de son UE**, et pas seulement son code. `4TIN606U` ne se relie à
un cours qu'en ouvrant son emploi du temps : vérifier ce qu'on a filtré était fastidieux. L'intitulé
existait déjà dans la donnée — l'indexation le capturait et le **jetait**. Il est désormais gardé
([`indexerUes`](../../src/features/Planning/services/PlanningAssembly.ts)), la recherche porte sur le
code **et** sur l'intitulé, et le code seul reste affiché quand aucun planning chargé ne connaît l'UE
— un filtre saisi à la main, ou hérité d'une année précédente.

Le déplacement a corrigé un défaut au passage : l'indexation gardait la règle d'**avant** le jalon
6-I, celle qui acceptait un nombre nu, si bien qu'un titre commençant par une année (`2025-2026 - …`)
entrait dans la liste comme une UE `2026`. Il n'y a plus qu'une expression pour tout le dépôt.

Les filtres sont stockés dans `settings.filters` et diffusés par l'événement `filter`, auquel
`RootContainer` et l'écran Réglages sont abonnés.

Un filtre se retire aussi depuis la fiche d'un cours, via le bouton d'en-tête `FilterRemoveButton`.

**Une troisième origine depuis le 2026-08-24, et elle demande d'abord.** Si le dossier universitaire
a livré les UE auxquelles l'étudiant est inscrit, un dialogue propose de masquer **celles qu'il ne
suit pas** — le complément, jamais ses propres UE : un filtre masque, et pré-remplir avec les siennes
aurait vidé son planning sans rien expliquer. Depuis le 2026-11-10, l'étudiant coche UE par UE,
rien ne l'est d'office ([scolarite.md](scolarite.md#le-choix-se-fait-ue-par-ue-et-rien-nest-coché-doffice)).
Ce qui arrive par là n'a rien de particulier ensuite : ce sont des filtres comme les autres,
retirables des deux endroits habituels. La rangée Filtres de l'accueil des Réglages porte le nombre
de filtres actifs : ce qui est masqué du planning se retrouve sans avoir à s'en souvenir.

> **Capture attendue** — `reglages-filtres.png` : l'écran des filtres d'UE, avec des filtres actifs
> et la liste des UE suggérées.

## Les notifications de cours

```text
Interrupteur activé
  └─ NotificationManager.requestPermissionsAsync()
  └─ SettingsManager.setCourseNotificationsEnabled(true)
  └─ appliquerLeReglageDesRappels()   (rappels.ts)
       └─ la semaine courante, et la suivante à partir du jeudi : le cache
          (<favoris>@Week<année ISO>-<n>), le réseau si elle n'y est pas
            └─ NotificationManager.scheduleCourseNotifications(cours, ses sept jours)
```

Le délai coché (`courseNotificationDelay`, en minutes) replanifie de la même façon (`choisirDelai`).
**Éteindre retire les rappels déjà posés**, tout de suite.

`scheduleCourseNotifications`
([`NotificationService.ts`](../../src/shared/services/NotificationService.ts)) :

1. annule tout et sort si les rappels sont désactivés ;
2. n'annule sinon que les rappels **des jours que la lecture connaît**
   ([`rappelsProgrammes.ts`](../../src/shared/services/rappelsProgrammes.ts)) : la journée affichée, ou sa
   semaine. Un rappel posé sous d'autres favoris, filtres, délai ou campus part toujours ;
3. aplatit les données reçues (jour ou semaine) en une liste de cours ;
4. ne garde que ceux dont l'heure de déclenchement (début moins le délai) est encore à venir ;
5. garde les **20 rappels les plus proches**, anciens et nouveaux confondus, pour rester sous la limite de l'OS
   (64 sur iOS) — et la section Notifications des Réglages le dit, depuis 6.1-C ;
6. compose le message dans la langue de l'application (`NOTIFICATION_COURSE_IN`, traduit depuis
   6.1-C — il était en français en dur) : matière et salle, cette dernière déduite de la description par
   `extractRoomFromDescription` (recherche de « salle », « bât », « amphi », « cremi », avec repli
   positionnel).

La planification est aussi déclenchée depuis le planning lui-même, à chaque chargement du planning
favori. Réglages ne fait que forcer une reconstruction immédiate.

## La synchronisation calendrier

Portée par `SettingsManager.syncCalendar()`
([`AppCore.tsx`](../../src/shared/services/AppCore.tsx)).

```text
Activation
  ├─ permission calendrier demandée si nécessaire
  ├─ liste des calendriers du système chargée
  ├─ l'échec précédent est effacé, et l'entretien arme la tâche de fond (entretien.ts)
  └─ choix de la cible : un calendrier existant, ou un calendrier "UKit" dédié — enregistré
        quoi qu'il advienne du retrait des événements de l'ancienne cible

Chargement (Android)
  └─ une cible enregistrée qui n'existe plus sur le téléphone est ramenée à "UKit"
        (reparerCibleDisparue), et l'entretien du lancement synchronise sans attendre l'échéance

syncCalendar(origine)        un passage à la fois : un second appel rejoint le premier
  ├─ la cible résolue avant toute lecture (preparerCibleDeSynchro, calendrier/cible.ts) :
  │     permission, calendrier disparu ou en lecture seule → refus avec sa cause, rien n'est écrit ;
  │     « UKit » retrouvé par son titre, ou (re)créé s'il a été supprimé du téléphone
  ├─ PlanningApiService.fetchCalendarForSynchronization(les groupes favoris, agrégés)
  │     └─ Blueprint ukit.celcat.annee, année universitaire complète (août → août)
  ├─ les filtres d'UE appliqués (coursASynchroniser : un cours reste tant qu'une UE n'est pas filtrée)
  ├─ les événements du campus ajoutés un par un, à la suite (avecLesEvenementsEtLesEpreuves, lot 5) ;
  │     jamais ceux de l'abonnement ; puis les épreuves d'Apogée à venir (lot 8), qui remplacent les
  │     rangées Celcat de la même UE
  ├─ pour chaque événement : mise à jour si connu, création sinon
  ├─ suppression des événements devenus obsolètes, sauf les épreuves déjà posées quand le trousseau
  │     a refusé de les lire (calendrier/purge.ts) ; un événement déjà disparu compte comme retiré,
  │     un refus reste dans la table et fait échouer le passage (calendrier/retrait.ts)
  ├─ écriture de previousSyncData / previousSyncTime
  └─ écriture de la tentative (calendarSyncAttempt) : date, issue, origine, cause — réussie ou non
```

La table `previousSyncData` associe l'identifiant Celcat à l'identifiant de l'événement système :
c'est ce qui rend la synchronisation **idempotente**. Sans elle, chaque passage dupliquerait l'agenda.
Elle sert aussi dans l'autre sens depuis 6.1.x-D : ce qu'elle nomme ne se relit jamais dans le
Planning. Le retrait de ce qu'un passage a écrit — le calendrier dédié entier, ou les seuls
événements de la table dans un calendrier du système — vit dans
[`CalendarSyncHelpers.retirerEvenementsSynchronises`](../../src/shared/services/CalendarSyncHelpers.ts),
sorti d'`AppCore.tsx` quand il a frôlé ses 400 lignes ; la lecture de l'emploi du temps et l'écriture
d'un passage (`synchroniserVers`) l'ont suivi pour la même raison le 2026-12-04.

**Elle porte le planning agrégé des favoris** depuis 6.1-C, et non plus le premier favori seul : un
étudiant qui agrège deux groupes attend les deux dans son agenda. Le doublon qu'on redoutait pour
un cours commun n'existe pas — la source rend un cours par identifiant Celcat, et c'est cet
identifiant qui indexe `previousSyncData` : il n'est écrit qu'une fois.

**Un échec se dit deux fois, avec sa cause.** La pastille sous l'interrupteur passe en
avertissement, et quand c'est le geste « Forcer une synchronisation » qui a échoué, un toast le dit
sur place : le service rend son verdict (`syncCalendar` rend `false`), l'écran décide du retour.
Depuis le 2026-11-10, les deux disent **pourquoi** : la tentative porte une cause
([`calendrier/cible.ts`](../../src/shared/services/calendrier/cible.ts)) — source injoignable, autre
échec de la source, permission retirée, calendrier disparu, calendrier en lecture seule, écriture
refusée par le téléphone — que la ligne d'état ajoute à « Dernière tentative échouée… » en une
phrase qui dit quoi changer. Deux retours du formulaire ne disaient que « la synchronisation a
échoué », et c'était tout ce que l'écran leur montrait ; la raison brute, elle, reste dans le menu
de développement.

**Un calendrier en lecture seule est refusé avant d'écrire.** Les jours fériés, les anniversaires,
un agenda partagé en lecture se laissaient choisir, et chaque écriture levait une exception native.
Ils ne sont plus proposés au choix, et une cible devenue non modifiable depuis — ou choisie par une
version antérieure — est refusée au passage suivant avec sa cause, avant toute lecture de
l'emploi du temps.

**« UKit » reste le repli, et garde son nom.** La cible symbolique `'UKit'` était remplacée par
l'identifiant du calendrier créé au premier passage : supprimé depuis le téléphone, il laissait la
synchronisation viser pour toujours un identifiant mort. La valeur symbolique reste désormais, et le
calendrier se recrée s'il manque (vide : la table `previousSyncData` repart de zéro). Un ancien
identifiant qui désigne un calendrier titré « UKit » est reconnu et ramené à la valeur symbolique.

**Un événement disparu ne bloque plus rien.** Les suppressions partaient ensemble par
`Promise.all`, et Android rejette la suppression d'un événement qui n'existe plus. Une cible disparue
avec ses événements rendait alors tout changement de cible impossible : `setSyncCalendar` retirait
d'abord les anciens événements, rejetait au premier, et n'enregistrait jamais le nouveau choix.
L'écran montrait « UKit », le service gardait l'identifiant mort, et chaque passage échouait sur
`calendrier-introuvable` (un Pixel 6a, de septembre à décembre 2026, reproduit au banc le 2026-12-04).
Désormais un événement disparu compte comme retiré, et un événement qui existe encore et que le
téléphone refuse de supprimer est un vrai refus
([`calendrier/retrait.ts`](../../src/shared/services/calendrier/retrait.ts), testé). Au changement de
cible, un refus ou un retrait interrompu se dit par un toast, et la table s'oublie quand même ; en fin
de passage, un refus reste dans la table et se retente au passage suivant. La cible change dans un
`finally`, **après** le passage en cours — qui sinon réécrivait la table de l'ancienne cible une fois
le retrait fait — et après le changement précédent, si deux choix se suivent de près ; le passage
suivant attend la fin du changement. « UKit » se cherche dans la
liste relue : recréé pendant la session, il restait en place avec ses cours.

Les téléphones Android déjà bloqués se réparent au chargement : une cible absente de la liste lue avec
la permission est ramenée à « UKit », sa table oubliée sans rien supprimer, et la ligne d'état dit
« Le calendrier choisi n'existe plus sur ce téléphone : les cours vont désormais dans « UKit » »
jusqu'au prochain choix. Une liste vide ne prouve rien et ne répare rien. Pas sur iOS : un compte
désactivé un temps dans les Réglages y sort de la liste puis revient avec ses événements, et un
identifiant peut changer après une resynchronisation complète ; un iPhone bloqué se débloque en
choisissant une cible, ce qui marche désormais.

**Un passage à la fois.** L'entretien coalesçait déjà ses appels, mais `syncCalendar` ne se
protégeait pas lui-même : au banc, deux passages parallèles (deux entretiens réabonnés par un
rechargement à chaud) ont lu la même table vide et écrit chaque cours deux fois, puis la purge n'a
retiré qu'un exemplaire. Un second appel rejoint désormais le passage en cours.

**« Rien à faire » se dit aussi**, depuis le 2026-09-08. Sans cible ou sans groupe favori, la
synchronisation n'a rien à écrire : elle ne rend pas d'échec — ce n'en est pas un — donc aucun toast
ne paraissait, et rien ne bougeait à l'écran. Le bouton passait pour cassé. L'écran vérifie
maintenant les deux conditions **avant** d'appeler, et dit laquelle manque : choisir un calendrier de
destination, ou ajouter un groupe favori. Défaut antérieur au jalon, trouvé en vérifiant 6.1.x-D. La tâche de fond, elle, n'a
personne à qui parler — mais elle laisse une trace, voir ci-dessous.

### La dernière tentative est persistée, et l'interrupteur l'efface

Jusqu'au jalon [6.1.x-B](../phase-6/6-1-x-b-signalements.md), le drapeau d'échec vivait en mémoire
et n'était remis à zéro que par une synchronisation **réussie** : éteindre puis rallumer l'option ne
le touchait pas. C'est exactement le geste qu'un utilisateur a décrit avoir tenté (« I tried to
disable and enable the option but it always says that the last sync is failed ») — son remède ne
pouvait pas marcher, et rien ne le lui disait.

La **dernière tentative** — date, issue, origine — est désormais écrite
([`calendrier/tentative.ts`](../../src/shared/services/calendrier/tentative.ts), clé
`calendarSyncAttempt`), et trois règles la gouvernent :

- **l'interrupteur efface un échec, dans les deux sens.** C'est le geste qui, du point de vue de
  l'utilisateur, remet la capacité à zéro ; une réussite, elle, reste — elle date la dernière
  synchronisation ;
- **une synchronisation qui n'a rien à écrire efface l'échec aussi** : sans cible ou sans favori,
  rien ne peut plus échouer, et un avertissement qui survit à la disparition de sa cause ment ;
- **la ligne d'état dit les deux choses** : la date du dernier succès, et, sous elle, en
  avertissement, « Dernière tentative échouée il y a 3 heures ». Avant, l'échec remplaçait la date,
  et se lisait comme « rien n'a jamais marché ». Les deux dates sont écrites dans la langue de l'application
  ([`EtatDeLaSynchro`](../../src/features/Settings/components/EtatDeLaSynchro.tsx)) : une instance
  `moment` garde la locale de sa création, et celle du dernier succès naît au chargement, avant que la
  langue enregistrée soit posée — « 4 décembre 2026 10:13 » s'affichait dans une interface en anglais
  (corrigé le 2026-12-04).

L'écran s'abonne à l'événement `synchroCalendrier` : un effacement sans synchronisation ne
provoquait aucun rendu, et la pastille restait orange le temps d'un autre geste.

> **Capture attendue** — `reglages-synchro-echec.png` : la carte d'état après un échec — la date du
> dernier succès, et dessous, en avertissement, « Dernière tentative échouée il y a … ».

### L'entretien : la tâche de fond est un bonus, l'ouverture est la garantie

Deux utilisateurs, deux plateformes, un seul signalement en septembre 2026 : *la synchronisation
automatique ne se fait jamais*. L'exploration a trouvé trois causes, et aucune n'était la dépendance
dépréciée qu'on soupçonnait :

- la tâche n'était **jamais réenregistrée au lancement** — seul l'interrupteur l'enregistrait, et
  rien ne garantissait qu'elle survive à une mise à jour ;
- sa promesse d'enregistrement n'était ni attendue ni rattrapée : un refus du système passait
  inaperçu ;
- et sous Expo Go, aucune tâche de fond ne tourne — ni l'ancien module ni le nouveau, qui rend
  `Restricted` dès qu'il s'y sait —, ce qui explique qu'on ne l'ait jamais vue partir en
  développement. Elle se sonde sur un build de développement, ou en production.

[`entretien.ts`](../../src/shared/services/entretien.ts) remplace tout ça par une règle : **la tâche
de fond est un bonus, l'ouverture de l'application est la garantie.** L'entretien se joue au
lancement, au vrai retour au premier plan ([`premierPlan`](../../src/shared/services/premierPlan.ts)),
quand les favoris ou les filtres d'UE changent, et par la tâche du système ; hors tâche, il ne part que si le précédent
date de plus de douze heures. Quelqu'un qui ouvre UKit chaque matin a son agenda à jour même si le
système ne l'a jamais réveillé. Il fait deux choses :

| | Quand | Quoi |
|---|---|---|
| **Synchroniser** | synchronisation active — et **tout de suite** quand on la rallume ou qu'on choisit la cible, sans attendre l'échéance | `syncCalendar(origine)`, avec la trace ci-dessus |
| **Replanifier les rappels** | rappels actifs, favoris choisis | relit la semaine courante, et la suivante à partir du jeudi, applique les filtres d'UE comme le Planning, et reprogramme les vingt prochains rappels |

Le second n'était pas dans le signalement, et il le mérite : une notification programmée sonne même
application tuée, mais elle n'était **programmée** qu'en ouvrant le Planning, sur la semaine en cache
— quatre jours sans ouvrir l'application, et plus aucun rappel.

La tâche elle-même passe par `expo-background-task` (WorkManager sur Android, BGTaskScheduler sur
iOS) : elle est armée **à chaque lancement** selon les réglages — synchronisation ou rappels actifs —,
attendue et rattrapée, et son verdict rendu au système est celui de la synchronisation. **Application
fermée, aucun écran ne se monte** : la tâche relit elle-même les réglages, par le chargement qu'emploie
`App.tsx` ([`chargement.ts`](../../src/shared/services/chargement.ts)), et ne demande aucune permission. Elle se sonde
depuis le menu de développement, onglet Temps, bloc « Entretien » ([qualite.md](../qualite.md)) :
l'état de la tâche, la dernière tentative, le dernier bilan, et deux gestes — jouer l'entretien tout
de suite, ou faire réveiller la tâche par le système. **Sous Expo Go, la tâche n'existe pas** : le
bloc le dit, l'entretien à l'ouverture reste jouable, et la tâche se vérifie sur un build.

**Ouvrir l'écran sans permission ne bascule plus rien** (6.1-C). Le montage appelait la fonction de
l'interrupteur quand la permission manquait : elle la demandait, puis basculait la synchronisation
si elle était accordée — et ouvrait la modale d'extinction si elle était déjà active.

**Et il ne demande plus rien** ([7-J](../phase-7/7-j-ecrans.md)) : la permission est **lue** au
montage et à chaque retour, jamais demandée. Sans elle, la section n'a qu'une rangée, « Autoriser
l'agenda », qui la demande ; refusée pour de bon, le système ne redemande plus et ses réglages
s'ouvrent. La demande au montage ouvrait la boîte du système sans contexte, à chaque installation
neuve, à qui ne venait que changer de langue (relevé sur le banc le 2026-11-05).

La fenêtre synchronisée est l'**année universitaire** : du 1er août courant au 1er août suivant, avec
recul d'un an si l'on est avant août. Ses deux bornes sont **calculées par le service** et passées en
entrée au Blueprint : savoir de quel côté du 1er août on se trouve demande l'heure courante, ce qui
rendrait le fichier non rejouable, donc non vérifiable ([blueprints.md](../blueprints.md)).

Deux propriétés de ce run, depuis le jalon [6-E](../phase-6/6-e-planning.md) :

- **il part d'une tâche de fond, sans écran.** Aucun `confirm` ne doit donc entrer dans ce Blueprint :
  personne ne l'écouterait, et la politique de délai le refuserait ;
- **son délai est relevé à 60 s** (`options.timeout_ms`). La réponse pèse environ 200 Ko pour une
  année, et un délai dépassé dans une tâche qui tourne toutes les 12 h coûte un cycle entier.

Un échec laisse le calendrier **tel quel** et repassera au cycle suivant : purger des événements déjà
posés sur la foi d'une source injoignable serait pire que ne rien faire.

### Éteindre retire ce qui a été écrit

L'interrupteur ne faisait qu'arrêter les passages suivants : les cours déjà posés restaient dans
l'agenda personnel, sans aucun moyen de les enlever depuis l'application. Le nettoyage existait
pourtant — `deleteAllPreviousCalendarEntries` — et n'était appelé qu'en **changeant** de calendrier
cible. Une capacité qu'on peut activer et pas désactiver n'est pas un réglage, c'est un aller simple.

`SettingsManager.disableCalendarSync()` retire les événements, arrête la tâche de fond et efface
`previousSyncData`. Le retrait lui-même vit dans `purgeCalendarEvents()`, parce que **deux gestes**
s'en servent — éteindre la synchronisation, et changer d'université. **La cible n'est remise à zéro
que si elle n'existe plus** : le calendrier dédié
« UKit » est supprimé avec ses événements, donc la garder ferait échouer la synchronisation suivante
sur un identifiant mort ; un calendrier du système, lui, survit, et effacer le choix serait une perte
gratuite. Le code **vérifie** laquelle des deux situations il a plutôt que de la deviner.

L'extinction demande une **confirmation**, l'allumage non. L'asymétrie est voulue : allumer ajoute des
événements, éteindre en retire — et pas dans l'application, dans un agenda que d'autres applications
lisent. Le texte dit les deux moitiés de ce qui se passe, ce qui part et ce qui ne bouge pas, parce
que « désactiver » ne laisse pas deviner que ça efface quelque chose.

> **Capture attendue** — `reglages-desync.png` : la confirmation d'extinction, montrant qu'elle
> annonce le retrait des cours de l'agenda et l'absence d'effet sur l'emploi du temps.

Le **changement d'établissement** emporte les mêmes événements, sans éteindre la synchronisation : la
capacité reste active, elle n'a simplement plus rien à écrire tant qu'aucun groupe favori n'est choisi
dans la nouvelle université. C'était un oubli, et de la même famille que celui des groupes favoris —
une donnée d'établissement écrite **hors** de l'application, que la bascule ne nettoyait pas. Le
symptôme était le pire possible : l'application annonçait que tout était effacé, et l'agenda affichait
les cours de la fac précédente pendant des jours.

> **La tâche de fond application fermée se mesure, elle ne se suppose plus.** Cette limite était
> écrite ici depuis le jalon [6-E](../phase-6/6-e-planning.md) — « non vérifié à ce jour » — et deux
> utilisateurs l'ont confirmée de l'extérieur avant qu'on la mesure. Le jalon
> [6.1.x-B](../phase-6/6-1-x-b-signalements.md) impose une mesure de 24 heures, application tuée, sur
> les deux plateformes et sur un build de production ; la ligne d'état et le bloc « Entretien » du
> menu de développement en sont l'instrument. Ce qui reste vrai : une tâche de fond n'est jamais
> garantie — iOS l'accorde quand il veut, Android la planifie sans promesse d'heure — et c'est
> pourquoi l'ouverture de l'application est devenue la garantie. Et un `confirm` qui se glisserait
> dans le Blueprint de l'année bloquerait toujours la tâche sans que personne le voie.

Création d'un calendrier dédié : sur iOS, une source locale ou iCloud est requise et recherchée parmi
les calendriers existants ; sur Android, une source locale est déclarée directement.

Changer de calendrier cible **supprime d'abord** tous les événements précédemment créés
(`deleteAllPreviousCalendarEntries`), pour ne pas laisser d'orphelins.

> **Capture attendue** — `reglages-calendrier.png` : la modale de choix du calendrier, montrant le
> calendrier UKit dédié et les calendriers existants.

## Les statistiques anonymes

Depuis [7-D](../phase-7/7-d-la-mesure.md), une section **Confidentialité** porte un seul interrupteur,
« Statistiques anonymes », actif par défaut. Ce qu'il gouverne est écrit dans [mesure.md](../mesure.md)
et au point 4 quinquies de [PRIVACY.md](../../PRIVACY.md) : des nombres par jour et par campus, jamais
un identifiant ni un texte saisi, envoyés quand l'application passe en arrière-plan. Le couper arrête
le comptage **et vide la file locale** — rien de ce qui a été compté avant ne part —, et « Réinitialiser
l'application » le remet actif.

*Décision de mise en œuvre* : le réglage vit dans le module de mesure
([`shared/mesure/reglage.ts`](../../src/shared/mesure/reglage.ts)), pas dans `SettingsManager`, et la
section ([`ConfidentialiteSection`](../../src/features/Settings/components/SettingsSections.tsx)) le lit
par son hook `useMesureActive` : `AppCore.tsx` est à la limite de ses quatre cents lignes, et un module
qui porte sa donnée, son réglage et sa purge se retire d'un bloc. `resetSettings` n'y ajoute qu'une
ligne, et l'écran n'y ajoute qu'une section.

## Les événements du campus

La page Agenda porte, sous la synchronisation, le groupe « Dans le planning » et son interrupteur
« Événements du campus » : l'abonnement aux annonces d'événement de son campus, **désactivé par
défaut**, que la fiche d'une annonce propose une fois après le premier ajout. Il vit hors de la
permission de l'agenda, et s'affiche donc aussi quand elle est refusée : le Planning montre les
événements sans elle. L'état est celui du magasin de [`shared/evenements`](../../src/shared/evenements/index.ts),
pas de `SettingsManager` ; la réinitialisation l'efface, une bascule d'établissement non
([lot 5](../phase-8/5-evenements.md)).

Les événements ajoutés un par un partent dans l'agenda avec les cours, sous `annonce:<id>` dans
`previousSyncData` : la purge d'un passage retire ce qui a été retiré ou annulé. L'entretien repasse
quand ce que l'agenda doit porter change (origine `evenements`), et pas à chaque relecture des annonces.

## Les épreuves d'Apogée

Le même groupe porte, là où l'établissement publie le widget Examens, l'interrupteur **« Examens »**,
**allumé par défaut** : les épreuves lues sur Apogée sont versées d'office dans le Planning (décision du
2026-12-03), et l'interrupteur les retire, du Planning comme de l'agenda. Le réglage vit dans le magasin
de [`shared/examens`](../../src/shared/examens/index.ts) ; les épreuves partent dans l'agenda sous
`examen:<id>`, et l'entretien repasse quand ce qu'il doit porter change (origine `examens`)
([lot 8](../phase-8/8-examens-ecran-et-planning.md#6-le-réglage-et-lagenda)).

## Les calendriers du téléphone

Depuis [6.1.x-D](../phase-6/6-1-x-d-calendriers-du-telephone.md), la section Calendrier porte une
rangée de plus, **Calendriers du téléphone**, qui dit combien sont affichés et pousse
[`CalendriersAffichesScreen`](../../src/features/Settings/screens/CalendriersAffichesScreen.tsx) :
un écran sur le modèle des filtres d'UE — `SettingsChoicePopup` est mono-sélection, et un choix
multiple dans une modale serait une sous-page qui ne dit pas son nom. Une rangée par calendrier,
groupées par source comme l'agenda du système les présente, avec **son point de couleur** — résolu
par la même règle que les cartes du Planning — et un interrupteur.

Deux règles : **rien ne s'affiche tant que rien n'est coché**, calendrier par calendrier ; et **le
calendrier cible de la synchronisation n'est pas proposé**, par son identifiant et par le titre du
calendrier dédié `UKit` — le relire afficherait chaque cours deux fois. La liste est relue au focus
par `getCalendarsAsync`, pas par le cache de `SettingsManager` qui n'est rempli qu'au chargement :
un calendrier créé entre-temps doit apparaître. La permission est seulement **lue** ici ; sans elle,
l'écran montre l'encart et « Ouvrir les réglages système », comme la section.

Le choix est persisté dans `calendriersAffiches` du document `settings`
([donnees-et-persistance.md](../donnees-et-persistance.md)) : des identifiants système, opt-in. Une
bascule d'établissement **ne le purge pas** — ce sont des calendriers du téléphone, pas d'une
université ; une réinitialisation complète, si.

**La règle du cloisonnement, sur les trois pièces du calendrier.** Ce qui vient de l'université est
cloisonné, ce qui vient du téléphone ne l'est pas :

| Pièce | Cloisonnée par établissement ? | Pourquoi |
|---|---|---|
| les **cours écrits** dans l'agenda | **oui, de fait** — une bascule les retire (`purgeCalendarEvents`, jalon 6-G) et l'entretien réécrit ceux de la nouvelle fac | ce sont les cours d'une université, et sans ce retrait ils restaient indéfiniment : après une bascule les favoris sont vides, donc plus aucune synchronisation ne tourne pour les remplacer |
| le **calendrier cible** de la synchronisation | non | c'est un calendrier du téléphone ; le rechoisir à chaque bascule serait une corvée sans raison |
| les **calendriers affichés** dans le Planning (6.1.x-D) | non | même raison — et les rendez-vous personnels ne changent pas parce qu'on change de fac | Ce que le Planning en fait est écrit dans
[planning.md](planning.md#les-calendriers-du-téléphone-dans-le-planning).

> **Capture attendue** — `reglages-calendriers-telephone.png` : l'écran, deux sources, un calendrier
> coché.

## Les dialogues, et pourquoi ils vivent ici

Six des neuf modales de l'application sont pilotées depuis cet écran, et **toutes** — y compris celles
du Planning, de Campus et de la Scolarité — s'habillent avec le sous-arbre `theme.settings.popup` de
[`Theme.ts`](../../src/shared/theme/Theme.ts). C'est la raison pour laquelle ce sous-arbre porte des
styles composés plutôt que des couleurs : un dialogue ne doit avoir aucun style local.

Leurs proportions ont été recadrées après mesure à l'usage, et le détail est dans
[theme.md](../theme.md#les-décisions-durables). Deux points valent d'être connus avant de retoucher
une modale :

- **un titre de dialogue ne se crie pas.** Cinq popups sur sept passaient le leur en majuscules, deux
  non ; les `.toUpperCase()` sont retirés, et un titre de 22 en gras n'en a pas besoin ;
- **un choix se prépare, puis se confirme.** Les trois listes — calendrier, langue, établissement —
  passaient par des ronds à cocher qui ne ressemblaient à rien d'autre dans l'application, et la
  langue s'appliquait au premier toucher : on validait en essayant. Elles parlent désormais une seule
  forme (`SettingsChoicePopup` pour langue et calendrier, la même dans la modale d'établissement) :
  des **options à la forme des boutons** — contour neutre au repos, fond teinté et coche une fois
  choisie (`theme.settings.popup.option*`) — puis Annuler / Confirmer. Toucher prépare, Confirmer
  applique, et rien ne se rejoue si le choix n'a pas changé. L'établissement garde son second temps :
  l'avertissement de purge, après Confirmer seulement — et Confirmer sur l'établissement déjà actif
  ferme sans avertir, pour ne pas apprendre à valider sans lire.

## L'écran À propos

[`AboutScreen.tsx`](../../src/features/Settings/screens/AboutScreen.tsx) — sections d'information et
liens externes, tous issus de [`urls.ts`](../../src/shared/constants/urls.ts) :

historique de l'application, source des données, contact (site UKit, site KAE Lab), crédits des API
tierces (Affluences, Croustillant), et mentions légales pointant vers
[`PRIVACY.md`](../../PRIVACY.md).

C'est l'endroit où créditer une nouvelle source de données tierce.

**Au gabarit des Réglages depuis [7-J](../phase-7/7-j-ecrans.md)** : les mêmes groupes encadrés
(`GroupeDeReglages`), les liens en rangées à icône teintée, et
le logo vectoriel ([`LogoUKit`](../../src/shared/ui/epure/LogoUKit.tsx)) au lieu du PNG dans un carré
blanc. L'écran avait son propre gabarit, une bande grise d'en-tête par carte : une troisième manière de
titrer un groupe. La version garde ses sept tapes, qui ouvrent le menu de test.

![L'écran À propos, au gabarit des Réglages : la version, la source des données, le contact, les crédits](../screenshots/reglages-apropos.png)

## Décisions de conception

**L'écran ne détient pas la vérité, il la reflète.** Chaque interrupteur lit `SettingsManager` à
l'initialisation de son état local, puis écrit dans le manager. L'état React n'est qu'un miroir pour
le rendu.

**La replanification des notifications passe par le cache, pas par le réseau.** Changer le délai ne
doit pas déclencher un appel Celcat : on relit la semaine courante déjà en cache. Si elle n'y est pas,
rien n'est replanifié — le prochain chargement du planning s'en chargera.

**La synchronisation porte le planning agrégé** (6.1-C). Elle ne portait que le premier favori, au
motif qu'une agrégation produirait des doublons pour les cours communs ; or un cours commun porte le
même identifiant dans les deux groupes, et la table de synchronisation est indexée par cet identifiant.

**Changer d'établissement ne déconnecte plus** (2026-08-22). La bascule effaçait la session
universitaire, pour une raison juste — le nom d'un étudiant d'une fac ne doit pas s'afficher sous une
autre — mais avec le mauvais remède : elle obligeait à se reconnecter à chaque aller-retour, alors que
les groupes favoris, les filtres et les liens d'abonnement, eux, survivaient. Un seul élément qui saute
ressemble à un défaut, pas à une règle.

La session est désormais **cloisonnée**, comme les liens depuis le jalon 6-J : le trousseau porte une
table indexée par code d'établissement, et on ne lit jamais que l'entrée de l'établissement actif.
Rien ne se mélange, et un retour retrouve sa session. Le contexte de scolarité **rebascule** au
changement — il oublie la session d'avant, puis relit celle d'après ; s'arrêter à l'oubli déplacerait
le défaut d'un cran, en redemandant une connexion à une fac où l'on est déjà connecté.

**`resetSettings` efface tout ce qui appartient à l'utilisateur** : les préférences d'affichage, les
favoris de planning, les caches de l'établissement, et — depuis 6.1-C — les favoris et filtres de
restaurants et de bibliothèques. La bascule d'établissement les garde, parce qu'ils pointent des sources
nationales ; la réinitialisation non : quelqu'un qui efface tout s'attend à ce que tout parte, et
l'argument des sources nationales ne vaut que lorsqu'on va quelque part
([`purge.ts`](../../src/shared/etablissements/purge.ts), deux listes distinctes). Elle **efface aussi
tout le trousseau** (`purgerTrousseau`) — session universitaire et liens d'abonnement, tous
établissements confondus. C'est la différence avec une bascule : ici on ne va nulle part, on efface, et
laisser un emploi du temps déjà rempli, ou un compte connecté, à quelqu'un qui vient de tout
réinitialiser serait un résidu, pas un service.

## Vérifier

- Changer la langue : l'interface **et** les dates doivent basculer immédiatement.
- Basculer le mode sombre et parcourir les quatre onglets.
- Couper « Statistiques anonymes » : le bloc Mesure du panneau Testeur (menu de développement) montre
  une file à zéro, et rien n'arrive dans `mesures` après un passage en arrière-plan ; rallumer : le
  comptage reprend. Réinitialiser l'application : l'interrupteur revient actif (le protocole complet est
  celui de [7-D](../phase-7/7-d-la-mesure.md#plan-de-test)).
- Ajouter un filtre d'UE, revenir au planning favori : les cours correspondants doivent disparaître ;
  le retirer depuis la fiche d'un cours doit les faire réapparaître.
- Synchronisation active, un groupe favori à plusieurs UE (`4TRN901S`) : filtrer une UE puis « Forcer
  une synchronisation » — l'agenda du téléphone perd ces cours et garde ceux dont une UE reste ;
  retirer le filtre, ils reviennent. Changer un filtre sans forcer : la ligne d'état porte une
  tentative d'origine `filtres` (menu de développement, bloc Entretien). Rallumer les rappels : aucun
  rappel pour une UE filtrée.
- Activer les notifications, régler le délai, vérifier avec le [mock temporel](../qualite.md) qu'une
  notification arrive bien avant un cours.
- Rappels actifs, ouvrir le Planning en vue jour, puis fermer l'application : les rappels des jours suivants
  restent (`adb shell dumpsys alarm` sur Android). Un vendredi, ceux de lundi y sont. Éteindre les rappels :
  plus aucun.
- Activer la synchronisation, choisir « UKit » : le calendrier doit être créé et peuplé. Relancer une
  synchronisation : aucun doublon.
- Sans groupe favori, ou sans calendrier cible : « Forcer une synchronisation » doit dire **ce qui
  manque** en toast, et non rester muet.
- Couper le réseau (interrupteur HORS LIGNE du menu de développement) et forcer : la ligne d'état garde
  la date du dernier succès **et** dit « Dernière tentative échouée il y a quelques secondes ».
  Éteindre puis rallumer l'interrupteur : l'échec disparaît — et la date aussi, parce qu'éteindre a
  retiré les cours de l'agenda ; rallumer et rechoisir le calendrier resynchronise **sans attendre**,
  et la date revient avec les cours.
- Menu de développement, onglet Temps, bloc Entretien : sous Expo Go, « tâche système : indisponible
  sous Expo Go » ; sur un build, « disponible » et « enregistrée » vraie dès que la synchronisation ou
  les rappels sont actifs, et « Réveiller la tâche » produit une tentative d'origine `tache`. Partout :
  avancer la date simulée de douze heures puis passer en arrière-plan et revenir produit une tentative
  d'origine `premier-plan` ; « Jouer l'entretien maintenant » en produit une d'origine `sonde`.
- Rappels actifs, « Oublier l'échéance » dans le bloc Entretien, application tuée puis rouverte : la
  ligne `[entretien] lancement : … rappels replanifies` dans Metro. Sans ce geste, le lancement dit
  `trop-tot` tant que douze heures **réelles** ne sont pas passées — la date simulée ne survit pas à
  une fermeture ([qualite.md](../qualite.md)).
- Changer de calendrier cible : les événements de l'ancien doivent avoir disparu.
- Messages de service en notification (sur un build) : couper l'interrupteur retire la ligne de la page
  Jetons push de la console, rallumer la fait revenir — voir le protocole de [pilotage.md](../pilotage.md#vérifier).
- **Sur une installation neuve** (désinstaller puis réinstaller) : terminer le parcours d'accueil doit
  faire paraître l'invite de notification **sans toucher aucun interrupteur**. Refuser, relancer :
  elle ne revient pas, et le panneau Testeur dit « sans-permission ».
- La rangée « Messages de service » et son interrupteur tiennent dans la carte : **un libellé long
  ne pousse plus l'interrupteur dehors** — il se plie, parce que la largeur d'un interrupteur est
  fixe. Vérifier aussi les rangées à valeur texte (Établissement, Langue, Calendrier), où la règle
  inverse tient : c'est la valeur qui cède, jamais le libellé.
- Calendriers du téléphone : la rangée dit « Aucun », l'écran liste les calendriers par source avec
  leur couleur, **sans** le calendrier cible de la synchronisation ; cocher deux calendriers, tuer
  l'application, revenir : la rangée dit « 2 choisis » et les deux sont cochés. Retirer la
  permission dans les réglages du système : l'écran montre l'encart et le bouton vers les réglages.
- Installation neuve : ouvrir les Réglages **n'ouvre aucune boîte du système** ; la section du
  calendrier n'a qu'une rangée, « Autoriser l'agenda », qui la demande ; la refuser deux fois ouvre
  les réglages du système.
- Ouvrir les Réglages avec un compte connecté puis se déconnecter et revenir : la ligne « Compte
  universitaire » doit passer de **Connecté** à **Non connecté** sans relancer l'application.
- Sur un établissement à lien d'abonnement, coller un lien puis revenir aux Réglages : la ligne « Lien
  de l'emploi du temps » doit dire **Connecté**.
- Réinitialiser l'application : le parcours d'accueil doit réapparaître, **et l'onglet Scolarité doit
  redemander les identifiants**. La sonde est celle qui a révélé le défaut, en vérifiant le jalon
  6-G : on revenait sur l'accueil en restant connecté.
- Ouvrir les six modales d'affilée — langue, filtres, calendrier, réinitialisation, désactivation de
  la synchronisation, établissement — et vérifier qu'elles ont **le même rayon, le même rembourrage
  et des boutons de même hauteur**. Aucun titre en majuscules, aucun vert de sélection.

## Limites connues

- **`expo-calendar` est lu par son API historique**, `import * as Calendar from 'expo-calendar/legacy'`,
  depuis la montée de socle ([6.1.x-A](../phase-6/6-1-x-a-montee-du-socle.md)) : au SDK 57, la racine
  du paquet porte l'API orientée objet (`ExpoCalendar`, `ExpoCalendarEvent`) et n'expose plus les
  fonctions `*Async` que sous forme de souches qui **lèvent** à l'appel — `tsc` les acceptait, la
  synchronisation aurait cassé sur appareil. Le sous-chemin est le même code qu'avant ; migrer vers
  l'API objet est une réécriture de la synchronisation, à faire à part, quand `/legacy` disparaîtra.

- **Vingt notifications au maximum**, sur la seule semaine en cache : les cours au-delà ne sont pas
  couverts tant que leur semaine n'a pas été consultée. C'est une décision, et la section
  Notifications le dit.
- **`extractRoomFromDescription` est heuristique.** Une description au format inattendu produit une
  salle absente ou fausse dans la notification.
- **`SettingsScreen` est un composant à classe de 450 lignes** portant seize champs d'état.
- **Les contrôles dessinés ne suivent pas les réglages d'accessibilité du système.** Quelqu'un qui a
  demandé des contrôles plus grands ne les verra pas grandir : c'est le prix d'une apparence unique
  sur les deux plateformes (6.1-E). Le clavier, lui, est servi — rôles `switch` et `adjustable`,
  état coché, valeur annoncée, et les actions « augmenter » / « diminuer » sur le curseur.

## Carte des fichiers

| Fichier | Rôle |
|---|---|
| [`screens/SettingsScreen.tsx`](../../src/features/Settings/screens/SettingsScreen.tsx) | écran d'onglet : état des réglages, gestionnaires, assemblage des sections et des modales |
| [`screens/AboutScreen.tsx`](../../src/features/Settings/screens/AboutScreen.tsx) | À propos : historique, sources, contact, crédits, mentions légales |
| [`screens/FiltersScreen.tsx`](../../src/features/Settings/screens/FiltersScreen.tsx) | l'écran des filtres d'UE : filtres actifs et leur croix, recherche, suggestions, saisie de code |
| [`screens/CalendriersAffichesScreen.tsx`](../../src/features/Settings/screens/CalendriersAffichesScreen.tsx) | l'écran des calendriers du téléphone affichés dans le Planning : par source, couleur, interrupteur, cible de synchronisation écartée (6.1.x-D) |
| [`shared/services/CalendarSyncHelpers.ts`](../../src/shared/services/CalendarSyncHelpers.ts) | les pièces sans état de la synchronisation : projection d'un cours vers un événement, création du calendrier `UKit`, résolution de la cible avant un passage, écriture d'un passage, retrait de ce qu'un passage a écrit |
| [`shared/services/calendrier/cible.ts`](../../src/shared/services/calendrier/cible.ts) · [`cible.test.ts`](../../src/shared/services/calendrier/cible.test.ts) | où écrire — calendrier en lecture seule ou disparu refusé, UKit en repli — et la cause d'un échec, purs |
| [`components/SettingsSections.tsx`](../../src/features/Settings/components/SettingsSections.tsx) | les six groupes : établissement, affichage (le thème y est entré en 7-J), notifications, calendrier, confidentialité (7-D — autonome : elle lit le réglage de la mesure par son hook), lancement |
| [`shared/ui/GroupeDeReglages.tsx`](../../src/shared/ui/GroupeDeReglages.tsx) | le groupe encadré et sa rangée : carré teinté, valeur qui cède, interrupteur, filets indentés (7-J) |
| [`components/PageDesReglages.tsx`](../../src/features/Settings/components/PageDesReglages.tsx) | le fond, l'en-tête d'onglet et la vue défilante, en Reanimated (7-J) |
| [`shared/etablissements/regroupement.ts`](../../src/shared/etablissements/regroupement.ts) · [`regroupement.test.ts`](../../src/shared/etablissements/regroupement.test.ts) | pur : la liste des établissements regroupée par campus, la recherche par nom, code, campus et alias (7-J) |
| [`components/SettingsModals.tsx`](../../src/features/Settings/components/SettingsModals.tsx) | la modale de choix générique (`SettingsChoicePopup`), ses habillages langue et calendrier, réinitialisation, extinction de la synchronisation |
| [`shared/ui/ChoixEtablissement.tsx`](../../src/shared/ui/ChoixEtablissement.tsx) | la modale d'établissement : la liste, puis la confirmation de ce qui sera effacé — partagée avec le formulaire de connexion depuis 6.1-A |
| [`shared/etablissements/bascule.ts`](../../src/shared/etablissements/bascule.ts) | la bascule d'établissement — purge, adoucissement, sélection — la même depuis les Réglages, l'accueil et le formulaire |
| [`shared/services/reglagesParEtablissement.ts`](../../src/shared/services/reglagesParEtablissement.ts) | la lecture des réglages cloisonnés par établissement, et les trois migrations de leur forme persistée |
| [`shared/services/reglagesParEtablissement.test.ts`](../../src/shared/services/reglagesParEtablissement.test.ts) | ses tests, joués par `npm test` |
