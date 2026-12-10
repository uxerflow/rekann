import { Extension } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'

const key = new PluginKey<DecorationSet>('companyPages')
/** Page spacing is a view decoration, never stored as empty paragraphs in the document. */
export const CompanyPages = Extension.create({
  name: 'companyPages',
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, previous) {
            return tr.getMeta(key) ?? previous.map(tr.mapping, tr.doc)
          },
        },
        props: { decorations: (state) => key.getState(state) },
        view(view) {
          let frame = 0,
            signature = '',
            disposed = false
          const measure = () => {
            frame = 0
            if (disposed || !view.dom.isConnected || view.composing) return
            const container = view.dom.closest<HTMLElement>('.policy-chapter')
            if (!container) return
            if (container.clientWidth < 700) {
              if (signature !== '[]') {
                signature = '[]'
                view.dispatch(
                  view.state.tr.setMeta(key, DecorationSet.empty).setMeta('addToHistory', false),
                )
              }
              container.style.setProperty('--policy-pages', '1')
              container.dataset.pages = '1'
              return
            }
            const base = container.getBoundingClientRect().top
            const old = Array.from(view.dom.querySelectorAll<HTMLElement>('.policy-page-gap'))
            const gaps = old.map((n) => ({
              top: n.getBoundingClientRect().top,
              height: n.getBoundingClientRect().height,
            }))
            const subtract = (top: number) =>
              gaps.filter((g) => g.top < top).reduce((sum, g) => sum + g.height, 0)
            let added = 0
            const decorations: Decoration[] = []
            const metrics: [number, number][] = []
            const add = (pos: number, height: number) => {
              const amount = Math.max(0, Math.round(height))
              if (amount < 1) return
              metrics.push([pos, amount])
              added += amount
              decorations.push(
                Decoration.widget(
                  pos,
                  () => {
                    const span = document.createElement('span')
                    span.className = 'policy-page-gap'
                    span.contentEditable = 'false'
                    span.setAttribute('aria-hidden', 'true')
                    span.style.height = `${amount}px`
                    return span
                  },
                  { side: -1, ignoreSelection: true, key: `${pos}:${amount}` },
                ),
              )
            }
            view.state.doc.descendants((node, pos) => {
              if (!node.isTextblock) return true
              const dom = view.nodeDOM(pos) as HTMLElement | null
              if (!dom) return false
              const r = dom.getBoundingClientRect(),
                top = r.top - base - subtract(r.top) + added
              const height =
                r.height -
                gaps
                  .filter((g) => g.top >= r.top && g.top < r.bottom)
                  .reduce((s, g) => s + g.height, 0)
              const page = Math.floor(top / 1147),
                bottom = page * 1147 + 1067
              if (top + height <= bottom) return false
              // Keep ordinary paragraphs and headings together when they fit on a fresh page.
              if (height <= 1011 && top > page * 1147 + 56) {
                add(pos, (page + 1) * 1147 + 56 - top)
                return false
              }
              // Long paragraphs can continue on the next page at a text-line boundary.
              let search = pos + 1,
                end = pos + node.nodeSize - 1
              while (search < end) {
                let lo = search,
                  hi = end
                const initial = view.coordsAtPos(search).top
                const effective = initial - base - subtract(initial) + added
                const limit = Math.floor(effective / 1147) * 1147 + 1067
                const last = view.coordsAtPos(end)
                if (last.bottom - base - subtract(last.top) + added <= limit) break
                while (lo < hi) {
                  const mid = Math.floor((lo + hi) / 2),
                    rect = view.coordsAtPos(mid)
                  if (rect.bottom - base - subtract(rect.top) + added > limit) hi = mid
                  else lo = mid + 1
                }
                if (lo <= search || lo >= end) break
                const rect = view.coordsAtPos(lo),
                  y = rect.top - base - subtract(rect.top) + added
                add(lo, (Math.floor(y / 1147) + 1) * 1147 + 56 - y)
                search = lo + 1
              }
              return false
            })
            const next = JSON.stringify(metrics)
            if (next !== signature) {
              signature = next
              view.dispatch(
                view.state.tr
                  .setMeta(key, DecorationSet.create(view.state.doc, decorations))
                  .setMeta('addToHistory', false),
              )
            }
            const height = view.dom.getBoundingClientRect().bottom - base
            const pages = Math.max(1, Math.ceil((height + 56) / 1147))
            container.style.setProperty('--policy-pages', String(pages))
            container.dataset.pages = String(pages)
          }
          const queue = () => {
            if (!frame) frame = requestAnimationFrame(measure)
          }
          const observer = new ResizeObserver(queue)
          observer.observe(view.dom)
          queue()
          return {
            update: queue,
            destroy() {
              disposed = true
              cancelAnimationFrame(frame)
              observer.disconnect()
            },
          }
        },
      }),
    ]
  },
})
