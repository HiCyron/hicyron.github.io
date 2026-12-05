-- O registro da vigia (dono, 05/12/2026: um "HUGITOUT" público assinado pela
-- CYRON que ele não mandou -- "monitora isso").
--
-- Duas linhas possíveis, só sobre mensagens do PRÓPRIO bot (nunca de pessoas):
--   tipo 'fora': apareceu com o nome da CYRON mas não saiu do bot (alguém
--                usando o token por fora);
--   tipo 'app' : o dono falou como a CYRON pela janela dele (quem = o id dele).
-- Some em 90 dias (GUARDO_POR).
create table if not exists public.cyron_vigia (
  id bigserial primary key,
  tipo text not null check (tipo in ('fora', 'app')),
  quando timestamptz not null default now(),
  servidor_id text,
  servidor text,
  canal_id text,
  canal text,
  msg_id text,
  texto text,
  quem text,
  criado_em timestamptz not null default now()
);

create index if not exists cyron_vigia_criado_em on public.cyron_vigia (criado_em desc);

alter table public.cyron_vigia enable row level security;
revoke all on table public.cyron_vigia from public, anon, authenticated;
grant select, insert, update, delete on table public.cyron_vigia to service_role;
grant usage, select on sequence public.cyron_vigia_id_seq to service_role;
