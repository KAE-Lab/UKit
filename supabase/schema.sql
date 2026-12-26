-- UKit — schema de la base de publication.
--
-- Ce fichier est la source de verite du schema : il s'applique depuis ici, jamais depuis l'interface
-- web, sinon rien n'est reproductible. Les politiques d'acces vivent dans policies.sql.
--
-- Principe directeur : la base porte de la **donnee**, jamais de la logique metier. Pas de fonction
-- qui calcule, pas de vue qui calcule : ce qui se calcule se calcule dans l'application, ou c'est
-- type, relu et verifie. Depuis le jalon 6.1-B elle porte aussi **deux gardes**, et rien d'autre —
-- qui a le droit d'ecrire, et la trace de ce qui a ete ecrit (fonctions.sql). Ce sont des politiques
-- d'acces exprimees en SQL, pas du calcul : aucune des deux ne decide de ce que l'application affiche.
--
-- Chaque table publiee a un **socle embarque** dans le binaire (un fichier JSON, un referentiel, une
-- valeur par defaut) : l'application doit fonctionner au premier lancement, hors ligne, sans avoir
-- jamais joint cette base.
--
-- Voir docs/backend.md et docs/phase-6/6-b-supabase.md.

-- =============================================================================
-- Contenu editorial
-- =============================================================================

-- Quelques tables vivent dans `private`, que l'API n'expose pas ; ses fonctions sont dans fonctions.sql.
create schema if not exists private;

-- Annonces de vie etudiante. Remplace ukit-data/annonces.json servi par jsDelivr.
-- La peremption est filtree ici (par la politique de lecture) **et** dans l'application : la
-- politique protege la donnee, le filtre applicatif protege l'affichage quand la donnee vient du
-- cache local.
create table if not exists public.annonces (
    id          uuid primary key default gen_random_uuid(),
    titre       text        not null,
    emetteur    text        not null,
    accroche    text,
    description text,
    image_url   text,
    -- Galerie de la fiche : un tableau JSON d'URLs du bucket media, affiche sous la description.
    images      jsonb,
    -- Le lieu de l'evenement : les deux presents, la fiche montre une carte « S'y rendre ».
    lat         double precision,
    lng         double precision,
    -- L'identite visuelle : un index de la palette de sections (0-3, 5 — le 4 duplique le 0 en
    -- sombre, et `annonces_couleur_check` le refuse depuis 7-C). Teinte la pastille d'emetteur et
    -- fixe le depart du cycle des sections de la fiche.
    couleur     integer,
    cta_texte   text,
    cta_lien    text,
    publiee_le  timestamptz not null default now(),
    expire_le   timestamptz,
    active      boolean     not null default true,
    creee_le    timestamptz not null default now()
);

-- Migration des bases existantes (le create ci-dessus ne retouche pas une table deja creee).
alter table public.annonces add column if not exists images jsonb;
alter table public.annonces add column if not exists lat double precision;
alter table public.annonces add column if not exists lng double precision;
alter table public.annonces add column if not exists couleur integer;

-- Le ciblage des annonces (jalon 6.1-B) : les memes colonnes que les messages de service, sans la
-- cle — une annonce se lit dans une liste, elle n'a pas de memoire « vu ». Une version anterieure de
-- l'application ignore ces colonnes et voit tout : acceptable, et fini des que le parc a migre.
-- Les contraintes passent par drop/add : `add constraint` n'a pas de `if not exists`.
alter table public.annonces add column if not exists audience text not null default 'tous';
alter table public.annonces drop constraint if exists annonces_audience_check;
alter table public.annonces add constraint annonces_audience_check
    check (audience in ('tous', 'testeurs'));
alter table public.annonces add column if not exists etablissements text[];
alter table public.annonces add column if not exists version_min text;
alter table public.annonces add column if not exists version_max text;
alter table public.annonces drop constraint if exists annonces_versions_check;
alter table public.annonces add constraint annonces_versions_check
    check ((version_min is null or version_min ~ '^\d+\.\d+\.\d+$')
       and (version_max is null or version_max ~ '^\d+\.\d+\.\d+$'));
-- La plateforme (jalon 6.1.x-D) : un defaut qui n'existe que sur Android, ou que sur iOS, merite un
-- contenu qui ne derange pas l'autre moitie du parc. null = les deux ; le `check` borne les valeurs
-- a celles que l'application connait, comme pour l'audience.
alter table public.annonces add column if not exists plateformes text[];
alter table public.annonces drop constraint if exists annonces_plateformes_check;
alter table public.annonces add constraint annonces_plateformes_check
    check (plateformes is null or plateformes <@ array['ios', 'android']::text[]);

create index if not exists annonces_publication_idx
    on public.annonces (active, expire_le desc);

-- La publication des annonces (jalon 7-C, migration 20260916222137_annonces_publication.sql) : le
-- type de carte, ses emplacements, son cadrage, son ordre, son cycle de vie, son placeholder et son
-- partenaire. Invisible pour l'application installee — BdeService nomme ses colonnes — ; la console
-- les expose en 7-F, l'application les rend en 6.3. `ajustement` vaut `contenir` sur les lignes
-- d'avant la migration (composees pour l'affiche entiere, jamais recadree) et `couvrir` depuis.
alter table public.annonces add column if not exists type text not null default 'evenement';
alter table public.annonces drop constraint if exists annonces_type_check;
alter table public.annonces add constraint annonces_type_check
    check (type in ('evenement', 'info', 'bon_plan', 'partenaire'));
alter table public.annonces add column if not exists emplacements text[] not null default '{annonces}';
alter table public.annonces drop constraint if exists annonces_emplacements_check;
alter table public.annonces add constraint annonces_emplacements_check
    check (emplacements <@ array['annonces', 'restaurants', 'bibliotheques', 'salles']::text[]);
alter table public.annonces add column if not exists ajustement text not null default 'couvrir';
alter table public.annonces drop constraint if exists annonces_ajustement_check;
alter table public.annonces add constraint annonces_ajustement_check
    check (ajustement in ('couvrir', 'contenir'));
-- Le point que le recadrage garde visible, en fractions de l'image : il s'applique comme
-- `object-position` en pourcentages, et n'est au centre que pour 50 % (7-F).
alter table public.annonces add column if not exists focale jsonb not null default '{"x": 0.5, "y": 0.3}'::jsonb;
alter table public.annonces add column if not exists priorite integer not null default 0;
alter table public.annonces add column if not exists epinglee boolean not null default false;
-- Les plages de mise en avant : [{"jours": [1, 2, 3], "de": "11:00", "a": "14:00"}], en heure de Paris.
alter table public.annonces add column if not exists creneaux jsonb;
-- Une annonce programmee est une annonce `publiee` dont `publiee_le` est a venir : la politique de
-- lecture (policies.sql) la cache jusqu'a son heure.
alter table public.annonces add column if not exists statut text not null default 'publiee';
alter table public.annonces drop constraint if exists annonces_statut_check;
alter table public.annonces add constraint annonces_statut_check
    check (statut in ('brouillon', 'publiee', 'archivee'));
-- Le placeholder, calcule au televersement par la console (7-E) ; jamais saisi.
alter table public.annonces add column if not exists blurhash text;
-- {"nom", "logo_url", "lien"}, pour les cartes de type partenaire ou bon plan.
alter table public.annonces add column if not exists partenaire jsonb;
alter table public.annonces drop constraint if exists annonces_couleur_check;
alter table public.annonces add constraint annonces_couleur_check
    check (couleur is null or couleur <> 4);

create index if not exists annonces_publication_v2_idx
    on public.annonces (statut, active, publiee_le desc);

-- « Tous les campus » s'ecrit `null`, et seulement ainsi (jalon 7-H, migration 20260925140000_roles.sql) :
-- l'application lit aussi un tableau vide, ou fait de chaines vides, comme « tous » (ciblage.ts), et une
-- inclusion SQL les prendrait pour une cible bornee — un redacteur borne publierait a tout le parc.
alter table public.annonces drop constraint if exists annonces_etablissements_check;
alter table public.annonces add constraint annonces_etablissements_check
    check (etablissements is null
           or (cardinality(etablissements) > 0
               and array_position(etablissements, null) is null
               and array_position(etablissements, '') is null));

-- Le verrou contre l'ecrasement (jalon 7-H, migration 20260925140001_verrou.sql) : la version de la
-- ligne, tenue par un declencheur (fonctions.sql). La console enregistre avec `where maj_le = <la valeur
-- lue>` ; une modification qui ne touche aucune ligne a ete devancee.
alter table public.annonces add column if not exists maj_le timestamptz not null default now();

-- Bandeau de service : maintenance, incident, information datee.
create table if not exists public.service_messages (
    id         uuid primary key default gen_random_uuid(),
    niveau     text        not null check (niveau in ('info', 'avertissement', 'incident')),
    titre      text        not null,
    corps      text,
    actif      boolean     not null default true,
    publie_le  timestamptz not null default now(),
    expire_le  timestamptz
);

-- Le ciblage des messages (jalon 6.1-B), ajoute a une table creee vide au 6-B et lue par personne
-- jusque-la. Meme regle que le catalogue, « ajouter avant de retirer » : une version de l'application
-- qui ne connait pas ces colonnes continue de lire les messages, et les voit tous.
--
--   cle             la memoire « vu » de l'appareil. Une cle stable plutot que l'id : republier un
--                   message corrige sous la meme cle ne le refait pas apparaitre, un message
--                   different sous une autre cle reapparait. Le defaut est un UUID, pour qu'une ligne
--                   ecrite depuis le Studio en ait une ; la console propose un slug lisible par-dessus.
--   audience        `tous`, ou `testeurs` : les appareils dont l'identifiant d'installation est dans
--                   la table testeurs. C'est ce qui permet d'essayer un message sur son telephone
--                   avant de l'envoyer a tout le monde.
--   etablissements  les codes du catalogue qui voient le message ; null = tous. Un tableau plutot
--                   qu'une table de jointure : trois etablissements, et une ligne se lit entiere.
--   version_min     la fenetre de versions de l'application, bornes incluses, en `X.Y.Z` strict :
--   version_max     le `check` garantit la forme a la source, ce qui rend le comparateur applicatif
--                   trivial. null = pas de borne. « Mets a jour » est un message a `version_max`.
--   plateformes     `ios` et/ou `android` (6.1.x-D) ; null = les deux. Un defaut qui n'existe que sur
--                   une plateforme se dit a elle seule. Une valeur que l'application ne connait pas
--                   cache, comme une audience inconnue.
alter table public.service_messages add column if not exists cle text default gen_random_uuid()::text;
update public.service_messages set cle = id::text where cle is null;
alter table public.service_messages alter column cle set not null;
create unique index if not exists service_messages_cle_idx on public.service_messages (cle);

alter table public.service_messages add column if not exists audience text not null default 'tous';
alter table public.service_messages drop constraint if exists service_messages_audience_check;
alter table public.service_messages add constraint service_messages_audience_check
    check (audience in ('tous', 'testeurs'));
alter table public.service_messages add column if not exists etablissements text[];
alter table public.service_messages add column if not exists version_min text;
alter table public.service_messages add column if not exists version_max text;
alter table public.service_messages drop constraint if exists service_messages_versions_check;
alter table public.service_messages add constraint service_messages_versions_check
    check ((version_min is null or version_min ~ '^\d+\.\d+\.\d+$')
       and (version_max is null or version_max ~ '^\d+\.\d+\.\d+$'));
alter table public.service_messages add column if not exists plateformes text[];
alter table public.service_messages drop constraint if exists service_messages_plateformes_check;
alter table public.service_messages add constraint service_messages_plateformes_check
    check (plateformes is null or plateformes <@ array['ios', 'android']::text[]);
-- La notification push (jalon 6.1.x-E) : posee par la fonction `notifier` quand un editeur l'a
-- demandee depuis la console. `notifie_le` = envoye une fois, jamais deux ; `notifies` = le nombre
-- d'appareils vises a ce moment-la, une trace, pas une preuve de reception.
alter table public.service_messages add column if not exists notifie_le timestamptz;
alter table public.service_messages add column if not exists notifies integer;

-- Les deux regles du jalon 7-H, comme pour les annonces : « tous les campus » s'ecrit `null`, et la
-- version de la ligne tient le verrou contre l'ecrasement — `notifier` la change aussi, en posant
-- `notifie_le`.
alter table public.service_messages drop constraint if exists service_messages_etablissements_check;
alter table public.service_messages add constraint service_messages_etablissements_check
    check (etablissements is null
           or (cardinality(etablissements) > 0
               and array_position(etablissements, null) is null
               and array_position(etablissements, '') is null));
alter table public.service_messages add column if not exists maj_le timestamptz not null default now();

-- =============================================================================
-- Jetons push (jalon 6.1.x-E)
-- =============================================================================
--
-- La seule table que l'application ecrit, et la premiere : un jeton push par appareil, avec ce
-- qu'il faut pour cibler AVANT d'envoyer — le campus, la version, la plateforme, le statut de
-- testeur (auto-declare). Pseudonyme : le jeton n'est pas un identifiant de personne, et il
-- s'efface quand l'utilisateur coupe l'interrupteur. Aucune autre colonne, par decision : la base
-- n'apprend que ce qui sert au ciblage (PRIVACY.md, point 4 quater).
--
-- L'application n'ecrit pas la table : elle appelle deux fonctions (fonctions.sql), la porte etroite.
-- Les `check` bornent la forme et la longueur ; les fonctions, le campus et le nombre de lignes neuves par jour.
create table if not exists public.jetons_push (
    jeton         text        primary key check (jeton ~ '^ExponentPushToken\[[A-Za-z0-9_-]+\]$'),
    plateforme    text        not null check (plateforme in ('ios', 'android')),
    etablissement text        not null,
    version       text        not null check (version ~ '^\d+\.\d+\.\d+$'),
    testeur       boolean     not null default false,
    maj_le        timestamptz not null default now()
);
alter table public.jetons_push drop constraint if exists jetons_push_tailles_check;
alter table public.jetons_push add constraint jetons_push_tailles_check
    check (char_length(jeton) <= 128 and char_length(etablissement) <= 32 and char_length(version) <= 20);

-- Le mot du haut de l'onglet Scolarite, quand une regle publiee doit passer devant le socle.
--
-- L'application embarque ses propres salutations — bonjour, bonsoir, bon week-end, joyeux
-- anniversaire — et elles suffisent. Cette table sert a poser un mot **pour tout le monde** sans
-- release : la rentree, une periode d'examens, un jour particulier.
--
-- `condition` porte un vocabulaire **ferme**, et toutes les conditions declarees s'appliquent (un ET).
-- Une condition vide vaut toujours.
--   {"heures": {"de": 22, "a": 5},        -- 0-23, fin exclue ; `de > a` passe minuit
--    "jours":  [0, 6],                    -- 0 = dimanche
--    "plage":  {"du": "12-20", "au": "01-05"},  -- MM-JJ ; `du > au` passe l'an
--    "anniversaire": true}
--
-- `messages` porte une entree par langue — ces textes ne sont pas dans le binaire, donc ils ne
-- passent pas par le traducteur ; le francais sert de repli.
--   {"fr": "Bonne rentree", "en": "Welcome back"}
--
-- **Les garder COURTS.** La salutation tient sur une seule ligne, prenom et date compris, et ce qui
-- depasse est tronque. C'est voulu : c'est un detail sous le titre, pas un bandeau — un message qui
-- pousserait la grille vers le bas ferait exactement ce que cette ligne existe pour eviter.
--
-- `priorite` tranche entre plusieurs regles applicables. Le socle embarque va de 0 a 90, espace de
-- dix pour qu'une regle publiee puisse se glisser entre deux sans release. **A egalite, le publie
-- gagne** : il est assemble apres, et quelqu'un a voulu l'ecrire.
create table if not exists public.salutations (
    id        text primary key,
    priorite  integer     not null default 0,
    condition jsonb       not null default '{}'::jsonb,
    messages  jsonb       not null,
    actif     boolean     not null default true,
    creee_le  timestamptz not null default now()
);

-- =============================================================================
-- Referentiels
-- =============================================================================

-- Referentiel des lieux. Surcouche de assets/locations.json, qui reste le socle hors ligne.
-- `horaires` est volontairement libre : la forme est celle du fichier embarque, et la figer en
-- colonnes obligerait a migrer la base chaque fois qu'un batiment a un cas particulier.
create table if not exists public.batiments (
    code        text primary key,
    nom         text        not null,
    campus      text,
    latitude    double precision,
    longitude   double precision,
    acces_libre boolean     not null default false,
    horaires    jsonb,
    image_url   text,
    maj_le      timestamptz not null default now()
);

-- Catalogue des universites et de leurs portails.
-- Un champ nul est un cas **normal**, pas un trou a combler : une fac sans messagerie extractible
-- existe (Bordeaux INP, dont le webmail passe par SAML et non par le CAS), une fac sans serveur
-- d'emploi du temps interrogeable aussi. Prevoir l'absence des le premier jour coute moins cher que
-- de la decouvrir au second etablissement.
--
-- Ce qui varie d'un etablissement a l'autre vit **ici ou dans un Blueprint**, jamais dans une
-- condition applicative : `if (etablissement === 'bordeaux')` est le defaut que ce jalon existe pour
-- ne pas ecrire. Voir docs/phase-6/6-g-etablissements.md.
create table if not exists public.etablissements (
    code               text primary key,
    nom                text        not null,
    -- Le nom **court**, pour les endroits ou la place manque : une ligne de reglage, une pastille.
    -- `null` : il n'y en a pas, et le nom complet fait l'affaire. Deux noms plutot qu'un raccourci
    -- partout, parce que « College ST » ne veut rien dire a qui choisit sa fac pour la premiere fois.
    nom_court          text,
    ville              text,
    logo_url           text,
    actif              boolean     not null default true,
    -- Les noms des Blueprints a jouer. Ils vivent sous le prefixe reserve `ukit.portail.`, seul
    -- prefixe qu'un manifeste distant a le droit d'etendre (voir docs/phase-6/6-g-etablissements.md).
    portail_dossier    text,
    portail_messagerie text,
    -- Les Blueprints qui remplissent les **widgets** de l'onglet Scolarite, par point de service :
    --   {"messagerie": {"blueprint": "ukit.portail.<code>.messagerie", "peremption_min": 20},
    --    "moodle":     {"blueprint": "ukit.portail.<code>.moodle",     "peremption_min": 360}}
    -- `peremption_min` est publiable plutot que compilee parce que c'est un compromis entre fraicheur
    -- et runs de moteur, et que le bon reglage se mesure sur des appareils reels ; `null` ou absente
    -- garde celle qu'embarque l'application.
    --
    -- Un point **absent** n'est pas une panne : c'est un widget dont la source n'existe pas encore
    -- ici. Sa rangee reste affichee et ouvre sa porte. C'est ce qui rend vraie la promesse « un widget
    -- de plus = un Blueprint publie + une ligne ici », sans release.
    --
    -- `portail_messagerie` reste **lue en repli** par l'application (catalogue.ts, `widgetPublie`) :
    -- un appareil mis a jour avant que cette colonne ne soit remplie garde son compteur.
    portail_widgets    jsonb       not null default '{}'::jsonb,
    -- Le Blueprint qui rapporte le CERTIFICAT DE SCOLARITE, quand l'etablissement sert ses pieces a
    -- une adresse rejouable. `null` est le cas general et ne signale rien : la plupart des portails
    -- regenerent l'adresse d'un PDF a chaque affichage — consultable, donc, mais pas rapportable
    -- (Bordeaux INP, sonde du 2026-08-25). Le certificat n'est alors simplement pas range d'avance.
    --
    -- Une colonne nommee et non une entree de `portail_widgets`, parce que ce n'en est pas un : un
    -- widget rend un compteur qu'une rangee affiche, celui-ci rend un fichier qu'on ecrit sur
    -- l'appareil.
    portail_documents  text,
    -- Ce qui fait varier les Blueprints d'emploi du temps d'un etablissement a l'autre. `null` veut
    -- dire « cet etablissement ne publie pas son emploi du temps ici », ce que l'ecran **dit** au
    -- lieu d'echouer. `celcat_res_types` projette les roles sur les codes de la source
    -- ({"groupes": "103", "salles": "102"}) : ils sont conventionnels, pas garantis.
    celcat_domaine     text,
    celcat_res_types   jsonb,
    -- L'emploi du temps par export iCalendar, pour les universites qui ne sont pas sur un Celcat
    -- ouvert — c'est-a-dire presque toutes (jalon 6-I). Le catalogue dit **ce qui existe** : les deux
    -- Blueprints a jouer, les parametres propres a l'annee, et le referentiel des groupes. Le
    -- *quoi faire* reste dans le Blueprint.
    --   {"blueprint": "ukit.portail.<code>.edt",
    --    "blueprint_annee": "ukit.portail.<code>.edt.annee",
    --    "params": {"projet": "1"},
    --    "groupes": [{"nom": "…", "ressource": "…"}, …]}
    -- `null` : cet etablissement n'a pas d'export iCalendar. Un etablissement dont `celcat_domaine`
    -- **et** `edt` sont nuls n'a pas d'emploi du temps du tout, ce que l'onglet Planning dit au lieu
    -- d'echouer.
    edt                jsonb,
    -- Comment lire un code de batiment dans un libelle de salle, chez cet etablissement.
    --   {"separateurs": [" | ", "/"], "motif": "([A-Z][0-9]+)", "depuis": 2}
    -- Le premier separateur **enumere**, les suivants **tronquent** ; `motif` capture le code en
    -- premier groupe ; `depuis` est le rang de la premiere ligne de description ou chercher une
    -- salle. Une colonne nulle vaut le comportement historique de Celcat, ce qui rend la migration
    -- invisible. C'etait du code bordelais jusqu'au jalon 6-I (src/shared/locations/salles.ts).
    salles             jsonb,
    -- Le serveur d'inventaire des salles libres, quand ce n'est **pas** celui de l'etablissement :
    --   {"domaine": "https://celcat.u-bordeaux.fr/calendar", "res_type": "102"}
    -- `null` : celui de l'etablissement fait l'affaire. Une valeur veut dire qu'il **emprunte**
    -- l'inventaire d'un autre serveur, parce que ses etudiants sont physiquement sur le meme campus.
    -- L'emprunt ne concerne que les salles : l'emploi du temps garde sa propre source.
    salles_libres      jsonb,
    -- Les points de balayage des bibliotheques : [{"lat": …, "lng": …}, …]. Ce sont des decisions
    -- produit — quelles villes on couvre — et non une propriete de la source, donc de la donnee de
    -- catalogue. Ils etaient une liste en dur jusqu'au jalon 6-G, c'est-a-dire exactement le genre de
    -- constante qui devient fausse au second etablissement.
    bibliotheques_points jsonb,
    -- Les adresses des services ouverts dans le navigateur integre ({"ent": …, "email": …, "cas": …,
    -- "apogee": …}). Ce ne sont pas des sources — l'utilisateur pilote ces pages — mais elles sont
    -- propres a l'etablissement, et les laisser en dur enverrait un etudiant d'une fac chez une autre.
    services           jsonb,
    -- Les intitules propres a l'etablissement (« numero etudiant », « INE », …). Les libelles
    -- d'ecran, eux, restent traduits par Translator : confondre les deux ramenerait des chaines en dur.
    libelles           jsonb,
    -- La region CROUS, telle que Croustillant la numerote. Elle etait une `vars` du Blueprint jusqu'au
    -- jalon 6-J, avec un commentaire qui l'assumait — « l'application vise une seule region ». C'est
    -- vrai, et le perimetre du produit reste le secteur bordelais (voir le README) ; c'est aussi
    -- exactement la forme que prend une constante bordelaise avant de devenir fausse, et le jalon 6-G
    -- en a corrige onze du meme genre. `null` fait **disparaitre** la section des restaurants, comme
    -- une colonne `salles_libres` absente fait disparaitre celle des salles libres.
    crous_region       text,
    ordre              integer     not null default 0
);

-- Trois colonnes pour les campus a venir (jalon 7-C, migration
-- 20260916222139_etablissements_credits_campus_alias.sql) : `credits` ([{"nom", "role", "lien"}]),
-- `campus` (le libelle qui regroupe, et qui remplace depuis la 6.3 les « Talence » ecrits en dur) et
-- `alias` (les mots des etudiants, pour la recherche). La base et etablissements.sql les portent
-- depuis la 6.2.2, l'application les lit depuis la 6.3 (jalon 7-I) : la regle des trois gestes, scindee
-- en deux temps, est complete — voir docs/backend.md.
alter table public.etablissements add column if not exists credits jsonb;
alter table public.etablissements add column if not exists campus text;
alter table public.etablissements add column if not exists alias text[] not null default '{}';

-- Les trois colonnes du jalon 6-G, pour une base deja creee au 6-B. « Ajouter avant de retirer,
-- toujours » : le parc installe ne se vide pas d'un coup (supabase/README.md).
alter table public.etablissements add column if not exists celcat_res_types     jsonb;
alter table public.etablissements add column if not exists bibliotheques_points jsonb;
alter table public.etablissements add column if not exists services             jsonb;

-- Les deux colonnes du jalon 6-I. Meme regle : elles s'ajoutent a une base existante, et une version
-- de l'application qui ne les connait pas continue de tourner — elle ne les lit simplement pas.
alter table public.etablissements add column if not exists edt           jsonb;
alter table public.etablissements add column if not exists salles        jsonb;
alter table public.etablissements add column if not exists salles_libres jsonb;

-- La colonne du jalon 6-J. Meme regle encore : « ajouter avant de retirer, toujours ». Une version de
-- l'application qui ne la connait pas continue de tourner — son Blueprint garde son entree par
-- defaut, celle du secteur bordelais.
alter table public.etablissements add column if not exists crous_region  text;

-- La colonne des widgets (session du 2026-08-28). Meme regle, et elle porte ici un `default` non nul :
-- une version de l'application qui la lit sur une ligne ecrite avant elle doit trouver une table
-- vide, pas un nul — et une table vide veut dire « aucun widget rempli ici », ce qui est la verite.
-- L'application replie en outre la messagerie sur `portail_messagerie`, de sorte qu'un appareil mis a
-- jour avant cette colonne garde son compteur (catalogue.ts, `widgetPublie`).
alter table public.etablissements
    add column if not exists portail_widgets jsonb not null default '{}'::jsonb;

-- La colonne des documents (2026-08-29). Meme regle, et elle reste NULLABLE la ou celle des widgets
-- porte un default : « pas de source de documents ici » est le cas ordinaire et se dit par un nul,
-- alors qu'une table de widgets vide se dit par une table vide.
alter table public.etablissements add column if not exists portail_documents text;

-- Surcouche des visuels de contenu. Elle repond a une question qu'aucune des tables
-- precedentes ne couvre : que fait-on quand une **source tierce** publie une photo fausse, ou n'en
-- publie pas ? Jusqu'ici, rien — l'image venait du fournisseur et il fallait une release pour la
-- changer, ce qui revient a ne jamais la changer.
--
-- Trois particularites, et aucune n'est un detail :
--
--   1. **Aucun socle embarque, et c'est la decision.** Le socle d'un visuel, c'est l'image que la
--      source publie deja. Une table absente, vide ou injoignable laisse donc l'application dans
--      l'etat exact qui est le sien aujourd'hui — ce que la promesse « l'application fonctionne sans
--      jamais joindre la base » exige, et ce qui rend cette table entierement retirable.
--   2. **`image_url` porte trois etats, pas deux.** Une ligne absente (ou une valeur nulle) veut dire
--      « je ne corrige rien » ; une URL remplace le visuel de la source ; la **chaine vide** dit « la
--      photo de la source est fausse, n'en montre aucune » et fait tomber l'ecran sur son visuel de
--      repli embarque. Aplatir le vide et le nul ferait perdre le seul moyen de retirer une image.
--   3. La cle est **celle du contenu chez sa source** — le code Croustillant d'un restaurant, l'id
--      Affluences d'une bibliotheque, le code d'un batiment, l'`id` d'une annonce. Elle n'est donc
--      unique qu'a l'interieur d'un domaine, d'ou la cle primaire composee.
--
-- Le `check` sur `domaine` existe pour attraper la seule faute de publication qui serait autrement
-- **parfaitement silencieuse** : une faute de frappe donnerait une ligne valide, un visuel inchange,
-- et aucune facon de savoir pourquoi. L'ajouter d'un domaine se fait par migration, et l'application
-- installee qui ne le connait pas ignore simplement ses lignes.
create table if not exists public.visuels (
    domaine   text        not null check (domaine in ('crous', 'bibliotheque', 'batiment', 'annonce')),
    cle       text        not null,
    image_url text,
    maj_le    timestamptz not null default now(),
    primary key (domaine, cle)
);

-- =============================================================================
-- Pilotage (jalon 6.1-B)
-- =============================================================================

-- Les appareils qui voient l'audience `testeurs`.
--
-- L'identifiant est celui que l'application genere a sa premiere ouverture et garde dans son
-- trousseau ; il ne sert qu'a ca. **L'appareil ne l'envoie jamais** : il lit la colonne `id` de cette
-- table et compare chez lui — policies.sql n'expose que cette colonne a `anon`, les noms restent
-- prives. Aucun secret dans le binaire, aucun build particulier, et revoquer un testeur est une
-- ligne supprimee.
--
-- `uuid` et non `text` : la console colle un identifiant lu sur un ecran, et le type refuse une
-- coquille la ou du texte l'aurait acceptee en silence. Depuis 6.2.x l'identifiant est **derive** —
-- l'empreinte SHA-256 d'une graine d'appareil, mise en forme d'UUID v8 — et non plus tire au hasard ;
-- la colonne n'a pas change, un UUID v8 en est un (shared/testeur/derivation.ts).
create table if not exists public.testeurs (
    id       uuid        primary key,
    nom      text        not null,
    cree_le  timestamptz not null default now()
);

-- L'etat des sources tierces, mesure chaque matin par les sondes (sondes/, en integration continue).
--
-- Une ligne par source, **remplacee** a chaque mesure : cette table dit ou en est chaque source, pas
-- son histoire — l'historique est dans les issues GitHub que le changement d'etat ouvre et ferme.
-- `change_le` ne bouge que quand `etat` change : c'est le « depuis quand » de la page Sources.
-- `detail` est libre : l'etape qui a echoue, son code, le message du moteur, la duree.
create table if not exists public.sondes (
    source     text        primary key,
    etat       text        not null check (etat in ('ok', 'panne')),
    detail     jsonb,
    mesure_le  timestamptz not null,
    change_le  timestamptz not null
);

-- La trace de tout ce qui s'ecrit dans les tables publiables : avant, apres, qui, quand.
--
-- Ecrite par un declencheur (fonctions.sql), jamais par un client : ni la console, ni un script, ni
-- le Studio ne peuvent la contourner ni la forger. C'est le fichier a remettre quand quelque chose a
-- mal tourne ; la console l'exporte en JSON.
--
-- `par` est l'e-mail de l'editeur authentifie, ou le role du jeton (`service_role` pour un script),
-- ou l'utilisateur SQL (`postgres` pour psql). `ligne_id` est la cle primaire de la ligne, ses
-- colonnes jointes par `/` quand elle est composee (visuels).
--
-- Elle grossit. Une purge apres un an suffit ; elle est ecrite dans supabase/README.md et n'est pas
-- automatisee : ce qui s'efface tout seul ne se relit pas.
create table if not exists public.journal (
    id          bigserial   primary key,
    table_name  text        not null,
    operation   text        not null,
    ligne_id    text,
    avant       jsonb,
    apres       jsonb,
    par         text,
    quand       timestamptz not null default now()
);

create index if not exists journal_quand_idx on public.journal (quand desc);
create index if not exists journal_ligne_idx on public.journal (table_name, ligne_id);

-- L'equipe de la console : qui peut quoi, et ou.
--
-- L'authentification est celle de Supabase (e-mail et mot de passe) ; cette table dit qui, parmi les
-- comptes authentifies, a un role. Un compte sans ligne ici peut se connecter et ne peut rien lire ni
-- ecrire — les politiques le refusent (policies.sql). Les inscriptions libres sont desactivees dans les
-- reglages du projet : un compte se cree sur invitation d'un admin, depuis la page Equipe de la console
-- (fonction `editeurs`), et tools/console/editeur.mjs reste pour reparer un compte admin depuis le poste.
create table if not exists public.editeurs (
    email      text        primary key,
    ajoute_le  timestamptz not null default now()
);

-- Les roles (donnee posee au jalon 7-C, migration 20260916222138_editeurs_roles.sql ; lue par les
-- politiques depuis 7-H) :
--   admin      tout ce que la console permet, l'equipe comprise
--   redacteur  les annonces des campus de sa borne ; il lit le reste
--   lecteur    lit, et n'ecrit rien
-- `etablissements` est la borne d'un redacteur : nulle, il publie partout ; sinon, seulement les
-- annonces dont tous les campus sont les siens (private.peut_publier). Elle n'existe que pour un
-- redacteur et n'est jamais vide (7-H).
alter table public.editeurs add column if not exists role text not null default 'admin';
alter table public.editeurs drop constraint if exists editeurs_role_check;
alter table public.editeurs add constraint editeurs_role_check
    check (role in ('admin', 'redacteur', 'lecteur'));
alter table public.editeurs add column if not exists etablissements text[];
alter table public.editeurs drop constraint if exists editeurs_borne_check;
alter table public.editeurs add constraint editeurs_borne_check
    check (etablissements is null or (role = 'redacteur' and cardinality(etablissements) > 0));
-- Le dernier mot de passe provisoire donne par la console (7-H) : ecrit avec la session de l'admin qui
-- l'a donne, pour que le journal trace un geste qui, sans lui, ne toucherait que l'authentification. Un
-- fait date, pas un etat : la base ne sait pas quand le mot de passe est change.
alter table public.editeurs add column if not exists provisoire_le timestamptz;

-- =============================================================================
-- La mesure (jalon 7-D, migration 20260921233000_mesures.sql)
-- =============================================================================
--
-- Des compteurs anonymes : la seconde ecriture de l'application vers la base, apres le jeton push.
-- Ce qui arrive est un nombre par evenement, cle courte, jour — ou heure —, campus, version,
-- plateforme et statut de testeur. Aucun identifiant, aucun contenu saisi, aucun horodatage plus fin
-- que l'heure : la base apprend combien, jamais qui (docs/mesure.md, PRIVACY.md point 4 quinquies).
--
-- L'application n'ecrit pas la table : elle appelle `compter` (fonctions.sql), qui agrege par
-- `on conflict` et rejette ce qui sort du vocabulaire ou des bornes. `anon` n'a aucun privilege ;
-- les editeurs lisent (policies.sql). Pas de declencheur `journal` : il trace ce que l'equipe publie,
-- pas ce que le parc compte. La purge a treize mois est ecrite dans supabase/README.md.

-- Le vocabulaire ferme. La cle etrangere de `mesures` en fait la liste de ce que la base accepte ;
-- src/shared/mesure/vocabulaire.ts porte la meme liste cote appareil, et migration.test.ts verifie
-- que les deux s'accordent — l'insertion ci-dessous est celle des migrations, un tuple par ligne.
create table if not exists public.evenements_connus (
    evenement   text primary key,
    description text
);

create table if not exists public.mesures (
    jour       date        not null,
    -- -1 : le jour entier ; 0 a 23 : l'heure locale de l'appareil, pour les seuls evenements qui la portent.
    heure      smallint    not null default -1 check (heure between -1 and 23),
    evenement  text        not null references public.evenements_connus (evenement),
    cle        text        not null default '' check (char_length(cle) <= 64),
    campus     text        not null default '' check (char_length(campus) <= 32),
    version    text        not null check (version ~ '^\d+\.\d+\.\d+$'),
    plateforme text        not null check (plateforme in ('ios', 'android')),
    -- Auto-declare par l'appareil, comme pour le jeton : de quoi retirer le bruit de l'equipe.
    testeur    boolean     not null default false,
    n          integer     not null default 0 check (n >= 0),
    maj_le     timestamptz not null default now(),
    primary key (jour, heure, evenement, cle, campus, version, plateforme, testeur)
);
alter table public.mesures drop constraint if exists mesures_version_taille_check;
alter table public.mesures add constraint mesures_version_taille_check check (char_length(version) <= 20);

insert into public.evenements_connus (evenement, description) values
    ('session',               'une ouverture, ou un vrai retour au premier plan'),
    ('onglet.vu',             'l onglet affiche : planning, campus, scolarite, reglages'),
    ('annonce.impression',    'la carte d une annonce visible a moitie pendant une seconde, une fois par session'),
    ('annonce.ouverture',     'la fiche d une annonce ouverte'),
    ('annonce.action',        'le bouton d action d une annonce touche'),
    ('resto.ouverture',       'la fiche d un restaurant ouverte, par code Croustillant'),
    ('bu.ouverture',          'la fiche d une bibliotheque ouverte, par identifiant Affluences'),
    ('salles.ouverture',      'la fiche des salles libres d un batiment ouverte, par code'),
    ('planning.jour',         'la vue jour du Planning affichee'),
    ('planning.semaine',      'la vue semaine du Planning affichee'),
    ('scolarite.connexion',   'une connexion universitaire aboutie (ok) ou refusee (echec)'),
    ('source.echec',          'une source qui n a pas repondu, par hote et famille d echec'),
    ('reglage.theme',         'le theme, compte une fois par session : light, dark'),
    ('reglage.langue',        'la langue, une fois par session : fr, en, es'),
    ('reglage.synchro',       'la synchronisation du calendrier, une fois par session : on, off'),
    ('reglage.notifications', 'les deux interrupteurs de notification, une fois par session : rappels:on|off, messages:on|off')
on conflict (evenement) do update set description = excluded.description;

-- =============================================================================
-- Retours (jalon 6.1.x-C)
-- =============================================================================

-- Ce que les utilisateurs ecrivent dans le formulaire (`services.adaptation` du catalogue), importe
-- depuis la feuille de reponses par l'integration continue toutes les 72 heures (tools/retours/,
-- .github/workflows/retours.yml), et reclasse depuis la console.
--
-- La cle primaire EST l'identifiant stable de la reponse : une empreinte de l'instant de reception
-- en UTC et des cellules non vides, calculee par l'importeur. Le formulaire se relit en entier a
-- chaque passage et l'ecriture se fait en `on conflict do nothing` : le dedoublonnage est une
-- propriete du schema, pas une heuristique de script, et une reponse deja rangee garde l'etat que
-- le proprietaire du produit lui a donne. Le corollaire est ecrit : retoucher une cellule dans la
-- feuille recree la ligne — on ne retouche pas la feuille, on reclasse ici.
--
-- Les colonnes normalisees servent a lire et a trier ; `reponses` porte la reponse entiere,
-- question par question, nettoyee — adresses et numeros masques dans les textes libres. Le contact,
-- lui, n'est jamais masque — il est fait pour ca, et facultatif (PRIVACY.md) — et depuis 7-H il ne vit
-- que dans sa colonne : `reponses` ne porte plus la question qui le demande, et seul un admin le lit,
-- par public.contact_du_retour() (policies.sql). Aucune lecture publique : ce sont des textes libres
-- d'utilisateurs, et un contact quand il a ete laisse.
--
-- `nature` est devinee a l'import depuis la case cochee ; `etat` et `note` sont ce que le
-- proprietaire du produit en fait. Ces trois colonnes sont les seules que la console ecrit, par un
-- privilege de colonne (policies.sql) : la reponse elle-meme reste ce qui a ete dit. Les valeurs sont
-- en ASCII et bornees par un `check`, comme partout — une faute de saisie serait sinon une ligne
-- parfaitement valide que rien ne signalerait.
create table if not exists public.retours (
    id          text        primary key check (id ~ '^[0-9a-f]{64}$'),
    recu_le     timestamptz not null,
    nature      text        not null default 'autre'
                            check (nature in ('bug', 'fonctionnalite', 'campus', 'autre')),
    campus      text,
    section     text,
    appareil    text,
    systeme     text,
    version_app text,
    -- L'assemblage lisible des champs libres de la branche cochee ; vide quand rien n'a ete ecrit.
    texte       text        not null,
    contact     text,
    volontaire  boolean     not null default false,
    reponses    jsonb       not null,
    etat        text        not null default 'nouveau'
                            check (etat in ('nouveau', 'en_attente', 'traite', 'refuse')),
    note        text,
    importe_le  timestamptz not null default now()
);

create index if not exists retours_lecture_idx on public.retours (etat, recu_le desc);

-- =============================================================================
-- Livraison
-- =============================================================================

-- L'index de livraison des Blueprints : la surface d'edition dont manifest.json est la projection.
-- Le manifeste est un **artefact genere**, jamais un fichier qu'on edite — une empreinte ecrite a la
-- main est perimee des la premiere correction, et un manifeste dont l'empreinte ment est exactement
-- ce que l'appareil rejette.
create table if not exists public.blueprints (
    nom        text primary key,
    version    text        not null,
    chemin     text        not null,
    sha256     text        not null check (sha256 ~ '^[0-9a-f]{64}$'),
    min_engine text,
    desactive  boolean     not null default false,
    publie_le  timestamptz not null default now()
);

-- Version courante et minimale par plateforme. Remplace la lecture du fichier VERSION sur GitHub raw.
create table if not exists public.app_release (
    plateforme       text primary key check (plateforme in ('ios', 'android')),
    version_courante text        not null,
    version_minimale text        not null,
    lien_store       text        not null,
    message          text,
    maj_le           timestamptz not null default now()
);

-- =============================================================================
-- Buckets
-- =============================================================================
--
--   blueprints  les fichiers d'instructions et manifest.json  — lecture publique
--   media       visuels publies : annonces, batiments, contenus  — lecture publique
--
-- Crees ici plutot que depuis la console : la regle de ce fichier vaut aussi pour eux, et un bucket
-- cree a la main est un bucket qu'on ne saura pas recreer. `public` autorise la lecture par URL
-- directe ; l'ecriture reste gouvernee par les politiques de policies.sql.
insert into storage.buckets (id, name, public)
values ('blueprints', 'blueprints', true),
       ('media',      'media',      true)
on conflict (id) do update set public = excluded.public;

-- =============================================================================
-- La communaute (phase 8, lot 1 ; migration 20261125020000_communaute.sql)
-- =============================================================================
--
-- Ce que les etudiants ecrivent depuis l'application, par la seule fonction `communaute` : le
-- vocabulaire, les appareils, les signalements, les votes, les empreintes d'adresse. La configuration
-- (dans `private`), la purge horaire et les trois portes d'ecriture (dans `public`, reservees au
-- service_role) sont dans fonctions.sql, les politiques dans policies.sql
-- (docs/phase-8/1-base-communautaire.md).

-- -----------------------------------------------------------------------------
-- Le vocabulaire
-- -----------------------------------------------------------------------------
--
-- Un sujet est un type de contribution que l'application propose, jamais un texte libre. Les lots qui
-- suivent y ajoutent leurs lignes par migration — les signalements des restaurants, des bibliotheques
-- et des batiments, les sondages, la boite a idees —, sans toucher au reste. `domaine` dit ce que
-- designe la `cible` d'une contribution (un restaurant par son code Croustillant, un batiment par
-- `<etablissement>/<code>`, une annonce par son id) ; `famille` dit combien de temps un signalement
-- vaut (jour : jusqu'au soir ; date : jusqu'a sa `fin` ; correction : jusqu'a la console ou au plafond
-- de duree ; direct : quelques minutes) ; un vote n'en a pas. Une valeur est prise dans `valeurs`, ou,
-- pour un choix dans une liste que l'application lit ailleurs (un plat du menu du jour), conforme a
-- `forme`. Un sujet retire passe `actif = false` : sa ligne reste tant que des signalements la citent.
create table if not exists public.sujets (
    sujet       text    primary key check (sujet ~ '^[a-z]+(\.[a-z_]+)+$' and char_length(sujet) <= 48),
    nature      text    not null check (nature in ('signalement', 'vote')),
    domaine     text    not null check (domaine ~ '^[a-z_]{1,24}$'),
    famille     text    check (famille in ('jour', 'date', 'correction', 'direct')),
    valeurs     text[]  check (cardinality(valeurs) between 1 and 32),
    forme       text    check (char_length(forme) <= 200),
    description text,
    actif       boolean not null default true,
    check ((nature = 'vote') = (famille is null)),
    check ((valeurs is null) <> (forme is null))
);

-- -----------------------------------------------------------------------------
-- Les appareils
-- -----------------------------------------------------------------------------
--
-- La cle serveur d'un appareil, jamais son identifiant d'installation (PRIVACY.md, 4 ter) : sur iOS,
-- l'identifiant de la cle App Attest (l'empreinte SHA-256 de sa cle publique, `nature = app_attest`) ;
-- ailleurs — Android, et un iPhone sans App Attest —, l'empreinte SHA-256 d'un secret tire sur
-- l'appareil et envoye avec chaque contribution (`nature = secret`). La base ne garde jamais le secret
-- lui-meme. Une reinstallation fait une autre cle : la reputation repart de zero.
--
-- `compteur` est celui des assertions App Attest : il ne fait que monter, et une assertion rejouee
-- est refusee. `atteste_le` : le jour de la derniere contribution attestee. `bloque_le` : la
-- moderation (lot 2). Les trois dates d'un appareil ne disent que le jour : une heure exacte, egale a
-- celle d'un signalement ou d'un vote ecrit dans la meme transaction, les relierait a lui.
create table if not exists public.appareils (
    cle           bytea       primary key check (octet_length(cle) = 32),
    nature        text        not null check (nature in ('app_attest', 'secret')),
    plateforme    text        not null check (plateforme in ('ios', 'android')),
    -- App Attest : le point P-256 non compresse de la cle attestee, de quoi verifier ses assertions.
    cle_publique  bytea       check (octet_length(cle_publique) = 65),
    environnement text        check (environnement in ('production', 'developpement')),
    compteur      bigint      not null default 0 check (compteur >= 0),
    reputation    integer     not null default 0 check (reputation >= 0),
    atteste_le    timestamptz,
    bloque_le     timestamptz,
    cree_le       timestamptz not null default date_trunc('day', now()),
    vu_le         timestamptz not null default date_trunc('day', now()),
    check ((nature = 'app_attest') = (cle_publique is not null)),
    check ((nature = 'app_attest') = (environnement is not null)),
    check (nature = 'secret' or plateforme = 'ios')
);

create index if not exists appareils_vu_le on public.appareils (vu_le);

-- -----------------------------------------------------------------------------
-- Les signalements
-- -----------------------------------------------------------------------------
--
-- Une voix sur un lieu : un sujet, une cible, une valeur. `poids` est fixe a l'ecriture : 0 pour une
-- contribution non attestee, qui s'affiche en retrait sans jamais compter ; 1 pour une voix ; 2 pour
-- la voix d'un appareil fiable. `expire_le` borne ce qu'un signalement peut valoir, selon sa famille ;
-- l'application en tire la duree qu'elle affiche, jamais plus. Un appareil n'a qu'une voix vivante
-- par sujet et par cible : la suivante passe la precedente en `remplacee`. `masquee` : la moderation.
-- `maj_le` bouge quand le statut bouge — c'est le curseur de la lecture incrementale de l'application.
create table if not exists public.signalements (
    id          uuid        primary key default gen_random_uuid(),
    sujet       text        not null references public.sujets (sujet),
    cible       text        not null check (cible ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$'),
    valeur      text        not null check (char_length(valeur) between 1 and 120),
    fin         date,
    poids       smallint    not null check (poids between 0 and 2),
    statut      text        not null default 'active' check (statut in ('active', 'remplacee', 'masquee')),
    cree_le     timestamptz not null default now(),
    expire_le   timestamptz not null,
    maj_le      timestamptz not null default now(),
    appareil    bytea       not null references public.appareils (cle),
    -- La premiere confirmation par un autre appareil, qui a credite l'auteur d'un point de reputation.
    confirme_le timestamptz,
    check (expire_le > cree_le)
);

create index if not exists signalements_maj_le on public.signalements (maj_le);
create index if not exists signalements_expire_le on public.signalements (expire_le);
create index if not exists signalements_appareil on public.signalements (appareil, cree_le);
create index if not exists signalements_cible on public.signalements (sujet, cible) where statut = 'active';
-- Le plafond du non atteste compte les voix de poids nul du jour, pour tout le parc.
create index if not exists signalements_non_attestes on public.signalements (cree_le) where poids = 0;

-- -----------------------------------------------------------------------------
-- Les votes
-- -----------------------------------------------------------------------------
--
-- Un bulletin par appareil et par cible : une option de sondage, un « moi aussi » sur une idee ou un
-- probleme connu (lot 4). **Aucun vote ne porte d'identifiant** (docs/phase-8/README.md, vie privee) :
-- `jeton` est un HMAC de la cle de l'appareil, du sujet et de la cible, calcule par la fonction
-- `communaute` avec une cle qui n'est qu'a elle. Il suffit a refuser un second bulletin sur la meme
-- cible, et ne relie ni deux votes du meme appareil, ni un vote a un appareil, pas meme pour qui lit
-- toute la base sans le secret de la fonction. `cree_le` ne dit que le jour de Paris, pour la meme
-- raison. Aucune lecture publique dans ce lot : le lot qui les montre la pose.
create table if not exists public.votes (
    sujet   text        not null references public.sujets (sujet),
    cible   text        not null check (cible ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$'),
    jeton   bytea       not null check (octet_length(jeton) = 32),
    valeur  text        not null check (char_length(valeur) between 1 and 120),
    poids   smallint    not null check (poids between 0 and 1),
    cree_le timestamptz not null default now(),
    primary key (sujet, cible, jeton)
);

create index if not exists votes_non_attestes on public.votes (cree_le) where poids = 0;

-- -----------------------------------------------------------------------------
-- Les adresses IP, en empreinte
-- -----------------------------------------------------------------------------
--
-- Des compteurs par empreinte et par jour de Paris : les demandes, pour le plafond haut par adresse
-- (un amphi entier sort par la meme) ; les verdicts Play Integrity demandes a Google, dont le quota
-- est celui de tout le parc ; les contributions non attestees, pour qu'une seule adresse ne vide pas
-- le plafond du parc. L'empreinte est un HMAC de l'adresse sous une cle du jour, tiree par la fonction
-- `communaute` d'un secret qui n'est qu'a elle : l'adresse n'entre jamais dans la base, et l'empreinte
-- d'un jour ne se relie a celle d'aucun autre. Les jetons et les compteurs neufs s'y comptent a part, sous
-- la cle du jour que la base tire elle-meme (plus bas). La tache horaire efface les jours passes. Rien ne
-- relie une empreinte a un appareil ni a une contribution.
create table if not exists public.empreintes_ip (
    jour         date    not null,
    empreinte    bytea   not null check (octet_length(empreinte) = 32),
    n            integer not null default 0 check (n >= 0),
    verdicts     integer not null default 0 check (verdicts >= 0),
    non_attestes integer not null default 0 check (non_attestes >= 0),
    primary key (jour, empreinte)
);

-- Par adresse, dans la table qui compte deja les demandes de la communaute ; pour le parc, une
-- ligne par porte.
alter table public.empreintes_ip add column if not exists jetons integer not null default 0 check (jetons >= 0);
alter table public.empreintes_ip add column if not exists mesures integer not null default 0 check (mesures >= 0);

create table if not exists private.ecritures_du_jour (
    jour  date    not null,
    porte text    not null check (porte in ('jetons', 'mesures')),
    n     integer not null default 0 check (n >= 0),
    primary key (jour, porte)
);

-- La cle du jour des empreintes que la base calcule elle-meme : tiree au hasard, effacee avec
-- elles. La fonction `communaute` a la sienne, tiree de son secret : les empreintes des deux ne se
-- rapprochent pas. Cette table n'entre pas dans la sauvegarde (tools/base/sauvegarder.sh) : une cle
-- gardee rendrait les empreintes relisibles.
create table if not exists private.sel_des_adresses (
    jour date  primary key,
    sel  bytea not null default extensions.gen_random_bytes(32)
);

-- =============================================================================
-- Les signalements des lieux (phase 8, lot 2 ; migration 20261125030000_signalements.sql)
-- =============================================================================
--
-- Le vocabulaire des restaurants, des bibliotheques et des batiments, et les etats officiels publies
-- depuis la console. Le declencheur des etats officiels et les portes de la moderation sont dans
-- fonctions.sql, les politiques dans policies.sql (docs/phase-8/2-signalements.md).

-- -----------------------------------------------------------------------------
-- 1. Le vocabulaire
-- -----------------------------------------------------------------------------
--
-- Une copie de src/shared/communaute/vocabulaire.ts, que vocabulaire.test.ts compare a ce bloc. `oui` et
-- `non` pour un fait (`non` est le lieu tel que sa source le dit, la reponse a « toujours vrai ? ») ;
-- leur echelle pour l'attente et l'ambiance ; une forme pour un plat du menu et pour des horaires
-- corriges, que l'application compare a ce qu'elle lit. Rejouable : un sujet republie remplace le
-- precedent.
insert into public.sujets (sujet, nature, domaine, famille, valeurs, forme, description) values
    ('restaurant.ferme',                'signalement', 'restaurant',   'jour',       '{oui,non}', null, 'ferme aujourd''hui'),
    ('restaurant.self_ferme',           'signalement', 'restaurant',   'jour',       '{oui,non}', null, 'le self ferme'),
    ('restaurant.cafeteria_fermee',     'signalement', 'restaurant',   'jour',       '{oui,non}', null, 'la cafeteria fermee'),
    ('restaurant.menu_faux',            'signalement', 'restaurant',   'jour',       '{oui,non}', null, 'le menu faux ou absent'),
    ('restaurant.ferme_jusqu',          'signalement', 'restaurant',   'date',       '{oui,non}', null, 'ferme jusqu''a sa fin'),
    ('restaurant.horaires',             'signalement', 'restaurant',   'correction', null, '^[0-9a-f]{8}[|](source|(midi|soir|jour)=(([01][0-9]|2[0-3])[0-5][0-9]-([01][0-9]|2[0-3])[0-5][0-9]|ferme)(,(midi|soir|jour)=(([01][0-9]|2[0-3])[0-5][0-9]-([01][0-9]|2[0-3])[0-5][0-9]|ferme)){0,2})$', 'les bons horaires, service par service'),
    ('restaurant.attente',              'signalement', 'restaurant',   'direct',     '{fluide,attente,tres_long}', null, 'l''attente, a trois niveaux'),
    ('restaurant.places',               'signalement', 'restaurant',   'direct',     '{oui,non}', null, 'plus de place assise'),
    ('restaurant.izly',                 'signalement', 'restaurant',   'direct',     '{oui,non}', null, 'Izly en panne'),
    ('restaurant.plat',                 'signalement', 'restaurant',   'jour',       null, '^[^[:cntrl:]]{1,120}$', 'le plat recommande, pris au menu du jour'),
    ('bibliotheque.fermee',             'signalement', 'bibliotheque', 'jour',       '{oui,non}', null, 'fermee aujourd''hui'),
    ('bibliotheque.fermeture_partielle','signalement', 'bibliotheque', 'jour',       '{oui,non}', null, 'un etage ou une salle ferme'),
    ('bibliotheque.fermee_jusqu',       'signalement', 'bibliotheque', 'date',       '{oui,non}', null, 'fermee jusqu''a sa fin'),
    ('bibliotheque.horaires',           'signalement', 'bibliotheque', 'correction', null, '^[0-9a-f]{8}[|](source|(midi|soir|jour)=(([01][0-9]|2[0-3])[0-5][0-9]-([01][0-9]|2[0-3])[0-5][0-9]|ferme)(,(midi|soir|jour)=(([01][0-9]|2[0-3])[0-5][0-9]-([01][0-9]|2[0-3])[0-5][0-9]|ferme)){0,2})$', 'les bons horaires du jour'),
    ('bibliotheque.ambiance',           'signalement', 'bibliotheque', 'direct',     '{calme,papote}', null, 'calme, ou ca papote'),
    ('batiment.acces_bloque',           'signalement', 'batiment',     'jour',       '{oui,non}', null, 'l''acces bloque'),
    ('batiment.ferme',                  'signalement', 'batiment',     'jour',       '{oui,non}', null, 'ferme aujourd''hui'),
    ('batiment.chauffage',              'signalement', 'batiment',     'jour',       '{oui,non}', null, 'le chauffage en panne'),
    ('batiment.wifi',                   'signalement', 'batiment',     'jour',       '{oui,non}', null, 'le Wi-Fi en panne'),
    ('batiment.ferme_jusqu',            'signalement', 'batiment',     'date',       '{oui,non}', null, 'ferme jusqu''a sa fin (travaux)')
on conflict (sujet) do update
    set nature = excluded.nature, domaine = excluded.domaine, famille = excluded.famille, valeurs = excluded.valeurs,
        forme = excluded.forme, description = excluded.description, actif = true;

-- -----------------------------------------------------------------------------
-- 2. Les etats officiels
-- -----------------------------------------------------------------------------
--
-- Ce que l'equipe publie sur un lieu depuis la console : un sujet du vocabulaire, une valeur, et le
-- dernier jour ou il vaut (`fin`). Il passe devant l'etat de la communaute, qui reste calcule a cote
-- (src/shared/communaute/etat.ts). C'est aussi la validation d'une correction d'horaires. `expire_le` se
-- tire de `fin` — le soir de ce jour, a Paris — par le declencheur, qui juge aussi le vocabulaire :
-- une valeur que l'application ne saurait pas dire ne s'ecrit pas. Retirer un etat officiel, c'est le
-- supprimer : l'application relit tous les etats valables a chaque fois, une suppression lui parvient.
create table if not exists public.etats_officiels (
    id        uuid        primary key default gen_random_uuid(),
    sujet     text        not null references public.sujets (sujet),
    cible     text        not null check (cible ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,63}$'),
    valeur    text        not null check (char_length(valeur) between 1 and 120),
    fin       date        not null,
    cree_le   timestamptz not null default now(),
    expire_le timestamptz not null,
    maj_le    timestamptz not null default now(),
    check (expire_le > cree_le)
);

create index if not exists etats_officiels_expire_le on public.etats_officiels (expire_le);

-- =============================================================================
-- Les retours natifs (phase 8, lot 3 ; migration 20261125040000_retours_natifs.sql)
-- =============================================================================
--
-- Le formulaire de retour de l'application : les problemes connus, les colonnes neuves de `retours`,
-- les reponses, le compteur du jour par appareil et l'espace prive des captures. Les declencheurs, les
-- portes et la tache horaire sont dans fonctions.sql, les politiques dans policies.sql
-- (docs/phase-8/3-formulaire.md).

-- -----------------------------------------------------------------------------
-- 1. Les problemes connus
-- -----------------------------------------------------------------------------
--
-- Ce que l'equipe sait deja casse, reformule pour etre lu par tous : l'application les montre avant
-- d'envoyer un bug, avec « moi aussi » (un vote par appareil, sujet `probleme.moi_aussi`) et « moi aussi,
-- et j'ajoute un detail » (un retour relie, `retours.probleme`). `brouillon` ne se lit que par l'equipe ;
-- `corrige` se lit encore, avec la version qui corrige ; `clos` disparait de l'application.
-- `plateformes` : null = les deux, comme pour les messages de service.
create table if not exists public.problemes_connus (
    id               uuid        primary key default gen_random_uuid(),
    titre            text        not null check (char_length(btrim(titre)) between 4 and 140),
    detail           text        check (char_length(detail) <= 600),
    statut           text        not null default 'brouillon'
                                 check (statut in ('brouillon', 'publie', 'corrige', 'clos')),
    plateformes      text[]      check (cardinality(plateformes) between 1 and 2 and plateformes <@ array['ios', 'android']),
    version_corrigee text        check (version_corrigee ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'),
    cree_le          timestamptz not null default now(),
    maj_le           timestamptz not null default now()
);



-- « Moi aussi » : un bulletin par appareil et par probleme (`votes`, lot 1), qui dit quels appareils sont
-- touches — la plateforme, le modele, le systeme et la version, rien d'autre, et aucun identifiant.
insert into public.sujets (sujet, nature, domaine, famille, valeurs, forme, description) values
    ('probleme.moi_aussi', 'vote', 'probleme', null, null,
     '^(ios|android)[|][^|[:cntrl:]]{1,48}[|][^|[:cntrl:]]{1,24}[|][0-9]{1,3}([.][0-9]{1,3}){1,3}$',
     'moi aussi sur un probleme connu : plateforme|appareil|systeme|version')
on conflict (sujet) do update
    set nature = excluded.nature, domaine = excluded.domaine, famille = excluded.famille, valeurs = excluded.valeurs,
        forme = excluded.forme, description = excluded.description, actif = true;

-- -----------------------------------------------------------------------------
-- 2. Les retours natifs
-- -----------------------------------------------------------------------------
--
--   source              `formulaire` pour l'import du formulaire Google, `app` pour l'ecran natif
--   contexte            les blocs que l'etudiant a laisses joints : version, appareil, systeme,
--                       etablissement, langue, theme, onglet de depart, reseau, derniers echecs de
--                       source (hote et famille), parcours recent (des noms d'ecran), l'erreur de la
--                       carte d'ou il vient. Les colonnes `appareil`, `systeme`, `version_app` et
--                       `section` en recopient la valeur, pour lire et trier comme avant
--   captures            le nombre de captures annoncees, rangees dans l'espace `retours` sous `<id>/`
--   probleme            le probleme connu auquel l'etudiant ajoute un detail
--   atteste             l'appareil a-t-il ete atteste ; un retour non atteste se lit en retrait
--   reponse_possible    l'etudiant a accepte la reponse dans l'application
--   cle_reponse         l'empreinte SHA-256 de la cle secrete de l'appareil ; aucun compte ne la lit
--                       dans la table (le journal, lu par les seuls admins, la copie avec la ligne)
--   clos_le             le passage a `traite` ou `refuse`, tenu par un declencheur : il fixe la duree
--                       des captures
--   captures_purgees_le leurs fichiers effaces
--   depot               l'identifiant du depot, tire sur l'appareil : un depot rejoue — la reponse
--                       perdue en route, l'application tuee pendant un televersement — retrouve sa
--                       ligne au lieu d'en ecrire une seconde
-- Les contraintes vivent sur leur colonne : `add column if not exists` les saute avec elle, et la vue
-- lisible (schema.sql) se rejoue sans erreur.
alter table public.retours add column if not exists source text not null default 'formulaire'
    check (source in ('formulaire', 'app'));
alter table public.retours add column if not exists contexte jsonb
    check (contexte is null or (jsonb_typeof(contexte) = 'object' and octet_length(contexte::text) <= 8192));
alter table public.retours add column if not exists captures smallint not null default 0 check (captures between 0 and 3);
alter table public.retours add column if not exists probleme uuid references public.problemes_connus (id) on delete set null;
alter table public.retours add column if not exists atteste boolean
    constraint retours_atteste_check check ((source = 'app') = (atteste is not null));
alter table public.retours add column if not exists cle_reponse bytea unique check (octet_length(cle_reponse) = 32);
alter table public.retours add column if not exists reponse_possible boolean not null default false
    constraint retours_reponse_possible_check check (reponse_possible = (cle_reponse is not null));
alter table public.retours add column if not exists clos_le timestamptz;
alter table public.retours add column if not exists captures_purgees_le timestamptz;
alter table public.retours add column if not exists depot uuid unique;

-- Le plafond du parc non atteste compte les retours natifs non attestes du jour.
create index if not exists retours_non_attestes on public.retours (recu_le) where source = 'app' and not atteste;
-- La purge des captures.
create index if not exists retours_captures on public.retours (clos_le) where captures > 0 and captures_purgees_le is null;

-- -----------------------------------------------------------------------------
-- 3. Les reponses
-- -----------------------------------------------------------------------------
--
-- Ce qu'un admin repond, depuis la console, a un retour dont l'etudiant a accepte la reponse dans
-- l'application. L'appareil la lit par sa cle (`lire_mes_retours`) ; l'equipe la lit dans la console.
create table if not exists public.retours_reponses (
    id      uuid        primary key default gen_random_uuid(),
    retour  text        not null references public.retours (id) on delete cascade,
    texte   text        not null check (char_length(btrim(texte)) between 1 and 2000),
    cree_le timestamptz not null default now()
);

create index if not exists retours_reponses_retour on public.retours_reponses (retour, cree_le);


-- -----------------------------------------------------------------------------
-- 4. Le plafond par appareil
-- -----------------------------------------------------------------------------
--
-- Un jeton par appareil et par jour de Paris — un HMAC de sa cle, calcule par la fonction `communaute`
-- sous une cle qui n'est qu'a elle — et le nombre de retours deposes. Rien ne le relie a un retour ; la
-- tache horaire efface les jours passes. Dans `private`, que l'API n'expose pas.
create table if not exists private.retours_par_appareil (
    jour  date    not null,
    jeton bytea   not null check (octet_length(jeton) = 32),
    n     integer not null default 0 check (n >= 0),
    primary key (jour, jeton)
);

-- -----------------------------------------------------------------------------
-- 7. Les captures
-- -----------------------------------------------------------------------------
--
-- Un espace prive : aucune lecture publique, aucune ecriture par un compte. L'appareil televerse par
-- une URL signee que la fonction `communaute` cree pour chaque capture annoncee, `<id>/<n>.jpg` ; un admin
-- les lit, par une URL signee de la console. Un JPEG d'un mega au plus : l'application les compresse.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('retours', 'retours', false, 1048576, array['image/jpeg'])
on conflict (id) do update
    set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- =============================================================================
-- Les sondages et la boite a idees (phase 8, lot 4 ; docs/phase-8/4-sondages-idees-notation.md)
-- =============================================================================

-- Le sondage d'une annonce : `{ question, choix: [{ id, libelle }], clos_le }`. Sa garde de forme vit ici,
-- avant la colonne qui la cite : fonctions.sql se joue apres ce fichier.
create or replace function private.sondage_valide(s jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
    -- Pas a pas : un `and` ne garantit pas l'ordre, et `jsonb_object_keys` leve sur ce qui n'est pas un objet.
    if s is null or jsonb_typeof(s) <> 'object' or jsonb_typeof(s -> 'choix') is distinct from 'array'
       or jsonb_typeof(s -> 'question') is distinct from 'string' or jsonb_typeof(s -> 'clos_le') is distinct from 'string' then
        return false;
    end if;
    if exists (select 1 from jsonb_object_keys(s) k where k not in ('question', 'choix', 'clos_le'))
       or char_length(btrim(s ->> 'question')) not between 4 and 140
       or (s ->> 'clos_le') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})$'
       or jsonb_array_length(s -> 'choix') not between 2 and 6 then
        return false;
    end if;
    if exists (select 1 from jsonb_array_elements(s -> 'choix') c where jsonb_typeof(c) <> 'object') then
        return false;
    end if;
    -- Une date de la bonne forme mais impossible (un 30 fevrier, 25 h) leverait au vote : refusee ici. Le
    -- fuseau est exige par la forme, le resultat ne depend donc pas de celui de la session.
    begin
        perform (s ->> 'clos_le')::timestamptz;
    exception when others then
        return false;
    end;
    return not exists (
               select 1 from jsonb_array_elements(s -> 'choix') c
                where jsonb_typeof(c -> 'id') is distinct from 'string'
                   or (c ->> 'id') !~ '^[a-z0-9]{1,8}$'
                   or jsonb_typeof(c -> 'libelle') is distinct from 'string'
                   or char_length(btrim(c ->> 'libelle')) not between 1 and 60)
       and (select count(distinct c ->> 'id') from jsonb_array_elements(s -> 'choix') c) = jsonb_array_length(s -> 'choix');
end;
$$;

alter table public.annonces add column if not exists sondage jsonb
    constraint annonces_sondage_check check (sondage is null or private.sondage_valide(sondage));

insert into public.sujets (sujet, nature, domaine, famille, valeurs, forme, description) values
    ('sondage.choix', 'vote', 'annonce', null, null, '^[a-z0-9]{1,8}$',
     'un choix dans le sondage d''une annonce : l''identifiant du choix'),
    ('idee.moi_aussi', 'vote', 'idee', null, array['oui'], null,
     'moi aussi sur une idee publiee')
on conflict (sujet) do update
    set nature = excluded.nature, domaine = excluded.domaine, famille = excluded.famille, valeurs = excluded.valeurs,
        forme = excluded.forme, description = excluded.description, actif = true;

-- Les idees que l'equipe retient des retours, reformulees pour etre lues par tous, au gabarit des
-- problemes connus. `brouillon` ne se lit que par l'equipe ; `proposee` et `en_cours` se soutiennent ;
-- `livree` se lit avec sa version ; `close` disparait.
create table if not exists public.idees (
    id             uuid        primary key default gen_random_uuid(),
    titre          text        not null check (char_length(btrim(titre)) between 4 and 140),
    detail         text        check (char_length(detail) <= 600),
    statut         text        not null default 'brouillon'
                               check (statut in ('brouillon', 'proposee', 'en_cours', 'livree', 'close')),
    version_livree text        check (version_livree ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$'),
    cree_le        timestamptz not null default now(),
    maj_le         timestamptz not null default now(),
    -- « Livree dans telle version » : l'appareil qui l'a soutenue l'annonce avec elle.
    check (statut <> 'livree' or version_livree is not null)
);

-- « Moi aussi, et j'ajoute un detail » : le retour range sous l'idee, comme sous un probleme connu.
alter table public.retours add column if not exists idee uuid references public.idees (id) on delete set null;
create index if not exists retours_idee on public.retours (idee) where idee is not null;

-- =============================================================================
-- Les evenements des annonces (phase 8, lot 5 ; docs/phase-8/5-evenements.md)
-- =============================================================================

-- Une annonce d'evenement gagne un debut, une fin et un lieu, que l'application ajoute au Planning. Les
-- trois ensemble ou aucun ; une fin apres le debut, au plus vingt-quatre heures plus tard ; un lieu de 2
-- a 120 caracteres. La garde porte la forme, pas le type : comme le partenaire, l'evenement survit a un
-- changement de type, et l'application ne le lit que sur une annonce `evenement`. Les droits sont ceux de
-- la table ; rien de ce que l'etudiant ajoute ou masque n'arrive ici.
alter table public.annonces add column if not exists evenement_debut timestamptz;
alter table public.annonces add column if not exists evenement_fin timestamptz;
alter table public.annonces add column if not exists evenement_lieu text;
alter table public.annonces drop constraint if exists annonces_evenement_check;
alter table public.annonces add constraint annonces_evenement_check check (
    (evenement_debut is null and evenement_fin is null and evenement_lieu is null)
    or (evenement_debut is not null and evenement_fin is not null and evenement_lieu is not null
        and evenement_fin > evenement_debut
        and evenement_fin <= evenement_debut + interval '24 hours'
        and char_length(btrim(evenement_lieu)) between 2 and 120)
);
