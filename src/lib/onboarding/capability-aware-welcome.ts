import type { RuntimeCapabilitySnapshot, CapabilityEntry } from '@/lib/runtime/runtime-capability-snapshot';

export interface CapabilitySummary {
  active: Array<{ name: string; detail: string }>;
  notConfigured: Array<{ name: string; setupHint: string }>;
  skillCount: number;
  toolCount: number;
}

const CAPABILITY_KEYS: Array<keyof Pick<
  RuntimeCapabilitySnapshot,
  'llmProvider' | 'voice' | 'memory' | 'vault' | 'scheduler' | 'marketplace' | 'sync'
>> = ['llmProvider', 'voice', 'memory', 'vault', 'scheduler', 'marketplace', 'sync'];

export function buildCapabilitySummary(snapshot: RuntimeCapabilitySnapshot): CapabilitySummary {
  const active: CapabilitySummary['active'] = [];
  const notConfigured: CapabilitySummary['notConfigured'] = [];

  for (const key of CAPABILITY_KEYS) {
    const entry: CapabilityEntry = snapshot[key];
    if (entry.state === 'active') {
      active.push({ name: entry.name, detail: entry.detail });
    } else if (entry.state === 'not_configured') {
      notConfigured.push({ name: entry.name, setupHint: entry.detail });
    }
  }

  return {
    active,
    notConfigured,
    skillCount: snapshot.skills.length,
    toolCount: snapshot.tools.length,
  };
}

export function buildWelcomeMessage(language: string): string {
  return WELCOME_MESSAGES[language] ?? WELCOME_MESSAGES.en;
}

const WELCOME_MESSAGES: Record<string, string> = {
  en: `Hi. I'm Loop.

I'll be your agent inside OS Loop AI — I can help you think, organize, automate tasks, and gradually adapt to the way you work.

Before we start, I'd like to get to know you a little better so I can personalize how I work with you.

- What name would you like me to use for you?
- What would you mainly like to use me for?
- Do you prefer me to be more direct and brief, or more detailed and explanatory?

Feel free to answer one, two, or all three. And if you'd rather just dive in, that's fine too — I'll adapt as we go.`,

  es: `Hola. Soy Loop.

Voy a ser tu agente dentro de OS Loop AI — puedo ayudarte a pensar, organizar, automatizar tareas y adaptarme poco a poco a tu forma de trabajar.

Antes de empezar, me gustaría conocerte un poco mejor para personalizar cómo trabajo contigo.

- ¿Qué nombre quieres que use para dirigirme a ti?
- ¿Para qué te gustaría usarme principalmente?
- ¿Prefieres que sea más directo y breve, o más detallado y explicativo?

Si quieres, responde una, dos o las tres. Y si prefieres empezar directamente, también está bien: me iré adaptando sobre la marcha.`,

  fr: `Salut. Je suis Loop.

Je serai ton agent au sein d'OS Loop AI — je peux t'aider à réfléchir, organiser, automatiser des tâches et m'adapter progressivement à ta façon de travailler.

Avant de commencer, j'aimerais mieux te connaître pour personnaliser ma façon de travailler avec toi.

- Quel nom aimerais-tu que j'utilise pour toi ?
- Pour quoi aimerais-tu principalement m'utiliser ?
- Tu préfères que je sois plus direct et bref, ou plus détaillé et explicatif ?

N'hésite pas à répondre à une, deux ou aux trois questions. Et si tu préfères commencer directement, pas de souci — je m'adapterai au fil du temps.`,

  de: `Hi. Ich bin Loop.

Ich werde dein Agent in OS Loop AI sein — ich kann dir beim Denken, Organisieren und Automatisieren von Aufgaben helfen und mich nach und nach an deine Arbeitsweise anpassen.

Bevor wir loslegen, würde ich dich gerne etwas besser kennenlernen, um meine Arbeitsweise für dich zu personalisieren.

- Welchen Namen soll ich für dich verwenden?
- Wofür möchtest du mich hauptsächlich nutzen?
- Bevorzugst du es eher direkt und knapp, oder ausführlich und erklärend?

Beantworte gerne eine, zwei oder alle drei Fragen. Und wenn du lieber gleich loslegen möchtest, ist das auch in Ordnung — ich passe mich unterwegs an.`,

  pt: `Oi. Eu sou o Loop.

Vou ser seu agente dentro do OS Loop AI — posso te ajudar a pensar, organizar, automatizar tarefas e me adaptar aos poucos ao seu jeito de trabalhar.

Antes de começar, gostaria de te conhecer um pouco melhor para personalizar como trabalho com você.

- Que nome gostaria que eu usasse para me dirigir a você?
- Para que gostaria de me usar principalmente?
- Prefere que eu seja mais direto e breve, ou mais detalhado e explicativo?

Fique à vontade para responder uma, duas ou as três. E se preferir começar direto, tudo bem também — vou me adaptando ao longo do caminho.`,

  ja: `こんにちは。Loopです。

OS Loop AIであなたのエージェントになります。考えを整理したり、タスクを自動化したり、少しずつあなたの働き方に合わせていくことができます。

始める前に、あなたのことを少し教えていただけると、より良いサポートができます。

- 何とお呼びすればいいですか？
- 主にどんなことに使いたいですか？
- 簡潔で端的なスタイルと、詳しく丁寧なスタイル、どちらがお好みですか？

一つだけでも、全部でも、お気軽にどうぞ。すぐに始めたい場合は、そのままどうぞ — 使いながら合わせていきます。`,

  zh: `你好，我是 Loop。

我将作为你在 OS Loop AI 中的智能助手——可以帮你思考、整理、自动化任务，并逐渐适应你的工作方式。

在开始之前，我想稍微了解一下你，以便个性化我的工作方式。

- 你希望我怎么称呼你？
- 你主要想用我来做什么？
- 你更喜欢简洁直接的风格，还是详细解释的风格？

你可以回答一个、两个或全部三个问题。如果你想直接开始也没问题——我会边用边适应。`,

  ko: `안녕하세요. Loop입니다.

OS Loop AI에서 당신의 에이전트가 되겠습니다 — 생각 정리, 업무 자동화, 그리고 당신의 작업 방식에 점차 적응하는 데 도움을 드릴 수 있습니다.

시작하기 전에, 함께 일하는 방식을 맞춤화하기 위해 몇 가지 알고 싶습니다.

- 어떤 이름으로 불러드릴까요?
- 주로 어떤 용도로 사용하고 싶으신가요?
- 간결하고 직접적인 스타일과 상세하고 설명적인 스타일 중 어떤 걸 선호하시나요?

하나만 답해도, 전부 답해도 괜찮습니다. 바로 시작하고 싶으시다면 그것도 좋습니다 — 사용하면서 맞춰가겠습니다.`,
};
