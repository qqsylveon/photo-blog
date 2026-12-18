import type { PublicImage } from '../../app/types/content'
import type { PostDocument } from '../post-document'
import type { LikeState } from './like'
export const aboutRideVariants = ['pelican-fast', 'pelican', 'cyclist'] as const
export type AboutRideVariant = typeof aboutRideVariants[number]
export type SiteCopy = {
  homeQuote: string; homeQuoteSize: number; homeLinkLabel: string; aboutTitle: string; aboutStatement: string
  aboutBody: string; authorName: string; authorTagline: string; authorAvatar: string
  aboutRideVariant: AboutRideVariant
}
export type PostImage = { id: string; image: PublicImage }
type PostContent = { id: string; title: string; body: string; bodyDoc?: PostDocument; topic: string; topicLabel?: string; images: PostImage[]; publishedAt: string; updatedAt: string; viewCount: number; likeCount: number }
export type PostLike = LikeState
export type PublicPost = PostContent & { liked: boolean }
export type AdminPost = PostContent & { imageIds: string[]; status: 'draft' | 'published' | 'deleted'; visibility: 'public' | 'private'; createdAt: string }
export type PostPage = { items: PublicPost[]; nextCursor: string | null }
