/* Os emojis próprios da CYRON.

   A CYRON escreve com emojis comuns (🌐, 🔔, ✅...). Na hora de mandar a
   mensagem, eles viram os emojis do aplicativo (img/emojis), desenhados no
   estilo dela, muitos animados. Isto acontece num lugar só (vestirCarga, no
   envio para o Discord), então nenhum texto do bot precisa mudar.

   - Só troca o que é da CYRON: o texto da mensagem, a descrição e o valor
     dos campos dos cartões, os textos dos componentes novos e o emoji dos
     botões e menus. Título, rodapé e nome de campo ficam como estão, porque
     o Discord não desenha emoji próprio ali.
   - Nunca troca dentro de `código`, nem pedaço de sequência (bandeira
     arco-íris, tom de pele): o resto ficaria quebrado.
   - Emoji ainda não subido fica o comum. E se a troca fizer o texto passar
     do limite do Discord, aquele texto vai sem trocar.

   Gerado a partir do mapa da repaginada (01/12/2026): 241 emojis viram 215
   emojis próprios. As bandeiras de país ficam de fora: elas são as línguas. */

export const EMOJI_PROPRIO = {
  "🔓": "cy_aberto",
  "⛺": "cy_acampamento",
  "👋": "cy_aceno",
  "🙋": "cy_aceno",
  "📅": "cy_agenda",
  "🗓": "cy_agenda",
  "🦅": "cy_aguia",
  "⚙": "cy_ajustes",
  "⚠": "cy_alerta",
  "🎯": "cy_alvo",
  "🌅": "cy_amanhecer",
  "😊": "cy_amei",
  "🤗": "cy_amei",
  "🔱": "cy_ancora",
  "💍": "cy_anel",
  "🏺": "cy_anfora",
  "📝": "cy_anotar",
  "📡": "cy_antena",
  "📣": "cy_anuncio",
  "📢": "cy_anuncio",
  "🏹": "cy_arco",
  "🌳": "cy_arvore",
  "🔄": "cy_atualizar",
  "⚖": "cy_balanca",
  "🏳": "cy_bandeira",
  "🚩": "cy_bandeira_vermelha",
  "⛵": "cy_barco",
  "🛶": "cy_barco",
  "🔋": "cy_bateria",
  "💋": "cy_beijo",
  "🦋": "cy_borboleta",
  "😄": "cy_brilho",
  "😀": "cy_brilho",
  "✨": "cy_brilhos",
  "🥉": "cy_bronze",
  "🎋": "cy_broto",
  "🐛": "cy_bug",
  "🐞": "cy_bug",
  "🔎": "cy_buscar",
  "🔍": "cy_buscar",
  "🧭": "cy_bussola",
  "🔒": "cy_cadeado",
  "🧰": "cy_caixa",
  "🦀": "cy_caranguejo",
  "✉": "cy_carta",
  "📩": "cy_carta_nova",
  "💳": "cy_cartao",
  "🏠": "cy_casa",
  "🏰": "cy_castelo",
  "🐎": "cy_cavalo",
  "💀": "cy_caveira",
  "☠": "cy_caveira",
  "📲": "cy_celular",
  "✅": "cy_certo",
  "🔥": "cy_chama",
  "📯": "cy_chamado",
  "🔑": "cy_chave",
  "🏁": "cy_chegada",
  "📎": "cy_clipe",
  "🎟": "cy_codigo",
  "🔧": "cy_consertar",
  "💬": "cy_conversa",
  "💜": "cy_coracao",
  "❤": "cy_coracao_vermelho",
  "👑": "cy_coroa",
  "📛": "cy_cracha",
  "⏱": "cy_cronometro",
  "🎲": "cy_dados",
  "📉": "cy_descendo",
  "🕵": "cy_detetive",
  "📆": "cy_dias",
  "💰": "cy_dinheiro",
  "➡": "cy_direita",
  "💿": "cy_disco",
  "⚔": "cy_duelo",
  "🤺": "cy_duelo",
  "❓": "cy_duvida",
  "❔": "cy_duvida",
  "✏": "cy_editar",
  "🤷": "cy_eita",
  "😵": "cy_eita",
  "😶": "cy_eita",
  "🐘": "cy_elefante",
  "📥": "cy_entrada",
  "📤": "cy_envio",
  "☯": "cy_equilibrio",
  "❌": "cy_errado",
  "✍": "cy_escrever",
  "🛡": "cy_escudo",
  "🗡": "cy_espada",
  "⏳": "cy_espera",
  "⌛": "cy_espera",
  "⬅": "cy_esquerda",
  "⭐": "cy_estrela",
  "🎨": "cy_estudio",
  "🏷": "cy_etiqueta",
  "💥": "cy_explosao",
  "🗣": "cy_falar",
  "✖": "cy_fechar",
  "✕": "cy_fechar",
  "🛠": "cy_ferramentas",
  "🎉": "cy_festa",
  "🎬": "cy_filme",
  "📌": "cy_fixar",
  "🌸": "cy_flor",
  "🚀": "cy_foguete",
  "🌿": "cy_folha",
  "🧩": "cy_funcoes",
  "💎": "cy_gema",
  "🌐": "cy_globo",
  "🦸": "cy_heroi",
  "🎖": "cy_honra",
  "🕒": "cy_hora",
  "🕐": "cy_hora",
  "💡": "cy_ideia",
  "🏝": "cy_ilha",
  "🧲": "cy_ima",
  "🖼": "cy_imagem",
  "ℹ": "cy_info",
  "🎮": "cy_jogo",
  "👍": "cy_joinha",
  "📰": "cy_jornal",
  "🎀": "cy_laco",
  "🏮": "cy_lanterna",
  "⏰": "cy_lembrete",
  "🧹": "cy_limpar",
  "🔗": "cy_link",
  "📋": "cy_lista",
  "📖": "cy_livro",
  "🗑": "cy_lixeira",
  "📍": "cy_local",
  "🔜": "cy_logo",
  "💠": "cy_losango",
  "🔷": "cy_losango",
  "🌙": "cy_lua",
  "🪓": "cy_machado",
  "🪵": "cy_madeira",
  "➕": "cy_mais",
  "✋": "cy_mao",
  "🫳": "cy_mao",
  "🗺": "cy_mapa",
  "🔨": "cy_martelo",
  "🏅": "cy_medalha",
  "➖": "cy_menos",
  "🧠": "cy_mente",
  "🎤": "cy_microfone",
  "🔀": "cy_misturar",
  "🪙": "cy_moeda",
  "⛰": "cy_montanha",
  "🗻": "cy_montanha_neve",
  "🏔": "cy_montanha_neve",
  "🔇": "cy_mudo",
  "🌍": "cy_mundo",
  "🌎": "cy_mundo",
  "🌏": "cy_mundo",
  "🎵": "cy_musica",
  "1⃣": "cy_n1",
  "🔟": "cy_n10",
  "2⃣": "cy_n2",
  "3⃣": "cy_n3",
  "❄": "cy_neve",
  "🌫": "cy_nevoa",
  "📊": "cy_numeros",
  "🔢": "cy_numeros_lista",
  "🏗": "cy_obra",
  "👁": "cy_olho",
  "👀": "cy_olho",
  "🌊": "cy_onda",
  "🔮": "cy_orbe",
  "🥇": "cy_ouro",
  "📦": "cy_pacote",
  "💸": "cy_pagamento",
  "🐼": "cy_panda",
  "🎭": "cy_papeis",
  "🤝": "cy_parceria",
  "📁": "cy_pasta",
  "🗂": "cy_pastas",
  "🪨": "cy_pedra",
  "🦶": "cy_pegada",
  "💭": "cy_pensamento",
  "🤔": "cy_pensando",
  "📜": "cy_pergaminho",
  "🎣": "cy_pesca",
  "👤": "cy_pessoa",
  "👥": "cy_pessoas",
  "😂": "cy_piscadinha",
  "🟡": "cy_ponto_amarelo",
  "🔵": "cy_ponto_azul",
  "⚪": "cy_ponto_branco",
  "🟠": "cy_ponto_laranja",
  "⚫": "cy_ponto_preto",
  "🟢": "cy_ponto_verde",
  "🔴": "cy_ponto_vermelho",
  "🚪": "cy_porta",
  "🥈": "cy_prata",
  "🎁": "cy_presente",
  "🚫": "cy_proibido",
  "⛔": "cy_proibido",
  "⏭": "cy_pular",
  "👊": "cy_punho",
  "✊": "cy_punho",
  "⚡": "cy_raio",
  "🌀": "cy_redemoinho",
  "📐": "cy_regua",
  "🔁": "cy_repetir",
  "🔂": "cy_repetir_um",
  "🤖": "cy_robo",
  "🎞": "cy_rolo",
  "🌹": "cy_rosa",
  "🩸": "cy_sangue",
  "🩺": "cy_saude",
  "🔞": "cy_sensivel",
  "🐍": "cy_serpente",
  "🔕": "cy_silencio",
  "🔔": "cy_sino",
  "🚨": "cy_sirene",
  "☀": "cy_sol",
  "📈": "cy_subindo",
  "⬆": "cy_subir",
  "⤴": "cy_subir_canto",
  "🎧": "cy_suporte",
  "🍷": "cy_taca",
  "🖥": "cy_tela",
  "🌩": "cy_tempestade",
  "🏛": "cy_templo",
  "⛩": "cy_templo",
  "✂": "cy_tesoura",
  "💇": "cy_tesoura",
  "🧪": "cy_teste",
  "🔌": "cy_tomada",
  "🌪": "cy_tornado",
  "🍀": "cy_trevo",
  "🛤": "cy_trilha",
  "🏆": "cy_trofeu",
  "📺": "cy_tv",
  "🐻": "cy_urso",
  "🕯": "cy_vela",
  "💨": "cy_vento",
  "↩": "cy_voltar",
  "🗳": "cy_voto",
  "😴": "cy_zzz"
};

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const CHAVES = Object.keys(EMOJI_PROPRIO).sort((a, b) => b.length - a.length);
const ALTERNATIVAS = CHAVES.map((k) => [...k].map((c) => escapar(c) + "\\uFE0F?").join("")).join("|");
const PADRAO = new RegExp(`(?<!\\u200D)(?:${ALTERNATIVAS})(?!\\uFE0F?(?:\\u200D|[\\u{1F3FB}-\\u{1F3FF}]))`, "gu");
const NO_INICIO = new RegExp(`^(?:${ALTERNATIVAS})\\s*`, "u");
const LIMITE = { content: 2000, description: 4096, value: 1024, texto: 4000 };

const nomeDe = (emoji) => EMOJI_PROPRIO[String(emoji).replace(/\uFE0F/g, "")];
const marca = (e) => `<${e.animated ? "a" : ""}:${e.name}:${e.id}>`;

/* Troca os emojis comuns de um texto pelos próprios. achar(nome) devolve
   { id, name, animated } do emoji do aplicativo, ou nada. Pura. */
export function trocarEmojis(texto, achar, limite = Infinity) {
  if (!texto || typeof texto !== "string") return texto;
  const novo = texto.split(/(```[\s\S]*?```|`[^`\n]*`)/).map((parte, i) => (i % 2 ? parte : parte.replace(PADRAO, (m) => {
    const e = achar(nomeDe(m));
    return e ? marca(e) : m;
  }))).join("");
  return novo.length > limite ? texto : novo;
}

/* O caminho de volta, para a CYRON reconhecer uma mensagem que ela mesma
   mandou: "🔔 **Armadilha**" chega no Discord como "<:cy_sino:123> **Armadilha**".
   Quem procura o "🔔 **" no que leu da sala precisa ler por aqui, senão nunca
   acha (a agenda deixou de apagar os avisos velhos na repaginada). O comum de
   cada próprio é o primeiro do mapa (cy_aceno → 👋). Pura. */
const COMUM_DE = {};
for (const [comum, nome] of Object.entries(EMOJI_PROPRIO)) if (!(nome in COMUM_DE)) COMUM_DE[nome] = comum;
export function emojisComuns(texto) {
  if (!texto || typeof texto !== "string") return texto;
  return texto.replace(/<a?:(cy_\w+):\d+>/g, (m, nome) => COMUM_DE[nome] || m);
}

function emojiDoBotao(emoji, achar) {
  if (!emoji || emoji.id || !emoji.name) return emoji;
  const e = achar(nomeDe(emoji.name));
  return e ? { id: e.id, name: e.name, animated: !!e.animated } : emoji;
}

function vestirComponente(c, achar) {
  if (!c || typeof c !== "object") return;
  if (c.type === 2) {
    if (c.emoji) c.emoji = emojiDoBotao(c.emoji, achar);
    else if (typeof c.label === "string") {
      /* "🌐 Traduzir" no rótulo: o emoji vai para o lugar dele no botão, onde o
         Discord desenha emoji próprio (no texto do rótulo, não desenha). */
      const m = c.label.match(NO_INICIO);
      const e = m && c.label.length > m[0].length && achar(nomeDe(m[0].trim()));
      if (e) { c.emoji = { id: e.id, name: e.name, animated: !!e.animated }; c.label = c.label.slice(m[0].length); }
    }
  }
  if (c.type === 3 && Array.isArray(c.options)) for (const o of c.options) if (o && o.emoji) o.emoji = emojiDoBotao(o.emoji, achar);
  if (c.type === 10 && typeof c.content === "string") c.content = trocarEmojis(c.content, achar, LIMITE.texto);
  if (Array.isArray(c.components)) for (const x of c.components) vestirComponente(x, achar);
  if (c.accessory) vestirComponente(c.accessory, achar);
}

const tamanhoDoCartao = (e) => [e.title, e.description, e.footer && e.footer.text, e.author && e.author.name,
  ...(e.fields || []).flatMap((f) => [f && f.name, f && f.value])].reduce((n, s) => n + (typeof s === "string" ? s.length : 0), 0);

/* Veste uma mensagem inteira (o corpo que vai para o Discord). Muda no lugar. */
export function vestirCarga(carga, achar) {
  if (!carga || typeof carga !== "object") return carga;
  if (typeof carga.content === "string") carga.content = trocarEmojis(carga.content, achar, LIMITE.content);
  if (Array.isArray(carga.embeds)) carga.embeds = carga.embeds.map((e) => {
    if (!e || typeof e !== "object") return e;
    const v = { ...e };
    if (typeof v.description === "string") v.description = trocarEmojis(v.description, achar, LIMITE.description);
    if (Array.isArray(v.fields)) v.fields = v.fields.map((f) => (f && typeof f.value === "string" ? { ...f, value: trocarEmojis(f.value, achar, LIMITE.value) } : f));
    return tamanhoDoCartao(v) > 5900 ? e : v;
  });
  if (Array.isArray(carga.components)) for (const c of carga.components) vestirComponente(c, achar);
  return carga;
}

/* Que pedido ao Discord leva mensagem da CYRON: mandar ou editar mensagem num
   canal, responder um comando e os seguimentos da resposta. Webhook de outro
   dono (as cópias das salas espelhadas) fica de fora: ali vai o que as pessoas
   escreveram. Devolve o corpo a vestir, ou null. Pura. */
export function cargaDoPedido(rota, corpo, appId) {
  if (!corpo || Object.prototype.toString.call(corpo) !== "[object Object]") return null;
  const r = String(rota || "");
  if (/^\/interactions\/\d+\/[^/]+\/callback$/.test(r)) {
    if (corpo.type !== 4 && corpo.type !== 7) return null; // 9 = formulário, 8 = autocompletar: só texto puro
    return corpo.data && typeof corpo.data === "object" ? corpo.data : null;
  }
  if (/^\/channels\/\d+\/messages(\/\d+)?$/.test(r)) return corpo;
  if (appId && r.startsWith(`/webhooks/${appId}/`)) return corpo;
  return null;
}
