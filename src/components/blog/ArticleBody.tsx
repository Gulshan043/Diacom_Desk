import { ArrowRight, Lightbulb, Plus } from 'lucide-react';
import type { CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import { safeHref } from '@/lib/blog/paths';
import type { BlogBlock } from '@/lib/blog/types';
import { BlogImage } from './BlogImage';

/*
 * Only fields the blog's API sanitizes as rich text (inline tags: strong, em,
 * a, code…) are rendered as HTML, through Html below. Titles, captions, FAQ
 * questions, table headings and code are plain text, and React escapes them:
 * the API decodes entities in those, so as HTML they could make tags.
 */
function Html({ as: Tag = 'div', html, className }: { as?: 'div' | 'p' | 'li' | 'td' | 'h2' | 'h3' | 'h4'; html: string; className?: string }) {
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A height the editor set on a picture ("320px"), or nothing: only a plain length is used. */
function imageHeight(value: string | undefined): CSSProperties | undefined {
  return value && /^\d+(\.\d+)?(px|rem|em|vh)$/.test(value.trim()) ? { height: value.trim(), objectFit: 'cover' } : undefined;
}

/** Screenshots fill the column; their own proportions decide the height once loaded. */
const COLUMN_SIZES = '(min-width: 64rem) 45rem, calc(100vw - 2.5rem)';

function Figure({ block }: { block: BlogBlock }) {
  return (
    <figure>
      <BlogImage
        src={block.src}
        alt={block.alt ?? ''}
        width={1440}
        height={810}
        sizes={COLUMN_SIZES}
        className="h-auto w-full"
        style={imageHeight(block.imageHeight)}
      />
      {block.alt && <figcaption>{block.alt}</figcaption>}
    </figure>
  );
}

function Block({ block }: { block: BlogBlock }) {
  switch (block.type) {
    case 'h2':
    case 'h3':
    case 'h4': {
      const Heading = block.type;
      return <Heading id={block.anchor} dangerouslySetInnerHTML={{ __html: block.text ?? '' }} />;
    }
    case 'p':
      return <Html as="p" html={block.text ?? ''} />;
    case 'highlight':
      return (
        <div className="blog-highlight">
          <Lightbulb aria-hidden className="size-4.5" strokeWidth={1.75} />
          <Html html={block.text ?? ''} />
        </div>
      );
    case 'list':
      return (
        <ul className={cn(block.noBullets && 'blog-plain', block.compactSpacing && 'blog-compact')}>
          {(block.listItems ?? []).map((item, i) => (
            <Html key={i} as="li" html={item} />
          ))}
        </ul>
      );
    case 'ordered-list': {
      const items = block.orderedListItems?.length ? block.orderedListItems : (block.listItems ?? []);
      return (
        <ol className={cn(block.compactSpacing && 'blog-compact')}>
          {items.map((item, i) => (
            <Html key={i} as="li" html={item} />
          ))}
        </ol>
      );
    }
    case 'image':
      return <Figure block={block} />;
    case 'image-text-section':
      return (
        <div className="blog-beside">
          {block.src && (
            <BlogImage
              src={block.src}
              alt={block.alt ?? ''}
              width={960}
              height={720}
              sizes="(min-width: 64rem) 19rem, (min-width: 40rem) 42vw, calc(100vw - 2.5rem)"
              className={cn('h-auto', `blog-float-${block.imagePosition ?? 'right'}`)}
              style={imageHeight(block.imageHeight)}
            />
          )}
          {(block.paragraphs ?? []).map((paragraph, i) => (
            <Html key={i} as="p" html={paragraph} />
          ))}
          {(block.listItems?.length ?? 0) > 0 && (
            <ul>
              {block.listItems!.map((item, i) => (
                <Html key={i} as="li" html={item} />
              ))}
            </ul>
          )}
          {(block.paragraphs2?.length ?? 0) > 0 && (
            <>
              <div aria-hidden className="blog-clear" />
              {block.paragraphs2!.map((paragraph, i) => (
                <Html key={i} as="p" html={paragraph} />
              ))}
            </>
          )}
        </div>
      );
    case 'table':
      return (
        // Focusable, so it can be scrolled sideways from the keyboard.
        <div className="blog-table" tabIndex={0} role="region" aria-label="Table">
          <table>
            {(block.tableHeaders?.length ?? 0) > 0 && (
              <thead>
                <tr>
                  {block.tableHeaders!.map((heading, i) => (
                    <th key={i} scope="col">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {(block.tableRows ?? []).map((row, r) => (
                <tr key={r}>
                  {row.map((cell, c) => (
                    <Html key={c} as="td" html={cell} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'faq':
      return (
        // landing-answers: opens and closes as the landing page's questions do (landing.css).
        <div className="blog-faq landing-answers">
          {(block.items ?? []).map(({ question, answer }, i) => (
            <details key={i}>
              <summary>
                {question}
                <Plus aria-hidden className="size-5" strokeWidth={1.5} />
              </summary>
              <Html className="blog-answer" html={answer} />
            </details>
          ))}
        </div>
      );
    case 'code':
      return (
        <figure className="blog-code">
          {block.language && <figcaption>{block.language}</figcaption>}
          <pre>
            <code>{block.text}</code>
          </pre>
        </figure>
      );
    case 'cta': {
      const href = safeHref(block.buttonUrl);
      return (
        <aside className="blog-cta">
          <div>
            <Html as="p" html={block.text ?? ''} />
            {block.description && <Html as="p" html={block.description} />}
          </div>
          {href && (
            <a href={href} className="blog-cta-button">
              {block.buttonLabel || 'Open DICOM Desk'}
              <ArrowRight aria-hidden className="size-4" strokeWidth={2} />
            </a>
          )}
        </aside>
      );
    }
    default:
      // A kind of block this page does not know yet: left out rather than shown wrong.
      return null;
  }
}

/** An article's body: its blocks, in order. */
export function ArticleBody({ blocks, className }: { blocks: BlogBlock[]; className?: string }) {
  return (
    <div className={cn('blog-prose', className)}>
      {blocks.map((block, i) => (
        <Block key={i} block={block} />
      ))}
    </div>
  );
}
