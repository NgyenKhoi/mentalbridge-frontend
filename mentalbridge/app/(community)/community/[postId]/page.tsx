import { notFound } from 'next/navigation'

import CommunityPostDetail from '@/features/community/components/CommunityPostDetail'

import '../community.css'

// Any UUID layout (Community may issue v7 ids); only the shape matters here.
const POST_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Props = Readonly<{ params: Promise<{ postId: string }> }>

export default async function CommunityPostPage({ params }: Props) {
  const { postId } = await params
  // A non-id path such as /community/chat is no post: say so instead of "try again later".
  if (!POST_ID.test(postId)) notFound()
  return <CommunityPostDetail postId={postId} />
}
