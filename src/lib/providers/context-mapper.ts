import type { PlannerContext, ConversationMessage, NormalizedMessage } from '@/types';

export type { NormalizedMessage } from '@/types';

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

  if (context.currentDocuments) {
    sections.push(context.currentDocuments);
  }

  if (context.userModel) {
    sections.push(`## User Model\n${context.userModel}`);
  }

  if (context.activeObjective) {
    sections.push(`## Active Objective\n${context.activeObjective}`);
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
