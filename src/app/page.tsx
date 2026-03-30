'use client';

import { WorkspacePanel } from '@/components/layout/workspace-panel';
import { InspectorPanel } from '@/components/layout/inspector-panel';

export default function Home() {
  return (
    <div className="grid h-full grid-cols-[1fr_320px]">
      <WorkspacePanel />
      <InspectorPanel />
    </div>
  );
}
