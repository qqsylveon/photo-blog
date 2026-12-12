import type { SiteCopy } from './types/notebook'
export const homeQuoteSizes = [80, 85, 90, 95, 100, 105, 110, 115, 120] as const

export const defaultSiteCopy: SiteCopy = {
  homeQuote: '有些片刻没有故事，\n只需要被安静地记录下来。', homeQuoteSize: 100, homeLinkLabel: '进入摄影集',
  aboutTitle: '关于我', aboutStatement: '把片刻留给照片，\n把下一程交给车轮。',
  aboutBody: '喜欢拍照，是想给日常留一个可以重返的入口。再看一张照片时，往往连那天的风、走过的路和当时的心情，也一起回来了。\n\n也喜欢骑行。在快门之外，沿着路继续向前，让新的风景成为下一次想记住的片刻。\n\n谢谢你来看这些照片，也读到这里。愿这些小小的记录，能陪你想起属于自己的某个当时。',
  authorName: '摄影日记', authorTagline: '在日常里停留，也向下一程出发。', authorAvatar: '',
  aboutRideVariant: 'pelican-fast'
}
export const postTopics = { life: '生活片刻', photography: '摄影手记', cycling: '骑行路上', gear: '器材体验' } as const
export const topicLabel = (topic: string) => (postTopics as Record<string,string>)[topic] || topic
const postClock = new Intl.DateTimeFormat('zh-CN', { year:'numeric', month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit', hourCycle:'h23', timeZone:'Asia/Shanghai' })
export function formatPostDate(value: string) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return '时间待更新'
  const parts = Object.fromEntries(postClock.formatToParts(date).map(part => [part.type, part.value]))
  return `${parts.year}年${parts.month}月${parts.day}日 ${parts.hour}:${parts.minute}`
}
