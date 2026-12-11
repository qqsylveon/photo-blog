// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PostRichBody from '../../app/components/notebook/PostRichBody'
import { plainPostDocument, postDocumentSchema, postDocumentText } from '../../shared/post-document'

describe('public notebook rich text', () => {
  it('preserves old text, line breaks, and emoji, without interpreting HTML or Markdown', () => {
    const body = '骑行 🚴🏻‍♂️\n\n**字面星号** <img src=x onerror=alert(1)> 🌸 📷'
    const old = mount(PostRichBody, { props: { body } })
    expect(old.element.textContent).toBe(body)
    expect(old.find('img').exists()).toBe(false)
    const document = postDocumentSchema.parse(plainPostDocument(body))
    expect(postDocumentText(document)).toBe(body)
    const edited = mount(PostRichBody, { props: { body, document } })
    expect(edited.findAll('p')).toHaveLength(3)
    expect(edited.find('p br').exists()).toBe(true)
    expect(edited.find('img, strong').exists()).toBe(false)
    expect(edited.text()).toContain('🚴🏻‍♂️')
  })
  it('only renders approved elements and keeps formatted lists and quotation marks', () => {
    const document = postDocumentSchema.parse({
      type: 'doc', content: [{ type: 'orderedList', attrs: { start: 3, type: null }, content: [
        { type: 'listItem', content: [{ type: 'paragraph', content: [
          { type: 'text', text: '<script>🌸</script>', marks: [{ type: 'bold' }, { type: 'italic' }] }
        ] }] }
      ] }]
    })
    const wrapper = mount(PostRichBody, { props: { document, body: '' } })
    expect(wrapper.get('ol').attributes('start')).toBe('3')
    expect(wrapper.get('li strong em').text()).toBe('<script>🌸</script>')
    expect(wrapper.find('script').exists()).toBe(false)
  })
})
