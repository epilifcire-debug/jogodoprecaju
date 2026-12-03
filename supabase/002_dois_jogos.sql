-- Precaju · O Jogo — migração 002: dois jogos (Corrida do Circuito e Ritmo no Trio), ranking separado por jogo.
-- Rodar uma vez no SQL Editor, depois do schema.sql.

alter table public.partidas add column if not exists jogo text not null default 'corrida';
alter table public.partidas drop constraint if exists partidas_jogo_check;
alter table public.partidas add constraint partidas_jogo_check check (jogo in ('corrida', 'ritmo'));
-- O Ritmo no Trio pontua mais alto e não usa metros (guarda o número de notas da música)
alter table public.partidas drop constraint if exists partidas_pontos_check;
alter table public.partidas add constraint partidas_pontos_check check (pontos between 0 and 500000);
alter table public.partidas drop constraint if exists partidas_metros_check;
alter table public.partidas add constraint partidas_metros_check check (metros between 0 and 2400);

drop index if exists public.partidas_semana_idx;
create index if not exists partidas_jogo_semana_idx on public.partidas (jogo, semana, jogador_id, pontos desc);

drop function if exists public.registrar_partida(integer, integer, boolean);
create or replace function public.registrar_partida(p_pontos integer, p_metros integer, p_venceu boolean, p_jogo text default 'corrida')
returns table (posicao bigint, melhor integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_semana date := (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date;
begin
  if v_uid is null then raise exception 'precisa entrar na conta'; end if;
  if p_jogo not in ('corrida', 'ritmo') then raise exception 'jogo invalido'; end if;
  if p_jogo = 'corrida' and (p_metros < 0 or p_metros > 2400 or p_pontos < 0 or p_pontos > p_metros * 3 + 1000) then
    raise exception 'partida invalida';
  end if;
  -- ritmo: p_metros = notas da música; no máximo 300 pts x multiplicador 4 por nota
  if p_jogo = 'ritmo' and (p_metros < 1 or p_metros > 600 or p_pontos < 0 or p_pontos > p_metros * 1200) then
    raise exception 'partida invalida';
  end if;
  if exists (select 1 from public.partidas where jogador_id = v_uid and criado_em > now() - interval '15 seconds') then
    raise exception 'aguarde um pouco';
  end if;
  insert into public.partidas (jogador_id, pontos, metros, venceu, semana, jogo)
  values (v_uid, p_pontos, p_metros, coalesce(p_venceu, false), v_semana, p_jogo);
  return query
  with melhores as (
    select jogador_id, max(pontos) as pts from public.partidas
    where semana = v_semana and jogo = p_jogo group by jogador_id)
  select (select count(*) + 1 from melhores m2 where m2.pts > m.pts), m.pts
  from melhores m where m.jogador_id = v_uid;
end $$;

drop function if exists public.ranking_semanal(integer);
create or replace function public.ranking_semanal(p_limite integer default 50, p_jogo text default 'corrida')
returns table (posicao bigint, apelido text, pontos integer, eu boolean)
language sql stable security definer set search_path = '' as $$
  with melhores as (
    select p.jogador_id, max(p.pontos) as pts, min(p.criado_em) as quando
    from public.partidas p
    where p.semana = (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date and p.jogo = p_jogo
    group by p.jogador_id)
  select rank() over (order by m.pts desc), j.apelido, m.pts, j.id = auth.uid()
  from melhores m join public.jogadores j on j.id = m.jogador_id
  order by m.pts desc, m.quando
  limit least(greatest(p_limite, 1), 100);
$$;

revoke execute on function public.registrar_partida(integer, integer, boolean, text), public.ranking_semanal(integer, text) from public;
grant execute on function public.ranking_semanal(integer, text) to anon, authenticated;
grant execute on function public.registrar_partida(integer, integer, boolean, text) to authenticated;
