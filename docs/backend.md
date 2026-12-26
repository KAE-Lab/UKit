# La base : Supabase

UKit s'appuie sur un projet **Supabase** pour publier ce qu'il publie : les
[Blueprints](blueprints.md), le contenu éditorial, les référentiels et le catalogue des
établissements.

> **État actuel.** Le projet existe, son schéma et ses politiques sont appliqués, ses deux buckets
> sont créés, **les annonces de vie étudiante y sont lues** depuis le jalon
> [6-B](phase-6/6-b-supabase.md), **le bucket de livraison sert les Blueprints et leur manifeste**
> depuis le jalon [6-C](phase-6/6-c-livraison.md), et **le référentiel des bâtiments surcouche le
> fichier embarqué** depuis le jalon [6-D](phase-6/6-d-campus.md), et **le catalogue des
> établissements pilote l'interface** depuis le jalon [6-G](phase-6/6-g-etablissements.md) — c'est
> lui qui porte le second établissement, ajouté sans release —, et **les messages de service sont
> lus, ciblés et journalisés** depuis le jalon [6.1-B](phase-6/6-1-b-pilotage-a-distance.md)
> ([pilotage.md](pilotage.md)). Ce qui est écrit ici avant d'exister est marqué comme tel.

## Ce que la base est, et ce qu'elle n'est pas

**Elle est un point de publication.** Ce qu'elle porte, c'est ce que l'équipe publie : des fichiers
d'instructions, des annonces, des coordonnées de bâtiments, une liste d'universités.

**Elle n'est pas un intermédiaire.** Aucune requête vers une source universitaire ne passe par elle,
aucun identifiant universitaire ne la traverse, et rien n'y est écrit que l'étudiant n'ait choisi
d'envoyer ou qu'un interrupteur ne coupe. L'application fonctionne
sans jamais la joindre : chaque chose qu'elle publie a un **socle embarqué** dans le binaire, et la
base ne fait que le mettre à jour.

**Une écriture, depuis [6.1.x-E](phase-6/6-1-x-e-notifications-push.md)** : le jeton push d'un
appareil, avec ce qu'il faut pour le cibler — campus, version, plateforme, statut de testeur —, par
deux fonctions `security definer` et jamais par la table. Pseudonyme, effacé par l'interrupteur des
Réglages, dit dans [PRIVACY.md](../PRIVACY.md). La mesure de [7-D](phase-7/7-d-la-mesure.md) en est
la deuxième ; **la communauté**, depuis le [lot 1 de la phase 8](phase-8/1-base-communautaire.md), la
troisième — signalements et votes —, et les **retours** écrits dans l'application, depuis le
[lot 3](phase-8/3-formulaire.md), la quatrième ; ces deux-là passent par une Edge Function qui atteste
l'appareil ([plus bas](#le-chemin-décriture-de-la-communauté)). Tout le reste de cette page tient : la
base ne relaie rien, et l'application vit sans elle.

C'est ce qui permet au [README](../README.md) de promettre que rien ne transite en silence : aucun
compte n'est requis, les deux écritures automatiques se coupent d'un interrupteur, et les deux autres
ne partent que d'un geste de l'étudiant — un signalement d'une liste fermée, un vote, un retour dont
le contexte se montre avant l'envoi —, ce que [PRIVACY.md](../PRIVACY.md) décrit avec ses durées. Le moteur
est embarqué précisément pour ça — un moteur hébergé aurait fait sortir toutes les requêtes d'une
seule adresse et fait transiter les identifiants CAS par une machine tierce.

## Le projet et ses clés

Plan **Pro** depuis le 2026-09-14 (gratuit jusque-là), un seul projet en région européenne, pas de
préproduction — une correction publiée est une correction en production. C'est acceptable pour du contenu ; pour les Blueprints, c'est
l'interrupteur d'arrêt qui rattrape ([6-C](phase-6/6-c-livraison.md)).

La procédure de création et d'application du schéma est dans
[`supabase/README.md`](../supabase/README.md).

| Clé | Où elle vit | Ce qu'elle peut |
|---|---|---|
| `anon` | dans le binaire, via [`app.config.ts`](../app.config.ts) → `extra` | exactement ce que les politiques autorisent : lire le contenu publié |
| `service_role` | secret de CI et poste du publieur, **jamais** dans l'application | tout, politiques contournées |

Une troisième variable passe par le même chemin sans être une clé : `BLUEPRINTS_REMOTE`. À `false`,
elle fait ignorer durablement la surcouche publiée — le troisième interrupteur d'arrêt, le seul qui
se pose à la construction du binaire ([blueprints.md](blueprints.md#revenir-en-arrière)).

La clé `anon` est **publique par conception** : elle est lisible dans n'importe quel binaire. Ce n'est
pas un secret mal gardé, c'est un identifiant. La frontière de sécurité, ce sont les politiques.

Les deux valeurs arrivent par l'environnement — [`app.config.ts`](../app.config.ts) charge déjà
`dotenv` — en silence, `config({ quiet: true })`, depuis la version 17 qui annonce chaque chargement — pour `SENTRY_DSN`. `.env.example` documente les noms ; pour les builds, les variables
EAS portent les valeurs sur les trois environnements (`production`, `preview`, `development`), en
visibilité **plaintext** — la clé publiable est un identifiant, pas un secret, et la ranger comme tel
brouillerait la seule distinction qui compte ici. Commande :
[`supabase/README.md`](../supabase/README.md).

**Une conséquence à connaître** : `app.config.ts` lit l'environnement au moment où il construit la
configuration, pas à l'exécution. Changer `.env` demande donc un redémarrage du serveur de
développement (`npx expo start -c`), pas un simple rechargement — c'est ce qui rend les sondes de
chemin dégradé un peu lentes, et ce qui explique qu'on les regroupe.

> **La clé `service_role` est la clé de la production.** Qui la détient peut publier un Blueprint que
> tous les appareils joueront. Elle ne circule pas, elle ne s'écrit pas dans un fichier versionné, et
> l'accès au projet se traite comme un accès de production — parce que c'en est un.

## Le schéma

Source : [`supabase/schema.sql`](../supabase/schema.sql). Il s'applique depuis le fichier, jamais
depuis l'interface web : ce qui est fait à la main n'est pas reproductible.

| Table | Contenu | Lue par | Depuis | Socle embarqué |
|---|---|---|---|---|
| `annonces` | contenu éditorial de vie étudiante ; depuis [7-C](phase-7/7-c-economie-et-socle.md#6-les-colonnes-additives) : `type`, `emplacements`, `ajustement`, `focale`, `priorite`, `epinglee`, `creneaux`, `statut`, `blurhash`, `partenaire`, `check (couleur <> 4)`, et la politique de lecture filtre `statut = 'publiee' and publiee_le <= now()` — invisibles pour l'application jusqu'à la 6.3, **écrites par la console depuis [7-F](phase-7/7-f-console-annonces.md)**, qui tient les formes des `jsonb` : `focale` `{ x, y }` en fractions de l'image, le point que le recadrage garde visible — `object-position` en pourcentages, pas un centre ; `creneaux` `[{ jours, de, a }]` avec les jours en ISO (1 = lundi, 7 = dimanche) et les heures `HH:MM` de Paris, début inclus, fin exclue, une plage qui passe minuit acceptée ; `partenaire` `{ nom, logo_url, lien }`, nul quand tout est vide, le logo dans `partenaires/` du bucket à 400 px, exposées par la console en 7-F ; depuis [7-H](phase-7/7-h-console-roles.md) : `maj_le`, la version de la ligne tenue par un déclencheur — le verrou contre l'écrasement —, et « tous les campus » ne s'écrit plus que `null` (`check` : jamais un tableau vide ni une chaîne vide) | [`BdeService`](../src/features/Campus/services/BdeService.ts) | **6-B** | — |
| `batiments` | coordonnées, horaires, accès libre, visuel | [`shared/locations`](../src/shared/locations/index.ts) | **6-D** | [`assets/locations.json`](../assets/locations.json) |
| `visuels` | la photo d'un contenu, quand celle de sa source est fausse ou absente | [`shared/visuels`](../src/shared/visuels/index.ts) | passe de finition | *aucun* — le socle, c'est l'image de la source |
| `etablissements` | catalogue des universités et de leurs portails ; depuis 7-C : `credits` (`[{ nom, role, lien }]`), `campus` (le libellé qui regroupe, « Talence ») et `alias` (`text[] not null`, les mots des étudiants), portés par la base et `etablissements.sql`, **lus depuis [7-I](phase-7/7-i-releve-et-vocabulaire.md)** — `campus` par [`campusActif()`](../src/shared/etablissements/catalogue.ts), qui remplace le « Talence » écrit en dur des bâtiments ; `alias` et `credits` projetés, que l'écran lira en [7-J](phase-7/7-j-ecrans.md) — et écrits par la console, qui refuse un crédit que l'application ignorerait ([`credits.ts`](../src/shared/etablissements/credits.ts)) ; et les gabarits `services.formulaire` / `services.formulaire_campus` | l'onboarding, les réglages et le campus des bâtiments | **6-G** | les lignes publiées à la date de la release — une copie, vérifiée par un test (6.1-A) |
| `app_release` | version courante et minimale par plateforme, lien de store | rien aujourd'hui | — | — |
| `service_messages` | les messages de service — information, avertissement, incident — et leur ciblage ; depuis 7-H, `maj_le` et « tous les campus » en `null`, comme les annonces | [`shared/messages`](../src/shared/messages/index.ts) | **6.1-B** | *aucun* — un cache (`messages@1`) |
| `jetons_push` | **écrite par l'application** (6.1.x-E) : un jeton push par appareil, campus, version, plateforme, testeur — par `deposer_jeton` / `retirer_jeton`, jamais par la table | la fonction `notifier` (service) ; la console compte le parc sans lire le jeton lui-même, retiré à tous ses comptes depuis 7-H ; `anon`, par `parc_actif_arrondi()`, le parc actif arrondi à la centaine et rien d'autre | **6.1.x-E** | — |
| `evenements_connus` | le vocabulaire fermé de la mesure (7-D) : un événement, sa description ; la clé étrangère de `mesures` en fait la liste de ce que la base accepte, et [`migration.test.ts`](../src/shared/mesure/migration.test.ts) la compare à celle de l'application | la console (éditeurs) | **7-D** | — |
| `mesures` | **écrite par l'application** (7-D) : des compteurs anonymes par jour ou par heure, événement, clé, campus, version, plateforme, testeur — par `compter`, jamais par la table ; pas de journal ; purge à treize mois ([mesure.md](mesure.md)) | la console (éditeurs, [7-G](phase-7/7-g-console-statistiques.md)) | **7-D** | — |
| `testeurs` | les appareils qui voient l'audience `testeurs` ; l'application n'en lit que la colonne `id` | [`shared/testeur`](../src/shared/testeur/statut.ts) | **6.1-B** | *aucun* — « non » par défaut |
| `sondes` | l'état de chaque source tierce, mesuré chaque matin | la console ; l'application pas encore | 6.1-B | — |
| `journal` | la trace de chaque écriture dans une table publiable : avant, après, qui, quand ; les lignes qui copient un retour ou un membre de l'équipe ne se lisent que par un admin (7-H) | la console seule | 6.1-B | — |
| `editeurs` | l'équipe de la console : l'e-mail, le `role` (`admin`, `redacteur`, `lecteur`), la borne `etablissements` d'un rédacteur (nulle : tous les campus ; jamais vide, jamais pour un autre rôle), et `provisoire_le`, le dernier mot de passe provisoire donné ; la donnée depuis 7-C, **lue par les politiques depuis [7-H](phase-7/7-h-console-roles.md)**, journalisée, et la base garde toujours au moins un admin | les politiques, la page Équipe | 6.1-B | — |
| `retours` | ce que les utilisateurs écrivent dans le formulaire, importé toutes les 72 heures depuis la feuille de réponses, ou déposé par la fonction `communaute` depuis le formulaire natif (phase 8, lot 3) ; depuis 7-H, l'adresse laissée ne vit que dans `contact`, que seul un admin lit, par `contact_du_retour()` | la console seule | [6.1.x-C](phase-6/6-1-x-c-retours.md) | — |
| `salutations` | le mot du haut de l'onglet Scolarité, quand une règle publiée doit passer devant le socle embarqué — voir [scolarite.md](features/scolarite.md#la-salutation-est-une-règle-pas-une-condition) |
| `blueprints` | index de livraison : nom, version, chemin, empreinte, moteur minimal, `desactive` | le script de publication | **6-C** | [`blueprints/`](../blueprints/) |
| `sujets` | le vocabulaire fermé de la communauté : un sujet, sa nature (signalement ou vote), son domaine, sa famille de durée, ses valeurs ou sa forme ; chaque lot y ajoute ses lignes par migration | la fonction `contribuer`, les éditeurs | [phase 8, lot 1](phase-8/1-base-communautaire.md) | — |
| `appareils` | **écrite par la fonction `communaute`** : la clé serveur d'un appareil (l'identifiant de sa clé App Attest, ou l'empreinte d'un secret tiré sur l'appareil), sa clé publique, son compteur d'assertions, sa réputation, son blocage — jamais l'identifiant d'installation | la fonction ; un admin compte les lignes, sans la clé | lot 1 | — |
| `signalements` | **écrite par la fonction `communaute`** : une voix sur une cible — sujet, valeur, fin, poids fixé à l'écriture, statut, borne de validité —, et l'appareil qui l'a écrite, que la lecture publique ne voit pas | l'application, par [`shared/communaute`](../src/shared/communaute/index.ts) : les signalements encore valables aujourd'hui, colonne par colonne | lot 1 | — |
| `votes` | **écrite par la fonction `communaute`** : un bulletin par appareil, sujet et cible, qui porte un jeton (HMAC de la clé de l'appareil, du sujet et de la cible) et non la clé — aucun vote ne porte d'identifiant | les éditeurs ; l'application au lot 4 | lot 1 | — |
| `empreintes_ip` | par empreinte d'adresse et par jour de Paris : les demandes, les verdicts Play Integrity, les contributions non attestées, pour les plafonds par adresse ; et, sous une clé que la base tire chaque jour, les jetons et les compteurs neufs ; l'adresse n'y entre pas, et la tâche horaire `communaute-purge` efface les jours passés | les portes `admettre`, `contribuer`, `deposer_jeton` et `compter` seules | lot 1 | — |

`batiments` est **lue depuis le jalon [6-D](phase-6/6-d-campus.md)**, par
[`shared/locations`](../src/shared/locations/index.ts), et elle est une **surcouche** :
`assets/locations.json` reste le socle, la table le corrige **champ par champ**. Une colonne nulle
n'efface donc jamais une valeur embarquée — c'est ce qui permet de publier une ligne partielle pour
corriger un seul horaire sans risquer de faire disparaître une carte. Un code absent du fichier est en
revanche **ajouté** : contrairement aux Blueprints, un bâtiment n'est pas de la donnée exécutable,
c'est une coordonnée.

Le rafraîchissement suit le même rythme que la livraison des Blueprints — démarrage et retour au
premier plan, jamais dans le chemin d'un rendu — et son résultat est mis en cache local pour que la
dernière correction connue survive au mode hors ligne
([donnees-et-persistance.md](donnees-et-persistance.md)).

`visuels` est la seule table qui ne surcouche pas notre propre donnée : elle surcouche celle des
**autres**. Toutes les images de Campus viennent d'une source tierce — la route de prévisualisation de
Croustillant, la galerie d'Affluences — et jusqu'à cette table, une photo fausse ou absente l'était
pour tout le monde jusqu'au prochain passage en boutique. C'est-à-dire, en pratique, pour toujours.

Elle n'a **aucun socle embarqué**, et c'est la décision qui gouverne tout le reste : *le socle d'un
visuel, c'est l'image que la source publie déjà*. Une table vide, absente ou injoignable laisse donc
l'application exactement dans l'état qui était le sien avant — ce qui la rend intégralement
retirable, et ce qu'un socle de photos embarquées interdirait.

La clé est composée : `(domaine, cle)`. Le domaine est fermé — `crous`, `bibliotheque`, `batiment`,
`annonce` — et porté par un `check`, parce que c'est la seule faute de publication qui serait
autrement **parfaitement silencieuse** : une faute de frappe donne une ligne valide, un visuel
inchangé, et aucun moyen de savoir pourquoi. La clé, elle, est l'identifiant du contenu **chez sa
source** : le code Croustillant d'un restaurant, l'id Affluences d'un site, le code d'un bâtiment,
l'`id` de la ligne `annonces`.

`image_url` porte **trois** états, et les aplatir ferait perdre le seul moyen de retirer une image :

| Ce que la base porte | Ce que l'application fait |
|---|---|
| aucune ligne, ou `null` | rien : la photo de la source est servie, comme avant |
| une URL | elle remplace celle de la source, pour tout le monde |
| la chaîne vide `''` | aucune image : l'écran affiche son visuel de repli embarqué |

C'est la même distinction que celle qui sépare `batiments` d'`etablissements` — là-bas un nul veut
dire « je ne corrige pas ce champ », ici il veut dire la même chose, et c'est le **vide** qui porte
l'effacement. Il fallait un troisième état parce qu'une URL vide n'est pas une URL : dire « cette
photo est fausse, n'en montre aucune » n'a aucune autre façon de s'écrire.

Une lecture qui aboutit **remplace** la surcouche entière plutôt que de la fusionner. C'est ce qui
fait qu'une ligne retirée rend son visuel à la source, sans avoir à publier une correction de la
correction.

La résolution vit dans les **services**, jamais dans les modules de projection, qui restent purs et
couverts par des tests : [`CrousService`](../src/features/Campus/services/CrousService.ts),
[`LibraryService`](../src/features/Campus/services/LibraryService.ts),
[`BdeService`](../src/features/Campus/services/BdeService.ts) et, pour les bâtiments,
[`CampusDataManager.getBuildingList`](../src/features/Campus/services/CampusDataManager.ts). Ce
dernier applique la règle **à la lecture** et non à la reconstruction, ce qui n'est pas un détail : la
liste des bâtiments est mise en cache sept jours, et l'appliquer en amont figerait une photo pour une
semaine — exactement ce que cette table existe pour supprimer.

> **Limite connue, mesurée sur appareil, et arbitrée en 6.1-C.** Un visuel corrigé pendant que
> l'application tourne arrive sur les **écrans de liste**, qui se montent à neuf, mais **pas sur les
> carrousels du tableau de bord Campus**, qui gardent l'état chargé à leur montage : l'onglet ne se
> démonte jamais. La politique est désormais écrite
> ([campus.md](features/campus.md#le-tableau-de-bord)) : les sources tierces ne se rejouent pas au
> retour au premier plan — quatre appels réseau silencieux par bascule d'application seraient un
> arbitrage produit — mais un **tirer-pour-rafraîchir** les relit à la demande, et c'est là qu'un
> visuel corrigé atteint les carrousels. Les annonces, elles, se relisent au retour.

> **Limite connue.** Un visuel de domaine `batiment` est indexé par un code (`A28`), et un code n'a de
> sens que chez l'établissement qui le publie. Deux universités qui partageraient un code
> partageraient la correction. Aucune ligne de ce domaine n'existe aujourd'hui, et le jour où elle
> existera, la clé deviendra `<établissement>/<code>` — pas avant : le mécanisme se juge sur ce qu'il
> corrige, pas sur ce qu'il pourrait avoir à corriger.

`etablissements` est **lue depuis le jalon [6-G](phase-6/6-g-etablissements.md)**, par
[`shared/etablissements`](../src/shared/etablissements/index.ts), et elle **remplace** — à l'inverse
de `batiments`, qui corrige champ par champ. La différence est de sens et il ne faut pas l'aplatir :
là-bas un nul veut dire « je ne corrige pas ce champ » et ne doit donc rien effacer ; ici il veut dire
« ce service n'existe pas » et doit gagner. Sans ça, on ne pourrait jamais **retirer** une messagerie
devenue inextractible. Corollaire : une ligne s'écrit **entière**, et
[`supabase/etablissements.sql`](../supabase/etablissements.sql) est faite pour ça.

Le jalon [6-I](phase-6/6-i-planning-universel.md) lui a ajouté deux colonnes, et toutes deux disent
**ce qui existe**, jamais quoi faire :

| Colonne | Ce qu'elle porte | `null` veut dire |
|---|---|---|
| `edt` | l'emploi du temps par export iCalendar : les deux noms de Blueprint, les paramètres propres à l'année (`projet`), et le référentiel `nom → index de ressource` | cet établissement n'a pas d'export iCalendar |
| `salles` | comment lire un code de bâtiment dans un libellé de salle : les séparateurs, le motif, et le rang de la première ligne où chercher | le comportement historique de Celcat |
| `salles_libres` | le serveur d'inventaire des salles **emprunté** à un autre établissement, quand les étudiants sont sur le même campus | celui de l'établissement fait l'affaire |

Le jalon [6-J](phase-6/6-j-compte-et-sources-par-etablissement.md) en ajoute une, et enrichit `edt`
d'un sous-objet — même règle, toujours **ce qui existe** :

| Colonne | Ce qu'elle porte | `null` veut dire |
|---|---|---|
| `crous_region` | la région CROUS de Croustillant, jusque-là une constante du Blueprint | pas de restaurants : la section disparaît |
| `edt.abonnement` | *cet établissement publie un export iCal à s'abonner*, plus un libellé d'aide facultatif | pas d'abonnement à proposer |
| `salles.reconnaissance: false` | *cet établissement n'a pas de référentiel de lieux* — à distinguer d'une colonne **absente**, qui vaut le comportement bordelais | — |

La session du 2026-08-28 ajoute `portail_widgets`, et celle du 2026-08-29 `portail_documents` — même
règle encore, toujours **ce qui existe** :

| Colonne | Ce qu'elle porte | `null` (ou vide) veut dire |
|---|---|---|
| `portail_widgets` | les Blueprints qui remplissent les **compteurs** de l'onglet Scolarité, indexés par point de service, avec leur péremption facultative | aucun widget rempli ici : les rangées s'affichent quand même et ouvrent leur porte |
| `portail_documents` | le Blueprint qui rapporte le **certificat de scolarité** | on ne sait pas aller le chercher ici — le cas général, et il ne signale rien |

Deux colonnes et non une seule entrée de plus dans `portail_widgets`, parce que ce n'en est pas un :
un widget rend un **compteur** qu'une rangée affiche, `portail_documents` rend un **fichier** qu'on
écrit sur l'appareil. Les mélanger aurait fait passer un document par une machinerie qui ne connaît
que des nombres.

> **Ajouter une colonne, c'est trois gestes, et en oublier un ne casse rien de visible.** La colonne
> dans `schema.sql`, la valeur dans les trois lignes de `etablissements.sql`, **et son nom dans la
> constante `COLONNES`** de [`shared/etablissements/index.ts`](../src/shared/etablissements/index.ts).
> Le troisième a été oublié deux fois : `logo_url` (corrigé le 2026-08-28) et `nom_court` (corrigé le
> 2026-08-29, découvert en ajoutant `portail_documents`). Le symptôme ne ressemble pas à une colonne
> manquante : comme une ligne publiée **remplace**, la valeur ne reste pas à ce qu'elle était — elle
> disparaît. « Collège ST » était redevenu « Collège Sciences et Technologies » partout où la place
> manque, et rien n'échouait. La vérification tient en une requête :
>
> ```sql
> select column_name from information_schema.columns
>  where table_name = 'etablissements' order by ordinal_position;
> ```
>
> comparée à `COLONNES`. À faire à chaque ajout, avant de publier.
>
> **Et la version du cache s'incrémente APRÈS que la base porte la colonne ET ses valeurs — jamais
> entre les deux.** Mesuré le 2026-08-29 sur `portail_documents` : la colonne a été créée (nulle
> partout) quelques minutes avant que la ligne de Bordeaux ne reçoive sa valeur, et un appareil qui a
> rafraîchi dans cette fenêtre a mis en cache un établissement dont le champ vaut `null` — une entrée
> de surcouche **remplace** le socle, donc le socle correct ne reprenait jamais la main. Le symptôme
> ne ressemblait pas à sa cause : « pas de source publiée ici » sur l'établissement qui en publie une.
>
> **Les trois gestes peuvent se scinder, jamais s'inverser.** `credits`, `campus` et `alias` l'ont été
> en deux temps, et c'était voulu : la colonne et ses valeurs dans les trois lignes en
> [7-C](phase-7/7-c-economie-et-socle.md#6-les-colonnes-additives) (`db push`, puis `psql -f`) ; ce
> qui les lit en [7-I](phase-7/7-i-releve-et-vocabulaire.md) — `COLONNES`, le type de ligne, la
> projection, le socle — et la clé de cache passée à `etablissements@5` **après** avoir vérifié en
> lecture, le 2026-09-26, que la production portait les colonnes et leurs valeurs. Les trois gestes
> sont complets pour ces colonnes depuis.

`edt.abonnement` ne nomme **aucun** Blueprint, et c'est délibéré : le fichier qui le joue est unique,
embarqué, et le même pour tout le monde. Le catalogue dit que l'abonnement existe, le code relu sait
quoi jouer — la ligne de 6-G tenue à la lettre.

C'est aussi ce jalon qui ajoute la ligne **`autre`**, « Mon université n'est pas dans la liste » : elle
n'est pas une université, c'est **l'absence d'université portée, rendue utilisable**. Voir
[`supabase/README.md`](../supabase/README.md).

`edt.params` loge le projet ADE **à côté** du référentiel, et ce n'est pas un rangement arbitraire :
les deux se périment à la même date — la rentrée — et les séparer ferait de chaque rentrée deux
publications au lieu d'une.

Un motif de salle est la seule donnée de cette base que l'application **exécute**. Il est compilé une
fois, mis en cache, appliqué à des chaînes courtes et gardé par un `try/catch` qui retombe sur le
comportement historique ; la vraie limite reste celle de toute la phase, à savoir que l'accès au
projet Supabase est un accès de production.

Le socle embarqué du catalogue ne porte qu'**un** établissement, l'historique. C'est délibéré : le
binaire n'embarque que ce dont il embarque aussi les Blueprints, et un second établissement inscrit
dans le binaire détruirait la preuve que le mécanisme d'ajout fonctionne.

La politique de lecture filtre `actif` **côté serveur** : un établissement retiré disparaît de la
liste sans une ligne de code applicatif. L'appareil de quelqu'un qui l'avait choisi, lui, continue sur
ce qu'il en sait et **le dit** — basculer quelqu'un d'office au milieu de son année serait pire que
le prévenir.

`app_release` est créée vide, et rien ne la lit : il n'existe aucun écran de mise à jour dans
l'application. `service_messages`, créée vide au même jalon pour la même raison, a trouvé son lecteur
au jalon [6.1-B](phase-6/6-1-b-pilotage-a-distance.md) — et quatre colonnes de ciblage avec lui,
partagées avec `annonces` : `audience`, `etablissements`, `version_min`, `version_max` ; une
cinquième, `plateformes`, depuis [6.1.x-D](phase-6/6-1-x-d-calendriers-du-telephone.md). **Le
ciblage se filtre sur l'appareil**, jamais ici : la base ne sait ni quel campus a été choisi, ni
quelle version tourne, ni sur quelle plateforme, ni si l'appareil est un testeur ([pilotage.md](pilotage.md)).

`testeurs` a une particularité de lecture : le rôle public ne voit que sa colonne `id`, par un
privilège de colonne, et l'application compare l'identifiant de son trousseau à cette liste **chez
elle**. Elle ne l'envoie jamais — la requête est la même pour tout le monde, ce qui garde vraie la
phrase de [PRIVACY.md](../PRIVACY.md) sur des requêtes anonymes. Les noms restent privés.

La table `blueprints` n'est **pas lue par l'application** : l'appareil lit `manifest.json` dans le
bucket, et la table n'a d'ailleurs aucune politique de lecture pour `anon`. Elle sert deux choses au
publieur — la trace de ce qui est en ligne, et la colonne `desactive`, qui est la surface d'édition
du premier interrupteur d'arrêt ([blueprints.md](blueprints.md#revenir-en-arrière)).

`retours` est la table dont le contenu **vient des utilisateurs** : copié par nous depuis l'ancien
formulaire, ou, depuis la 6.4, déposé par la fonction `communaute` (`source = 'app'`, [lot 3](phase-8/3-formulaire.md)),
jamais par une écriture directe de l'application ([PRIVACY.md](../PRIVACY.md), point 5 bis). Sa clé primaire est l'identifiant
stable de la réponse, une empreinte calculée par l'importeur ([pilotage.md](pilotage.md#les-retours)),
et l'écriture se fait en `on conflict do nothing` : le dédoublonnage est une propriété du schéma, et
une ligne reclassée garde son état au passage suivant. Aucune politique de lecture pour `anon`, et la
lecture lui est même **révoquée** — sans ça, RLS lui rendrait une liste vide plutôt qu'un refus. Les
éditeurs la lisent et la modifient par un **privilège de colonne** : `nature`, `etat`, `note`, et
rien d'autre — la réponse reste ce qui a été dit, même par erreur de saisie dans la console.

Deux buckets :

| Bucket | Contenu | Accès |
|---|---|---|
| `blueprints` | les six fichiers d'instructions et `manifest.json` | lecture publique |
| `media` | visuels publiés : annonces (`annonces/`), bâtiments (`batiments/`), établissements (`etablissements/`), contenus (`restaurants/`, `bibliotheques/`) — tous servis avec un **`cache-control` d'un an** depuis [7-A](phase-7/7-a-bande-passante.md) | lecture publique par l'URL de chaque fichier ; seul un admin en liste le contenu |

**Rien de tout cela ne porte de logique métier.** Pas de fonction qui calcule, pas de vue qui
calcule. Ce qui se calcule se calcule dans l'application, où c'est typé, relu et vérifié. La base
porte de la donnée — et, depuis le jalon 6.1-B, **deux gardes** qui ne calculent rien pour l'écran :
`private.est_editeur()`, qui dit qui a le droit d'écrire, et le déclencheur `journal`, qui trace ce qui
a été écrit ([`supabase/fonctions.sql`](../supabase/fonctions.sql)). Les deux vivent dans un schéma
que l'API n'expose pas, s'exécutent avec les droits de leur propriétaire (`security definer`, chemin
de recherche vide, noms qualifiés — les trois précautions que la documentation de Supabase impose), et
sont des politiques d'accès exprimées en SQL. Une troisième fonction qui calculerait quelque chose pour
l'écran serait la première entorse, et elle se refuse.

**La communauté garde la confiance, pas l'état** ([lot 1](phase-8/1-base-communautaire.md)) :
`contribuer` juge les plafonds, le blocage, la réputation et le poids d'une voix, parce que l'appareil
ne peut pas se les accorder — ce sont des gardes, comme `est_editeur()`. L'état d'un lieu, lui, se
calcule sur l'appareil ([`etat.ts`](../src/shared/communaute/etat.ts)), et la base n'en sait rien.

**Une exception, qui ne calcule rien pour l'écran de l'application** : `public.parc_actif_arrondi()`
(migration `20261115200000`) rend le parc actif de [mesure.md](mesure.md) arrondi à la centaine
inférieure, pour le chiffre public de kylianmalartre.com. Sans elle, le site devait lire `jetons_push`
avec la clé `service_role`, qui ne circule pas. Elle ne laisse sortir qu'un entier que le site publie
déjà. Sa limite : `deposer_jeton` est ouverte à `anon`, donc de faux jetons gonfleraient le compte ;
le site borne la valeur qu'il accepte. Elle reste la seule : une autre fonction qui calcule se refuse
toujours.

## Les politiques d'accès

Source : [`supabase/policies.sql`](../supabase/policies.sql).

RLS est activé sur **toutes** les tables, y compris celles qui n'ont rien de sensible : une table
sans politique est une table qu'on oubliera de protéger le jour où elle en aura besoin.

- **Lecture publique** pour le rôle `anon`, restreinte aux lignes publiées. Une annonce inactive ou
  expirée ne sort pas de la base — elle n'est pas filtrée côté application. Le filtre applicatif
  existe quand même, pour la donnée qui vient du cache local.
- **Aucune écriture** pour `anon`. Sans exception — ni par politique, ni par privilège : les grants
  d'écriture lui sont révoqués sur tout le schéma, parce qu'une politique s'oublie ouverte là où un
  privilège révoqué ne se rouvre pas par accident. `truncate`, `trigger` et `references` sont retirés à `anon`
  et à `authenticated` : une table neuve naît avec, sa migration les révoque.
- **Écriture par `service_role`** : le script de publication et les sondes, avec la clé secrète.
- **Écriture par un compte authentifié dont l'e-mail figure dans `editeurs`** — la console web, depuis
  le jalon [6.1-B](phase-6/6-1-b-pilotage-a-distance.md) —, **selon son rôle** depuis
  [7-H](phase-7/7-h-console-roles.md). Un compte se connecte avec Supabase Auth ; la lecture est
  commune aux trois rôles (`private.est_editeur()`) ; un **admin** écrit tout (`private.est_admin()`) ;
  un **rédacteur** crée et modifie les annonces dont tous les campus sont les siens —
  `private.peut_publier(etablissements)`, en `using` **et** en `with check`, pour qu'une annonce ne
  change pas de campus en passant — et téléverse dans `annonces/` et `partenaires/` du bucket ; un
  **lecteur** n'écrit rien. Supprimer est un geste d'admin partout : une annonce s'archive. Un compte
  sans ligne dans `editeurs` se connecte et ne peut rien lire ni écrire. `blueprints` n'a pas de
  politique d'écriture : les Blueprints restent au script, qui les valide avec le moteur
  ([blueprints.md](blueprints.md)). Les inscriptions libres sont désactivées dans les réglages du
  projet ; un compte naît sur invitation d'un admin, depuis la page Équipe de la console (fonction
  `editeurs`), et le script du poste reste pour réparer un compte admin
  ([`supabase/README.md`](../supabase/README.md)).
- **Lecture des retours par les trois rôles, sans l'adresse** ; reclassement par un admin, borné à
  trois colonnes par un privilège de colonne ; ni création ni suppression depuis la console, les lignes
  sont importées ([pilotage.md](pilotage.md#les-retours)). L'adresse laissée se lit par un admin seul,
  par `public.contact_du_retour(id)` : un privilège de colonne ne distingue pas deux rôles applicatifs
  qui partagent le rôle `authenticated` de la base.
- **Le jeton d'un appareil ne se lit par aucun compte de la console**, admin compris (7-H) : le service
  d'envoi d'Expo accepte une notification vers tout jeton connu, et la console compte le parc sans lui.
- **La communauté** ([lot 1](phase-8/1-base-communautaire.md)) : aucune écriture par `anon` ni par un
  compte authentifié, ni par les tables ni par les portes — `admettre`, `enregistrer_appareil` et
  `contribuer` ne s'exécutent que par le `service_role`, que seule la fonction `communaute` détient. La clé publiable
  lit les signalements encore valables aujourd'hui, à l'heure de Paris, statuts compris, **sans
  l'appareil** ni la confirmation, par un privilège de colonne ; un `select *` lui est refusé. Les
  éditeurs lisent les mêmes colonnes sur toutes les lignes, un admin compte les appareils sans leur
  clé, et `empreintes_ip` ne se lit par aucun compte.

Le jour où la partie sociale arrivera, elle ajoutera ses tables et ses politiques adossées à
`auth.uid()`. Rien de ce qui est écrit ici ne devra être défait.

## Le client applicatif

Un client `anon` unique, dans [`src/shared/supabase/`](../src/shared/supabase/), construit **au
premier usage** et non à l'import. Aucun service ne construit le sien.

| Fichier | Rôle |
|---|---|
| [`client.ts`](../src/shared/supabase/client.ts) | la configuration lue dans `extra`, et le client paresseux |
| [`types.ts`](../src/shared/supabase/types.ts) | les tables telles que la base les rend, et le type `Database` |
| [`failures.ts`](../src/shared/supabase/failures.ts) | une erreur de lecture rangée dans une famille d'écran |
| [`rpc.ts`](../src/shared/supabase/rpc.ts) | l'appel typé d'une fonction SQL : la porte des deux écritures directes de l'application |
| [`index.ts`](../src/shared/supabase/index.ts) | la porte d'entrée : un service importe d'ici |
| [`publication/`](../src/shared/publication/index.ts) | la lecture de tout ce que l'équipe publie, en une requête : un module y demande sa section, jamais sa table |

**Ce que l'application écrit, et rien d'autre.** Deux choses, par deux portes `security definer` et
jamais par une table : le jeton push ([6.1.x-E](phase-6/6-1-x-e-notifications-push.md)), et depuis
[7-D](phase-7/7-d-la-mesure.md) les compteurs anonymes de la mesure — la **seconde écriture** de
l'application vers la base : des nombres sans identifiant, par jour ou par heure, campus, version et
plateforme, envoyés par lots au passage en arrière-plan et à l'entretien, au plus toutes les six heures et jamais au démarrage
([mesure.md](mesure.md)). Les deux se coupent d'un interrupteur, et `anon` ne peut rien lire de ce
qu'il a écrit. Les deux portes sont bornées depuis la migration `20261226123000` : la longueur de chaque
champ, un campus du catalogue, et le nombre de lignes neuves par jour, par adresse puis pour le parc.
Avec un campus du catalogue, un jeton déjà déposé et un compteur déjà ouvert passent toujours ; les plafonds se posent hors du dépôt
([supabase/README.md](../supabase/README.md#les-portes-sans-compte)). Les deux suivantes, depuis la [phase 8](phase-8/README.md), ne passent pas par la base
mais par une fonction qui atteste l'appareil : ce que l'étudiant publie, et ce qu'il nous écrit
([ci-dessous](#le-chemin-décriture-de-la-communauté)).

**La paresse n'est pas un détail de style.** Instancier au chargement du module mettrait la base sur
le chemin de démarrage de l'application, ce que ce dos promet exactement de ne pas faire.

Et une conséquence mesurée plutôt que supposée : `createClient` construit un client Realtime au
passage, et **celui-ci lève** si l'hôte ne fournit pas de `WebSocket` — constaté sous Node 20, alors
que rien dans UKit n'utilise Realtime. React Native en fournit un, donc le cas ne se produit pas sur
appareil ; la construction est tout de même gardée, parce qu'une exception sur le chemin de démarrage
donnerait un écran blanc là où le comportement attendu est de continuer sans la base.

### Le chemin d'écriture de la communauté

Depuis le [lot 1 de la phase 8](phase-8/1-base-communautaire.md), un étudiant publie des signalements
et des votes, et la mesure du parc ne suffit plus : une voix doit venir d'un vrai appareil. **Aucune
fonction d'écriture n'est ouverte à `anon`**, à l'inverse de `compter` : ce serait contourner
l'attestation. Le chemin a trois étages.

1. **L'application** ([`shared/communaute`](../src/shared/communaute/index.ts)) demande un défi à la
   fonction `communaute`, écrit le texte exact de sa contribution, et le prouve — une assertion App
   Attest sur iOS, un jeton Play Integrity sur Android, rien sinon.
2. **La fonction** ([`supabase/functions/communaute`](../supabase/functions/communaute/index.ts))
   vérifie le défi et le lien entre la clé et le texte, fait compter l'adresse par `public.admettre`
   avant toute vérification coûteuse, vérifie la preuve, et appelle `public.contribuer` avec la clé de
   service. Elle est appelée avec la clé publiable, sans
   JWT (`verify_jwt = false`) : sa porte est l'attestation.
3. **La base** juge les plafonds, le blocage, le poids et le vocabulaire, écrit, et crédite la
   réputation des voix confirmées.

Une contribution sans attestation passe sous un plafond bas, avec un poids nul : elle s'affiche en
retrait et ne compte jamais. La lecture reste celle de la clé publiable, anonyme : tous les
signalements du jour, triés sur l'appareil.

**Le même chemin porte les retours** ([lot 3](phase-8/3-formulaire.md)) : l'action `deposer` de la
fonction prend le même défi, la même preuve et le même compte de l'adresse, puis appelle
`public.deposer_retour`, et rend une URL signée par capture, téléversée dans l'espace privé `retours`.
Un retour **ne porte pas la clé** de l'appareil : son plafond se compte sur un jeton du jour, vidé le
lendemain, pour qu'aucun retour — qui peut porter une adresse de volontaire — ne se relie aux
signalements du même appareil. L'appareil relit la réponse par une clé propre au retour, en POST
(`lire_mes_retours`). Ce qui part, ce qui se garde et combien de temps : [PRIVACY.md](../PRIVACY.md),
points 5 bis, 5 ter et 6.

### Le modèle d'erreur

Une lecture ratée est traduite dans le **même vocabulaire** que les échecs du moteur
([`shared/aetherius/failures.ts`](../src/shared/aetherius/failures.ts)) : un écran branché sur
`UkitFailure` n'a pas à savoir si la donnée venait d'un Blueprint ou d'une table.

| Cas | Famille | Conséquence à l'écran |
|---|---|---|
| clés absentes du binaire, transport mort, projet injoignable | `unavailable` | « Service indisponible », bouton Réessayer |
| clé invalide (401), refus de politique (42501) | `unavailable` | idem — l'utilisateur n'a aucune prise |
| table ou colonne absente (`PGRST205`, `42703`, …) | `rejected` | « Réponse inattendue » — le schéma a bougé, **pas** de bouton |

Une clé fausse ne tombe volontairement **pas** en `config` : cette famille affiche « Saisis tes
identifiants », ce qui serait un mensonge — l'utilisateur n'a rien à saisir et aucune prise sur une
clé compilée dans le binaire. La vérité part dans le journal (`[supabase] annonces : … `), où elle
sert quelqu'un qui peut agir.

**La base se lit depuis un service, jamais depuis un composant** — la même règle que le réseau depuis
toujours ([architecture.md](architecture.md#les-couches)). Elle vaut d'être posée maintenant, tant
qu'il n'y a qu'un appelant.

### Pourquoi pas un Blueprint pour lire notre propre base

Un Blueprint sert à parler à une source **tierce** dont on ne contrôle ni le format ni la
disponibilité, et qu'on veut pouvoir corriger sans release. Pour notre propre table, l'indirection
n'achèterait rien — nous changeons le schéma et l'application dans le même mouvement — et coûterait
un aller-retour de plus à chaque correction.

## Publier

### Du contenu

Annonces, messages de service, testeurs, visuels, établissements, salutations, bâtiments : depuis la
**console web** du jalon 6.1-B ([pilotage.md](pilotage.md)), ou depuis le Studio Supabase, qui passe
par les mêmes politiques et les mêmes déclencheurs. Une annonce se désactive par un booléen, sans
release et sans commit — c'était déjà vrai avec le dépôt `ukit-data`, ça reste vrai, avec en plus
une date, un auteur et une trace dans le journal.

Deux gestes suffisent à retirer une annonce, et ils ne sont pas équivalents : `active = false` la
retire **maintenant**, `expire_le` la fait disparaître d'elle-même à échéance. Les deux sont
appliqués par la politique de lecture, donc une annonce retirée ne sort pas de la base — elle n'est
pas filtrée côté application.

**`expire_le` peut rester vide** : une annonce sans date n'expire jamais. La politique la laisse
passer et l'application l'affiche.

Les visuels vont dans le bucket `media`, sous `annonces/`, `batiments/`, `etablissements/`,
`restaurants/` ou `bibliotheques/`, et l'URL publique se colle dans `image_url`.

**Un visuel posé à la main porte un `cache-control` d'un an** (`max-age=31536000`) — sans quoi il
recrée le gaspillage que [7-A](phase-7/7-a-bande-passante.md) a corrigé. La console le fait
d'elle-même, et compresse l'image au passage ; depuis le Studio, c'est un champ à remplir. Le
ré-encodage d'un objet existant se rejoue par `npm run media:compresser`
([`tools/media/`](../tools/media/)), qui ne touche que ce qui ne porte pas déjà l'en-tête.

**Remplacer la photo d'un contenu servi par une source tierce** — un restaurant, une bibliothèque, un
bâtiment, une annonce — se fait par la table `visuels`, une ligne par contenu :

```sql
-- Remplacer la photo du Resto U de l'Amazone (code Croustillant 21).
insert into public.visuels (domaine, cle, image_url)
values ('crous', '21', 'https://<projet>.supabase.co/storage/v1/object/public/media/restaurants/amazone.jpg')
on conflict (domaine, cle) do update set image_url = excluded.image_url, maj_le = now();

-- Retirer une photo fausse sans en fournir d'autre : l'ecran reprend son visuel embarque.
insert into public.visuels (domaine, cle, image_url) values ('crous', '21', '')
on conflict (domaine, cle) do update set image_url = '', maj_le = now();

-- Rendre son visuel a la source.
delete from public.visuels where domaine = 'crous' and cle = '21';
```

La clé est celle du contenu **chez sa source**. Un restaurant la porte dans l'URL de son image
actuelle (`.../restaurants/21/preview`), un bâtiment est son code (`A28`), une annonce est l'`id` de
sa ligne. Une bibliothèque fait exception et c'est le seul cas qui demande une commande : son
identifiant Affluences est un UUID que **rien dans l'application n'affiche**, et son image porte un
hachage sans rapport avec lui — [`supabase/README.md`](../supabase/README.md#publier-un-visuel) donne
la requête qui les liste.

Le changement arrive sur les appareils au **prochain retour au premier plan**, comme les Blueprints
et le référentiel des lieux. Aucune release, aucun redémarrage.

### Les visuels

La base ne stocke que des adresses d'**origine** — `/storage/v1/object/public/…` dans `annonces.image_url`,
`annonces.images`, `visuels.image_url`, `batiments.image_url`, `etablissements.logo_url` —, et l'application
les affiche telles quelles. Le poids se décide **à la publication** : la console réduit et compresse chaque
image avant de la téléverser ([`compression.ts`](../console/src/lib/compression.ts)), et chaque objet se sert
avec un cache d'un an.

Les versions 6.2.2 à 6.3.x demandent à la place une version réduite au service de transformation d'image
(`/storage/v1/render/image/public/…`), que **le plan gratuit n'a pas**. Sans lui, leurs cartes rejouent
l'adresse d'origine ; leur visionneuse plein écran, elle, n'a pas ce repli et reste vide (deux ouvertures par
jour le 17 décembre 2026).

### Des Blueprints

```bash
npm run blueprints:publish              # publier l'etat du depot
npm run blueprints:publish -- --dry-run # montrer le plan, sans rien televerser
```

Le script valide chaque fichier avec le moteur, téléverse ceux dont l'empreinte a changé, met la
table à jour et régénère le manifeste **en dernier**. Rejoué à vide, il ne change rien : c'est ce qui
rend un manifeste périmé visible en une commande. Détail, gardes et retours en arrière :
[blueprints.md](blueprints.md#publier-une-correction).

## Ce qu'il faut savoir avant d'être surpris

- **Le plan gratuit met un projet en pause après une semaine sans requête.** Sans conséquence en
  production ; un projet de préproduction dormant réveillera un jour quelqu'un à tort. Le plan Pro, en
  place depuis le 2026-09-14, ne met pas le projet de production en pause ; la remarque vaut pour tout
  projet gratuit à côté de lui.
- **Le cache HTTP des plateformes est contourné** par le client de livraison (paramètre d'unicité et
  `Cache-Control: no-cache`). Sans cela, iOS et Android peuvent servir un vieux manifeste pendant une
  durée que personne ne contrôle — c'est-à-dire un interrupteur d'arrêt qui n'arrête rien.
- **Une correction est en production immédiatement.** Il n'y a pas d'étape intermédiaire ; c'est
  l'interrupteur d'arrêt qui joue ce rôle, pas un environnement de recette.
- **Trois adresses du bucket vivent dans le binaire**, et pas seulement en base :
  [`assets/locations.json`](../assets/locations.json) porte celle du CRÉMI,
  [`socle.ts`](../src/shared/etablissements/socle.ts) celles des deux logos. Le parc installé les
  demande **sans `?v=N`** et ne peut pas recevoir une adresse bumpée. Conséquence, depuis que ces
  objets portent un cache d'un an ([7-A](phase-7/7-a-bande-passante.md)) : **on ne les remplace plus
  en place.** Le jour où l'un d'eux doit changer, il se publie sous un **nouveau nom** et la
  **surcouche en base** — `batiments.image_url`, `etablissements.logo_url` — porte la nouvelle
  adresse, qui gagne sur le socle embarqué.
- **La connexion directe à la base est en IPv6 seule**, et le CLI ne trouve plus le projet lié de
  septembre (`LegacyProjectNotLinkedError`) : depuis un poste sans IPv6, `psql` passe par le *session
  pooler* de la région du projet, **`aws-0-eu-west-2.pooler.supabase.com`**, utilisateur
  `postgres.<référence>` (mesuré le 2026-09-16), et les commandes de migration du CLI prennent
  `--project-ref <référence>` plutôt que `--linked` ([`supabase/README.md`](../supabase/README.md#migrations)).
- **La purge du CDN prend environ une minute.** Mesuré le 2026-09-16 : juste après un téléversement,
  une adresse nue peut encore servir l'ancien objet avec l'ancien en-tête. L'adresse versionnée est
  une autre clé de cache et rend le nouvel objet tout de suite. Ne pas conclure d'un premier `curl`.
- **`@supabase/supabase-js` embarque Realtime, Storage et Functions** ; l'application n'en utilise
  aucun, la console appelle une Function depuis 6.1.x-E. C'est le coût assumé de la décision 5 de la
  phase — deux façons de parler à la même base seraient pires qu'une trop grosse.
- **Le client de l'application n'est pas typé par `Database`**, mesuré le 2026-09-08 : le schéma de
  [`types.ts`](../src/shared/supabase/types.ts) ne satisfait pas la contrainte `GenericSchema` de
  supabase-js 2.109 — ses lignes sont des `interface`, sans signature d'index —, et `Schema` y
  résout à `never` : `from` accepte n'importe quelle chaîne, `rpc` refuse tout. Les types restent
  vrais comme **documentation**, et le dépôt du jeton push passe par un adaptateur typé par `Args`.
  Typer le client entier ferait remonter les projections de `select` et se traite à part.

### Ce que coûte une ouverture

Jusqu'à la 6.3, chaque ouverture et chaque retour au premier plan relisaient sept tables publiées et envoyaient
les compteurs : **12,8 Ko** par ouverture (mesuré le 2026-12-23), dont plus de la moitié en en-têtes HTTP, environ
0,9 Ko par requête quoi qu'elle rende. C'est donc le **nombre de requêtes** qui se paie, pas le poids des lignes.

| Version | Ce qui part | Coût |
|---|---|---|
| 6.4 | une lecture, [`publication`](../src/shared/publication/index.ts) : l'appareil envoie les empreintes de ce qu'il a, la base ne rend que les sections qui ont bougé | 886 octets quand rien n'a changé, 6,1 Ko pour tout |
| 6.0 à 6.3 | cinq tables gardées par le téléphone, sur un `Cache-Control` que la base pose ([`cache_des_lectures`](../supabase/fonctions.sql)) : 6 h pour `testeurs`, un jour pour `etablissements`, trois pour `batiments`, `visuels`, `salutations` | restent `service_messages`, le manifeste et les compteurs à chaque ouverture |

- **Le cache des versions 6.0 à 6.3 tient sur les deux systèmes** : dans l'heure et demie qui a suivi sa pose, le 2026-12-23, chaque appareil
  n'avait relu ces tables qu'une fois — 7 lectures pour 17 ouvertures sur iPhone, 12 pour 44 sur Android.
- **La base décide du rythme**, sans release : `relire_dans`, dans `publication`, vaut 900 secondes. Un quart
  d'heure garde son sens à l'interrupteur d'arrêt des Blueprints ; trois heures n'économiseraient qu'une
  ouverture sur huit de plus. Un geste (tirer pour rafraîchir, une notification ouverte, le menu Testeur) relit tout de suite.
- **Le manifeste des Blueprints** ne se télécharge que si son empreinte, rendue par `publication`, a changé, et
  une fois par jour quoi qu'il arrive ([`blueprints.ts`](../src/shared/publication/blueprints.ts)).
- **Les compteurs** partent au plus toutes les six heures.
- **Une correction publiée atteint les versions 6.0 à 6.3 plus tard qu'avant** : jusqu'à trois jours pour un bâtiment ou un
  visuel, un jour pour un établissement. Pour l'urgence, un message de service reste immédiat. Revenir en arrière :
  `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`
- **Une colonne nouvelle se nomme dans la fonction `publication`** et dans `types.ts` ;
  [`colonnes.test.ts`](../src/shared/publication/colonnes.test.ts) compare les deux.

### Sauvegarder et restaurer

Le plan gratuit n'a aucune sauvegarde. [`tools/base/sauvegarder.sh`](../tools/base/sauvegarder.sh) la remplace
depuis le 2026-12-23 : chaque jour, une tâche du poste écrit les données de toutes les tables de `public` et
`private`, et les visuels publiés, dans `~/Sauvegardes/ukit/`, hors du dépôt, sept jours gardés. Les empreintes
d'adresse et leur clé n'y entrent pas : elles doivent disparaître avec le jour ([PRIVACY.md](../PRIVACY.md), point 6). Un poste éteint
rattrape la sauvegarde à son réveil. `sauvegarder.sh verifier` relit la dernière dans des tables temporaires et
compare les nombres de lignes : 27 tables sur 27 le 2026-12-23. Coût : 5,5 Mo d'egress par jour, 3 % du quota.

Restaurer une table, sur une base où les migrations sont passées :

```sql
\copy public.annonces from program 'gzip -dc ~/Sauvegardes/ukit/AAAA-MM-JJ/public.annonces.csv.gz' with (format csv, header)
```

Ce qui n'y est pas : les comptes de la console (`auth`), qu'on réinvite, et les captures jointes aux retours.

### Les limites du plan

> **Le projet est en Pro depuis le 2026-09-14.** Le passage a suivi l'avertissement *Fair Use* de
> Supabase et une mesure : l'egress en cache avait atteint **10,041 Go** pour un quota de 5
> ([7-A](phase-7/7-a-bande-passante.md#ce-qui-a-été-mesuré-le-2026-09-14)). Le tableau d'origine,
> relevé le 2026-08-08 sur le plan gratuit, est gardé plus bas : la décision qu'il portait s'est révélée
> fausse, et l'erreur mérite de rester lisible.

Relevées le 2026-09-14 sur la page tarifaire de Supabase ; elles bougent, et ce tableau vaut d'être
revérifié avant de s'en servir pour décider.

| Limite | Pro | Au-delà |
|---|---|---|
| Egress | 250 Go par mois | 0,09 $ le Go |
| Egress en cache, servi par le CDN | 250 Go par mois | 0,03 $ le Go |
| Stockage de fichiers | 100 Go | 0,0213 $ le Go |
| Transformations d'image | 100 images d'origine par mois | 5 $ les 1 000 |
| Sauvegardes | quotidiennes, gardées 7 jours | — |
| Mise en pause | jamais | — |
| Prix | à partir de 25 $ par mois, 10 $ de crédits de calcul inclus | — |

**Relevé du 2026-12-23, avant d'envisager le retour au plan gratuit** (tableau Usage, cycle du 14 novembre
au 14 décembre) : 4,735 Go d'egress et 1,976 Go en cache, pour 5 Go gratuits de chaque ; pointe à 0,36 Go
le 23 novembre. PostgREST en fait 99,5 %. La cause : à chaque ouverture, l'application relit en entier
`etablissements`, `batiments`, `visuels`, `testeurs`, `salutations` et `service_messages`, environ
10 Ko avec les en-têtes, 9 300 fois le 17 décembre, alors que ces tables ne changent presque jamais.
C'est corrigé, pour la 6.4 et sans release pour les versions d'avant ([ci-dessus](#ce-que-coûte-une-ouverture)).
**Décidé le même jour : quitter le Pro au plus vite.**

**Projection du 2026-12-25, sur le mois le plus chargé.** Le relevé ci-dessus partait d'un jour creux : le pic est à
33 261 ouvertures le 23 novembre, et la pire fenêtre de trente jours en compte 432 144 (du 19 novembre au
18 décembre, table `mesures`). Avec 5 000 appareils par jour, une borne haute (3 078 jetons push), et le poids
mesuré de chaque réponse, en Go par mois :

| | Egress | Egress en cache | Journaux | Journaux en « Errors Only » |
|---|---|---|---|---|
| Quota gratuit | 5 | 5 | 1 | 1 |
| 6.3 avant le 23 décembre | 5,7 | 1,8 | 7,4 | 0,8 |
| 6.3 avec son cache | 2,0 | 2,3 | 4,3 | 0,8 |
| Version suivante | 1,2 | 2,0 | **2,4** | 0,3 |

- **Les journaux sont le quota qui dépasse**, et le seul. Supabase compte ce que ses services écrivent
  ([Logs Ingest](https://supabase.com/docs/guides/platform/manage-your-usage/log-ingestion)), environ 2 Ko par
  requête, quoi qu'elle rende ; la taille est estimée sur les journaux relus, le tableau Usage fait foi. Remède
  sans release, **activé le 2026-12-25** : Project Settings, General, Logs, « Errors Only » (en bêta, derrière un
  *feature preview*). À relire dans la page Usage deux jours après.
  Le stockage et les fonctions restent journalisés. À vérifier après le passage au gratuit : la page ne dit
  pas si le réglage y est offert. On y perd le détail des requêtes réussies ; le remettre sur « All » le temps d'une mesure.
- **Les signalements sont ce qui grandit le plus vite** : chaque appareil relit ceux du jour, environ 50 octets
  pièce une fois compressés. Cent par jour ajoutent 0,4 Go par mois, cinq cents 1,9 Go.
- **Le reste est loin des limites** : 26 Mo de base sur 500, 1,3 Mo de fichiers sur 1 Go, un seul compte, un seul projet.
- **Un changement de forfait ouvre un nouveau cycle** : la consommation du Pro ne compte pas dans le premier mois gratuit.

**La phrase de décision d'origine était fausse.** Elle disait : « La bande passante est celle qui se
rapprochera la première, et le calcul est simple : un visuel d'annonce de 200 Ko servi à chaque
ouverture de l'onglet Campus. Quand on s'en approchera, la réponse est un cache applicatif des annonces,
pas un plan payant. » Le diagnostic était juste — c'est bien la bande passante, et bien les images —, la
réponse ne l'était pas, pour deux raisons mesurées :

- **ce ne sont pas les annonces qui pesaient, ce sont toutes les images**, photos de restaurants
  comprises, servies en `no-cache` et affichées par un composant sans cache disque ; un cache des seules
  annonces n'aurait rien changé à l'essentiel ;
- **le plan gratuit n'avait aucune sauvegarde**, et la base porte désormais ce qu'on ne sait pas
  reconstruire : le catalogue publié, le journal, les retours des utilisateurs.

Le Pro est donc pris, **et** le gaspillage se corrige quand même, par
[7-A](phase-7/7-a-bande-passante.md) et [7-C](phase-7/7-c-economie-et-socle.md) : les objets re-encodés
et servis avec un cache d'un an, et côté application `expo-image` et les URL de rendu. Le forfait des
étudiants et la vitesse ne dépendent pas du quota.

Le tableau d'origine, relevé le 2026-08-08 :

| Limite | Plan gratuit | Notre usage d'alors |
|---|---|---|
| Taille de base | 500 Mo | quelques milliers de lignes de texte |
| Stockage de fichiers | 1 Go | les visuels des annonces, quelques centaines de Ko |
| Bande passante sortante | 5 Go/mois (+ 5 Go de cache) | **la seule à surveiller** : elle grandit avec le parc, pas avec le contenu |
| Utilisateurs actifs mensuels | 50 000 | sans objet — aucun compte |
| Projets actifs | 2 | un seul, et c'est aussi pourquoi il n'y a pas de préproduction — évaluée à l'ouverture de [7-H](phase-7/7-h-console-roles.md#la-préproduction-évaluée), et écartée |

## Ce qui est prévu, et pas encore appliqué

> **Prévu le 2026-09-14.** Le modèle de données qu'entraînent les décisions de la
> [phase 7](phase-7/README.md), tenu en un seul endroit pour que les jalons qui les appliquent n'en
> écrivent pas plusieurs versions. Chaque ligne rejoint le tableau du schéma, plus haut, le jour où
> son jalon l'applique — et sort d'ici : les colonnes d'`annonces`, d'`editeurs` et d'`etablissements`
> sont en base depuis [7-C](phase-7/7-c-economie-et-socle.md#6-les-colonnes-additives), le 2026-09-17,
> les tables de la mesure depuis [7-D](phase-7/7-d-la-mesure.md), le 2026-09-21, et l'application lit
> celles d'`etablissements` depuis [7-I](phase-7/7-i-releve-et-vocabulaire.md), le 2026-09-26.

Tout est **additif** et s'applique par **migrations numérotées**
([7-C](phase-7/7-c-economie-et-socle.md#5-le-socle-du-dépôt)) : aucune colonne ne se retire avant
que le parc ait migré.

| Table | Colonnes et objets | Jalon |
|---|---|---|
| `annonces` | `notifiee_le` et `notifies` | [7-L](phase-7/7-l-la-boucle.md) |
| `jetons_push` | `annonces boolean` (défaut faux) : l'accord pour les annonces en notification | [7-L](phase-7/7-l-la-boucle.md) |
| `retours` | `installation` (nul sauf accord) ; `source` et `deposer_retour` sont en base depuis le [lot 3 de la phase 8](phase-8/3-formulaire.md), qui n'a pas eu besoin de l'identifiant d'installation | [7-L](phase-7/7-l-la-boucle.md) |
| `soutien` | `(campus, jour, montant, repas)`, agrégée, lecture publique | [7-N](phase-7/7-n-le-soutien.md) |
| bucket `media` | *fait le 2026-09-22 par [7-E](phase-7/7-e-console-socle.md)* : ce que la console téléverse se nomme `<dossier>/<identifiant court>-<slug>.webp`, avec un cache d'un an et son blurhash dans `annonces.blurhash` ; `?v=N` reste la règle de remplacement de ce qui est posé à la main ([`tools/media/versionner.mjs`](../tools/media/versionner.mjs)), et les objets déjà en ligne gardent leur nom | — |

## Migrations

Depuis [7-C](phase-7/7-c-economie-et-socle.md#5-le-socle-du-dépôt), le schéma évolue par les
**migrations numérotées** du CLI de Supabase, dans [`supabase/migrations/`](../supabase/migrations/) :
c'est le registre de ce que la production porte, et la base le prouve par sa table d'historique. La
ligne de base (`20260914000000_ligne_de_base.sql`, la concaténation de `schema.sql`, `fonctions.sql` et
`policies.sql`) a été **marquée appliquée sans être jouée** ; les trois fichiers restent la **vue
lisible** de l'état, mise à jour dans le même commit que chaque migration, et `etablissements.sql`
reste un fichier de **donnée**, rejoué par `psql` après la migration qui crée ses colonnes. La
procédure et ses pièges sont dans [`supabase/README.md`](../supabase/README.md#migrations).

Une évolution qui casserait une version d'application encore installée n'en est pas une : le parc ne
se vide pas d'un coup, et une colonne retirée trop tôt casse des installations qu'on n'a pas
comptées. Ajouter avant de retirer, toujours.

## Documentation associée

| Sujet | Document |
|---|---|
| Les fichiers d'instructions et leur publication | [blueprints.md](blueprints.md) |
| Ce que l'application conserve localement | [donnees-et-persistance.md](donnees-et-persistance.md) |
| L'inventaire des sources distantes | [sources-externes.md](sources-externes.md) |
| Le cadrage de la phase qui introduit la base | [phase-6/README.md](phase-6/README.md) |
