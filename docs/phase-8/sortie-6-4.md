# La sortie de la 6.4

> **Préparée le 2026-12-25.** Rien n'est publié : la sortie attend l'accord du propriétaire. Une fois
> donné, les gestes se font dans cet ordre.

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
2. Avancer `main` sur `prochaine-version` : l'avance est directe, `main` est déjà dans la branche.
   `PRIVACY.md` et la console partent avec elle, donc avant l'examen des stores.
3. Depuis `main`, `npm run blueprints:publish -- --dry-run` (attendu : `ukit.portail.bordeaux.examens` 4,
   seul), puis sans `--dry-run`.
4. La ligne `bordeaux` seule, répétée en transaction annulée
   ([la marche](8-examens.md#4-la-publication), en prenant la ligne sur `main`).
5. Les builds et l'envoi, avec les notes ci-dessous :
   `gh workflow run release.yml --ref main -f target_tag=v6.4.0 -f build_production=true -f release_notes="…"`.
   iOS part vers App Store Connect ; Android arrive en brouillon dans la production de la Play Console.
6. Les deux [fiches de confidentialité](fiches-des-stores.md), puis l'envoi en examen des deux côtés.

## Après

- **Le manifeste** : la version 4 des examens entre au socle de la 6.4. Tant que les versions 6.0 à 6.3 sont
  nombreuses, publier les Blueprints avec `--socle v6.3.2`, sinon elles perdent la rangée.
- **La 6.4 en ligne sur les deux stores** : la [bascule du formulaire](3-formulaire.md#la-bascule-du-formulaire).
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
