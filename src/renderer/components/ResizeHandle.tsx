import React from 'react'

interface ResizeHandleProps {
  direction: 'left' | 'right'
  onResize: (deltaX: number) => void
  testId?: string
}

export function ResizeHandle({ direction, onResize, testId }: ResizeHandleProps) {
  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    const startX = e.clientX

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const deltaX = moveEvent.clientX - startX
      onResize(direction === 'left' ? -deltaX : deltaX)
    }

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
  }

  return (
    <div
      data-testid={testId}
      onMouseDown={handleMouseDown}
      className={`w-1 hover:w-1.5 cursor-col-resize hover:bg-blue-500/80 active:bg-blue-600 transition-all duration-200 z-40 bg-transparent flex-shrink-0`}
    />
  )
}
