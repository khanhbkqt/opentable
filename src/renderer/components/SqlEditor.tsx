import React, { useEffect, useRef, useState } from 'react'
import { Play, FolderOpen, Save, Clock } from 'lucide-react'
import { useTabStore } from '../stores/useTabStore'
import { useUIStore } from '../stores/useUIStore'
import { useConnectionStore } from '../stores/useConnectionStore'
import { useQueryExecutor } from '../hooks/useQueryExecutor'
import { formatSql } from '../../shared/sqlUtils'
import { QueryHistoryPanel } from './QueryHistoryPanel'
import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor'
import { initVimMode } from 'monaco-vim'

// Configure Monaco to use locally installed files (offline/network-safe)
loader.config({ monaco });

export const SqlEditor: React.FC = () => {
  const { theme } = useUIStore()
  const { schemaCache } = useConnectionStore()
  const { tabs, activeTabId, updateActiveTab } = useTabStore()
  const {
    executeQuery,
    handleQueryChange,
    autocompleteVisible,
    autocompleteQuery,
    selectAutocomplete,
    allKeywords,
  } = useQueryExecutor()

  const [showHistory, setShowHistory] = useState(false)
  const [editorHeight, setEditorHeight] = useState(240)

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
  const connectionId = activeTab?.connectionId ?? ''
  const editorRef = useRef<any>(null);
  const vimModeRef = useRef<any>(null);
  const completionDisposableRef = useRef<{ dispose: () => void } | null>(null);


  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    const startY = e.clientY
    const startHeight = editorHeight

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = moveEvent.clientY - startY
      const newHeight = Math.max(100, Math.min(800, startHeight + deltaY))
      setEditorHeight(newHeight)
    }

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  // Sync Vim Mode status
  useEffect(() => {
    if (activeTab.isVimMode) {
      if (editorRef.current && !vimModeRef.current) {
        const statusNode = document.getElementById('vim-status-bar');
        vimModeRef.current = initVimMode(editorRef.current, statusNode);
      }
    } else {
      if (vimModeRef.current) {
        vimModeRef.current.dispose();
        vimModeRef.current = null;
        const statusNode = document.getElementById('vim-status-bar');
        if (statusNode) statusNode.innerHTML = '';
      }
    }
  }, [activeTab.isVimMode, editorRef.current]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      if (vimModeRef.current) {
        vimModeRef.current.dispose();
      }
    };
  }, []);

  // Register Monaco formatting provider
  useEffect(() => {
    const disposable = monaco.languages.registerDocumentFormattingEditProvider('sql', {
      provideDocumentFormattingEdits(model) {
        return [{
          range: model.getFullModelRange(),
          text: formatSql(model.getValue())
        }];
      }
    });
    return () => disposable.dispose();
  }, []);

  // Register SQL completion provider — disposed and re-registered whenever the active
  // tab's connection (and therefore its schema) changes.
  const schema = schemaCache[connectionId] ?? { tables: [], databases: [] }

  useEffect(() => {
    // Dispose any previously registered provider before registering a new one.
    if (completionDisposableRef.current) {
      completionDisposableRef.current.dispose();
      completionDisposableRef.current = null;
    }

    const SQL_KEYWORDS = [
      'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT JOIN', 'INNER JOIN',
      'RIGHT JOIN', 'FULL OUTER JOIN', 'GROUP BY', 'ORDER BY', 'HAVING',
      'LIMIT', 'OFFSET', 'INSERT INTO', 'UPDATE', 'DELETE FROM', 'CREATE TABLE',
      'DROP TABLE', 'ALTER TABLE', 'AND', 'OR', 'NOT', 'IN', 'LIKE', 'ILIKE',
      'IS NULL', 'IS NOT NULL', 'BETWEEN', 'EXISTS', 'COUNT', 'SUM', 'AVG',
      'MAX', 'MIN', 'DISTINCT', 'AS', 'ON', 'SET', 'VALUES', 'RETURNING',
      'WITH', 'UNION', 'UNION ALL', 'EXCEPT', 'INTERSECT', 'CASE', 'WHEN',
      'THEN', 'ELSE', 'END', 'COALESCE', 'NULLIF', 'CAST', 'ASC', 'DESC',
    ];

    // Capture schema at registration time so the closure stays stable.
    const capturedTables = schema.tables as Array<{ name: string; columns: Array<{ name: string; type: string }> }>;

    const disposable = monaco.languages.registerCompletionItemProvider('sql', {
      triggerCharacters: [' ', '.', '(', ','],
      provideCompletionItems: (model, position) => {
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const textUntilPosition = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column,
        });

        const suggestions: monaco.languages.CompletionItem[] = [];

        // Column completions after `tableName.`
        const dotMatch = textUntilPosition.match(/(\w+)\.(\w*)$/);
        if (dotMatch) {
          const tblName = dotMatch[1];
          const table = capturedTables.find(t => t.name === tblName);
          if (table) {
            table.columns.forEach(col => {
              suggestions.push({
                label: col.name,
                kind: monaco.languages.CompletionItemKind.Field,
                detail: col.type,
                insertText: col.name,
                range,
              });
            });
            return { suggestions };
          }
        }

        // SQL keyword suggestions
        SQL_KEYWORDS.forEach(kw => {
          suggestions.push({
            label: kw,
            kind: monaco.languages.CompletionItemKind.Keyword,
            insertText: kw,
            range,
          });
        });

        // Also surface any extra keywords provided by useQueryExecutor
        allKeywords.forEach(kw => {
          if (!SQL_KEYWORDS.includes(kw)) {
            suggestions.push({
              label: kw,
              kind: monaco.languages.CompletionItemKind.Keyword,
              insertText: kw,
              range,
            });
          }
        });

        // Table suggestions
        capturedTables.forEach(table => {
          suggestions.push({
            label: table.name,
            kind: monaco.languages.CompletionItemKind.Class,
            detail: 'Table',
            insertText: table.name,
            range,
          });

          // Column suggestions (global, with table context in detail)
          table.columns.forEach(col => {
            suggestions.push({
              label: col.name,
              kind: monaco.languages.CompletionItemKind.Field,
              detail: `${table.name}.${col.name} (${col.type})`,
              insertText: col.name,
              range,
            });
          });
        });

        return { suggestions };
      },
    });

    completionDisposableRef.current = disposable;

    return () => {
      disposable.dispose();
      completionDisposableRef.current = null;
    };
  }, [connectionId, schema, allKeywords]);

  // Sync Monaco model value whenever activeTab.query changes from outside the editor
  // (e.g., history restore, autocomplete selection, file open)
  const prevQueryRef = useRef<string>('');
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const currentMonacoValue = editor.getValue();
    if (currentMonacoValue !== activeTab.query) {
      editor.setValue(activeTab.query);
      // Move cursor to end
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        const lastCol = model.getLineLength(lineCount) + 1;
        editor.setPosition({ lineNumber: lineCount, column: lastCol });
      }
    }
    prevQueryRef.current = activeTab.query;
  }, [activeTab.query]);

  const handleEditorDidMount = (editor: any) => {
    editorRef.current = editor;
    
    // Sync initial value if it differs from the loaded editor content
    const currentMonacoValue = editor.getValue();
    if (currentMonacoValue !== activeTab.query) {
      editor.setValue(activeTab.query);
      const model = editor.getModel();
      if (model) {
        const lineCount = model.getLineCount();
        const lastCol = model.getLineLength(lineCount) + 1;
        editor.setPosition({ lineNumber: lineCount, column: lastCol });
      }
    }
    
    prevQueryRef.current = activeTab.query;
    
    // Set Vim mode keybindings if Vim Mode is active
    if (activeTab.isVimMode && !vimModeRef.current) {
      const statusNode = document.getElementById('vim-status-bar');
      vimModeRef.current = initVimMode(editor, statusNode);
    }
  };

  const handleOpenQuery = async () => {
    try {
      const res = await window.config.openQueryFromFile()
      if (res.success && typeof res.content === 'string') {
        handleQueryChange(res.content)
      } else if (res.error && !res.error.includes('cancelled')) {
        alert(`Failed to open file: ${res.error}`)
      }
    } catch (err: any) {
      alert(`Error opening file: ${err.message}`)
    }
  }

  const handleSaveQuery = async () => {
    try {
      const res = await window.config.saveQueryToFile(activeTab.query)
      if (res.success) {
        // Success
      } else if (res.error && !res.error.includes('cancelled')) {
        alert(`Failed to save file: ${res.error}`)
      }
    } catch (err: any) {
      alert(`Error saving file: ${err.message}`)
    }
  }

  const handleFormatQuery = () => {
    const formatted = formatSql(activeTab.query)
    updateActiveTab({ query: formatted })
  }

  const isDark = theme === 'dark';

  return (<>
    <div 
      className={`relative flex flex-col p-4 border-b transition-colors duration-200 ${isDark ? 'border-zinc-800 bg-zinc-950/20' : 'border-zinc-200 bg-[#fbfbfb]'}`} 
      data-testid="query-editor"
    >
      <div className="flex justify-between items-center mb-3">
        <div className="flex items-center space-x-3 text-xs">
          <span className={`font-bold font-outfit uppercase tracking-wider ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>SQL Query Editor</span>
          <label className={`flex items-center space-x-1.5 cursor-pointer select-none font-medium ${isDark ? 'text-zinc-400 hover:text-zinc-200' : 'text-zinc-650 hover:text-zinc-900'}`}>
            <input 
              type="checkbox" 
              checked={activeTab.isVimMode} 
              onChange={(e) => updateActiveTab({ isVimMode: e.target.checked })}
              className={`rounded border transition-colors ${isDark ? 'bg-zinc-900 border-zinc-700 text-blue-500 focus:ring-zinc-800' : 'bg-white border-zinc-300 text-blue-600 focus:ring-blue-200'}`}
              data-testid="query-vim-toggle"
            />
            <span>Vim Mode</span>
          </label>
        </div>
        
        {/* Action buttons */}
        <div className="flex items-center space-x-2 relative z-[60]">
          <button 
            data-testid="query-format-btn"
            onClick={handleFormatQuery}
            className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition shadow-sm ${
              isDark 
                ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white' 
                : 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-650 hover:text-zinc-900'
            }`}
            title="Format SQL query"
          >
            <span>Format SQL</span>
          </button>

          <button 
            data-testid="query-open-btn"
            onClick={handleOpenQuery}
            className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition shadow-sm ${
              isDark 
                ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white' 
                : 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-650 hover:text-zinc-900'
            }`}
            title="Open query from .sql file"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open SQL</span>
          </button>
          
          <button 
            data-testid="query-save-btn"
            onClick={handleSaveQuery}
            className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition shadow-sm ${
              isDark 
                ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white' 
                : 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-650 hover:text-zinc-900'
            }`}
            title="Save query to .sql file"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save SQL</span>
          </button>
 
          <button 
            data-testid="query-history-btn"
            onClick={() => setShowHistory((v) => !v)}
            className={`flex items-center space-x-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold border transition shadow-sm ${
              isDark 
                ? 'bg-zinc-900 border-zinc-800 hover:bg-zinc-800 text-zinc-300 hover:text-white' 
                : 'bg-white border-zinc-200 hover:bg-zinc-50 text-zinc-650 hover:text-zinc-900'
            }`}
            title="Query history"
          >
            <Clock className="h-3.5 w-3.5" />
            <span>History</span>
          </button>
 
          <button 
            data-testid="query-execute-btn"
            onClick={() => executeQuery()}
            className="flex items-center space-x-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-1.5 text-xs font-bold transition shadow-sm"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Run Query</span>
          </button>
        </div>
      </div>

      {/* Hidden Textarea for Playwright E2E compatibility */}
      <textarea 
        data-testid="query-editor-textarea"
        value={activeTab.query}
        onChange={(e) => handleQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            executeQuery()
          }
        }}
        className="absolute"
        style={{
          opacity: 0.01,
          width: '1px',
          height: '1px',
          padding: 0,
          margin: 0,
          border: 'none',
          outline: 'none',
          zIndex: -1,
        }}
      />

      {/* Monaco Editor Container and Autocomplete popup wrapper */}
      <div className="relative">
        <div className={`border rounded-lg overflow-hidden transition-colors flex flex-col ${isDark ? 'border-zinc-800 bg-zinc-950' : 'border-zinc-200 bg-white'}`}>
          <div style={{ height: `${editorHeight}px` }}>
            <Editor
              key={activeTabId}
              height="100%"
              language="sql"
              defaultValue={activeTab.query}
              onChange={(val) => {
                handleQueryChange(val || '');
              }}
              onMount={handleEditorDidMount}
              theme={isDark ? 'vs-dark' : 'light'}
              options={{
                lineNumbers: 'on',
                minimap: { enabled: false },
                fontSize: 12,
                fontFamily: '"SF Mono", Monaco, Menlo, Consolas, "Courier New", monospace',
                scrollBeyondLastLine: false,
                automaticLayout: true,
                wordWrap: 'on',
                lineHeight: 18,
                padding: { top: 8, bottom: 8 },
                scrollbar: {
                  verticalScrollbarSize: 8,
                  horizontalScrollbarSize: 8,
                }
              }}
            />
          </div>
          
          {/* Vim status bar */}
          <div 
            id="vim-status-bar" 
            className={`text-[10px] font-mono px-3 py-1 border-t transition-colors ${isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-400' : 'bg-zinc-50 border-zinc-100 text-zinc-500'}`}
            style={{ display: activeTab.isVimMode ? 'block' : 'none', minHeight: '20px' }}
          />
          {/* Vertical Resize Handle at the bottom */}
          <div 
            onMouseDown={handleResizeMouseDown}
            className={`h-1 cursor-row-resize hover:bg-blue-500/80 active:bg-blue-600 transition-all duration-200 z-40 w-full border-t flex-shrink-0 ${isDark ? 'border-zinc-800 bg-zinc-900' : 'border-zinc-250 bg-zinc-50'}`}
            data-testid="sql-editor-resize-handle"
          />
        </div>

        {/* Autocomplete Popup (For E2E Test Compatibility) */}
        {autocompleteVisible && (
          <div 
            data-testid="query-autocomplete-list"
            className={`absolute z-40 left-6 bottom-full mb-1 w-64 border rounded-lg shadow-xl py-1 max-h-40 overflow-y-auto ${isDark ? 'bg-zinc-900 border-zinc-700' : 'bg-white border-zinc-200'}`}
          >
            {allKeywords
              .filter(k => k.toLowerCase().includes(autocompleteQuery.toLowerCase()))
              .map((kw, i) => (
                <div 
                  key={i}
                  onClick={() => selectAutocomplete(kw)}
                  className={`px-3 py-1.5 text-xs font-mono cursor-pointer transition ${isDark ? 'text-zinc-300 hover:bg-zinc-850 hover:text-white' : 'text-zinc-705 hover:bg-blue-50 hover:text-blue-600'}`}
                >
                  {kw}
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Display Query History */}
      {activeTab.history.length > 0 && (
        <div className="mt-3.5" data-testid="query-history-list">
          <span className={`text-[10px] font-bold font-outfit uppercase tracking-wider block mb-1.5 ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>Query History</span>
          <div className="max-h-16 overflow-y-auto space-y-1 pr-1">
            {activeTab.history.map((h, i) => (
              <div 
                key={i} 
                className={`text-[10px] font-mono p-1.5 rounded cursor-pointer truncate border transition ${isDark ? 'bg-zinc-900/50 border-zinc-800 text-zinc-400 hover:bg-zinc-800 hover:text-white' : 'bg-zinc-100/50 border-zinc-200 text-zinc-650 hover:bg-zinc-200 hover:text-zinc-900'}`} 
                onClick={() => updateActiveTab({ query: h })}
              >
                {h}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
    <QueryHistoryPanel isOpen={showHistory} onClose={() => setShowHistory(false)} />
  </>)
}
