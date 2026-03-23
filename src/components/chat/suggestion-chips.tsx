'use client';

import { cn } from '@/lib/ui/cn';
import { Button } from '@/components/ui/button';

export interface SuggestionChip {
  label: string;
  message: string;
}

interface SuggestionChipsProps {
  chips: SuggestionChip[];
  onChipClick: (message: string) => void;
  className?: string;
}

export function SuggestionChips({ chips, onChipClick, className }: SuggestionChipsProps) {
  if (chips.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {chips.map((chip) => (
        <Button
          key={chip.label}
          variant="outline"
          size="sm"
          className="rounded-full text-xs"
          onClick={() => onChipClick(chip.message)}
        >
          {chip.label}
        </Button>
      ))}
    </div>
  );
}

export const DEFAULT_DISCOVERY_CHIPS: Record<string, SuggestionChip[]> = {
  en: [
    { label: 'What can you do?', message: 'What can you do?' },
    { label: 'Show my skills', message: 'Show me my installed skills' },
    { label: 'Search marketplace', message: 'Search the marketplace for useful skills' },
  ],
  es: [
    { label: '¿Qué puedes hacer?', message: '¿Qué puedes hacer?' },
    { label: 'Mostrar mis skills', message: 'Muéstrame mis skills instalados' },
    { label: 'Buscar en marketplace', message: 'Busca en el marketplace skills útiles' },
  ],
  fr: [
    { label: 'Que peux-tu faire ?', message: 'Que peux-tu faire ?' },
    { label: 'Mes compétences', message: 'Montre-moi mes compétences installées' },
    { label: 'Chercher sur le marketplace', message: 'Cherche des compétences utiles sur le marketplace' },
  ],
  de: [
    { label: 'Was kannst du?', message: 'Was kannst du?' },
    { label: 'Meine Skills', message: 'Zeige mir meine installierten Skills' },
    { label: 'Marketplace durchsuchen', message: 'Durchsuche den Marketplace nach nützlichen Skills' },
  ],
  pt: [
    { label: 'O que você pode fazer?', message: 'O que você pode fazer?' },
    { label: 'Minhas habilidades', message: 'Mostre minhas habilidades instaladas' },
    { label: 'Buscar no marketplace', message: 'Busque habilidades úteis no marketplace' },
  ],
  ja: [
    { label: '何ができますか？', message: '何ができますか？' },
    { label: 'スキル一覧', message: 'インストール済みのスキルを表示してください' },
    { label: 'マーケットプレイス検索', message: 'マーケットプレイスで便利なスキルを検索してください' },
  ],
  zh: [
    { label: '你能做什么？', message: '你能做什么？' },
    { label: '我的技能', message: '显示我已安装的技能' },
    { label: '搜索市场', message: '在市场中搜索有用的技能' },
  ],
  ko: [
    { label: '무엇을 할 수 있나요?', message: '무엇을 할 수 있나요?' },
    { label: '내 스킬 보기', message: '설치된 스킬을 보여주세요' },
    { label: '마켓플레이스 검색', message: '마켓플레이스에서 유용한 스킬을 검색해주세요' },
  ],
};
