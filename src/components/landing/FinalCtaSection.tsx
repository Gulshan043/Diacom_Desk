import { OpenAppLink } from './OpenAppLink';
import { Section, SectionHeading } from './Section';

export function FinalCtaSection() {
  return (
    <Section id="open">
      <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
        <div>
          <SectionHeading id="open" title="Your next study is one click away." />
        </div>
        <OpenAppLink className="max-sm:w-full" />
      </div>
    </Section>
  );
}
