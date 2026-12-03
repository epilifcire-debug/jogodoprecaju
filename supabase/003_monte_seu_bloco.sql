-- Precaju · O Jogo — migração 003: terceiro jogo (Monte seu Bloco) com ranking próprio.
-- Rodar uma vez no SQL Editor, depois do 002_dois_jogos.sql.

alter table public.partidas drop constraint if exists partidas_jogo_check;
alter table public.partidas add constraint partidas_jogo_check check (jogo in ('corrida', 'ritmo', 'bloco'));

create or replace function public.registrar_partida(p_pontos integer, p_metros integer, p_venceu boolean, p_jogo text default 'corrida')
returns table (posicao bigint, melhor integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_semana date := (date_trunc('week', now() at time zone 'America/Sao_Paulo'))::date;
begin
  if v_uid is null then raise exception 'precisa entrar na conta'; end if;
  if p_jogo not in ('corrida', 'ritmo', 'bloco') then raise exception 'jogo invalido'; end if;
  if p_jogo = 'corrida' and (p_metros < 0 or p_metros > 2400 or p_pontos < 0 or p_pontos > p_metros * 3 + 1000) then
    raise exception 'partida invalida';
  end if;
  if p_jogo = 'ritmo' and (p_metros < 1 or p_metros > 600 or p_pontos < 0 or p_pontos > p_metros * 1200) then
    raise exception 'partida invalida';
  end if;
  -- bloco: p_metros = número da edição; pontos = lucro/100 + satisfação x 20 + estrelas x 500
  if p_jogo = 'bloco' and (p_metros < 1 or p_metros > 100 or p_pontos < 0 or p_pontos > 60000) then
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

revoke execute on function public.registrar_partida(integer, integer, boolean, text) from public;
grant execute on function public.registrar_partida(integer, integer, boolean, text) to authenticated;
