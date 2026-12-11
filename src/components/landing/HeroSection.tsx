import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { HeroProductPreview } from './HeroProductPreview';
import { OpenAppLink } from './OpenAppLink';
import { COLUMN } from './Section';

const SENTENCES = ['Read the study.', 'Write the report.', 'Stay in one workspace.'];

const PROMISES = ['No installation', 'No account needed to view', 'Images never uploaded'];

/** The words on the left and the picture on the right; on phones and upright tablets, the picture below the words. */
export function HeroSection() {
  return (
    <section id="overview" aria-labelledby="overview-heading" className="scroll-mt-16 overflow-x-clip">
      <div
        className={cn(
          COLUMN,
          'grid items-center gap-x-16 gap-y-9 pt-8 pb-12 sm:gap-y-12 sm:pt-14 sm:pb-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)] lg:py-20',
          '[@media(min-width:64rem)_and_(max-height:50rem)]:py-12',
          // Phones held sideways: side by side too, where they are wide enough.
          '[@media(max-height:30rem)]:pt-6 [@media(min-width:48rem)_and_(max-height:30rem)]:grid-cols-2 [@media(min-width:48rem)_and_(max-height:30rem)]:items-start [@media(min-width:48rem)_and_(max-height:30rem)]:gap-x-8',
        )}
      >
        <div className="min-w-0">
          {/* What the product is, in the words people search for, is part of the heading. */}
          <h1 id="overview-heading">
            <span className="block font-mono text-xs tracking-[0.08em] text-fg-muted uppercase">
              Free online DICOM viewer with reporting{' '}
            </span>
            <span
              className={cn(
                'mt-4 block leading-[1.08] font-semibold tracking-[-0.035em] lg:mt-5',
                // A line a sentence at every width: the longest is as wide as the screen on phones, and as the column beside the picture.
                'text-[min(calc((100vw-2.5rem)/10.7),2.375rem)] lg:text-[min(3.9vw,3.25rem)]',
                '[@media(max-height:30rem)]:mt-3 [@media(max-height:30rem)]:text-[min(calc((100vw-2.5rem)/10.7),1.75rem)]',
              )}
            >
              {SENTENCES.map((sentence) => (
                <span key={sentence} className="block">
                  {sentence}{' '}
                </span>
              ))}
            </span>
          </h1>
          <p className="mt-5 max-w-[32rem] text-[1.0625rem] leading-relaxed text-pretty text-fg-muted lg:mt-6 lg:text-lg lg:leading-relaxed [@media(max-height:30rem)]:mt-3">
            Open CT and MRI DICOM files in your browser and write the report beside them. For radiologists, residents and
            imaging centres.
          </p>
          <OpenAppLink className="mt-5 max-sm:w-full lg:mt-8" />
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-fg lg:mt-6">
            {PROMISES.map((promise) => (
              <li key={promise} className="flex items-center gap-1.5">
                <Check aria-hidden className="size-4 shrink-0 text-accent" strokeWidth={2} />
                {promise}
              </li>
            ))}
          </ul>
        </div>
        <HeroProductPreview />
      </div>
    </section>
  );
}
