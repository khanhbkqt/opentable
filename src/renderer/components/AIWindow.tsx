import React from 'react'
import { Bot, ChevronRight, ShieldAlert, Check, X } from 'lucide-react'
import { useAIAssistant } from '../hooks/useAIAssistant'
import { useUIStore } from '../stores/useUIStore'
import { useTabStore } from '../stores/useTabStore'

export const AIWindow: React.FC = () => {
  const { theme } = useUIStore()
  const {
    aiMessages,
    aiInput,
    setAiInput,
    handleAiChat,
    handleAiExplain,
    handleAiOptimize,
    handleApproveInline,
    handleDenyInline,
  } = useAIAssistant()

  const isDark = theme === 'dark'

  const renderMessageContent = (content: string, isDark: boolean) => {
    // Step 1: Extract and render thinking block if present
    let text = content;
    let thinkingElement: React.ReactNode = null;

    // Pattern 1: <thinking>...</thinking>
    const thinkingMatch = text.match(/<thinking>([\s\S]*?)<\/thinking>/);
    if (thinkingMatch) {
      const thinkingText = thinkingMatch[1].trim();
      text = text.replace(/<thinking>[\s\S]*?<\/thinking>/, '').trim();
      thinkingElement = (
        <details className={`mb-3 rounded-lg border text-[11px] overflow-hidden transition-colors ${
          isDark 
            ? 'bg-zinc-950/40 border-zinc-800/80 text-zinc-400' 
            : 'bg-zinc-50 border-zinc-200 text-zinc-600'
        }`}>
          <summary className="px-3 py-2 font-semibold cursor-pointer hover:opacity-85 select-none flex items-center space-x-1.5 font-sans">
            <span>Thinking Process</span>
          </summary>
          <div className={`px-3 pb-3 pt-1.5 whitespace-pre-wrap leading-relaxed border-t border-dashed font-sans ${
            isDark ? 'border-zinc-800/50' : 'border-zinc-200'
          }`}>
            {thinkingText}
          </div>
        </details>
      );
    }

    // Pattern 2: Thinking:... or Thinking Process:... (case-insensitive)
    if (!thinkingElement) {
      const thinkingProcessMatch = text.match(/^(Thinking Process|Thinking):\s*([\s\S]*?)(?=(?:\r?\n){2,}|$)/i);
      if (thinkingProcessMatch) {
        const thinkingText = thinkingProcessMatch[2].trim();
        text = text.replace(/^(Thinking Process|Thinking):\s*[\s\S]*?(?=(?:\r?\n){2,}|$)/i, '').trim();
        thinkingElement = (
          <details className={`mb-3 rounded-lg border text-[11px] overflow-hidden transition-colors ${
            isDark 
              ? 'bg-zinc-950/40 border-zinc-800/80 text-zinc-400' 
              : 'bg-zinc-50 border-zinc-200 text-zinc-600'
          }`}>
            <summary className="px-3 py-2 font-semibold cursor-pointer hover:opacity-85 select-none flex items-center space-x-1.5 font-sans">
              <span>Thinking Process</span>
            </summary>
            <div className={`px-3 pb-3 pt-1.5 whitespace-pre-wrap leading-relaxed border-t border-dashed font-sans ${
              isDark ? 'border-zinc-800/50' : 'border-zinc-200'
            }`}>
              {thinkingText}
            </div>
          </details>
        );
      }
    }

    // Split text by code blocks
    const parts = text.split(/(```[\s\S]*?```)/g);

    const formattedParts = parts.map((part, index) => {
      if (part.startsWith('```') && part.endsWith('```')) {
        const match = part.match(/```(\w*)\n([\s\S]*?)```/);
        const language = match ? match[1].toLowerCase() : '';
        const code = match ? match[2].trim() : part.slice(3, -3).trim();

        const isSql = language === 'sql';

        return (
          <div key={index} className={`my-3 rounded-lg border overflow-hidden shadow-sm ${
            isDark ? 'border-zinc-800' : 'border-zinc-250'
          }`}>
            <div className={`px-3 py-1.5 flex justify-between items-center text-[10px] font-mono border-b uppercase font-bold tracking-wide select-none ${
              isDark ? 'bg-zinc-950/60 border-zinc-800/80 text-zinc-500' : 'bg-zinc-50 border-zinc-200 text-zinc-500'
            }`}>
              <span>{language || 'code'}</span>
              <div className="flex items-center space-x-2">
                {isSql && (
                  <button
                    onClick={() => {
                      const tabStore = useTabStore.getState();
                      const currentActiveTab = tabStore.tabs.find((t) => t.id === tabStore.activeTabId) || tabStore.tabs[0];
                      if (currentActiveTab) {
                        tabStore.updateActiveTab({ query: code });
                        const uiStore = useUIStore.getState();
                        uiStore.setActiveView('editor');
                      }
                    }}
                    className={`px-2 py-0.5 rounded text-[9px] font-semibold transition font-sans ${
                      isDark 
                        ? 'bg-blue-600/30 text-blue-400 hover:bg-blue-600/50' 
                        : 'bg-blue-50 text-blue-600 hover:bg-blue-100'
                    }`}
                  >
                    Run Query
                  </button>
                )}
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(code);
                  }}
                  className={`px-2 py-0.5 rounded text-[9px] font-semibold transition font-sans ${
                    isDark 
                      ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300' 
                      : 'bg-zinc-200 hover:bg-zinc-300 text-zinc-650'
                  }`}
                >
                  Copy
                </button>
              </div>
            </div>
            <pre className={`p-3 overflow-x-auto text-[11px] font-mono ${
              isDark ? 'bg-zinc-950 text-zinc-300' : 'bg-zinc-50/50 text-zinc-800'
            }`}>
              <code>{code}</code>
            </pre>
          </div>
        );
      } else {
        const lines = part.split('\n');
        return (
          <div key={index} className="space-y-1.5 leading-relaxed font-sans">
            {lines.map((line, lineIdx) => {
              const isBullet = line.trim().startsWith('- ') || line.trim().startsWith('* ');
              const lineContent = isBullet ? line.replace(/^[\s]*[-*]\s+/, '') : line;

              let rendered: React.ReactNode[] = [];
              let currentStr = lineContent;
              
              const boldRegex = /\*\*([\s\S]*?)\*\*/;
              const italicRegex = /\*([\s\S]*?)\*/;
              const inlineCodeRegex = /`([\s\S]*?)`/;
              const toolUseRegex = /\[Tool Use:\s*([\s\S]*?)\]/i;

              let keyCounter = 0;
              while (currentStr.length > 0) {
                const matches = [
                  { type: 'bold', match: currentStr.match(boldRegex) },
                  { type: 'italic', match: currentStr.match(italicRegex) },
                  { type: 'code', match: currentStr.match(inlineCodeRegex) },
                  { type: 'tool', match: currentStr.match(toolUseRegex) },
                ].filter(m => m.match && m.match.index !== undefined);

                if (matches.length === 0) {
                  rendered.push(<span key={keyCounter++}>{currentStr}</span>);
                  break;
                }

                matches.sort((a, b) => (a.match!.index || 0) - (b.match!.index || 0));
                const firstMatch = matches[0];
                const matchIdx = firstMatch.match!.index || 0;
                const matchText = firstMatch.match![0];
                const matchInner = firstMatch.match![1];

                if (matchIdx > 0) {
                  rendered.push(<span key={keyCounter++}>{currentStr.substring(0, matchIdx)}</span>);
                }

                if (firstMatch.type === 'bold') {
                  rendered.push(<strong key={keyCounter++} className={`font-bold ${isDark ? 'text-white' : 'text-zinc-900'}`}>{matchInner}</strong>);
                } else if (firstMatch.type === 'italic') {
                  rendered.push(<em key={keyCounter++} className="italic">{matchInner}</em>);
                } else if (firstMatch.type === 'code') {
                  rendered.push(
                    <code key={keyCounter++} className={`px-1 py-0.5 rounded font-mono text-[10px] ${
                      isDark ? 'bg-zinc-950 text-blue-400 border border-zinc-800' : 'bg-zinc-100 text-blue-700 border border-zinc-200'
                    }`}>
                      {matchInner}
                    </code>
                  );
                } else if (firstMatch.type === 'tool') {
                  rendered.push(
                    <div key={keyCounter++} className={`my-2 px-3 py-1.5 rounded-lg border text-[10px] font-mono flex items-center space-x-2 ${
                      isDark 
                        ? 'bg-zinc-950/60 border-zinc-800/80 text-zinc-400' 
                        : 'bg-zinc-50 border-zinc-200 text-zinc-600'
                    }`}>
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
                      <span className="font-semibold text-blue-500 uppercase tracking-wider font-sans">Tool:</span>
                      <span>{matchInner}</span>
                    </div>
                  );
                }

                currentStr = currentStr.substring(matchIdx + matchText.length);
              }

              if (isBullet) {
                return (
                  <ul key={lineIdx} className="list-disc pl-4 space-y-1">
                    <li className="text-xs">{rendered}</li>
                  </ul>
                );
              }

              if (line.trim() === '') {
                return <div key={lineIdx} className="h-2" />;
              }

              return <p key={lineIdx} className="text-xs break-all whitespace-pre-wrap">{rendered}</p>;
            })}
          </div>
        );
      }
    });

    return (
      <div className="space-y-2">
        {thinkingElement}
        {formattedParts}
      </div>
    );
  };

  return (
    <aside 
      className={`w-full h-full flex flex-col min-h-0 transition-colors duration-200 ${
        isDark ? 'bg-zinc-950 text-zinc-150' : 'bg-zinc-50 text-zinc-800'
      }`} 
      data-testid="ai-chat-panel"
    >
      {/* Title Header */}
      <div className={`p-4 border-b flex items-center space-x-2 transition-colors duration-200 ${
        isDark ? 'border-zinc-850 bg-zinc-900/20' : 'border-zinc-200 bg-white'
      }`}>
        <Bot className="h-4.5 w-4.5 text-blue-500 animate-pulse" />
        <h2 className="text-xs font-bold font-outfit uppercase tracking-wider">AI Query Assistant</h2>
      </div>

      {/* AI Chat History */}
      <div 
        className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0" 
        data-testid="ai-chat-messages"
      >
        {aiMessages.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} w-full`}>
            <span className={`text-[9px] uppercase tracking-wider font-bold mb-1 ${
              isDark ? 'text-zinc-600' : 'text-zinc-400'
            }`}>
              {m.role}
            </span>
            {m.approvalRequest ? (
              <div 
                className={`w-full rounded-xl border p-4 font-sans shadow-md ${
                  isDark ? 'bg-zinc-900 border-zinc-800 text-zinc-300' : 'bg-white border-zinc-200 text-zinc-800'
                }`}
                data-testid="ai-chat-approval-card"
              >
                <div className="flex items-center space-x-2.5 border-b pb-3 border-zinc-850/50">
                  <div className="p-1.5 bg-amber-500/10 text-amber-500 rounded-lg">
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-[10px] font-bold font-outfit uppercase tracking-wider text-amber-500">
                      Yêu cầu duyệt lệnh
                    </h4>
                    <p className="text-[9px] text-zinc-400 truncate">
                      AI đang yêu cầu gọi tool <span className="font-mono text-zinc-300 font-semibold">{m.approvalRequest.toolName}</span>
                    </p>
                  </div>
                </div>

                <div className="my-3">
                  <pre className={`p-2.5 rounded-lg border font-mono text-[10px] overflow-x-auto whitespace-pre-wrap leading-relaxed max-h-36 ${
                    isDark ? 'bg-zinc-950 border-zinc-850 text-zinc-400' : 'bg-zinc-50 border-zinc-250 text-zinc-650'
                  }`}>{m.approvalRequest.detail}</pre>
                </div>

                <div className="flex items-center justify-between pt-1">
                  {m.approvalRequest.status === 'pending' ? (
                    <>
                      <div className="text-[9px] text-zinc-500 italic flex items-center space-x-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                        <span>Chờ phê duyệt...</span>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => handleDenyInline(m.approvalRequest!.requestId)}
                          data-testid="inline-deny-btn"
                          className={`px-2.5 py-1 border rounded-lg text-[9px] font-bold transition flex items-center space-x-1 hover:bg-red-500/10 hover:text-red-400 ${
                            isDark ? 'border-zinc-800 text-zinc-400' : 'border-zinc-300 text-zinc-600'
                          }`}
                        >
                          <X className="h-2.5 w-2.5" />
                          <span>Từ chối</span>
                        </button>
                        <button
                          onClick={() => handleApproveInline(m.approvalRequest!.requestId)}
                          data-testid="inline-approve-btn"
                          className="px-2.5 py-1 rounded-lg text-[9px] font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-sm flex items-center space-x-1 transition"
                        >
                          <Check className="h-2.5 w-2.5" />
                          <span>Đồng ý</span>
                        </button>
                      </div>
                    </>
                  ) : m.approvalRequest.status === 'approved' ? (
                    <div className="w-full flex items-center space-x-1.5 py-1 px-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 text-[9px] font-semibold">
                      <Check className="h-3 w-3" />
                      <span>Lệnh đã được phê duyệt và thực thi.</span>
                    </div>
                  ) : (
                    <div className="w-full flex items-center space-x-1.5 py-1 px-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-[9px] font-semibold">
                      <X className="h-3 w-3" />
                      <span>Lệnh đã bị từ chối thực thi.</span>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className={`p-3 rounded-xl text-xs leading-relaxed max-w-[95%] font-sans border shadow-sm transition-all break-all whitespace-pre-wrap ${
                m.role === 'user' 
                  ? (isDark ? 'bg-blue-600/10 border-blue-500/20 text-blue-200 self-end' : 'bg-blue-50 border-blue-100 text-blue-900 self-end') 
                  : (isDark ? 'bg-zinc-900/60 border-zinc-850 text-zinc-300' : 'bg-white border-zinc-200/80 text-zinc-800')
              }`}>
                {renderMessageContent(m.content, isDark)}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Context AI Tools */}
      <div className={`px-4 py-2 border-t flex space-x-2 transition-colors duration-200 ${
        isDark ? 'border-zinc-850 bg-zinc-900/20' : 'border-zinc-200 bg-[#f0f0f2]/60'
      }`}>
        <button 
          data-testid="ai-explain-btn"
          onClick={handleAiExplain}
          className={`flex-1 border rounded-lg py-1.5 text-xs font-semibold text-center transition ${
            isDark 
              ? 'border-zinc-800 hover:bg-zinc-900 text-zinc-400 hover:text-white' 
              : 'border-zinc-350 hover:bg-zinc-100 text-zinc-650 hover:text-zinc-900'
          }`}
        >
          Explain SQL
        </button>
        <button 
          data-testid="ai-optimize-btn"
          onClick={handleAiOptimize}
          className={`flex-1 border rounded-lg py-1.5 text-xs font-semibold text-center transition ${
            isDark 
              ? 'border-zinc-800 hover:bg-zinc-900 text-zinc-400 hover:text-white' 
              : 'border-zinc-350 hover:bg-zinc-100 text-zinc-650 hover:text-zinc-900'
          }`}
        >
          Optimize SQL
        </button>
      </div>

      {/* AI Prompt Input Bar */}
      <div className={`p-4 border-t flex items-center space-x-2 transition-colors duration-200 ${
        isDark ? 'border-zinc-850 bg-zinc-900/60' : 'border-zinc-200 bg-[#f5f5f7]'
      }`}>
        <input 
          data-testid="ai-chat-input"
          type="text" 
          value={aiInput}
          onChange={(e) => setAiInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleAiChat()
          }}
          placeholder="Ask assistant something..."
          className={`flex-1 rounded-lg px-3 py-2 text-xs border focus:outline-none transition ${
            isDark 
              ? 'bg-zinc-950 border-zinc-800 text-zinc-200 focus:border-zinc-750' 
              : 'bg-white border-zinc-200 text-zinc-800 focus:border-blue-500'
          }`}
        />
        <button 
          data-testid="ai-chat-send"
          onClick={handleAiChat}
          className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg p-2 transition flex justify-center items-center"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </aside>
  )
}
