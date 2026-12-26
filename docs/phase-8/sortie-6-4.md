# La sortie de la 6.4

> **Préparée le 2026-12-25, publiée sur accord du propriétaire donné le même jour.** Les gestes se font dans
> cet ordre. Faits ce jour-là : `main`, les Blueprints, la ligne `bordeaux`, les deux fiches, et les deux
> versions **envoyées en examen** le soir même, iPhone 6.4.0 (20) et Android 6.4.0 (562, à tout le parc). Chacune
> sort d'elle-même une fois acceptée.

## Avant

1. **App Attest sur l'iPhone** : UKit Dev, menu de développement, onglet Testeur, « Essai d'envoi », deux
   fois. Attendu à la seconde : « essai · attesté · poids 1 » ([le protocole](1-base-communautaire.md#le-protocole-sur-téléphone)).
   La première peut encore dire « non attesté » sur un téléphone qui a essayé avant le 2026-12-25 : sa
   clé, attestée chez Apple et jamais enregistrée ici, se remplace à l'essai suivant.
2. **Play Integrity** : l'API activée, le projet lié dans la Play Console, le compte de service et son
   secret ([ce qu'il faut créer](1-base-communautaire.md#ce-que-kylian-doit-créer-pour-play-integrity)).
   `PLAY_INTEGRITY_PROJET` est posé dans les trois environnements EAS. Sans le reste, l'application marche,
   mais aucune contribution Android ne compte.

## Publier

1. Dater la section « Non publié » du [CHANGELOG](../../CHANGELOG.md) en `[6.4.0]`.
2. Avancer `main` sur `prochaine-version`. GitHub n'accepte sur `main` qu'un historique sans fusion, dont
   les trois contrôles (Application, Console, Sondes) sont déjà verts, et `prochaine-version` porte des
   fusions. Donc une branche de sortie : `git worktree add -b sortie-6.4 <dossier> prochaine-version`, puis
   `git rebase -X theirs origin/main` dedans, vérifier que `git diff prochaine-version` est vide, pousser la
   branche, attendre sa CI, et pousser `sortie-6.4:main`. `PRIVACY.md` et la console partent avec elle, donc
   avant l'examen des stores.
3. Depuis `main`, `npm run blueprints:publish -- --dry-run` (attendu : `ukit.portail.bordeaux.examens` 4,
   seul), puis sans `--dry-run`.
4. La ligne `bordeaux` seule, répétée en transaction annulée
   ([la marche](8-examens.md#4-la-publication), en prenant la ligne sur `main`).
5. Les builds et l'envoi, avec les notes ci-dessous :
   `gh workflow run release.yml --ref main -f target_tag=v6.4.0 -f build_production=true -f release_notes="…"`.
   iOS part vers App Store Connect ; Android arrive en brouillon dans la production de la Play Console.
6. Les deux [fiches de confidentialité](fiches-des-stores.md), puis l'envoi en examen des deux côtés. App Store
   Connect demande pour chaque build le chiffrement employé : « None of the algorithms mentioned above »,
   comme aux builds 13 à 18. L'application n'a que le HTTPS du système, des empreintes et du hasard. Côté
   Google, le brouillon attend ses notes entre `<fr-FR>` et `</fr-FR>`, puis *Next*, *Save*, et l'envoi se fait
   depuis *Publishing overview*.

## Après

- **Le manifeste** : la version 4 des examens entre au socle de la 6.4. Tant que les versions 6.0 à 6.3 sont
  nombreuses, publier les Blueprints avec `--socle v6.3.2`, sinon elles perdent la rangée.
- **La 6.4 en ligne sur les deux stores** : la [bascule du formulaire](3-formulaire.md#la-bascule-du-formulaire).
- **Avant février 2027** : la Play Console demande au compte KAE Lab de déclarer son statut de commerçant
  (*Declare your trader status*, sur l'accueil). Sans réponse, Google retire l'application. C'est une
  déclaration du propriétaire.
- **Avant février 2027 aussi** : Android vitals classe la 6.3.2 en « Bad behavior » pour l'usage mémoire, et la
  6.4.0 a la même note, faute de R8. La suite que Google donne après cette date n'est pas écrite sur
  [la page](https://developer.android.com/google/play/vitals/code-optimization). R8 est activé pour la version
  suivante, scores mesurés autour de 75 % pour 25 % demandés, parcours joués sur le banc le 2026-12-26
  ([plateforme.md](../plateforme.md#r8-le-code-réduit-sur-android)). **À rejouer avant la sortie** : les notes
  et le dossier, le portail étant en panne ce jour-là. **À voir sur un build installé depuis Google Play** :
  l'envoi attesté par Play Integrity et la note d'Android vitals.
- **La déclaration *Advertising ID*** de la Play Console dit que l'application s'en sert ; le manifeste n'a pas
  la permission `AD_ID`. À corriger dans *App content*. Elle ne bloque pas une version.
- **Deux jours après** : la page Usage de Supabase, ligne « Logs Ingest ».
- **Le retour au plan gratuit**, une fois la 6.4 installée ([les chiffres](../backend.md)).

## Les notes de version

GitHub, App Store et Google Play (500 caractères au plus) :

```text
• Sur place : signaler un restaurant fermé, l'attente au RU, une bibliothèque calme ou un bâtiment sans chauffage
• Planning : la journée en une carte, avec ses trous et les changements de salle ou d'horaire
• Examens du Collège ST dans la Scolarité et le Planning, DS de l'IUT et de Montaigne mis en avant
• Nous écrire : un formulaire dans l'application, et la réponse au même endroit
• Sondages, boîte à idées et événements à ajouter au planning
• Cartes en thème sombre et corrections de bugs
```
