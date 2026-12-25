# Lot 8, seconde moitié — l'écran des examens et les épreuves dans le Planning

> **Livrée le 2026-12-03** sur `feat/examens`, pour la 6.4, après la [première moitié](8-examens.md)
> du même jour. Le Blueprint passe en version 3 et se publie ; tout le reste vient avec la 6.4. **Reste**
> : le passage sur iPhone ([la liste](essai-iphone-6-4.md#6-examens-lot-8)), qui attend que la ligne
> publiée nomme de nouveau le widget ([pourquoi](8-examens.md#limites-écrites)).

## La direction

La page d'Apogée est un tableau de huit colonnes qui se lit mal sur un téléphone, et la rangée de la
première moitié ne pouvait dire qu'un compte. L'application reçoit désormais la liste elle-même, et
s'en sert à trois endroits :

- **l'écran des examens**, que la rangée ouvre dès qu'une lecture est gardée : un instrument (combien
  viennent, le numéro d'anonymat une fois), puis une page d'agenda, un jour par carte, comme la vue
  semaine du Planning ;
- **le Planning**, où les épreuves sont **versées d'office**, marquées comme épreuves, jamais comme un
  cours, avec un interrupteur dans les Réglages (décision du 2026-12-03, l'option A de la
  [première moitié](8-examens.md#la-seconde-moitié--lécran-et-le-planning)) ;
- **l'agenda du téléphone**, quand la synchronisation est active.

Chacune dit sa source, Apogée. L'application décide seule de ce qui est « à venir », à l'heure de
l'appareil : la page garde les épreuves passées (relu le 2026-12-11).

## Ce qui a été fait

### 1. La liste, dans le même run

Le [Blueprint](../../blueprints/portails/ukit-portail-bordeaux-examens.blueprint.json) **version 3**
lit, en plus de la rangée, les huit colonnes en listes parallèles (`dates`, `heures`, `durees`,
`intitules`, `batiments`, `salles`, `places`, `anonymats`, et `jours`, le texte de la date en repli de
son attribut de tri), et le numéro étudiant de l'en-tête. Chacune ne prend que les lignes à huit
cellules ou plus (`td:nth-child(k):nth-last-child(n+9-k)`, du CSS3) : une ligne de message en
`colspan` ne décale rien, et la i-ème valeur de chaque liste est la même épreuve. `as: list` ne lève
jamais : la rangée ne peut pas échouer à cause de la liste.

**La salle se lit en HTML.** La feuille de style de la page met ses badges en capitales, et
`innerText` rend ce que l'œil voit : « BÂTIMENT A29 SALLE 101 À 104 N° IMPAIRS » au lieu de
« Bâtiment A29 Salle 101 à 104 n° impairs ». L'application retire les balises et décode les entités
([`texteDuHtml`](../../src/shared/examens/epreuves.ts)).

**Le détail de la rangée se tire de ces colonnes.** La version 2 lisait la première ligne du tableau :
une ligne de message au-dessus des épreuves aurait fait lever `first` sur une liste vide, et échouer la
rangée. Le test qui joue la liste l'a montré ; la version 3 nomme la première ligne à huit cellules, et
la version 4 la première à venir ([la correction](8-examens.md#limites-écrites)).

**Publiée le 2026-12-03**, selon la marche de la [première moitié](8-examens.md#4-la-publication),
après la relecture : la pull request #54 (le Blueprint, son test, son harnais et `versions.json`)
fusionnée par rebase dans `main`, vérifications vertes ; depuis `main`, `--dry-run` puis la publication,
`ukit.portail.bordeaux.examens` 3 seul, hors socle (11 625 octets) ; le manifeste servi l'annonce, et
l'empreinte du fichier servi est celle du dépôt. La ligne de catalogue ne bouge pas. **La livraison
jouée au banc**, comme la reçoit une version installée : la version embarquée abaissée le temps de
l'essai, le panneau Blueprints a dit « v3 distant », et le run a rempli l'écran (7,5 s).

### 2. Ce que l'appareil garde

[`shared/examens`](../../src/shared/examens/index.ts), le magasin, et
[`epreuves.ts`](../../src/shared/examens/epreuves.ts) et [`projection.ts`](../../src/shared/examens/projection.ts), purs et testés :

- **la lecture** : une ligne dont la date, l'heure ou la durée n'a pas sa forme est **illisible**, comptée
  et jamais devinée (la date se relit dans le texte de la cellule si l'attribut manque) ; la fin se calcule (début plus durée) ; l'intitulé se détache de sa nature et de son
  code ; le bâtiment est le code après `_` ; une ligne servie deux fois ne fait qu'une épreuve ; le
  numéro d'anonymat ne se garde que s'il est le même sur toutes les lignes ;
- **la mémoire**, au trousseau, cloisonnée par établissement (`UKIT_EXAMENS_PAR_ETAB`) : une lecture
  qui porte une épreuve lisible est la vérité — une épreuve absente s'en va, une salle changée se
  reprend, une heure changée est une autre épreuve —, **sauf quand des lignes sont illisibles** : une
  épreuve connue que la lecture ne nomme plus est peut-être l'une d'elles, et elle reste, dans le Planning
  comme dans l'agenda ; **une lecture sans épreuve lisible garde la liste connue** et le dit
  (`sansEpreuveLe`) ;
- **le titulaire** : la liste porte aussi le numéro étudiant de l'en-tête (`titulaire`, jamais le nom),
  gardé avec elle et comparé à celui du dossier ; une liste d'un autre compte resté ouvert dans la
  session d'Apogée est écartée, sans rien en garder ni en journaliser, et une liste déjà gardée d'un autre
  titulaire s'efface ; une lecture vide d'un compte ne garde jamais la liste d'un autre ;
- **l'oubli** : la déconnexion et la réinitialisation l'effacent, comme les valeurs de widgets. Les gestes
  sur la mémoire passent un par un, et une lecture finie juste avant une déconnexion ne s'écrit plus
  après elle.

La liste arrive par le run du widget ([`useWidgets`](../../src/features/Scolarite/widgets/useWidgets.ts)
la confie au magasin) : au lancement et au retour au premier plan, borné par la péremption de douze
heures. Une valeur de widget écrite sans liste gardée (une version d'avant la 6.4, un autre compte) se
relit tout de suite.

### 3. L'écran des examens

[`ExamensScreen`](../../src/features/Scolarite/screens/ExamensScreen.tsx), composé par
[`examens/presentation.ts`](../../src/features/Scolarite/examens/presentation.ts) :

- **l'instrument de la Scolarité** : les épreuves à venir, le numéro d'anonymat tel quel (un
  identifiant ne se groupe pas par milliers) ; dessous, « Lu sur Apogée il y a 2 heures », puis, au ton
  d'avertissement, ce qui demande d'aller voir la page — une lecture sans épreuve après la liste
  gardée, des lignes illisibles, l'échec de la dernière lecture (hors ligne, Apogée en panne) ;
- **un jour par carte**, au gabarit d'`AgendaDeLaSemaine` : la date, « demain », « dans 8 jours » ;
  chaque épreuve en rangée — le début, la fin calculée, le rail rouge des épreuves, l'intitulé, la
  salle (le bâtiment en plus quand elle ne le nomme pas), et la place en chiffre à droite ;
- **une rangée ouvre la fiche du Planning**, marquée comme épreuve : son jour, ses heures, sa place, sa
  source, et la carte de son bâtiment quand le référentiel le place ;
- **les états vides ne concluent jamais** : « À lire sur Apogée » quand rien de lisible ne vient mais que
  des lignes n'ont pas pu être lues — jamais « Rien de publié » sur une page qui porte des lignes —,
  « Épreuves passées » (« Les 6 épreuves lues sur Apogée sont passées. Dernière lecture il y a 6 jours. »),
  « Rien de publié » sur une page vide, « Rien à montrer » sans lecture disponible ; tous mènent à Apogée ;
- l'heure se relit chaque minute : une épreuve qui finit pendant que l'écran est ouvert le quitte ;
- tirer vers le bas relit la page ; « Ouvrir Apogée » ferme la liste.

**La rangée** compte elle-même ce qui vient, sur la liste gardée : « 6 examens à venir » et la
première, « lun. 7 déc. 08:30 — … » ; une ligne illisible compte comme à venir, la rangée ne dit jamais
moins que la page. Rien à venir n'est jamais zéro : la rangée redevient une porte. Un échec de lecture
ne la remplace plus quand une liste est gardée : elle montre ce qu'elle sait et l'écran dit l'échec —
sauf des identifiants refusés, qui gardent la rangée et mènent à la ressaisie. Sans lecture gardée, elle
ouvre Apogée, comme avant.

### 4. Les épreuves dans le Planning

Par le chemin des événements du [lot 5](5-evenements.md) : une épreuve est un `PlanningEvent` avec
`source: 'telephone'` — ni rappel de cours, ni filtre d'UE, ni appui long, ni indexation des UE — et
`epreuve` qui la marque là où il le faut. [`lireLeTelephoneEtLeCampus`](../../src/features/Planning/services/TelephoneSource.ts)
la joint au téléphone et au campus, jour par jour, sans réseau.

- **Le style d'épreuve** : le rouge de la rangée Examens (`courses.epreuve`, qui suit le thème), le badge
  « Épreuve », et un **contour à sa couleur** sur la carte du jour — un cours peut être rouge, aucun
  n'a de contour ; dans la vue semaine, le type « Épreuve » à sa couleur. La salle porte l'icône de
  lieu, la place celle d'un siège (nature `place`), la source « Apogée » une ligne d'information.
- **Une épreuve remplace les cours de Celcat de la même UE dont les heures la recouvrent**, quel que soit
  leur type : Celcat publie certaines épreuves comme des cours « Examens », une rangée par amphithéâtre
  (vu sur un groupe de L3 le 2026-12-03), et un cours de la même UE à la même heure qu'une épreuve n'est
  pas un autre rendez-vous. La racine du code les relie, `4TMA301U` et `4TMA301EX`
  ([`sansLesCoursDesEpreuves`](../../src/shared/examens/projection.ts)) ; dans le Planning comme dans
  l'agenda.
- **Un jour passé montre ses épreuves**, comme ses cours ; « à venir » se décide à l'écran et dans
  l'agenda.

### 5. La carte du jour et la frise

La carte compte les épreuves à part des cours (« 1 cours, 2 épreuves ») et ne les nomme pas : leur heure,
leur intitulé et leur salle sont sur la carte à contour rouge, juste dessous. Elle les nommait, et se
montrait pour une épreuve seule, jusqu'à la revue de Kylian du 2026-12-25 : « ça fait un peu doublon ».
Le repère de l'heure dit « épreuve dans 9 min ». Midi cherche où manger
près du bâtiment de l'épreuve qui suit, que la page déclare (`sites`).

### 6. Le réglage et l'agenda

- **« Examens »**, dans la page Agenda des Réglages, groupe « Dans le planning », **allumé par défaut**,
  là seulement où l'établissement publie le widget Examens. Le couper retire les épreuves du Planning et
  de l'agenda.
- **La synchronisation** écrit les épreuves à venir sous `examen:<empreinte>` dans `previousSyncData`
  (une empreinte de 64 bits : la table, en clair dans AsyncStorage, ne porte ni le code ni l'heure) :
  « Épreuve : Algèbre linéaire », la salle et son bâtiment en lieu, la place et la source en notes,
  jamais le numéro d'anonymat. Une épreuve passée, retirée ou déplacée quitte l'agenda au passage
  suivant ; l'entretien repasse quand ce que l'agenda doit porter change (origine `examens`).
- **Un trousseau refusé n'efface rien** : iOS peut le refuser à la tâche de fond, téléphone verrouillé.
  La lecture dit alors son échec, et la purge garde les épreuves déjà posées
  ([`calendrier/purge.ts`](../../src/shared/services/calendrier/purge.ts)).

## Décisions et pièges

- **Un run, pas deux.** La règle « un Blueprint par appel » veut qu'un fichier ne couple pas deux
  écrans ; ici la rangée et la liste lisent la même page au même moment, et la liste ne peut pas faire
  échouer la rangée. Un second fichier traverserait le CAS et Apogée une fois de plus toutes les douze
  heures.
- **Le magasin au trousseau, le réglage dans AsyncStorage** : une salle, une place et un numéro
  d'anonymat sont des données de l'étudiant ; un interrupteur n'en est pas une.
- **La lecture du trousseau dit son échec**, la seule : sans ça, une tâche de fond sur un iPhone
  verrouillé lirait « aucune épreuve » et viderait l'agenda.
- **Les versions installées ignorent la liste** : leur projection ne lit que `repere`, `nombre` et
  `detail`. Leur rangée compte toujours les lignes, passées comprises si la page les garde.
- **Pas de rappel avant une épreuve** : les rappels sont ceux des cours, et l'agenda synchronisé porte
  les siens. Une notification d'épreuve se déciderait à part.

## Ce que la relecture a corrigé

Une relecture du diff avant la publication : un bloquant, deux importants, et des mineurs, corrigés et
testés.

- **Une page dont toutes les lignes étaient illisibles disait « Rien de publié »** (bloquant), et la rangée
  perdait son compte : un attribut de tri absent, une durée en « 120mn ». L'écran dit désormais « À lire
  sur Apogée », la rangée compte les lignes illisibles, la date se relit dans le texte de la cellule et la
  durée accepte trois chiffres.
- **La liste d'un autre compte, acceptée avant que le dossier ne soit lu, restait** : elle porte
  désormais son titulaire, s'efface quand il diffère du dossier, et une lecture vide d'un compte ne garde
  plus la liste d'un autre.
- **Une épreuve dont la ligne devenait illisible quittait le Planning et l'agenda** : elle reste tant que
  des lignes sont illisibles.
- **Une contre-relecture** a trouvé ce que ces corrections cassaient, corrigé à son tour : une épreuve
  gardée à la place d'une ligne illisible comptait deux fois sur la rangée (la mémoire dit désormais
  combien elle en a `retenues`), et l'écran disait « Absentes d'Apogée » d'une page dont les lignes
  étaient là ; une épreuve sans code déplacée apparaissait deux fois, deux épreuves du même code se
  confondaient ; une lecture sans en-tête gardait la liste d'un autre titulaire que le dossier ; un
  échec remplaçait le compte d'une rangée à lignes illisibles ; à la déconnexion, une table illisible
  s'efface en entier plutôt que de rester.
- Et des mineurs : une table du trousseau qu'on n'a pas pu lire ne s'écrase plus à l'écriture (les
  autres établissements y survivent) ; les gestes sur la mémoire passent un par un, et une lecture finie avant
  une déconnexion ne s'écrit plus après ; l'écran se relit chaque minute et a un état sans lecture gardée ;
  des identifiants refusés restent sur la rangée ; l'identifiant d'une épreuve dans l'agenda est une
  empreinte ; une lecture en vol ne sert plus un autre établissement après une bascule ; la doc du
  dédoublonnage dit ce que fait le code.

## Définition de « terminé »

- le Blueprint version 3 joué sur la vraie page (moteur Python), sur la fixture (`npm test`), publié ;
- la lecture, la mémoire, la rangée, l'écran, le Planning, la carte du jour, la purge testés ; `tsc`,
  ESLint à zéro, `npm test`, `npm run parity`, la console construite ;
- au banc, avec le compte de l'ENT : l'écran, le Planning jour et semaine, la carte du jour, la fiche,
  l'interrupteur, la synchronisation, hors ligne, en français et en anglais, dans les deux thèmes ;
- les documents : ce fichier, la [première moitié](8-examens.md), [scolarite.md](../features/scolarite.md),
  [planning.md](../features/planning.md), `PRIVACY.md`, le CHANGELOG, l'[état](README.md#létat).

## Plan de test, joué le 2026-12-03

1. **Au poste** : la version 3 sur la vraie page, chemin froid, six épreuves dans les huit colonnes, la
   salle en HTML dans sa casse ; une première sonde en texte avait rendu les capitales.
2. **Par `npm test`** : 1 806 tests ; le Blueprint sur la fixture et ses variantes (tableau vide,
   ligne de message seule ou au-dessus des épreuves, page sans tableau), puis la même page de bout en
   bout jusqu'aux épreuves ([le harnais](../../blueprints/portails/ukit-portail-bordeaux-examens.harnais.ts)).
3. **Au banc** (`ukit`, build `ukit-dev-2026-11-25-barre-et-fonctionnalites`, compte de l'ENT) : la
   rangée « 6 examens à venir » ; l'écran, sa fiche et la carte du bâtiment ; la vue semaine ;
   l'horloge simulée au matin de la première épreuve — la carte du jour (« 2 épreuves », les deux
   épreuves, midi), « épreuve dans 9 min », la carte d'épreuve dans la frise ; l'interrupteur coupé
   (« Journée libre »), rallumé ; la synchronisation vers le calendrier « UKit » de l'émulateur, six
   épreuves, retirées par l'interrupteur et reposées ; hors ligne, l'écran daté et « Pas de
   connexion » ; l'horloge après la dernière épreuve, « Épreuves passées » et la rangée redevenue
   porte ; en français et sombre, en anglais et clair. Celcat interrogé pour la formation du compte :
   aucune épreuve d'Apogée n'y est publiée ; le dédoublonnage n'est joué que par les tests, sur la forme
   des rangées « Examens » vues pour un groupe de L3. Les
   captures, qui montrent les vraies épreuves, sont restées hors du dépôt et ont été effacées ; le banc
   a été rendu à son état d'avant par un instantané de l'émulateur, calendrier compris.

## Limites écrites

- **La page garde les épreuves passées** (relu le 2026-12-11) : l'écran, le Planning et l'agenda
  comptent à l'heure de l'appareil et n'en souffrent pas. Leur liste arrive pourtant par le widget, que
  la ligne publiée ne nomme plus depuis ce jour-là ([première moitié](8-examens.md#limites-écrites)).
- **La page vide n'a pas été vue** : « Rien de publié » est joué par les tests, pas sur une vraie page.
- **Une liste ne se rafraîchit qu'avec le widget** : au plus toutes les douze heures, au lancement ou au
  retour au premier plan, jamais en arrière-plan. Une salle changée la veille se voit à l'ouverture
  suivante.
- **La synchronisation suit celle des cours** : sans groupe favori, ou si Celcat échoue, aucun passage
  n'a lieu et les épreuves n'arrivent pas dans l'agenda.
- **Les heures sont celles de la page, lues à l'heure de l'appareil** : un étudiant hors de France voit
  l'heure de Paris comme une heure locale, comme pour les cours.
- **Le dédoublonnage suppose la racine commune** des codes d'UE et d'épreuve (`4TMA301U`, `4TMA301EX`),
  vue sur toutes les épreuves du banc ; une épreuve d'un autre code se montre à côté de sa rangée Celcat.
- **Deux comptes sur un même téléphone** : la déconnexion efface les épreuves du premier, mais la session
  PHP d'Apogée peut survivre et le second relire le planning du premier
  ([registre](../defauts-fonctionnels.md)). La liste ne l'emporte plus : elle porte le numéro étudiant de
  l'en-tête, comparé à celui du dossier, et une liste d'un autre compte est écartée. La page ouverte
  dans le navigateur intégré, elle, le montre encore ; un en-tête sans numéro, ou un dossier pas encore
  lu, laisse passer la liste.
- **À la sortie de la 6.4**, le Blueprint version 3 entre au socle du tag : le manifeste, qui n'annonce que
  ce qui bat le socle sorti, cessera d'annoncer `ukit.portail.bordeaux.examens` au publish suivant, et les
  versions d'avant la 6.4 perdraient la rangée. Tranché le 2026-12-25 : les
  publications suivantes passent par `--socle v6.3.2`, tant que ces versions sont nombreuses.
- **Un trousseau refusé en tâche de fond** garde les épreuves posées, mais le passage ne sait plus
  retirer les rangées « Examens » de Celcat qu'elles remplacent : elles reviennent dans l'agenda le temps
  d'un passage. Et la garde suppose qu'iOS, téléphone verrouillé, fait échouer la lecture du trousseau
  plutôt que de rendre une valeur vide : à vérifier sur l'iPhone.
- **iOS n'est pas joué** : l'écran, la fiche et la synchronisation se jugent sur l'iPhone.
