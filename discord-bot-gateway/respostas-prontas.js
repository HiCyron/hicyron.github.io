/* As respostas prontas da CYRON no privado (dono, 05/12/2026: "gostaria que
 * ela nem gastasse token" / "já deixar um cache pré-feito").
 *
 * Duas coisas, nenhuma passa pela IA:
 *
 * 1. CUMPRIMENTOS: "oi", "obrigado", "tchau" (e o mesmo em 15 línguas) ganham
 *    uma resposta curta na língua de quem escreveu.
 * 2. SEMENTES: as perguntas mais comuns (instalar, trocar a língua, preço...),
 *    escritas de vários jeitos, em português, inglês e espanhol. A resposta em
 *    português é a mesma das DÚVIDAS do roteiro (roteiro.js), para as duas
 *    nunca dizerem coisas diferentes; inglês e espanhol são a tradução dela.
 *
 * O que não bate aqui vai para a memória (o que a IA já respondeu, no banco)
 * e só então para a IA. Os links e os preços não moram aqui: {convite},
 * {suporte}, {site}, {contato}, {preco_pro}, {preco_alianca} e {beta} são
 * trocados pelo index.js, na língua da resposta.
 *
 * A comparação é por trigramas, a mesma conta do pg_trgm do banco: parecido
 * o bastante, mesmo com outras palavras em volta, conta como a mesma pergunta.
 * Arquivo de DADOS e funções puras; sem rede.
 */
import { DUVIDAS } from "./roteiro.js";
import { doCliente } from "./catalogo.js";

/* ---------------- normalizar ---------------- */

/* Minúscula, sem acento, sem pontuação, letras repetidas juntas ("oiii" =
   "oi"). O NFC no fim recompõe o coreano, que o NFD tinha desmontado. */
export function normalizar(texto) {
  return String(texto || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC")
    .replace(/[^\p{L}\p{N}]+/gu, " ").replace(/(\p{L})\1+/gu, "$1").replace(/\s+/g, " ").trim();
}

/* Palavras que não dizem de que a pergunta é. Já normalizadas (sem acento e
   sem letra repetida). */
const NAO_DIZEM = new Set(normalizar([
  "a o os as um uma uns umas de do da dos das no na nos nas em para pra pro por pelo pela com e ou que eu voce vc voces",
  "meu minha meus minhas seu sua seus suas se me te lhe como qual quais quero queria saber posso consigo fazer faz",
  "tem ter ser esta estou isso essa esse aqui ai la cyron bot oi ola funciona funcionam sobre algum alguma favor faco",
  "the an to of in on for with and or i you my your me how what do does can could is it this that please pls want",
  "know work works about some hi hello", "el la los las un una del para por con y yo tu mi mis su sus cual puedo quiero",
  "es esta como funciona hola",
].join(" ")).split(" "));

/* O que importa da pergunta: as palavras que dizem do que ela é. */
export function chaveDaPergunta(texto) {
  return normalizar(texto).split(" ").filter((w) => w.length >= 2 && !NAO_DIZEM.has(w)).join(" ");
}

/* Os trigramas do pg_trgm: cada palavra com dois espaços antes e um depois. */
function trigramas(texto) {
  const t = new Set();
  for (const w of String(texto || "").split(" ").filter(Boolean)) {
    const p = `  ${w} `;
    for (let i = 0; i + 3 <= p.length; i++) t.add(p.slice(i, i + 3));
  }
  return t;
}

/* 0 a 1, a mesma conta do similarity() do pg_trgm. */
export function parecenca(a, b) {
  const ta = trigramas(a), tb = trigramas(b);
  if (!ta.size || !tb.size) return 0;
  let iguais = 0;
  for (const x of ta) if (tb.has(x)) iguais++;
  return iguais / (ta.size + tb.size - iguais);
}

/* ---------------- cumprimentos ---------------- */

export const CUMPRIMENTOS = {
  pt: { oi: ["oi", "ola", "oie", "eae", "eai", "opa", "salve", "bom dia", "boa tarde", "boa noite", "oi tudo bem", "ola tudo bem", "tudo bem", "td bem"],
    obrigado: ["obrigado", "obrigada", "obg", "brigado", "brigada", "valeu", "vlw", "muito obrigado", "muito obrigada", "obrigado mesmo"],
    tchau: ["tchau", "ate mais", "ate logo", "flw", "falou", "xau"],
    respostas: { oi: "Oi! 😊 Como posso te ajudar com a CYRON?", obrigado: "De nada! 😊 Se precisar, é só chamar.", tchau: "Até mais! 👋" } },
  en: { oi: ["hi", "hello", "hey", "hey there", "hi there", "good morning", "good afternoon", "good evening", "yo", "sup", "how are you"],
    obrigado: ["thanks", "thank you", "thx", "ty", "thanks a lot", "thank you so much", "tysm"],
    tchau: ["bye", "goodbye", "see you", "see ya", "cya", "bye bye"],
    respostas: { oi: "Hi! 😊 How can I help you with CYRON?", obrigado: "You're welcome! 😊 Just call me if you need anything.", tchau: "See you! 👋" } },
  es: { oi: ["hola", "buenas", "buenos dias", "buenas tardes", "buenas noches", "que tal", "hola que tal"],
    obrigado: ["gracias", "muchas gracias", "mil gracias"],
    tchau: ["adios", "chao", "hasta luego", "nos vemos"],
    respostas: { oi: "¡Hola! 😊 ¿Cómo puedo ayudarte con CYRON?", obrigado: "¡De nada! 😊 Si necesitas algo, aquí estoy.", tchau: "¡Hasta luego! 👋" } },
  fr: { oi: ["bonjour", "salut", "bonsoir", "coucou"], obrigado: ["merci", "merci beaucoup"], tchau: ["au revoir", "a plus", "bonne journee"],
    respostas: { oi: "Salut ! 😊 Comment je peux t'aider avec CYRON ?", obrigado: "Avec plaisir ! 😊", tchau: "À bientôt ! 👋" } },
  de: { oi: ["hallo", "guten tag", "guten morgen", "guten abend", "servus", "moin"], obrigado: ["danke", "danke schon", "vielen dank"], tchau: ["tschus", "auf wiedersehen", "bis bald"],
    respostas: { oi: "Hallo! 😊 Wie kann ich dir mit CYRON helfen?", obrigado: "Gern geschehen! 😊", tchau: "Bis bald! 👋" } },
  it: { oi: ["ciao", "buongiorno", "buonasera", "salve"], obrigado: ["grazie", "grazie mille"], tchau: ["arrivederci", "a presto"],
    respostas: { oi: "Ciao! 😊 Come posso aiutarti con CYRON?", obrigado: "Prego! 😊", tchau: "A presto! 👋" } },
  tr: { oi: ["merhaba", "selam", "selamlar", "gunaydin", "iyi aksamlar"], obrigado: ["tesekkurler", "tesekkur ederim", "sagol", "sagolun"], tchau: ["gorusuruz", "hosca kal", "bay bay"],
    respostas: { oi: "Merhaba! 😊 CYRON ile ilgili nasıl yardımcı olabilirim?", obrigado: "Rica ederim! 😊", tchau: "Görüşürüz! 👋" } },
  ru: { oi: ["привет", "здравствуйте", "добрый день", "доброе утро", "добрый вечер"], obrigado: ["спасибо", "спасибо большое"], tchau: ["пока", "до свидания"],
    respostas: { oi: "Привет! 😊 Чем могу помочь с CYRON?", obrigado: "Пожалуйста! 😊", tchau: "До встречи! 👋" } },
  ar: { oi: ["مرحبا", "اهلا", "السلام عليكم", "هلا"], obrigado: ["شكرا", "شكرا جزيلا"], tchau: ["مع السلامة", "الى اللقاء"],
    respostas: { oi: "مرحبًا! 😊 كيف أساعدك في CYRON؟", obrigado: "عفوًا! 😊", tchau: "إلى اللقاء! 👋" } },
  ko: { oi: ["안녕", "안녕하세요"], obrigado: ["감사합니다", "고마워", "고마워요", "감사해요"], tchau: ["안녕히 계세요", "잘가", "다음에 봐요"],
    respostas: { oi: "안녕하세요! 😊 CYRON 관련해서 무엇을 도와드릴까요?", obrigado: "천만에요! 😊", tchau: "또 만나요! 👋" } },
  ja: { oi: ["こんにちは", "こんばんは", "おはよう", "おはようございます"], obrigado: ["ありがとう", "ありがとうございます"], tchau: ["さようなら", "またね", "じゃあね"],
    respostas: { oi: "こんにちは！😊 CYRONについて何かお手伝いできますか？", obrigado: "どういたしまして！😊", tchau: "またね！👋" } },
  zh: { oi: ["你好", "您好", "嗨"], obrigado: ["谢谢", "谢谢你", "多谢"], tchau: ["再见", "拜拜"],
    respostas: { oi: "你好！😊 关于 CYRON，有什么可以帮你的吗？", obrigado: "不客气！😊", tchau: "再见！👋" } },
  id: { oi: ["halo", "hai", "selamat pagi", "selamat siang", "selamat malam"], obrigado: ["terima kasih", "makasih", "thanks ya"], tchau: ["dadah", "sampai jumpa"],
    respostas: { oi: "Halo! 😊 Ada yang bisa aku bantu soal CYRON?", obrigado: "Sama-sama! 😊", tchau: "Sampai jumpa! 👋" } },
  vi: { oi: ["xin chao", "chao ban"], obrigado: ["cam on", "cam on ban"], tchau: ["tam biet", "hen gap lai"],
    respostas: { oi: "Xin chào! 😊 Mình có thể giúp gì về CYRON?", obrigado: "Không có gì! 😊", tchau: "Hẹn gặp lại! 👋" } },
  th: { oi: ["สวัสดี", "สวัสดีครับ", "สวัสดีค่ะ"], obrigado: ["ขอบคุณ", "ขอบคุณครับ", "ขอบคุณค่ะ"], tchau: ["ลาก่อน", "บาย"],
    respostas: { oi: "สวัสดี! 😊 มีอะไรให้ช่วยเกี่ยวกับ CYRON ไหม?", obrigado: "ยินดีเสมอ! 😊", tchau: "แล้วพบกันใหม่! 👋" } },
};

const SEM_NOME = (n) => n.replace(/(^| )(cyron|bot)( |$)/g, " ").trim();

/* { idioma, tipo: "oi" | "obrigado" | "tchau", resposta } ou null. Pura. */
export function cumprimento(texto) {
  const n = SEM_NOME(normalizar(texto));
  if (!n || n.length > 40) return null;
  for (const [idioma, c] of Object.entries(CUMPRIMENTOS)) {
    for (const tipo of ["oi", "obrigado", "tchau"]) {
      if (c[tipo].some((f) => normalizar(f) === n)) return { idioma, tipo, resposta: c.respostas[tipo] };
    }
  }
  return null;
}

/* ---------------- sementes: as perguntas comuns ---------------- */

/* A resposta em português de uma DÚVIDA do roteiro, pelo título dela. */
const daDuvida = (titulo) => {
  const d = DUVIDAS.find(([p]) => p === titulo);
  if (!d) throw new Error(`respostas-prontas: não achei a dúvida "${titulo}" no roteiro`);
  return d[1];
};

export const SEMENTES = [
  { assunto: "instalar",
    perguntas: {
      pt: ["como instalar a cyron", "como instalo", "como instalo a cyron no servidor", "como coloco a cyron no meu servidor", "instalar no servidor", "como adicionar o bot", "como adiciono a cyron", "quero instalar a cyron", "link para adicionar a cyron", "como convidar a cyron"],
      en: ["how do i install cyron", "how to add cyron to my server", "how do i add the bot", "invite link", "how do i invite cyron", "add cyron to my server"],
      es: ["como instalar cyron", "como agrego el bot a mi servidor", "como añadir cyron", "link para invitar a cyron", "como invito a cyron"],
    },
    respostas: {
      pt: daDuvida("Como instalar"),
      en: "Open the install link {convite}, pick the server and authorize. You need to be the owner or have the Manage Server permission. I set myself up: I create the 🌐 channel where everyone picks their language and an admin channel with the panel. `/cyron` opens the panel in any channel for anyone with Manage Server. In the panel you choose which channels I translate.",
      es: "Abre el enlace de instalación {convite}, elige el servidor y autoriza. Tienes que ser el dueño o tener el permiso Gestionar servidor. Me instalo sola: creo el canal 🌐 donde cada persona elige su idioma y un canal de administración con el panel. `/cyron` abre el panel en cualquier canal para quien tenga Gestionar servidor. En el panel marcas qué canales traduzco.",
    } },
  { assunto: "idioma",
    perguntas: {
      pt: ["como trocar meu idioma", "como mudar minha lingua", "quero mudar o idioma", "trocar idioma", "como escolho meu idioma", "mudar minha lingua"],
      en: ["how do i change my language", "change language", "how to set my language", "how do i pick my language", "change my language"],
      es: ["como cambio mi idioma", "cambiar idioma", "como elijo mi idioma", "cambiar mi idioma"],
    },
    respostas: {
      pt: daDuvida("Trocar a minha língua"),
      en: "In `/cyron` → 🌐 Language, in any server where I am, or send the word `language` here in DM. You can change it as often as you like.",
      es: "En `/cyron` → 🌐 Idioma, en cualquier servidor donde yo esté, o envía la palabra `idioma` aquí por privado. Puedes cambiarlo cuantas veces quieras.",
    } },
  { assunto: "traduzir",
    perguntas: {
      pt: ["como traduzir uma mensagem", "como traduzo uma mensagem", "como usar a bandeira", "traduzir com bandeira", "como traduzir com a bandeira"],
      en: ["how do i translate a message", "how to translate a message", "how does the flag translation work", "translate with flag", "translate a message"],
      es: ["como traduzco un mensaje", "como traducir un mensaje", "traducir con bandera", "como uso la bandera"],
    },
    respostas: {
      pt: daDuvida("Traduzir uma mensagem solta"),
      en: "React to the message with your country's flag and it arrives translated in your DMs. Or tap and hold the message (on PC, right-click) → Apps → Translate. Under notices there may also be a 🌐 menu to pick the language.",
      es: "Reacciona al mensaje con la bandera de tu país y te llega traducido por privado. O mantén pulsado el mensaje (en PC, clic derecho) → Apps → Translate. Debajo de los avisos también puede haber un menú 🌐 para elegir el idioma.",
    } },
  { assunto: "precos",
    perguntas: {
      pt: ["quanto custa", "qual o preço", "quais sao os planos", "planos e preços", "e pago", "valor do plano", "quanto custa o pro", "e gratis", "e de graça", "tem plano gratis"],
      en: ["how much does it cost", "how much", "what are the plans", "pricing", "is it paid", "price", "is it free", "is cyron free", "free plan"],
      es: ["cuanto cuesta", "cuales son los planes", "precio", "es de pago", "es gratis", "es gratuito", "plan gratis"],
    },
    respostas: {
      pt: daDuvida("Planos e preços"),
      en: "Free, forever: flag translation and the translate button, unlimited. Pro, {preco_pro}: up to 5 languages, 3 copied channels, 🖼️ image and 🎧 voice translation. Alliance, {preco_alianca}: up to 20 languages, 10 copied channels and triple the translation and voice. Monthly, cancel anytime. Free trial: in `/cyron`, the 🎁 button turns on 7 days of Pro (you need to be in the support server). {beta}",
      es: "Gratis, para siempre: traducción por bandera y botón de traducción, sin límite. Pro, {preco_pro}: hasta 5 idiomas, 3 canales copiados, traducción de 🖼️ imágenes y 🎧 audio. Alianza, {preco_alianca}: hasta 20 idiomas, 10 canales copiados y el triple de traducción y audio. Mensual, cancelas cuando quieras. Prueba gratis: en `/cyron`, el botón 🎁 activa 7 días de Pro (tienes que estar en el servidor de soporte). {beta}",
    } },
  { assunto: "pagar",
    perguntas: {
      pt: ["como pagar", "como eu pago", "pagar com pix", "como assinar", "como comprar o plano", "como assino o pro"],
      en: ["how do i pay", "how to pay", "how do i subscribe", "how to buy", "how do i buy pro"],
      es: ["como pago", "como pagar", "como me suscribo", "como comprar el plan"],
    },
    respostas: {
      pt: daDuvida("Como pagar"),
      en: "In Brazil: `/cyron` → ⚙️ Configure → 💠 Pay with Pix; the plan turns on by itself when the Pix lands. Outside Brazil: DM the official contact @tiagosonaglio ({contato}) with the plan and the server name. Only @tiagosonaglio sells CYRON, and he never messages first. Never send payment details in a public chat.",
      es: "En Brasil: `/cyron` → ⚙️ Configurar → 💠 Pagar con Pix; el plan se activa solo cuando cae el Pix. Fuera de Brasil: escribe por privado al contacto oficial @tiagosonaglio ({contato}) con el plan y el nombre del servidor. Solo @tiagosonaglio vende CYRON, y nunca escribe primero. Nunca mandes datos de pago en un chat público.",
    } },
  { assunto: "nao-traduz",
    perguntas: {
      pt: ["a cyron nao esta traduzindo", "nao esta traduzindo", "o bot parou de traduzir", "nao traduz", "por que nao traduz", "parou de traduzir"],
      en: ["cyron is not translating", "not translating", "the bot stopped translating", "why isnt it translating", "stopped translating"],
      es: ["no esta traduciendo", "cyron no traduce", "el bot dejo de traducir", "por que no traduce"],
    },
    respostas: {
      pt: daDuvida("A CYRON não está traduzindo"),
      en: "Check: 1) the channel was selected in `/cyron` → ⚙️ Configure; 2) I have permission to see and write in that channel (and to manage webhooks, for the language rooms); 3) the person already picked their language in the 🌐 channel or with `/mylanguage`. Very short messages (\"ok\", \"lol\", emoji only) I skip on purpose. If it keeps happening, reach the support server.",
      es: "Revisa: 1) el canal está marcado en `/cyron` → ⚙️ Configurar; 2) tengo permiso para ver y escribir en ese canal (y para gestionar webhooks, para las salas por idioma); 3) la persona ya eligió su idioma en el canal 🌐 o con `/mylanguage`. Los mensajes muy cortos (\"ok\", \"jaja\", solo emoji) no los traduzco a propósito. Si sigue pasando, ve al servidor de soporte.",
    } },
  { assunto: "comandos",
    perguntas: {
      pt: ["os comandos nao aparecem", "nao aparece o comando", "cade os comandos", "comando sumiu", "sumiram os comandos"],
      en: ["commands are not showing", "i cant see the commands", "commands missing", "commands disappeared"],
      es: ["no aparecen los comandos", "no veo los comandos", "desaparecieron los comandos"],
    },
    respostas: {
      pt: daDuvida("Os comandos não aparecem"),
      en: "After installing, Discord may take a few minutes to show the commands. `/cyron` is for everyone and has everything; the admin areas (Configure, create event, levels...) only show for people with Manage Server. If they disappeared, install again with the link {convite}: nothing is lost.",
      es: "Después de instalar, Discord puede tardar unos minutos en mostrar los comandos. `/cyron` es de todos y tiene todo; las áreas de administración (Configurar, crear evento, niveles...) solo aparecen para quien tiene Gestionar servidor. Si desaparecieron, instala de nuevo con el enlace {convite}: no se pierde nada.",
    } },
  { assunto: "suporte",
    perguntas: {
      pt: ["como falar com o suporte", "suporte", "servidor de suporte", "contato", "falar com a equipe", "link do suporte"],
      en: ["support", "how do i contact support", "support server", "contact", "talk to the team"],
      es: ["soporte", "como contacto al soporte", "servidor de soporte", "contacto"],
    },
    respostas: {
      pt: daDuvida("Suporte e contato"),
      en: "The support server is {suporte}: there you can ask questions, send suggestions and talk to the team. For the team to set up your server for you, an admin uses `/suporte liberar` (for 1 to 72 hours) and can cut it anytime with `/suporte encerrar`. Official contact: @tiagosonaglio.",
      es: "El servidor de soporte es {suporte}: ahí resuelves dudas, mandas sugerencias y hablas con el equipo. Para que el equipo configure tu servidor por ti, quien administra usa `/suporte liberar` (de 1 a 72 horas) y puede cortarlo cuando quiera con `/suporte encerrar`. Contacto oficial: @tiagosonaglio.",
    } },
  { assunto: "privacidade",
    perguntas: {
      pt: ["voce le minhas mensagens", "privacidade", "meus dados", "voces guardam meus dados", "apagar meus dados", "e seguro"],
      en: ["privacy", "do you read my messages", "my data", "do you store my data", "delete my data", "is it safe"],
      es: ["privacidad", "lees mis mensajes", "mis datos", "guardan mis datos", "borrar mis datos", "es seguro"],
    },
    respostas: {
      pt: daDuvida("Privacidade e meus dados"),
      en: "I don't sell any data. What I keep and for how long is at {site}privacidade.html. To ask for your data to be deleted, talk to the support server or to @tiagosonaglio. This conversation: your question goes to an AI service (Groq) only so I can answer, and stays in my memory for 30 minutes so I can follow up. A general question about CYRON, with no @, link, number or e-mail, may be kept with its answer, without your name or your ID, so I can answer other people right away.",
      es: "No vendo ningún dato. Lo que guardo y por cuánto tiempo está en {site}privacidade.html. Para pedir que borren tus datos, habla en el servidor de soporte o con @tiagosonaglio. Esta conversación: tu pregunta va a un servicio de IA (Groq) solo para que yo responda, y queda en mi memoria 30 minutos para entender la continuación. Una pregunta general sobre CYRON, sin @, enlace, número ni e-mail, puede quedar guardada con su respuesta, sin tu nombre ni tu ID, para responder a otras personas al instante.",
    } },
  { assunto: "remover",
    perguntas: {
      pt: ["como tirar a cyron do servidor", "como remover o bot", "como removo a cyron", "como tiro o bot", "como expulsar a cyron", "desinstalar a cyron", "remover a cyron"],
      en: ["how do i remove cyron", "remove the bot", "how to remove the bot", "uninstall cyron", "kick cyron"],
      es: ["como quito a cyron", "eliminar el bot", "desinstalar cyron", "como saco el bot"],
    },
    respostas: {
      pt: daDuvida("Tirar a CYRON do servidor"),
      en: "Whoever manages the server removes me in Server Settings → Integrations, or by kicking me from the member list. No need to tell anyone.",
      es: "Quien administra el servidor me quita en Ajustes del servidor → Integraciones, o expulsándome de la lista de miembros. No hace falta avisar a nadie.",
    } },
  { assunto: "o-que-faz",
    perguntas: {
      pt: ["o que voce faz", "o que a cyron faz", "quais as funçoes", "como funciona", "quero saber como funciona", "como voce funciona", "pra que serve a cyron"],
      en: ["what can you do", "what does cyron do", "features", "how does it work", "how does cyron work", "what is cyron"],
      es: ["que haces", "que hace cyron", "funciones", "como funciona", "como funciona cyron", "que es cyron"],
    },
    respostas: {
      pt: "Eu faço o servidor falar várias línguas ao mesmo tempo: cada um escreve na sua língua e lê todo mundo na dele.\n1. Quem chega escolhe o idioma no canal 🌐.\n2. Eu copio os canais que você escolher, um por idioma, e traduzo as falas na hora.\n3. Qualquer mensagem também pode ser traduzida reagindo com a bandeira do seu país.\nNo `/cyron` ficam idioma, eventos, diversão, perfil e ajuda. A lista completa está em {site}recursos.html.",
      en: "I make a server speak several languages at once: everyone writes in their language and reads everyone in theirs.\n1. Newcomers pick their language in the 🌐 channel.\n2. I copy the channels you choose, one per language, and translate every message on the spot.\n3. Any message can also be translated by reacting with your country's flag.\n`/cyron` has language, events, fun, profile and help. The full list is at {site}recursos.html.",
      es: "Hago que el servidor hable varios idiomas a la vez: cada uno escribe en su idioma y lee a todos en el suyo.\n1. Quien llega elige su idioma en el canal 🌐.\n2. Copio los canales que elijas, uno por idioma, y traduzco los mensajes al instante.\n3. Cualquier mensaje también se puede traducir reaccionando con la bandera de tu país.\nEn `/cyron` están idioma, eventos, diversión, perfil y ayuda. La lista completa está en {site}recursos.html.",
    } },
];

/* Parecido o bastante para ser a mesma pergunta. Medido nas sementes: abaixo
   disto, "como traduzir uma imagem" já respondia "como traduzir uma mensagem". */
export const LIMIAR_SEMENTE = 0.6;
/* Texto comprido é pergunta com detalhe: vai para a IA, que lê o detalhe. */
export const PRONTA_MAX = 120;

/* Cada frase das sementes, já normalizada (inteira e só a chave). */
const ORDEM_DAS_LINGUAS = ["pt", "en", "es"];
const FRASES_POR_LINGUA = ORDEM_DAS_LINGUAS.flatMap((idioma) => SEMENTES.flatMap((s) =>
  (s.perguntas[idioma] || []).map((f) => ({ s, idioma, inteira: SEM_NOME(normalizar(f)), chave: chaveDaPergunta(f) }))));

/* ---------------- em que língua veio a pergunta ----------------

   (dono, 05/12/2026: "Como eu instalo ?" ganhou a resposta em inglês.)
   "instalo" é mais parecido com o "install" das perguntas em inglês do que
   com "instalar" -- a parecença acha o ASSUNTO, mas não diz a LÍNGUA. Quem
   diz são as palavrinhas em volta: "eu", "meu", "não" só existem em
   português; "how", "my", "the", em inglês. Língua fora destas três (francês,
   turco...) não usa as prontas: a IA responde na língua da pessoa. */
const MARCAS = {
  pt: "eu voce vc voces meu minha meus minhas nao sim um uma uns umas os do da dos das no na nos nas pra com isso esse essa tem quero posso consigo sou estou ta qual quais onde quanto quando pq obrigado faco coloco instalo mudo troco ela ele aqui tudo",
  en: "i you my your the is are do does how what can could where when which it this that to of in on with please thanks want need have an",
  es: "yo mi mis el los las un una puedo quiero cual cuales donde cuanto hay tengo necesito gracias hola del al lo le con cambio elijo agrego traduzco",
  fr: "je mon est les des pour comment quoi combien peux veux installer avec c j l d qu",
  de: "ich wie mein meine ist der die das kann was und nicht bitte ein eine mit",
  it: "io il mio posso cosa che sono voglio grazie gli della per",
  tr: "nasil nasıl ben benim ne nedir kac kaç bu bir ve icin için",
  id: "bagaimana saya aku apa cara berapa bisa tidak yang dan ini itu",
};
const MARCAS_POR_LINGUA = Object.fromEntries(Object.entries(MARCAS).map(([l, t]) => [l, new Set(normalizar(t).split(" "))]));

/* "pt", "en", "es", "outra" (língua que não tem prontas) ou null (não deu
   para saber). Pura. */
export function linguaDaPergunta(texto) {
  const bruto = String(texto || "");
  if (/[^\p{Script=Latin}\p{N}\p{P}\p{S}\s]/u.test(bruto)) return "outra"; // outra escrita: coreano, árabe...
  if (/[ãõç]/i.test(bruto)) return "pt";
  if (/[ñ¿¡]|\b(cómo|qué|cuál|dónde|cuánto)\b/i.test(bruto)) return "es";
  const palavras = normalizar(bruto).split(" ");
  const pontos = Object.entries(MARCAS_POR_LINGUA)
    .map(([l, m]) => [l, palavras.filter((w) => m.has(w)).length])
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  if (!pontos.length || (pontos[1] && pontos[1][1] === pontos[0][1])) return null;
  return ORDEM_DAS_LINGUAS.includes(pontos[0][0]) ? pontos[0][0] : "outra";
}

/* { assunto, idioma, resposta (com os {marcadores}) } ou null. Pura.
   Primeiro pelas palavras que dizem do que é a pergunta (o ASSUNTO), nas
   frases de todas as línguas; a resposta sai na língua da PERGUNTA. Sem dar
   para saber a língua, vale a da frase que bateu (empate fica com o
   português, porque "como instalar" é igual em espanhol). A frase inteira
   só decide quando a pergunta não tem palavra nenhuma que diga do que é
   ("como funciona?"). */
export function semente(texto) {
  const t = String(texto || "").trim();
  if (!t || t.length > PRONTA_MAX) return null;
  const lingua = linguaDaPergunta(t);
  if (lingua === "outra") return null;
  const achou = (f) => {
    const idioma = lingua || f.idioma;
    return { assunto: f.s.assunto, idioma, resposta: f.s.respostas[idioma] };
  };
  const chave = chaveDaPergunta(t);
  if (chave.length >= 4) {
    let melhor = null, nota = 0;
    for (const f of FRASES_POR_LINGUA) {
      if (!f.chave) continue;
      const p = parecenca(chave, f.chave);
      if (p > nota) { nota = p; melhor = f; }
    }
    if (melhor && nota >= LIMIAR_SEMENTE) return achou(melhor);
  }
  const inteira = SEM_NOME(normalizar(t));
  const exata = FRASES_POR_LINGUA.find((f) => f.inteira === inteira && (!lingua || f.idioma === lingua)) ||
    FRASES_POR_LINGUA.find((f) => f.inteira === inteira);
  return exata ? achou(exata) : null;
}

/* ---------------- as funções do catálogo ----------------

   (dono, 05/12/2026: "reduzir o uso da IA o maior possível".) "Como funciona
   o duelo?", "o que é o sorteio?", "how do levels work?": cada função do
   catálogo (catalogo.js) vira resposta pronta -- o nome, o plano, o que ela
   faz e onde fica, em português e inglês, os textos do próprio catálogo (o
   site usa os mesmos). Acha pela PALAVRA do nome: toda palavra que diz do que
   a pergunta é precisa estar no nome de uma função só. Duas funções servem
   ("cargos" está em "Cargos por botão" e em "Níveis... cargos por nível"):
   fica com a que começa pela palavra; empate de novo, a IA decide. Pergunta
   comprida ou com detalhe vai para a IA. */
const PLANO_DA_FUNCAO = {
  pt: { gratis: "grátis", pago: "Pro e Aliança", ambos: "grátis, e mais no pago" },
  en: { gratis: "free", pago: "Pro and Alliance", ambos: "free, more on the paid plans" },
};
/* Palavras que aparecem em toda pergunta sobre o bot e não dizem qual função. */
const GENERICAS = new Set(normalizar("usar uso uso ligar ligo desligar desligo ativar ativo configurar configuro funcao funcoes " +
  "comando comandos servidor ganho ganhar ganha crio criar cria use turn enable setup set feature features command commands server get create make").split(" "));
/* O jeito que as pessoas chamam a função quando não é pelo nome dela. */
const APELIDOS = {
  eventos: "agenda evento lembrete event schedule", niveis: "xp nivel level ranking rank", presenca: "inscricao inscrever signup",
  hora: "horario fuso timezone", duelo: "duel", "herois-no-chat": "cartas carta cards", "boas-vindas": "welcome",
  moderacao: "moderar moderation", figurinhas: "sticker stickers", sorteio: "giveaway", interacoes: "abraco beijo tapa cafune hug kiss",
  "ia-no-privado": "ia ai chatbot",
};
const palavrasDoNome = (nome) => normalizar(nome).split(" ").filter((w) => w.length >= 3 && !NAO_DIZEM.has(w));
export const FUNCOES_PRONTAS = doCliente().map((r) => ({
  chave: r.chave,
  apelidos: normalizar(APELIDOS[r.chave] || "").split(" ").filter(Boolean),
  nomes: { pt: [...palavrasDoNome(r.nome.pt), ...normalizar(APELIDOS[r.chave] || "").split(" ").filter(Boolean)],
    en: [...palavrasDoNome(r.nome.en), ...normalizar(APELIDOS[r.chave] || "").split(" ").filter(Boolean)] },
  respostas: {
    pt: `**${r.nome.pt}** · ${PLANO_DA_FUNCAO.pt[r.plano] || r.plano}\n${r.oque.pt}\n👉 ${r.como.pt}`,
    en: `**${r.nome.en}** · ${PLANO_DA_FUNCAO.en[r.plano] || r.plano}\n${r.oque.en}\n👉 ${r.como.en}`,
  },
}));

/* Uma palavra da pergunta bate com uma do nome pelo começo ("niveis" e
   "nível", "espelho" e "espelhadas"). */
const batePalavra = (p, n) => p === n || (p.length >= 4 && n.length >= 4 &&
  (p.slice(0, 5) === n.slice(0, 5) || n.startsWith(p) || p.startsWith(n)));

/* { assunto, idioma, resposta } ou null. Pura. */
export function funcaoPronta(texto) {
  const t = String(texto || "").trim();
  if (!t || t.length > 80) return null;
  const lingua = linguaDaPergunta(t);
  if (lingua === "outra" || lingua === "es") return null; // o catálogo é em português e inglês
  const apelido = (w) => Object.values(APELIDOS).some((a) => a.split(" ").includes(w));
  const palavras = chaveDaPergunta(t).split(" ").filter((w) => (w.length >= 4 || apelido(w)) && !GENERICAS.has(w));
  if (!palavras.length || palavras.length > 3) return null;
  const linguas = lingua ? [lingua] : ["pt", "en"];
  /* Mais de uma função serve: ganha a do apelido exato ("evento" é a
     Agenda, não o "Evento a partir do print"), depois a que começa com a
     mesma palavra, depois a que começa parecido. Empate: a IA decide. */
  const achadas = [];
  for (const f of FUNCOES_PRONTAS) {
    for (const l of linguas) {
      const nome = f.nomes[l];
      if (!palavras.every((p) => nome.some((n) => batePalavra(p, n)))) continue;
      const nota = palavras.some((p) => f.apelidos.includes(p)) ? 3 : nome[0] === palavras[0] ? 2 : batePalavra(palavras[0], nome[0] || "") ? 1 : 0;
      achadas.push({ f, l, nota });
      break;
    }
  }
  const maior = Math.max(-1, ...achadas.map((a) => a.nota));
  const escolhidas = achadas.filter((a) => a.nota === maior);
  if (escolhidas.length !== 1) return null;
  const { f, l } = escolhidas[0];
  return { assunto: `funcao:${f.chave}`, idioma: l, resposta: f.respostas[l] };
}

/* ---------------- o que pode ir para a memória ---------------- */

/* Só pergunta geral sobre a CYRON entra na memória: sem @, link, número,
   e-mail nem marcação do Discord, e curta. Assim nada que identifique alguém
   fica guardado (nem o nome, nem o ID de quem perguntou: a memória não tem
   essas colunas). Pura. */
/* Nome próprio no meio da frase (com maiúscula) não entra: "o servidor do
   João" identificaria alguém. Estes são os nomes do produto e do Discord. */
const NOMES_QUE_PODEM = new Set(["i", "cyron", "discord", "pix", "pro", "alianca", "alliance", "alianza", "kingshot", "whiteout",
  "survival", "groq", "deepl", "azure", "apps", "translate", "pc", "android", "iphone", "ios", "windows", "mac", "nitro"]);
const SE_APRESENTA = /\b(meu nome|me chamo|eu sou o|eu sou a|sou o|sou a|my name|i am|i'm|mi nombre|me llamo|soy el|soy la)\b/i;

export function podeGuardar(texto) {
  const t = String(texto || "").trim();
  if (t.length < 8 || t.length > 200) return false;
  if (/[@<>#[\]]|https?:|www\.|\d|\S+\.(com|net|org|gg|io|br)\b/i.test(t)) return false;
  if (SE_APRESENTA.test(t)) return false;
  const palavras = t.split(/\s+/);
  if (palavras.length > 25) return false;
  /* Depois da primeira palavra (e de começo de frase), maiúscula é nome. */
  const nome = palavras.some((w, i) => i > 0 && !/[.!?]$/.test(palavras[i - 1]) && /^\p{Lu}/u.test(w) &&
    !NOMES_QUE_PODEM.has(normalizar(w)));
  if (nome) return false;
  return chaveDaPergunta(t).length >= 6;
}
