-- O gasto da IA do privado, dia a dia, e as respostas ensinadas pelo dono
-- (dono, 05/12/2026: "uma aba no app com os dados do privado... e as
-- ferramentas para administrar").
--
-- cyron_ia_uso: os contadores do dia (perguntas, respostas da IA, prontas, da
-- memória, tokens). Antes eles moravam só na memória do bot e zeravam a cada
-- publicação; agora o bot grava de tempos em tempos e lembra ao ligar. Só
-- números, nada de quem perguntou.
create table if not exists public.cyron_ia_uso (
  dia date primary key,
  perguntas integer not null default 0,
  respostas integer not null default 0,
  prontas integer not null default 0,
  memoria integer not null default 0,
  tokens integer not null default 0,
  entrada integer not null default 0,
  em_cache integer not null default 0,
  sem_folego integer not null default 0,
  falhas integer not null default 0,
  atualizado_em timestamptz not null default now()
);

alter table public.cyron_ia_uso enable row level security;
revoke all on table public.cyron_ia_uso from public, anon, authenticated;
grant select, insert, update, delete on table public.cyron_ia_uso to service_role;

-- A resposta que o dono ensinou (ou corrigiu) pelo app tem a versão 'dono':
-- vale em qualquer versão do roteiro, e não some quando o bot muda.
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
   where (m.versao = p_versao or m.versao = 'dono') and not m.ruim and m.chave % p_chave
   order by extensions.similarity(m.chave, p_chave) desc, (m.versao = 'dono') desc, m.boas desc, m.usos desc
   limit 1;
  if achada.id is null or achada.nota < p_limiar then
    return;
  end if;
  update public.cyron_ia_memoria set usos = usos + 1, usado_em = now() where cyron_ia_memoria.id = achada.id;
  id := achada.id; resposta := achada.resposta; parecenca := achada.nota;
  return next;
end;
$function$;

revoke all on function public.cyron_ia_lembrar(text, text, real) from public, anon, authenticated;
grant execute on function public.cyron_ia_lembrar(text, text, real) to service_role;
