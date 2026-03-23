import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
} from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString, ConversationSession, ConversationMessage } from '@/types';

export interface FirstChatDeps {
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function createFirstChat(
  deps: FirstChatDeps,
  agentId: UUIDv7,
  language: string,
): Promise<{ sessionId: UUIDv7; messageId: UUIDv7 }> {
  const { sessionRepo, messageRepo, idGen, tsGen } = deps;
  const now = tsGen();

  const sessionId = idGen();
  const session: ConversationSession = {
    id: sessionId,
    agentId,
    title: WELCOME_TITLES[language] ?? WELCOME_TITLES.en,
    titleSource: 'generated',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
  };
  await sessionRepo.put(session);

  const messageId = idGen();
  const welcomeText = WELCOME_MESSAGES[language] ?? WELCOME_MESSAGES.en;
  const message: ConversationMessage = {
    id: messageId,
    sessionId,
    role: 'assistant',
    contentBlocks: [{ type: 'text', text: welcomeText }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: now,
    updatedAt: now,
    linkedRunId: null,
  };
  await messageRepo.put(message);

  return { sessionId, messageId };
}

const WELCOME_TITLES: Record<string, string> = {
  en: 'Welcome',
  es: 'Bienvenida',
  fr: 'Bienvenue',
  de: 'Willkommen',
  pt: 'Bem-vindo',
  ja: 'ようこそ',
  zh: '欢迎',
  ko: '환영합니다',
};

const WELCOME_MESSAGES: Record<string, string> = {
  en: `Hello! I'm Loop, your personal AI assistant. Your conversations and data stay on this device — I use your API keys to connect to LLM providers, and nothing is stored on external servers.

Before we begin, I'd love to get to know you a little so I can be more helpful:

1. **What should I call you?**
2. **What do you primarily use AI for?** (e.g., coding, writing, research, brainstorming, learning)
3. **How do you prefer I communicate?** (e.g., concise and direct, detailed and thorough, casual and friendly)

Feel free to answer any or all of these — or just start chatting and I'll adapt as we go!`,

  es: `¡Hola! Soy Loop, tu asistente personal de inteligencia artificial. Tus conversaciones y datos se quedan en este dispositivo — uso tus claves API para conectar con proveedores de LLM, y nada se almacena en servidores externos.

Antes de comenzar, me encantaría conocerte un poco para poder ayudarte mejor:

1. **¿Cómo te gustaría que te llame?**
2. **¿Para qué usas principalmente la IA?** (por ejemplo, programación, escritura, investigación, lluvia de ideas, aprendizaje)
3. **¿Cómo prefieres que me comunique?** (por ejemplo, conciso y directo, detallado y completo, casual y amigable)

¡Siéntete libre de responder cualquiera o todas estas preguntas, o simplemente empieza a chatear y me adaptaré sobre la marcha!`,

  fr: `Bonjour ! Je suis Loop, votre assistant IA personnel. Vos conversations et données restent sur cet appareil — j'utilise vos clés API pour me connecter aux fournisseurs LLM, et rien n'est stocké sur des serveurs externes.

Avant de commencer, j'aimerais mieux vous connaître pour vous aider efficacement :

1. **Comment dois-je vous appeler ?**
2. **Pourquoi utilisez-vous principalement l'IA ?** (ex : programmation, rédaction, recherche, brainstorming, apprentissage)
3. **Comment préférez-vous que je communique ?** (ex : concis et direct, détaillé et approfondi, décontracté et amical)

N'hésitez pas à répondre à une ou toutes ces questions, ou commencez simplement à discuter !`,

  de: `Hallo! Ich bin Loop, Ihr persönlicher KI-Assistent. Ihre Gespräche und Daten bleiben auf diesem Gerät — ich verwende Ihre API-Schlüssel zur Verbindung mit LLM-Anbietern, und nichts wird auf externen Servern gespeichert.

Bevor wir beginnen, würde ich Sie gerne ein wenig kennenlernen, um Ihnen besser helfen zu können:

1. **Wie soll ich Sie nennen?**
2. **Wofür nutzen Sie KI hauptsächlich?** (z.B. Programmierung, Schreiben, Recherche, Brainstorming, Lernen)
3. **Wie bevorzugen Sie meine Kommunikation?** (z.B. knapp und direkt, ausführlich und gründlich, locker und freundlich)

Beantworten Sie gerne eine oder alle Fragen — oder legen Sie einfach los!`,

  pt: `Olá! Eu sou o Loop, seu assistente pessoal de IA. Suas conversas e dados ficam neste dispositivo — uso suas chaves API para conectar com provedores de LLM, e nada é armazenado em servidores externos.

Antes de começarmos, gostaria de te conhecer um pouco para poder ajudar melhor:

1. **Como gostaria que eu te chamasse?**
2. **Para que você usa IA principalmente?** (ex: programação, escrita, pesquisa, brainstorming, aprendizado)
3. **Como prefere que eu me comunique?** (ex: conciso e direto, detalhado e completo, casual e amigável)

Fique à vontade para responder qualquer uma ou todas essas perguntas, ou simplesmente comece a conversar!`,

  ja: `こんにちは！Loopです。あなた専用のAIアシスタントです。会話やデータはこのデバイスに保存されます。LLMプロバイダーへの接続にはご自身のAPIキーを使用し、外部サーバーには何も保存されません。

始める前に、より良いサポートができるよう少しお聞きしたいことがあります：

1. **何とお呼びすればよいですか？**
2. **AIを主に何に使っていますか？**（例：プログラミング、執筆、リサーチ、ブレインストーミング、学習）
3. **どのようなコミュニケーションスタイルがお好みですか？**（例：簡潔で直接的、詳細で丁寧、カジュアルでフレンドリー）

どれでもお気軽にお答えください。または、そのままチャットを始めていただければ、自然に適応していきます！`,

  zh: `你好！我是Loop，你的个人AI助手。你的对话和数据保存在此设备上——我使用你的API密钥连接LLM提供商，不会在外部服务器上存储任何内容。

在我们开始之前，我想稍微了解你一下，以便更好地帮助你：

1. **我应该怎么称呼你？**
2. **你主要用AI做什么？**（例如：编程、写作、研究、头脑风暴、学习）
3. **你希望我如何交流？**（例如：简洁直接、详细全面、轻松友好）

随意回答任何一个或所有问题，或者直接开始聊天，我会逐渐适应！`,

  ko: `안녕하세요! 저는 Loop, 당신의 개인 AI 어시스턴트입니다. 대화와 데이터는 이 기기에 저장됩니다 — LLM 제공자 연결에 사용자의 API 키를 사용하며, 외부 서버에는 아무것도 저장되지 않습니다.

시작하기 전에, 더 잘 도와드릴 수 있도록 몇 가지 여쭤보고 싶습니다:

1. **어떻게 불러드릴까요?**
2. **AI를 주로 무엇에 사용하시나요?** (예: 코딩, 글쓰기, 연구, 브레인스토밍, 학습)
3. **어떤 소통 방식을 선호하시나요?** (예: 간결하고 직접적, 상세하고 철저한, 캐주얼하고 친근한)

어떤 질문이든 편하게 답해주시거나, 바로 대화를 시작하시면 제가 맞춰가겠습니다!`,
};
