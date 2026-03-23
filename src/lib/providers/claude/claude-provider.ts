import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmTextChunk,
  PlannerContext,
  AgentDecision,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError, classifyHttpError } from '../provider-error';
import { plannerContextToMessages, DECISION_ARRAY_SCHEMA } from '../context-mapper';
import type { NormalizedMessage } from '../context-mapper';
import { parseDecisionsFromJson } from '../response-parser';
import { readSseStream } from '../sse-reader';

// --- Vendor-local types (not exported) ---

interface ClaudeMessage {
  role: 'user' | 'assistant';
  content: string | ClaudeContentBlock[];
}

interface ClaudeContentBlock {
  type: 'text' | 'tool_use' | 'tool_result';
  text?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: string;
}

interface ClaudeStreamEvent {
  type: string;
  delta?: { type: string; text?: string };
}

interface ClaudeToolDef {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_MAX_TOKENS = 4096;

// --- Provider ---

export class ClaudeProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private readonly baseUrl: string;

  constructor(config: ProviderConfig, getApiKey: () => Promise<string>) {
    this.config = config;
    this.getApiKey = getApiKey;
    this.id = config.id;
    this.name = config.model.displayName;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URLS.claude;

    this.capabilities = {
      streaming: config.model.supportsStreaming,
      functionCalling: config.model.supportsFunctionCalling,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
    };
  }

  async *generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk> {
    const apiKey = await this.getApiKey();
    const { system, messages } = toClaudeRequest(
      plannerContextToMessages(context),
    );

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/messages`,
      {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        body: JSON.stringify({
          model: this.config.model.modelId,
          max_tokens: DEFAULT_MAX_TOKENS,
          system,
          messages,
          stream: true,
        }),
      },
    );

    if (!response.body) {
      throw new ProviderError({
        code: 'network',
        message: 'Response body is null',
        providerId: this.id,
        vendor: 'claude',
      });
    }

    for await (const event of readSseStream(response.body)) {
      const parsed = JSON.parse(event.data) as ClaudeStreamEvent;

      if (
        parsed.type === 'content_block_delta' &&
        parsed.delta?.type === 'text_delta' &&
        parsed.delta.text
      ) {
        yield { content: parsed.delta.text, done: false };
      }

      if (parsed.type === 'message_stop') {
        yield { content: '', done: true };
      }
    }
  }

  async generateDecisions(context: PlannerContext): Promise<AgentDecision[]> {
    const apiKey = await this.getApiKey();
    const { system, messages } = toClaudeRequest(
      plannerContextToMessages(context),
    );

    const emitDecisionsTool: ClaudeToolDef = {
      name: 'emit_decisions',
      description:
        'Emit the array of decisions the agent should execute. Always call this tool with the decisions array.',
      input_schema: {
        type: 'object',
        properties: {
          decisions: DECISION_ARRAY_SCHEMA,
        },
        required: ['decisions'],
      },
    };

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/messages`,
      {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        body: JSON.stringify({
          model: this.config.model.modelId,
          max_tokens: DEFAULT_MAX_TOKENS,
          system,
          messages,
          tools: [emitDecisionsTool],
          tool_choice: { type: 'tool', name: 'emit_decisions' },
        }),
      },
    );

    const body = (await response.json()) as {
      content: Array<{
        type: string;
        name?: string;
        input?: unknown;
      }>;
    };

    const toolUse = body.content?.find(
      (b) => b.type === 'tool_use' && b.name === 'emit_decisions',
    );

    if (!toolUse?.input) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No emit_decisions tool use in Claude response',
        providerId: this.id,
        vendor: 'claude',
      });
    }

    // Extract the decisions array from the wrapper object
    const inputObj =
      typeof toolUse.input === 'string'
        ? JSON.parse(toolUse.input)
        : toolUse.input;
    const decisions = (inputObj as Record<string, unknown>).decisions ?? inputObj;
    const raw = JSON.stringify(decisions);

    return parseDecisionsFromJson(raw, this.id);
  }

  private buildHeaders(apiKey: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': ANTHROPIC_VERSION,
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }

  private async fetchWithErrorHandling(
    url: string,
    init: RequestInit,
  ): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      throw new ProviderError({
        code: 'network',
        message: `Network error calling Claude: ${(err as Error).message}`,
        providerId: this.id,
        vendor: 'claude',
        cause: err,
      });
    }

    if (!response.ok) {
      const bodyText = await response.text();
      const code = classifyHttpError(response.status, bodyText, 'claude');
      throw new ProviderError({
        code,
        message: `Claude API error ${response.status}: ${bodyText.slice(0, 500)}`,
        providerId: this.id,
        httpStatus: response.status,
        vendor: 'claude',
      });
    }

    return response;
  }
}

function toClaudeRequest(normalized: NormalizedMessage[]): {
  system: string;
  messages: ClaudeMessage[];
} {
  let system = '';
  const messages: ClaudeMessage[] = [];

  for (const msg of normalized) {
    if (msg.role === 'system') {
      system = msg.content;
      continue;
    }

    if (msg.role === 'tool_result') {
      const blocks: ClaudeContentBlock[] = [];
      if (msg.toolResults) {
        for (const tr of msg.toolResults) {
          blocks.push({
            type: 'tool_result',
            tool_use_id: tr.callId,
            content: tr.content,
          });
        }
      }
      messages.push({ role: 'user', content: blocks });
      continue;
    }

    if (msg.role === 'assistant' && msg.toolCalls && msg.toolCalls.length > 0) {
      const blocks: ClaudeContentBlock[] = [];
      if (msg.content) {
        blocks.push({ type: 'text', text: msg.content });
      }
      for (const tc of msg.toolCalls) {
        blocks.push({
          type: 'tool_use',
          id: tc.id,
          name: tc.name,
          input: tc.args,
        });
      }
      messages.push({ role: 'assistant', content: blocks });
      continue;
    }

    const role: 'user' | 'assistant' =
      msg.role === 'assistant' ? 'assistant' : 'user';
    messages.push({ role, content: msg.content });
  }

  return { system, messages };
}
