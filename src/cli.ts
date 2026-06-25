import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { bundlePrompt } from './bundle.ts';

interface CliOptions {
  input: string;
  partialsDir: string;
  out?: string;
  maxDepth?: number;
  help: boolean;
}

const USAGE = `Usage: pbundle <template> --partials <dir> [options]

Bundle a prompt template and its partials into one markdown file.

Options:
  --partials <dir>   Directory containing partial templates (required)
  --out <file>       Write the bundle to a file instead of stdout
  --max-depth <n>    Maximum partial nesting depth (default: 20)
  --help             Show this help message

Example:
  pbundle main.md --partials partials/ --out bundle.md
`;

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index];
  if (!value || value.startsWith('-')) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  let input = '';
  let partialsDir = '';
  let out: string | undefined;
  let maxDepth: number | undefined;
  let help = false;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }
    if (arg === '--partials') {
      partialsDir = requireValue(argv, index + 1, arg);
      index += 1;
      continue;
    }
    if (arg === '--out') {
      out = requireValue(argv, index + 1, arg);
      index += 1;
      continue;
    }
    if (arg === '--max-depth') {
      const raw = requireValue(argv, index + 1, arg);
      const parsed = Number.parseInt(raw, 10);
      if (!Number.isInteger(parsed) || parsed < 1) {
        throw new Error('--max-depth must be a positive integer');
      }
      maxDepth = parsed;
      index += 1;
      continue;
    }
    if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    }
    if (input) {
      throw new Error(`Unexpected argument: ${arg}`);
    }
    input = arg;
  }

  if (!help) {
    if (!input) {
      throw new Error('Missing template path');
    }
    if (!partialsDir) {
      throw new Error('Missing --partials directory');
    }
  }

  return { input, partialsDir, out, maxDepth, help };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    process.stdout.write(USAGE);
    return;
  }
  const bundled = await bundlePrompt(options.input, {
    partialsDir: options.partialsDir,
    maxDepth: options.maxDepth,
  });
  if (options.out) {
    const destination = path.resolve(options.out);
    await writeFile(destination, bundled, 'utf8');
    console.log('Wrote ' + path.relative(process.cwd(), destination));
    return;
  }
  process.stdout.write(bundled);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('pbundle: ' + message);
  process.exitCode = 1;
});
