-- Tout ce que l'equipe publie, en une requete (docs/backend.md#ce-que-coûte-une-ouverture).
--
-- L'appareil envoie les empreintes de ce qu'il a deja, `{ "batiments": "a1b2…" }` ; la fonction ne rend
-- que les sections qui ont bouge, l'empreinte du manifeste des Blueprints, et le nombre de secondes
-- pendant lequel cette reponse suffit (`relire_dans`, qui se change donc sans release).
--
-- `security invoker`, volontairement : les politiques de lecture de `anon` s'appliquent table par table,
-- la fonction ne montre rien de plus que les lectures qu'elle remplace.
--
-- **Une colonne que l'application doit lire se nomme ici**, et dans types.ts : oubliee, elle n'arrive
-- jamais, et une ligne publiee remplacant son socle, la valeur disparait sans bruit. Le test
-- src/shared/publication/colonnes.test.ts compare les deux.
create or replace function public.publication(p_connues jsonb default '{}'::jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
    with sections (nom, lignes) as (
        select 'batiments', (select jsonb_agg(to_jsonb(l) order by l.code) from (
            select code, nom, campus, latitude, longitude, acces_libre, horaires, image_url
              from public.batiments) l)
        union all
        select 'visuels', (select jsonb_agg(to_jsonb(l) order by l.domaine, l.cle) from (
            select domaine, cle, image_url
              from public.visuels) l)
        union all
        select 'etablissements', (select jsonb_agg(to_jsonb(l) order by l.code) from (
            select code, nom, nom_court, ville, logo_url, actif, portail_dossier, portail_messagerie,
                   portail_widgets, portail_documents, celcat_domaine, celcat_res_types, edt, salles,
                   salles_libres, bibliotheques_points, services, libelles, crous_region, ordre, credits,
                   campus, alias
              from public.etablissements) l)
        union all
        select 'salutations', (select jsonb_agg(to_jsonb(l) order by l.id) from (
            select id, priorite, condition, messages, actif
              from public.salutations) l)
        union all
        select 'testeurs', (select jsonb_agg(to_jsonb(l) order by l.id) from (
            select id
              from public.testeurs) l)
        union all
        select 'service_messages', (select jsonb_agg(to_jsonb(l) order by l.id) from (
            select id, cle, niveau, titre, corps, actif, publie_le, expire_le, audience, etablissements,
                   version_min, version_max, plateformes
              from public.service_messages) l)
        union all
        select 'annonces', (select jsonb_agg(to_jsonb(l) order by l.id) from (
            select id, titre, emetteur, accroche, description, image_url, images, lat, lng, couleur,
                   cta_texte, cta_lien, expire_le, active, audience, etablissements, version_min,
                   version_max, plateformes, type, emplacements, ajustement, focale, priorite, epinglee,
                   creneaux, blurhash, partenaire, sondage, evenement_debut, evenement_fin, evenement_lieu
              from public.annonces) l)
        union all
        select 'etats_officiels', (select jsonb_agg(to_jsonb(l) order by l.cree_le, l.id) from (
            select id, sujet, cible, valeur, fin, cree_le, expire_le
              from public.etats_officiels) l)
    ), empreintes as (
        select nom, coalesce(lignes, '[]'::jsonb) as lignes,
               left(md5(coalesce(lignes, '[]'::jsonb)::text), 12) as empreinte
          from sections
    )
    select jsonb_build_object(
        'relire_dans', 900,
        'manifeste', (select left(md5(o.metadata ->> 'eTag'), 12)
                        from storage.objects o
                       where o.bucket_id = 'blueprints' and o.name = 'manifest.json'),
        'sections', coalesce((select jsonb_object_agg(e.nom, jsonb_build_object('empreinte', e.empreinte, 'lignes', e.lignes))
                                from empreintes e
                               where e.empreinte is distinct from (p_connues ->> e.nom)), '{}'::jsonb));
$$;

revoke execute on function public.publication(jsonb) from public;
grant execute on function public.publication(jsonb) to anon, authenticated;
