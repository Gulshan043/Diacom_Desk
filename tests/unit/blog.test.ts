import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArticleBody } from '@/components/blog/ArticleBody';
import { pageNumbers } from '@/components/blog/Pagination';
import { navLinks, sectionHref } from '@/components/landing/links';
import { blogHref, blogImageSrc, parsePage, safeHref, sitePath } from '@/lib/blog/paths';
import type { BlogBlock } from '@/lib/blog/types';

describe('blog addresses', () => {
  it('gives page 1 of a list its own address, and later pages /page/<n>', () => {
    expect(blogHref.home()).toBe('/blog');
    expect(blogHref.home(1)).toBe('/blog');
    expect(blogHref.home(3)).toBe('/blog/page/3');
    expect(blogHref.category('open-scans')).toBe('/blog/category/open-scans');
    expect(blogHref.category('open-scans', 2)).toBe('/blog/category/open-scans/page/2');
    expect(blogHref.tag('ct scan')).toBe('/blog/tag/ct%20scan');
    expect(blogHref.article('what-is-dicom')).toBe('/blog/what-is-dicom');
    expect(blogHref.search('ct & mri')).toBe('/blog/search?q=ct+%26+mri');
    expect(blogHref.search('ct', 2)).toBe('/blog/search?q=ct&page=2');
  });

  it('reads only plain page numbers from 2 up', () => {
    expect(parsePage('2')).toBe(2);
    expect(parsePage('40')).toBe(40);
    for (const value of [undefined, '', '0', '1', '02', '2.5', '-2', '2x', 'x', '9999999']) {
      expect(parsePage(value), String(value)).toBeNull();
    }
  });

  it('turns links to this site into paths, and leaves others alone', () => {
    expect(sitePath('https://www.mydiacom.online/')).toBe('/');
    expect(sitePath('https://www.mydiacom.online/blog/category/open-scans')).toBe('/blog/category/open-scans');
    expect(sitePath('https://example.com/blog')).toBe('https://example.com/blog');
    expect(sitePath('/blog')).toBe('/blog');
  });

  it('lets only site paths and http(s) or mailto addresses into links', () => {
    expect(safeHref('/app')).toBe('/app');
    expect(safeHref('#faq')).toBe('#faq');
    expect(safeHref('https://app.mydiacom.online/?ref=blog')).toBe('https://app.mydiacom.online/?ref=blog');
    expect(safeHref('mailto:team@example.com')).toBe('mailto:team@example.com');
    for (const value of [undefined, '', '   ', '//evil.example/x', 'javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'vbscript:x']) {
      expect(safeHref(value), String(value)).toBeNull();
    }
  });

  it('passes the image optimizer only this site’s files and the API’s uploads', () => {
    expect(blogImageSrc('/assets/images/blog/viewer-mr.png')).toBe('/assets/images/blog/viewer-mr.png');
    expect(blogImageSrc('https://api.mydiacom.online/uploads/2026/12/a.png')).toBe('https://api.mydiacom.online/uploads/2026/12/a.png');
    for (const value of [
      undefined,
      '',
      '/assets/images/blog/a.png?v=2',
      '//evil.example/a.png',
      'https://api.mydiacom.online/api/public/blogs',
      'https://api.mydiacom.online/uploads/a.png?w=1',
      'https://evil.example/uploads/a.png',
      'assets/images/blog/a.png',
    ]) {
      expect(blogImageSrc(value), String(value)).toBeNull();
    }
  });
});

describe('blog pagination', () => {
  it('numbers the first and last pages and those near this one', () => {
    expect(pageNumbers(1, 1)).toEqual([1]);
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(5, 10)).toEqual([1, null, 3, 4, 5, 6, 7, null, 10]);
    expect(pageNumbers(1, 10)).toEqual([1, 2, 3, null, 10]);
    expect(pageNumbers(10, 10)).toEqual([1, null, 8, 9, 10]);
  });
});

describe('public pages’ links', () => {
  it('scrolls to sections on the landing page, and leads to them from the blog', () => {
    expect(sectionHref('#faq', 'landing')).toBe('#faq');
    expect(sectionHref('#faq', 'blog')).toBe('/#faq');
    expect(navLinks('landing').map(({ href }) => href)).toEqual(['#viewer', '#reporting', '#templates', '#faq', '/blog']);
    expect(navLinks('blog').map(({ href }) => href)).toEqual(['/#viewer', '/#reporting', '/#templates', '/#faq', '/blog']);
    expect(navLinks('blog').filter(({ current }) => current).map(({ label }) => label)).toEqual(['Blog']);
    expect(navLinks('landing').some(({ current }) => current)).toBe(false);
  });
});

function render(blocks: BlogBlock[]): string {
  return renderToStaticMarkup(createElement(ArticleBody, { blocks }));
}

describe('article body', () => {
  it('renders the API’s rich text as HTML, with anchors on headings', () => {
    const html = render([
      { type: 'h2', text: 'What is <em>DICOM</em>?', anchor: 'what-is-dicom' },
      { type: 'p', text: 'A <strong>standard</strong> with <a href="/blog/x">a link</a>.' },
      { type: 'list', listItems: ['<code>DICOMDIR</code>'] },
    ]);
    expect(html).toContain('<h2 id="what-is-dicom">What is <em>DICOM</em>?</h2>');
    expect(html).toContain('<p>A <strong>standard</strong> with <a href="/blog/x">a link</a>.</p>');
    expect(html).toContain('<li><code>DICOMDIR</code></li>');
  });

  it('keeps plain-text fields as text, never as HTML', () => {
    const tag = '<img src=x onerror=alert(1)>';
    const html = render([
      { type: 'code', text: `<script>alert(1)</script>`, language: tag },
      { type: 'table', tableHeaders: [tag], tableRows: [['<strong>cell</strong>']] },
      { type: 'faq', items: [{ question: tag, answer: '<em>answer</em>' }] },
      { type: 'image', src: '/assets/images/blog/a.png', alt: tag },
    ]);
    expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    // Cells and answers are rich text.
    expect(html).toContain('<td><strong>cell</strong></td>');
    expect(html).toContain('<em>answer</em>');
  });

  it('gives a call to action its button only for a safe address', () => {
    const safe = render([{ type: 'cta', text: 'Open your scan', buttonLabel: 'Open', buttonUrl: '/app' }]);
    expect(safe).toContain('href="/app"');
    const unsafe = render([{ type: 'cta', text: 'Open your scan', buttonLabel: 'Open', buttonUrl: 'javascript:alert(1)' }]);
    expect(unsafe).not.toContain('javascript:');
    expect(unsafe).not.toContain('<a ');
  });

  it('leaves out blocks it does not know', () => {
    expect(render([{ type: 'video' as BlogBlock['type'], text: 'x' }])).toBe('<div class="blog-prose"></div>');
  });
});
