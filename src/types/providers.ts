import type { AgentDecision } from './runtime';
import type { PlannerContext } from './runtime';

// --- LLM Provider ---

export interface LlmProviderCapabilities {
  streaming: boolean;
  functionCalling: boolean;
  vision: boolean;
  maxContextTokens: number;
  voiceInput?: VoiceInputCapability;
  voiceOutput?: VoiceOutputCapability;
  realtimeConversation?: RealtimeConversationCapability;
}

export interface LlmProvider {
  readonly id: string;
  readonly name: string;
  readonly capabilities: LlmProviderCapabilities;

  generateStream(context: PlannerContext): AsyncGenerator<LlmTextChunk>;
  generateDecisions(context: PlannerContext): Promise<AgentDecision[]>;
}

// --- Request / Response ---

export interface LlmStructuredRequest {
  context: PlannerContext;
  responseFormat: Record<string, unknown>;
}

export interface LlmTextRequest {
  context: PlannerContext;
}

export interface LlmTextChunk {
  content: string;
  done: boolean;
}

export interface LlmStructuredResponse {
  decisions: AgentDecision[];
}

// --- Voice capabilities ---

export interface VoiceInputCapability {
  readonly supportedFormats: string[];
  transcribe(audio: Blob): Promise<string>;
}

export interface VoiceOutputCapability {
  readonly supportedVoices: string[];
  synthesize(text: string, voice: string): Promise<Blob>;
}

export interface RealtimeConfig {
  voice: string;
  model: string;
  instructions: string;
}

export interface RealtimeSession {
  send(audio: Blob): void;
  onAudio: (callback: (audio: Blob) => void) => void;
  onTranscript: (callback: (text: string) => void) => void;
  onInterruption: (callback: () => void) => void;
  close(): void;
}

export interface RealtimeConversationCapability {
  connect(config: RealtimeConfig): Promise<RealtimeSession>;
}

// --- Embedding provider ---

export interface EmbeddingProvider {
  readonly model: string;
  readonly dimensions: number;

  initialize?(): Promise<void>;
  embed(text: string): Promise<Float32Array>;
  embedBatch(texts: string[]): Promise<Float32Array[]>;
}

export interface EmbeddingRequest {
  text: string;
  texts: string[] | null;
}

export interface EmbeddingResponse {
  embedding: Float32Array | null;
  embeddings: Float32Array[] | null;
}
