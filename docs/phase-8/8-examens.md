# Lot 8 — Le calendrier des examens

> **Ouvert le 2026-12-03**, sur `feat/examens`, issue de `prochaine-version`. Le calendrier des examens
> du Collège Sciences et Technologies n'est rempli qu'en période d'épreuves : celle de décembre est la
> seule occasion de le voir plein avant mai. Le lot se coupe en deux moitiés. La **première**, sans
> release : la source sondée et figée dans une fixture anonymisée, le Blueprint qui la lit, la rangée
> « Examens » de la Scolarité allumée par publication. La **seconde**, livrée le même jour pour la 6.4 :
> l'écran natif des épreuves et leur place dans le Planning, [sa spécification](8-examens-ecran-et-planning.md).
> **Reste** : la page garde les épreuves passées, et la rangée des versions installées est éteinte
> depuis le 2026-12-11 ; une version 4 qui compte sans elles, la ligne de nouveau, puis le passage sur
> iPhone ([limites](#limites-écrites)).

## La direction

La rangée « Examens » existe depuis le 2026-08-28 et ne disait que « bientôt » : il n'y avait rien à
lire, et le dépôt n'écrit pas de sélecteurs contre une page qu'il n'a jamais vue remplie
([scolarite.md](../features/scolarite.md#les-widgets)). Le jour où la page est remplie, l'allumer est
ce que la grille a été construite pour permettre : **un Blueprint publié et une ligne de catalogue**,
sans release, pour toutes les versions installées qui savent jouer le fichier.

La rangée dit ce qu'une rangée peut dire : combien d'épreuves sont programmées, et laquelle vient en
premier, date et heure en tête — « 6 examens à venir », « 07/12/2026 08h30 — Algèbre linéaire… ».
Elle ouvre toujours le planning d'Apogée dans le navigateur intégré, déjà connecté. Le nom, le numéro
étudiant, les salles et le numéro d'anonymat restent sur la page.

## Ce qui est à faire

### 1. La sonde *(faite le 2026-12-03)*

Le chemin réel, la structure et les pannes : [sources-externes.md, section 12](../sources-externes.md#12-apogée-de-bordeaux--le-calendrier-des-examens).
Ce qui en commande la suite :

- **c'est bien Apogée `?srv=RE02`** : l'entrée « Calendrier des examens » des favoris de l'ENT y mène,
  le répartiteur rebondit sur le CAS (`gateway=true`) puis sur `/planning/`. `mondossierweb` n'a pas
  de vue d'examens à Bordeaux, et `/planning4/` est l'emploi du temps d'un autre collège ;
- **la page est rendue par le serveur**, un tableau aux classes stables (`table.ps-table`), une
  ligne par épreuve, déjà dans l'ordre chronologique ;
- **son dorsal tombe** : deux heures le jour de la sonde, `502` au bout de 50 s.

La fixture, le balisage du serveur avec des valeurs inventées :
[`blueprints/portails/fixtures/bordeaux-examens.html`](../../blueprints/portails/fixtures/bordeaux-examens.html).
**Comment elle a été anonymisée** : la page capturée n'est jamais sortie de `/tmp` ; un script a
remplacé, valeur par valeur, le nom, les initiales et le numéro de l'en-tête, puis les huit cellules
et le `data-sort-value` de chacune des six lignes par des valeurs inventées de même forme (dates de
décembre 2026, heures, durées, intitulés et codes `4TXX3NNEX`, bâtiments et salles du campus,
places, un même numéro d'anonymat sur toutes les lignes comme sur la page réelle). Balises, classes,
attributs et blancs sont ceux du serveur. Une vérification a refusé toute valeur réelle survivante :
aucune date, heure, durée, intitulé, bâtiment, salle, place ni numéro en commun avec la capture.

### 2. Le Blueprint

[`ukit.portail.bordeaux.examens`](../../blueprints/portails/ukit-portail-bordeaux-examens.blueprint.json),
version 2, **sans `min_engine`** (la version 3, de la [seconde moitié](8-examens-ecran-et-planning.md#1-la-liste-dans-le-même-run),
ajoute la liste des épreuves, du même vocabulaire ; la version 4 ne compte que les épreuves à venir) (la 1, publiée le matin, citait en exemple une heure, une durée et
un bâtiment de la page sondée ; la 2 n'en change que la description). Le parcours de connexion est celui de Moodle (pause après le
`navigate` qui rebondit, union « formulaire ou page utile », garde `#loginErrorsPanel`, une seule
attente de la page utile pour les deux branches) ; la lecture tient en quatre valeurs — le titre, le
nombre de lignes à huit cellules (une ligne de message en `colspan` n'est pas une épreuve), la date
et l'intitulé de la première — projetées sur le contrat des widgets (`repere`, `nombre`, `detail`).

**Zéro n'est jamais une réponse.** Un tableau vide ou absent ne distingue pas « rien de prévu » de
« rien de publié encore » : un master dont la session est en janvier, n'importe qui en avril avant le
planning de mai. « Aucun examen prévu » y serait la pire sortie possible — un étudiant qui le croirait
manquerait une épreuve. Corrigé à la relecture : la première version disait zéro devant un tableau
sans ligne.

| La page | Sorties | La rangée |
|---|---|---|
| un tableau avec des lignes | `nombre` = les lignes, `detail` = la première | « 6 examens à venir », la première dessous |
| un tableau sans ligne, une seule ligne de message, ou pas de tableau (la page vide qu'on n'a pas vue, une erreur dans le gabarit) | ni repère ni nombre | une porte : « Examens », « Dates d'examens » |
| une page rendue qui n'est ni le formulaire ni le planning | échec `EXAMENS_INDISPONIBLE` | « indisponible », réessayable depuis la 6.1 |
| un dorsal muet, comme le 2026-12-03 (`502` au bout de 50 s) | le `navigate` cède à 30 s, `unavailable` | « indisponible » ou « portail lent » (6.3), réessayable |

**`min_engine` absent, et c'est le juste.** Le fichier n'emploie que le vocabulaire du moteur `0.5.0`
— `extract` en `count`, `list` (avec `item: attr`) et `text`, gardes `when`, filtre `first`,
concaténation `~` et conditionnelle `… if … else none` — et l'agent embarqué comme la grammaire des
gabarits n'ont pas changé entre `0.5.5` et `0.5.10` (vérifié sur les tags d'Aetherius). Pas de bloc
`optional`, donc pas de `0.5.8`. Exiger `0.5.10` éteindrait la rangée sur la 6.2.2 en lui faisant
nommer un Blueprint qu'elle refuse : une erreur à la place de « bientôt ».

### 3. La rangée

Rien à écrire dans l'écran : la définition (`examens`, rangée rouge), ses libellés dans les trois
langues et sa porte (`services.examens`) existent depuis le 2026-08-28. Ce que le code demande :

- le Blueprint au socle de la 6.4 (`BUNDLED` de [`blueprints/index.ts`](../../blueprints/index.ts))
  et `examens` dans `portailWidgets` du [socle](../../src/shared/etablissements/socle.ts) : le test du
  socle exige que tout Blueprint nommé par une ligne embarquée soit embarqué ;
- la ligne `bordeaux` de [`supabase/etablissements.sql`](../../supabase/etablissements.sql), son
  `portail_widgets` gagnant `examens` — la seule valeur qui change dans la ligne publiée, comparée
  colonne par colonne à la base le jour même.

### 4. La publication

Elle touche toutes les applications installées du Collège ST. **Ce qu'elles voient**, version par
version :

| Version | Moteur | Ce qui se passe |
|---|---|---|
| 6.3.x | `0.5.10` | Le registre juge l'entrée sur le manifeste, la télécharge une fois (7 Ko), l'adopte : nom sous `ukit.portail.`, secrets `portail_user` / `portail_pass` ouverts aux portails ajoutés. La rangée, qui n'a encore aucune valeur, se lit au rafraîchissement suivant des widgets (lancement, retour au premier plan) ; ensuite tous les 12 h |
| 6.2.2 | `0.5.9` | Le même chemin. Ce moteur télécharge avant de juger, mais saute une entrée déjà en cache à la même version et à la même empreinte : un téléchargement par appareil, pas un par rafraîchissement. La définition du widget, sa porte et la projection sont celles de la 6.3 |
| 6.1 à 6.2.1 | `0.5.9` | Le même chemin, le vocabulaire du fichier existant depuis `0.5.0` |
| 6.0.x | `0.5.5` | Le même chemin ; mais `EXAMENS_INDISPONIBLE` y prend le message générique, non réessayable : la règle `_INDISPONIBLE` est arrivée en 6.1 |
| 6.4 | `0.5.10` | Le Blueprint est au socle, la ligne aussi |

Ce qui change pour tous : une rangée qui disait « bientôt » compte les épreuves ; un run de plus par
lecture des widgets (5 s au banc, session ouverte) ; une panne d'Apogée devient une rangée
« indisponible » au lieu de rester muette. Rien d'autre ne bouge : la ligne publiée est identique à
celle du dépôt hors `portail_widgets`, et le manifeste, vide depuis la 6.3.1, n'annonce que ce fichier.

**L'ordre**, celui de [blueprints.md](../blueprints.md#publier-une-correction) et des campus de la 6.3
([prochaine-version.md](../prochaine-version.md#lot-3--les-deux-campus)) :

1. le Blueprint et son entrée de `versions.json` amenés sur `main`, par une branche et une pull
   request fusionnée par rebase (les vérifications de `main` l'exigent) ; ni le socle ni la ligne n'y
   vont, la 6.4 les porte ;
2. depuis `main`, `npm run blueprints:publish -- --dry-run`, qui doit annoncer
   `ukit.portail.bordeaux.examens` seul, hors socle, puis `npm run blueprints:publish` ;
3. la ligne `bordeaux` **seule**, jamais le fichier entier, **prise sur `feat/examens`** (ou
   `prochaine-version` une fois fusionnée) : sur `main`, la ligne n'a pas `examens`, et la rejouer
   ne changerait rien. Le garde porte sur le nom du Blueprint : `services` nomme déjà une porte
   `examens` dans les deux versions de la ligne. Répétée d'abord dans une transaction annulée, qui
   ne doit changer que `portail_widgets` :
   ```bash
   git show origin/feat/examens:supabase/etablissements.sql \
     | awk '/^-- Universite de Bordeaux — l.etablissement historique/{f=1} f; f && /alias *= excluded.alias;/{exit}' > /tmp/bordeaux.sql
   grep -q 'ukit.portail.bordeaux.examens' /tmp/bordeaux.sql \
     && psql "$URL_DE_LA_BASE" -v ON_ERROR_STOP=1 <<'SQL'
   begin;
   create temp table avant as select * from etablissements where code = 'bordeaux';
   \i /tmp/bordeaux.sql
   select a.key from jsonb_each((select to_jsonb(x) from avant x)) a
     join jsonb_each((select to_jsonb(e) from etablissements e where code = 'bordeaux')) b using (key)
    where a.value is distinct from b.value;          -- attendu : portail_widgets, seul
   rollback;
   SQL
   grep -q 'ukit.portail.bordeaux.examens' /tmp/bordeaux.sql \
     && psql "$URL_DE_LA_BASE" -v ON_ERROR_STOP=1 -f /tmp/bordeaux.sql
   ```
4. la lecture : `select portail_widgets from etablissements where code = 'bordeaux';`, et le
   manifeste servi.

**Revenir en arrière** se fait **dans l'ordre inverse** : la ligne d'abord, prise sur `main` (la
même commande avec `git show origin/main:…` ; elle ne doit pas nommer
`ukit.portail.bordeaux.examens`), le Blueprint ensuite (`npm run blueprints:publish -- --desactiver
ukit.portail.bordeaux.examens`). Une ligne qui nommerait un Blueprint désactivé ferait échouer la
rangée chez tous.

**Faite le 2026-12-03**, après le banc et la relecture : la pull request #52 (le Blueprint, son test,
sa fixture et `versions.json`) fusionnée par rebase dans `main`, vérifications vertes ; depuis
`main`, `--dry-run` puis la publication, `ukit.portail.bordeaux.examens` 1 seul, hors socle
(7 193 octets), puis la version 2 par la pull request #53, de la même façon ; le manifeste servi l'annonce, et l'empreinte du fichier servi est celle du dépôt.
Puis la ligne `bordeaux`, prise sur `feat/examens`, répétée en transaction annulée (seul
`portail_widgets` change), appliquée ; relue par l'API publique avec la clé de l'application, elle
nomme le widget, et elle est identique, colonne par colonne, à celle du dépôt.

**La livraison jouée au banc, comme la reçoit une version installée** : le Blueprint retiré du socle
le temps de l'essai, l'application l'a pris dans le manifeste, a lu la ligne publiée, et la rangée
a dit « 6 examens à venir » (run en 5,0 s).

## Ce que la page donne

Ce que l'écran natif pourra montrer et ce que le Planning pourra recevoir, lu sur la page du
2026-12-03 :

| Champ | Forme | Pour l'écran | Pour le Planning |
|---|---|---|---|
| Date | `dd/mm/aaaa`, et `dd/mm/aaaa HHhMM` en attribut | oui | le jour |
| Heure de début | `HHhMM` | oui | le début |
| Durée | `XhYYmn` | oui | la fin, calculée (début + durée) : **la page ne donne pas l'heure de fin** |
| Épreuve / matière | intitulé, nature (`EX`), code entre parenthèses | oui, l'intitulé seul une fois la nature et le code détachés | le titre ; le code relie l'épreuve à l'UE du cours |
| Bâtiment | `Collège ST_A22` | oui | le lieu, et le bâtiment du référentiel (sa carte) par le code après `_` |
| Salle | texte libre (« Amphi A22 PAIR », une plage de salles, un nom long) | oui, tel quel | le lieu, tel quel |
| Place | un nombre | oui | dans la note de l'événement |
| N° d'anonymat | un nombre, le même pour toutes les épreuves | oui, une fois, pas par épreuve | non |

Ce que la page **ne donne pas** : l'heure de fin, la session (première ou seconde), le semestre, une
convocation à télécharger (« Imprimer / PDF » est l'impression du navigateur), et l'état d'une épreuve
passée.

## La seconde moitié : l'écran et le Planning

*Livrée le 2026-12-03* : [sa spécification](8-examens-ecran-et-planning.md). Elle part de ce que la
première moitié a établi, les [champs que la page donne vraiment](#ce-que-la-page-donne).

**L'écran natif des épreuves** : ce que la rangée ouvre, à la place du navigateur intégré, quand une
lecture a abouti. La liste des épreuves de la session, chacune avec ce que la source porte.

**Les épreuves dans le Planning. Décision du propriétaire, prise le 2026-12-03 : l'option A.** Les
épreuves sont **versées d'office** dans le Planning, marquées comme épreuves, jamais comme un cours ; un
interrupteur des Réglages les retire. Elles suivent la synchronisation vers l'agenda quand elle est
active, et chacune affiche sa source. La raison : ce sont les propres données de l'étudiant, tirées de
son dossier, et non un contenu éditorial comme les événements du campus, désactivés par défaut
([lot 5](5-evenements.md)) ; l'enjeu est fort, et les épreuves sont peu nombreuses.

Écartées : **B**, l'ajout en bloc sur proposition, et **C**, l'ajout une à une comme les événements.

## Les autres campus : la source, campus par campus

Cherchée le 2026-12-23. Ce soir-là, les portails étaient fermés : ADE et le dossier de Bordeaux INP
rendent `403` (« temporarily not available for security reason »), Apogée refuse `/planning/` même sans
compte (`403`), et `mondossierweb.u-bordeaux.fr`, `www.apogee-montaigne.u-bordeaux.fr` et
`intranet.u-bordeaux-montaigne.fr` coupent la connexion. Rien n'a été écrit contre une page qu'on n'a pas vue.

| Campus | La source | État |
|---|---|---|
| IUT de Bordeaux | l'**emploi du temps** : les devoirs surveillés y sont typés `DS_2h`, neuf sur l'export du compte prêté | **servi par la 6.4** |
| Bordeaux Montaigne | l'**emploi du temps**, en tête de mémo (« ÉVALUATION », « DST Examen CC ») : six sur 255 | **servi par la 6.4** |
| Bordeaux Montaigne | sa **convocation** pour les examens terminaux, sur [un Apogée à elle](https://www.apogee-montaigne.u-bordeaux.fr/), que [sa page](https://etu.u-bordeaux-montaigne.fr/fr/news/examens/convocations-aux-examens.html) désigne ; session du 4 au 9 janvier 2027 | **à sonder pendant la session** : la page n'est pleine qu'alors |
| IUT de Bordeaux | la porte `?srv=RE02` d'Apogée, celle du Collège ST | à sonder à la réouverture ; un BUT n'y a peut-être rien |
| Bordeaux INP | aucune trouvée : ni page publique, ni portail ouvert pour chercher | **inconnu** ; relire les types d'ADE et le menu du dossier à la réouverture |

Une épreuve de l'emploi du temps ([`estUneEpreuve`](../../src/features/Planning/services/IcsChampsNommes.ts))
reste un cours : ses rappels, ses filtres et sa synchronisation ne changent pas. Seul son aspect change.
Les deux sources ne se rapprochent pas encore à Montaigne : le jour où sa convocation se lira, la règle
« une épreuve remplace les cours de la même UE » devra reconnaître ses codes (`3LRGE11`).

## Ce que la relecture a corrigé

Une relecture du diff avant la publication, puis une contre-relecture des corrections :

- **Un tableau sans ligne disait « Aucun examen prévu »** (bloquant) : il ne distingue pas « rien de
  prévu » de « rien de publié encore ». Zéro ne descend plus en sortie, et une ligne de message en
  `colspan` ne compte plus comme une épreuve.
- **La marche de publication** ne disait pas d'où prendre la ligne : sur `main`, elle n'a pas le
  widget. Le garde cherchait `"examens"`, que `services` porte déjà dans les deux versions : il cherche
  le nom du Blueprint, et bloque le `psql`. La répétition en transaction annulée a sa commande.
- **Ce que voient les versions installées** : la 6.0 ne connaît pas la règle `_INDISPONIBLE` ; une panne
  du dorsal passe par le plafond du `navigate`, pas par `EXAMENS_INDISPONIBLE` ; le numéro étudiant
  de la fixture avait la forme d'un vrai, il vaut `00000000`.

## Décisions et pièges

- **L'entrée est le répartiteur, jamais `/planning/`** : sans session PHP, `/planning/` renvoie à la
  racine. C'est aussi l'adresse que le catalogue publie déjà comme porte, et celle que l'ENT ouvre.
- **Le code d'échec nomme Apogée, pas le CAS** : pendant la panne du 2026-12-03, le CAS répondait et
  le dorsal d'Apogée non. `EXAMENS_INDISPONIBLE` finit en `_INDISPONIBLE`, donc chaque version depuis
  la 6.1 le lit comme un service momentanément absent, réessayable, sans table à mettre à jour. Une
  panne comme celle du jour (un `502` au bout de 50 s) ne l'atteint d'ailleurs pas : le `navigate`
  cède avant, à son plafond de 30 s, en `unavailable`.
- **Pas de lecture que le contrat ne demande pas** : un relevé complet (`each` / `fields`) lèverait sur
  une ligne à une cellule manquante et ferait échouer la rangée. La version 3 lit la liste en colonnes
  parallèles qui ne lèvent jamais, et aucune sortie de run n'est journalisée (`debug: false`)
  ([seconde moitié](8-examens-ecran-et-planning.md#1-la-liste-dans-le-même-run)).
- **La date en tête du détail** : la ligne de dessous se tronque à droite, et une date coupée ne
  sert à rien. `data-sort-value` donne la date et l'heure en une seule lecture.
- **Le test joue les sélecteurs avec l'analyseur du moteur**
  ([`ukit-portail-bordeaux-examens.test.ts`](../../blueprints/portails/ukit-portail-bordeaux-examens.test.ts)) :
  htmlparser2 et css-select à la place du DOM, et les `outputs` rendus par le moteur de gabarits
  lui-même. Il ne remplace ni le moteur Python sur la vraie page ni le banc.
- **La vérification au banc demande un détour** : la ligne publiée **remplace** le socle, et la base
  ne nommait pas encore le widget. Le banc a donc joué avec une garde temporaire dans `widgetPublie`,
  retirée avant le premier commit.

## Définition de « terminé »

- la page sondée remplie, sa structure écrite, la fixture anonymisée vérifiée sans valeur réelle ;
- le Blueprint joué sur la vraie page (moteur Python, chemin froid avec formulaire), sur la fixture
  (`npm test`), et au banc (`ukit`, Android 15, chemin avec session) : la rangée allumée, sa valeur,
  ce qu'elle ouvre, en clair et en sombre ;
- `tsc`, ESLint, `npm test`, `npm run parity` verts ; le diff relu ;
- le Blueprint publié depuis `main`, puis la ligne `bordeaux` seule, et leur lecture vérifiée.

## Plan de test

1. **Au poste, sur la vraie page** : `aetherius run` du fichier avec le compte de l'ENT, chemin froid
   (formulaire rempli) ; puis le fichier pointé sur un port fermé.
2. **Par `npm test`** : la fixture rend 6, la première épreuve et sa date ; la projection donne
   « 6 examens à venir » ; un tableau sans ligne et un gabarit sans tableau ne rendent ni repère ni
   nombre ; l'attente d'ouverture reconnaît le planning et pas le `502` ; les lignes de la fixture
   sont chronologiques ; aucune sortie hors du contrat de widget.
3. **Au banc** (`ukit`, build `ukit-dev-2026-11-25-barre-et-fonctionnalites`, compte de l'ENT
   connecté) : la Scolarité, la rangée, son toucher, en sombre puis en clair ; « Actualiser » pour
   forcer la lecture ; le `[chrono]` du run.

*Joué le 2026-12-03.* Au poste : chemin froid en 11,7 s, formulaire rempli, `nombre` 6, détail
« date heure — intitulé » ; port fermé : `navigate: the source is unreachable`, échec réessayable.
`npm test` : 1 739 tests. Au banc : « 6 examens à venir », la première épreuve dessous et le compteur
6, dans les deux thèmes ; le run en 5,0 s, session CAS ouverte, formulaire sauté ; le toucher ouvre
le planning dans le navigateur intégré, déjà connecté. Captures hors du dépôt, effacées : elles
montraient des données réelles. La correction de la relecture (zéro ne descend plus) est venue après
le banc ; elle ne touche que le cas sans ligne, que la suite couvre, et le fichier corrigé a été
rejoué sur la vraie page au poste : 6, le même détail.

## Limites écrites

- **La page garde les épreuves passées : la rangée des versions 6.0 à 6.3 est éteinte depuis le 2026-12-11.** Relue ce
  jour-là au poste (moteur Python, compte de l'ENT), une fois des épreuves du compte passées : elles
  restent dans le tableau, le repère compte toujours toute la page et son détail nomme une épreuve
  passée. Le moteur n'a aucune notion de « maintenant » (ses filtres de date travaillent sur une date
  reçue). La ligne
  `bordeaux` a donc été reprise sur `main` (le retour arrière ci-dessus, sa première moitié), répétée en
  transaction annulée (seul `portail_widgets` change), appliquée et relue par l'API publique : la rangée
  des versions installées redevient une porte. Le Blueprint reste publié ; aucune ligne ne le nomme.
- **La 6.4 dépend de cette ligne.** Elle compte elle-même ce qui vient, mais sa liste arrive par le run
  du widget, que seule la ligne publiée déclenche ([`shared/examens`](../../src/shared/examens/index.ts)).
  Tant que la ligne ne nomme pas le widget, le build d'essai n'a ni rangée, ni écran rempli, ni épreuve
  dans le Planning. La ligne de `prochaine-version` le nomme toujours : la republier telle quelle à la
  sortie rallumerait le défaut chez les versions 6.0 à 6.3.
- **La correction, écrite le 2026-12-25, pas encore publiée** : la version 4, dont une étape `evaluate` marque
  dans la page les lignes finies, à l'heure du téléphone, et dont `nombre` et `detail` ne lisent que les
  autres ; les listes restent entières pour l'application. `evaluate` est le même fichier dans les moteurs
  0.5.5, 0.5.9 et 0.5.10, ceux des versions sorties. Jouée par la suite sur la page capturée, à sept instants, et
  dans WebKit ; pas sur la vraie page. Puis la ligne, de nouveau, selon la marche ci-dessus. Entre deux
  lectures (douze heures), une version 6.0 à 6.3 peut encore compter une épreuve finie dans l'intervalle.
- **Un autre compte sur le même téléphone peut voir le planning du précédent**, le temps que vive la
  session PHP d'Apogée : la déconnexion ferme le CAS, pas les sessions des services
  ([scolarite.md](../features/scolarite.md#le-pendant-obligatoire--la-déconnexion-ferme-la-session-distante)).
  La messagerie et Moodle ont la même limite ; elle touche ici une page qui porte un nom, un numéro et
  des épreuves ([registre](../defauts-fonctionnels.md)).
- **La page vide n'a pas été vue.** Le Blueprint n'en tire rien, ni zéro ni erreur : la rangée
  redevient une porte. Une rangée qui ne dit jamais « aucun examen » est le prix de cette prudence.
- **Aucune sonde ne surveille Apogée** : la panne du 2026-12-03 n'a été vue que par la sonde de ce lot.
  Une sonde sans identifiant prouverait que `?srv=RE02` rebondit sur le CAS ; à ajouter à
  `sondes/sondes.json` avec la prochaine passe des sondes.
- **L'IUT de Bordeaux n'a pas la rangée** : sa ligne publie la même porte `?srv=RE02`, mais rien n'a été
  sondé avec un compte de l'IUT, et la publication ne touche que la ligne `bordeaux`.
- **Le chemin froid sur l'appareil** (formulaire rempli dans la WebView cachée) n'a été joué qu'au poste :
  au banc, la session CAS était ouverte. C'est le chemin du widget Moodle, step pour step.
- **iOS n'est pas joué** : le fichier ne fait rien que les Blueprints de Bordeaux ne fassent déjà sur
  iPhone ; il se juge au passage de la 6.4.
