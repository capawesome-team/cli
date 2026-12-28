# Capawesome CLI

The Capawesome Cloud Command Line Interface (CLI) can be used to manage Live Updates from the command line.

## Your role

Your role is to write or review code, provide constructive feedback, and help maintain the quality of the codebase.

Don't be shy to asked questions -- I'm here to help you!

If i send you a URL, you MUST immediately fetch it's content and read it carefully, before your do anything else.

## Plan Mode

- Make the plan extremely concise. Sacrifice grammar for the sake of conciseness.
- At the end of each plan, give me a list of unresolved questions to answer, if any.

## Dependencies

This project uses the following dependencies, among others:

- Axios
- Node.js
- TypeScript
- Zod

## Project Structure

This project is structured as follows:

```
.
├── dist - Compiled output files.
├── src
│   ├── commands - CLI command implementations.
│   ├── config - Configuration files and utilities.
│   ├── services - Services for interacting with external APIs and databases.
│   ├── types - Type definitions for the application.
|   ├── utils - Utility functions and helpers.
│   └── index.test.ts - Tests for the entry point.
│   └── index.ts - Entry point of the application.
├── package.json - Project metadata and dependencies.
├── README.md - Project documentation.
├── tsconfig.json - TypeScript configuration file.
└── vitest.config.ts - Vite configuration file.
```

## Best Practices

- **Early Returns**: Use to avoid nested conditions.
- **Descriptive Names** : Use clear property/method names (e.g. prefix handlers with "handle").
- **DRY Code**: Avoid code duplication by using services and utility functions.
- **Specific File Names**: Name util files after their domain, not a generic term (e.g. `job-failure-summary.ts`, not `failure-summary.ts`).
- **Keep changes minimal**: When making changes, try to keep them as minimal as possible to avoid introducing bugs.
- **Simplicity**: Keep code simple and readable.
- **Type Safety**: Never use non-null assertions (`!`). Always write type-safe code. Non-null assertions are only allowed in test files.
- **Zod Coercion for CLI Options**: Always use `z.coerce.number()` (not `z.number()`) for numeric CLI options, since CLI arguments are parsed as strings.
- **`--json` Output**: Commands that return data take a `json` option (`z.boolean().optional().describe('Output in JSON format.')`) and print `console.log(JSON.stringify(data, null, 2))` with the resource's own field names (`{ id }`). `--json` prints what the API answered, with its field names and its nesting. The CLI adds only an address that the API has no field for, because the API answers ids and each client builds addresses: `url`, `qrCodeUrl`, `webUrl`. It never adds a value worked out from the fields, such as a status. A command that is older than this rule prints picked fields and stays as it is. Commands with progress output (spinners, step logs) keep that output and just append the JSON, since progress is useful in CI/CD. Commands without progress output use `if (json) { ...JSON... } else { ...consola... }` so `--json` stays clean.
- **No Prompt Without an Option**: AI agents and CI jobs run the CLI without a terminal. Every value that a command asks for has an option, and every confirmation has `--yes`. Without a terminal, a command never waits for input. It exits with an error that names the missing option.
- **Clearing a Value**: An update command clears an optional value when its option gets an empty string, and its description ends with `Pass an empty string to clear it.`
- **Form Data Bodies**: Pass `formData.getBuffer()`, never the `FormData` stream, as the request body. A stream is empty after the first attempt, so retried requests hang.
- **ID Flag Naming**: An ID flag is the singular of the command family of its entity, with the words split by a hyphen, plus `-id`. It is the same on every command that takes it (e.g. `--build-preset-id` for `apps:buildpresets`, `--build-id` on `apps:builds:get` and on `apps:deployments:create`).
- **Build Setting Naming**: A setting of a build is named without "build" (e.g. `--type`, `--stack`, `--preset`), never `--build-type`.
- **URL Field Naming**: JSON output fields that point to a page in a web UI (e.g. the Capawesome Cloud Console) are named `webUrl` — never `url` or `consoleUrl`. The public address of a preview is its `url`, because it is the preview itself and no page about it. Nested resources use the full entity name as the key (e.g. `appBuildShare`, not `share`).
- **`api` Is the API as Typed**: `commands/api.ts` sends one request and prints the response body, JSON as `--json` output prints it and anything else as the bytes received. It adds a missing leading slash, since Git Bash on Windows rewrites an argument that has one. It confirms nothing. A new option joins it only when a caller asks for it.

## Philosophy

- **Simplicity**: Write simple, straightforward code.
- **Readability**: Write code that is easy to read and understand.
- **Performance**: Optimize for performance where necessary, but not at the cost of readability.
- **Maintainability**: Write code that is easy to maintain and extend.
- **Reusability**: Write reusable services and utilities.
- **Less is more**: Avoid unnecessary complexity and minimize the code footprint.

## Formatting

- Always run `npm run fmt` before pushing code.

## Pull Request

If you have to create a pull request (PR) with your changes, please follow these guidelines:

- **Title**: Use conventional commit messages for your PR title. For example, `feat: add new feature`, `fix: correct a bug`, or `docs: update documentation`.
- **Close related issues**: If your PR addresses an issue, please close it in the description by adding `Close #issue_number`.
