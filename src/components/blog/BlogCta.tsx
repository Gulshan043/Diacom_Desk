import { OpenAppLink } from '@/components/landing/OpenAppLink';
import { Section, SectionHeading } from '@/components/landing/Section';

/** Under every blog page: what the reader came for is usually a scan of their own. */
export function BlogCta() {
  return (
    <Section id="open" className="mt-16 bg-panel sm:mt-20">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
        <div>
          <SectionHeading id="open" title="Have a scan to look at? Open it in your browser." wide />
          <p className="mt-3 max-w-[36rem] text-[1.0625rem] leading-relaxed text-fg-muted">
            Nothing to install, and your images never leave your computer.
          </p>
        </div>
        <OpenAppLink className="max-sm:w-full" />
      </div>
    </Section>
  );
}
