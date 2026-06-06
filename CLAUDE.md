# CLAUDE.md - OpenTable Guidelines

This document outlines command patterns, test runner usage, and coding guidelines for the OpenTable Electron application.

## Development & Build Commands

- **Start Dev Server**: `npm run dev` (Runs Electron-Vite development server)
- **Compile Production Assets**: `npm run build`
- **TypeScript Typecheck**: `npm run typecheck`
- **Package Application**: `npm run package` (Runs electron-builder build)
- **Package App (Dir only)**: `npm run package:dir`
- **Clean and Rebuild Native Modules**: `npm run rebuild` (Rebuilds node-pty / native dependencies)

## Test Commands

- **Run E2E Tests (Playwright)**: `npm run test:e2e`
- **Run Unit Tests (Vitest)**: `npm run test:unit`

## Codebase Architecture

- `src/main/`: Electron main process logic, database drivers, SSH tunnel service, keychain utility.
- `src/preload/`: Electron preload bridge, exposing secure IPC wrappers to the window namespace.
- `src/renderer/`: React + TypeScript frontend, Monaco Editor integrations, components, and Tailwind styling.
- `src/shared/`: Common utility methods, types, and connection string parsers.

## Coding Style & Patterns

- **Language**: TypeScript throughout (Strict typechecking enabled).
- **React Components**: Functional components with Hooks. Use Tailwind for utility styling.
- **State Management**: Zustand stores in `src/renderer/stores/`.
- **IPC Architecture**: All main-renderer interactions must go through secure channels defined in `src/preload/preload.ts` and registered in `src/main/index.ts`. Never expose direct node APIs in the renderer.
