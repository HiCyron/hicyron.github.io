-- A memória da CYRON: as respostas da IA do privado que podem ser reaproveitadas
-- (dono, 05/12/2026: "cada resposta gera um cache que com o tempo ela aprende
-- sem depender da IA").
--
-- Só entra pergunta geral sobre a CYRON, filtrada pelo bot (sem @, link,
-- número, e-mail nem nome próprio). Não há coluna de nome nem de ID de quem
-- perguntou: a memória não sabe quem foi.
--
-- `chave` são as palavras que dizem do que a pergunta é (o bot tira "como",
-- "a", "o"...). A busca é por trigramas (pg_trgm): "como instalo a cyron" e
-- "como instalar a cyron" são a mesma pergunta.
--
-- `versao` é a do roteiro da IA: mudou o bot (preço, função), a memória antiga
-- deixa de ser usada e some sozinha 90 dias depois do último uso (a limpeza
-- diária do bot, GUARDO_POR).
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.cyron_ia_memoria (
  id bigserial primary key,
  chave text not null,
  pergunta text not null,
  resposta text not null,
  versao text not null,
  usos integer not null default 0,
  boas integer not null default 0,
  ruim boolean not null default false,
  criado_em timestamptz not null default now(),
  usado_em timestamptz not null default now()
);

alter table public.cyron_ia_memoria enable row level security;
revoke all on table public.cyron_ia_memoria from public, anon, authenticated;
revoke all on sequence public.cyron_ia_memoria_id_seq from public, anon, authenticated;

create unique index if not exists cyron_ia_memoria_versao_chave on public.cyron_ia_memoria (versao, chave);
create index if not exists cyron_ia_memoria_chave_trgm on public.cyron_ia_memoria using gin (chave extensions.gin_trgm_ops);
create index if not exists cyron_ia_memoria_usado_em on public.cyron_ia_memoria (usado_em);

-- A resposta mais parecida desta versão, se for parecida o bastante. Marca o
-- uso na mesma ida ao banco.
create or replace function public.cyron_ia_lembrar(p_chave text, p_versao text, p_limiar real default 0.7)
returns table(id bigint, resposta text, parecenca real)
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  achada record;
begin
  select m.id, m.resposta, extensions.similarity(m.chave, p_chave) as nota
    into achada
    from public.cyron_ia_memoria m
   where m.versao = p_versao and not m.ruim and m.chave % p_chave
   order by extensions.similarity(m.chave, p_chave) desc, m.boas desc, m.usos desc
   limit 1;
  if achada.id is null or achada.nota < p_limiar then
    return;
  end if;
  update public.cyron_ia_memoria set usos = usos + 1, usado_em = now() where cyron_ia_memoria.id = achada.id;
  id := achada.id; resposta := achada.resposta; parecenca := achada.nota;
  return next;
end;
$function$;

-- 👍 conta a favor; 👎 tira da memória (a próxima vez vai para a IA de novo).
create or replace function public.cyron_ia_nota(p_id bigint, p_boa boolean)
returns void
language sql
security definer
set search_path to 'public'
as $function$
  update public.cyron_ia_memoria
     set boas = boas + case when p_boa then 1 else 0 end,
         ruim = ruim or not p_boa
   where id = p_id;
$function$;

revoke all on function public.cyron_ia_lembrar(text, text, real) from public, anon, authenticated;
revoke all on function public.cyron_ia_nota(bigint, boolean) from public, anon, authenticated;
grant execute on function public.cyron_ia_lembrar(text, text, real) to service_role;
grant execute on function public.cyron_ia_nota(bigint, boolean) to service_role;
grant select, insert, update, delete on table public.cyron_ia_memoria to service_role;
grant usage, select on sequence public.cyron_ia_memoria_id_seq to service_role;
