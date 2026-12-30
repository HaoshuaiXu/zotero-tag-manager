import { getString } from "../utils/locale";
import { getPref, setPref } from "../utils/prefs";
import { config } from "../../package.json";

/**
 * Show how many items use each tag in the tag selector, and optionally sort the
 * tags by that number. Both are options in the menu next to the tag search box
 * and work independently of each other.
 *
 * Zotero's tag selector is a React component without an extension point, so
 * its container class is patched in every main window. All library views of a
 * window (one per tab) share that class.
 *
 * The count is the number of top-level items in the current view that have the
 * tag, either themselves or through a note, attachment or annotation. It uses
 * the same search results as the selector, so it follows the selected
 * collections, the quick search and the selected tags.
 *
 * The number is drawn with a CSS pseudo-element: Zotero reads the tag name from
 * the element's textContent (drag and drop, keyboard focus), so it must not
 * contain anything else.
 *
 * Only the rendered list is sorted by count. The selector's own state has to
 * stay in alphabetical order, because Zotero inserts new tags into it by name.
 */

const COUNT_ATTRIBUTE = "data-ztm-count";
const STYLE_ID = "zotero-tag-manager-tag-counts";
const SHOW_MENU_ITEM_ID = "zotero-tag-manager-show-counts";
const SORT_MENU_ITEM_ID = "zotero-tag-manager-sort-by-count";
const COUNT_MARGIN = 4;
const REFRESH_DELAY = 100;

const CSS = `
.tag-selector-item[${COUNT_ATTRIBUTE}] {
  display: flex;
  align-items: center;
}
.tag-selector-item[${COUNT_ATTRIBUTE}]::before {
  flex: none;
}
.tag-selector-item[${COUNT_ATTRIBUTE}] > span {
  overflow: hidden;
  text-overflow: ellipsis;
}
.tag-selector-item[${COUNT_ATTRIBUTE}]::after {
  content: attr(${COUNT_ATTRIBUTE});
  flex: none;
  margin-inline-start: ${COUNT_MARGIN}px;
  font-weight: normal;
  opacity: 0.6;
}
`;

interface TagEntry {
  name: string;
  width: number;
  color?: string;
  ztmCount?: number;
}

interface TagList {
  props: { tags: TagEntry[] };
  renderTag: (cell: { index: number }) => any;
  scrollToTop: () => void;
}

interface TagSelector {
  collectionTreeRows?: any[];
  tagListRef: { current: TagList | null };
  state: { fontSize: string; fontFamily: string };
  _uninitialized?: boolean;
  getTagsAndScope: () => Promise<object>;
  getTextWidth: (text: string, font: string) => number;
  notify: (event: string, type: string, ...args: any[]) => Promise<void>;
  render: () => any;
  setState: (state: object) => void;
  forceUpdate: () => void;
}

const cleanups = new Map<Window, () => void>();

export function registerTagCounts(win: _ZoteroTypes.MainWindow): void {
  if (cleanups.has(win)) return;

  const { TagSelectorContainer, require: winRequire } = win as any;
  const React = winRequire("react");
  const proto: TagSelector = TagSelectorContainer.prototype;
  const { getTagsAndScope, notify, render } = proto;

  let active = true;
  const counts = new WeakMap<TagSelector, Map<string, number>>();
  const requests = new WeakMap<TagSelector, number>();
  const timers = new Map<TagSelector, number>();
  const originalRenderTag = new WeakMap<TagList, TagList["renderTag"]>();

  async function updateCounts(selector: TagSelector): Promise<void> {
    const request = (requests.get(selector) ?? 0) + 1;
    requests.set(selector, request);
    try {
      const result = await getTagCounts(selector.collectionTreeRows ?? []);
      // Ignore the result if the view changed again in the meantime
      if (requests.get(selector) === request) counts.set(selector, result);
    } catch (e) {
      // Zotero shows no tags if the search of the view fails, so there is
      // nothing to count. Never break the tag selector because of the counts.
      Zotero.logError(e as Error);
      if (requests.get(selector) === request) counts.delete(selector);
    }
  }

  function scheduleRefresh(selector: TagSelector): void {
    win.clearTimeout(timers.get(selector));
    timers.set(
      selector,
      win.setTimeout(async () => {
        timers.delete(selector);
        await updateCounts(selector);
        if (active && !selector._uninitialized) selector.forceUpdate();
      }, REFRESH_DELAY),
    );
  }

  function patchTagList(list: TagList): void {
    if (originalRenderTag.has(list)) return;
    const renderTag = list.renderTag;
    originalRenderTag.set(list, renderTag);
    list.renderTag = (cell) => {
      const element = renderTag(cell);
      const count = list.props.tags[cell.index]?.ztmCount;
      return count === undefined || !getPref("showCounts")
        ? element
        : React.cloneElement(element, { [COUNT_ATTRIBUTE]: count });
    };
  }

  proto.getTagsAndScope = async function () {
    const result = await getTagsAndScope.call(this);
    if (active) await updateCounts(this);
    return result;
  };

  proto.notify = async function (event, type, ...args) {
    await notify.call(this, event, type, ...args);
    // Zotero handles tag changes without calling getTagsAndScope(), and ignores
    // items that are deleted permanently (e.g. by a sync)
    const changesCounts =
      (type === "item-tag" && ["add", "remove"].includes(event)) ||
      (type === "item" && event === "delete");
    if (active && changesCounts) {
      scheduleRefresh(this);
    }
  };

  proto.render = function () {
    const element = render.call(this);
    const tagCounts = counts.get(this);
    const list = this.tagListRef.current;
    if (!active || !tagCounts || !list) return element;

    patchTagList(list);
    const font = `${this.state.fontSize} ${this.state.fontFamily}`;
    // The tag objects are created anew for every render
    const tags: TagEntry[] = element.props.tags;
    const showCounts = getPref("showCounts");
    for (const tag of tags) {
      tag.ztmCount = tagCounts.get(tag.name) ?? 0;
      if (!showCounts) continue;
      tag.width +=
        COUNT_MARGIN + Math.ceil(this.getTextWidth(`${tag.ztmCount}`, font));
    }
    if (getPref("sortByCount")) sortByCount(tags);
    return element;
  };

  const style = win.document.createElementNS(
    "http://www.w3.org/1999/xhtml",
    "style",
  );
  style.id = STYLE_ID;
  style.textContent = CSS;
  win.document.documentElement!.appendChild(style);

  const removeShowMenuItem = addMenuItem(win, {
    id: SHOW_MENU_ITEM_ID,
    label: getString("show-counts"),
    pref: "showCounts",
    after: "display-all-tags",
    onChange: () => {
      for (const selector of getTagSelectors(win)) selector.forceUpdate();
    },
  });
  const removeSortMenuItem = addMenuItem(win, {
    id: SORT_MENU_ITEM_ID,
    label: getString("sort-by-count"),
    pref: "sortByCount",
    after: SHOW_MENU_ITEM_ID,
    onChange: () => {
      for (const selector of getTagSelectors(win)) {
        selector.forceUpdate();
        selector.tagListRef.current?.scrollToTop();
      }
    },
  });

  for (const selector of getTagSelectors(win)) {
    if (!selector.collectionTreeRows) continue;
    updateCounts(selector).then(() => {
      if (active && !selector._uninitialized) selector.forceUpdate();
    });
  }

  cleanups.set(win, () => {
    active = false;
    for (const timer of timers.values()) win.clearTimeout(timer);
    timers.clear();
    Object.assign(proto, { getTagsAndScope, notify, render });
    for (const selector of getTagSelectors(win)) {
      const list = selector.tagListRef.current;
      const renderTag = list && originalRenderTag.get(list);
      if (renderTag) list.renderTag = renderTag;
      selector.forceUpdate();
    }
    style.remove();
    removeShowMenuItem();
    removeSortMenuItem();
  });
}

export function unregisterTagCounts(win: Window): void {
  cleanups.get(win)?.();
  cleanups.delete(win);
}

export function unregisterAllTagCounts(): void {
  for (const win of [...cleanups.keys()]) unregisterTagCounts(win);
}

/**
 * Sort in place, highest count first. The sort is stable, so tags with the same
 * count stay in alphabetical order. Colored tags keep their position at the
 * beginning: it is the number key that assigns them, and Zotero's layout
 * expects them there.
 */
function sortByCount(tags: TagEntry[]): void {
  tags.sort((a, b) =>
    a.color || b.color
      ? Number(!!b.color) - Number(!!a.color)
      : (b.ztmCount ?? 0) - (a.ztmCount ?? 0),
  );
}

/**
 * Add a checkbox for a preference to the menu of the button next to the tag
 * search box, below the given element. `onChange` runs in every window when the
 * preference changes.
 */
function addMenuItem(
  win: _ZoteroTypes.MainWindow,
  {
    id,
    label,
    pref,
    after,
    onChange,
  }: {
    id: string;
    label: string;
    pref: "showCounts" | "sortByCount";
    after: string;
    onChange: () => void;
  },
): () => void {
  const menuItem = (win.document as any).createXULElement("menuitem");
  menuItem.id = id;
  menuItem.setAttribute("type", "checkbox");
  // The preference observer below sets the check mark
  menuItem.setAttribute("autocheck", "false");
  menuItem.setAttribute("label", label);
  menuItem.toggleAttribute("checked", !!getPref(pref));
  menuItem.addEventListener("command", () => {
    setPref(pref, !getPref(pref));
  });
  win.document.getElementById(after)!.after(menuItem);

  // Every window has its own observer, so they all follow the preference
  const observer = Zotero.Prefs.registerObserver(
    `${config.prefsPrefix}.${pref}`,
    () => {
      menuItem.toggleAttribute("checked", !!getPref(pref));
      onChange();
    },
    true,
  );

  return () => {
    Zotero.Prefs.unregisterObserver(observer);
    menuItem.remove();
  };
}

function getTagSelectors(win: Window): TagSelector[] {
  return [...win.document.querySelectorAll("library-view")]
    .map((view: any) => view.tagSelector)
    .filter((selector) => selector && !selector._uninitialized);
}

/**
 * Count the top-level items per tag in the search results of the given
 * collection tree rows. Selects the same items as Zotero.Tags.getAllWithin().
 */
async function getTagCounts(rows: any[]): Promise<Map<string, number>> {
  // Zotero shows no tags for these
  const tagRows = rows.filter(
    (row) => !["share", "bucket", "feeds"].includes(row.type),
  );
  const itemIDs = new Set<number>();
  for (const row of tagRows) {
    for (const id of await row.getSearchResults()) itemIDs.add(id);
  }
  const counts = new Map<string, number>();
  if (!itemIDs.size) return counts;

  // Don't share the cached temporary table of the row: Zotero drops it as soon
  // as the view changes
  const table = await (Zotero.Search as any).idsToTempTable([...itemIDs]);
  try {
    await Zotero.DB.queryAsync(
      `SELECT tagID, COUNT(DISTINCT COALESCE(
         annotationAttachment.parentItemID, annotation.parentItemID,
         attachment.parentItemID, note.parentItemID, itemTags.itemID
       )) AS itemCount
       FROM itemTags
       LEFT JOIN itemAnnotations annotation USING (itemID)
       LEFT JOIN itemAttachments annotationAttachment
         ON annotationAttachment.itemID = annotation.parentItemID
       LEFT JOIN itemAttachments attachment
         ON attachment.itemID = itemTags.itemID
       LEFT JOIN itemNotes note ON note.itemID = itemTags.itemID
       WHERE itemTags.itemID IN (
         SELECT itemID FROM ${table}
         UNION
         SELECT itemID FROM itemAnnotations
         WHERE parentItemID IN (SELECT itemID FROM ${table})
       )
       GROUP BY tagID`,
      [],
      {
        noCache: true,
        onRow: (row: any) => {
          const name = Zotero.Tags.getName(row.getResultByIndex(0));
          if (!name) return;
          const { tag } = Zotero.Tags.cleanData({ tag: name }) as {
            tag: string;
          };
          counts.set(tag, row.getResultByIndex(1));
        },
      } as any,
    );
  } finally {
    await Zotero.DB.queryAsync(`DROP TABLE IF EXISTS ${table}`, [], {
      noCache: true,
    } as any);
  }
  return counts;
}
