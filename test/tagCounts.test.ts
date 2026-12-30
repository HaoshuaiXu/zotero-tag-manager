import { assert } from "chai";
import { config } from "../package.json";

describe("tag counts", function () {
  this.timeout(20000);

  let win: any;
  const hooks = () => (Zotero as any)[config.addonInstance].hooks;
  const items: any[] = [];
  let collection: any;

  const tagElement = (name: string): HTMLElement | undefined =>
    [...win.document.querySelectorAll(".tag-selector-item")].find(
      (el: any) => el.textContent === name,
    ) as HTMLElement | undefined;
  const shownCount = (name: string) =>
    tagElement(name)?.getAttribute("data-ztm-count") ?? null;

  async function waitForCount(name: string, expected: string | null) {
    for (let i = 0; i < 100; i++) {
      if (tagElement(name) && shownCount(name) === expected) return;
      await Zotero.Promise.delay(50);
    }
    assert.fail(
      `"${name}": expected ${expected}, got ${tagElement(name) ? shownCount(name) : "no tag"}`,
    );
  }

  async function addItem(tags: string[], collections: number[] = []) {
    const item = new Zotero.Item("book") as any;
    item.setCollections(collections);
    for (const tag of tags) item.addTag(tag);
    await item.saveTx();
    items.push(item);
    return item;
  }

  const sortMenuItem = () =>
    win.document.getElementById("zotero-tag-manager-sort-by-count");
  const showMenuItem = () =>
    win.document.getElementById("zotero-tag-manager-show-counts");
  // The tags of this test in the order in which they are shown
  const shownOrder = () =>
    [...win.document.querySelectorAll(".tag-selector-item")]
      .map((el: any) => ({
        name: el.textContent,
        rect: el.getBoundingClientRect(),
      }))
      .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left)
      .map(({ name }) => name)
      .filter((name) =>
        ["first", "common", "on note", "outside"].includes(name),
      )
      .join();

  async function waitForOrder(...names: string[]) {
    for (let i = 0; i < 100 && shownOrder() !== names.join(); i++) {
      await Zotero.Promise.delay(50);
    }
    assert.equal(shownOrder(), names.join());
  }

  before(async function () {
    win = Zotero.getMainWindow();
    collection = new Zotero.Collection({ name: "Tag counts" } as any);
    await collection.saveTx();
    const inCollection = [collection.id];
    const first = await addItem(["common", "first"], inCollection);
    await addItem(["common"], inCollection);
    await addItem(["common", "outside"]);
    // Tags on a child item count once for the parent item
    const note = new Zotero.Item("note") as any;
    note.parentID = first.id;
    note.addTag("common");
    note.addTag("on note");
    await note.saveTx();
    await win.ZoteroPane.collectionsView.selectLibrary(
      Zotero.Libraries.userLibraryID,
    );
  });

  after(async function () {
    Zotero.Prefs.clear(`${config.prefsPrefix}.showCounts`, true);
    Zotero.Prefs.clear(`${config.prefsPrefix}.sortByCount`, true);
    await Zotero.Tags.setColor(Zotero.Libraries.userLibraryID, "first", false);
    await Zotero.Items.erase(items.map((item) => item.id));
    await collection.eraseTx();
  });

  it("should count top-level items in the library", async function () {
    await waitForCount("common", "3");
    await waitForCount("first", "1");
    await waitForCount("on note", "1");
  });

  it("should keep the tag name as the only text", function () {
    assert.equal(tagElement("common")!.textContent, "common");
  });

  it("should not let tags overlap", function () {
    const rects = [...win.document.querySelectorAll(".tag-selector-item")].map(
      (el: any) => el.getBoundingClientRect(),
    );
    assert.isAbove(rects.length, 1);
    for (let i = 1; i < rects.length; i++) {
      if (rects[i].top !== rects[i - 1].top) continue;
      assert.isAtLeast(rects[i].left, rects[i - 1].right);
    }
  });

  it("should update when tags are added and removed", async function () {
    const item = await addItem(["common"]);
    await waitForCount("common", "4");
    item.removeTag("common");
    await item.saveTx();
    await waitForCount("common", "3");
  });

  it("should sort by count when chosen in the menu", async function () {
    await waitForOrder("common", "first", "on note", "outside");
    assert.isFalse(sortMenuItem().hasAttribute("checked"));
    const items = [await addItem(["outside"]), await addItem(["outside"])];
    items.push(await addItem(["outside"]), await addItem(["on note"]));
    await waitForCount("outside", "4");
    await waitForCount("on note", "2");
    await waitForOrder("common", "first", "on note", "outside");

    sortMenuItem().doCommand();
    await waitForOrder("outside", "common", "on note", "first");
    assert.isTrue(sortMenuItem().hasAttribute("checked"));

    // The order follows the counts; equal counts are in alphabetical order
    await Zotero.Items.erase(items.map((item) => item.id));
    await waitForOrder("common", "first", "on note", "outside");
  });

  it("should keep colored tags first when sorting by count", async function () {
    const libraryID = Zotero.Libraries.userLibraryID;
    await Zotero.Tags.setColor(libraryID, "first", "#FF6666", 0);
    await waitForOrder("first", "common", "on note", "outside");
    await Zotero.Tags.setColor(libraryID, "first", false);
    await waitForOrder("common", "first", "on note", "outside");
  });

  it("should return to alphabetical order", async function () {
    const item = await addItem(["outside"]);
    await waitForOrder("common", "outside", "first", "on note");
    sortMenuItem().doCommand();
    await waitForOrder("common", "first", "on note", "outside");
    assert.isFalse(sortMenuItem().hasAttribute("checked"));
    await item.eraseTx();
    await waitForCount("outside", "1");
  });

  it("should hide and show the counts when chosen in the menu", async function () {
    const width = () => tagElement("common")!.getBoundingClientRect().width;
    const widthWithCount = width();
    assert.isTrue(showMenuItem().hasAttribute("checked"));

    showMenuItem().doCommand();
    await waitForCount("common", null);
    await waitForCount("first", null);
    assert.isFalse(showMenuItem().hasAttribute("checked"));
    // No empty space remains where the number was
    assert.isBelow(width(), widthWithCount);

    // Sorting by count works without the numbers
    const item = await addItem(["outside"]);
    sortMenuItem().doCommand();
    await waitForOrder("common", "outside", "first", "on note");
    assert.isNull(shownCount("common"));
    sortMenuItem().doCommand();
    await waitForOrder("common", "first", "on note", "outside");

    // The counts are up to date when they are shown again
    showMenuItem().doCommand();
    await waitForCount("common", "3");
    await waitForCount("outside", "2");
    assert.isTrue(showMenuItem().hasAttribute("checked"));
    assert.equal(width(), widthWithCount);
    await item.eraseTx();
    await waitForCount("outside", "1");
  });

  it("should follow the selected collection", async function () {
    await win.ZoteroPane.collectionsView.selectCollection(collection.id);
    await waitForCount("common", "2");
    assert.isUndefined(tagElement("outside"));
  });

  it("should be removed and restored with the plugin", async function () {
    await hooks().onMainWindowUnload(win);
    await waitForCount("common", null);
    assert.isNull(showMenuItem());
    assert.isNull(sortMenuItem());
    await hooks().onMainWindowLoad(win);
    await waitForCount("common", "2");
    assert.isNotNull(showMenuItem());
    assert.isNotNull(sortMenuItem());
  });
});
