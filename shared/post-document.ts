import { z } from 'zod'

export const MAX_POST_BODY = 10_000
const mark = z.strictObject({ type: z.enum(['bold', 'italic', 'strike', 'underline']) })
const inline = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('text'), text: z.string().min(1).max(MAX_POST_BODY), marks: z.array(mark).max(4).optional() }),
  z.strictObject({ type: z.literal('hardBreak') })
])
type Inline = z.infer<typeof inline>
const paragraph = z.strictObject({ type: z.literal('paragraph'), content: z.array(inline).optional() })
const heading = z.strictObject({ type: z.literal('heading'), attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }), content: z.array(inline).optional() })
type Paragraph = z.infer<typeof paragraph>
type Heading = z.infer<typeof heading>
type ListItem = { type: 'listItem'; content: [Paragraph, ...PostBlock[]] }
export type PostBlock = Paragraph | Heading
  | { type: 'blockquote'; content: PostBlock[] }
  | { type: 'bulletList'; content: ListItem[] }
  | { type: 'orderedList'; attrs?: { start: number; type?: null }; content: ListItem[] }
export type PostDocument = { type: 'doc'; content: PostBlock[] }

function blocks(depth: number): z.ZodType<PostBlock> {
  if (depth <= 0) return z.union([paragraph, heading])
  const child = blocks(depth - 1)
  const items = z.array(z.strictObject({
    type: z.literal('listItem'),
    content: z.tuple([paragraph], child)
  })).min(1)
  return z.discriminatedUnion('type', [
    paragraph, heading,
    z.strictObject({ type: z.literal('blockquote'), content: z.array(child).min(1) }),
    z.strictObject({ type: z.literal('bulletList'), content: items }),
    z.strictObject({
      type: z.literal('orderedList'),
      attrs: z.strictObject({ start: z.number().int().min(1).max(MAX_POST_BODY), type: z.null().optional() }).optional(),
      content: items
    })
  ])
}

const document = z.strictObject({ type: z.literal('doc'), content: z.array(blocks(8)).min(1) })
// Bound breadth before parsing the recursive editor tree. Depth is bounded by the grammar.
const withinNodeBudget = (input: unknown) => {
  const pending = [input]
  let count = 0
  while (pending.length) {
    if (++count + pending.length > MAX_POST_BODY * 2) return false
    const item = pending.pop()
    if (item && typeof item === 'object' && 'content' in item && Array.isArray(item.content)) {
      if (item.content.length > MAX_POST_BODY * 2 - count - pending.length) return false
      for (const child of item.content) pending.push(child)
    }
  }
  return true
}
export const postDocumentSchema = z.custom<unknown>(withinNodeBudget).pipe(document)

function inlineText(node: Inline) {
  return node.type === 'text' ? node.text : '\n'
}

function blockText(block: PostBlock): string {
  if (block.type === 'paragraph' || block.type === 'heading') return block.content?.map(inlineText).join('') ?? ''
  if (block.type === 'blockquote') return block.content.map(blockText).join('\n')
  return block.content.map(item => item.content.map(blockText).join('\n')).join('\n')
}

export function postDocumentText(doc: PostDocument) {
  return doc.content.map(blockText).join('\n').trim()
}

export function plainPostDocument(body: string): PostDocument {
  return {
    type: 'doc',
    content: body.split(/\r\n?|\n/).map(text => ({ type: 'paragraph', ...(text ? { content: [{ type: 'text', text }] } : {}) }))
  }
}
