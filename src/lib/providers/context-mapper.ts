import type { PlannerContext, ConversationMessage } from '@/types';

export interface NormalizedMessage {
  role: 'system' | 'user' | 'assistant' | 'tool_result';
  content: string;
  toolCalls?: Array<{ id: string; name: string; args: Record<string, unknown> }>;
  toolResults?: Array<{ callId: string; content: string }>;
}

export function plannerContextToMessages(
  context: PlannerContext,
): NormalizedMessage[] {
  const messages: NormalizedMessage[] = [];

  messages.push({
    role: 'system',
    content: buildSystemContent(context),
  });

  for (const turn of context.recentRawTurns) {
    messages.push(mapTurn(turn));
  }

  return messages;
}

function buildSystemContent(context: PlannerContext): string {
  const sections: string[] = [];

  sections.push(context.systemPreamble);

  if (context.policies) {
    sections.push(`## Policies\n${context.policies}`);
  }

  if (context.userModel) {
    sections.push(`## User Model\n${context.userModel}`);
  }

  if (context.activeObjective) {
    sections.push(`## Active Objective\n${context.activeObjective}`);
  }

  if (context.toolSummaries.length > 0) {
    const toolLines = context.toolSummaries
      .map((t) => `- ${t.name}: ${t.description}`)
      .join('\n');
    sections.push(`## Available Tools\n${toolLines}`);
  }

  if (context.skillSummaries.length > 0) {
    const skillLines = context.skillSummaries
      .map((s) => `- ${s.name}: ${s.description}`)
      .join('\n');
    sections.push(`## Available Skills\n${skillLines}`);
  }

  if (context.checkpointSummaries.length > 0) {
    const cpLines = context.checkpointSummaries
      .map((cp) => `[Turns ${cp.turnRangeStart}-${cp.turnRangeEnd}] ${cp.summary}`)
      .join('\n');
    sections.push(`## Conversation History (Checkpoints)\n${cpLines}`);
  }

  if (context.retrievedMemories.length > 0) {
    const memLines = context.retrievedMemories
      .map((m) => `- [${m.category}] ${m.content}`)
      .join('\n');
    sections.push(`## Retrieved Memories\n${memLines}`);
  }

  return sections.join('\n\n');
}

function mapTurn(turn: ConversationMessage): NormalizedMessage {
  const textContent = turn.contentBlocks
    .filter((b) => b.type === 'text')
    .map((b) => (b as { type: 'text'; text: string }).text)
    .join('\n');

  if (turn.role === 'tool') {
    return {
      role: 'tool_result',
      content: textContent,
      toolResults: turn.toolResults?.map((tr) => ({
        callId: tr.toolId,
        content: tr.error ?? JSON.stringify(tr.result),
      })),
    };
  }

  const msg: NormalizedMessage = {
    role: turn.role === 'system' ? 'system' : turn.role === 'assistant' ? 'assistant' : 'user',
    content: textContent,
  };

  if (turn.toolCalls && turn.toolCalls.length > 0) {
    msg.toolCalls = turn.toolCalls.map((tc, i) => ({
      id: `call_${i}`,
      name: tc.toolId,
      args: tc.args,
    }));
  }

  return msg;
}

export const DECISION_ARRAY_SCHEMA: Record<string, unknown> = {
  type: 'array',
  items: {
    anyOf: [
      {
        type: 'object',
        properties: {
          type: { const: 'respond' },
          content: { type: 'string' },
        },
        required: ['type', 'content'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'tool' },
          toolId: { type: 'string' },
          args: { type: 'object' },
        },
        required: ['type', 'toolId', 'args'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'skill' },
          skillId: { type: 'string' },
          args: { type: 'object' },
        },
        required: ['type', 'skillId', 'args'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'self_modify_document' },
          documentType: { type: 'string' },
          patch: { type: 'object' },
        },
        required: ['type', 'documentType', 'patch'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'memory_write' },
          category: { type: 'string' },
          content: { type: 'string' },
          metadata: { type: 'object' },
        },
        required: ['type', 'category', 'content', 'metadata'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'conversation_compact' },
        },
        required: ['type'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'marketplace_search' },
          query: { type: 'string' },
          filters: {},
        },
        required: ['type', 'query'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'skill_install' },
          marketplaceSkillId: { type: 'string' },
        },
        required: ['type', 'marketplaceSkillId'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'skill_generate_local' },
          description: { type: 'string' },
          constraints: { type: 'array', items: { type: 'string' } },
        },
        required: ['type', 'description', 'constraints'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'skill_update_local' },
          skillId: { type: 'string' },
          changes: { type: 'object' },
        },
        required: ['type', 'skillId', 'changes'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'request_approval' },
          action: { type: 'string' },
          reason: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
        },
        required: ['type', 'action', 'reason', 'options'],
      },
      {
        type: 'object',
        properties: {
          type: { const: 'finalize_run' },
        },
        required: ['type'],
      },
    ],
  },
};
