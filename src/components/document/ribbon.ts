import { L10n } from '@syncfusion/ej2-base';
import type { DocumentEditorContainerComponent } from '@syncfusion/ej2-react-documenteditor';

/*
 * The Document Editor's ribbon, trimmed to what reports and templates need:
 * File, Home Tools, Insert and View, each a single row of tools that scrolls
 * sideways (arrows at its ends) when the editor is narrow, instead of folding
 * tools into "…" menus.
 */

// The Home tab's label (the container's own locale strings, en-US overridden).
L10n.load({ 'en-US': { documenteditorcontainer: { Home: 'Home Tools' } } });

/** Tabs that are not offered: page layout, references, review (comments, track changes) and form fields. */
const HIDDEN_TABS = ['Layout', 'References', 'Review', 'Developer'] as const;

/**
 * Tools left out of the row (suffixes of their ids). Cut, copy and paste stay
 * on the keyboard and the context menu; comments need the Review tab.
 */
const HIDDEN_ITEMS = [
  '_cut',
  '_copy',
  '_local_clipboard',
  '_local_clipboard_simplified',
  '_grow_format',
  '_shrink_format',
  '_change_case',
  '_insert_comment',
];

/** Marks a hidden tool (word-editor.css). */
const HIDDEN_CLASS = 'word-editor-hidden';

// DisplayMode of @syncfusion/ej2-ribbon: where an item may appear.
const SIMPLIFIED = 2;
const CLASSIC = 4;
const OVERFLOW = 1;

interface RibbonItemModel {
  id: string;
  displayOptions?: number;
  cssClass?: string;
  setProperties(props: { displayOptions?: number; cssClass?: string }, muted: boolean): void;
}
interface RibbonTabModel {
  id: string;
  groups: { collections: { items: RibbonItemModel[] }[] }[];
}
/** The parts of Syncfusion's ribbon (ej2-ribbon) used here. */
interface EJ2Ribbon {
  /** The regular tabs, then the contextual ones (Table Design, Table Layout, Header & Footer, Picture Format). */
  tabs: RibbonTabModel[];
  contextualTabs?: { tabs: RibbonTabModel[] }[];
  /** The open tab's index in `tabs`. */
  selectedTab: number;
  selectTab(tabId: string): void;
  hideTab(tabId: string, isContextual?: boolean): void;
  setProperties(props: { activeLayout: 'Classic' | 'Simplified' }): void;
}

/** The Home tab's id, after the ribbon's (`<container id>_ribbon`). */
const HOME_TAB = '_home_tab';

/** Opens the Home Tools tab: the tab the editor shows whenever it opens (a document loaded, the panel shown again). */
export function openHomeTab(container: DocumentEditorContainerComponent): void {
  const ribbon = container.ribbon?.ribbon as unknown as EJ2Ribbon | undefined;
  if (!ribbon) return;
  const home = `${container.element.id}_ribbon${HOME_TAB}`;
  if (ribbon.tabs[ribbon.selectedTab]?.id !== home) ribbon.selectTab(home);
}

/** Shapes the ribbon once the container has drawn it (its `created` event). */
export function shapeRibbon(container: DocumentEditorContainerComponent): void {
  const editorRibbon = container.ribbon;
  if (!editorRibbon) return;
  const ribbon = editorRibbon.ribbon as unknown as EJ2Ribbon;

  for (const tab of HIDDEN_TABS) editorRibbon.showTab(tab, false);

  const prefix = `${container.element.id}_ribbon`;

  // A contextual tab (Header & Footer, Table Design, Picture Format…) is hidden as the caret leaves what it is for,
  // and if it was open its tab line opens the nearest visible tab before it: View, the last regular tab. Syncfusion
  // opens Home first on some of those paths only (not on leaving the page header for a table, as starting a report
  // with a letterhead does, nor on leaving a picture), so the report would open on View. Home it is, on every path.
  const hideTab = ribbon.hideTab.bind(ribbon);
  ribbon.hideTab = (tabId, isContextual) => {
    if (ribbon.tabs[ribbon.selectedTab]?.id === tabId) ribbon.selectTab(prefix + HOME_TAB);
    hideTab(tabId, isContextual);
  };

  // Changes to the items' settings, applied as the ribbon next draws them (below, and as a tab is first opened):
  // no tool may go into an overflow menu, so when they do not fit the row scrolls; some tools are left out.
  const hidden = new Set(HIDDEN_ITEMS.map((suffix) => prefix + suffix));
  const tabs = [...ribbon.tabs, ...(ribbon.contextualTabs ?? []).flatMap((contextual) => contextual.tabs)];
  for (const tab of tabs) {
    for (const group of tab.groups) {
      for (const collection of group.collections) {
        for (const item of collection.items) {
          const options = item.displayOptions ?? SIMPLIFIED | CLASSIC | OVERFLOW;
          // Overflow-only items (none today) stay where they are.
          if (options !== OVERFLOW) {
            item.setProperties({ displayOptions: options & (SIMPLIFIED | CLASSIC) || SIMPLIFIED | CLASSIC }, true);
          }
          if (hidden.has(item.id)) {
            item.setProperties({ cssClass: [item.cssClass, HIDDEN_CLASS].filter(Boolean).join(' ') }, true);
          }
        }
      }
    }
  }
  // Switching layouts places the open tab's items again, with these settings.
  ribbon.setProperties({ activeLayout: 'Classic' });
  ribbon.setProperties({ activeLayout: 'Simplified' });
  // It moves items already drawn rather than drawing them again: those to leave out are marked here.
  for (const id of hidden) document.getElementById(id)?.closest('.e-ribbon-item')?.classList.add(HIDDEN_CLASS);
}
