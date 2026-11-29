-- Defesa em dobro nas tabelas.
--
-- 1) As tabelas da CYRON (cyron_* e discord_*) so' o bot e as funcoes do
--    Supabase usam, sempre com a chave de servico. Ate' aqui a chave publica
--    (anon) tinha SELECT/INSERT/UPDATE/DELETE nelas e quem barrava era so' o
--    RLS sem politica. Um RLS desligado por engano abriria tudo -- tokens de
--    tradutor dos servidores, webhooks, conversas. Agora a chave publica nao
--    tem permissao nenhuma nelas: sao duas trancas, nao uma.
--    discord_heroi fica de fora: e' leitura publica de proposito.
--    As funcoes SECURITY DEFINER do portal rodam como dono e nao mudam.
--
-- 2) top_push (portal): guarda o device_id, que no portal vale como login.
--    O portal registra pela funcao top_push_registrar (030a/030b); a tabela
--    fecha para a chave publica e sai a politica "anon_all".
--
-- 3) TRUNCATE, TRIGGER e REFERENCES nunca passam pela API e ninguem publico
--    precisa deles: saem de todas as tabelas para anon/authenticated.
do $$
declare t record;
begin
  for t in
    select tablename from pg_tables
     where schemaname = 'public'
       and (tablename like 'cyron\_%' or tablename like 'discord\_%')
       and tablename <> 'discord_heroi'
  loop
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
  end loop;

  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;

drop policy if exists anon_all on public.top_push;
revoke all on public.top_push from anon, authenticated;

-- A funcao que o portal usa para registrar o aviso (aplicada antes do revoke,
-- para o portal nunca ficar sem caminho). Devolve JSON porque o sbRpc do
-- portal sempre le JSON da resposta.
create or replace function public.top_push_registrar(p_device text, p_membro uuid, p_sub jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  dono uuid;
begin
  if coalesce(trim(p_device), '') = '' or p_sub is null then
    return jsonb_build_object('ok', false);
  end if;
  -- So' liga ao membro se o aparelho for mesmo dele: ninguem recebe o aviso dos outros.
  select id into dono from public.top_membros
   where id = p_membro and device_id = trim(p_device) and status <> 'saiu';
  insert into public.top_push (device_id, membro_id, sub, atualizado_em)
  values (trim(p_device), dono, p_sub, now())
  on conflict (device_id) do update
    set membro_id = excluded.membro_id, sub = excluded.sub, atualizado_em = now();
  return jsonb_build_object('ok', true);
end
$$;
revoke all on function public.top_push_registrar(text, uuid, jsonb) from public;
grant execute on function public.top_push_registrar(text, uuid, jsonb) to anon, authenticated;
