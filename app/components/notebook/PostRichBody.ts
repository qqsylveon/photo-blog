import { defineComponent, h, type PropType, type VNodeChild } from 'vue'
import type { PostBlock, PostDocument } from '#shared/post-document'

const markTag = { bold: 'strong', italic: 'em', underline: 'u', strike: 's' } as const

function renderBlock(block: PostBlock): VNodeChild {
  switch (block.type) {
    case 'paragraph':
    case 'heading': {
      const tag = block.type === 'paragraph' ? 'p' : block.attrs.level === 2 ? 'h4' : 'h5'
      return h(tag, block.content?.map(node => node.type === 'hardBreak'
        ? h('br')
        : node.marks?.reduceRight<VNodeChild>((child, mark) => h(markTag[mark.type], [child]), node.text) ?? node.text) ?? [h('br')])
    }
    case 'blockquote':
      return h('blockquote', block.content.map(renderBlock))
    case 'bulletList':
    case 'orderedList':
      return h(
        block.type === 'bulletList' ? 'ul' : 'ol',
        block.type === 'orderedList' && block.attrs?.start !== 1 ? { start: block.attrs?.start } : {},
        block.content.map(item => h('li', item.content.map(renderBlock)))
      )
  }
}

export default defineComponent({
  props: {
    document: { type: Object as PropType<PostDocument>, default: undefined },
    body: { type: String, required: true }
  },
  setup(props) {
    return () => props.document
      ? h('div', { class: 'rich-post' }, props.document.content.map(renderBlock))
      : h('p', props.body)
  }
})
