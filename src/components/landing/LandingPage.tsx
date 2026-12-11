import { FaqSection } from './FaqSection';
import { FinalCtaSection } from './FinalCtaSection';
import { HeroSection } from './HeroSection';
import { LandingFooter } from './LandingFooter';
import { LandingHeader } from './LandingHeader';
import { ReportingSection } from './ReportingSection';
import { StructuredData } from './StructuredData';
import { TemplatesSection } from './TemplatesSection';
import { ViewerSection } from './ViewerSection';
import './landing.css';

/**
 * Word files become templates only where the app has its Word Processor
 * server (see README): the page mentions it only there. Read as the page is
 * built.
 */
const CAN_IMPORT_WORD = Boolean(process.env.WORD_SERVER_URL?.trim());

/**
 * The public page at /: what DICOM Desk is, and the way into it. Kept short,
 * so a visitor gets to the viewer rather than reading about it. Static; its
 * only script is the phone menu.
 */
export function LandingPage() {
  return (
    // data-landing: lets the window scroll (the root layout) and scroll smoothly (landing.css).
    <div data-landing className="min-h-dvh bg-canvas">
      <StructuredData />
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <LandingHeader />
      <main id="main" tabIndex={-1} className="outline-none">
        <HeroSection />
        <ViewerSection />
        <ReportingSection />
        <TemplatesSection canImportWord={CAN_IMPORT_WORD} />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </div>
  );
}
