Act as a senior product designer, conversion-focused SaaS landing page specialist, and senior Next.js engineer. You are working inside an existing, live product called **DICOM Desk**.

Your task is to inspect the existing repository and IMPLEMENT a complete, production-ready landing page for DICOM Desk.

Do not just provide a design proposal, implementation plan, wireframe, or code snippets. Make the actual changes to the project, preserve the existing application, and verify the implementation.

The landing page must feel like a carefully designed clinical-grade software product, not a generic AI-generated SaaS website. It should communicate the product's value to a busy radiologist within the first five seconds.

==================================================
1. PRODUCT CONTEXT
==================================================

Product name: DICOM Desk

Product category:
A browser-based DICOM viewer with integrated radiology reporting and report templates.

Target audience:
- Practising radiologists.
- Radiology residents.
- Small diagnostic and imaging centres.

Product positioning:
DICOM Desk brings image review and report writing together in a browser-based workspace. Doctors can open DICOM studies without installing desktop software, examine images, make measurements, and write reports beside the images.

The product is already live. Reporting and report templates are implemented and available in the application.

The landing page must accurately represent the existing product. Do not invent functionality, integrations, clinical capabilities, compliance claims, or future features.

Core positioning statement:

"Open DICOM studies in your browser. Review images and write reports in one workspace."

Key product advantages to communicate:
- No installation required.
- View DICOM studies directly in the browser.
- DICOM images are read in the browser and are never uploaded.
- Reporting is integrated beside the image viewer.
- Reusable report templates help doctors work with consistent formats.
- Viewing does not require an account.
- A free sign-in adds the saved study list and templates.

==================================================
2. NON-NEGOTIABLE TECHNICAL CONTEXT
==================================================

This is an existing project. Inspect the repository before modifying anything.

Current technology:
- Next.js 16.
- App Router.
- React 19.
- TypeScript with strict mode.
- Tailwind CSS 4.
- Existing design tokens in globals.css.
- lucide-react for icons.
- Inter and JetBrains Mono fonts are already configured.
- Strict Content Security Policy that does not allow third-party origins.

Technical rules:

1. Do not replace the existing project architecture.
2. Do not introduce new dependencies.
3. Do not modify existing viewer functionality unnecessarily.
4. Do not break authentication, API routes, reporting, templates, file handling, or existing application navigation.
5. Reuse existing design tokens and components wherever appropriate.
6. Reuse the existing Inter and JetBrains Mono fonts. Do not load fonts remotely.
7. Use lucide-react for interface icons.
8. Do not use external CDN scripts, remote images, external fonts, analytics scripts, or third-party embeds.
9. Do not use external image URLs.
10. Do not weaken or bypass the existing Content Security Policy.
11. Follow the repository's existing package manager and coding conventions.
12. Keep TypeScript strict. Do not introduce unnecessary `any` types.
13. Avoid unnecessary client components. Use Server Components wherever possible.
14. Do not change database schemas, backend APIs, authentication logic, or existing business logic just to build the landing page.

Important existing application routing issue:

The DICOM Desk viewer currently lives at the `/` route.

The landing page must become the new `/` route, and the existing viewer must move to `/app`.

Required final routing:
- `/` — Public marketing landing page.
- `/app` — Existing DICOM Desk application.
- Existing API routes — Remain unchanged.
- Existing authentication routes — Remain unchanged.
- Existing report and template functionality — Remains unchanged.

Before changing the routing:
- Inspect the current App Router structure.
- Identify the actual entry point of the viewer.
- Identify its dependencies, nested components, layouts, and route-specific behavior.
- Check whether `/app` is already occupied.
- Move the existing viewer route to `/app` without rewriting the viewer.
- Preserve existing route handlers and API endpoints.
- Preserve all existing authentication and reporting flows.
- Audit navigation links, router navigation, redirects, and hardcoded references to `/`.
- Update references that were intended to navigate back to the viewer so they correctly navigate to `/app`.
- Do not blindly replace every `/` reference. Some may refer to the homepage or API functionality and must retain their original meaning.
- Do not overwrite an existing route without inspecting what it does.

After migration, verify that the existing viewer works at `/app`.

Important overflow issue:

The current root layout applies `overflow-hidden` to the body or its main wrapper.

The landing page must be fully scrollable without breaking the existing viewer's viewport behavior.

Implement route-specific scrolling.

Preferred approach:
- Give the marketing page its own full-viewport scroll container.
- Use an appropriate combination of `height: 100dvh`, `position: fixed` or another layout approach that works with the existing root layout, and `overflow-y: auto`.
- Ensure the landing page can scroll naturally from top to bottom.
- Keep horizontal overflow under control.
- Do not globally remove `overflow-hidden` if doing so could damage the DICOM viewer.
- Do not introduce unwanted scrollbars inside the viewer.
- Test both `/` and `/app` independently.

Do not assume the current root layout structure. Inspect it and select the safest implementation.

==================================================
3. BRAND IDENTITY AND VISUAL DIRECTION
==================================================

DICOM Desk should feel:
- Dark.
- Calm.
- Precise.
- Clinical-grade.
- Professional.
- Technically sophisticated.
- Trustworthy.
- Purpose-built for radiology workflows.

Avoid a generic startup landing page appearance.

Brand colour palette:

Background:       #0d0f11
Panel background: #13161a
Borders / lines:  #23282d
Primary text:     #e3e6e9
Muted text:       #9aa2aa
Accent blue:      #5fb0e0

Use these as the primary visual foundation. Integrate them with existing globals.css design tokens rather than creating a conflicting second design system.

Suggested design principles:
- Deep charcoal background instead of pure black everywhere.
- Subtle panel separation.
- Thin, restrained borders.
- Carefully controlled blue accents.
- Clear text hierarchy.
- Good negative space.
- Precise alignment.
- Strong typography.
- Comfortable reading widths.
- Consistent spacing.
- Subtle technical details where they improve the interface.

The white reporting document is an important part of the brand's visual identity.

The most important visual concept is:

**A dark DICOM image viewer beside a clean, white report document.**

This contrast should immediately communicate that DICOM Desk connects image review with report writing.

Logo concept:
- Rounded square frame.
- Crosshair symbol inside.
- Minimal, recognisable, technical appearance.
- Create it using CSS or inline SVG.
- Do not use an emoji or an unrelated medical icon.

Use a consistent logo implementation in the header, footer, and browser metadata where applicable.

==================================================
4. LANDING PAGE OBJECTIVE
==================================================

The landing page has one primary job:

Convince a radiologist that DICOM Desk is a practical workspace for opening DICOM studies, reviewing images, and preparing reports without installing desktop software.

A visitor should understand within five seconds:

1. What DICOM Desk is.
2. Who it is for.
3. Why it is useful.
4. That reporting is built into the viewer.
5. That reusable templates are available.
6. That they can open the application without creating an account.

Do not make the visitor read several paragraphs before discovering what the software does.

The hero must communicate the product visually and through concise copy.

Primary conversion action:

**Open DICOM Desk**

Destination: `/app`

Secondary action:

**Explore Reporting**

Destination: the Reporting section on the same page.

The primary CTA should be visually prominent throughout the landing page.

Do not invent a pricing model, paid plans, subscription tiers, trial period, or registration workflow.

==================================================
5. REQUIRED LANDING PAGE STRUCTURE AND FINAL COPY
==================================================

Build the page in the following order.

The text below is the approved content direction. Use it as the foundation rather than replacing it with generic marketing copy.

------------------------------------------
SECTION 1: NAVIGATION HEADER
------------------------------------------

Create a premium, minimal navigation header.

Left:
- DICOM Desk logo.
- Product name.

Centre or right navigation:
- Overview
- Viewer
- Reporting
- Templates
- Privacy
- FAQ

Right:
- Primary button: "Open DICOM Desk"

Navigation behavior:
- All section links should navigate to the correct section.
- Use smooth scrolling only when reduced motion is not requested.
- On smaller screens, use a compact, accessible mobile navigation.
- Keep the header visually integrated with the dark background.
- A subtle bottom border is acceptable.
- A restrained sticky header is acceptable if it does not obstruct content.

Do not create unnecessary navigation items.

------------------------------------------
SECTION 2: HERO
------------------------------------------

This is the most important section.

The first screen must immediately communicate the product's value.

Eyebrow:

DICOM VIEWER · REPORTING · TEMPLATES

Main headline:

"Read the study. Write the report. Stay in one workspace."

Supporting copy:

"DICOM Desk is a browser-based DICOM viewer with integrated reporting and reusable templates, built for radiologists, residents, and imaging centres. Open studies, review images, and prepare reports without installing desktop software."

Short supporting statement:

"Your DICOM images are read directly in your browser and are never uploaded."

Primary CTA:

"Open DICOM Desk"

Link: `/app`

Secondary CTA:

"Explore Reporting"

Link: `#reporting`

Small supporting note:

"No installation required · Viewing available without an account"

Hero visual concept:

Create a convincing, high-quality product-interface composition that is the main visual attraction of the landing page.

The composition must show:

LEFT SIDE — DARK DICOM VIEWER

A realistic-looking, dark radiology interface:
- Top toolbar with a few relevant viewer controls.
- A synthetic grayscale medical-image illustration in the main viewport.
- Subtle measurement marks or crosshair details.
- A compact study information area.
- A few small, restrained controls representing the real viewer capabilities.

RIGHT SIDE — WHITE REPORT DOCUMENT

A clean, Word-like white report editor positioned directly beside the viewer:
- White paper-like document.
- Dark, professional document typography.
- Clearly structured report heading.
- Synthetic patient and examination details.
- A small inserted synthetic key-image preview.
- A compact measurement list.
- A subtle letterhead/header treatment.

The contrast between the dark image viewer and white document must be immediately visible.

The illustration should communicate this workflow without requiring the visitor to read its labels.

Visual implementation requirements:
- Build the interface illustration using HTML, Tailwind, CSS, and inline SVG.
- Use original synthetic visual elements.
- Do not use screenshots containing actual patient data.
- Do not use real patient names, hospital identifiers, accession numbers, or real medical studies.
- Clearly identify the mock interface as "SYNTHETIC DEMO" wherever appropriate.
- Synthetic visual content must not be presented as an actual diagnostic study.
- Do not make the illustration look like a static generic dashboard.
- Use realistic interface proportions and visual hierarchy.
- The dark viewer and white report should feel like two connected working surfaces.
- On desktop, both surfaces should be readable and visible together.
- On tablet and mobile, simplify the illustration intelligently rather than shrinking everything until it becomes unreadable.

Avoid:
- Decorative stock photos.
- Random medical illustrations.
- Floating decorative objects.
- Excessive glow.
- Purple gradients.
- Glassmorphism everywhere.
- Fake charts.
- Generic AI-generated dashboard elements.

The hero should look like a real software product, not a concept website.

------------------------------------------
SECTION 3: PRODUCT CAPABILITIES / VIEWER
------------------------------------------

Section eyebrow:

THE VIEWER

Headline:

"Everything you need to review a DICOM study."

Body:

"Open your studies directly in the browser and work with a focused set of tools for reviewing medical images, navigating series, and making measurements."

Communicate the actual capabilities in a visually interesting layout.

Required capabilities:

A. Open studies
- Drag and drop DICOM files.
- Open folders.
- Open ZIP archives.
- Searchable and sortable study list.
- Images are read directly in the browser.
- DICOM images are never uploaded.

B. Image viewer
- CT, MR, and other single-frame images.
- Window/level.
- Zoom.
- Pan.
- Scroll.
- Magnify.
- Rotate.
- Flip.
- Multi-pane layouts.
- Dark radiology interface.
- Keyboard shortcuts.

C. Measurements and annotations
- Length.
- Angle.
- Cobb angle.
- Bidirectional measurement.
- Rectangle ROI.
- Circle ROI.
- Elliptical ROI.
- Hounsfield statistics for applicable ROI measurements.
- Text annotations.
- Undo.
- Redo.

D. MPR
- Axial plane.
- Sagittal plane.
- Coronal plane.
- Linked navigation through crosshairs.

Design direction:

Do not display every feature as an identical card.

Create a carefully composed feature section:
- One dominant visual panel showcasing the viewer.
- Smaller supporting capability groups.
- Clear headings and descriptions.
- Subtle technical labels where useful.
- Compact iconography.
- Restrained use of the accent blue.

The visitor should understand that this is a real imaging workspace with meaningful viewing and measurement capabilities.

Do not imply support for image formats or workflows that are not explicitly listed above.

------------------------------------------
SECTION 4: REPORTING — DEDICATED HIGHLIGHT SECTION
------------------------------------------

This section is a major selling point.

Give it substantial visual prominence.

Section eyebrow:

INTEGRATED REPORTING

Headline:

"From image review to report writing, without switching workspaces."

Body:

"Write your report right beside the images. DICOM Desk brings image review and report preparation together, so the details you need are available while you work."

Supporting copy:

"Your patient and examination details fill in automatically. Add key images with their measurements in one click, or insert all recorded measurements as a list."

Required reporting capabilities to communicate:

1. A Word-like report editor opens directly beside the image viewer.
2. Patient details are filled in automatically.
3. Examination details are filled in automatically.
4. Insert key images together with their measurements in one click.
5. Add all recorded measurements as a list.
6. Export reports to Microsoft Word format (`.docx`).
7. Print reports.
8. Save reports as PDF using the print flow.

Recommended visual:

Create a large, detailed product-style demonstration.

Show:
- Dark viewer on the left.
- White report document on the right.
- A synthetic image within the viewer.
- A measurement annotation on the image.
- A corresponding measurement represented in the report.
- Synthetic patient/examination fields.
- A report heading and well-spaced sections.
- A visual representation of the one-click image insertion workflow.

Make the white report document feel like actual professional report paper, not another dark software panel.

Headline/copy hierarchy should make it clear that reporting is integrated into the image-review workflow.

Do not make up report sections, medical conclusions, diagnostic findings, report automation, AI-generated text, speech-to-text, or integrations.

Do not imply that inserting a measurement automatically generates a clinical interpretation.

------------------------------------------
SECTION 5: TEMPLATES — DEDICATED HIGHLIGHT SECTION
------------------------------------------

This is the second major differentiator.

Give templates their own dedicated section. Do not bury this functionality inside a generic features grid.

Section eyebrow:

REUSABLE REPORT TEMPLATES

Headline:

"Your reporting format, ready for the right study."

Body:

"Create reusable report templates that match the way you work. Keep shared letterhead consistent while maintaining your own private reporting formats."

Explain the two template types clearly.

A. MASTER TEMPLATES

Headline:

"One shared letterhead for everyone."

Copy:

"Master templates hold the report letterhead, including the header and footer. They are shared with every signed-in user, helping maintain a consistent document identity."

B. REPORT TEMPLATES

Headline:

"Personal templates organised around your work."

Copy:

"Report templates are private to the doctor who creates them. Organise them by modality and body part so the relevant templates are offered for each study."

C. SMART PLACEHOLDERS

Headline:

"Let study details fill themselves in."

Copy:

"Use placeholders such as PatientName, StudyDate, and Modality. DICOM Desk fills these values automatically when preparing the report."

D. WORD IMPORT

Headline:

"Bring your existing Word templates."

Copy:

"Import templates from Word and use them as part of your reporting workflow."

Visual direction:

Create an asymmetric composition instead of four identical cards.

Possible layout:
- Main large white report-paper visual showing a header, footer, and report layout.
- Supporting template-management visual showing separate master and personal template categories.
- A small, clear visual demonstrating modality/body-part organisation.
- A small placeholder example demonstrating automatic replacement of PatientName, StudyDate, and Modality.
- A restrained Word-import visual.

Make the difference between master templates and personal report templates extremely easy to understand.

Do not imply that personal report templates are shared or that master templates are private to individual users.

Keep all examples synthetic.

------------------------------------------
SECTION 6: HOW IT WORKS
------------------------------------------

Section eyebrow:

A SIMPLE WORKFLOW

Headline:

"Three steps. One browser-based workspace."

Body:

"Open a study, review the images, and prepare your report in the same workspace."

Show the workflow as exactly three steps.

STEP 01

Title:

"Open your study"

Description:

"Drag and drop DICOM files, a folder, or a ZIP archive directly into DICOM Desk. No desktop installation is required."

Visual:
A restrained drag-and-drop file interface illustration.

STEP 02

Title:

"Review and measure"

Description:

"Navigate image series, adjust window and level, use MPR, and record measurements with the available viewer tools."

Visual:
A synthetic viewer illustration with a measurement annotation.

STEP 03

Title:

"Prepare your report"

Description:

"Write beside the images, insert key images and measurements, use your templates, and export to Word or PDF."

Visual:
A white document illustration beside a small dark image panel.

Keep these three steps visually connected, preferably as a workflow or horizontal progression on desktop and a vertical sequence on mobile.

Do not turn the entire page into repeated three-card layouts. This is the one section where a clear three-step structure is appropriate.

------------------------------------------
SECTION 7: PRIVACY
------------------------------------------

Section eyebrow:

PRIVACY BY DESIGN

Headline:

"Your DICOM images stay in your browser."

Body:

"DICOM Desk reads your images directly in the browser. Your DICOM image files are never uploaded."

Additional copy:

"You can open and view studies without creating an account. A free sign-in adds access to the saved study list and templates."

Use a clean, confident layout.

Visual idea:
- A browser window illustration.
- DICOM files entering the browser.
- A clear browser-local processing representation.
- A restrained privacy statement.
- No exaggerated cybersecurity graphics.

Important honesty restrictions:

- Only claim that the DICOM images are read in the browser and never uploaded.
- Do not make unsupported claims about the storage location of other data.
- Do not claim that all application data is stored locally.
- Do not claim end-to-end encryption.
- Do not claim zero data collection.
- Do not claim complete anonymity.
- Do not invent security certifications or compliance standards.

The distinction between local image processing and the signed-in saved study list/templates must remain clear.

------------------------------------------
SECTION 8: TOUCH AND DEVICE SUPPORT
------------------------------------------

Headline:

"Designed for desktop. Ready for touch."

Body:

"Use DICOM Desk on phones and tablets with touch gestures, alongside your desktop workflow."

Show a compact responsive visual with:
- Desktop viewer.
- Tablet-style viewer.
- Mobile-style viewer.

Use simplified synthetic interfaces, not external device mockup images.

Do not suggest that the mobile interface has capabilities that have not been confirmed.

------------------------------------------
SECTION 9: FAQ
------------------------------------------

Section eyebrow:

COMMON QUESTIONS

Headline:

"Questions before you open DICOM Desk?"

Create an accessible accordion interface.

Use the following questions and answers.

Q1. Do I need to install any software?

Answer:
"No. DICOM Desk runs in your browser. Open the application and load your DICOM studies directly."

Q2. Are my DICOM images uploaded?

Answer:
"No. DICOM Desk reads DICOM images directly in your browser. The image files are never uploaded."

Q3. Do I need an account to view studies?

Answer:
"No. Viewing is available without an account. A free sign-in adds access to the saved study list and templates."

Q4. Can I write reports inside DICOM Desk?

Answer:
"Yes. A Word-like report editor opens beside the image viewer. Patient and examination details are filled in automatically, and you can insert key images and measurements into your report."

Q5. Can I export my reports?

Answer:
"Yes. Reports can be exported to Word (.docx), printed, or saved as PDF through the print flow."

Q6. Can I create my own report templates?

Answer:
"Yes. Report templates are private to the doctor who creates them and can be organised by modality and body part."

Q7. What is the difference between a master template and a report template?

Answer:
"Master templates contain the shared letterhead, including the header and footer, and are shared with every signed-in user. Report templates are personal to the doctor who creates them."

Q8. Can I import existing Word templates?

Answer:
"Yes. DICOM Desk supports importing templates from Word."

Q9. Does DICOM Desk work on tablets and phones?

Answer:
"Yes. DICOM Desk works on phones and tablets and supports touch gestures."

Q10. Is DICOM Desk a certified medical device?

Answer:
"No. DICOM Desk is not a certified medical device and is not intended for diagnosis. It is a browser-based DICOM viewing and reporting application."

Accordion requirements:
- Accessible keyboard interaction.
- Clear expanded/collapsed indicators.
- Proper semantic buttons.
- Appropriate ARIA attributes.
- No distracting animation.
- Smooth interaction only when motion preferences permit.

------------------------------------------
SECTION 10: FINAL CALL TO ACTION
------------------------------------------

This section should conclude the page with a strong, clear action.

Headline:

"Your next study is one click away."

Body:

"Open DICOM Desk in your browser. Review your images, work with measurements, and prepare your report in one workspace."

Primary CTA:

"Open DICOM Desk"

Link: `/app`

Supporting note:

"No installation required. Viewing available without an account."

Use the brand's dark visual language with a restrained blue accent.

Do not introduce fake urgency, promotional offers, countdowns, or subscription messaging.

------------------------------------------
SECTION 11: FOOTER AND DISCLAIMER
------------------------------------------

Include:
- DICOM Desk logo.
- Product name.
- Short product description.
- Navigation links to the main page sections.
- Link to Open DICOM Desk (`/app`).
- Privacy-related section link.
- FAQ section link.
- Copyright with the current year, using a maintainable implementation.

Include this disclaimer clearly and legibly:

"Important: DICOM Desk is not a certified medical device and is not intended for diagnosis. It is provided as a DICOM viewing and reporting application."

The disclaimer must not be hidden in tiny, low-contrast text.

Do not create legal pages, terms, privacy policies, or external URLs unless the project already has real destinations for them.

Do not invent a company name, registered address, support email, or legal entity.

==================================================
6. VISUAL DESIGN AND SPACING SYSTEM
==================================================

The visual result must feel like a premium professional imaging application.

Use a consistent spacing rhythm based on the existing project design tokens where available.

Suggested spacing direction:
- Desktop section vertical padding: approximately 100–140px.
- Tablet section vertical padding: approximately 72–96px.
- Mobile section vertical padding: approximately 52–72px.
- Content max width: approximately 1200–1320px.
- Main content should have comfortable horizontal gutters.
- Hero text should have a readable maximum width.
- Paragraph line length should remain controlled.
- Use consistent gaps between headings, descriptions, and visuals.
- Make section transitions intentional.

Typography:
- Use existing Inter for interface and marketing typography.
- Use JetBrains Mono sparingly for technical labels, short metadata, and tiny interface details.
- Avoid excessive uppercase text.
- Avoid too many font weights.
- Use a strong, clean headline with controlled line breaks.
- Ensure body copy remains readable on smaller screens.

Borders and surfaces:
- Use subtle #23282d borders.
- Use #13161a panels where appropriate.
- Do not add borders to every single element.
- Use shadows sparingly.
- Avoid excessive blur or glow.

Accent:
- Use #5fb0e0 for important actions, focus indicators, selected elements, and restrained visual highlights.
- Do not turn every icon, label, border, and heading blue.

White report editor:
- Use a real white document surface.
- Use near-black document text.
- Use subtle document edges or shadows.
- Keep the proportions similar to a report page.
- Ensure that the paper surface remains readable against the dark website.

Avoid generic AI-looking visual patterns:
- No purple/pink gradients.
- No random neon colours.
- No giant glowing orbs.
- No excessive glassmorphism.
- No emoji icons.
- No unnecessary floating 3D objects.
- No decorative blobs.
- No stock-photo hero.
- No identical three-card rows repeated throughout the page.
- No fake customer logos.
- No fake testimonial cards.
- No meaningless statistics.
- No invented awards or trust badges.
- No generic illustrations unrelated to the actual product.

Use purposeful visual hierarchy rather than decorative complexity.

==================================================
7. ANIMATION AND INTERACTION
==================================================

Animations should be subtle, professional, and useful.

Acceptable examples:
- Small opacity and translate transitions as sections enter view.
- Subtle hover transitions on links and buttons.
- Gentle interaction feedback.
- Small visual transitions within the hero mock interface.
- Accordion expand/collapse transitions.

Animation principles:
- Do not animate every element.
- Avoid excessive motion.
- Avoid parallax effects.
- Avoid continuous decorative animations.
- Avoid distracting pulsing effects.
- Do not make important content dependent on animation.
- Ensure animations do not delay interaction or affect readability.

Reduced-motion support is mandatory.

Implement `prefers-reduced-motion: reduce` behavior:
- Disable nonessential animations.
- Avoid forced smooth scrolling.
- Remove unnecessary movement.
- Keep all content and interactions available.

Use CSS transitions wherever possible.

Do not add animation libraries or dependencies.

==================================================
8. RESPONSIVE BEHAVIOUR
==================================================

The page must work properly across:
- Large desktop screens.
- Standard desktop screens.
- Laptops.
- Tablets.
- Mobile phones.

Desktop:
- Full navigation.
- Strong hero typography.
- Dark viewer and white report side by side.
- Rich product visuals.
- Proper whitespace.

Tablet:
- Adjust hero proportions.
- Keep the viewer/report relationship visible.
- Reflow complex feature layouts.
- Avoid horizontal scrolling.
- Maintain readable text and controls.

Mobile:
- Compact navigation with an accessible menu.
- Hero headline should remain impactful without excessive height.
- Stack viewer and report visuals in a deliberate order.
- Simplify complex product illustrations.
- Ensure buttons are easy to tap.
- Keep content within the screen width.
- Avoid tiny text in mock interfaces.
- Avoid oversized section gaps.
- Use a sensible single-column layout.
- Accordions and navigation must remain easy to operate.
- Footer must be properly stacked.

Do not simply scale down the desktop design.

Design the mobile experience intentionally.

Test at representative widths such as:
- 1440px.
- 1280px.
- 1024px.
- 768px.
- 390px.
- 360px.

There must be no accidental horizontal overflow at these sizes.

==================================================
9. ACCESSIBILITY
==================================================

Follow good accessibility practices.

Requirements:
- Semantic HTML.
- One clear H1 on the page.
- Proper heading hierarchy.
- Accessible navigation.
- Keyboard-operable links and controls.
- Visible focus states.
- Sufficient colour contrast.
- Accessible accordion behavior.
- Meaningful accessible names for icon-only controls.
- Descriptive alt text for meaningful imagery.
- Empty alt text for purely decorative visual elements.
- Do not use colour as the only communication method.
- Respect reduced-motion preferences.
- Keep navigation and CTA controls usable with a keyboard.
- Do not remove browser focus outlines without providing an appropriate replacement.

Use native HTML elements whenever possible.

==================================================
10. SEO AND SOCIAL SHARING
==================================================

Implement appropriate metadata using Next.js conventions.

Suggested page title:

"DICOM Desk — Browser-Based DICOM Viewer & Radiology Reporting"

Suggested meta description:

"Open DICOM studies in your browser with DICOM Desk. Review medical images, make measurements, write reports beside your images, and use reusable report templates without installing desktop software."

Suggested Open Graph title:

"DICOM Desk | DICOM Viewer & Integrated Reporting"

Suggested Open Graph description:

"Review DICOM images, prepare radiology reports, and use reusable templates in one browser-based workspace."

Requirements:
- Page title.
- Meta description.
- Canonical URL only when the actual production URL can be established from existing project configuration.
- Open Graph title.
- Open Graph description.
- Open Graph image.
- Twitter card metadata.
- Appropriate robots metadata.
- Correct language metadata.
- Meaningful favicon/app icon if the project already has a brand asset.

For the Open Graph image:
- Create an original, branded visual.
- Use the DICOM Desk dark/white report visual concept.
- Use only local assets.
- Do not use external images.
- Prefer a 1200 × 630 composition.
- Use a Next.js-supported metadata image convention or a local static asset.
- Do not add dependencies just to generate the image.

Do not invent a production domain if it cannot be established from the repository. Do not add inaccurate structured data, fake reviews, or unsupported product ratings.

==================================================
11. PERFORMANCE
==================================================

The landing page must be lightweight.

Targets:
- Fast initial render.
- Minimal client-side JavaScript.
- No unnecessary dependencies.
- No external network requests for images, scripts, fonts, or analytics.
- Avoid large background assets.
- Avoid layout shifts.
- Use CSS and inline SVG for the interface illustrations.
- Avoid unnecessary state and effects.
- Avoid unnecessary hydration.
- Keep responsive styles efficient.
- Use Next.js metadata and App Router conventions correctly.

Aim for Lighthouse scores of 90+ for Performance, Accessibility, Best Practices, and SEO on a production build under normal test conditions.

Do not claim those scores unless they have actually been tested.

If the existing project has performance issues, avoid introducing new ones.

==================================================
12. SUGGESTED COMPONENT AND FILE STRUCTURE
==================================================

Follow the project's existing directory structure and naming conventions.

Use the existing `src/app` or `app` directory, whichever the project already uses.

A possible organisational structure is:

components/
  landing/
    LandingPage.tsx
    LandingHeader.tsx
    MobileNavigation.tsx
    HeroSection.tsx
    HeroProductPreview.tsx
    ViewerFeaturesSection.tsx
    ReportingSection.tsx
    TemplatesSection.tsx
    WorkflowSection.tsx
    PrivacySection.tsx
    DeviceSupportSection.tsx
    FAQSection.tsx
    FinalCTASection.tsx
    LandingFooter.tsx

Keep the existing DICOM Desk application components in their existing locations.

Do not unnecessarily duplicate viewer components to create marketing illustrations.

The marketing product mockup may use separate, lightweight presentation components. It must not invoke the actual viewer engine just to display the landing page.

If the project uses a different established component organisation, follow that structure instead.

Implementation expectations:
- Keep each major section manageable.
- Reuse small shared elements where appropriate.
- Keep the mock interface isolated from the real viewer.
- Avoid giant page components with hundreds of lines.
- Keep component props properly typed.
- Avoid unnecessary abstraction.
- Use descriptive component and file names.
- Keep global style changes minimal.
- Add only the required landing-page-specific CSS and tokens.

==================================================
13. IMPORTANT HONESTY AND PRODUCT ACCURACY RULES
==================================================

These restrictions are mandatory.

DICOM Desk is NOT a certified medical device and is NOT intended for diagnosis.

Show this disclaimer clearly in the landing page.

Never claim or imply:
- FDA approval.
- FDA clearance.
- CE certification.
- HIPAA compliance.
- Any other medical-device or security certification.
- Clinical validation.
- Diagnostic accuracy.
- Diagnostic decision support.
- AI-powered reporting.
- AI-generated diagnoses.
- AI-assisted interpretation.
- Automated disease detection.
- Automated segmentation.
- PACS/RIS integrations.
- Cloud storage.
- DICOM upload to cloud.
- Multi-user collaboration beyond the stated template-sharing behavior.
- Any feature not explicitly described in this prompt.

Do not create:
- Fake testimonials.
- Fake doctor quotes.
- Fake customer logos.
- Fake imaging-centre names.
- Fake user counts.
- Fake study counts.
- Fake performance statistics.
- Fake uptime statistics.
- Fake security badges.
- Fake certifications.
- Fake awards.
- Fake ratings.
- Fake case studies.

Synthetic imagery only.

Never include patient data in screenshots, illustrations, sample reports, or demo interface elements.

All visible mock patient details must be clearly synthetic.

Do not copy a competitor's interface, marketing site, logo, or branding.

Do not make unsupported promises about patient-data privacy beyond the exact product facts provided above.

If a detail is not confirmed, leave it out rather than inventing it.

==================================================
14. WHAT NOT TO DO
==================================================

Do not:
- Rebuild the DICOM viewer.
- Rewrite reporting functionality.
- Rewrite template logic.
- Change the backend.
- Change the database.
- Change authentication.
- Break existing API routes.
- Remove existing functionality.
- Add new dependencies.
- Introduce external CDN assets.
- Import remote images.
- Import remote fonts.
- Add third-party analytics.
- Use emoji icons.
- Use generic stock photographs.
- Use fake product screenshots.
- Use fictional customer testimonials.
- Add unverified claims.
- Add unverified pricing.
- Add fake product statistics.
- Add unrelated sections just to make the page longer.
- Make every feature look like the same card.
- Overuse gradients.
- Overuse animation.
- Use purple gradients or generic AI SaaS styling.
- Replace the existing design tokens with a conflicting theme.
- Make the landing page inaccessible because of the existing body overflow rule.
- Break the viewer's existing viewport layout while making the homepage scrollable.

Do not stop after inspecting the repository or providing recommendations.

Implement the complete page.

==================================================
15. IMPLEMENTATION WORKFLOW
==================================================

Follow this sequence.

PHASE 1 — REPOSITORY INSPECTION

Inspect:
- Project directory structure.
- package.json.
- Current Next.js App Router structure.
- Existing root page.
- Root layout.
- globals.css.
- Existing design tokens.
- Existing fonts.
- Existing icon usage.
- Current viewer components.
- Current navigation and routing logic.
- Existing authentication routes.
- API routes.
- Reporting implementation.
- Template implementation.
- Existing assets and branding.

Understand the current application before changing it.

PHASE 2 — ROUTE MIGRATION

- Safely move the existing viewer from `/` to `/app`.
- Preserve its current behavior.
- Audit navigation references.
- Preserve API routes and authentication.
- Ensure `/app` loads the existing application correctly.
- Ensure existing reporting and template functionality remains available.
- Do not rewrite the viewer.

PHASE 3 — LANDING PAGE DESIGN AND IMPLEMENTATION

Build all landing page sections described in this prompt.

Pay special attention to:
- Hero clarity.
- Dark viewer and white report visual.
- Reporting section.
- Templates section.
- Privacy explanation.
- Strong CTA hierarchy.
- Visual consistency.
- Responsive behavior.

The landing page should feel designed specifically for radiology professionals.

PHASE 4 — STYLING AND INTERACTION

Implement:
- Brand tokens.
- Responsive layout.
- Navigation.
- Section scrolling.
- CTA links.
- Accessible FAQ accordion.
- Subtle interaction states.
- Reduced-motion support.
- Route-specific page scrolling.

PHASE 5 — SEO AND OPTIMISATION

Implement:
- Metadata.
- Open Graph.
- Twitter card.
- Local Open Graph visual.
- Efficient rendering.
- Accessibility improvements.
- Responsive image-free illustrations where appropriate.

PHASE 6 — VERIFICATION

Run the relevant project checks.

At minimum:
- TypeScript checks.
- ESLint or the project's configured lint command.
- Production build.

Check:
- `/` renders the landing page.
- `/app` renders the existing DICOM Desk application.
- Existing reporting still works.
- Existing template functionality still works.
- Existing authentication routes still work.
- Existing API endpoints are untouched.
- Landing page scrolls correctly.
- Viewer overflow behavior is preserved.
- No horizontal overflow appears at the required screen sizes.
- No missing assets.
- No console errors.
- No hydration warnings.
- No broken internal navigation.
- No unexpected external network dependencies.

Resolve errors introduced by your changes.

If an unrelated pre-existing issue prevents a check from passing, identify it clearly and distinguish it from issues caused by your implementation.

==================================================
16. FINAL ACCEPTANCE CHECKLIST
==================================================

Do not consider the task complete until these conditions are satisfied.

PRODUCT AND CONTENT
[ ] The landing page explains what DICOM Desk is.
[ ] The target audience is clear.
[ ] The hero communicates the value within five seconds.
[ ] The primary CTA says "Open DICOM Desk".
[ ] The primary CTA points to `/app`.
[ ] The actual viewer capabilities are represented accurately.
[ ] Reporting has its own prominent section.
[ ] Templates have their own prominent section.
[ ] Master and personal report templates are clearly differentiated.
[ ] Automatic placeholders are explained.
[ ] Word import is mentioned.
[ ] The three-step workflow is included.
[ ] Privacy claims are accurate.
[ ] Phone and tablet support is mentioned.
[ ] All required FAQ questions are included.
[ ] The final CTA is present.
[ ] The disclaimer is clearly visible.
[ ] No unsupported claims are present.

VISUAL DESIGN
[ ] Dark clinical-grade brand identity is consistent.
[ ] Colours match the supplied brand palette.
[ ] Logo follows the rounded-square crosshair concept.
[ ] Hero contains a dark viewer and contrasting white report document.
[ ] Product mockups look like real software interfaces.
[ ] All mock data is synthetic.
[ ] Reporting is visually prominent.
[ ] Templates are visually prominent.
[ ] Sections have clear visual hierarchy.
[ ] The page does not look like a generic AI-generated SaaS template.
[ ] There are no repeated identical three-card rows.
[ ] The page has no unnecessary decorative effects.

TECHNICAL
[ ] Existing viewer is available at `/app`.
[ ] Landing page is available at `/`.
[ ] Existing viewer functionality is preserved.
[ ] Existing reporting functionality is preserved.
[ ] Existing template functionality is preserved.
[ ] Existing authentication remains functional.
[ ] Existing APIs are preserved.
[ ] No new dependencies are added.
[ ] No external CDN, fonts, scripts, analytics, or images are introduced.
[ ] Existing design tokens are reused.
[ ] Root layout overflow behavior is handled safely.
[ ] Landing page scrolling works.
[ ] Viewer scrolling and viewport behavior are preserved.
[ ] TypeScript checks pass.
[ ] Lint passes, where configured.
[ ] Production build succeeds.

RESPONSIVENESS AND ACCESSIBILITY
[ ] Desktop layout looks polished.
[ ] Tablet layout is properly adapted.
[ ] Mobile layout is intentionally designed.
[ ] No horizontal overflow.
[ ] Navigation works on mobile.
[ ] FAQ is keyboard accessible.
[ ] Focus states are visible.
[ ] Colour contrast is appropriate.
[ ] Reduced-motion preference is respected.
[ ] Semantic HTML is used correctly.

SEO AND PERFORMANCE
[ ] Metadata is implemented.
[ ] Open Graph metadata is implemented.
[ ] Twitter metadata is implemented.
[ ] Local Open Graph image is provided.
[ ] No fake structured data or reviews exist.
[ ] No unnecessary client-side JavaScript is introduced.
[ ] No unnecessary layout shifts are introduced.
[ ] Performance is checked where tooling permits.

==================================================
17. FINAL INSTRUCTIONS TO THE CODING AGENT
==================================================

Make decisions like a senior product designer and senior engineer.

Prioritise clarity over decoration.

Prioritise product understanding over marketing language.

Prioritise real product functionality over invented promises.

The most important persuasion strategy is to visually demonstrate that DICOM Desk combines a professional DICOM viewing workspace with a white, Word-like report editor and reusable reporting templates.

A radiologist should be able to look at the first screen and understand:

"This lets me open DICOM studies in my browser, review the images, and prepare my report right beside them."

Do not turn the landing page into a generic software-company website.

Do not overdesign it.

Do not make the product look like a fictional concept.

Make it look like a real, established, carefully engineered radiology application.

Inspect the repository, implement the complete landing page, preserve the existing viewer at `/app`, and verify the result.

When finished, provide a concise implementation summary containing:
1. What was implemented.
2. Which files were created or modified.
3. How the existing viewer was migrated to `/app`.
4. How landing-page scrolling was isolated from the viewer.
5. Which verification commands were run and their actual results.
6. Any remaining issues or assumptions.

Do not claim that any check passed unless you actually ran it.