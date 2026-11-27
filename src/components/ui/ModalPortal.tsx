import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders a modal straight under <body>. A fixed overlay inside the page layout is trapped by the
 * layout's stacking context (the sidebar then covers the modal's left edge), so modals must not live there.
 */
export function ModalPortal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.body)
}
