import { useEffect, useId, useRef } from 'react'
import { X } from 'lucide-react'

export default function Modal({ title, onClose, children, wide = false }) {
  const dialog = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
      className={`fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded-xl border border-slate-300 bg-white p-0 text-slate-950 shadow-xl backdrop:bg-slate-950/75 backdrop:backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white ${wide ? 'max-w-4xl' : 'max-w-lg'}`}>
      <section className="grid gap-4 p-5">
        <header className="flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-xl font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose}
            className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="size-5" aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  )
}
