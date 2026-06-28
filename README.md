# prompt-bundler

A small prompt template bundler. It reads a main Markdown file, finds partial references such as `[[partial: system.md]]`, and replaces them with the contents of files under a partials directory.

The tool is intentionally plain: Node 22, TypeScript with erasable syntax, and no runtime packages.

## Quick start

Create a template and one partial:

```sh
mkdir -p partials
cat > main.md <<'EOF'
System: [[partial: system.md]]

User: [[partial: user.md]]
EOF
echo 'You are a careful release assistant.' > partials/system.md
echo 'Summarize the changes in this diff.' > partials/user.md
```

Run the bundler:

```sh
node --experimental-strip-types src/cli.ts main.md --partials partials/
```

Output:

```text
System: You are a careful release assistant.

User: Summarize the changes in this diff.
```

Write the result to a file instead:

```sh
node --experimental-strip-types src/cli.ts main.md --partials partials/ --out bundle.md
```

The command prints a short confirmation when `--out` is used.

## How it works

The bundler starts at the template path you pass on the command line. It scans the text for partial tokens and resolves each name against `--partials`.

Partials can include other partials. Every resolved file is tracked on a stack so a direct or indirect cycle stops with an error instead of looping. A missing file, an unsafe path, or nesting beyond the depth limit also stops the run.

The depth limit counts the main template as level 1. The default limit is 20, which is enough for normal prompt layouts.

Partial names may contain letters, numbers, dots, underscores, and slashes. They must stay inside the partials directory.

## Options

| Option | Required | Description |
| --- | --- | --- |
| template | yes | Main Markdown file to read. |
| `--partials <dir>` | yes | Directory used to resolve partial names. |
| `--out <file>` | no | Write the bundle to a file instead of stdout. |
| `--max-depth <n>` | no | Maximum partial nesting depth. Default: 20. |
| `--help` | no | Print usage and exit. |

The CLI exits with status 1 when it reports an error. Successful runs exit with status 0.

## Project layout

```text
src/bundle.ts        resolver, cycle checks, and path guards
src/cli.ts           argument parsing and file output
tests/bundle.test.ts node:test coverage for the resolver
```

The resolver is separate from the CLI so it can be tested without spawning a process.

## Development

Check the TypeScript files with Node's strip-types mode:

```sh
npm run check
```

Run the test suite:

```sh
npm test
```

The tests create temporary directories, write small templates, and remove the directories when each test finishes.

## Limitations

This is a text replacement tool, not a full template language. There are no conditionals, loops, filters, or variable interpolation. Partial tokens are matched exactly as `[[partial: name]]`.

MIT licensed. Source: https://github.com/adnachorenko/prompt-bundler
