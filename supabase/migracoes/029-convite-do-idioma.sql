-- O convite no privado depois de escolher o idioma: vai uma vez na vida.
-- A data marca quem ja' recebeu (o bot grava antes de mandar, com o filtro
-- "ainda vazia", entao dois cliques juntos nao viram duas mensagens).
alter table public.discord_idioma_jogador
  add column if not exists convite_dm_em timestamptz;
