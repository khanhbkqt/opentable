import React, { useState, useEffect, useRef } from 'react';
import { Search, Sun, Moon, Terminal, Plus, Bot, Database, Layers, LayoutGrid } from 'lucide-react';
import { useUIStore } from '../stores/useUIStore';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useTabStore } from '../stores/useTabStore';
import { useQueryExecutor } from '../hooks/useQueryExecutor';
import { useAIAssistant } from '../hooks/useAIAssistant';

export const CommandPalette: React.FC = () => {
  const {
    isCommandPaletteOpen: isOpen,
    setCommandPaletteOpen,
    theme,
    setTheme,
    setTerminalOpen,
  } = useUIStore();
  const { schemaTables: tables } = useConnectionStore();
  const { newTab } = useTabStore();
  const { handleSelectTable: onSelectTable } = useQueryExecutor();
  const { handleAiExplain: onExplainQuery } = useAIAssistant();

  const onClose = () => setCommandPaletteOpen(false);

  const [search, setSearch] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setSearch('');
      setSelectedIndex(0);
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  const isDark = theme === 'dark';

  // Build the list of available commands and tables
  const staticCommands = [
    {
      id: 'light-mode',
      label: 'Switch to Light Mode',
      icon: <Sun className="h-4 w-4 text-yellow-500" />,
      action: () => {
        setTheme('light');
        onClose();
      },
    },
    {
      id: 'dark-mode',
      label: 'Switch to Dark Mode',
      icon: <Moon className="h-4 w-4 text-indigo-400" />,
      action: () => {
        setTheme('dark');
        onClose();
      },
    },
    {
      id: 'open-terminal',
      label: 'Open Terminal',
      icon: <Terminal className="h-4 w-4 text-blue-400" />,
      action: () => {
        setTerminalOpen(true);
        onClose();
      },
    },
    {
      id: 'new-query-tab',
      label: 'New Query Tab',
      icon: <Plus className="h-4 w-4 text-green-400" />,
      action: () => {
        newTab();
        onClose();
      },
    },
    {
      id: 'explain-query',
      label: 'Explain Query',
      icon: <Bot className="h-4 w-4 text-purple-400" />,
      action: () => {
        onExplainQuery();
        onClose();
      },
    },
    {
      id: 'open-er-diagram',
      label: 'Open ER Diagram',
      icon: <Layers className="h-4 w-4 text-orange-400" />,
      action: () => {
        const tabStore = useTabStore.getState()
        const erTab = tabStore.tabs.find(t => t.type === 'er')
        if (erTab) {
          tabStore.setActiveTabId(erTab.id)
        } else {
          tabStore.newTab({
            name: 'ER Diagram',
            type: 'er',
            query: ''
          })
        }
        onClose();
      },
    },
    {
      id: 'open-dashboard',
      label: 'Open Telemetry Dashboard',
      icon: <LayoutGrid className="h-4 w-4 text-teal-400" />,
      action: () => {
        const tabStore = useTabStore.getState()
        const dbTab = tabStore.tabs.find(t => t.type === 'dashboard')
        if (dbTab) {
          tabStore.setActiveTabId(dbTab.id)
        } else {
          tabStore.newTab({
            name: 'Dashboard',
            type: 'dashboard',
            query: ''
          })
        }
        onClose();
      },
    },
  ];

  const tableCommands = tables.map((t) => ({
    id: `table-${t.name}`,
    label: `Select table: ${t.name}`,
    icon: <Database className="h-4 w-4 text-zinc-400" />,
    action: () => {
      onSelectTable(t.name);
      onClose();
    },
  }));

  const allItems = [...staticCommands, ...tableCommands];
  const filteredItems = allItems.filter((item) =>
    item.label.toLowerCase().includes(search.toLowerCase())
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1) % filteredItems.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex]);

  if (!isOpen) return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] px-4 bg-black/60 backdrop-blur-sm"
      data-testid="command-palette"
    >
      <div
        className={`w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden backdrop-blur-md transition-colors duration-200 ${
          isDark ? 'border-zinc-800 bg-zinc-900/90 text-zinc-100' : 'border-zinc-200 bg-white/90 text-zinc-800'
        }`}
      >
        {/* Search Input */}
        <div className={`flex items-center px-4 py-3 border-b ${isDark ? 'border-zinc-800' : 'border-zinc-200'}`}>
          <Search className={`h-4 w-4 mr-3 ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or table name..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            className={`w-full text-sm bg-transparent focus:outline-none placeholder-zinc-500`}
            data-testid="command-palette-input"
          />
        </div>

        {/* Command Items List */}
        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filteredItems.length > 0 ? (
            filteredItems.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <div
                  key={item.id}
                  data-testid={`command-palette-item-${item.id}`}
                  onClick={item.action}
                  className={`flex items-center space-x-3 px-3 py-2.5 rounded-lg cursor-pointer transition text-xs ${
                    isSelected
                      ? isDark
                        ? 'bg-blue-600/20 text-blue-400 font-semibold border-l-2 border-blue-500 pl-2.5'
                        : 'bg-blue-50 text-blue-600 font-semibold border-l-2 border-blue-500 pl-2.5'
                      : isDark
                      ? 'text-zinc-300 hover:bg-zinc-800/40 hover:text-white'
                      : 'text-zinc-700 hover:bg-zinc-100 hover:text-black'
                  }`}
                >
                  {item.icon}
                  <span className="flex-1 truncate">{item.label}</span>
                  {isSelected && (
                    <span className={`text-[10px] uppercase font-mono tracking-wider ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
                      [Enter]
                    </span>
                  )}
                </div>
              );
            })
          ) : (
            <div className={`text-center py-6 text-xs ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
              No commands or tables matched your search.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={`px-4 py-2 text-[10px] flex items-center justify-between border-t ${isDark ? 'border-zinc-800 text-zinc-555' : 'border-zinc-200 text-zinc-400'}`}>
          <span>Use arrows to navigate, enter to select.</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  );
};
