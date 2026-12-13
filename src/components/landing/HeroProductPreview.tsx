import { preload } from 'react-dom';
import axial from './images/axial.svg';
import { EllipseMark, LengthMark } from './mock/marks';
import { MockPane, MockToolbar } from './mock/MockViewer';
import { MockReportPanel, ReportPaper } from './mock/ReportPaper';
import { SyntheticScan } from './mock/SyntheticScan';

/** The app at work: the image on the left, dark; its report on the right, white. Dark in either theme, as the app is. */
export function HeroProductPreview() {
  // The largest thing on the first screen; inside an SVG, the browser would find it only once the page is laid out.
  preload(axial.src, { as: 'image', fetchPriority: 'high' });
  return (
    <figure className="min-w-0">
      <div
        role="img"
        aria-label="DICOM Desk in use, with a synthetic study. On the left, the dark image viewer shows a chest CT slice with a length and an ellipse measured on it. On the right, the white report shows the patient's details, the same image and both measurements."
        // As tall as the report, whatever the width, so none of it is cut off. Drawn smaller beside the words, to have room for both its halves.
        className="theme-dark flex flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-[0_24px_80px_rgb(0_0_0/0.5)] md:flex-row in-data-[theme=light]:shadow-[0_24px_64px_rgb(15_23_42/0.25)] lg:[zoom:0.72] xl:[zoom:0.8] [@media(min-width:48rem)_and_(max-height:30rem)]:[zoom:0.6]"
      >
        <div className="flex min-w-0 flex-col md:flex-1">
          <MockToolbar pressed={['Length']} />
          <MockPane className="flex-1 max-md:h-[clamp(16rem,78vw,26rem)] max-md:flex-none">
            <SyntheticScan plane="axial">
              <EllipseMark />
              <LengthMark animated />
            </SyntheticScan>
          </MockPane>
        </div>
        <MockReportPanel className="border-line md:w-[46%] md:border-l">
          <ReportPaper compact animated />
        </MockReportPanel>
      </div>
      <figcaption className="mt-3 font-mono text-xs text-fg-muted">Synthetic demo, with no patient data.</figcaption>
    </figure>
  );
}
