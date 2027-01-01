import { getCollection } from 'astro:content';
import { formatDate } from '../data/site';

export async function GET() {
  const posts = (await getCollection('posts', ({ data }) => !data.draft))
    .sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());

  const payload = posts.map((post) => ({
    slug: post.slug,
    title: post.data.title,
    date: formatDate(post.data.pubDate),
    category: post.data.category,
    tags: post.data.tags,
    excerpt: post.body
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#>*`_\-\n]/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 600),
  }));

  return new Response(JSON.stringify(payload), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
