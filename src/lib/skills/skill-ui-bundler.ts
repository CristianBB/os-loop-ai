import { transform } from 'sucrase';

/**
 * Fetches a file by its path relative to the skill root.
 * Returns null if the file does not exist.
 */
export interface UiBundlerFileFetcher {
  (relativePath: string): Promise<string | null>;
}

/**
 * A view declared in the skill manifest.
 */
interface ViewDeclaration {
  entryComponent: string;
}

/**
 * Bundles raw UI source files (TSX/TS) into a single pre-bundled ESM module
 * suitable for loading via Blob URL + dynamic import().
 *
 * Uses sucrase for per-file TypeScript/JSX transformation (pure JS, no WASM),
 * then combines modules using a CJS-style module registry wrapped in an ESM shell.
 *
 * External dependencies (react, react-dom, react/jsx-runtime) are kept as
 * ESM imports so the host can provide them via import maps or global shims.
 */
export async function bundleSkillUi(
  fetchFile: UiBundlerFileFetcher,
  views: ViewDeclaration[],
): Promise<string> {
  const entryPath = 'ui/index.ts';

  // 1. Build the module graph starting from the entry point
  const modules = new Map<string, string>(); // normalized path → CJS source
  const externals = new Set<string>(); // external module specifiers
  await resolveModule(entryPath, fetchFile, modules, externals);

  // 2. Topological sort (reverse post-order DFS)
  const sorted = topologicalSort(entryPath, modules);

  // 3. Generate the ESM bundle
  const exportNames = views.map((v) => v.entryComponent);
  return generateBundle(sorted, modules, externals, exportNames);
}

// ---------------------------------------------------------------------------
// Module resolution
// ---------------------------------------------------------------------------

const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const INDEX_EXTENSIONS = EXTENSIONS.map((ext) => `/index${ext}`);

function dirname(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(0, idx) : '.';
}

function normalizePath(path: string): string {
  const parts = path.split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (part === '.' || part === '') continue;
    if (part === '..') {
      out.pop();
    } else {
      out.push(part);
    }
  }
  return out.join('/');
}

function resolveRelative(from: string, specifier: string): string {
  const dir = dirname(from);
  return normalizePath(`${dir}/${specifier}`);
}

async function tryResolve(
  basePath: string,
  fetchFile: UiBundlerFileFetcher,
): Promise<{ path: string; source: string } | null> {
  // Try exact path first
  const exact = await fetchFile(basePath);
  if (exact !== null) return { path: basePath, source: exact };

  // Try with extensions
  for (const ext of EXTENSIONS) {
    const withExt = basePath + ext;
    const content = await fetchFile(withExt);
    if (content !== null) return { path: withExt, source: content };
  }

  // Try as directory with index file
  for (const ext of INDEX_EXTENSIONS) {
    const indexPath = basePath + ext;
    const content = await fetchFile(indexPath);
    if (content !== null) return { path: indexPath, source: content };
  }

  return null;
}

function getLoader(path: string): Array<'typescript' | 'jsx'> {
  if (path.endsWith('.tsx') || path.endsWith('.jsx')) {
    return ['typescript', 'jsx'];
  }
  return ['typescript'];
}

/**
 * Parse require() calls from sucrase CJS output.
 * Sucrase produces predictable patterns: require("...") or require('...')
 */
function parseRequires(code: string): string[] {
  const results: string[] = [];
  const regex = /require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(code)) !== null) {
    results.push(match[1]);
  }
  return results;
}

function isRelative(specifier: string): boolean {
  return specifier.startsWith('./') || specifier.startsWith('../');
}

async function resolveModule(
  path: string,
  fetchFile: UiBundlerFileFetcher,
  modules: Map<string, string>,
  externals: Set<string>,
): Promise<void> {
  if (modules.has(path)) return;

  const source = await fetchFile(path);
  if (source === null) {
    throw new Error(`Skill UI source file not found: ${path}`);
  }

  // Transform TS/TSX → CJS JS
  const result = transform(source, {
    transforms: [...getLoader(path), 'imports'],
    jsxRuntime: 'automatic',
    production: true,
    filePath: path,
  });

  modules.set(path, result.code);

  // Resolve dependencies
  const requires = parseRequires(result.code);
  for (const req of requires) {
    if (isRelative(req)) {
      const resolved = resolveRelative(path, req);
      const found = await tryResolve(resolved, fetchFile);
      if (!found) {
        throw new Error(`Cannot resolve "${req}" from "${path}"`);
      }

      // Rewrite require path in the source to use the resolved path
      const currentCode = modules.get(path)!;
      modules.set(path, currentCode.split(`require('${req}')`).join(`require('${found.path}')`).split(`require("${req}")`).join(`require("${found.path}")`));

      await resolveModule(found.path, fetchFile, modules, externals);
    } else {
      externals.add(req);
    }
  }
}

// ---------------------------------------------------------------------------
// Topological sort
// ---------------------------------------------------------------------------

function topologicalSort(
  entry: string,
  modules: Map<string, string>,
): string[] {
  const visited = new Set<string>();
  const order: string[] = [];

  function visit(path: string): void {
    if (visited.has(path)) return;
    visited.add(path);

    const code = modules.get(path);
    if (!code) return;

    const requires = parseRequires(code);
    for (const req of requires) {
      if (modules.has(req)) {
        visit(req);
      }
    }

    order.push(path);
  }

  visit(entry);
  return order;
}

// ---------------------------------------------------------------------------
// Bundle generation
// ---------------------------------------------------------------------------

function toModuleId(path: string): string {
  return path.replace(/[^a-zA-Z0-9]/g, '_');
}

function generateBundle(
  sorted: string[],
  modules: Map<string, string>,
  externals: Set<string>,
  exportNames: string[],
): string {
  const lines: string[] = [];

  // ESM imports for externals
  const externalList = [...externals].sort();
  for (const ext of externalList) {
    const alias = '__ext_' + ext.replace(/[^a-zA-Z0-9]/g, '_');
    lines.push(`import * as ${alias} from ${JSON.stringify(ext)};`);
  }

  lines.push('');

  // External map
  lines.push('const __externals = {');
  for (const ext of externalList) {
    const alias = '__ext_' + ext.replace(/[^a-zA-Z0-9]/g, '_');
    lines.push(`  ${JSON.stringify(ext)}: ${alias},`);
  }
  lines.push('};');

  lines.push('');

  // Module registry
  lines.push('const __modules = new Map();');
  lines.push('const __cache = new Map();');
  lines.push('');
  lines.push('function __require(id) {');
  lines.push('  if (__externals[id]) return __externals[id];');
  lines.push('  if (__cache.has(id)) return __cache.get(id);');
  lines.push('  const mod = { exports: {} };');
  lines.push('  __cache.set(id, mod.exports);');
  lines.push('  const factory = __modules.get(id);');
  lines.push('  if (!factory) throw new Error("Module not found: " + id);');
  lines.push('  factory(mod, mod.exports, __require);');
  lines.push('  return mod.exports;');
  lines.push('}');
  lines.push('');

  // Register modules
  for (const path of sorted) {
    const code = modules.get(path)!;
    // Wrap module code in a factory function
    // Replace require() calls to use our __require
    const rewritten = code.replace(
      /require\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
      (_, quote, specifier) => `require(${quote}${specifier}${quote})`,
    );

    lines.push(`__modules.set(${JSON.stringify(path)}, function(module, exports, require) {`);
    lines.push(rewritten);
    lines.push('});');
    lines.push('');
  }

  // Entry point execution and exports
  const entryPath = sorted[sorted.length - 1]; // entry is last in topo order
  lines.push(`const __entry = __require(${JSON.stringify(entryPath)});`);

  for (const name of exportNames) {
    lines.push(`export const ${name} = __entry.${name};`);
  }

  return lines.join('\n');
}
