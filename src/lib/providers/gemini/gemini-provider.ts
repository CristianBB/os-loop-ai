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

interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

interface GeminiPart {
  text?: string;
  functionCall?: { name: string; args: Record<string, unknown> };
  functionResponse?: { name: string; response: Record<string, unknown> };
}

interface GeminiStreamChunk {
  candidates: Array<{
    content: { parts: GeminiPart[] };
    finishReason?: string;
  }>;
}

// --- Provider ---

export class GeminiProvider implements LlmProvider {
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
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URLS.gemini;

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
    const { systemInstruction, contents } = toGeminiRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const url = `${this.baseUrl}/models/${this.config.model.modelId}:generateContent?key=${apiKey}`;

    const body: Record<string, unknown> = {
      systemInstruction,
      contents,
    };

    if (tools.length > 0) {
      body.tools = [{
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
        })),
      }];
    }

    const response = await this.fetchWithErrorHandling(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const result = (await response.json()) as {
      candidates: Array<{ content: { parts: GeminiPart[] }; finishReason?: string }>;
    };

    const candidate = result.candidates?.[0];
    if (!candidate) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No candidates in Gemini response',
        providerId: this.id,
        vendor: 'gemini',
      });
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
          name: part.functionCall.name,
          args: part.functionCall.args,
        });
      }
    }

    const stopReason = toolCalls.length > 0 ? 'tool_use' : 'end_turn';
    return { textContent, toolCalls, stopReason };
  }

  async *generateResponseStream(
    systemPrompt: string,
    messages: NormalizedMessage[],
    tools: ToolDefinition[],
  ): AsyncGenerator<LlmResponseChunk> {
    const apiKey = await this.getApiKey();
    const { systemInstruction, contents } = toGeminiRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const url = `${this.baseUrl}/models/${this.config.model.modelId}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const body: Record<string, unknown> = {
      systemInstruction,
      contents,
    };

    if (tools.length > 0) {
      body.tools = [{
        functionDeclarations: tools.map((t) => ({
          name: t.name,
          description: t.description,
          parameters: t.inputSchema,
        })),
      }];
    }

    const response = await this.fetchWithErrorHandling(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.body) {
      throw new ProviderError({
        code: 'network',
        message: 'Response body is null',
        providerId: this.id,
        vendor: 'gemini',
      });
    }

    let hasToolCalls = false;
    let callCounter = 0;

    for await (const event of readSseStream(response.body)) {
      const chunk = JSON.parse(event.data) as GeminiStreamChunk;
      const candidate = chunk.candidates?.[0];
      if (!candidate) continue;

      for (const part of candidate.content?.parts ?? []) {
        if (part.text) {
          yield { type: 'text_delta', content: part.text };
        }
        if (part.functionCall) {
          hasToolCalls = true;
          const callId = `gemini_call_${callCounter++}`;
          yield { type: 'tool_call_start', callId, name: part.functionCall.name };
          yield { type: 'tool_call_delta', callId, argsFragment: JSON.stringify(part.functionCall.args) };
          yield { type: 'tool_call_end', callId };
        }
      }

      if (candidate.finishReason != null) {
        break;
      }
    }

    yield { type: 'done', stopReason: hasToolCalls ? 'tool_use' : 'end_turn' };
  }

  async generateStructuredResponse(
    systemPrompt: string,
    messages: NormalizedMessage[],
    outputSchema: StructuredOutputSchema,
  ): Promise<Record<string, unknown>> {
    const apiKey = await this.getApiKey();
    const { systemInstruction, contents } = toGeminiRequest([
      { role: 'system', content: systemPrompt },
      ...messages,
    ]);

    const url = `${this.baseUrl}/models/${this.config.model.modelId}:generateContent?key=${apiKey}`;

    const body: Record<string, unknown> = {
      systemInstruction,
      contents,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: outputSchema.schema,
      },
    };

    const response = await this.fetchWithErrorHandling(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    const result = (await response.json()) as {
      candidates: Array<{ content: { parts: GeminiPart[] } }>;
    };

    const text = result.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'No text in structured output response',
        providerId: this.id,
        vendor: 'gemini',
      });
    }

    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new ProviderError({
        code: 'invalid_response',
        message: 'Failed to parse structured output as JSON',
        providerId: this.id,
        vendor: 'gemini',
      });
    }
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
        message: `Network error calling Gemini: ${(err as Error).message}`,
        providerId: this.id,
        vendor: 'gemini',
        cause: err,
      });
    }

    if (!response.ok) {
      const bodyText = await response.text();
      const code = classifyHttpError(response.status, bodyText, 'gemini');
      throw new ProviderError({
        code,
        message: `Gemini API error ${response.status}: ${bodyText.slice(0, 500)}`,
        providerId: this.id,
        httpStatus: response.status,
        vendor: 'gemini',
      });
    }

    return response;
  }
}

function toGeminiRequest(normalized: NormalizedMessage[]): {
  systemInstruction: { parts: GeminiPart[] } | undefined;
  contents: GeminiContent[];
} {
  let systemInstruction: { parts: GeminiPart[] } | undefined;
  const contents: GeminiContent[] = [];

  for (const msg of normalized) {
    if (msg.role === 'system') {
      systemInstruction = { parts: [{ text: msg.content }] };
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
    const parts: GeminiPart[] = [];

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
