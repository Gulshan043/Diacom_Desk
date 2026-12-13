import { HomeListing, homeMetadata } from '@/components/blog/listings';

/** Seconds before the page is made again with what the blog has published since (the API's cache is as long). */
export const revalidate = 60;

export const metadata = homeMetadata(1);

export default function BlogHomePage() {
  return <HomeListing page={1} />;
}
