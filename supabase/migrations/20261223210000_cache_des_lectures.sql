-- Les tables publiees se gardent sur le telephone (docs/backend.md#ce-que-coûte-une-ouverture).
--
-- A chaque ouverture, les versions 6.x relisent en entier cinq tables qui ne changent presque jamais.
-- Mesure le 2026-12-23 : 12,8 Ko par ouverture, dont plus de la moitie d'en-tetes HTTP ; alleger les
-- lignes n'aurait donc rien change a l'essentiel, il faut supprimer la requete. PostgREST ne pose aucun
-- `Cache-Control`, et les deux piles HTTP de l'application (URLSession, OkHttp et son cache de dix Mo)
-- le respectent quand il est la : la relecture se sert alors sur le telephone, sans release.
--
-- Ce qui reste lu a chaque fois : `service_messages`, qu'une notification touchee relit aussitot, et
-- le manifeste des Blueprints, qui porte l'interrupteur d'arret. La console lit avec un compte
-- (`authenticated`) et n'est pas concernee.
--
-- PostgREST appelle cette fonction avant **chaque** requete : elle ne doit jamais lever.
create or replace function public.cache_des_lectures()
returns void
language plpgsql
set search_path = ''
as $$
declare
    v_duree integer;
begin
    if current_user <> 'anon' or current_setting('request.method', true) is distinct from 'GET' then
        return;
    end if;
    v_duree := case current_setting('request.path', true)
        when '/etablissements' then 86400
        when '/testeurs' then 21600
        when '/batiments' then 259200
        when '/visuels' then 259200
        when '/salutations' then 259200
    end;
    if v_duree is not null then
        perform set_config('response.headers', format('[{"Cache-Control": "private, max-age=%s"}]', v_duree), true);
    end if;
exception when others then
    -- Une lecture sans cache vaut mieux qu'une base qui ne repond plus.
    null;
end;
$$;

revoke execute on function public.cache_des_lectures() from public;
grant execute on function public.cache_des_lectures() to anon, authenticated, service_role;

-- Retour arriere : `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`
alter role authenticator set pgrst.db_pre_request = 'public.cache_des_lectures';
notify pgrst, 'reload config';
