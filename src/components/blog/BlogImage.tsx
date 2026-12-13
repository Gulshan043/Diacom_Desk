import Image, { type ImageProps } from 'next/image';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/cn';
import { blogImageSrc } from '@/lib/blog/paths';

/**
 * A picture from the blog: a file of this site (/assets/images/blog/…) or one
 * uploaded to the blog's API. Served through Next.js's image optimizer, which
 * also keeps it on this site's own address, as the Content Security Policy
 * asks (img-src 'self'). An address it may not fetch shows a blank frame
 * rather than breaking the page.
 */
export function BlogImage({ src, alt, className, ...props }: Omit<ImageProps, 'src'> & { src: string | undefined }) {
  const usable = blogImageSrc(src);
  if (!usable) {
    return (
      <span aria-hidden className={cn('flex items-center justify-center bg-panel text-fg-faint', props.fill && 'absolute inset-0', className)}>
        <ImageOff className="size-6" strokeWidth={1.5} />
      </span>
    );
  }
  return <Image src={usable} alt={alt} className={className} {...props} />;
}
