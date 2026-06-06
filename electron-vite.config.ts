import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['chokidar'] })],
    build: {
      rollupOptions: {
        external: [
          'pg',
          'mysql2',
          'sqlite3',
          'ioredis',
          'mongodb',
          '@clickhouse/client',
          'ssh2',
          'node-pty',
          /^(pg|mysql2|sqlite3|ioredis|mongodb|@clickhouse\/client|ssh2|node-pty)(\/.*)?$/,
          /\/node_modules\/(pg|mysql2|sqlite3|ioredis|mongodb|@clickhouse\/client|ssh2|node-pty)\//
        ]
      }
    },
    ssr: {
      external: [
        'pg',
        'mysql2',
        'sqlite3',
        'ioredis',
        'mongodb',
        '@clickhouse/client',
        'ssh2',
        'node-pty'
      ]
    },
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react()]
  }
})
