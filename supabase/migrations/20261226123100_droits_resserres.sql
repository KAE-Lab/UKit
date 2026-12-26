-- Quatre droits remis d'accord avec ce que la base promet deja (docs/backend.md, « Les politiques
-- d'acces »).
set local lock_timeout = '1s';

-- La garde du dernier admin prend un verrou : deux gestes simultanes se jugent l'un apres l'autre,
-- et le second voit ce que le premier a laisse.
create or replace function private.garder_un_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    perform pg_advisory_xact_lock(hashtext('ukit.garder_un_admin'));
    if not exists (select 1 from public.editeurs where role = 'admin') then
        raise exception 'La console garde toujours au moins un admin : nomme d’abord un autre admin.';
    end if;
    return null;
end;
$$;

-- `truncate` ne passe pas par RLS, et aucun client n'a l'usage de ces trois privileges.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- Les politiques en dernier : elles verrouillent `storage.objects`, que l'application lit a l'ouverture.

-- Modifier ou effacer un fichier demande aussi de le lire : sans cette politique, celles de 7-H,
-- reservees aux admins, n'atteignaient aucune ligne.
drop policy if exists "media lisible par les admins" on storage.objects;
create policy "media lisible par les admins"
    on storage.objects for select
    to authenticated
    using (bucket_id = 'media' and (select private.est_admin()));

-- Un bucket public se lit par l'URL de chaque fichier, sans politique. Celle-ci ne servait qu'a en
-- lister le contenu, ce que ni l'application ni la console ne font ; les outils du poste passent par
-- la cle de service ou par la base.
drop policy if exists "media lisible" on storage.objects;
