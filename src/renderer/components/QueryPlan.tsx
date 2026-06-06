import React from 'react';
import { GitCommit, GitFork, ArrowDown, Activity, DollarSign } from 'lucide-react';
import { useTabStore } from '../stores/useTabStore';
import { useUIStore } from '../stores/useUIStore';

interface PlanNode {
  type: string;
  details: string;
  cost?: string;
  rows?: string;
  width?: string;
  children: PlanNode[];
}

export const QueryPlan: React.FC = () => {
  const { theme } = useUIStore();
  const { tabs, activeTabId } = useTabStore();

  const isDark = theme === 'dark';
  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];
  const query = activeTab.query;
  const results = activeTab.results;

  if (!results || !results.rows || results.rows.length === 0) {
    return (
      <div className={`p-8 text-center text-xs font-mono ${isDark ? 'text-zinc-500' : 'text-zinc-400'}`}>
        No query execution plan available. Run an EXPLAIN query to view the plan.
      </div>
    );
  }

  // Helper to parse PostgreSQL-style text explain plans
  const parsePgPlan = (rows: Record<string, any>[]): PlanNode | null => {
    // Find the explain column (usually 'QUERY PLAN' or similar)
    const colName = Object.keys(rows[0]).find(k => k.toLowerCase().includes('plan')) || Object.keys(rows[0])[0];
    if (!colName) return null;

    const lines = rows.map(r => String(r[colName]));
    const rootNodes: { node: PlanNode; indent: number }[] = [];

    lines.forEach((line) => {
      // Calculate indentation level
      const indent = line.search(/\S/);
      if (indent === -1) return;

      const cleanLine = line.trim();
      // Extract step type, costs, rows, etc.
      // E.g. ->  Seq Scan on users  (cost=0.00..35.50 rows=2550 width=100)
      const costMatch = cleanLine.match(/cost=([\d\.]+)\.\.([\d\.]+)/);
      const rowsMatch = cleanLine.match(/rows=(\d+)/);
      const widthMatch = cleanLine.match(/width=(\d+)/);

      let cost = '';
      if (costMatch) {
        cost = `${costMatch[1]}..${costMatch[2]}`;
      }
      const rowsCount = rowsMatch ? rowsMatch[1] : undefined;
      const width = widthMatch ? widthMatch[1] : undefined;

      // Extract the main operation and details
      let mainText = cleanLine.replace(/->\s*/, '').replace(/\(cost=.+\)/, '').trim();
      let type = 'Operation';
      let details = mainText;

      const knownTypes = [
        'Seq Scan', 'Index Scan', 'Index Only Scan', 'Bitmap Heap Scan', 'Bitmap Index Scan',
        'Hash Join', 'Merge Join', 'Nested Loop', 'Hash', 'Sort', 'Group', 'Aggregate',
        'Limit', 'Filter', 'Gather', 'Merge', 'Materialize', 'Result'
      ];

      for (const kt of knownTypes) {
        if (mainText.startsWith(kt)) {
          type = kt;
          details = mainText.substring(kt.length).trim();
          break;
        }
      }

      if (type === 'Operation') {
        const firstWord = mainText.split(' ')[0];
        if (firstWord) {
          type = firstWord;
          details = mainText.substring(firstWord.length).trim();
        }
      }

      const node: PlanNode = {
        type,
        details,
        cost,
        rows: rowsCount,
        width,
        children: []
      };

      // Construct hierarchy
      if (rootNodes.length === 0) {
        rootNodes.push({ node, indent });
      } else {
        // Find parent
        while (rootNodes.length > 0 && rootNodes[rootNodes.length - 1].indent >= indent) {
          rootNodes.pop();
        }
        if (rootNodes.length > 0) {
          rootNodes[rootNodes.length - 1].node.children.push(node);
        }
        rootNodes.push({ node, indent });
      }
    });

    return rootNodes[0]?.node || null;
  };

  // Check if it's PostgreSQL style or tabular (MySQL / SQLite)
  const isPgStyle = Object.keys(results.rows[0]).some(k => k.toLowerCase().includes('plan'));
  let rootNode: PlanNode | null = null;
  let genericNodes: PlanNode[] = [];

  if (isPgStyle) {
    rootNode = parsePgPlan(results.rows);
  } else {
    // Generate generic node list for MySQL or SQLite explain formats
    genericNodes = results.rows.map((row) => {
      const type = row.select_type || row.opcode || 'Step';
      const details = [
        row.table ? `table: ${row.table}` : '',
        row.type ? `type: ${row.type}` : '',
        row.key ? `key: ${row.key}` : '',
        row.comment ? `comment: ${row.comment}` : '',
        row.p4 ? `p4: ${row.p4}` : '',
        row.Extra ? `extra: ${row.Extra}` : ''
      ].filter(Boolean).join(', ');

      return {
        type,
        details,
        rows: row.rows !== undefined ? String(row.rows) : undefined,
        children: []
      };
    });
  }

  const renderNode = (node: PlanNode, isRoot = false): React.JSX.Element => {
    // Styling based on operation type
    let colorClass = 'border-zinc-700 bg-zinc-800/80 text-zinc-100';
    if (theme === 'light') {
      colorClass = 'border-zinc-200 bg-white text-zinc-800';
    }

    if (node.type.includes('Scan')) {
      colorClass = isDark ? 'border-green-800/80 bg-green-950/20 text-green-200' : 'border-green-200 bg-green-50 text-green-900';
    } else if (node.type.includes('Join') || node.type.includes('Loop')) {
      colorClass = isDark ? 'border-blue-800/80 bg-blue-950/20 text-blue-200' : 'border-blue-200 bg-blue-50 text-blue-900';
    } else if (node.type.includes('Sort') || node.type.includes('Limit')) {
      colorClass = isDark ? 'border-yellow-800/80 bg-yellow-950/20 text-yellow-250' : 'border-yellow-200 bg-yellow-50 text-yellow-900';
    }

    return (
      <div className="flex flex-col items-center select-none" data-testid={`query-plan-node-${node.type.replace(/\s+/g, '-')}`}>
        {/* Node Card */}
        <div className={`w-64 rounded-xl border p-3.5 shadow-md flex flex-col space-y-1.5 transition-all hover:scale-[1.02] duration-200 ${colorClass}`}>
          <div className="flex items-center justify-between">
            <span className="font-outfit font-bold text-xs uppercase tracking-wide truncate">{node.type}</span>
            <GitCommit className="h-3.5 w-3.5 text-blue-500 shrink-0" />
          </div>
          
          <span className="font-mono text-[9px] opacity-75 break-words line-clamp-2">{node.details}</span>

          <div className="flex items-center space-x-3 pt-1 border-t border-current/10 text-[9px] font-mono">
            {node.rows && (
              <span className="flex items-center space-x-0.5">
                <Activity className="h-3 w-3 shrink-0 opacity-70" />
                <span>Rows: {node.rows}</span>
              </span>
            )}
            {node.cost && (
              <span className="flex items-center space-x-0.5">
                <DollarSign className="h-3 w-3 shrink-0 opacity-70" />
                <span className="truncate">Cost: {node.cost}</span>
              </span>
            )}

          </div>
        </div>

        {/* Children Render */}
        {node.children && node.children.length > 0 && (
          <div className="flex flex-col items-center mt-3 relative w-full">
            <div className={`w-[1px] h-4 ${isDark ? 'bg-zinc-800' : 'bg-zinc-300'}`} />
            <div className="flex space-x-6 relative">
              {node.children.map((child, i) => (
                <div key={i} className="flex flex-col items-center relative">
                  {node.children.length > 1 && (
                    <div className={`absolute top-0 h-[1px] ${isDark ? 'bg-zinc-800' : 'bg-zinc-300'}`}
                      style={{
                        left: i === 0 ? '50%' : '0',
                        right: i === node.children.length - 1 ? '50%' : '0',
                        width: '100%'
                      }}
                    />
                  )}
                  <div className={`w-[1px] h-3 ${isDark ? 'bg-zinc-800' : 'bg-zinc-300'}`} />
                  {renderNode(child)}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div 
      className={`flex-1 flex flex-col min-h-0 relative overflow-hidden transition-colors ${
        isDark ? 'bg-zinc-950 text-zinc-150' : 'bg-zinc-50 text-zinc-800'
      }`}
      data-testid="query-plan-container"
    >
      <div className={`p-4 border-b flex items-center justify-between transition-colors ${
        isDark ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-200 bg-white'
      }`}>
        <div className="flex items-center space-x-2">
          <GitFork className="h-4.5 w-4.5 text-blue-500" />
          <h2 className="text-sm font-bold font-outfit uppercase tracking-wider">Visual Query Execution Plan</h2>
        </div>
        <div className="text-[10px] opacity-75 font-mono max-w-[50%] truncate">
          Query: {query}
        </div>
      </div>

      <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-start min-h-[300px]">
        {rootNode ? (
          <div className="py-4">
            {renderNode(rootNode, true)}
          </div>
        ) : genericNodes.length > 0 ? (
          <div className="flex flex-col items-center space-y-4 py-4">
            {genericNodes.map((node, i) => (
              <React.Fragment key={i}>
                {renderNode(node)}
                {i < genericNodes.length - 1 && (
                  <ArrowDown className={`h-4 w-4 ${isDark ? 'text-zinc-800' : 'text-zinc-300'}`} />
                )}
              </React.Fragment>
            ))}
          </div>
        ) : (
          <div className={`text-xs font-mono ${isDark ? 'text-zinc-650' : 'text-zinc-400'}`}>
            Unable to parse query execution plan. Below is the raw table representation of the plan data.
          </div>
        )}
      </div>
    </div>
  );
};
