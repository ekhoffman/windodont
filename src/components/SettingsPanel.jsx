import { useState, useRef, useEffect } from 'react'

export default function SettingsPanel() {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)

  function close() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    function onKeyDown(e) {
      if (e.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKeyDown)
    // Move focus into the panel when it opens
    panelRef.current?.focus()
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <>
      <button
        ref={triggerRef}
        onClick={() => setOpen(true)}
        aria-label="Open settings"
        aria-expanded={open}
        className="fixed top-4 right-4 p-2 text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
      >
        <SlidersIcon />
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="absolute inset-0 bg-black/20"
            onClick={close}
            aria-hidden="true"
          />
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
            tabIndex={-1}
            className="relative w-72 max-w-full h-full bg-white shadow-xl flex flex-col p-6 gap-4 focus:outline-none"
          >
            <div className="flex items-center justify-between">
              <h2 id="settings-title" className="text-lg font-semibold text-slate-700">Settings</h2>
              <button
                onClick={close}
                aria-label="Close settings"
                className="text-slate-400 hover:text-slate-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded"
              >
                <CloseIcon />
              </button>
            </div>

            <p className="text-slate-600 text-sm">More settings coming soon.</p>
          </div>
        </div>
      )}
    </>
  )
}

function SlidersIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path d="M3 5a1 1 0 000 2h1.586l.017.017A3.001 3.001 0 009.83 7h.34a3.001 3.001 0 005.227.017L15.414 7H17a1 1 0 000-2h-1.586A3.001 3.001 0 0010.17 5h-.34A3.001 3.001 0 004.586 5H3zm7 0a1 1 0 110 2 1 1 0 010-2zM3 13a1 1 0 000 2h4.586A3.001 3.001 0 0013 15h.34a3.001 3.001 0 005.246 0H17a1 1 0 000-2h-3.586a3.001 3.001 0 00-5.828 0H3zm10 0a1 1 0 110 2 1 1 0 010-2z" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
      <path fillRule="evenodd" clipRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
    </svg>
  )
}
