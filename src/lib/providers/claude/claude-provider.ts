import type {
  LlmProvider,
  LlmProviderCapabilities,
  LlmResponse,
  LlmResponseChunk,
  ToolDefinition,
  ToolCallRequest,
  NormalizedMessage,
  StructuredOutputSchema,
} from '@/types';
import type { ProviderConfig } from '../provider-config';
import { DEFAULT_BASE_URLS } from '../provider-config';
import { ProviderError, classifyHttpError } from '../provider-error';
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
  content_block?: { type: string; id?: string; name?: string };
  delta?: { type: string; text?: string; partial_json?: string };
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
      structuredOutput: config.model.supportsStructuredOutput ?? false,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
    };
  }

  async generateResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): Promise<LlmResponse> {
    const apiKey = await this.getApiKey();
    const { system, messages: claudeMessages } = toClaudeRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const claudeTools: ClaudeToolDef[] = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
    }));

    const body: Record<string, unknown> = {
      model: this.config.model.modelId,
      max_tokens: DEFAULT_MAX_TOKENS,
      system,
      messages: claudeMessages,
    };

    if (claudeTools.length > 0) {
      body.tools = claudeTools;
    }

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/messages`,
      {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        body: JSON.stringify(body),
      },
    );

    const result = (await response.json()) as {
      content: Array<{
        type: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
      stop_reason: string;
    };

    let textContent: string | null = null;
    const toolCalls: ToolCallRequest[] = [];

    for (const block of result.content ?? []) {
      if (block.type === 'text' && block.text) {
        textContent = (textContent ?? '') + block.text;
      } else if (block.type === 'tool_use' && block.id && block.name) {
        toolCalls.push({
          id: block.id,
          name: block.name,
          args: block.input ?? {},
        });
      }
    }

    const stopReason = result.stop_reason === 'tool_use' ? 'tool_use' : 'end_turn';
    return { textContent, toolCalls, stopReason };
  }

  async *generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const apiKey = await this.getApiKey();
    const { system, messages: claudeMessages } = toClaudeRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const claudeTools: ClaudeToolDef[] = tools.map((t) => ({
      name: t.name,
      description: t.description,
      input_schema: t.inputSchema,
    }));

    const body: Record<string, unknown> = {
      model: this.config.model.modelId,
      max_tokens: DEFAULT_MAX_TOKENS,
      system,
      messages: claudeMessages,
      stream: true,
    };

    if (claudeTools.length > 0) {
      body.tools = claudeTools;
    }

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/messages`,
      {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        body: JSON.stringify(body),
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

    // Track active content blocks by index
    let activeToolCallId = '';
    let stopReason: 'end_turn' | 'tool_use' = 'end_turn';

    for await (const event of readSseStream(response.body)) {
      const parsed = JSON.parse(event.data) as ClaudeStreamEvent;

      if (parsed.type === 'content_block_start') {
        const block = (parsed as unknown as { content_block: { type: string; id?: string; name?: string } }).content_block;
        if (block?.type === 'tool_use' && block.id && block.name) {
          activeToolCallId = block.id;
          yield { type: 'tool_call_start', callId: block.id, name: block.name };
        }
      } else if (parsed.type === 'content_block_delta') {
        if (parsed.delta?.type === 'text_delta' && parsed.delta.text) {
          yield { type: 'text_delta', content: parsed.delta.text };
        } else if (parsed.delta?.type === 'input_json_delta' && parsed.delta.partial_json) {
          yield { type: 'tool_call_delta', callId: activeToolCallId, argsFragment: parsed.delta.partial_json };
        }
      } else if (parsed.type === 'content_block_stop') {
        if (activeToolCallId) {
          yield { type: 'tool_call_end', callId: activeToolCallId };
          activeToolCallId = '';
        }
      } else if (parsed.type === 'message_delta') {
        const delta = (parsed as unknown as { delta: { stop_reason?: string } }).delta;
        if (delta?.stop_reason === 'tool_use') {
          stopReason = 'tool_use';
        }
      } else if (parsed.type === 'message_stop') {
        break;
      }
    }

    yield { type: 'done', stopReason };
  }

  async generateStructuredResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    outputSchema: StructuredOutputSchema,
  ): Promise<Record<string, unknown>> {
    const apiKey = await this.getApiKey();
    const { system, messages: claudeMessages } = toClaudeRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const body: Record<string, unknown> = {
      model: this.config.model.modelId,
      max_tokens: DEFAULT_MAX_TOKENS,
      system,
      messages: claudeMessages,
      output_config: {
        format: {
          type: 'json_schema',
          schema: outputSchema.schema,
        },
      },
    };

    const response = await this.fetchWithErrorHandling(
      `${this.baseUrl}/messages`,
      {
        method: 'POST',
        headers: this.buildHeaders(apiKey),
        body: JSON.stringify(body),
      },
    );

    const result = (await response.json()) as {
      content: Array<{ type: string; text?: string }>;
    };

    const textBlock = result.content?.find((b) => b.type === 'text');
    if (!textBlock?.text) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No text in structured output response',
        providerId: this.id,
        vendor: 'claude',
      });
    }

    try {
      return JSON.parse(textBlock.text) as Record<string, unknown>;
    } catch {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'Failed to parse structured output as JSON',
        providerId: this.id,
        vendor: 'claude',
      });
    }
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
