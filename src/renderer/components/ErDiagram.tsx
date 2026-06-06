import React, { useEffect, useState, useRef } from 'react';
import { Database, Key, HelpCircle, ArrowRight } from 'lucide-react';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useUIStore } from '../stores/useUIStore';

interface Column {
  name: string;
  type: string;
  isNullable: boolean;
  isPrimaryKey: boolean;
}

interface Table {
  name: string;
  columns: Column[];
}

interface Relationship {
  fromTable: string;
  fromCol: string;
  toTable: string;
  toCol: string;
}

export const ErDiagram: React.FC = () => {
  const { theme } = useUIStore();
  const { schemaTables } = useConnectionStore();

  const isDark = theme === 'dark';
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredTable, setHoveredTable] = useState<string | null>(null);
  const [tablePositions, setTablePositions] = useState<Record<string, { x: number; y: number; w: number; h: number }>>({});
  const [, setResizeCounter] = useState(0);

  // Infer relationships
  const relationships: Relationship[] = [];
  schemaTables.forEach((table) => {
    table.columns.forEach((col) => {
      const colName = col.name.toLowerCase();
      if (colName.endsWith('_id') || colName.endsWith('id')) {
        // Strip _id or id to guess foreign table name
        let targetPrefix = colName.endsWith('_id') 
          ? colName.slice(0, -3) 
          : colName.slice(0, -2);
        
        // Find matching table (try exact prefix, pluralized, etc.)
        const targetTable = schemaTables.find(t => {
          const tName = t.name.toLowerCase();
          return tName === targetPrefix || 
                 tName === targetPrefix + 's' || 
                 tName === targetPrefix + 'es' ||
                 tName.replace(/s$/, '') === targetPrefix;
        });

        if (targetTable && targetTable.name !== table.name) {
          const pkCol = targetTable.columns.find(c => c.isPrimaryKey) || targetTable.columns[0];
          relationships.push({
            fromTable: table.name,
            fromCol: col.name,
            toTable: targetTable.name,
            toCol: pkCol?.name || 'id'
          });
        }
      }
    });
  });

  // Calculate table positions on render/resize
  const updatePositions = () => {
    if (!containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const positions: Record<string, { x: number; y: number; w: number; h: number }> = {};

    schemaTables.forEach((table) => {
      const el = document.getElementById(`er-table-${table.name}`);
      if (el) {
        const rect = el.getBoundingClientRect();
        positions[table.name] = {
          x: rect.left - containerRect.left + rect.width / 2,
          y: rect.top - containerRect.top + rect.height / 2,
          w: rect.width,
          h: rect.height
        };
      }
    });
    setTablePositions(positions);
  };

  useEffect(() => {
    updatePositions();
    // Re-check after layout stability
    const timer = setTimeout(updatePositions, 100);
    
    const handleResize = () => {
      updatePositions();
      setResizeCounter(c => c + 1);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      clearTimeout(timer);
    };
  }, [schemaTables]);

  return (
    <div 
      className={`flex-1 flex flex-col min-h-0 relative select-none overflow-hidden transition-colors ${
        isDark ? 'bg-zinc-950 text-zinc-150' : 'bg-zinc-50 text-zinc-800'
      }`}
      data-testid="er-diagram-container"
    >
      <div className={`p-4 border-b flex items-center justify-between transition-colors ${
        isDark ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-200 bg-white'
      }`}>
        <div className="flex items-center space-x-2">
          <Database className="h-4.5 w-4.5 text-blue-500" />
          <h2 className="text-sm font-bold font-outfit uppercase tracking-wider">Visual ER Diagram</h2>
        </div>
        <div className="text-[10px] opacity-75 font-mono">
          Inferred Relationships: {relationships.length} • Tables: {schemaTables.length}
        </div>
      </div>

      <div 
        ref={containerRef}
        className="flex-1 overflow-auto p-8 relative min-h-[400px]"
      >
        {/* SVG relationships lines layer */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-0">
          <defs>
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="6"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={isDark ? '#3b82f6' : '#2563eb'} />
            </marker>
          </defs>

          {relationships.map((rel, idx) => {
            const fromPos = tablePositions[rel.fromTable];
            const toPos = tablePositions[rel.toTable];

            if (!fromPos || !toPos) return null;

            // Draw line from edge of fromPos to toPos
            const dx = toPos.x - fromPos.x;
            const dy = toPos.y - fromPos.y;
            const angle = Math.atan2(dy, dx);

            // Approximate intersection points on the cards' boundaries
            const fromX = fromPos.x + (fromPos.w / 2) * Math.cos(angle);
            const fromY = fromPos.y + (fromPos.h / 2) * Math.sin(angle);
            const toX = toPos.x - (toPos.w / 2) * Math.cos(angle);
            const toY = toPos.y - (toPos.h / 2) * Math.sin(angle);

            const isRelatedHovered = 
              hoveredTable === rel.fromTable || 
              hoveredTable === rel.toTable;

            return (
              <g key={idx}>
                {/* Visual Line */}
                <path
                  d={`M ${fromX} ${fromY} C ${(fromX + toX) / 2} ${fromY}, ${(fromX + toX) / 2} ${toY}, ${toX} ${toY}`}
                  fill="none"
                  stroke={
                    isRelatedHovered
                      ? '#3b82f6' 
                      : (isDark ? 'rgba(63, 63, 70, 0.4)' : 'rgba(228, 228, 231, 0.8)')
                  }
                  strokeWidth={isRelatedHovered ? 2.5 : 1.5}
                  markerEnd="url(#arrow)"
                  className="transition-all duration-200"
                />
              </g>
            );
          })}
        </svg>

        {/* Tables list container */}
        <div className="relative z-10 flex flex-wrap gap-8 justify-center items-start">
          {schemaTables.map((table) => {
            const isHovered = hoveredTable === table.name;
            const hasHoveredRelation = relationships.some(
              (r) => 
                hoveredTable !== null && 
                ((r.fromTable === table.name && r.toTable === hoveredTable) || 
                 (r.toTable === table.name && r.fromTable === hoveredTable))
            );

            return (
              <div
                key={table.name}
                id={`er-table-${table.name}`}
                onMouseEnter={() => setHoveredTable(table.name)}
                onMouseLeave={() => setHoveredTable(null)}
                className={`w-60 rounded-xl border transition-all duration-300 shadow-lg ${
                  isHovered 
                    ? 'scale-[1.03] ring-2 ring-blue-500/50' 
                    : hasHoveredRelation 
                    ? 'border-blue-400 bg-blue-500/5' 
                    : ''
                } ${
                  isDark 
                    ? 'border-zinc-800 bg-zinc-900/90 text-zinc-100' 
                    : 'border-zinc-200 bg-white/90 text-zinc-800'
                }`}
                data-testid={`er-table-card-${table.name}`}
              >
                {/* Table Card Header */}
                <div className={`px-4 py-3 border-b flex items-center space-x-2 rounded-t-xl transition-colors ${
                  isDark ? 'border-zinc-800 bg-zinc-950/40' : 'border-zinc-200 bg-zinc-50'
                }`}>
                  <Database className="h-4 w-4 text-blue-500" />
                  <span className="font-mono font-bold text-xs truncate">{table.name}</span>
                </div>

                {/* Columns List */}
                <div className="p-3 space-y-1.5 font-mono text-[10px]">
                  {table.columns.map((col) => (
                    <div 
                      key={col.name} 
                      className={`flex items-center justify-between px-1.5 py-1 rounded transition-colors ${
                        isDark ? 'hover:bg-zinc-850' : 'hover:bg-zinc-100'
                      }`}
                    >
                      <div className="flex items-center space-x-1.5">
                        {col.isPrimaryKey ? (
                          <Key className="h-3 w-3 text-yellow-500" />
                        ) : (
                          <span className="w-3" />
                        )}
                        <span className={`font-semibold ${col.isPrimaryKey ? 'text-yellow-500' : ''}`}>{col.name}</span>
                      </div>
                      <span className={`opacity-60 text-[9px] uppercase ${isDark ? 'text-zinc-400' : 'text-zinc-500'}`}>{col.type}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
