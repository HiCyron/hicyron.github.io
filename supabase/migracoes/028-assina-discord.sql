-- 💳 Marca que o plano de um servidor veio de uma assinatura pelo Discord
-- (Premium Apps / entitlement). Guarda o id do entitlement; null = não é do
-- Discord. Serve para: (1) na ressincronização, saber quem tirar quando a
-- assinatura acaba; (2) não oferecer "assinar" a quem já assina.
-- Sem policy de propósito: só o bot (service role) lê e escreve.
alter table cyron_servidor add column if not exists assina_discord text;
