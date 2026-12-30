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

  it("should follow the selected collection", async function () {
    await win.ZoteroPane.collectionsView.selectCollection(collection.id);
    await waitForCount("common", "2");
    assert.isUndefined(tagElement("outside"));
  });

  it("should be removed and restored with the plugin", async function () {
    await hooks().onMainWindowUnload(win);
    await waitForCount("common", null);
    await hooks().onMainWindowLoad(win);
    await waitForCount("common", "2");
  });
});
