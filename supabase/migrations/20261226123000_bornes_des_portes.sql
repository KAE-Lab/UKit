-- Les deux portes que l'application appelle sans compte, `deposer_jeton` et `compter`, recoivent
-- des bornes : la longueur de chaque champ, un campus du catalogue, et le nombre de lignes neuves
-- par jour, par adresse puis pour tout le parc (docs/backend.md). Noms, parametres et retours ne
-- changent pas : les versions installees n'ont rien a faire.
--
-- Avec un campus du catalogue, un jeton deja depose et un compteur deja ouvert passent toujours :
-- seules les lignes neuves se comptent.
--
-- Les plafonds se posent comme ceux de la communaute, dans `private.reglages_communaute`, hors du
-- depot (supabase/README.md) : plafond_jetons_ip_jour, plafond_jetons_parc_jour,
-- plafond_mesures_ip_jour, plafond_mesures_parc_jour. **A l'inverse de la communaute, une cle
-- absente laisse passer** : les versions installees doivent continuer de s'inscrire. Ils se posent
-- donc avant d'appliquer cette migration.
set local lock_timeout = '3s';

-- -----------------------------------------------------------------------------
-- 1. Les longueurs, et les comptes du jour
-- -----------------------------------------------------------------------------

alter table public.jetons_push drop constraint if exists jetons_push_tailles_check;
alter table public.jetons_push add constraint jetons_push_tailles_check
    check (char_length(jeton) <= 128 and char_length(etablissement) <= 32 and char_length(version) <= 20);
alter table public.mesures drop constraint if exists mesures_version_taille_check;
alter table public.mesures add constraint mesures_version_taille_check check (char_length(version) <= 20);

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

alter table private.ecritures_du_jour enable row level security;
alter table private.sel_des_adresses enable row level security;
revoke all on private.ecritures_du_jour, private.sel_des_adresses from anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Compter les lignes neuves
-- -----------------------------------------------------------------------------

-- L'empreinte de l'adresse qui appelle, ou `null` hors de l'API. L'adresse est celle que la
-- passerelle pose elle-meme (`cf-connecting-ip`, mesure le 2026-12-26). Une adresse illisible rejoint
-- un compte commun. En IPv6, le prefixe /56 : un abonne en a un, pas une adresse.
create or replace function private.empreinte_de_l_appelant(p_jour date)
returns bytea
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_adresse text;
    v_sel     bytea;
begin
    begin
        v_adresse := current_setting('request.headers', true)::json ->> 'cf-connecting-ip';
    exception when others then
        v_adresse := null;
    end;
    if v_adresse is null then
        return null;
    end if;
    begin
        v_adresse := case when family(v_adresse::inet) = 6 then host(network(set_masklen(v_adresse::inet, 56)))
                          else host(v_adresse::inet) end;
    exception when others then
        v_adresse := 'inconnue';
    end;
    select sel into v_sel from private.sel_des_adresses where jour = p_jour;
    if v_sel is null then
        insert into private.sel_des_adresses (jour) values (p_jour) on conflict (jour) do nothing;
        select sel into v_sel from private.sel_des_adresses where jour = p_jour;
    end if;
    return extensions.hmac(convert_to(v_adresse, 'UTF8'), v_sel, 'sha256');
end;
$$;

-- Combien de lignes neuves cette porte accepte encore aujourd'hui, pour cette adresse et pour le
-- parc : le plus petit des deux restes, `null` si aucun plafond n'est pose. Deux appels simultanes
-- lisent le meme reste : un plafond se depasse de peu, comme celui de `contribuer`.
create or replace function private.reste_du_jour(p_porte text, p_jour date, p_empreinte bytea)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
    v_reste integer;
begin
    -- `least` ignore un reste absent : un seul des deux plafonds peut etre pose, ou aucun.
    v_reste := least(
        (select valeur from private.reglages_communaute where cle = 'plafond_' || p_porte || '_parc_jour')
            - coalesce((select n from private.ecritures_du_jour where jour = p_jour and porte = p_porte), 0),
        case when p_empreinte is not null then
            (select valeur from private.reglages_communaute where cle = 'plafond_' || p_porte || '_ip_jour')
                - coalesce((select case p_porte when 'jetons' then jetons else mesures end
                              from public.empreintes_ip where jour = p_jour and empreinte = p_empreinte), 0)
        end);
    return case when v_reste is not null then greatest(v_reste, 0) end;
end;
$$;

create or replace function private.noter_les_neuves(p_porte text, p_jour date, p_empreinte bytea, p_n integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if p_n < 1 then
        return;
    end if;
    insert into private.ecritures_du_jour (jour, porte, n) values (p_jour, p_porte, p_n)
    on conflict (jour, porte) do update set n = private.ecritures_du_jour.n + excluded.n;
    if p_empreinte is not null then
        insert into public.empreintes_ip (jour, empreinte, jetons, mesures)
        values (p_jour, p_empreinte, case p_porte when 'jetons' then p_n else 0 end, case p_porte when 'mesures' then p_n else 0 end)
        on conflict (jour, empreinte) do update
            set jetons = public.empreintes_ip.jetons + excluded.jetons, mesures = public.empreintes_ip.mesures + excluded.mesures;
    end if;
end;
$$;

revoke execute on function private.empreinte_de_l_appelant(date) from public, anon, authenticated;
revoke execute on function private.reste_du_jour(text, date, bytea) from public, anon, authenticated;
revoke execute on function private.noter_les_neuves(text, date, bytea, integer) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Les deux portes
-- -----------------------------------------------------------------------------

-- Le campus est celui que l'etudiant a choisi dans le catalogue ; un campus retire (`actif` faux)
-- garde ses appareils. Au-dela du plafond, un jeton neuf est refuse (53400) : l'application ne note
-- rien et reessaie a une prochaine ouverture.
create or replace function public.deposer_jeton(
    p_jeton text, p_plateforme text, p_etablissement text, p_version text, p_testeur boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_jour      date := (now() at time zone 'Europe/Paris')::date;
    v_empreinte bytea;
begin
    if not exists (select 1 from public.etablissements where code = p_etablissement) then
        raise exception 'deposer_jeton : etablissement inconnu' using errcode = '22023';
    end if;
    update public.jetons_push
       set plateforme = p_plateforme,
           etablissement = p_etablissement,
           version = p_version,
           testeur = coalesce(p_testeur, false),
           maj_le = now()
     where jeton = p_jeton;
    if found then
        return;
    end if;

    v_empreinte := private.empreinte_de_l_appelant(v_jour);
    if private.reste_du_jour('jetons', v_jour, v_empreinte) = 0 then
        raise exception 'deposer_jeton : plafond du jour atteint' using errcode = '53400';
    end if;
    insert into public.jetons_push (jeton, plateforme, etablissement, version, testeur, maj_le)
    values (p_jeton, p_plateforme, p_etablissement, p_version, coalesce(p_testeur, false), now())
    on conflict (jeton) do update
        set plateforme = excluded.plateforme,
            etablissement = excluded.etablissement,
            version = excluded.version,
            testeur = excluded.testeur,
            maj_le = now();
    perform private.noter_les_neuves('jetons', v_jour, v_empreinte, 1);
end;
$$;

-- Comme avant, un element qui ne passe pas est ignore et compte dans `rejetes`. Le plafond fait
-- exception : il refuse le lot entier (53400), pour que l'application garde sa file et la renvoie —
-- elle oublie ce qu'un lot accepte a rejete, et la base accepte quatorze jours en arriere. Un lot
-- qui n'ouvre aucun compteur neuf passe toujours.
create or replace function public.compter(p_lots jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    element      jsonb;
    comptes      integer := 0;
    rejetes      integer := 0;
    neuves       integer := 0;
    v_paris      date := (now() at time zone 'Europe/Paris')::date;
    v_empreinte  bytea;
    v_reste      integer;
    v_neuve      boolean;
    v_jour       date;
    v_heure      smallint;
    v_evenement  text;
    v_cle        text;
    v_campus     text;
    v_version    text;
    v_plateforme text;
    v_testeur    boolean;
    v_n          integer;
begin
    if p_lots is null or jsonb_typeof(p_lots) <> 'array' then
        raise exception 'compter : un tableau est attendu' using errcode = '22023';
    end if;
    if jsonb_array_length(p_lots) > 200 then
        raise exception 'compter : 200 elements au plus par lot' using errcode = '22023';
    end if;
    v_empreinte := private.empreinte_de_l_appelant(v_paris);
    v_reste     := private.reste_du_jour('mesures', v_paris, v_empreinte);

    for element in select value from jsonb_array_elements(p_lots) loop
        begin
            if jsonb_typeof(element) <> 'object' then
                raise exception 'un objet est attendu';
            end if;
            v_jour       := (element ->> 'jour')::date;
            v_heure      := coalesce((element ->> 'heure')::smallint, -1);
            v_evenement  := element ->> 'evenement';
            v_cle        := coalesce(element ->> 'cle', '');
            v_campus     := coalesce(element ->> 'campus', '');
            v_version    := element ->> 'version';
            v_plateforme := element ->> 'plateforme';
            v_testeur    := coalesce((element ->> 'testeur')::boolean, false);
            v_n          := (element ->> 'n')::integer;

            if v_n is null or v_n < 1 or v_n > 1000 then
                raise exception 'n hors de [1, 1000]';
            end if;
            if v_jour is null or v_jour < current_date - 14 or v_jour > current_date + 1 then
                raise exception 'jour hors fenetre';
            end if;
            if v_heure < -1 or v_heure > 23 then
                raise exception 'heure hors de [-1, 23]';
            end if;
            if not exists (select 1 from public.evenements_connus where evenement = v_evenement) then
                raise exception 'evenement inconnu';
            end if;
            if char_length(v_cle) > 64 then
                raise exception 'cle trop longue';
            end if;
            if v_campus <> '' and not exists (select 1 from public.etablissements where code = v_campus) then
                raise exception 'campus inconnu';
            end if;
            if v_version is null or char_length(v_version) > 20 or v_version !~ '^\d+\.\d+\.\d+$' then
                raise exception 'version illisible';
            end if;
            if v_plateforme is null or v_plateforme not in ('ios', 'android') then
                raise exception 'plateforme inconnue';
            end if;

            -- `xmax = 0` : la ligne vient de naitre, elle n'a pas ete mise a jour.
            insert into public.mesures (jour, heure, evenement, cle, campus, version, plateforme, testeur, n)
            values (v_jour, v_heure, v_evenement, v_cle, v_campus, v_version, v_plateforme, v_testeur, v_n)
            on conflict (jour, heure, evenement, cle, campus, version, plateforme, testeur)
            do update set n = public.mesures.n + excluded.n, maj_le = now()
            returning xmax = 0 into v_neuve;
            if v_neuve then
                neuves := neuves + 1;
                if neuves > v_reste then
                    raise exception 'compter : plafond du jour atteint' using errcode = '53400';
                end if;
            end if;
            comptes := comptes + 1;
        exception
            when sqlstate '53400' then raise;
            when others then rejetes := rejetes + 1;
        end;
    end loop;

    perform private.noter_les_neuves('mesures', v_paris, v_empreinte, neuves);
    return jsonb_build_object('comptes', comptes, 'rejetes', rejetes);
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. La purge horaire
-- -----------------------------------------------------------------------------

-- `communaute-purge` emporte aussi la cle et les comptes des jours passes.
create or replace function private.purger_communaute()
returns void
language sql
security definer
set search_path = ''
as $$
    delete from public.empreintes_ip where jour < (now() at time zone 'Europe/Paris')::date;
    delete from private.sel_des_adresses where jour < (now() at time zone 'Europe/Paris')::date;
    delete from private.ecritures_du_jour where jour < (now() at time zone 'Europe/Paris')::date;
    delete from public.signalements where expire_le < now() - interval '30 days';
    delete from public.appareils a
     where a.vu_le < now() - interval '12 months'
       and not exists (select 1 from public.signalements s where s.appareil = a.cle);
$$;
