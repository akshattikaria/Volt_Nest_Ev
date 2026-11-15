import { SiteLink as Link } from './site-link';
import { ArrowRight, BookOpen, Clock3 } from 'lucide-react';
import { guides } from '@/lib/guides';
export function GuideCards({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid gap-5 ${compact ? 'md:grid-cols-2' : 'sm:grid-cols-2'}`}>
      {guides.map((guide) => (
        <Link
          key={guide.slug}
          href={`/guides/${guide.slug}`}
          className="panel group flex flex-col p-6 transition hover:border-teal-700 hover:shadow-md"
        >
          <span className="mb-5 flex items-center justify-between">
            <span className="badge">
              <BookOpen size={12} />
              {guide.category}
            </span>
            <span className="flex items-center gap-1 text-xs muted">
              <Clock3 size={12} />
              {guide.minutes} min
            </span>
          </span>
          <h2 className="text-xl font-semibold leading-snug">{guide.title}</h2>
          <p className="my-4 flex-1 text-sm leading-7 muted">{guide.summary}</p>
          <span className="flex items-center gap-2 text-xs font-semibold text-teal-800">
            Read the guide
            <ArrowRight size={14} />
          </span>
        </Link>
      ))}
    </div>
  );
}
