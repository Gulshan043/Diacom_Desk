/**
 * The public pages' theme: dark unless the visitor chose light, which is kept
 * in this browser. data-theme="light" on <html> marks the choice; globals.css
 * gives the landing page and the blog their light colours from it, and the
 * viewer stays dark whatever it says. Switched by ThemeToggle.
 */
export const THEME_STORAGE_KEY = 'dicom-desk:theme';

/** Run in <head> before the page is first drawn (root layout), so a light page never shows dark first. */
export const THEME_SCRIPT = `try{if(localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)})==='light')document.documentElement.dataset.theme='light'}catch(e){}`;
