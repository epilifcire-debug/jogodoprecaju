-- Precaju · O Jogo — banco do ranking semanal
-- Rodar uma vez no SQL Editor do projeto Supabase do jogo.

-- ===== Jogadores =====
create table if not exists public.jogadores (
  id            uuid primary key references auth.users (id) on delete cascade,
  apelido       text not null check (apelido ~ '^[A-Za-z0-9_]{3,16}$'),
  email_contato text,
  papel         text not null default 'jogador' check (papel in ('jogador', 'admin_master')),
  criado_em     timestamptz not null default now()
);
create unique index if not exists jogadores_apelido_un on public.jogadores (lower(apelido));
create unique index if not exists jogadores_email_un on public.jogadores (lower(email_contato)) where email_contato is not null;
alter table public.jogadores enable row level security;

drop policy if exists "jogador le o proprio perfil" on public.jogadores;
create policy "jogador le o proprio perfil" on public.jogadores
  for select to authenticated using (id = (select auth.uid()));

-- Cria o perfil quando a conta é criada no Auth
create or replace function public.criar_jogador() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.jogadores (id, apelido, email_contato)
  values (new.id,
          new.raw_user_meta_data ->> 'apelido',
          nullif(lower(trim(new.raw_user_meta_data ->> 'email_contato')), ''));
  return new;
end $$;
drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.criar_jogador();

-- ===== Partidas =====
create table if not exists public.partidas (
  id         bigint generated always as identity primary key,
  jogador_id uuid not null references public.jogadores (id) on delete cascade,
  pontos     integer not null check (pontos between 0 and 20000),
  metros     integer not null check (metros between 0 and 2400),
  venceu     boolean not null default false,
  semana     date not null default (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date,
  criado_em  timestamptz not null default now()
);
create index if not exists partidas_semana_idx on public.partidas (semana, jogador_id, pontos desc);
create index if not exists partidas_jogador_idx on public.partidas (jogador_id, criado_em desc);
alter table public.partidas enable row level security;

drop policy if exists "jogador le as proprias partidas" on public.partidas;
create policy "jogador le as proprias partidas" on public.partidas
  for select to authenticated using (jogador_id = (select auth.uid()));

drop policy if exists "admin master apaga partidas" on public.partidas;
create policy "admin master apaga partidas" on public.partidas
  for delete to authenticated using (
    exists (select 1 from public.jogadores j where j.id = (select auth.uid()) and j.papel = 'admin_master'));
-- Sem política de insert: partidas só entram pela função registrar_partida.

-- ===== Funções usadas pelo jogo =====
create or replace function public.apelido_livre(p_apelido text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.jogadores where lower(apelido) = lower(p_apelido));
$$;

-- Login com e-mail: descobre o apelido (que é público) para entrar
create or replace function public.apelido_por_email(p_email text) returns text
language sql stable security definer set search_path = '' as $$
  select apelido from public.jogadores where lower(email_contato) = lower(trim(p_email)) limit 1;
$$;

create or replace function public.registrar_partida(p_pontos integer, p_metros integer, p_venceu boolean)
returns table (posicao bigint, melhor integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_semana date := (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date;
begin
  if v_uid is null then raise exception 'precisa entrar na conta'; end if;
  if p_metros < 0 or p_metros > 2400 or p_pontos < 0 or p_pontos > p_metros * 3 + 1000 then
    raise exception 'partida invalida';
  end if;
  if exists (select 1 from public.partidas where jogador_id = v_uid and criado_em > now() - interval '15 seconds') then
    raise exception 'aguarde um pouco';
  end if;
  insert into public.partidas (jogador_id, pontos, metros, venceu, semana)
  values (v_uid, p_pontos, p_metros, coalesce(p_venceu, false), v_semana);
  return query
  with melhores as (
    select jogador_id, max(pontos) as pts from public.partidas where semana = v_semana group by jogador_id)
  select (select count(*) + 1 from melhores m2 where m2.pts > m.pts), m.pts
  from melhores m where m.jogador_id = v_uid;
end $$;

create or replace function public.ranking_semanal(p_limite integer default 50)
returns table (posicao bigint, apelido text, pontos integer, eu boolean)
language sql stable security definer set search_path = '' as $$
  with melhores as (
    select p.jogador_id, max(p.pontos) as pts, min(p.criado_em) as quando
    from public.partidas p
    where p.semana = (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date
    group by p.jogador_id)
  select rank() over (order by m.pts desc), j.apelido, m.pts, j.id = auth.uid()
  from melhores m join public.jogadores j on j.id = m.jogador_id
  order by m.pts desc, m.quando
  limit least(greatest(p_limite, 1), 100);
$$;

revoke execute on function public.apelido_livre(text), public.apelido_por_email(text),
  public.registrar_partida(integer, integer, boolean), public.ranking_semanal(integer) from public;
grant execute on function public.apelido_livre(text), public.apelido_por_email(text), public.ranking_semanal(integer) to anon, authenticated;
grant execute on function public.registrar_partida(integer, integer, boolean) to authenticated;
revoke execute on function public.criar_jogador() from public, anon, authenticated;

-- ===== Administrador Master =====
-- Depois que o Eric criar a conta no jogo informando o e-mail epilif.cire@gmail.com, rode:
-- update public.jogadores set papel = 'admin_master' where lower(email_contato) = 'epilif.cire@gmail.com';
