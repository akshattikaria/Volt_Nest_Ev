import type { Metadata } from 'next';
import { SiteLink as Link } from '@/components/site-link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Clock3 } from 'lucide-react';
import { guides } from '@/lib/guides';
import { publicMetadata } from '@/lib/site-metadata';
import { AdBanner } from '@/components/advertising';
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = guides.find((g) => g.slug === slug);
  return guide
    ? publicMetadata(guide.title, guide.summary, `/guides/${guide.slug}`)
    : { title: 'Guide not found', robots: { index: false, follow: false } };
}
export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params,
    guide = guides.find((g) => g.slug === slug);
  if (!guide) return notFound();
  return (
    <article className="page max-w-3xl">
      <Link href="/guides" className="mb-8 inline-flex items-center gap-2 text-xs muted">
        <ArrowLeft size={14} />
        All charging guides
      </Link>
      <p className="eyebrow">{guide.category}</p>
      <h1 className="my-5 text-4xl font-semibold leading-tight">{guide.title}</h1>
      <p className="text-base leading-8 muted">{guide.summary}</p>
      <p className="my-5 flex items-center gap-2 text-xs muted">
        <Clock3 size={14} />
        {guide.minutes} minute read · Updated 29 October 2026
      </p>
      <hr className="border-stone-200" />
      {guide.sections.map(([title, body], i) => (
        <section className="mt-8" key={title}>
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <p className="text-sm leading-8 text-stone-600">{body}</p>
          {i === 1 && <AdBanner placement="guide" />}
        </section>
      ))}
      <aside className="my-8 rounded-xl border border-teal-100 bg-teal-50 p-5 text-xs leading-6 text-teal-900">
        {guide.source}
      </aside>
      <p className="text-sm leading-7 muted">
        Questions about VoltNest?{' '}
        <Link className="text-teal-800 underline" href="/faq">
          Read our FAQs
        </Link>{' '}
        or{' '}
        <a href="/contact" className="text-teal-800 underline">
          get in touch
        </a>
        .
      </p>
    </article>
  );
}
