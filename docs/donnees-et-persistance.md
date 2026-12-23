# Données et persistance

Tout l'état durable de UKit vit sur l'appareil : il n'y a **aucun compte UKit, et rien de ce qui
appartient à l'utilisateur n'est stocké ailleurs**. L'application lit des sources publiques ou
universitaires ([sources-externes.md](sources-externes.md)) et conserve localement ce dont elle a
besoin.

La [base de publication](backend.md) introduite par la [Phase 6](phase-6/README.md) ne change pas
cette phrase : elle porte ce que **l'équipe** publie — annonces, référentiels,
[Blueprints](blueprints.md) — jamais ce qui appartient à l'utilisateur. Chacune de ces publications a
un socle embarqué dans le binaire, et l'application fonctionne sans jamais la joindre.

Deux supports :

- **AsyncStorage** — réglages, caches, favoris. Non chiffré.
- **SecureStore** (`expo-secure-store`) — identifiants CAS et données personnelles de l'étudiant.
  Chiffré par le trousseau de l'OS. **Ce qui survit à une désinstallation** : sur iOS, le trousseau ;
  sur Android, rien — le greffon exclut ses préférences de la sauvegarde du système, et la clé de
  chiffrement ne se restaure pas. C'est pourquoi l'identifiant testeur d'Android ne vient pas d'ici
  ([pilotage.md](pilotage.md#laudience-testeurs)).

## Le patron : manager singleton observable

Trois services suivent le même modèle. Ils sont instanciés une fois au niveau module, chargés au
démarrage par [`App.tsx`](../App.tsx), et diffusent leurs changements par un mini bus d'événements.

```ts
manager.on('evenement', callback);        // s'abonner
manager.unsubscribe('evenement', callback); // se désabonner
manager.notify('evenement', valeur);      // diffuser (et persister)
```

| Manager | Fichier | Porte |
|---|---|---|
| `SettingsManager` | [`AppCore.tsx`](../src/shared/services/AppCore.tsx) | thème, langue, groupes favoris, filtres UE, calendrier, notifications, premier lancement |
| `PlanningDataManager` | [`PlanningDataManager.ts`](../src/features/Planning/services/PlanningDataManager.ts) | liste des groupes, UE disponibles |
| `CampusDataManager` | [`CampusDataManager.ts`](../src/features/Campus/services/CampusDataManager.ts) | liste des bâtiments et de leurs salles |

Deux détails de comportement à connaître :

- **`SettingsManager.notify` persiste systématiquement**, y compris quand aucun abonné n'écoute :
  `saveSettings()` est appelé en première ligne. Toute mutation passant par `notify` est donc écrite
  sur disque. **Sauf pendant le chargement** (2026-08-30) : la restauration notifie en chemin — la
  langue avant les favoris — et une sauvegarde partait alors avec des favoris **vides**, qui
  écrasaient le stockage. Si aucun réglage ne notifiait ensuite, les groupes favoris disparaissaient
  au démarrage suivant — un défaut réel, signalé comme « mes groupes disparaissent parfois » et
  amplifié par les recharges de développement. L'écriture est verrouillée jusqu'à la fin de
  `loadSettings` (`_chargementTermine`, rouvert dans un `finally` pour qu'un chargement échoué ne
  condamne pas la session).
- **`PlanningDataManager.notify` persiste après diffusion**, mais sort immédiatement si l'événement
  n'a aucun abonné — la sauvegarde est alors sautée. C'est une asymétrie avec `SettingsManager` : ne
  pas supposer que `notify` garantit l'écriture partout.

`RootContainer` est le seul abonné React de `SettingsManager` : il traduit les événements `theme`,
`favoriteGroups`, `firstload`, `language` et `filter` en état React, publié ensuite dans `AppContext`.

Pourquoi des singletons plutôt qu'un contexte unique : ces états sont lus par du code hors React —
l'entretien et sa tâche de fond, le planificateur de notifications, `Translator`.
Un contexte ne serait pas accessible depuis ces points.

## Clés AsyncStorage

| Clé | Écrite par | Contenu | Durée de vie |
|---|---|---|---|
| `firstload` | `SettingsManager.saveSettings` | booléen : parcours d'accueil non terminé | jusqu'à la fin de l'onboarding ou une réinitialisation |
| `settings` | `SettingsManager.saveSettings` | objet unique : `calendar`, `theme`, `favoriteGroups`, `language`, `filters`, `calendarSyncEnabled`, `courseNotificationsEnabled`, `courseNotificationDelay`, **`etablissement`**, `calendriersAffiches` (les calendriers du téléphone affichés dans le Planning, 6.1.x-D — survit à une bascule d'établissement, pas à une réinitialisation), `messagesEnNotification` (6.1.x-E, vrai par défaut) | permanent |
| `groupList` | `PlanningDataManager` | liste complète des groupes Celcat — **le seul cache** depuis 6.1-C : l'écran de recherche tenait le sien (`groups`), effacé une fois au démarrage ([planning.md](features/planning.md#un-seul-cache-pour-la-liste-des-groupes)) | 7 jours (`groupListTimestamp`), servie datée en repli hors ligne |
| `groupListTimestamp` | `PlanningDataManager` | horodatage du dernier rafraîchissement | — |
| `buildingList` | `CampusDataManager` | bâtiments en accès libre et leurs salles | 7 jours (`buildingListTimestamp`) |
| `buildingListTimestamp` | `CampusDataManager` | horodatage du dernier rafraîchissement | — |
| `occupation@1:<bâtiment>:<jour>` | [`OccupationService`](../src/features/Campus/services/OccupationService.ts) | `{ horodatage, salles: [{ roomId, ok, events }] }` — l'occupation d'un bâtiment pour un jour, chaque salle avec son verdict ([campus-salles-libres.md](features/campus-salles-libres.md#décisions-de-conception)) | 10 minutes (horloge réelle) ; purgée par la simulation temporelle |
| `<groupes>@YYYY/MM/DD` | [`ScheduleList`](../src/features/Planning/components/ScheduleList.tsx) | `{ data, date }` — emploi du temps d'un jour | sans expiration, repli hors ligne |
| `<groupes>@Week<année ISO>-<n>` | `ScheduleList` | `{ data, date }` — emploi du temps d'une semaine ; l'année ISO dans la clé depuis le 2026-11-10, sans quoi la semaine 1 d'une année resservait celle de l'année précédente (les clés `@Week<n>` d'avant restent jusqu'à la prochaine purge) | sans expiration, repli hors ligne |
| `previousSyncData` | `SettingsManager.syncCalendar` | table `id d'événement Celcat → id d'événement système` — lue aussi par le Planning, qui ne relit jamais ce qu'elle nomme (6.1.x-D) | jusqu'à désactivation de la synchronisation |
| `previousSyncTime` | `SettingsManager.syncCalendar` | horodatage de la dernière synchronisation | idem |
| `calendarSyncAttempt` | `SettingsManager.syncCalendar` | la dernière tentative, réussie ou non : `{ at, ok, origine }` ([features/settings.md](features/settings.md#la-dernière-tentative-est-persistée-et-linterrupteur-lefface)) | effacée par l'interrupteur quand elle est un échec |
| `entretien@1` | [`entretien.ts`](../src/shared/services/entretien.ts) | horodatage du dernier entretien joué, qui décide du suivant (douze heures) | permanent |
| `push@1` | [`shared/push`](../src/shared/push/index.ts) | la dernière inscription déposée pour les notifications — jeton, campus, version, plateforme, testeur — et sa date : ce qui décide si la base est à réécrire (6.1.x-E) | effacée par l'interrupteur ; redéposée tous les sept jours |
| `mesures@1` | [`shared/mesure`](../src/shared/mesure/index.ts) | la file des compteurs anonymes qui attendent de partir (7-D) : des lignes `{ jour, heure, evenement, cle, campus, version, plateforme, testeur, n }`, bornée à 500 — les jours les plus anciens partent d'abord —, écrite au plus une fois par seconde après un comptage, et tout de suite après un lot accepté | soustraite à chaque lot que la base accepte ; vidée par l'interrupteur « Statistiques anonymes » |
| `mesure-reglage@1` | [`shared/mesure/reglage.ts`](../src/shared/mesure/reglage.ts) | l'interrupteur « Statistiques anonymes » : `{ actif }` ; absent ou illisible, actif | remis à actif par « Réinitialiser l'application » |
| `communaute-appattest@1` | [`shared/communaute/appareil.ts`](../src/shared/communaute/appareil.ts) | `{ cle, enregistree }` : l'identifiant de la clé App Attest de l'iPhone, et si la fonction `communaute` l'a enregistrée (phase 8, lot 1) | oublié quand Apple ou la fonction refuse la clé ; une réinstallation le perd avec la clé |
| `communaute-installation@1` | [`shared/communaute/appareil.ts`](../src/shared/communaute/appareil.ts) | la marque de cette installation : sans elle, le secret de la communauté trouvé au trousseau est celui d'une installation passée — iOS garde le trousseau à la désinstallation — et se remplace | perdue à la désinstallation, à dessein |
| `communaute-signalements@1` | [`shared/communaute`](../src/shared/communaute/index.ts) | `{ jour, curseur, lignes }` : les signalements du jour de Paris, tels que la base les rend, et le `maj_le` le plus récent vu, d'où repart la lecture suivante | remplacé le jour suivant |
| `communaute-officiels@1` | [`shared/communaute`](../src/shared/communaute/index.ts) | les états officiels qui valaient à la dernière lecture, tels que la base les rend (phase 8, lot 2) : relus en entier à chaque fiche, le cache ne sert qu'hors ligne, filtré sur ce qui vaut encore | remplacé à chaque lecture |
| `retours-connus@1` | [`shared/retours/memoire.ts`](../src/shared/retours/memoire.ts) | « Mes retours » : chaque retour envoyé de l'appareil, son texte, sa clé de réponse s'il l'a demandée, son état et ses réponses relus, combien ont été vues et annoncées (phase 8, lot 3) | jamais effacé par l'application ; la réinitialisation l'emporte, clés comprises |
| `retours-a-envoyer@1` | [`shared/retours/memoire.ts`](../src/shared/retours/memoire.ts) | la boîte d'envoi : les retours qui attendent le réseau, tout ce qu'il faut pour les déposer, et le chemin de leurs captures dans `Paths.document/retours/<local>/` | vidé à chaque dépôt accepté ou refusé |
| `examens-planning@1` | [`shared/examens`](../src/shared/examens/index.ts) | le réglage « Examens » du Planning : `{ affichees }` ; absent ou illisible, les épreuves s'affichent (décision du 2026-12-03, lot 8). Les épreuves elles-mêmes sont au trousseau | remis à son défaut par « Réinitialiser l'application » |
| `retours-brouillon@1` | [`shared/retours/memoire.ts`](../src/shared/retours/memoire.ts) | ce que l'étudiant a commencé à écrire : nature, texte, campus, volontariat, adresse | effacé à l'envoi, ou quand tout est vidé |
| `retours-proposition@1` | [`shared/retours/memoire.ts`](../src/shared/retours/memoire.ts) | `{ jour, jamais }` : le jour de la dernière proposition après une capture, et « Ne plus proposer » | réglé dans Réglages, Confidentialité |
| `retours-lecture@1` | [`shared/retours/memoire.ts`](../src/shared/retours/memoire.ts) | l'instant de la dernière relecture des réponses : l'entretien relit au plus toutes les six heures | remplacé à chaque relecture |
| `problemes-votes@1` | [`shared/retours/problemes.ts`](../src/shared/retours/problemes.ts) | les problèmes connus où l'appareil a dit « Moi aussi » : un vote ne porte aucun identifiant, l'appareil seul s'en souvient | les deux cents derniers |
| `problemes-connus@1` | [`shared/retours/problemes.ts`](../src/shared/retours/problemes.ts), par [`suivis.ts`](../src/shared/retours/suivis.ts) | les problèmes connus publiés, tels que la base les rend, pour le hors-ligne | remplacé à chaque lecture |
| `idees@1` | [`shared/retours/idees.ts`](../src/shared/retours/idees.ts) | les idées publiées de la boîte à idées, telles que la base les rend, pour le hors-ligne (phase 8, lot 4) | remplacé à chaque lecture |
| `idees-votes@1` | [`shared/retours/idees.ts`](../src/shared/retours/idees.ts) | les idées que l'appareil a soutenues : comparées aux statuts publiés, elles annoncent la sortie d'une idée ; un vote ne porte aucun identifiant | les deux cents derniers |
| `idees-annoncees@1` | [`shared/retours/idees.ts`](../src/shared/retours/idees.ts) | les idées livrées dont la sortie a déjà été annoncée | les deux cents dernières |
| `idees-lecture@1` | [`shared/retours/idees.ts`](../src/shared/retours/idees.ts) | l'instant de la dernière lecture qui guette une sortie : au plus toutes les six heures, et seulement si l'appareil a soutenu une idée | remplacé à chaque lecture |
| `sondages-votes@1` | [`features/Campus/services/SondageService.ts`](../src/features/Campus/services/SondageService.ts) | `{ <annonce>: <choix> }` : le choix de l'appareil dans chaque sondage, seul à le savoir (phase 8, lot 4) | les cent derniers |
| `notation@1` | [`shared/notation`](../src/shared/notation/index.ts) | `{ jours, demandee, avis }` : les jours d'usage réussi, celui de la dernière demande de note, celui de la dernière question d'avis ([cadence](../src/shared/notation/cadence.ts)) | les dix derniers jours |
| `communaute-regles-rappelees@1` | [`features/Campus/communaute/rappelDesRegles.ts`](../src/features/Campus/communaute/rappelDesRegles.ts) | la marque du rappel des règles de la communauté, montré une fois à la première contribution | perdue à la désinstallation, avec la clé de l'appareil : le rappel revient avec elle |
| `crous_favorites` | [`useFavorites`](../src/features/Campus/hooks/useFavorites.ts) | identifiants de restaurants favoris | permanent |
| `library_favorites` | `useFavorites` | identifiants de BU favorites | permanent |
| `freeroom_favorites` | `useFavorites` | identifiants de bâtiments favoris | permanent |
| `crous_filter` | [`useSavedFilter`](../src/features/Campus/hooks/useSavedFilter.ts) | filtre actif (`all` / `resto` / `market`) | permanent |
| `library_filter` | `useSavedFilter` | filtre actif (`all` / `open`) | permanent |
| `aetherius/blueprints@1` | le registre du moteur, via [`registry.ts`](../src/shared/aetherius/registry.ts) | la **surcouche** des Blueprints publiés : un document unique portant, par nom, le texte servi et son empreinte | jusqu'à la prochaine publication ou un retour à l'embarqué |
| `salutations@1` | [`Scolarite/salutations`](../src/features/Scolarite/salutations/index.ts) | la **surcouche** des salutations publiées, telle que l'application la projette | jusqu'au prochain rafraîchissement |
| `publication@1` | [`shared/publication`](../src/shared/publication/index.ts) | ce que l'équipe publie, section par section, avec son empreinte et l'heure de la lecture | un quart d'heure, le délai que la base indique ; une section ne se remplace que si elle a changé |
| `manifeste-lu@1` | [`shared/publication/blueprints`](../src/shared/publication/blueprints.ts) | le jour et l'empreinte du dernier manifeste de Blueprints lu en entier | un jour, ou jusqu'au manifeste suivant |
| `mesures-envoi@1` | [`shared/mesure`](../src/shared/mesure/index.ts) | l'heure du dernier envoi abouti des compteurs | six heures |
| `batiments@1` | [`shared/locations`](../src/shared/locations/index.ts) | la **surcouche** du référentiel des lieux : un document unique portant, par code, les champs publiés | jusqu'au prochain rafraîchissement |
| `etablissements@6` | [`shared/etablissements`](../src/shared/etablissements/index.ts) | la **surcouche** du catalogue : un document unique portant, par code, l'établissement publié ; `@6` depuis que la projection lit `edt.abonnement.blueprint_lien` (lot 3, la valeur vit dans la colonne `edt` déjà lue), `@5` pour `credits`, `campus` et `alias` ([7-I](phase-7/7-i-releve-et-vocabulaire.md)) — un cache antérieur n'est plus relu, et le socle reprend la main jusqu'au premier rafraîchissement | jusqu'au prochain rafraîchissement |
| `visuels@1` | [`shared/visuels`](../src/shared/visuels/index.ts) | la **surcouche** des visuels : un document unique portant, par `domaine:cle`, la photo publiée — ou `null`, qui dit « n'en montre aucune » | jusqu'au prochain rafraîchissement |
| `messages@1` | [`shared/messages`](../src/shared/messages/index.ts) | les **messages de service** publiés, lignes brutes, pour qu'un incident en cours se montre dès le lancement, même sans réseau ([pilotage.md](pilotage.md)) | jusqu'au prochain rafraîchissement |
| `messages-vus@1` | [`shared/messages/vus.ts`](../src/shared/messages/vus.ts) | les clés des messages de service déjà fermés — un signet, par appareil | élagué contre chaque lecture réussie ; effacé par une réinitialisation |
| `testeur@1` | [`shared/testeur`](../src/shared/testeur/statut.ts) | `{ id, testeur }` : la dernière réponse à « cet appareil est-il enregistré comme testeur ? », avec l'identifiant qu'elle concernait | jusqu'au prochain rafraîchissement ; caduc si l'identifiant change |

Le préfixe `<groupes>` est le nom du groupe, ou la concaténation des groupes favoris jointe par `+`
quand la vue affiche le planning agrégé.

> **Les deux clés d'emploi du temps n'ont pas bougé au jalon [6-E](phase-6/6-e-planning.md)**, et
> c'est la règle qui a gouverné ce jalon. Le cache enveloppe l'appel, avant comme après : leur nom,
> leur contenu, leur absence d'expiration et le bandeau daté sont identiques. Seule la nature de
> l'appel du milieu a changé. C'est ce qui rend la bascule invisible sur la seule fonctionnalité que
> l'application promet de faire marcher hors ligne — et ce qui permettrait de la défaire.

Les quatre clés de surcouche sont les seules du tableau à porter **un document unique pour plusieurs
entrées**, et c'est délibéré : un document illisible fait perdre la surcouche entière et l'application
retombe sur son socle embarqué. C'est le sens du repli, et c'est préférable à un index réparti sur
plusieurs clés qui pourrait se contredire. Pour les Blueprints, l'empreinte de chaque entrée est
d'ailleurs **revérifiée à chaque lecture** — un cache local n'est pas plus digne de confiance qu'un
CDN ([blueprints.md](blueprints.md)). Le référentiel des lieux et le catalogue n'ont pas cette garde,
et n'en ont pas besoin : ce sont des coordonnées et des noms, pas de la donnée exécutable. Le
catalogue *nomme* en revanche des Blueprints — et c'est le registre, pas lui, qui décide si l'un
d'eux a le droit d'exister ([6-G](phase-6/6-g-etablissements.md)).

### Ce qu'un changement d'établissement efface

Mêler les données de deux facs serait pire que de tout redemander : un planning gardé s'afficherait
sous une autre université sans que rien ne le dise, et c'est exactement la donnée fausse silencieuse
que la Phase 6 existe pour supprimer. `purgerDonneesEtablissement()`
([`shared/etablissements/purge.ts`](../src/shared/etablissements/purge.ts)) efface donc `groupList`,
`groupListTimestamp`, `buildingList`, `buildingListTimestamp`, `freeroom_favorites`,
`batiments@1`, **tous** les caches de planning (`…@Week…` et `…@AAAA/MM/JJ`), ainsi que les deux clés
`SecureStore` de la session universitaire. Les réglages — groupes favoris, filtres d'UE — sont remis à
zéro par `SettingsManager` dans le même geste.

La file de la mesure, `mesures@1`, reste elle aussi : chaque ligne porte le campus sous lequel elle a
été comptée, et elle part telle quelle (7-D).

`crous_favorites`, `library_favorites` et leurs filtres **restent**, et c'est une décision : ils
pointent Croustillant et Affluences, deux sources **nationales**. Un étudiant qui passe d'une fac
bordelaise à l'autre garde la même bibliothèque préférée. **La réinitialisation, elle, les efface**
(6.1-C, `purgerDonneesCampusNationales`) : ici on ne va nulle part, et quelqu'un qui efface tout
s'attend à ce que tout parte — deux listes distinctes dans `purge.ts`, pour que la bascule n'y touche
pas.

**La réinitialisation depuis les réglages joue la même purge.** Elle ne l'a pas toujours fait : elle
laissait la session universitaire en place, ce qui n'était pas faux tant qu'il n'y avait qu'une
université — et qui l'est devenu dès que le parcours d'accueil s'est mis à redemander l'établissement.
Le module vit à part de `index.ts` pour que `AppCore` puisse l'appeler sans tirer le client de la base
sur le chemin de démarrage.


**Ce qui n'est jamais mis en cache : les événements des calendriers du téléphone.** Le Planning les
lit à chaque affichage par `expo-calendar` ([planning.md](features/planning.md#les-calendriers-du-téléphone-dans-le-planning)) :
la donnée est locale et instantanée, et les figer servirait du périmé au repli hors ligne. Les clés
`<groupes>@…` ne reçoivent que les cours.

## Clés SecureStore

Gérées exclusivement par [`SecureStoreService.ts`](../src/shared/services/SecureStoreService.ts).

| Clé | Contenu |
|---|---|
| `UKIT_CAS_COMPTES` | le compte universitaire, **indexé par code d'établissement** : `{ "bordeaux": { username, password } }` |
| `UKIT_COLD_DATA_PAR_ETAB` | les données étudiant lues une fois — prénom, numéro étudiant, INE, adresse mail, date de naissance — **indexées par code d'établissement** |
| `UKIT_EDT_LIENS` | les liens d'abonnement à l'emploi du temps, **indexés par code d'établissement** : `{ "autre": "https://…" }` |
| `UKIT_EDT_PERSONNELS` | l'emploi du temps personnel trouvé dans le dossier, **indexé par code d'établissement** : `{ "bordeaux-inp": { nom, ressource } }` |
| `UKIT_PROPOSITIONS` | ce que le dossier a proposé et qui **n'a pas encore reçu de réponse**, indexé par code d'établissement. Une entrée disparaît quand l'étudiant a tranché |
| `UKIT_WIDGETS_PAR_ETAB` | la dernière valeur lue par chaque **widget** de Scolarité — compteur, détail, date de lecture —, **indexée par code d'établissement** |
| `UKIT_EXAMENS_PAR_ETAB` | les **épreuves** lues sur le planning d'examens d'Apogée (phase 8, lot 8) : la liste, le numéro d'anonymat, le numéro étudiant de la page (son titulaire, comparé au dossier), la date de lecture, **indexés par code d'établissement**. La seule clé dont la lecture dit son échec : l'agenda ne retire pas une épreuve que le trousseau a refusé de rendre ([`shared/examens`](../src/shared/examens/index.ts)) |
| `UKIT_INSTALLATION_ID` | la **graine de l'identifiant testeur sur iOS** (6.1-B, dérivée depuis 6.2.x) : un secret tiré une fois, dont l'empreinte dit si l'appareil est un testeur. Android n'en a pas besoin, sa graine est le SSAID du système. **Pas indexé** — un appareil, un identifiant. Rien ne l'efface, pas même la réinitialisation complète ; le trousseau iOS survit à une désinstallation. Ne quitte jamais l'appareil ([pilotage.md](pilotage.md#laudience-testeurs)) |
| `UKIT_COMMUNAUTE_SECRET` | le **secret de l'appareil auprès de la communauté** (phase 8, lot 1) : 32 octets tirés une fois, en base64, envoyés avec chaque contribution d'un Android ou d'un iPhone sans App Attest ; la base n'en garde que l'empreinte, sa clé serveur ([1-base-communautaire.md](phase-8/1-base-communautaire.md#3-la-clé-serveur-dun-appareil)). **Rien à voir avec l'identifiant d'installation**, qui ne part jamais. « Réinitialiser l'application » ne l'efface pas ; une désinstallation — ou la remise à zéro complète du menu de développement, qui efface la marque `communaute-installation@1` — en fait tirer un autre |

**Les sept premières clés sont cloisonnées par établissement**, et les deux premières ne l'étaient pas avant le
2026-08-22. Elles portaient une session unique, effacée à chaque bascule : revenir à sa fac d'origine
obligeait à se reconnecter, alors que tout le reste survivait — ce qui le faisait passer pour un
défaut plutôt que pour une règle. La règle, elle, est celle que le dépôt a déjà appliquée aux groupes
favoris (6-I) puis aux liens (6-J) : *les données de deux facs ne se **mélangent** pas, ce qui ne veut
pas dire qu'il faille les oublier*. On ne lit jamais que l'entrée de l'établissement actif, donc rien
ne se mélange, et un retour retrouve sa session.

> **Les clés d'avant — `UKIT_CAS_CREDENTIALS` et `UKIT_COLD_DATA` — ne sont plus écrites.** Elles sont
> lues une dernière fois au premier accès, converties sous le code de l'établissement sélectionné,
> puis supprimées. Sans cette conversion, la correction aurait déconnecté tout le parc installé le jour
> de sa mise à jour, produisant une fois exactement le défaut qu'elle supprime. La suppression vient
> **après** l'écriture : dans l'ordre inverse, une interruption entre les deux perdrait la session.

La déconnexion explicite retire l'entrée de **l'établissement actif** seulement — elle n'a aucune
raison d'emporter le compte d'une autre fac. Seule la réinitialisation efface tout
(`purgerTrousseau`). Aucune de ces données ne quitte l'appareil.

**`UKIT_EDT_LIENS` est dans le trousseau et non dans les réglages, et ce n'est pas de la prudence de
principe** : un lien d'abonnement personnel ouvre un emploi du temps **nominatif sans demander
d'identifiant**. Il vaut donc un mot de passe et se range avec eux (jalon
[6-J](phase-6/6-j-compte-et-sources-par-etablissement.md)).

**`UKIT_EDT_PERSONNELS` est là pour exactement la même raison, et elle est mesurée** : l'export
anonyme d'ADE accepte n'importe quel identifiant de ressource et rend l'emploi du temps correspondant,
sans authentification. Le nombre lu dans l'agenda de l'étudiant vaut donc un secret. Il se comporte
comme un lien : il **survit** à un changement d'établissement — il n'est lu que sous la fac qui le
porte —, la déconnexion n'y touche pas, et seule la réinitialisation l'efface
([scolarite.md](features/scolarite.md#lidentifiant-ade-vaut-un-secret)).

Une **seule** clé porte tous les établissements, pour deux raisons : `expo-secure-store` est fait pour
un petit nombre de petites valeurs — une clé par établissement ferait grandir le trousseau avec le
catalogue —, et une table unique rend le cloisonnement lisible au même endroit que sa lecture
([`lienEdt.ts`](../src/shared/etablissements/lienEdt.ts)). Elle **survit** à un changement
d'établissement, contrairement aux deux autres : un lien n'est lu que sous la fac qui le porte, donc
rien ne se mélange à le garder, et faire recoller à chaque aller-retour un lien déjà donné serait une
punition sans raison. Seule la réinitialisation l'efface.

## Stratégies de cache

Trois régimes coexistent, chacun adapté à la volatilité de la donnée :

**1. Cache à expiration (7 jours) — listes de référence.**
Groupes et bâtiments changent au rythme des semestres. `loadData()` lit le cache, compare son
horodatage à `Date.now()`, et ne va au réseau que si le délai est dépassé. En cas d'échec réseau, la
liste reste vide pour la session.

**2. Cache de repli sans expiration — emploi du temps.**
`ScheduleList.fetchSchedule` tente **toujours** le réseau d'abord si une connexion est détectée
(`isConnected()` via NetInfo), écrit le résultat en cache, et ne lit le cache que si l'appel échoue
ou si l'appareil est hors ligne. Quand le cache est servi, un bandeau affiche la date de la donnée
(`OFFLINE_DISPLAY_FROM_DATE`). Ce cache n'expire jamais et n'est jamais purgé : voir les limites.

**3. Pas de cache — données temps réel.**
Restaurants et menus CROUS, affluence et horaires des BU, annonces de vie étudiante : ces données sont
rechargées à chaque montage d'écran. Les mettre en cache n'aurait pas de sens (une affluence de
bibliothèque périmée est pire qu'un chargement). L'occupation des salles en faisait partie jusqu'à
7-C ; elle a désormais son régime, **dix minutes par bâtiment et par jour**, parce qu'elle est
éditoriale et que le gaspillage mesuré était le va-et-vient sur une même fiche
([campus-salles-libres.md](features/campus-salles-libres.md#décisions-de-conception)).

**4. Le cache disque des images** (7-C). Les visuels distants passent par `expo-image` en
`memory-disk` : ce cache n'a pas de clé à nous, il est celui de la plateforme, et il fait qu'une
ouverture de l'onglet Campus ne redemande plus les visuels déjà vus — l'egress qu'il fallait gagner
([7-C](phase-7/7-c-economie-et-socle.md#2-les-images)). La visionneuse plein écran reste hors de lui.

Le jalon [6-D](phase-6/6-d-campus.md) a fait passer les restaurants et les bibliothèques derrière le
moteur et **n'a pas touché à cette décision** : il l'écrit simplement là où on la cherche. Elle mérite
d'être relue avant d'être « corrigée », parce que les cinq appels n'ont pas la même volatilité — la
liste des restaurants change quelques fois par an, une affluence toutes les cinq minutes. Ce qui les
range ensemble n'est pas la volatilité mais la **conséquence d'une donnée périmée** : un horaire de
BU faux envoie quelqu'un devant une porte fermée. La contrepartie est assumée et désormais visible :
hors ligne, ces écrans sont vides, mais ils disent **pourquoi**.

Les annonces sont le cas limite de ce régime, et il vaut d'être dit : elles viennent désormais de
notre [base de publication](backend.md), qui les sert en quelques kilo-octets et change quelques fois
par mois. Un cache y aurait du sens — c'est ce qui leur permettrait de survivre hors ligne, et ce qui
réduirait la bande passante quand le parc grandira. Il n'est pas fait, délibérément : le jalon 6-B a
préféré rendre l'échec **visible** plutôt que de le masquer derrière une donnée d'hier. Le jour où il
arrivera, le filtre d'expiration applicatif de
[`BdeMapping`](../src/features/Campus/services/BdeMapping.ts) sera exactement ce qui empêchera
d'afficher une annonce périmée sortie du cache — c'est pour ça qu'il est doublé avec la politique de
lecture.

### 4. Socle embarqué et surcouche distante — la donnée publiée

Ce que l'équipe publie suit un régime à part, et c'est celui qui porte la promesse du
[dos applicatif](backend.md) : **le binaire porte un socle, la base ne fait que le mettre à jour**.
L'application doit démarrer et s'utiliser au premier lancement, hors ligne, sans avoir jamais joint
quoi que ce soit.

| Publication | Socle embarqué | Surcouche | Branchée |
|---|---|---|---|
| Blueprints | [`blueprints/`](../blueprints/) | bucket `blueprints` + manifeste | **6-C** |
| Référentiel des bâtiments | [`assets/locations.json`](../assets/locations.json) | table `batiments` | **6-D** |
| Établissements | l'établissement historique, en dur | table `etablissements` | 6-G |
| Annonces de vie étudiante | *aucun* | table `annonces` | **6-B** |
| Visuels de contenu | *aucun* — l'image de la source | table `visuels` | passe de finition |
| Messages de service | *aucun* — par nature, ce qu'on ne connaissait pas à la construction | table `service_messages`, cache `messages@1` | **6.1-B** |
| Audience testeurs | *aucun* — « non » par défaut | colonne `id` de `testeurs`, cache `testeur@1` | **6.1-B** |

Les deux surcouches livrées suivent la même mécanique et le même rythme : rafraîchies au démarrage et
au retour au premier plan, jamais dans le chemin d'un run ni d'un rendu, jamais bloquantes, et
toujours réductibles au socle. Elles diffèrent sur un point, et c'est ce qui justifie que le
référentiel n'ait pas repris les neuf gardes du registre : un Blueprint est de la **donnée
exécutable** — il ne peut donc pas ajouter un nom absent du binaire — là où un bâtiment est une
coordonnée, qu'une publication a le droit d'ajouter.

Les annonces sont l'exception, et volontairement : une annonce n'a pas de valeur par défaut
raisonnable, et en figer une dans le binaire reviendrait à livrer un contenu éditorial périmé à
chaque installation. Leur absence produit une section vide, pas une application cassée.

Les visuels sont l'autre exception, et pour une raison inverse : ils ont bien un socle, mais il
n'est **pas dans le binaire** — c'est l'image que la source publie déjà. La table ne fait que la
corriger, ce qui rend le mécanisme intégralement retirable et son absence strictement invisible. Le
cache local, lui, existe pour la raison symétrique de celle des lieux : sans lui, une photo retirée
parce qu'elle était fausse **reviendrait** au premier lancement hors ligne.

## Invalidation

- **Changement d'heure simulée** — [`TimeMockService`](../src/shared/services/TimeMockService.ts)
  purge les clés d'emploi du temps (celles contenant `@Week` ou correspondant à `@YYYY/MM/DD`) à
  chaque activation ou désactivation du mock, pour que les vues ne montrent pas la donnée de la vraie
  date. Voir [qualite.md](qualite.md).
- **Changement de calendrier de synchronisation** — `setSyncCalendar` supprime d'abord tous les
  événements précédemment créés, puis efface `previousSyncData` et `previousSyncTime`.
- **Réinitialisation de l'application** — `SettingsManager.resetSettings()` remet thème, langue,
  favoris, filtres et `firstload` à leurs valeurs par défaut, joue la purge d'établissement (caches
  d'emploi du temps compris), efface les favoris et filtres du Campus (6.1-C) et **tout le trousseau**
  ([features/settings.md](features/settings.md#décisions-de-conception)). Les surcouches publiées
  restent : elles n'appartiennent pas à l'utilisateur.

## Migration de format

Une seule migration existe, dans `applySettingsData` : les versions antérieures stockaient un unique
`groupName`, remplacé par le tableau `favoriteGroups`. Si `groupName` est présent et `favoriteGroups`
absent, le premier est converti en tableau à un élément. Ce code doit rester tant que des
installations anciennes peuvent être mises à jour.

## Limites connues

- **Les caches d'emploi du temps ne sont jamais purgés.** Une clé est écrite par jour consulté et par
  semaine consultée, pour chaque combinaison de groupes. Sur une année d'usage, cela représente
  plusieurs centaines d'entrées qui ne disparaissent qu'à la désinstallation.
- **La lecture de cache accepte trois formes** (`cache.data`, `cache.dayData`, `cache.weekData`) :
  vestige d'un format antérieur. Seule `data` est écrite aujourd'hui.
- **AsyncStorage n'est pas chiffré.** Les groupes suivis et les favoris sont lisibles par toute
  personne ayant accès au stockage de l'application. Seules les données de
  [Scolarité](features/scolarite.md) sont protégées.
- **Aucun verrouillage de concurrence.** Deux écritures simultanées sur la même clé (par exemple deux
  écrans Campus modifiant les mêmes favoris) s'écrasent mutuellement, le dernier arrivé gagne.
