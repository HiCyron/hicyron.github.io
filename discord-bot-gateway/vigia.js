/* A vigia: mensagem com o nome da CYRON que NAO saiu deste processo.

   Dono, 05/12/2026: um "HUGITOUT" solto apareceu no canal de codigos, publico,
   assinado pela CYRON, e ele afirma que nao mandou ("monitora isso, tenho
   certos medos de um hacker"). Antes do app, o dono usava um aplicativo de
   terceiros que pedia o TOKEN do bot -- e quem tem o token escreve como a
   CYRON sem passar por aqui. Este processo, porem, VE essas mensagens: o
   gateway do Discord entrega a ele tudo o que o bot "escreveu", venha de onde
   vier.

   Como saber o que e' meu: toda mensagem que este processo cria passa pelo
   REST do discord.js, e o REST avisa cada resposta (evento "response", com uma
   COPIA do corpo -- ler nao atrapalha a biblioteca). Dali sai o id de cada
   mensagem que eu criei. Quando chega pelo gateway uma mensagem do bot, espero
   uns segundos (o gateway costuma chegar ANTES da resposta HTTP) e confiro o id
   na lista. Nao esta' la' => alguem escreveu como a CYRON por fora.

   Fora da conta, de proposito:
   - webhook (o espelho e as replicas falam assim, com o nome de cada pessoa);
   - resposta de comando/botao (vem pela interacao, com a marca dela);
   - mensagem de sistema (fixar, fio novo...). */

export const ESPERA_DA_VIGIA = 8000;       // ms: o gateway costuma vencer a resposta HTTP
export const MAX_ENVIOS_LEMBRADOS = 5000;  // ids das minhas mensagens recentes

/* Pura. O id da mensagem que um pedido ao Discord criou, ou null.
   POST /channels/:id/messages devolve a mensagem; POST /channels/:id/threads
   (post de forum) devolve o fio com a primeira mensagem dentro. */
export function idDoEnvio(metodo, caminho, corpo) {
  if (String(metodo || "").toUpperCase() !== "POST") return null;
  const c = String(caminho || "");
  if (/^\/channels\/\d+\/messages$/.test(c)) return corpo?.id ? String(corpo.id) : null;
  if (/^\/channels\/\d+\/threads$/.test(c)) return corpo?.message?.id ? String(corpo.message.id) : null;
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
export function criarVigia({ esperar = ESPERA_DA_VIGIA, aoAchar, agendar = setTimeout } = {}) {
  const minhas = new Set();
  const lembrar = (id) => {
    minhas.add(id);
    while (minhas.size > MAX_ENVIOS_LEMBRADOS) minhas.delete(minhas.values().next().value);
  };
  return {
    minhas,
    lembrar,
    /* O ouvinte do REST: res e' a COPIA que o discord.js entrega. */
    async resposta(pedido, res) {
      if (String(pedido?.method || "").toUpperCase() !== "POST") return;
      const caminho = pedido?.path || "";
      if (!/^\/channels\/\d+\/(messages|threads)$/.test(caminho)) return;
      if (!res || (res.status && (res.status < 200 || res.status >= 300))) return;
      const corpo = typeof res.json === "function" ? await res.json().catch(() => null) : res.body || null;
      const id = idDoEnvio(pedido.method, caminho, corpo);
      if (id) lembrar(id);
    },
    /* Chamado no messageCreate, para TODA mensagem (filtra sozinha). */
    olhar(msg, botId) {
      if (!vigiaOlha(msg, botId)) return false;
      agendar(() => {
        if (minhas.has(String(msg.id))) return;
        try { aoAchar?.(msg); } catch { /* a vigia nunca derruba a conversa */ }
      }, esperar);
      return true;
    },
  };
}
