-- Códigos de ativação sorteados pelo gerador seguro do banco.
--
-- Antes saíam do random() do Postgres, que é um sorteio rápido e não feito
-- para segredo: quem visse alguns códigos poderia, em tese, prever os
-- próximos. Agora cada letra vem de gen_random_bytes (pgcrypto), que é
-- sorteio de verdade. 32 letras no alfabeto e 256 valores por byte: o resto da
-- divisão por 32 não favorece letra nenhuma.
--
-- Continua o mesmo formato (CYRON- + 8 letras, sem 0/O/1/I) e a mesma
-- permissão: só a chave de serviço (o bot) chama.
create or replace function public.cyron_criar_codigos(p_quantos integer, p_dias integer, p_nota text default null)
returns table(codigo text)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  i integer;
  v text;
  b bytea;
  k integer;
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
  for i in 1..p_quantos loop
    loop
      b := extensions.gen_random_bytes(8);
      v := 'CYRON-';
      for k in 0..7 loop
        v := v || substr(alfabeto, (get_byte(b, k) % 32) + 1, 1);
      end loop;
      -- Repetido (chance de 1 em um trilhão), sorteia de novo.
      exit when not exists (select 1 from cyron_codigo c where c.codigo = v);
    end loop;
    insert into cyron_codigo (codigo, dias, nota) values (v, p_dias, p_nota);
    codigo := v;
    return next;
  end loop;
end
$function$;

revoke all on function public.cyron_criar_codigos(integer, integer, text) from public, anon, authenticated;
grant execute on function public.cyron_criar_codigos(integer, integer, text) to service_role;
