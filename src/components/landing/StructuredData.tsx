import { SITE_NAME, SITE_URL } from '@/lib/site';
import { QUESTIONS } from './questions';

/** What the page says, in the form search engines read (schema.org). Nothing here that the page does not say. */
const DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      inLanguage: 'en',
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      url: `${SITE_URL}/`,
      name: SITE_NAME,
      description:
        'A free online DICOM viewer with a radiology report editor and reusable report templates. Images are read in the browser and never uploaded. Not a certified medical device; not intended for diagnosis.',
      applicationCategory: 'HealthApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      image: `${SITE_URL}/opengraph-image.png`,
      featureList: [
        'Open DICOM files, folders and ZIP archives in the browser',
        'MPR in the axial, sagittal and coronal planes',
        'Length, angle, Cobb angle and ROI measurements',
        'Radiology report editor beside the images',
        'Key images and measurements in the report',
        'Report templates and shared letterheads',
        'Word export, print and PDF',
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#questions`,
      mainEntity: QUESTIONS.map(({ question, answer }) => ({
        '@type': 'Question',
        name: question,
        acceptedAnswer: { '@type': 'Answer', text: answer },
      })),
    },
  ],
};

// "<" is escaped, so no text can end the script.
const JSON_LD = JSON.stringify(DATA).replace(/</g, '\\u003c');

export function StructuredData() {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON_LD }} />;
}
