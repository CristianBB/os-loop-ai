import { describe, it, expect } from 'vitest';
import { compileSkillModule } from '@/lib/skills/sandbox/skill-compiler';

describe('compileSkillModule', () => {
  it('compiles valid TS module with type annotations', () => {
    const source = `
export async function execute(args: Record<string, unknown>, host: SkillHostCapabilities): Promise<unknown> {
  const name: string = args.name as string;
  return { greeting: "Hello " + name };
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.compiledJs).toContain('exports.execute');
    // Type annotations should be stripped
    expect(result.compiledJs).not.toContain(': Record<string, unknown>');
    expect(result.compiledJs).not.toContain(': SkillHostCapabilities');
    expect(result.compiledJs).not.toContain(': Promise<unknown>');
    expect(result.compiledJs).not.toContain(': string');
  });

  it('strips import type statements', () => {
    const source = `
import type { SkillHostCapabilities } from '@/types';
import type Foo from 'bar';
export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('import type');
    expect(result.compiledJs).not.toContain('SkillHostCapabilities');
    expect(result.compiledJs).not.toContain("from '@/types'");
    expect(result.compiledJs).not.toContain("from 'bar'");
  });

  it('strips interface declarations', () => {
    const source = `
interface MyConfig {
  apiKey: string;
  timeout: number;
}

export interface PublicConfig {
  url: string;
}

export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('interface MyConfig');
    expect(result.compiledJs).not.toContain('interface PublicConfig');
    expect(result.compiledJs).not.toContain('apiKey: string');
  });

  it('strips type alias declarations', () => {
    const source = `
type Status = 'active' | 'inactive';
export type Result = { ok: boolean };

export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain("type Status = 'active'");
    expect(result.compiledJs).not.toContain('type Result =');
  });

  it('converts export functions to CJS exports', () => {
    const source = `
export async function execute(args: Record<string, unknown>) {
  return { done: true };
}

export function helper(x: number) {
  return x * 2;
}

export const VERSION = '1.0.0';
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).toContain('exports.execute');
    expect(result.compiledJs).toContain('exports.helper');
    expect(result.compiledJs).toContain('exports.VERSION');
    // Should not contain raw 'export' keyword
    expect(result.compiledJs).not.toMatch(/\bexport\s+async\b/);
    expect(result.compiledJs).not.toMatch(/\bexport\s+function\b/);
    expect(result.compiledJs).not.toMatch(/\bexport\s+const\b/);
  });

  it('returns error for empty source', () => {
    const result = compileSkillModule('');
    expect(result.success).toBe(false);
    expect(result.errors).toContain('Source is empty');
    expect(result.compiledJs).toBe('');
  });

  it('returns error for whitespace-only source', () => {
    const result = compileSkillModule('   \n  \t  ');
    expect(result.success).toBe(false);
    expect(result.errors).toContain('Source is empty');
  });

  it("handles 'as const' assertions", () => {
    const source = `
export const CONFIG = { timeout: 5000, retries: 3 } as const;
export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('as const');
    expect(result.compiledJs).toContain('{ timeout: 5000, retries: 3 }');
  });

  it('handles complex type annotations in function params', () => {
    const source = `
export async function execute(
  args: Record<string, unknown>,
  host: SkillHostCapabilities
): Promise<unknown> {
  const items: Array<string> = [];
  return items;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain(': Record<string, unknown>');
    expect(result.compiledJs).not.toContain(': SkillHostCapabilities');
    expect(result.compiledJs).not.toContain(': Promise<unknown>');
    expect(result.compiledJs).not.toContain(': Array<string>');
    expect(result.compiledJs).toContain('exports.execute');
    expect(result.compiledJs).toContain('return items');
  });

  it('strips mixed import statements containing both type and value imports', () => {
    const source = `
import { type Foo, type Bar } from './types';
export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('import');
  });

  it('cleans up multiple consecutive blank lines', () => {
    const source = `
import type { Foo } from 'bar';


interface Config {
  x: string;
}



export function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toMatch(/\n{3,}/);
  });

  it('strips return type annotations on arrow functions', () => {
    const source = `
export const run = (x: number): string => {
  return String(x);
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).toContain('=>');
    expect(result.compiledJs).not.toContain(': string =>');
  });

  // --- New tests for hardened compilation ---

  it('handles enum declarations', () => {
    const source = `
enum Direction { Up = 'UP', Down = 'DOWN' }
export async function execute(args: Record<string, unknown>) {
  return { direction: Direction.Up };
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('enum Direction');
    expect(result.compiledJs).toContain('Direction.Up');
  });

  it('handles class syntax with access modifiers', () => {
    const source = `
class Processor {
  private count: number = 0;
  public process(input: string): string {
    this.count++;
    return input.toUpperCase();
  }
}
export async function execute(args: Record<string, unknown>) {
  return new Processor().process(args.text as string);
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('private');
    expect(result.compiledJs).not.toContain('public');
    expect(result.compiledJs).toContain('class Processor');
  });

  it('handles complex generics and utility types', () => {
    const source = `
type Config<T extends Record<string, unknown>> = Partial<T> & { id: string };
const transform = <T,>(input: T): T => input;
export async function execute(args: Record<string, unknown>) {
  return transform(args);
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('type Config');
    expect(result.compiledJs).toContain('transform(args)');
  });

  it('handles multi-line interfaces that span many lines', () => {
    const source = `
interface ComplexConfig {
  apiKey: string;
  timeout: number;
  nested: {
    deep: boolean;
    list: Array<{
      id: string;
      value: number;
    }>;
  };
}
export async function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('interface ComplexConfig');
    expect(result.compiledJs).not.toContain('apiKey: string');
  });

  it('handles destructured params with types', () => {
    const source = `
export async function execute({ text, count }: { text: string; count: number }) {
  return text.repeat(count);
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).toContain('{ text, count }');
    expect(result.compiledJs).not.toContain(': { text: string');
  });

  it('handles template literal types', () => {
    const source = `
type EventName = \`on\${string}\`;
export async function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('type EventName');
  });

  it('handles const assertions in complex positions', () => {
    const source = `
const MODES = ['fast', 'slow', 'balanced'] as const;
type Mode = typeof MODES[number];
export async function execute(args: Record<string, unknown>) {
  return MODES;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.compiledJs).not.toContain('as const');
    expect(result.compiledJs).not.toContain('type Mode');
    expect(result.compiledJs).toContain("'fast'");
  });

  it('handles optional chaining in output', () => {
    const source = `
export async function execute(args: Record<string, unknown>) {
  const data = args as { items?: string[] };
  return data.items?.map(i => i.toUpperCase()) ?? [];
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    // Sucrase polyfills optional chaining with _optionalChain helper
    expect(result.compiledJs).toContain('items');
    expect(result.compiledJs).toContain('toUpperCase');
    expect(result.compiledJs).toContain('exports.execute');
  });

  it('compiles source with Unicode box-drawing characters in comments', () => {
    const source = `
// ─────────────────────────────────────────────────────────────────────────────
// My Skill Module
// ─────────────────────────────────────────────────────────────────────────────

export async function execute(args: Record<string, unknown>) {
  return { ok: true };
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.compiledJs).toContain('exports.execute');
  });

  it('compiles source with em-dashes in comments', () => {
    const source = `
// Startup Product Studio — Agentic Skill Module
// ── Host Capabilities Interface ─────────────────────────────────────────────

export async function execute(args: Record<string, unknown>) {
  return args;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.compiledJs).toContain('exports.execute');
  });

  it('compiles source with mixed Unicode decorative characters and real TypeScript', () => {
    const source = `
// ─────────────────────────────────────────────────────────────────────────────
// Complex Module — Multi-role System
// ─────────────────────────────────────────────────────────────────────────────

type BridgeResult = {
  accepted: true; bridgeRunId: string;
} | {
  accepted: false; code: string; message: string;
};

interface SkillHost {
  sendCommand(cmd: string): Promise<BridgeResult>;
}

export async function execute(args: Record<string, unknown>, host: SkillHost): Promise<unknown> {
  const result = await host.sendCommand('test');
  return result;
}
`;
    const result = compileSkillModule(source);
    expect(result.success).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.compiledJs).toContain('exports.execute');
    expect(result.compiledJs).toContain('host.sendCommand');
  });
});
