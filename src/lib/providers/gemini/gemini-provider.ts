import { GoogleGenAI, type Content, type Part, type FunctionDeclaration, type GenerateContentResponse } from '@google/genai';
import { zodToJsonSchema } from 'zod-to-json-schema';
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
import { ProviderError } from '../provider-error';

const __DEV__ = process.env.NODE_ENV === 'development';
const TAG = '%c[LLM:gemini]';
const TAG_CSS = 'color:#4285f4;font-weight:bold';

export class GeminiProvider implements LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  private readonly config: ProviderConfig;
  private readonly getApiKey: () => Promise<string>;
  private client: GoogleGenAI | null = null;

  constructor(config: ProviderConfig, getApiKey: () => Promise<string>) {
    this.config = config;
    this.getApiKey = getApiKey;
    this.id = config.id;
    this.name = config.model.displayName;

    this.capabilities = {
      streaming: config.model.supportsStreaming,
      functionCalling: config.model.supportsFunctionCalling,
      structuredOutput: config.model.supportsStructuredOutput ?? false,
      vision: config.model.supportsVision,
      maxContextTokens: config.model.maxContextTokens,
    };
  }

  private async getClient(): Promise<GoogleGenAI> {
    if (!this.client) {
      const apiKey = await this.getApiKey();
      this.client = new GoogleGenAI({ apiKey });
    }
    return this.client;
  }

  async generateResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): Promise<LlmResponse> {
    const client = await this.getClient();
    const { systemInstruction, contents } = toGeminiRequest(messages);

    try {
      const config: Record<string, unknown> = {};
      if (systemPrompt) {
        config.systemInstruction = systemPrompt;
      }
      if (tools.length > 0) {
        config.tools = [{
          functionDeclarations: tools.map(toGeminiFunctionDeclaration),
        }];
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse →', {
        model: this.config.model.modelId,
        system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
        contents,
        tools: tools.map((t) => t.name),
      });

      const response = await client.models.generateContent({
        model: this.config.model.modelId,
        contents,
        config,
      });

      const result = mapResponse(response);

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ←', {
        stopReason: result.stopReason,
        textLength: result.textContent?.length ?? 0,
        text: result.textContent?.slice(0, 300) + ((result.textContent?.length ?? 0) > 300 ? '…' : ''),
        toolCalls: result.toolCalls.map((tc) => ({ name: tc.name, args: tc.args })),
      });

      return result;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponse ERROR', err);
      throw this.mapError(err);
    }
  }

  async *generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const client = await this.getClient();
    const { systemInstruction, contents } = toGeminiRequest(messages);

    try {
      const config: Record<string, unknown> = {};
      if (systemPrompt) {
        config.systemInstruction = systemPrompt;
      }
      if (tools.length > 0) {
        config.tools = [{
          functionDeclarations: tools.map(toGeminiFunctionDeclaration),
        }];
      }

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream →', {
        model: this.config.model.modelId,
        system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
        messageCount: contents.length,
        tools: tools.map((t) => t.name),
      });

      const response = await client.models.generateContentStream({
        model: this.config.model.modelId,
        contents,
        config,
      });

      let hasToolCalls = false;
      let callCounter = 0;
      let streamedTextLength = 0;

      for await (const chunk of response) {
        const parts = chunk.candidates?.[0]?.content?.parts ?? [];

        for (const part of parts) {
          if (part.text) {
            streamedTextLength += part.text.length;
            yield { type: 'text_delta', content: part.text };
          }
          if (part.functionCall) {
            hasToolCalls = true;
            const callId = `gemini_call_${callCounter++}`;
            yield { type: 'tool_call_start', callId, name: part.functionCall.name ?? '' };
            yield { type: 'tool_call_delta', callId, argsFragment: JSON.stringify(part.functionCall.args ?? {}) };
            yield { type: 'tool_call_end', callId };
          }
        }

        const finishReason = chunk.candidates?.[0]?.finishReason;
        if (finishReason != null && finishReason !== 'FINISH_REASON_UNSPECIFIED') {
          break;
        }
      }

      const stopReason = hasToolCalls ? 'tool_use' : 'end_turn';
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream ←', {
        stopReason,
        streamedTextLength,
      });

      yield { type: 'done', stopReason };
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateResponseStream ERROR', err);
      throw this.mapError(err);
    }
  }

  async generateStructuredResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    outputSchema: StructuredOutputSchema,
  ): Promise<Record<string, unknown>> {
    const client = await this.getClient();
    const { contents } = toGeminiRequest(messages);

    const jsonSchema = zodToJsonSchema(outputSchema.zodSchema);

    if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse →', {
      model: this.config.model.modelId,
      schema: outputSchema.name,
      system: systemPrompt.slice(0, 200) + (systemPrompt.length > 200 ? '…' : ''),
      contents,
      jsonSchema,
    });

    try {
      const response = await client.models.generateContent({
        model: this.config.model.modelId,
        contents,
        config: {
          systemInstruction: systemPrompt,
          responseMimeType: 'application/json',
          responseJsonSchema: jsonSchema,
        },
      });

      const text = response.text;
      if (!text) {
        throw new ProviderError({
          code: 'invalid_response',
          message: 'No text in structured output response',
          providerId: this.id,
          vendor: 'gemini',
        });
      }

      const result = outputSchema.zodSchema.parse(JSON.parse(text)) as Record<string, unknown>;

      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ←', {
        schema: outputSchema.name,
        rawTextLength: text.length,
        result,
      });

      return result;
    } catch (err) {
      if (__DEV__) console.debug(TAG, TAG_CSS, 'generateStructuredResponse ERROR', err);
      if (err instanceof ProviderError) throw err;
      throw this.mapError(err);
    }
  }

  private mapError(err: unknown): ProviderError {
    const message = (err as Error).message ?? String(err);
    const status = (err as { status?: number }).status;

    if (status === 401 || status === 403 || message.includes('UNAUTHENTICATED')) {
      return new ProviderError({
        code: 'auth',
        message: `Gemini API auth error: ${message}`,
        providerId: this.id,
        httpStatus: status,
        vendor: 'gemini',
        cause: err,
      });
    }

    if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
      return new ProviderError({
        code: 'rate_limit',
        message: `Gemini API rate limit: ${message}`,
        providerId: this.id,
        httpStatus: status,
        vendor: 'gemini',
        cause: err,
      });
    }

    if (message.includes('context') || message.includes('token')) {
      return new ProviderError({
        code: 'context_length',
        message: `Gemini API context error: ${message}`,
        providerId: this.id,
        vendor: 'gemini',
        cause: err,
      });
    }

    return new ProviderError({
      code: 'network',
      message: `Gemini API error: ${message}`,
      providerId: this.id,
      vendor: 'gemini',
      cause: err,
    });
  }
}

// ── Message adapters ────────────────────────────────────────────────

function toGeminiRequest(normalized: NormalizedMessage[]): {
  systemInstruction: string | undefined;
  contents: Content[];
} {
  let systemInstruction: string | undefined;
  const contents: Content[] = [];

  for (const msg of normalized) {
    if (msg.role === 'system') {
      systemInstruction = msg.content;
      continue;
    }

    if (msg.role === 'tool_result') {
      if (msg.toolResults && msg.toolResults.length > 0) {
        contents.push({
          role: 'user',
          parts: msg.toolResults.map((tr) => ({
            functionResponse: {
              name: tr.callId,
              response: { result: tr.content },
            },
          })),
        });
      }
      continue;
    }

    const role: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';
    const parts: Part[] = [];

    if (msg.content) {
      parts.push({ text: msg.content });
    }

    if (msg.toolCalls) {
      for (const tc of msg.toolCalls) {
        parts.push({ functionCall: { name: tc.name, args: tc.args } });
      }
    }

    if (parts.length > 0) {
      contents.push({ role, parts });
    }
  }

  return { systemInstruction, contents };
}

function toGeminiFunctionDeclaration(tool: ToolDefinition): FunctionDeclaration {
  return {
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema as FunctionDeclaration['parameters'],
  };
}

function mapResponse(response: GenerateContentResponse): LlmResponse {
  const candidate = response.candidates?.[0];
  if (!candidate) {
    return { textContent: null, toolCalls: [], stopReason: 'end_turn' };
  }

  let textContent: string | null = null;
  const toolCalls: ToolCallRequest[] = [];
  let callCounter = 0;

  for (const part of candidate.content?.parts ?? []) {
    if (part.text) {
      textContent = (textContent ?? '') + part.text;
    }
    if (part.functionCall) {
      toolCalls.push({
        id: `gemini_call_${callCounter++}`,
        name: part.functionCall.name ?? '',
        args: (part.functionCall.args ?? {}) as Record<string, unknown>,
      });
    }
  }

  const stopReason = toolCalls.length > 0 ? 'tool_use' as const : 'end_turn' as const;
  return { textContent, toolCalls, stopReason };
}
