import { transform } from 'sucrase';

export interface CompilationResult {
  success: boolean;
  compiledJs: string;
  errors: string[];
  warnings: string[];
}

const UNICODE_REPLACEMENTS: Record<string, string> = {
  '\u2500': '-',  // ─ box-drawing horizontal
  '\u2014': '--', // — em-dash
  '\u2013': '-',  // – en-dash
  '\u2018': "'",  // ' left single curly quote
  '\u2019': "'",  // ' right single curly quote
  '\u201C': '"',  // " left double curly quote
  '\u201D': '"',  // " right double curly quote
};

const UNICODE_PATTERN = new RegExp(Object.keys(UNICODE_REPLACEMENTS).join('|'), 'g');

export function sanitizeUnicodeForCompilation(source: string): string {
  return source.replace(UNICODE_PATTERN, (ch) => UNICODE_REPLACEMENTS[ch] ?? ch);
}

/**
 * Compiles TypeScript skill module source to JavaScript.
 * Uses sucrase for reliable TS stripping and ESM-to-CJS conversion.
 * Handles all standard TypeScript syntax including enums, generics,
 * access modifiers, decorators, and complex type annotations.
 */
export function compileSkillModule(tsSource: string): CompilationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!tsSource || tsSource.trim().length === 0) {
    return { success: false, compiledJs: '', errors: ['Source is empty'], warnings };
  }

  try {
    const sanitized = sanitizeUnicodeForCompilation(tsSource);
    const result = transform(sanitized, {
      transforms: ['typescript', 'imports'],
      filePath: 'skill-module.ts',
    });

    let js = result.code;

    // Sucrase's imports transform produces require() calls for imports.
    // Skill modules run in a sandbox with no module resolution — strip them.
    js = js.replace(/^(?:var|const|let)\s+\w+\s*=\s*require\([^)]*\);\s*$/gm, '');
    js = js.replace(/^(?:var|const|let)\s+\{[^}]*\}\s*=\s*require\([^)]*\);\s*$/gm, '');

    // Strip "use strict"; that sucrase adds (sandbox wrapper already uses strict mode)
    js = js.replace(/"use strict";\s*/g, '');

    // Clean up Object.defineProperty(__esModule) that sucrase adds
    js = js.replace(/Object\.defineProperty\(exports,\s*"__esModule",\s*\{[^}]*\}\);\s*/g, '');

    // Clean up multiple blank lines
    js = js.replace(/\n{3,}/g, '\n\n');

    return { success: true, compiledJs: js.trim(), errors, warnings };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, compiledJs: '', errors: [`Compilation failed: ${message}`], warnings };
  }
}
