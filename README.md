# OpenTable

<p align="center">
  A fast, lightweight cross-platform database client designed for developers.
  <br>
  <strong>OpenTable</strong> is an open-source, Electron-based fork and port of the Electron components from TablePro.
</p>

<p align="center">
  <a href="https://www.gnu.org/licenses/agpl-3.0"><img src="https://img.shields.io/badge/License-AGPL_v3-blue.svg" alt="License: AGPL v3"></a>
</p>

---

## 🚀 Port & Migration Context

This project is a complete port of the Electron (TypeScript + React + Vite) codebase from **TablePro** to a pure desktop client called **OpenTable**.

The migration was performed fully autonomously using:
- **Gemini 3.5 Flash** (High-Performance Reasoning Model)
- **Teamwork Preview** feature enabled via the **Antigravity CLI** developer tool

All references to the original `TablePro` codebase have been sanitized and refactored into the `OpenTable` namespace.

---

## ✨ Features

- **Multi-Database Support**: Connect to PostgreSQL, MySQL, SQLite, Redis, MongoDB, ClickHouse, and more.
- **SQL Editor**: Advanced query editor with syntax highlighting, autocomplete, and parameters.
- **Data Grid**: Inline editing, custom sorting, search filtering, undo/redo, and key navigation.
- **Terminal Integration**: Built-in mock/local terminal emulator.
- **AI-Powered Queries**: Built-in chat assistant and explain query features.
- **Secure Credentials**: Integrated macOS Keychain/credential helper securely mapping connections.

---

## 🛠️ Getting Started

### Prerequisites

Make sure you have [Node.js](https://nodejs.org) (v18+ recommended) and `npm` installed.

### Installation

1. Clone the repository and navigate into the folder.
2. Install the project dependencies:
   ```bash
   npm install
   ```

### Development

Start the Electron-Vite development server:
```bash
npm run dev
```

### Build & Package

Compile and package the production binary for your current OS:
```bash
# Typecheck TypeScript files
npm run typecheck

# Build assets
npm run build

# Package desktop installer (dmg/exe/zip)
npm run package
```

### Testing

Run E2E or unit tests:
```bash
# Run unit tests (Vitest)
npm run test:unit

# Run end-to-end tests (Playwright)
npm run test:e2e
```

## 📄 License

This codebase is licensed under the [GNU Affero General Public License v3.0 (AGPLv3)](LICENSE).
