import { ChevronDown, ExternalLink } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ArticleSection {
  title: string;
  content: ReactNode;
}

export function ArticleParagraphs({ paragraphs }: { paragraphs: string[] }) {
  return paragraphs.map((paragraph, index) => (
    <p
      // biome-ignore lint/suspicious/noArrayIndexKey: Text has a fixed order within the public record.
      key={index}
      className="max-w-prose whitespace-pre-wrap [overflow-wrap:anywhere]"
    >
      {paragraph}
    </p>
  ));
}

export function ArticleSections({
  sections,
  source,
  media,
}: {
  sections: ArticleSection[];
  source: string | null;
  media?: ReactNode;
}) {
  const topics = sections.map((section, index) => ({ ...section, id: `noi-dung-${index + 1}` }));
  const hasSources = Boolean(source);
  const hasToc = topics.length > 1;
  const hasSidebar = hasToc || hasSources || Boolean(media);

  return (
    <div
      className={
        hasSidebar
          ? 'grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(14rem,19rem)]'
          : 'min-w-0'
      }
    >
      <div className="flex min-w-0 flex-col gap-4">
        {topics.map(({ title, id, content }, index) => (
          <details
            key={id}
            id={id}
            open={index === 0}
            className="group scroll-mt-24 rounded-media border border-border bg-surface"
          >
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-media px-5 py-3 focus-visible:outline-2 focus-visible:outline-ring sm:px-7 [&::-webkit-details-marker]:hidden">
              <h2 className="text-lg font-semibold leading-snug">{title}</h2>
              <ChevronDown
                aria-hidden="true"
                className="size-5 shrink-0 text-primary group-open:rotate-180 motion-safe:transition-transform"
              />
            </summary>
            <div className="space-y-4 border-t border-border px-5 py-5 leading-7 text-muted-foreground sm:px-7">
              {content}
            </div>
          </details>
        ))}
      </div>

      {hasSidebar && (
        <aside
          className={cn(
            'min-w-0 space-y-4 lg:sticky lg:top-28',
            media && 'order-first lg:order-last',
          )}
        >
          {media}
          {hasToc && (
            <nav
              aria-label="Mục lục bài viết"
              className="hidden rounded-media border border-border bg-surface p-4 lg:block"
            >
              <h2 className="px-2 pb-2 font-semibold">Mục lục</h2>
              <ul className="space-y-1">
                {topics.map(({ title, id }) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="block rounded-lg px-2 py-2 text-sm font-medium text-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                      onClick={() => {
                        const section = document.getElementById(id);
                        if (section instanceof HTMLDetailsElement) section.open = true;
                      }}
                    >
                      {title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          {hasSources && (
            <section className="rounded-media border border-border bg-surface p-5">
              <h2 className="font-semibold">Nguồn tham khảo</h2>
              {source && (
                <a
                  href={source}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary underline underline-offset-4"
                >
                  Xem nguồn tham khảo <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              )}
            </section>
          )}
        </aside>
      )}
    </div>
  );
}
