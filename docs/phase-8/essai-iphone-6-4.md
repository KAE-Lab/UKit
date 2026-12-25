# L'essai de la 6.4 sur iPhone

Tout ce que les sept lots ont laissé « à juger sur l'iPhone », en une passe d'une demi-heure, dans
l'ordre d'un parcours. Écrit par la [recette d'ensemble](README.md#létat) du 2026-11-25. Chaque point :
l'écran et le geste, puis **ok** (ce qui prouve la réussite) et **ko** (ce qui prouve l'échec). Un ko se
note avec l'heure, il se consigne au [registre](../defauts-fonctionnels.md).

## 0. Préparer (cinq minutes, une fois)

1. **Installer « UKit Dev »** : sur l'iPhone, ouvrir dans Safari la page du build iOS
   `ad341c3b-9c65-454c-9daa-c0f02d8fe99f`
   (https://expo.dev/accounts/kaelab/projects/Ukit/builds/ad341c3b-9c65-454c-9daa-c0f02d8fe99f),
   **Install**. Si iOS le demande : *Réglages → Confidentialité et sécurité → Mode développeur*, puis
   redémarrer. **ok** : « UKit Dev » à côté de l'application du store. **ko** : « impossible
   d'installer » — le profil ne porte pas l'appareil ; refaire le build avec
   `--refresh-ad-hoc-provisioning-profile` ([plateforme.md](../plateforme.md#le-build-de-développement--les-quatre-choses-qui-se-perdent)).
   Construit le 2026-12-25 sur `286edf5` (les retours de la revue du 25 décembre compris) ; EAS l'efface le
   2027-01-08, le refaire ensuite avec le profil `essai`.
2. **Rien à servir** : ce build (profil `essai`) embarque son JavaScript et tourne sans le poste, comme
   celui du store. Un correctif demande donc un nouveau build ; pour itérer avec Metro, le profil
   `development`.
3. **Faire de l'iPhone un testeur** : UKit Dev → Réglages → À propos → sept touchers sur la version →
   bulle « UKit » → onglet Testeur → **Copier** ; dans la console, ajouter l'identifiant aux testeurs.
   Le build de développement a son propre identifiant : celui de l'application du store ne vaut pas.
4. **Dans la console**, audience **Les testeurs seulement** : une annonce datée d'aujourd'hui (une heure
   dans la soirée, un lieu) ; une seconde avec un sondage à deux choix. Les effacer à la fin.

## La passe courte (dix minutes, sans la console)

Ce que la passe du 2026-12-23 a changé, et ce que le banc Android ne peut pas dire.

1. **La carte en sombre** : un cours avec une salle, tout en bas de sa fiche. **ok** : fond noir, rues et
   noms lisibles, le bouton du plan visible. **ko** : un rectangle blanc ou vide.
2. **La semaine** : Planning → Semaine, un jour de cours. **ok** : la liste s'ouvre sur aujourd'hui, les jours
   passés au-dessus. **ko** : elle s'ouvre sur lundi, ou saute après coup.
3. **Une cafétéria sans menu** (Cafet' de l'IEP) : **ok** : ses horaires et sa carte ; au défilement, rien
   ne passe sous le titre. **ko** : « Aucun menu » seul.
4. **Une annonce avec image**, touchée en grand : **ok** : l'image nette, le zoom. **ko** : un écran noir.
5. **La Scolarité**, connexion comprise : **ok** : une vingtaine de secondes. Le dossier de Bordeaux et
   l'emploi du temps de l'INP peuvent être fermés par l'université : « Service injoignable », avec
   « Réessayer », est alors le bon écran.
6. **Le glissement et la barre d'état**, en clair puis en sombre.
7. **Avec un compte de l'IUT ou de Montaigne** : un devoir surveillé ou un examen de l'emploi du temps porte
   « Épreuve ». **ko** : un cours ordinaire en épreuve.

## 1. Accueil et première connexion

- **Première connexion juste après l'installation** — accueil → Collège ST → identifiants de Bordeaux →
  Se connecter, sans relancer l'application avant. **ok** : « Connecté » en une vingtaine de secondes.
  **ko** : « Le portail de l'université ne répond pas » trois fois de suite, puis réussite après avoir
  tué et relancé l'application — le défaut vu une fois au banc ([registre](../defauts-fonctionnels.md#la-première-connexion-après-une-installation-peut-ne-jamais-aboutir-sur-le-banc--relevé-par-la-recette-densemble-de-la-70-le-2026-11-25-non-reproduit)).
- **Le tracé de l'accueil et les zones sûres** (7-J), au passage : le cercle et la coche de la fin se
  tracent ; rien sous l'encoche ni sous la barre d'accueil.

## 2. L'appareil attesté (lot 1)

Le [protocole du lot 1](1-base-communautaire.md#le-protocole-sur-téléphone), en entier :
- Testeur → bloc « Communauté ». **ok** : « attestation : App Attest · clé à enregistrer ».
- **Essai d'envoi**. **ok** : « essai · attesté · poids 1 », puis « App Attest · clé enregistrée ».
  **ko** : « non attesté » ou « échec · … » — le journal de la fonction `communaute` dit pourquoi.
- **Essai d'envoi** une seconde fois. **ok** : même résultat, sans nouvel enregistrement.
- Dans le Studio : `select nature, environnement, compteur from appareils order by cree_le desc limit 1;`
  **ok** : `app_attest`, `developpement`, `2`.

## 3. Planning (lots 5 et 6)

- **La carte du jour** en tête du Planning. **ok** : l'heure du premier et du dernier cours, la jauge
  avec le trait de l'heure, « Midi » repliée ; un toucher montre deux restaurants avec leur distance au
  bâtiment, et l'application rouverte la garde dépliée, dans les deux thèmes. **ko** : carte rognée, ombre absente, texte sous la barre d'état.
- **L'événement** — Campus → l'annonce datée → **Ajouter à mon planning**. **ok** : l'`Alert` iOS
  « Suivre les événements du campus ? », deux boutons, puis l'événement dans le Planning jour et
  semaine, sa fiche avec **Retirer de mon planning**. **ko** : pas de dialogue, ou un dialogue qui ne se
  ferme pas.
- **La synchronisation** (si l'agenda est activé) : l'événement ajouté arrive dans le calendrier
  « UKit » de l'app Calendrier, avec son lieu ; **Retirer** l'en enlève au passage suivant. **ko** : il
  n'arrive pas, ou les événements de l'abonnement y arrivent aussi.

## 4. Campus (lots 2 et 4)

- **Sur place d'un restaurant** — une fiche de RU → **Signaler**. **ok** : la feuille, puis, à la
  première contribution, le rappel des règles dans la feuille, **Compris**, le toast « non vérifié » si
  l'attestation a échoué, rien sinon. **ko** : la feuille se ferme sans rappel, ou deux fenêtres
  s'empilent.
- **Les sélecteurs dans la feuille** — **Horaires faux**, puis une heure ; **Fermé plusieurs jours**, puis
  la date. **ok** : la roue d'iOS s'ouvre **dans** la feuille, « Confirmer » la referme, la valeur
  s'inscrit dans la puce. **ko** : la roue sous le clavier, hors de l'écran, ou qui ne se referme pas.
- **Recommander un plat**, dernier choix de la liste. **ok** : la liste défile seule jusqu'aux plats
  (correctif de la recette). **ko** : rien de nouveau à l'écran, « Envoyer » éteint.
- **« Ça attend ? »** aux heures du service, position accordée, à proximité d'un RU. **ok** : la
  question, trois puces, un toucher envoie. **ko** : absente à côté d'un RU ouvert.
- **Le sondage** de l'annonce de test : voter. **ok** : la coche, « Pas encore assez de voix ». Au
  passage, sans risque : une bibliothèque et un bâtiment montrent **Sur place**, et les cartes ont leur
  ombre (7-J).

## 5. Retours (lots 3 et 4)

- **Nous écrire** — Réglages → Nous écrire, un problème, le clavier ouvert. **ok** : le champ reste
  visible au-dessus du clavier, les blocs « Joint au message » se coupent un à un. **ko** : le champ
  sous le clavier, ou le bas de l'écran inaccessible.
- **Ajouter une capture** — **ok** : le sélecteur de photos d'iOS, **sans** demande de permission ; la
  vignette jointe. **ko** : une demande d'accès à la photothèque.
- **La capture détectée** — dans UKit Dev, prendre une capture d'écran (côté + volume). **ok** : la carte
  « Signaler » sous la barre d'état, qui se retire seule ; **Signaler** ouvre le formulaire avec l'écran
  de UKit joint. **ko** : rien, ou la capture du système jointe.
- **La réponse en tête** — envoyer un retour avec **Recevoir la réponse ici**, y répondre depuis la
  console, tuer et relancer UKit Dev. **ok** : le dialogue « Réponse de l'équipe » une fois le splash
  fini, puis « Mes retours » et « Nouvelle réponse ». **ko** : dialogue absent, ou posé sur le logo du
  splash et figé (au banc, il apparaît pendant le fondu du splash).
- **Deux annonces au même lancement** (lot 4) — en plus de la réponse, une idée soutenue passée
  **livrée** dans la console, puis relancer. **ok** : la réponse, puis l'idée, l'une après l'autre.
  **ko** : une seule des deux, jamais l'autre.
- **Boîte à idées** et **Noter UKit** — **Moi aussi** sur une idée. **ok** : « Soutenue ». **Noter UKit** :
  la page d'écriture d'un avis de l'App Store s'ouvre. **ko** : la fiche de l'application sans le
  formulaire d'avis.

## 6. Examens (lot 8)

Avec le compte du Collège ST, en période d'épreuves (le calendrier d'Apogée n'est rempli qu'alors), et
une fois la ligne `bordeaux` republiée avec le widget : elle ne le nomme plus depuis le 2026-12-11
([pourquoi](8-examens.md#limites-écrites)), et sans lui la section ne montre rien.

- **La rangée** — Scolarité. **ok** : « N examens à venir » et la première épreuve, date et heure en
  tête. **ko** : la rangée ouvre Apogée alors qu'elle compte des épreuves.
- **L'écran** — toucher la rangée. **ok** : l'instrument (à venir, n° d'anonymat), « Lu sur Apogée il y
  a … », un jour par carte, la place à droite, rien sous l'encoche ; tirer vers le bas relit, l'indicateur
  natif d'iOS tourne en haut. **ko** : un texte rogné, l'instrument sans ombre, un tirer sans effet.
- **La fiche** — toucher une épreuve. **ok** : « Épreuve », le jour, les heures, la salle, la place,
  « Apogée », la carte du bâtiment. **ko** : « Ouvrir dans le calendrier » ou une carte vide.
- **Le Planning**, le jour d'une épreuve (ou l'horloge simulée du menu) : **ok** : la carte rouge à
  contour, « épreuve dans … », la carte du jour qui la compte à part. **ko** : l'épreuve comptée parmi les cours.
- **L'agenda** (si la synchronisation est active) : **ok** : « Épreuve : … » dans le calendrier « UKit »,
  avec la salle en lieu ; l'interrupteur Réglages → Agenda → « Examens » coupé, elles en sortent au
  passage suivant. **ko** : elles y restent, ou le numéro d'anonymat apparaît dans les notes.

## 7. Le reste, sans risque, en une minute

Sombre puis clair, français puis anglais et espagnol sur le Planning et une fiche de RU (rien de coupé,
« ¿Hay cola? ») ; le glissement entre onglets ; la barre d'état lisible dans les deux thèmes.

## Après

Effacer, dans la console, les annonces de test, le retour et sa réponse ; ôter l'iPhone des testeurs si
besoin. Rapporter les ko, avec l'heure, pour le registre.
