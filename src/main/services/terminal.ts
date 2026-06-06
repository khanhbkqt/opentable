import * as pty from 'node-pty';
import { EventEmitter } from 'events';
import { TerminalOptions } from '../../shared/types';
import os from 'os';
import fs from 'fs';

export class TerminalSession extends EventEmitter {
  private ptyProcess: pty.IPty | null = null;
  private sessionId: string;
  private options: TerminalOptions;

  constructor(sessionId: string, options: TerminalOptions) {
    super();
    this.sessionId = sessionId;
    this.options = options;
  }

  async start(sendFn: (data: string) => void) {
    // Select default shell defensively
    let shell = process.env.SHELL || (os.platform() === 'win32' ? 'powershell.exe' : '/bin/zsh');
    if (os.platform() !== 'win32' && (!shell || !fs.existsSync(shell))) {
      shell = fs.existsSync('/bin/zsh') ? '/bin/zsh' : (fs.existsSync('/bin/bash') ? '/bin/bash' : '/bin/sh');
    }
    
    // Defensively inspect the resolved shell executable path and log details
    console.log(`Inspecting resolved shell path: "${shell}"`);
    const exists = fs.existsSync(shell);
    console.log(`Shell exists: ${exists}`);
    if (exists) {
      try {
        const stats = fs.statSync(shell);
        console.log(`Shell stats: mode=${stats.mode}, isFile=${stats.isFile()}`);
      } catch (err: any) {
        console.error(`Failed to stat shell: ${err.message}`);
      }
    } else {
      const fallbackShell = os.platform() === 'win32' ? 'cmd.exe' : '/bin/sh';
      console.warn(`Shell executable not found at "${shell}". Falling back to "${fallbackShell}".`);
      shell = fallbackShell;
    }

    // Verify if cwd exists using fs.existsSync(cwd). If not, fall back to os.homedir().
    let cwd = this.options.cwd || os.homedir() || process.cwd();
    if (!fs.existsSync(cwd)) {
      console.log(`Resolved cwd "${cwd}" does not exist, falling back to homedir`);
      cwd = os.homedir();
    }
    if (!fs.existsSync(cwd)) {
      cwd = process.cwd();
    }
    console.log(`Spawning PTY with shell="${shell}", cwd="${cwd}"`);

    try {
      // Spawn pty process
      this.ptyProcess = pty.spawn(shell, [], {
        name: 'xterm-color',
        cols: this.options.cols || 80,
        rows: this.options.rows || 24,
        cwd: cwd,
        env: { ...process.env, ...this.options.env }
      });

      // Pipe process output to the sender callback
      this.ptyProcess.onData((data) => {
        sendFn(data);
        this.emit('data', data);
      });

      this.ptyProcess.onExit(({ exitCode, signal }) => {
        this.emit('exit', { exitCode, signal });
      });
    } catch (err: any) {
      console.error("Failed to spawn PTY shell:", err);
      setTimeout(() => {
        sendFn(`Failed to spawn local terminal: ${err.message || err}\r\n$ `);
      }, 100);
    }
  }

  write(data: string) {
    if (this.ptyProcess) {
      this.ptyProcess.write(data);
    }
  }

  resize(cols: number, rows: number) {
    if (this.ptyProcess) {
      try {
        this.ptyProcess.resize(cols, rows);
      } catch (e) {
        console.error(`Error resizing terminal session ${this.sessionId}:`, e);
      }
    }
  }

  kill() {
    if (this.ptyProcess) {
      try {
        this.ptyProcess.kill();
      } catch (e) {
        console.error(`Error killing terminal session ${this.sessionId}:`, e);
      }
      this.ptyProcess = null;
    }
  }
}
