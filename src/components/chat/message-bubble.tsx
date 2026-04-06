'use client';

import type { ConversationMessage } from '@/types';
import { cn } from '@/lib/ui/cn';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Link from 'next/link';

const markdownComponents: Components = {
  a: ({ children, href, ...props }) => {
    if (href && href.startsWith('/')) {
      return <Link href={href} {...props}>{children}</Link>;
    }
    return (
      <a href={href} {...props} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
};
import { SkillSetupCard } from './skill-setup-card';
import { InlineApprovalCard } from './inline-approval-card';

export function MessageBubble({
  message,
  className,
}: {
  message: ConversationMessage;
  className?: string;
}) {
  const isUser = message.role === 'user';

  return (
    <div
      data-role={message.role}
      className={cn(
        'flex w-full',
        isUser ? 'justify-end' : 'justify-start',
        className,
      )}
    >
      <div
        className={cn(
          'max-w-[80%] rounded-2xl px-4 py-2.5 text-sm',
          isUser
            ? 'bg-primary text-primary-foreground'
            : 'bg-muted text-foreground',
          message.status === 'interrupted' && 'border-l-2 border-amber-500/50',
        )}
      >
        {message.contentBlocks.map((block, i) => {
          switch (block.type) {
            case 'text':
              return isUser
                ? <p key={i}>{block.text}</p>
                : <div key={i} className="prose prose-sm max-w-none break-words overflow-x-auto prose-p:text-inherit prose-headings:text-inherit prose-strong:text-inherit prose-code:text-inherit prose-li:text-inherit prose-a:text-primary prose-blockquote:text-inherit prose-table:text-inherit prose-th:text-inherit prose-td:text-inherit prose-thead:border-border prose-tr:border-border"><Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{block.text}</Markdown></div>;
            case 'tool_activity_reference':
              return (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md bg-blue-100 px-2 py-0.5 text-xs text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                >
                  Tool: {block.toolId}
                </span>
              );
            case 'skill_activity_reference':
              return (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-0.5 text-xs text-purple-800 dark:bg-purple-900 dark:text-purple-200"
                >
                  Skill: {block.skillId}
                </span>
              );
            case 'marketplace_activity_reference':
              return (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900 dark:text-amber-200"
                >
                  Marketplace search
                </span>
              );
            case 'system_note':
              return (
                <p
                  key={i}
                  className={cn(
                    'text-xs italic',
                    block.severity === 'error' && 'text-destructive',
                    block.severity === 'warning' && 'text-amber-600 dark:text-amber-400',
                    block.severity === 'info' && 'text-muted-foreground',
                  )}
                >
                  {block.note}
                </p>
              );
            case 'voice_transcript_reference':
              return (
                <span
                  key={i}
                  className="inline-flex items-center gap-1 rounded-md bg-green-100 px-2 py-0.5 text-xs text-green-800 dark:bg-green-900 dark:text-green-200"
                >
                  Voice transcript
                </span>
              );
            case 'skill_setup_reference':
              return (
                <div key={i} className="mt-2 rounded-lg border border-border bg-card p-3 text-card-foreground">
                  <SkillSetupCard
                    payload={{
                      skillId: block.skillId,
                      skillName: block.skillName,
                      requiredBindings: block.requiredBindings,
                      oauthProviders: block.oauthProviders,
                    }}
                  />
                </div>
              );
            case 'approval_reference':
              return (
                <div key={i} className="mt-2 rounded-lg border border-border bg-card p-3 text-card-foreground">
                  <InlineApprovalCard
                    requestId={block.requestId}
                    runId={block.runId}
                    action={block.action}
                    reason={block.reason}
                    options={block.options}
                    gatedAction={block.gatedAction}
                  />
                </div>
              );
            default:
              return null;
          }
        })}
      </div>
    </div>
  );
}

export function TypingIndicator({ className }: { className?: string }) {
  return (
    <div data-role="assistant" className={cn('flex w-full justify-start', className)}>
      <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-3">
        <div className="flex items-center gap-1">
          <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/40 [animation-delay:0ms]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/40 [animation-delay:150ms]" />
          <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/40 [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

export function StreamingBubble({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  return (
    <div data-role="assistant" className={cn('flex w-full justify-start', className)}>
      <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-2.5 text-sm text-foreground">
        <div className="prose prose-sm max-w-none break-words overflow-x-auto prose-p:text-inherit prose-headings:text-inherit prose-strong:text-inherit prose-code:text-inherit prose-li:text-inherit prose-a:text-primary prose-blockquote:text-inherit prose-table:text-inherit prose-th:text-inherit prose-td:text-inherit prose-thead:border-border prose-tr:border-border"><Markdown remarkPlugins={[remarkGfm]} components={markdownComponents}>{text}</Markdown></div>
        <span className="inline-block h-4 w-1 animate-pulse bg-foreground/50" />
      </div>
    </div>
  );
}
