import { AlertCircle, CheckCircle2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useAppStore } from '@/stores/useAppStore'
import { cn } from '@/lib/utils'

export const Toast = (): React.JSX.Element => {
  const error = useAppStore((state) => state.error)
  const notice = useAppStore((state) => state.notice)
  const setError = useAppStore((state) => state.setError)
  const setNotice = useAppStore((state) => state.setNotice)

  const visible = Boolean(error || notice)
  const isError = Boolean(error)

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          className="fixed bottom-5 right-5 z-[100]"
        >
          <div
            className={cn(
              'flex max-w-md items-start gap-3 rounded-lg border px-4 py-3 text-sm shadow-2xl backdrop-blur',
              isError
                ? 'border-destructive/30 bg-destructive/10 text-destructive'
                : 'border-success/30 bg-success/10 text-success',
            )}
          >
            {isError ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            )}
            <p className="min-w-0 flex-1">{error ?? notice}</p>
            <button
              type="button"
              className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
              onClick={() => (isError ? setError('') : setNotice(''))}
            >
              <X className="size-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
