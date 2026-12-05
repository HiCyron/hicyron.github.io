/* A vigia: mensagem com o nome da CYRON que NAO saiu deste processo.

   Dono, 05/12/2026: um "HUGITOUT" solto apareceu no canal de codigos, publico,
   assinado pela CYRON, e ele afirma que nao mandou ("monitora isso, tenho
   certos medos de um hacker"). Antes do app, o dono usava um aplicativo de
   terceiros que pedia o TOKEN do bot -- e quem tem o token escreve como a
   CYRON sem passar por aqui. Este processo, porem, VE essas mensagens: o
   gateway do Discord entrega a ele tudo o que o bot "escreveu", venha de onde
   vier.

   Como saber o que e' meu: toda mensagem que este processo cria passa pelo
   REST do discord.js, e o REST avisa cada resposta (evento "response"). Anoto
   "mandei uma mensagem no canal X, agora". Quando chega pelo gateway uma
   mensagem do bot, espero uns segundos (o gateway costuma chegar ANTES da
   resposta HTTP) e procuro um envio meu NAQUELE canal, perto daquela hora.
   Nao tem => alguem escreveu como a CYRON por fora.

   NUNCA ler o corpo da resposta. A primeira versao lia o id da mensagem no
   corpo, achando que o evento entregava uma copia -- e no Node nao entrega: a
   estrategia do discord.js (undici) passa o MESMO corpo, e a minha leitura
   brigava com a da biblioteca ("assert(!stream[kConsume])"). O primeiro
   cartao do diario falhou por isso, minutos depois de publicar. Canal + hora
   nao precisa de corpo nenhum.

   Fora da conta, de proposito:
   - webhook (o espelho e as replicas falam assim, com o nome de cada pessoa);
   - resposta de comando/botao (vem pela interacao, com a marca dela);
   - mensagem de sistema (fixar, fio novo...). */

export const ESPERA_DA_VIGIA = 8000;     // ms: o gateway costuma vencer a resposta HTTP
export const ANTES_DO_ENVIO = 5000;      // ms: relogio do Discord x o meu
export const DEPOIS_DO_ENVIO = 30000;    // ms: a resposta chega depois da mensagem nascer
const MAX_POR_CANAL = 50;
const GUARDA = 2 * 60 * 1000;            // envio mais velho que isso sai da lista

/* Pura. O canal em que um pedido ao Discord cria mensagem, ou null.
   POST /channels/:id/messages cria ali; POST /channels/:id/threads (post de
   forum) cria a primeira mensagem num fio NOVO, de id que eu nao sei sem ler
   o corpo -- vira "curinga" (vale para qualquer canal naquela hora). */
export function canalDoEnvio(metodo, caminho) {
  if (String(metodo || "").toUpperCase() !== "POST") return null;
  const c = String(caminho || "");
  let m = c.match(/^\/channels\/(\d+)\/messages$/);
  if (m) return m[1];
  m = c.match(/^\/channels\/(\d+)\/threads$/);
  if (m) return "*";
  return null;
}

/* Pura. Esta mensagem e' das que a vigia confere? So' as do proprio bot,
   escritas "a mao" (nem webhook, nem interacao, nem sistema). */
export function vigiaOlha(msg, botId) {
  if (!msg || !botId || String(msg.author?.id || "") !== String(botId)) return false;
  if (msg.webhookId || msg.system) return false;
  if (msg.interactionMetadata || msg.interaction) return false;
  return true;
}

/* Pura. A linha que vai para o dono e para o banco. */
export function retratoDaMensagem(msg) {
  const texto = String(msg?.content || "").replace(/\s+/g, " ").trim();
  const anexos = msg?.attachments?.size || 0;
  const embeds = msg?.embeds?.length || 0;
  const extra = [anexos ? `${anexos} anexo(s)` : "", embeds ? `${embeds} cartão(ões)` : ""].filter(Boolean).join(", ");
  return {
    servidor: msg?.guild ? String(msg.guild.name || msg.guild.id) : "privado",
    servidor_id: msg?.guild?.id ? String(msg.guild.id) : null,
    canal: msg?.guild ? `#${msg.channel?.name || msg.channelId}` : "mensagem privada",
    canal_id: String(msg?.channelId || ""),
    msg_id: String(msg?.id || ""),
    texto: (texto.length > 300 ? texto.slice(0, 299) + "…" : texto) || (extra ? `(sem texto: ${extra})` : "(vazia)"),
    link: msg?.guild ? `https://discord.com/channels/${msg.guild.id}/${msg.channelId}/${msg.id}` : "",
    quando: new Date(msg?.createdTimestamp || Date.now()).toISOString(),
  };
}

/* A vigia em si. `aoAchar(msg)` e' chamado uma vez por mensagem de fora. */
export function criarVigia({ esperar = ESPERA_DA_VIGIA, aoAchar, agendar = setTimeout, agora = Date.now } = {}) {
  const envios = new Map(); // canal (ou "*") -> [instantes dos meus envios]
  const anotar = (canal, t) => {
    const lista = (envios.get(canal) || []).filter((x) => t - x < GUARDA);
    lista.push(t);
    while (lista.length > MAX_POR_CANAL) lista.shift();
    envios.set(canal, lista);
    /* Faxina leve: canal sem envio recente sai do mapa. */
    if (envios.size > 500) for (const [k, v] of envios) if (!v.length || t - v[v.length - 1] >= GUARDA) envios.delete(k);
  };
  /* Tira da lista um envio meu que explica a mensagem nascida em `t`. */
  const consumir = (canal, t) => {
    const lista = envios.get(canal);
    if (!lista?.length) return false;
    const i = lista.findIndex((x) => x >= t - ANTES_DO_ENVIO && x <= t + DEPOIS_DO_ENVIO);
    if (i < 0) return false;
    lista.splice(i, 1);
    return true;
  };
  return {
    envios,
    /* O ouvinte do REST. So' metodo, caminho e status: o corpo NAO se toca. */
    async resposta(pedido, res) {
      const canal = canalDoEnvio(pedido?.method, pedido?.path);
      if (!canal) return;
      const status = Number(res?.status ?? res?.statusCode ?? 0);
      if (status < 200 || status >= 300) return;
      anotar(canal, agora());
    },
    /* Chamado no messageCreate, para TODA mensagem (filtra sozinha). */
    olhar(msg, botId) {
      if (!vigiaOlha(msg, botId)) return false;
      const nasceu = Number(msg.createdTimestamp) || agora();
      agendar(() => {
        if (consumir(String(msg.channelId), nasceu) || consumir("*", nasceu)) return;
        try { aoAchar?.(msg); } catch { /* a vigia nunca derruba a conversa */ }
      }, esperar);
      return true;
    },
  };
}
