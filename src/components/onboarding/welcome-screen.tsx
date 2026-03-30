'use client';

import { useRef, useState } from 'react';
import { useOnboardingStore } from '@/stores/onboarding-store-context';
import { Button } from '@/components/ui/button';

const WELCOME_COPY: Record<string, { heading: string; subtitle: string; tagline: string; cta: string; noAccount: string; restore: string }> = {
  en: {
    heading: 'Welcome to OS Loop AI',
    subtitle: 'Your local-first AI workspace',
    tagline: 'A private AI assistant that keeps your data on your device. LLM calls use your own API keys — nothing is stored remotely.',
    cta: 'Initialize Workspace',
    noAccount: 'Your data stays local — no sign-up needed.',
    restore: 'Or restore from a backup',
  },
  es: {
    heading: 'Bienvenido a OS Loop AI',
    subtitle: 'Tu espacio de trabajo de IA local',
    tagline: 'Un asistente de IA privado que mantiene tus datos en tu dispositivo. Las llamadas a LLM usan tus propias claves API — nada se almacena remotamente.',
    cta: 'Inicializar espacio',
    noAccount: 'Tus datos se quedan en local — no se necesita registro.',
    restore: 'O restaurar desde una copia de seguridad',
  },
  fr: {
    heading: 'Bienvenue sur OS Loop AI',
    subtitle: 'Votre espace de travail IA local',
    tagline: 'Un assistant IA privé qui garde vos données sur votre appareil. Les appels LLM utilisent vos propres clés API — rien n\'est stocké à distance.',
    cta: 'Initialiser l\'espace',
    noAccount: 'Vos données restent locales — aucune inscription requise.',
    restore: 'Ou restaurer depuis une sauvegarde',
  },
  de: {
    heading: 'Willkommen bei OS Loop AI',
    subtitle: 'Ihr lokaler KI-Arbeitsbereich',
    tagline: 'Ein privater KI-Assistent, der Ihre Daten auf Ihrem Gerät behält. LLM-Aufrufe verwenden Ihre eigenen API-Schlüssel — nichts wird extern gespeichert.',
    cta: 'Arbeitsbereich initialisieren',
    noAccount: 'Ihre Daten bleiben lokal — keine Anmeldung nötig.',
    restore: 'Oder aus einem Backup wiederherstellen',
  },
  pt: {
    heading: 'Bem-vindo ao OS Loop AI',
    subtitle: 'Seu espaço de trabalho de IA local',
    tagline: 'Um assistente de IA privado que mantém seus dados no seu dispositivo. As chamadas LLM usam suas próprias chaves API — nada é armazenado remotamente.',
    cta: 'Inicializar espaço',
    noAccount: 'Seus dados ficam locais — sem necessidade de cadastro.',
    restore: 'Ou restaurar de um backup',
  },
  ja: {
    heading: 'OS Loop AI へようこそ',
    subtitle: 'ローカルファーストのAIワークスペース',
    tagline: 'データをデバイスに保持するプライベートAIアシスタント。LLM呼び出しにはご自身のAPIキーを使用し、外部にデータは保存されません。',
    cta: 'ワークスペースを初期化',
    noAccount: 'データはローカルに保存 — 登録不要。',
    restore: 'またはバックアップから復元',
  },
  zh: {
    heading: '欢迎使用 OS Loop AI',
    subtitle: '本地优先的AI工作空间',
    tagline: '将数据保存在您设备上的私人AI助手。LLM调用使用您自己的API密钥——不会远程存储任何内容。',
    cta: '初始化工作空间',
    noAccount: '数据保存在本地 — 无需注册。',
    restore: '或从备份还原',
  },
  ko: {
    heading: 'OS Loop AI에 오신 것을 환영합니다',
    subtitle: '로컬 우선 AI 워크스페이스',
    tagline: '데이터를 기기에 보관하는 프라이빗 AI 어시스턴트. LLM 호출은 사용자의 API 키를 사용하며, 외부에 데이터가 저장되지 않습니다.',
    cta: '워크스페이스 초기화',
    noAccount: '데이터는 로컬에 보관 — 가입 불필요.',
    restore: '또는 백업에서 복원',
  },
};

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  pt: 'Português',
  ja: '日本語',
  zh: '中文',
  ko: '한국어',
};

const PRIVACY_BADGES = ['Local-first', 'Private by default', 'Your API keys'];

export function WelcomeScreen() {
  const runBootstrap = useOnboardingStore((s) => s.runBootstrap);
  const importWorkspace = useOnboardingStore((s) => s.importWorkspace);
  const detectedLanguage = useOnboardingStore((s) => s.detectedLanguage);
  const setDetectedLanguage = useOnboardingStore((s) => s.setDetectedLanguage);

  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);

  const copy = WELCOME_COPY[detectedLanguage] ?? WELCOME_COPY.en;

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportError(null);
    try {
      await importWorkspace(file);
      window.location.reload();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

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
            disabled={importing}
            data-testid="onboarding-start-button"
          >
            {copy.cta}
          </Button>

          <p className="text-sm text-muted-foreground">
            {copy.noAccount}
          </p>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={importing}
            className="text-sm font-medium text-primary hover:text-primary/80 underline underline-offset-2 transition-colors disabled:opacity-50"
            data-testid="onboarding-import-button"
          >
            {importing ? 'Importing...' : copy.restore}
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".osloop"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
            data-testid="onboarding-import-input"
          />

          {importError && (
            <p className="text-sm text-destructive" role="alert" data-testid="onboarding-import-error">
              {importError}
            </p>
          )}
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

          <label className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
            <select
              value={detectedLanguage}
              onChange={(e) => setDetectedLanguage(e.target.value)}
              className="bg-transparent text-xs text-muted-foreground outline-none cursor-pointer"
              data-testid="detected-language-badge"
            >
              {Object.entries(LANGUAGE_LABELS).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </div>
  );
}
