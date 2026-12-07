import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { NotebookPen } from 'lucide-react'
import { cn } from '@/lib/utils'

export const MarkdownPreview = ({
  content,
  className,
  onToggleCheck,
}: {
  content: string
  className?: string
  onToggleCheck?: (index: number) => void
}): React.JSX.Element => {
  if (!content.trim()) {
    return (
      <div
        className={cn(
          'flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground',
          className,
        )}
      >
        <NotebookPen className="size-7 opacity-40" />
        <p className="text-sm font-medium text-foreground/70">Пока пусто</p>
        <p className="max-w-xs text-xs leading-relaxed">
          Начните писать в редакторе. Поддерживается Markdown: заголовки, списки, чекбоксы, код и
          таблицы.
        </p>
      </div>
    )
  }

  let checkIndex = 0

  return (
    <div className={cn('markdown-body', className)}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          input: ({ type, checked, ...props }) => {
            if (type !== 'checkbox') return <input type={type} {...props} />
            const index = checkIndex
            checkIndex += 1
            return (
              <input
                {...props}
                type="checkbox"
                checked={Boolean(checked)}
                disabled={!onToggleCheck}
                onChange={() => onToggleCheck?.(index)}
              />
            )
          },
          a: ({ href, children }) => {
            const external = Boolean(href && /^(https?:|mailto:)/i.test(href))
            return (
              <a
                href={href}
                onClick={(event) => {
                  if (!href || !external) return
                  event.preventDefault()
                  void window.timetrack.app.openExternal(href)
                }}
              >
                {children}
              </a>
            )
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  )
}
