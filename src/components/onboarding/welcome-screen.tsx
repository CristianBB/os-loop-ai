'use client';

import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Button } from '@/components/ui/button';

const WELCOME_COPY: Record<string, { heading: string; subtitle: string; tagline: string; cta: string; noAccount: string }> = {
  en: {
    heading: 'Welcome to OS Loop AI',
    subtitle: 'Your local-first AI workspace',
    tagline: 'A private AI assistant that runs entirely on your device. No cloud required. Your data never leaves this browser.',
    cta: 'Initialize Workspace',
    noAccount: 'Everything runs locally — no sign-up needed.',
  },
  es: {
    heading: 'Bienvenido a OS Loop AI',
    subtitle: 'Tu espacio de trabajo de IA local',
    tagline: 'Un asistente de IA privado que se ejecuta completamente en tu dispositivo. Sin nube. Tus datos nunca salen de este navegador.',
    cta: 'Inicializar espacio',
    noAccount: 'Todo se ejecuta localmente — no se necesita registro.',
  },
  fr: {
    heading: 'Bienvenue sur OS Loop AI',
    subtitle: 'Votre espace de travail IA local',
    tagline: 'Un assistant IA privé qui fonctionne entièrement sur votre appareil. Pas de cloud. Vos données ne quittent jamais ce navigateur.',
    cta: 'Initialiser l\'espace',
    noAccount: 'Tout fonctionne localement — aucune inscription requise.',
  },
  de: {
    heading: 'Willkommen bei OS Loop AI',
    subtitle: 'Ihr lokaler KI-Arbeitsbereich',
    tagline: 'Ein privater KI-Assistent, der vollständig auf Ihrem Gerät läuft. Keine Cloud. Ihre Daten verlassen diesen Browser nie.',
    cta: 'Arbeitsbereich initialisieren',
    noAccount: 'Alles läuft lokal — keine Anmeldung nötig.',
  },
  pt: {
    heading: 'Bem-vindo ao OS Loop AI',
    subtitle: 'Seu espaço de trabalho de IA local',
    tagline: 'Um assistente de IA privado que roda inteiramente no seu dispositivo. Sem nuvem. Seus dados nunca saem deste navegador.',
    cta: 'Inicializar espaço',
    noAccount: 'Tudo funciona localmente — sem necessidade de cadastro.',
  },
  ja: {
    heading: 'OS Loop AI へようこそ',
    subtitle: 'ローカルファーストのAIワークスペース',
    tagline: 'デバイス上で完全に動作するプライベートAIアシスタント。クラウド不要。データはこのブラウザから出ません。',
    cta: 'ワークスペースを初期化',
    noAccount: 'すべてローカルで動作 — 登録不要。',
  },
  zh: {
    heading: '欢迎使用 OS Loop AI',
    subtitle: '本地优先的AI工作空间',
    tagline: '完全在您的设备上运行的私人AI助手。无需云端。您的数据永远不会离开此浏览器。',
    cta: '初始化工作空间',
    noAccount: '一切在本地运行 — 无需注册。',
  },
  ko: {
    heading: 'OS Loop AI에 오신 것을 환영합니다',
    subtitle: '로컬 우선 AI 워크스페이스',
    tagline: '기기에서 완전히 실행되는 프라이빗 AI 어시스턴트. 클라우드 불필요. 데이터는 이 브라우저를 떠나지 않습니다.',
    cta: '워크스페이스 초기화',
    noAccount: '모든 것이 로컬에서 실행 — 가입 불필요.',
  },
};

const PRIVACY_BADGES = ['Local-first', 'Private by default', 'No cloud'];

export function WelcomeScreen() {
  const runBootstrap = useOnboardingStore((s) => s.runBootstrap);
  const detectedLanguage = useOnboardingStore((s) => s.detectedLanguage);

  const copy = WELCOME_COPY[detectedLanguage] ?? WELCOME_COPY.en;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-accent/10 p-4 sm:p-8">
      <div className="mx-auto max-w-lg text-center space-y-8 motion-safe:animate-[fade-in_500ms_ease-out]">
        <div className="space-y-3">
          <div
            className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border border-primary/15 bg-primary/5 motion-safe:animate-[scale-in_400ms_ease-out]"
            aria-hidden="true"
          >
            <span className="font-mono text-2xl font-bold text-primary">OS</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-foreground">
            {copy.heading}
          </h1>
          <p className="text-sm font-medium uppercase tracking-widest text-muted-foreground">
            {copy.subtitle}
          </p>
          <p className="text-base sm:text-lg text-muted-foreground leading-relaxed mt-2">
            {copy.tagline}
          </p>
        </div>

        <div className="space-y-4 motion-safe:animate-[fade-in-up_400ms_ease-out_200ms_both]">
          <Button
            size="lg"
            className="w-full text-lg py-6 active:scale-[0.98] transition-transform duration-150"
            onClick={runBootstrap}
            data-testid="onboarding-start-button"
          >
            {copy.cta}
          </Button>

          <p className="text-sm text-muted-foreground">
            {copy.noAccount}
          </p>
        </div>

        <div className="space-y-3 pt-2 motion-safe:animate-[fade-in-up_400ms_ease-out_400ms_both]">
          <div
            className="flex flex-wrap items-center justify-center gap-2"
            data-testid="privacy-badges"
          >
            {PRIVACY_BADGES.map((badge) => (
              <span
                key={badge}
                className="inline-flex items-center rounded-full border bg-accent px-2.5 py-1 text-xs text-muted-foreground"
              >
                {badge}
              </span>
            ))}
          </div>

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-muted-foreground"
            data-testid="detected-language-badge"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
            {detectedLanguage.toUpperCase()}
          </span>
        </div>
      </div>
    </div>
  );
}
