import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface BundleOptions {
  partialsDir: string;
  maxDepth?: number;
}

interface ResolveContext {
  partialsDir: string;
  maxDepth: number;
  stack: string[];
}

export type BundleErrorCode =
  | 'MISSING_TEMPLATE'
  | 'MISSING_PARTIAL'
  | 'UNSAFE_PARTIAL'
  | 'PARTIAL_CYCLE'
  | 'MAX_DEPTH';

export class BundleError extends Error {
  code: BundleErrorCode;

  constructor(message: string, code: BundleErrorCode) {
    super(message);
    this.name = 'BundleError';
    this.code = code;
  }
}

const PARTIAL_PATTERN = /\[\[partial:\s*([A-Za-z0-9._/-]+)\s*\]\]/g;

export function extractPartialNames(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(PARTIAL_PATTERN)) {
    names.add(match[1]);
  }
  return [...names];
}

function resolvePartial(partialsDir: string, name: string): string {
  const root = path.resolve(partialsDir);
  const target = path.resolve(root, name);
  if (target !== root && !target.startsWith(root + path.sep)) {
    throw new BundleError(`Partial escapes partials directory: ${name}`, 'UNSAFE_PARTIAL');
  }
  return target;
}

async function readTemplate(filePath: string, code: BundleErrorCode): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error: unknown) {
    const err = error as { code?: string };
    if (err.code === 'ENOENT') {
      throw new BundleError(`Template not found: ${filePath}`, code);
    }
    throw error;
  }
}

async function resolveTemplate(
  filePath: string,
  context: ResolveContext,
  code: BundleErrorCode,
): Promise<string> {
  const absolute = path.resolve(filePath);
  if (context.stack.includes(absolute)) {
    const chain = [...context.stack, absolute].map((item) => path.basename(item)).join(' -> ');
    throw new BundleError(`Partial cycle detected: ${chain}`, 'PARTIAL_CYCLE');
  }
  if (context.stack.length >= context.maxDepth) {
    throw new BundleError(`Partial nesting exceeds ${context.maxDepth}`, 'MAX_DEPTH');
  }
  const source = await readTemplate(absolute, code);
  context.stack.push(absolute);
  try {
    return await expandPartials(source, context);
  } finally {
    context.stack.pop();
  }
}

async function expandPartials(source: string, context: ResolveContext): Promise<string> {
  let output = '';
  let cursor = 0;
  for (const match of source.matchAll(PARTIAL_PATTERN)) {
    const index = match.index ?? 0;
    output += source.slice(cursor, index);
    const name = match[1];
    const partialPath = resolvePartial(context.partialsDir, name);
    output += await resolveTemplate(partialPath, context, 'MISSING_PARTIAL');
    cursor = index + match[0].length;
  }
  output += source.slice(cursor);
  return output;
}

export async function bundlePrompt(templatePath: string, options: BundleOptions): Promise<string> {
  const maxDepth = options.maxDepth ?? 20;
  if (!Number.isInteger(maxDepth) || maxDepth < 1 || maxDepth > 100) {
    throw new BundleError('maxDepth must be an integer from 1 to 100', 'MAX_DEPTH');
  }
  const context: ResolveContext = {
    partialsDir: path.resolve(options.partialsDir),
    maxDepth,
    stack: [],
  };
  return resolveTemplate(templatePath, context, 'MISSING_TEMPLATE');
}
