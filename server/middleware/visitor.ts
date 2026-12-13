import { getVisitor } from '../auth/visitor'
export default defineEventHandler(event => {
  const path = event.path.split('?')[0]!.replace(/\/$/, '') || '/'
  // The rendered feed and its API include this browser's own heart states.
  if (path === '/about' || path === '/gallery' || path === '/api/public/gallery' ||
      path === '/api/public/posts' || path.startsWith('/api/public/posts/') || path.startsWith('/api/public/photos/')) {
    setHeader(event, 'Cache-Control', 'private, no-store')
    setHeader(event, 'Vary', 'Cookie')
  }
  // Establish the browser identity in the document response before parallel card requests.
  if (event.method === 'GET' && ['/', '/about', '/gallery'].includes(path)) getVisitor(event)
})
