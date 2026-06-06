import React, { useEffect, useState } from 'react'
import { ShieldAlert, Check, X } from 'lucide-react'

export const McpApprovalModal: React.FC = () => {
  const [request, setRequest] = useState<{ requestId: string; toolName: string; detail: string } | null>(null)
  const [timeLeft, setTimeLeft] = useState(30)

  useEffect(() => {
    if (!window.mcp) return

    const unsubscribe = window.mcp.onRequestApproval((req: any) => {
      if (req.isAiChat) return
      setRequest(req)
      setTimeLeft(30)
    })

    return () => unsubscribe()
  }, [])

  useEffect(() => {
    if (!request) return

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          handleDeny()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [request])

  const handleApprove = () => {
    if (request && window.mcp) {
      window.mcp.approve(request.requestId)
      setRequest(null)
    }
  }

  const handleDeny = () => {
    if (request && window.mcp) {
      window.mcp.deny(request.requestId)
      setRequest(null)
    }
  }

  if (!request) return null

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-md transition-opacity duration-300">
      <div 
        className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl p-6 text-zinc-100 font-sans backdrop-filter backdrop-blur-xl animate-in fade-in zoom-in-95 duration-200"
        data-testid="mcp-approval-modal"
      >
        <div className="flex items-center space-x-3 border-b border-zinc-800 pb-4">
          <div className="p-2 bg-amber-500/10 text-amber-500 rounded-lg">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold tracking-wide uppercase font-outfit text-amber-400">
              Yêu cầu duyệt lệnh (AI Action Approval)
            </h3>
            <p className="text-[11px] text-zinc-400">
              MCP tool <span className="font-mono text-zinc-300">{request.toolName}</span> đang yêu cầu thực thi một hành động có thể thay đổi dữ liệu.
            </p>
          </div>
        </div>

        <div className="my-5">
          <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5">SQL Statement / Action Detail</div>
          <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-3 overflow-x-auto max-h-48 scrollbar-thin">
            <pre className="text-xs font-mono text-zinc-300 whitespace-pre-wrap">{request.detail}</pre>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-800 pt-4">
          <div className="text-xs font-mono text-zinc-500">
            Tự động từ chối sau: <span className="text-amber-500 font-bold">{timeLeft}s</span>
          </div>
          <div className="flex space-x-2.5">
            <button
              onClick={handleDeny}
              data-testid="mcp-deny-btn"
              className="px-4 py-2 border border-zinc-800 bg-zinc-900 hover:bg-zinc-805 text-zinc-350 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
            >
              <X className="h-3.5 w-3.5" />
              <span>Từ chối (Deny)</span>
            </button>
            <button
              onClick={handleApprove}
              data-testid="mcp-approve-btn"
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shadow-lg shadow-emerald-950/20 transition"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Đồng ý (Approve)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
