/* A Visao da CYRON: o que o bot ve, para quem opera o bot -- sem o token
   sair daqui.

   Antes disto, o dono usava um aplicativo de terceiros ("Discord Bot
   Client") para entrar como a CYRON. Funciona, mas cobra caro: o aplicativo
   pede o TOKEN do bot, e quem fez o aplicativo passa a poder fazer tudo o que
   a CYRON faz, em todos os servidores dela. Ninguem consegue saber o que um
   aplicativo desses faz com o token depois.

   Aqui o caminho e' o contrario. O token continua so' neste processo, no
   cofre do Fly. A pagina (cyron/visao.html) entra com o login do DONO no
   Discord, e a cada pedido eu confiro com o proprio Discord de quem e' aquele
   login e se essa pessoa e' dona do aplicativo (ehDono, a mesma regra do
   /admin). Quem nao e' dono nao ve nada -- nem a lista de servidores.

   O que a pagina pede:
     GET  /visao/eu                     -> quem e' o bot e quem entrou
     GET  /visao/servidores             -> os servidores da CYRON
     GET  /visao/privado                -> as conversas no privado (DM) do bot
     GET  /visao/canais?g=<id>          -> os canais de texto de um servidor
     GET  /visao/mensagens?c=<id>[&antes=<id>|&depois=<id>]
     GET  /visao/admin/numeros          -> o painel do dono (metricas do /admin)
     POST /visao/enviar  {c, texto, codigo?} -> fala no canal como a CYRON (com o código de envio)
     GET  /visao/codigo                 -> o código de envio: criado? liberado até? travado até?
     POST /visao/codigo {acao, novo, atual?} -> criar (só se não existe) ou trocar o código
     POST /visao/funcao  {g, funcao, ligado} -> liga/desliga uma função do servidor
     GET  /visao/diagnostico?g=<id>     -> o que pode estar errado no servidor
     POST /visao/consertar {g, o}       -> uma ação de conserto do diagnóstico
     GET  /visao/ia                     -> a IA do privado: ligada, teto, gasto por dia, memória
     GET  /visao/ia/memoria?q=&p=       -> o que a IA aprendeu (busca e páginas)
     POST /visao/ia/memoria {acao, ...} -> apagar, editar, ensinar, marcar/liberar, limpar
     POST /visao/ia/ajustes {ligada, por_dia} -> liga/desliga a IA e o teto por pessoa
     POST /visao/sair                   -> esquece o login (o "Sair" do app)
     WS   /visao/ao-vivo                -> as mensagens do canal aberto, na hora

   Ao vivo: a pagina abre um WebSocket COM O BOT (nao com o Discord). O bot
   ja' recebe tudo do gateway do Discord; aqui ele so' repassa o que acontece
   no canal que a pagina esta olhando. Abrir a pagina direto no gateway do
   Discord exigiria o token no navegador, e cada abertura gastaria um dos
   ~1000 logins por dia do bot -- passar do limite deixa a CYRON de verdade
   sem conseguir reconectar.

   O index.js chama `ligarVisao` uma vez, entregando o que este arquivo usa de
   la' (o client e o ehDono). Assim nao ha' import circular, e importar este
   arquivo nos testes nao liga servidor nenhum. */

import { createServer } from "node:http";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";

const API = "https://discord.com/api/v10";

/* O Fly entrega o trafego do endereco publico nesta porta (fly.toml,
   [http_service] internal_port). */
export const PORTA_DA_VISAO = 8080;

/* Lista fechada, e nao "*". O CORS nao e' a protecao (o login e'), mas sem
   ele qualquer site poderia usar o navegador de um dono logado como ponte. */
export const ORIGENS_DA_VISAO = new Set([
  "https://tiagofernando113.github.io",
  "http://localhost:8000",
  "http://127.0.0.1:8000",
]);

const MAX_TEXTO = 2000;          // o limite do Discord para uma mensagem
const MAX_CORPO = 16 * 1024;     // pedido maior que isso nao e' uma mensagem
const MENSAGENS_POR_VEZ = 50;    // o maximo que o Discord devolve num pedido
const LOGIN_VALE = 10 * 60 * 1000;
const RECUSA_VALE = 60 * 1000;   // login recusado nao volta a perguntar ao Discord por um minuto
const MAX_LOGINS_LEMBRADOS = 200;
export const MAX_AO_VIVO = 5;    // janelas ao vivo abertas ao mesmo tempo (e' um dono so')
const PRAZO_PARA_ENTRAR = 10 * 1000;
const MAX_ESPERANDO = 5;         // janelas abertas que ainda nao mandaram o login

/* Quantas vezes por minuto eu pergunto ao Discord sobre um login que ainda
   nao conheco. Isto protege o BOT INTEIRO, nao so' a Visao.

   O Discord conta as respostas 401 que cada IP recebe, e passou de 10.000 em
   10 minutos ele bloqueia aquele IP na API -- e o IP e' o mesmo da CYRON. Sem
   teto, qualquer um mandando "Bearer <lixo diferente a cada vez>" para a
   Visao faria o bot gastar um 401 por pedido, e em poucos minutos a CYRON
   inteira ficaria sem falar com o Discord. Com 30 por minuto, o maximo e' 300
   em 10 minutos: longe do bloqueio. O dono e' uma pessoa so' e entra uma vez
   a cada muitos minutos -- nunca chega perto disto.

   O teto por IP so' divide o teto geral com justica. Quem garante o bot e' o
   geral: ele vale mesmo que alguem minta o IP. */
const PERGUNTAS_POR_MINUTO = 30;
const PERGUNTAS_POR_IP_POR_MINUTO = 6;
const BATIDA_AO_VIVO = 25 * 1000; // o proxy do Fly fecha conexao parada; o ping a mantem

let d = null;
let podePerguntar = () => true;
export function ligarVisao(dependencias, porta = PORTA_DA_VISAO) {
  d = dependencias;
  podePerguntar = dependencias.orcamento || novoOrcamento();
  const servidor = createServer((req, res) => {
    atender(req, res).catch((e) => {
      console.error("visao: pedido estourou:", e?.message || e);
      if (!res.headersSent) responder(res, 500, { erro: "falhei aqui dentro" }, cabecalhosDaVisao(req.headers.origin));
      else res.end();
    });
  });
  /* Porta ocupada ou qualquer outro tropeco aqui nao pode derrubar o bot: a
     Visao e' uma janela, o bot e' a casa. */
  servidor.on("error", (e) => console.error("visao: o servidor da Visao nao subiu:", e?.message || e));
  ligarAoVivo(servidor);
  servidor.listen(porta, "0.0.0.0", () => console.log(`visao: ouvindo na porta ${servidor.address()?.port}`));
  return servidor;
}

/* ---------------- pecas puras (testadas) ---------------- */

/* O login vem como "Bearer <token do Discord>". Pura. */
export function lerBearer(cabecalho) {
  const m = /^Bearer\s+([A-Za-z0-9._~+/=-]{10,200})$/.exec(String(cabecalho || "").trim());
  return m ? m[1] : "";
}

/* Pura. A resposta e' sobre UMA pessoa e muda a cada segundo: nada de cache. */
export function cabecalhosDaVisao(origem) {
  const cab = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    Vary: "Origin",
  };
  if (origem && ORIGENS_DA_VISAO.has(origem)) {
    cab["Access-Control-Allow-Origin"] = origem;
    cab["Access-Control-Allow-Headers"] = "authorization, content-type";
    cab["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    cab["Access-Control-Max-Age"] = "600";
  }
  return cab;
}

const ehId = (s) => /^\d{15,25}$/.test(String(s || ""));

/* Quem esta pedindo, pelo IP que o proxy do Fly viu. Pura. */
export function ipDe(req) {
  return String(req?.headers?.["fly-client-ip"] || req?.socket?.remoteAddress || "?");
}

/* O teto de perguntas ao Discord (veja PERGUNTAS_POR_MINUTO). Janela de um
   minuto: o mapa por IP zera a cada minuto, entao nunca guarda mais do que
   `total` IPs. Pura: o relogio entra como argumento. */
export function novoOrcamento(total = PERGUNTAS_POR_MINUTO, porIp = PERGUNTAS_POR_IP_POR_MINUTO) {
  let janela = -1, gasto = 0;
  const porQuem = new Map();
  return (ip, agora = Date.now()) => {
    const minuto = Math.floor(agora / 60000);
    if (minuto !== janela) { janela = minuto; gasto = 0; porQuem.clear(); }
    const deste = porQuem.get(ip) || 0;
    if (gasto >= total || deste >= porIp) return false;
    gasto++;
    porQuem.set(ip, deste + 1);
    return true;
  };
}

/* O nome que aparece: apelido no servidor, nome de exibicao, nome de usuario. */
function nomeDe(usuario, membro) {
  return membro?.displayName || usuario?.globalName || usuario?.username || "?";
}

/* Uma mensagem do jeito que a pagina desenha. Pura: so' le o objeto. */
export function mensagemParaVisao(m) {
  const valores = (colecao) => (colecao?.values ? [...colecao.values()] : Array.isArray(colecao) ? colecao : []);
  const nomes = { u: {}, c: {}, r: {} };
  for (const u of valores(m.mentions?.users)) nomes.u[u.id] = nomeDe(u, m.mentions?.members?.get?.(u.id));
  for (const c of valores(m.mentions?.channels)) nomes.c[c.id] = c.name || "canal";
  for (const r of valores(m.mentions?.roles)) nomes.r[r.id] = r.name || "cargo";
  return {
    id: m.id,
    quando: m.createdTimestamp || 0,
    editada: m.editedTimestamp || null,
    autor: {
      id: m.author?.id || "",
      nome: m.webhookId ? (m.author?.username || "?") : nomeDe(m.author, m.member),
      avatar: m.author?.displayAvatarURL?.({ size: 64 }) || "",
      bot: !!m.author?.bot,
      webhook: !!m.webhookId,
    },
    texto: m.content || "",
    responde: m.reference?.messageId || null,
    anexos: valores(m.attachments).map((a) => ({
      url: a.url, nome: a.name || "arquivo", tipo: a.contentType || "",
      largura: a.width || null, altura: a.height || null,
    })),
    figurinhas: valores(m.stickers).map((s) => ({ nome: s.name || "", url: s.url || "" })),
    cartoes: (m.embeds || []).map((e) => ({
      cor: e.hexColor || (Number.isInteger(e.color) ? `#${e.color.toString(16).padStart(6, "0")}` : null),
      autor: e.author?.name || "",
      titulo: e.title || "",
      url: e.url || "",
      texto: e.description || "",
      campos: (e.fields || []).map((f) => ({ nome: f.name || "", valor: f.value || "" })),
      /* A copia que o Discord guarda (media.discordapp.net), e nao o endereco
         original: imagem de qualquer site entregaria o IP do dono a quem a
         hospedou, e a pagina so' carrega imagem do proprio Discord. */
      imagem: e.image?.proxyURL || e.image?.url || "",
      miniatura: e.thumbnail?.proxyURL || e.thumbnail?.url || "",
      rodape: e.footer?.text || "",
    })),
    /* Botões, menus e os cartões novos do Discord (Components V2). Sem isto
       o app mostrava a resposta da CYRON sem os botões dela -- e um cartão V2
       (o painel /cyron, a chegada) saía vazio. */
    componentes: componentesParaVisao(m.components),
    /* De onde a mensagem veio: "Fulano usou /help", "tocou num botão". */
    interacao: interacaoParaVisao(m),
    nomes,
  };
}

/* Um emoji de botão: o do aplicativo vira imagem do Discord; o comum, texto. Pura. */
function emojiParaVisao(e) {
  if (!e) return null;
  if (e.id && /^\d{15,25}$/.test(String(e.id))) return { url: `https://cdn.discordapp.com/emojis/${e.id}.${e.animated ? "gif" : "png"}?size=48`, nome: e.name || "" };
  return e.name ? { texto: String(e.name) } : null;
}

/* Os componentes de uma mensagem, simplificados para o app desenhar. Pura:
   recebe o que o discord.js guarda (ou o JSON cru) e devolve blocos:
   texto, imagens, linha, botoes, e o cartão (Container) com os blocos dele. */
export function componentesParaVisao(lista, fundo = 0) {
  const blocos = [];
  for (const bruto of lista || []) {
    const c = typeof bruto?.toJSON === "function" ? bruto.toJSON() : bruto;
    if (!c || typeof c !== "object") continue;
    if (c.type === 1) {
      const itens = (c.components || []).map((x) => {
        if (x.type === 2) {
          return { rotulo: String(x.label || ""), emoji: emojiParaVisao(x.emoji), estilo: Number(x.style) || 2,
            url: x.style === 5 && /^https?:\/\//.test(String(x.url || "")) ? String(x.url) : "", desligado: !!x.disabled };
        }
        if ([3, 5, 6, 7, 8].includes(x.type)) return { lista: true, rotulo: String(x.placeholder || "Escolher…"), desligado: !!x.disabled };
        return null;
      }).filter(Boolean);
      if (itens.length) blocos.push({ tipo: "botoes", itens });
    } else if (c.type === 10) {
      if (c.content) blocos.push({ tipo: "texto", texto: String(c.content) });
    } else if (c.type === 9) {
      const texto = (c.components || []).filter((x) => x.type === 10).map((x) => x.content || "").join("\n");
      const a = c.accessory || {};
      blocos.push({ tipo: "secao", texto,
        miniatura: a.type === 11 ? String(a.media?.proxy_url || a.media?.url || "") : "",
        botao: a.type === 2 ? { rotulo: String(a.label || ""), emoji: emojiParaVisao(a.emoji), estilo: Number(a.style) || 2,
          url: a.style === 5 && /^https?:\/\//.test(String(a.url || "")) ? String(a.url) : "" } : null });
    } else if (c.type === 12) {
      const urls = (c.items || []).map((i) => String(i.media?.proxy_url || i.media?.url || "")).filter((u) => /^https?:\/\//.test(u));
      if (urls.length) blocos.push({ tipo: "imagens", urls: urls.slice(0, 10) });
    } else if (c.type === 14) {
      blocos.push({ tipo: "linha" });
    } else if (c.type === 17 && fundo < 2) {
      blocos.push({ tipo: "cartao", cor: Number.isInteger(c.accent_color) ? `#${c.accent_color.toString(16).padStart(6, "0")}` : null,
        blocos: componentesParaVisao(c.components, fundo + 1) });
    }
  }
  return blocos;
}

/* De onde veio a resposta: o comando (/help) ou o toque num botão. Pura. */
export function interacaoParaVisao(m) {
  const meta = m.interactionMetadata || null;
  const velha = m.interaction || null;
  const quem = meta?.user || velha?.user || null;
  if (!quem && !velha) return null;
  const tipo = Number(meta?.type ?? velha?.type) || 0;
  return {
    quem: quem ? nomeDe(quem, null) : "",
    comando: String(velha?.commandName || meta?.name || "").split(" ")[0],
    tipo: tipo === 2 ? "comando" : tipo === 3 ? "botao" : tipo === 5 ? "formulario" : "outro",
  };
}

/* Os canais de texto de um servidor, na ordem em que o Discord mostra:
   categorias pela posicao, e dentro de cada uma os canais pela posicao. Os
   sem categoria vem primeiro, como no aplicativo. Pura: recebe a lista de
   canais e quem e' o bot (para as permissoes). */
const TIPOS_DE_TEXTO = { 0: "texto", 5: "avisos" }; // GuildText, GuildAnnouncement
/* Canal que a CYRON nao enxerga: desde 16/11/2026 o Discord ainda conta que
   ele existe, mas com o nome trocado por "___hidden___" e a flag
   CHANNEL_OBFUSCATED (1 << 17). Nao tem nome nem mensagem para mostrar, entao
   fica fora da lista -- senao o app vira uma parede de "___hidden___". */
const CANAL_OFUSCADO = 1 << 17;
export function canalOfuscado(c) {
  if (!c) return false;
  if (/^_+hidden_+$/i.test(c.name || "")) return true;
  try { if (c.flags?.has?.(CANAL_OFUSCADO)) return true; } catch { /* flag desconhecida */ }
  const bits = typeof c.flags === "number" ? c.flags : Number(c.flags?.bitfield ?? 0);
  return (bits & CANAL_OFUSCADO) !== 0;
}
export function canaisParaVisao(canais, eu) {
  const lista = (canais?.values ? [...canais.values()] : (canais || [])).filter((c) => c && !canalOfuscado(c));
  const categorias = new Map(lista.filter((c) => c.type === 4).map((c) => [c.id, c]));
  const pode = (c, perm) => {
    try { return !!c.permissionsFor?.(eu)?.has?.(perm); } catch { return false; }
  };
  return lista
    .filter((c) => TIPOS_DE_TEXTO[c.type])
    .map((c) => {
      const cat = c.parentId ? categorias.get(c.parentId) : null;
      return {
        id: c.id,
        nome: c.name || "",
        tipo: TIPOS_DE_TEXTO[c.type],
        topico: c.topic || "",
        categoria: cat ? cat.name : "",
        posCategoria: cat ? (cat.rawPosition ?? cat.position ?? 0) : -1,
        pos: c.rawPosition ?? c.position ?? 0,
        ler: pode(c, "ViewChannel") && pode(c, "ReadMessageHistory"),
        escrever: pode(c, "ViewChannel") && pode(c, "SendMessages"),
      };
    })
    .sort((a, b) => a.posCategoria - b.posCategoria || a.pos - b.pos || a.nome.localeCompare(b.nome));
}

/* Os servidores, em ordem alfabetica. Pura. */
export function servidoresParaVisao(guilds) {
  const lista = guilds?.values ? [...guilds.values()] : (guilds || []);
  return lista.map((g) => ({
    id: g.id,
    nome: g.name || "",
    icone: g.iconURL?.({ size: 64 }) || "",
    membros: g.memberCount || 0,
  })).sort((a, b) => a.nome.localeCompare(b.nome));
}

/* As conversas no privado (DM): quem mandou mensagem direta para a CYRON. O
   Discord NAO da uma lista das DMs de um bot; aparece aqui quem falou desde que
   a CYRON ligou (ou quem a pagina ja' abriu). Mais recente primeiro -- o id do
   Discord cresce com o tempo, entao o maior lastMessageId e' o mais novo; ids
   mais longos sao sempre maiores. Pura. */
export function privadosParaVisao(canais) {
  const lista = canais?.values ? [...canais.values()] : (canais || []);
  return lista
    .filter((c) => c.type === 1) // ChannelType.DM
    .map((c) => {
      const u = c.recipient || null;
      return {
        id: c.id,
        usuario: u?.id || c.recipientId || "",
        nome: u ? (u.globalName || u.username || "?") : "usuário",
        avatar: u?.displayAvatarURL?.({ size: 64 }) || "",
        ultima: String(c.lastMessageId || ""),
      };
    })
    .sort((a, b) => (a.ultima.length === b.ultima.length ? b.ultima.localeCompare(a.ultima) : b.ultima.length - a.ultima.length));
}

/* O que a pagina manda para falar num canal. Pura: devolve o erro, ou os
   campos ja' limpos. */
export function lerEnvio(corpo) {
  const canal = String(corpo?.c || "");
  const texto = String(corpo?.texto ?? "").trim();
  if (!ehId(canal)) return { erro: "canal invalido" };
  if (!texto) return { erro: "mensagem vazia" };
  if (texto.length > MAX_TEXTO) return { erro: `mensagem passa de ${MAX_TEXTO} caracteres` };
  return { canal, texto };
}

/* ---------------- os emojis da CYRON no app ----------------

   "No app da CYRON consigo utilizar os emojis? Tipo já deixar tudo lá para
   eu utilizar?" (dono, 16/11). Consegue: o app fala COMO a CYRON, e emoji
   do aplicativo é justamente o que só ela pode usar -- inclusive os
   animados, sem Nitro. A conta pessoal do dono não usaria nenhum deles.

   O app lista os emojis (GET /visao/emojis), o dono toca, e a caixa de texto
   recebe o atalho :nome:, como no próprio Discord. Na hora de enviar, o
   atalho vira o emoji de verdade.

   Pura. Os emojis do aplicativo viram { atalho, nome, id, animado, grupo }.
   Os da ficha de herói carregam a marca do desenho no nome (ks_gen_1_3fa2c9);
   o atalho é o nome sem a marca, que é o que alguém lembra. Dois com o mesmo
   atalho (a troca de desenho no meio do caminho): fica o que tem marca. */
const MARCA_DO_DESENHO = /_[0-9a-f]{6}$/;
export function emojisParaVisao(emojis) {
  const porAtalho = new Map();
  for (const e of emojis || []) {
    const nome = String(e?.name || "");
    if (!ehId(String(e?.id || "")) || !/^[\w]{2,32}$/.test(nome)) continue;
    const ks = nome.startsWith("ks_");
    const atalho = ks ? nome.replace(MARCA_DO_DESENHO, "") : nome;
    const ja = porAtalho.get(atalho);
    if (ja && MARCA_DO_DESENHO.test(ja.nome) && !MARCA_DO_DESENHO.test(nome)) continue;
    porAtalho.set(atalho, { atalho, nome, id: String(e.id), animado: !!e.animated,
      grupo: ks ? "kingshot" : nome.startsWith("rosto_") ? "cyron" : "figurinhas" });
  }
  const ordem = { kingshot: 0, cyron: 1, figurinhas: 2 };
  return [...porAtalho.values()].sort((a, b) => ordem[a.grupo] - ordem[b.grupo] || a.atalho.localeCompare(b.atalho));
}

/* Pura. :atalho: vira <a:nome:id> (ou <:nome:id>). O que JÁ é emoji fica
   como está: dentro de <a:ks_brilho_3fa2c9:123> também há ":ks_brilho_3fa2c9:",
   e trocar ali quebraria o emoji. Atalho que não é da CYRON fica como texto
   (pode ser um emoji do servidor que o Discord resolve). */
export function trocarAtalhos(texto, lista) {
  const mapa = new Map();
  for (const e of lista || []) { mapa.set(e.atalho, e); mapa.set(e.nome, e); }
  return String(texto).replace(/<a?:\w+:\d+>|:(\w{2,32}):/g, (tudo, atalho) => {
    const e = atalho && mapa.get(atalho);
    return e ? `<${e.animado ? "a" : ""}:${e.nome}:${e.id}>` : tudo;
  });
}

/* Pura. Por que o Discord não deixou ler uma conversa, em palavras. */
export function motivoDaLeitura(cod, privado = false) {
  const onde = privado ? "esse privado" : "esse canal";
  if (cod === 50001) return privado ? "o Discord não deixa a CYRON abrir o histórico desse privado (código 50001)"
    : "a CYRON não tem acesso a esse canal (código 50001)";
  if (cod === 50013) return "falta à CYRON a permissão de ler o histórico de mensagens nesse canal (código 50013)";
  if (cod === 10003) return `${onde} não existe mais no Discord (código 10003)`;
  if (cod === 429) return "o Discord pediu para esperar um pouco; tente de novo em instantes";
  return `não consegui ler ${onde}${cod ? ` (código ${cod})` : ""}`;
}

/* ---------------- o código de envio ----------------

   Dono, 06/12: "O 5 podemos fazer e ter um código para enviar" -- confirmar
   antes de falar como a CYRON, e um código só dele. O login do Discord abre o
   app; o código é o segundo cadeado para FALAR: quem conseguir abrir o app (o
   celular dele desbloqueado, um login vazado) lê, mas não escreve.

   - O código mora no banco só como scrypt com sal (nunca o número).
   - Acertou: liberado por 10 minutos naquele login (responder três pessoas
     no privado não pede o código três vezes).
   - 5 erros seguidos: o envio trava por 15 minutos e o dono é avisado.
   - Sem `lerCodigo` nas dependências, a porta não existe (quem liga a Visão
     sem banco, e os testes antigos). */
export const CODIGO_LIBERA = 10 * 60 * 1000;
export const CODIGO_ERROS = 5;
export const CODIGO_TRAVA = 15 * 60 * 1000;
const CODIGO_CACHE = 60 * 1000;

export const codigoValido = (x) => /^\d{4,8}$/.test(String(x ?? ""));

export function cifrarCodigo(codigo, sal = randomBytes(16).toString("hex")) {
  return `scrypt:${sal}:${scryptSync(String(codigo), sal, 32).toString("hex")}`;
}

export function conferirCodigo(codigo, guardado) {
  const [tipo, sal, h] = String(guardado || "").split(":");
  if (tipo !== "scrypt" || !sal || !/^[0-9a-f]{64}$/.test(h || "") || !codigoValido(codigo)) return false;
  return timingSafeEqual(Buffer.from(h, "hex"), scryptSync(String(codigo), sal, 32));
}

const liberados = new Map();               // chave do login -> até quando envia sem o código
const porta = { erros: 0, travadoAte: 0 };
let codigoLembrado = { valor: undefined, ate: 0 };

/* Só para os testes começarem do zero. */
export function zerarPortaDoCodigo() {
  liberados.clear(); porta.erros = 0; porta.travadoAte = 0; codigoLembrado = { valor: undefined, ate: 0 };
}

const portaLigada = () => typeof d?.lerCodigo === "function";

async function codigoGuardado(agora = Date.now()) {
  if (codigoLembrado.valor !== undefined && codigoLembrado.ate > agora) return codigoLembrado.valor;
  const valor = (await d.lerCodigo()) || null;
  codigoLembrado = { valor, ate: agora + CODIGO_CACHE };
  return valor;
}

function liberar(chave, agora) {
  for (const [k, ate] of liberados) if (ate <= agora) liberados.delete(k);
  liberados.set(chave, agora + CODIGO_LIBERA);
}

export async function estadoDoCodigo(chave, agora = Date.now()) {
  if (!portaLigada()) return { ligado: false };
  const ate = liberados.get(chave) || 0;
  return { ligado: true, criado: !!(await codigoGuardado(agora)), liberado_ate: ate > agora ? ate : 0,
    travado_ate: porta.travadoAte > agora ? porta.travadoAte : 0 };
}

const travado = () => ({ status: 423, corpo: { erro: "o envio está travado por erros no código; espere alguns minutos",
  codigo: "travado", travado_ate: porta.travadoAte } });

/* Errou: conta; no quinto, trava e avisa o dono. */
function errouCodigo(agora) {
  porta.erros += 1;
  if (porta.erros < CODIGO_ERROS) {
    return { status: 403, corpo: { erro: "código errado", codigo: "errado", restam: CODIGO_ERROS - porta.erros } };
  }
  porta.erros = 0;
  porta.travadoAte = agora + CODIGO_TRAVA;
  liberados.clear();
  console.log("visao: codigo de envio errado 5 vezes; travei o envio por 15 minutos");
  try {
    d.avisarDono?.("🔐 **Alguém errou o código de envio do app 5 vezes.** O envio como CYRON pelo app ficou " +
      "travado por 15 minutos. Se não foi você, troque a senha do Discord e me avise.");
  } catch { /* o aviso não derruba a trava */ }
  return travado();
}

/* A porta do envio: null = pode passar; senão, { status, corpo } da recusa. */
export async function portaDoEnvio(chave, codigo, agora = Date.now()) {
  if (!portaLigada()) return null;
  if (porta.travadoAte > agora) return travado();
  const guardado = await codigoGuardado(agora);
  if (!guardado) return { status: 428, corpo: { erro: "crie o seu código de envio primeiro", codigo: "criar" } };
  const digitado = codigo == null ? "" : String(codigo);
  if (!digitado) {
    return (liberados.get(chave) || 0) > agora ? null : { status: 403, corpo: { erro: "digite o seu código", codigo: "pedir" } };
  }
  if (!conferirCodigo(digitado, guardado)) return errouCodigo(agora);
  porta.erros = 0;
  liberar(chave, agora);
  return null;
}

/* Criar (só quando não existe) ou trocar (pedindo o atual). */
export async function mudarCodigo(chave, corpo, agora = Date.now()) {
  if (!portaLigada() || typeof d.gravarCodigo !== "function") return { status: 404, corpo: { erro: "nao existe" } };
  const acao = String(corpo?.acao || "");
  const novo = String(corpo?.novo ?? "");
  if (acao !== "criar" && acao !== "trocar") return { status: 400, corpo: { erro: "ação desconhecida" } };
  if (!codigoValido(novo)) return { status: 400, corpo: { erro: "o código tem de 4 a 8 números" } };
  if (porta.travadoAte > agora) return travado();
  const guardado = await codigoGuardado(agora);
  if (acao === "criar" && guardado) return { status: 409, corpo: { erro: "já existe um código", codigo: "existe" } };
  if (acao === "trocar") {
    if (!guardado) return { status: 428, corpo: { erro: "crie o seu código de envio primeiro", codigo: "criar" } };
    if (!conferirCodigo(String(corpo?.atual ?? ""), guardado)) return errouCodigo(agora);
  }
  const valor = cifrarCodigo(novo);
  await d.gravarCodigo(valor);
  codigoLembrado = { valor, ate: agora + CODIGO_CACHE };
  porta.erros = 0;
  liberados.clear();
  liberar(chave, agora);
  console.log(`visao: o dono ${acao === "criar" ? "criou" : "trocou"} o codigo de envio`);
  return { status: 200, corpo: await estadoDoCodigo(chave, agora) };
}

/* ---------------- quem esta pedindo ---------------- */

/* Login ja' conferido: hash do token -> { id (ou null se recusado), ate }.
   Guardo o hash, e nao o token, para que nem a memoria do bot carregue o
   login de ninguem. */
const logins = new Map();
const chaveDoLogin = (token) => createHash("sha256").update(token).digest("hex");

/* Erro que vira resposta: o status diz a pagina se vale tentar de novo. */
const recusa = (status, frase) => Object.assign(new Error(frase), { status });

/* O dono do login, ou null se o login nao e' de um dono. Estoura (com status)
   quando nao deu para saber: o Discord nao respondeu, ou o teto de perguntas
   acabou. "Nao sei" nao pode virar "voce nao e' dono" -- era o que acontecia,
   e a pagina, ouvindo "nao e' dono", desistia do ao vivo ate recarregar. */
async function donoDoLogin(token, ip = "?") {
  const chave = chaveDoLogin(token);
  const lembrado = logins.get(chave);
  if (lembrado && lembrado.ate > Date.now()) return lembrado.id;

  if (!podePerguntar(ip)) {
    /* Sob enxurrada, um login que JA' foi conferido como dono continua
       valendo: quem esta atacando nao tranca o dono do lado de fora. O "Sair"
       apaga o login daqui (esquecerLogin), entao isto nao ressuscita login
       devolvido. */
    if (lembrado?.id) return lembrado.id;
    throw recusa(429, "muitas tentativas de entrar agora; espere um minuto");
  }

  const buscar = d.buscar || fetch;
  let usuario = null;
  try {
    const r = await buscar(`${API}/users/@me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) usuario = await r.json();
  } catch (e) {
    console.error("visao: o Discord nao respondeu quem e' o login:", e?.message || e);
    /* Falha de rede nao vira recusa lembrada: o proximo pedido tenta de novo. */
    if (lembrado?.id) return lembrado.id;
    throw recusa(503, "o Discord nao respondeu quem e' voce; tente de novo");
  }
  const id = usuario?.id && await d.ehDono(usuario.id) ? String(usuario.id) : null;
  logins.delete(chave); // reinsere no fim: o mapa fica em ordem de uso
  logins.set(chave, { id, ate: Date.now() + (id ? (d.loginVale ?? LOGIN_VALE) : RECUSA_VALE) });
  /* Cheio: sai primeiro uma recusa, e so' depois um login de dono. Uma
     enxurrada de logins falsos nao empurra o login do dono para fora. */
  while (logins.size > MAX_LOGINS_LEMBRADOS) {
    let sai = logins.keys().next().value;
    for (const [k, v] of logins) if (!v.id) { sai = k; break; }
    logins.delete(sai);
  }
  return id;
}

/* O "Sair" do app. Sem isto o login devolvido ao Discord continuava valendo
   aqui por ate' LOGIN_VALE, porque eu o lembrava. Esquece o login e fecha as
   janelas ao vivo abertas com ele. Nao precisa de login valido: esquecer so'
   custa, no pior caso, uma pergunta a mais ao Discord. */
export function esquecerLogin(token) {
  const chave = chaveDoLogin(token);
  logins.delete(chave);
  liberados.delete(chave);
  for (const s of aoVivo) if (s.chave === chave) s.ws.close(4001, "saiu");
}

/* ---------------- ao vivo ---------------- */

/* As janelas abertas: { ws, dono, canal, viva }. Um Set pequeno -- o dono e'
   uma pessoa, com o celular e o PC no maximo. */
const aoVivo = new Set();

function mandarAoVivo(ws, evento) {
  if (ws.readyState === 1) ws.send(JSON.stringify(evento));
}

/* Repassa um evento do Discord para quem esta olhando aquele canal. So'
   monta a mensagem quando alguem esta olhando: o bot recebe milhares de
   mensagens por dia, e nenhuma delas deve custar nada a mais por causa da
   Visao fechada. */
function avisarCanal(canalId, montar) {
  let evento = null;
  for (const s of aoVivo) {
    if (!s.dono || s.canal !== canalId) continue;
    evento ??= montar();
    if (evento) mandarAoVivo(s.ws, evento);
  }
}

const contar = (teste) => { let n = 0; for (const s of aoVivo) if (teste(s)) n++; return n; };

function conversar(ws, ip = "?") {
  const sessao = { ws, ip, dono: null, chave: null, conferindo: false, canal: null, viva: true };
  aoVivo.add(sessao);
  const prazo = setTimeout(() => { if (!sessao.dono) ws.close(4001, "entre com o Discord"); }, PRAZO_PARA_ENTRAR);
  prazo.unref?.();
  ws.on("pong", () => { sessao.viva = true; });
  ws.on("message", async (bruto) => {
    let pedido;
    try { pedido = JSON.parse(String(bruto)); } catch { return; }
    if (pedido?.tipo === "entrar" && !sessao.dono && !sessao.conferindo) {
      /* O login vai na primeira mensagem, e nao no endereco: endereco
         aparece em log de proxy; mensagem dentro do WebSocket nao. */
      sessao.conferindo = true;
      const token = lerBearer(`Bearer ${String(pedido.token || "")}`);
      let dono = null;
      try { dono = token ? await donoDoLogin(token, sessao.ip) : null; }
      catch { return ws.close(1013, "tente de novo"); } // nao sei quem e': a pagina tenta depois
      if (!dono) return ws.close(4003, "so' quem opera a CYRON");
      /* O teto conta so' janela de dono. Antes contava tambem quem nem tinha
         mandado login, e cinco conexoes de qualquer um trancavam o dono fora. */
      if (contar((s) => s.dono) >= MAX_AO_VIVO) return ws.close(1013, "janelas demais abertas");
      sessao.dono = dono;
      sessao.chave = chaveDoLogin(token);
      clearTimeout(prazo);
      mandarAoVivo(ws, { tipo: "pronto" });
    } else if (pedido?.tipo === "canal" && sessao.dono) {
      sessao.canal = ehId(pedido.c) ? String(pedido.c) : null;
    }
  });
  ws.on("close", () => { clearTimeout(prazo); aoVivo.delete(sessao); });
  ws.on("error", () => { /* o close vem logo depois */ });
}

function ligarAoVivo(servidor) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  servidor.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url || "/", "http://visao");
    /* Navegador sempre manda a origem num WebSocket. Origem de fora fica de
       fora (o login protegeria do mesmo jeito; isto e' a segunda tranca). */
    const origem = req.headers.origin;
    if (url.pathname !== "/visao/ao-vivo" || !origem || !ORIGENS_DA_VISAO.has(origem)) {
      socket.write("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      socket.destroy();
      return;
    }
    /* Quem abriu e ficou parado sem mandar login: o mais antigo sai para dar
       lugar ao novo. Recusar o novo deixaria qualquer um, com cinco conexoes
       paradas, segurar a porta fechada para o dono. */
    for (const s of aoVivo) {
      if (contar((x) => !x.dono && !x.conferindo) < MAX_ESPERANDO) break;
      if (!s.dono && !s.conferindo) { aoVivo.delete(s); s.ws.close(4001, "entre com o Discord"); }
    }
    const ip = ipDe(req);
    wss.handleUpgrade(req, socket, head, (ws) => conversar(ws, ip));
  });

  const batida = setInterval(() => {
    for (const s of aoVivo) {
      if (!s.viva) { s.ws.terminate(); continue; }
      s.viva = false;
      try { s.ws.ping(); } catch { /* o close limpa */ }
    }
  }, BATIDA_AO_VIVO);
  batida.unref?.();
  servidor.on("close", () => { clearInterval(batida); for (const s of aoVivo) s.ws.terminate(); });

  const c = d.client;
  c.on?.("messageCreate", (m) => avisarCanal(m.channelId, () => ({ tipo: "mensagem", mensagem: mensagemParaVisao(m) })));
  /* Edicao de mensagem que o bot nao tinha na memoria chega pela metade
     (partial): sem o texto, a pagina apagaria o que mostra. Essa fica de fora. */
  c.on?.("messageUpdate", (antes, m) => {
    if (m?.partial) return;
    avisarCanal(m.channelId, () => ({ tipo: "editada", mensagem: mensagemParaVisao(m) }));
  });
  c.on?.("messageDelete", (m) => avisarCanal(m.channelId, () => ({ tipo: "apagada", id: m.id })));
}

/* ---------------- o atendimento ---------------- */

function responder(res, status, corpo, cab) {
  res.writeHead(status, cab);
  res.end(corpo === null ? "" : JSON.stringify(corpo));
}

/* Pura. O pedido do app para a memória da IA, conferido: só ações
   conhecidas, id de número, textos no tamanho que o Discord e a busca aceitam. */
const ACOES_DA_MEMORIA = new Set(["apagar", "editar", "ensinar", "ruim", "liberar", "limpar-ruins", "limpar-antigas"]);
export function acaoDaMemoria(corpo) {
  const acao = String(corpo?.acao || "");
  if (!ACOES_DA_MEMORIA.has(acao)) return { erro: "acao desconhecida" };
  const pedido = { acao };
  if (["apagar", "editar", "ruim", "liberar"].includes(acao)) {
    const id = Number(corpo?.id);
    if (!Number.isInteger(id) || id <= 0) return { erro: "resposta invalida" };
    pedido.id = id;
  }
  if (acao === "editar" || acao === "ensinar") {
    const resposta = String(corpo?.resposta || "").trim();
    if (resposta.length < 2 || resposta.length > 1800) return { erro: "a resposta precisa ter de 2 a 1800 letras" };
    pedido.resposta = resposta;
  }
  if (acao === "ensinar") {
    const pergunta = String(corpo?.pergunta || "").trim();
    if (pergunta.length < 4 || pergunta.length > 200) return { erro: "a pergunta precisa ter de 4 a 200 letras" };
    pedido.pergunta = pergunta;
  }
  return pedido;
}

function lerCorpo(req) {
  return new Promise((resolve, reject) => {
    let tamanho = 0;
    const pedacos = [];
    req.on("data", (p) => {
      tamanho += p.length;
      if (tamanho > MAX_CORPO) { reject(new Error("corpo grande demais")); req.destroy(); return; }
      pedacos.push(p);
    });
    req.on("end", () => {
      try { resolve(JSON.parse(Buffer.concat(pedacos).toString("utf8") || "{}")); }
      catch { resolve({}); }
    });
    req.on("error", reject);
  });
}

/* O canal pedido, se for de texto: de um servidor onde a CYRON esta, ou uma DM
   do proprio bot (conversa no privado). Buscar uma DM que nao e' do bot falha
   no Discord e volta null, entao isto nao abre a porta para canal de ninguem. */
async function canalDeTexto(id) {
  if (!ehId(id)) return null;
  const c = d.client.channels.cache.get(id) || await d.client.channels.fetch(id).catch(() => null);
  if (!c?.isTextBased?.()) return null;
  return c.guild || c.type === 1 || c.isDMBased?.() ? c : null;
}

async function atender(req, res) {
  const cab = cabecalhosDaVisao(req.headers.origin);
  if (req.method === "OPTIONS") return responder(res, 204, null, cab);

  const url = new URL(req.url || "/", "http://visao");
  if (url.pathname === "/" || url.pathname === "/saude") return responder(res, 200, { ok: true }, cab);
  if (!url.pathname.startsWith("/visao/")) return responder(res, 404, { erro: "nao existe" }, cab);

  const token = lerBearer(req.headers.authorization);
  if (!token) return responder(res, 401, { erro: "entre com o Discord" }, cab);
  const rota = `${req.method} ${url.pathname}`;
  /* Antes de conferir o login: o app chama isto ao sair, e conferir aqui
     gastaria uma pergunta ao Discord so' para depois esquecer a resposta. */
  if (rota === "POST /visao/sair") {
    esquecerLogin(token);
    return responder(res, 200, { ok: true }, cab);
  }
  let dono;
  try { dono = await donoDoLogin(token, ipDe(req)); }
  catch (e) {
    /* Sem status, o tropeco foi aqui dentro (o banco dos donos, por exemplo):
       a frase dele fica no log, nao vai para quem pediu. */
    if (!e.status) console.error("visao: nao consegui conferir o login:", e?.message || e);
    return responder(res, e.status || 503, { erro: e.status ? e.message : "nao consegui conferir o login agora; tente de novo" }, cab);
  }
  if (!dono) return responder(res, 403, { erro: "este acesso e' so' de quem opera a CYRON" }, cab);

  const c = d.client;

  if (rota === "GET /visao/eu") {
    return responder(res, 200, {
      voce: dono,
      bot: { id: c.user?.id || "", nome: c.user?.tag || c.user?.username || "CYRON", avatar: c.user?.displayAvatarURL?.({ size: 128 }) || "" },
      servidores: c.guilds.cache.size,
    }, cab);
  }

  /* 🔐 o código de envio: o estado (criado? liberado até? travado até?) e
     criar/trocar. Nunca devolve o código nem o que está guardado. */
  if (rota === "GET /visao/codigo") {
    return responder(res, 200, await estadoDoCodigo(chaveDoLogin(token)), cab);
  }
  if (rota === "POST /visao/codigo") {
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const r = await mudarCodigo(chaveDoLogin(token), corpo);
    return responder(res, r.status, r.corpo, cab);
  }

  if (rota === "GET /visao/emojis") {
    return responder(res, 200, { emojis: emojisParaVisao(c.application?.emojis?.cache?.values?.() || []) }, cab);
  }

  if (rota === "GET /visao/servidores") {
    return responder(res, 200, { servidores: servidoresParaVisao(c.guilds.cache) }, cab);
  }

  /* O painel do dono (os numeros do /admin), para a tela web desenhar grafico e
     tabela. So' o dono chega aqui (o gate la' em cima ja' garante). O index.js
     entrega a funcao; se nao entregou, a rota simplesmente nao existe. */
  if (rota === "GET /visao/admin/numeros") {
    if (typeof d.numerosDoDono !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    return responder(res, 200, await d.numerosDoDono(), cab);
  }

  if (rota === "GET /visao/privado") {
    /* Do BANCO quando o index entrega a lista guardada: assim as conversas
       sobrevivem a reinicio (o Discord nao devolve as DMs de um bot ao ligar). */
    if (typeof d.listarPrivados === "function") {
      return responder(res, 200, { conversas: await d.listarPrivados() }, cab);
    }
    /* Sem o banco: so' o que esta no cache desde que o bot ligou. */
    const dms = [...c.channels.cache.values()].filter((ch) => ch.type === 1);
    await Promise.all(dms.map(async (ch) => {
      if (!ch.recipient && ch.recipientId && c.users?.fetch) await c.users.fetch(ch.recipientId).catch(() => {});
    }));
    return responder(res, 200, { conversas: privadosParaVisao(c.channels.cache) }, cab);
  }

  /* O perfil de uma pessoa: a conta, os servidores em comum com a CYRON e o
     que ela tem na CYRON. So' entra se o index entregou a funcao. */
  if (rota === "GET /visao/pessoa") {
    if (typeof d.pessoa !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    const u = url.searchParams.get("u") || "";
    if (!ehId(u)) return responder(res, 400, { erro: "pessoa invalida" }, cab);
    const p = await d.pessoa(u).catch(() => null);
    if (!p) return responder(res, 404, { erro: "nao achei essa pessoa" }, cab);
    return responder(res, 200, p, cab);
  }

  /* As estatisticas de um servidor, para a tela que abre ao toca-lo no app.
     So' entra se o index entregou a funcao (o bot que nao a tem devolve 404,
     e o app so' esconde o painel). */
  if (rota === "GET /visao/servidor") {
    if (typeof d.estatisticasDoServidor !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    const g = url.searchParams.get("g") || "";
    if (!c.guilds.cache.get(g)) return responder(res, 404, { erro: "a CYRON nao esta nesse servidor" }, cab);
    const stats = await d.estatisticasDoServidor(g).catch(() => null);
    if (!stats) return responder(res, 404, { erro: "esse servidor ainda nao tem numeros" }, cab);
    return responder(res, 200, stats, cab);
  }

  if (rota === "GET /visao/canais") {
    const guild = c.guilds.cache.get(url.searchParams.get("g") || "");
    if (!guild) return responder(res, 404, { erro: "a CYRON nao esta nesse servidor" }, cab);
    const eu = guild.members.me || await guild.members.fetchMe().catch(() => null);
    return responder(res, 200, {
      servidor: { id: guild.id, nome: guild.name, icone: guild.iconURL?.({ size: 64 }) || "" },
      canais: canaisParaVisao(guild.channels.cache, eu),
    }, cab);
  }

  if (rota === "GET /visao/mensagens") {
    const canal = await canalDeTexto(url.searchParams.get("c"));
    if (!canal) return responder(res, 404, { erro: "canal nao encontrado" }, cab);
    const antes = url.searchParams.get("antes"), depois = url.searchParams.get("depois");
    const pedido = { limit: MENSAGENS_POR_VEZ, cache: false };
    if (ehId(antes)) pedido.before = antes;
    else if (ehId(depois)) pedido.after = depois;
    let lidas;
    try { lidas = await canal.messages.fetch(pedido); }
    catch (e) {
      /* O motivo de verdade, no log e na tela. Antes qualquer tropeço virava
         "nao tem permissao", e um privado que nunca abria (dono, 08/12: "ela
         sempre manda mensagem mas nunca vejo") ficava sem explicação. */
      const cod = Number(e?.code) || 0, privado = !!canal.isDMBased?.() || canal.type === 1;
      console.error(`visao: o Discord recusou ler ${privado ? "o privado" : "o canal"} ${canal.id}: ${cod || "?"} ${e?.message || e}`);
      return responder(res, 403, { erro: motivoDaLeitura(cod, privado), ...(cod ? { codigo: cod } : {}) }, cab);
    }
    /* O Discord devolve da mais nova para a mais velha; a pagina desenha de
       cima para baixo, como uma conversa. */
    const mensagens = [...lidas.values()].map(mensagemParaVisao).sort((a, b) => a.quando - b.quando);
    return responder(res, 200, {
      canal: { id: canal.id, nome: canal.name || "", servidor: canal.guild?.id || null },
      mensagens,
    }, cab);
  }

  /* "Ler calendário" pelo app: o dono toca no botão de uma mensagem com os
     prints do calendário do jogo, e a CYRON lê (calendario-jogo.js). O index
     entrega a função; sem ela, a rota não existe. */
  if (rota === "POST /visao/calendario") {
    if (typeof d.lerCalendario !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    if (!ehId(corpo?.m)) return responder(res, 400, { erro: "qual mensagem?" }, cab);
    const canal = await canalDeTexto(corpo?.c);
    if (!canal) return responder(res, 404, { erro: "canal nao encontrado" }, cab);
    const msg = await canal.messages.fetch(corpo.m).catch(() => null);
    if (!msg) return responder(res, 404, { erro: "mensagem nao encontrada" }, cab);
    try {
      const r = await d.lerCalendario(msg);
      if (r?.erro) return responder(res, 400, { erro: "essa mensagem nao tem print" }, cab);
      console.log(`visao: o dono ${dono} leu o calendario (${r.prints} prints, ${r.eventos} eventos)`);
      return responder(res, 200, r, cab);
    } catch (e) {
      console.error("visao: nao consegui ler o calendario:", e?.message || e);
      return responder(res, 503, { erro: "nao consegui ler agora; tente de novo" }, cab);
    }
  }

  if (rota === "POST /visao/enviar") {
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const envio = lerEnvio(corpo);
    if (envio.erro) return responder(res, 400, { erro: envio.erro }, cab);
    const canal = await canalDeTexto(envio.canal);
    if (!canal) return responder(res, 404, { erro: "canal nao encontrado" }, cab);
    /* 🔐 O segundo cadeado: sem o código (ou fora dos 10 minutos liberados),
       nada sai. Depois do canal, para um canal errado não gastar tentativa. */
    const barrado = await portaDoEnvio(chaveDoLogin(token), corpo?.codigo);
    if (barrado) return responder(res, barrado.status, barrado.corpo, cab);
    /* O atalho :nome: vira o emoji da CYRON. Emoji ocupa mais letras que o
       atalho: o limite do Discord é conferido DEPOIS da troca. */
    const conteudo = trocarAtalhos(envio.texto, emojisParaVisao(c.application?.emojis?.cache?.values?.() || []));
    if (conteudo.length > MAX_TEXTO) {
      return responder(res, 400, { erro: `com os emojis, a mensagem passa de ${MAX_TEXTO} caracteres` }, cab);
    }
    try {
      /* Mencao a pessoa toca sino, como o dono espera ao escrever @alguem.
         @everyone e cargo, nao: um toque errado no celular nao pode chamar um
         servidor inteiro. */
      const enviada = await canal.send({ content: conteudo, allowedMentions: { parse: ["users"] } });
      const onde = canal.guild ? `#${canal.name} (${canal.guild.name})` : `DM com ${canal.recipient?.username || canal.recipientId || "alguém"}`;
      console.log(`visao: o dono ${dono} falou como a CYRON em ${onde}`);
      /* O registro da vigia: "quem mandou isso?" tem resposta (cyron_vigia). */
      try { d.aoEnviar?.({ dono, canal, enviada }); } catch { /* registro não derruba o envio */ }
      return responder(res, 200, { mensagem: mensagemParaVisao(enviada),
        liberado_ate: (await estadoDoCodigo(chaveDoLogin(token))).liberado_ate || 0 }, cab);
    } catch (e) {
      console.error("visao: nao consegui mandar:", e?.message || e);
      return responder(res, 403, { erro: "a CYRON nao conseguiu falar nesse canal (permissao?)" }, cab);
    }
  }

  /* Ligar/desligar uma função de um servidor pelo app (Fase 2): bandeira,
     níveis ou boas-vindas. Só o dono chega aqui (o gate lá em cima garante). O
     index entrega a função e decide o que pode; sem ela, a rota não existe. */
  if (rota === "POST /visao/funcao") {
    if (typeof d.mudarFuncao !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const g = String(corpo?.g || "");
    if (!c.guilds.cache.get(g)) return responder(res, 404, { erro: "a CYRON nao esta nesse servidor" }, cab);
    const funcao = String(corpo?.funcao || "");
    const ligado = corpo?.ligado === true;
    const r = await d.mudarFuncao(g, funcao, ligado, dono).catch((e) => {
      console.error("visao: nao consegui mudar a funcao:", e?.message || e);
      return { erro: "nao consegui agora; tente de novo", status: 503 };
    });
    if (r?.erro) return responder(res, r.status || 400, { erro: r.erro }, cab);
    console.log(`visao: o dono ${dono} ${ligado ? "ligou" : "desligou"} ${funcao} em ${g}`);
    return responder(res, 200, r, cab);
  }

  /* ---- a IA do privado (dono, 05/12/2026: "uma aba no app com os dados do
     privado... e as ferramentas para administrar"). O index.js entrega as
     funções; o que vem do app é conferido aqui antes de chegar lá. ---- */
  if (rota === "GET /visao/ia") {
    if (typeof d.iaDoPrivado !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    return responder(res, 200, await d.iaDoPrivado(), cab);
  }
  if (rota === "GET /visao/ia/memoria") {
    if (typeof d.memoriaDaIA !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    const q = String(url.searchParams.get("q") || "").slice(0, 60);
    const pagina = Math.max(0, Math.min(100, Number.parseInt(url.searchParams.get("p") || "0", 10) || 0));
    return responder(res, 200, await d.memoriaDaIA({ q, pagina }), cab);
  }
  if (rota === "POST /visao/ia/memoria") {
    if (typeof d.mexerNaMemoria !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const pedido = acaoDaMemoria(corpo);
    if (pedido.erro) return responder(res, 400, { erro: pedido.erro }, cab);
    const r = await d.mexerNaMemoria(pedido).catch((e) => {
      console.error("visao: nao consegui mexer na memoria:", e?.message || e);
      return { erro: "nao consegui agora; tente de novo", status: 503 };
    });
    if (r?.erro) return responder(res, r.status || 400, { erro: r.erro }, cab);
    console.log(`visao: o dono ${dono} fez "${pedido.acao}" na memória da IA`);
    return responder(res, 200, r || { ok: true }, cab);
  }
  if (rota === "POST /visao/ia/ajustes") {
    if (typeof d.ajustarIA !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const ajuste = {};
    if (typeof corpo?.ligada === "boolean") ajuste.ligada = corpo.ligada;
    if (corpo?.por_dia !== undefined) {
      const n = Number(corpo.por_dia);
      if (!Number.isInteger(n) || n < 1 || n > 200) return responder(res, 400, { erro: "perguntas por dia: de 1 a 200" }, cab);
      ajuste.porDia = n;
    }
    if (!Object.keys(ajuste).length) return responder(res, 400, { erro: "nada para mudar" }, cab);
    await d.ajustarIA(ajuste);
    console.log(`visao: o dono ${dono} mudou a IA do privado: ${JSON.stringify(ajuste)}`);
    return responder(res, 200, await d.iaDoPrivado(), cab);
  }

  /* O diagnóstico da CYRON (Fase 3): o que pode estar errado no servidor, cada
     achado com (quando dá) uma ação por botão. Só o dono; só leitura. */
  if (rota === "GET /visao/diagnostico") {
    if (typeof d.diagnostico !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    const g = url.searchParams.get("g") || "";
    if (!c.guilds.cache.get(g)) return responder(res, 404, { erro: "a CYRON nao esta nesse servidor" }, cab);
    const dg = await d.diagnostico(g).catch(() => null);
    if (!dg) return responder(res, 404, { erro: "esse servidor ainda nao esta pronto" }, cab);
    return responder(res, 200, dg, cab);
  }

  /* Uma ação de conserto do diagnóstico (ex.: refazer os webhooks das salas).
     Whitelist no index; devolve o diagnóstico novo. */
  if (rota === "POST /visao/consertar") {
    if (typeof d.consertar !== "function") return responder(res, 404, { erro: "nao existe" }, cab);
    let corpo;
    try { corpo = await lerCorpo(req); }
    catch { return responder(res, 413, { erro: "pedido grande demais" }, cab); }
    const g = String(corpo?.g || "");
    if (!c.guilds.cache.get(g)) return responder(res, 404, { erro: "a CYRON nao esta nesse servidor" }, cab);
    const o = String(corpo?.o || "");
    const r = await d.consertar(g, o, dono).catch((e) => {
      console.error("visao: nao consegui consertar:", e?.message || e);
      return { erro: "nao consegui agora; tente de novo", status: 503 };
    });
    if (r?.erro) return responder(res, r.status || 400, { erro: r.erro }, cab);
    console.log(`visao: o dono ${dono} consertou ${o} em ${g}`);
    return responder(res, 200, r, cab);
  }

  return responder(res, 404, { erro: "nao existe" }, cab);
}
