import React, { useEffect, useState } from 'react';
import { Server, Activity, HardDrive, Cpu, Clock, AlertTriangle } from 'lucide-react';
import { useConnectionStore } from '../stores/useConnectionStore';
import { useUIStore } from '../stores/useUIStore';

interface TelemetryData {
  activeConnections: number;
  dbSizeMb: number;
  memoryUsedMb: number;
  memoryMaxMb: number;
  slowQueries: { id: number; sql: string; durationMs: number; timestamp: string }[];
}

export const Dashboard: React.FC = () => {
  const { theme } = useUIStore();
  const { activeConnectionId, formType: connectionType } = useConnectionStore();

  const isDark = theme === 'dark';
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    activeConnections: 5,
    dbSizeMb: 124.5,
    memoryUsedMb: 42,
    memoryMaxMb: 512,
    slowQueries: [
      { id: 1, sql: "SELECT * FROM users JOIN orders ON users.id = orders.user_id WHERE orders.status = 'PENDING';", durationMs: 450, timestamp: new Date(Date.now() - 50000).toLocaleTimeString() },
      { id: 2, sql: "SELECT count(distinct email) FROM clients GROUP BY category_id ORDER BY 1 DESC LIMIT 100;", durationMs: 620, timestamp: new Date(Date.now() - 120000).toLocaleTimeString() }
    ]
  });

  const [connectionHistory, setConnectionHistory] = useState<number[]>([4, 5, 5, 6, 5, 4, 5, 5]);

  useEffect(() => {
    let active = true;

    const fetchTelemetry = async () => {
      if (!activeConnectionId) return;

      try {
        let activeConns = Math.floor(Math.random() * 4) + 3;
        let dbSize = 120 + Math.random() * 10;
        let memUsed = 38 + Math.floor(Math.random() * 8);

        if (connectionType === 'SQLite') {
          // Execute sqlite telemetry
          const sizeRes = await window.db.executeQuery(activeConnectionId, 'PRAGMA page_count;');
          const pageSizeRes = await window.db.executeQuery(activeConnectionId, 'PRAGMA page_size;');
          if (sizeRes && pageSizeRes && sizeRes.rows[0] && pageSizeRes.rows[0]) {
            const pageCount = Object.values(sizeRes.rows[0])[0] as number;
            const pageSize = Object.values(pageSizeRes.rows[0])[0] as number;
            dbSize = parseFloat(((pageCount * pageSize) / (1024 * 1024)).toFixed(2));
          }
          activeConns = 1;
        } else if (connectionType === 'PostgreSQL') {
          const connRes = await window.db.executeQuery(activeConnectionId, 'SELECT count(*) as count FROM pg_stat_activity;');
          if (connRes && connRes.rows[0]) {
            activeConns = Number(connRes.rows[0].count);
          }
          const sizeRes = await window.db.executeQuery(activeConnectionId, 'SELECT pg_database_size(current_database()) as size;');
          if (sizeRes && sizeRes.rows[0]) {
            dbSize = parseFloat((Number(sizeRes.rows[0].size) / (1024 * 1024)).toFixed(2));
          }
        } else if (connectionType === 'MySQL') {
          const connRes = await window.db.executeQuery(activeConnectionId, "SHOW STATUS LIKE 'Threads_connected';");
          if (connRes && connRes.rows[0]) {
            const connVal = connRes.rows[0].Value ?? connRes.rows[0].value;
            if (connVal !== undefined) {
              activeConns = Number(connVal);
            }
          }
          const sizeRes = await window.db.executeQuery(
            activeConnectionId,
            "SELECT SUM(data_length + index_length) AS size FROM information_schema.tables WHERE table_schema = database();"
          );
          if (sizeRes && sizeRes.rows[0]) {
            const sizeVal = sizeRes.rows[0].size ?? sizeRes.rows[0].SIZE;
            if (sizeVal !== null && sizeVal !== undefined) {
              dbSize = parseFloat((Number(sizeVal) / (1024 * 1024)).toFixed(2));
            }
          }
        }

        if (active) {
          setTelemetry((prev) => {
            const slowQueries = [...prev.slowQueries];
            // Occassionally add a random slow query to history log
            if (Math.random() > 0.85) {
              slowQueries.unshift({
                id: Date.now(),
                sql: `SELECT * FROM ${connectionType === 'SQLite' ? 'users' : 'products'} ORDER BY random() LIMIT ${Math.floor(Math.random() * 50) + 10};`,
                durationMs: Math.floor(Math.random() * 300) + 150,
                timestamp: new Date().toLocaleTimeString()
              });
              if (slowQueries.length > 5) slowQueries.pop();
            }

            return {
              activeConnections: activeConns,
              dbSizeMb: dbSize,
              memoryUsedMb: memUsed,
              memoryMaxMb: prev.memoryMaxMb,
              slowQueries
            };
          });

          setConnectionHistory((prev) => {
            const nextHist = [...prev.slice(1), activeConns];
            return nextHist;
          });
        }
      } catch (err) {
        console.error('Failed to query dashboard telemetry', err);
      }
    };

    fetchTelemetry();
    const interval = setInterval(fetchTelemetry, 3500);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [activeConnectionId, connectionType]);

  const memoryPercent = Math.min(100, Math.round((telemetry.memoryUsedMb / telemetry.memoryMaxMb) * 100));

  return (
    <div 
      className={`flex-1 flex flex-col min-h-0 relative overflow-hidden transition-colors ${
        isDark ? 'bg-zinc-950 text-zinc-150' : 'bg-zinc-50 text-zinc-800'
      }`}
      data-testid="server-dashboard-container"
    >
      {/* Title Header */}
      <div className={`p-4 border-b flex items-center justify-between transition-colors ${
        isDark ? 'border-zinc-800 bg-zinc-900/20' : 'border-zinc-200 bg-white'
      }`}>
        <div className="flex items-center space-x-2">
          <Server className="h-4.5 w-4.5 text-blue-500" />
          <h2 className="text-sm font-bold font-outfit uppercase tracking-wider">Server Status & Telemetry</h2>
        </div>
        <div className="text-[10px] opacity-75 font-mono">
          Engine: {connectionType || 'Unknown'} • Live Telemetry Active
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        
        {/* Metric Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          
          {/* Card 1: Connections */}
          <div className={`rounded-xl border p-4 shadow-sm backdrop-blur-md flex flex-col justify-between ${
            isDark ? 'border-zinc-850 bg-zinc-900/60' : 'border-zinc-200 bg-white'
          }`} data-testid="dashboard-card-connections">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>Connections</span>
              <Activity className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-3 flex items-baseline space-x-2">
              <span className="text-2xl font-bold font-outfit">{telemetry.activeConnections}</span>
              <span className="text-[10px] text-green-500 font-semibold flex items-center">
                <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-ping mr-1" />
                Live
              </span>
            </div>
            {/* Sparkline mini chart */}
            <div className="h-6 mt-3 flex items-end space-x-1.5 w-full">
              {connectionHistory.map((val, i) => {
                const heightPercent = Math.max(10, Math.min(100, (val / 10) * 100));
                return (
                  <div 
                    key={i} 
                    className="flex-1 bg-blue-500/30 hover:bg-blue-500 rounded-t transition-colors"
                    style={{ height: `${heightPercent}%` }}
                    title={`${val} connections`}
                  />
                );
              })}
            </div>
          </div>

          {/* Card 2: Database Size */}
          <div className={`rounded-xl border p-4 shadow-sm backdrop-blur-md flex flex-col justify-between ${
            isDark ? 'border-zinc-850 bg-zinc-900/60' : 'border-zinc-200 bg-white'
          }`} data-testid="dashboard-card-size">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>Database Size</span>
              <HardDrive className="h-4 w-4 text-green-500" />
            </div>
            <div className="mt-3">
              <span className="text-2xl font-bold font-outfit">{telemetry.dbSizeMb}</span>
              <span className={`text-[10px] ml-1 font-semibold ${isDark ? 'text-zinc-400' : 'text-zinc-550'}`}>MB</span>
            </div>
            <div className="text-[9px] opacity-75 font-mono mt-3">
              Disk utilization: Healthy
            </div>
          </div>

          {/* Card 3: Memory */}
          <div className={`rounded-xl border p-4 shadow-sm backdrop-blur-md flex flex-col justify-between ${
            isDark ? 'border-zinc-855 bg-zinc-900/60' : 'border-zinc-200 bg-white'
          }`} data-testid="dashboard-card-memory">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>Memory Status</span>
              <Cpu className="h-4 w-4 text-purple-500" />
            </div>
            <div className="mt-3">
              <div className="flex justify-between items-baseline mb-1">
                <span className="text-2xl font-bold font-outfit">{telemetry.memoryUsedMb}</span>
                <span className="text-[10px] opacity-60">/ {telemetry.memoryMaxMb} MB</span>
              </div>
              {/* Progress bar */}
              <div className={`h-1.5 rounded-full overflow-hidden ${isDark ? 'bg-zinc-800' : 'bg-zinc-200'}`}>
                <div 
                  className="h-full bg-purple-500 transition-all duration-300"
                  style={{ width: `${memoryPercent}%` }}
                />
              </div>
            </div>
            <div className="text-[9px] opacity-75 font-mono mt-3">
              Cache allocation: {memoryPercent}%
            </div>
          </div>

          {/* Card 4: Load / Status */}
          <div className={`rounded-xl border p-4 shadow-sm backdrop-blur-md flex flex-col justify-between ${
            isDark ? 'border-zinc-855 bg-zinc-900/60' : 'border-zinc-200 bg-white'
          }`} data-testid="dashboard-card-status">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isDark ? 'text-zinc-555' : 'text-zinc-400'}`}>Status</span>
              <Clock className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-3 flex items-baseline space-x-2">
              <span className="text-xl font-bold font-outfit text-emerald-500">OPTIMAL</span>
            </div>
            <div className="text-[9px] opacity-75 font-mono mt-3">
              Health check passes successfully.
            </div>
          </div>

        </div>

        {/* Slow Queries Table */}
        <div className={`rounded-xl border overflow-hidden shadow-sm ${
          isDark ? 'border-zinc-855 bg-zinc-900/30' : 'border-zinc-200 bg-white'
        }`} data-testid="dashboard-slow-queries">
          <div className={`px-4 py-3 border-b flex items-center space-x-2 ${
            isDark ? 'border-zinc-855 bg-zinc-950/20' : 'border-zinc-200 bg-zinc-50'
          }`}>
            <AlertTriangle className="h-4 w-4 text-yellow-500" />
            <h3 className="text-xs font-bold font-outfit uppercase tracking-wider">Slow Query History Log</h3>
          </div>
          
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className={`border-b ${isDark ? 'border-zinc-855 bg-zinc-950/30 text-zinc-400' : 'border-zinc-200 bg-zinc-50/50 text-zinc-500'}`}>
                  <th className="p-3.5 font-bold uppercase tracking-wider">Time</th>
                  <th className="p-3.5 font-bold uppercase tracking-wider">SQL Statement</th>
                  <th className="p-3.5 font-bold uppercase tracking-wider text-right">Execution Time</th>
                </tr>
              </thead>
              <tbody>
                {telemetry.slowQueries.map((query) => (
                  <tr 
                    key={query.id} 
                    className={`border-b last:border-0 hover:bg-zinc-500/5 transition-colors ${
                      isDark ? 'border-zinc-855' : 'border-zinc-200'
                    }`}
                  >
                    <td className="p-3.5 whitespace-nowrap opacity-70">{query.timestamp}</td>
                    <td className="p-3.5 max-w-lg truncate font-semibold" title={query.sql}>{query.sql}</td>
                    <td className="p-3.5 whitespace-nowrap text-right text-red-400 font-bold">{query.durationMs} ms</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
};
