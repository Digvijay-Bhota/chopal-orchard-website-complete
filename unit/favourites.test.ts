import { test } from "node:test";
import assert from "node:assert/strict";
import { createFavourites, FAVOURITES_KEY, MAX_FAVOURITES, parseFavourites, toggled } from "../lib/favourites";

/** A stand-in for localStorage, which can be told to refuse. */
function fakeStorage(start: string | null = null) {
  const state = { text: start, blocked: false, full: false };
  const storage = () => {
    // A browser that blocks storage throws as soon as it is asked for.
    if (state.blocked) throw new Error("blocked");
    return {
      getItem: (key: string) => (key === FAVOURITES_KEY ? state.text : null),
      setItem: (_key: string, value: string) => {
        if (state.full) throw new Error("full");
        state.text = value;
      },
    };
  };
  return { state, storage };
}

test("a stored list is read back", () => {
  assert.deepEqual(parseFavourites('["royal-delicious","fuji"]'), ["royal-delicious", "fuji"]);
});

test("missing, corrupted and wrong data give an empty list", () => {
  for (const text of [null, "", "not json", "{", "null", "5", '"fuji"', '{"0":"fuji"}', "true"]) {
    assert.deepEqual(parseFavourites(text), [], String(text));
  }
});

test("wrong types, invalid slugs and duplicates are dropped", () => {
  const text = JSON.stringify(["fuji", 5, null, {}, ["gala"], "Not_A_Slug", "<script>", "", "-a", "fuji", "gala"]);
  assert.deepEqual(parseFavourites(text), ["fuji", "gala"]);
});

test("the list is capped, keeping the newest", () => {
  const many = Array.from({ length: MAX_FAVOURITES + 10 }, (_, i) => `apple-${i}`);
  const read = parseFavourites(JSON.stringify(many));
  assert.equal(read.length, MAX_FAVOURITES);
  assert.equal(read.at(-1), `apple-${MAX_FAVOURITES + 9}`);
  const added = toggled(read, "new-one");
  assert.equal(added.length, MAX_FAVOURITES);
  assert.equal(added.at(-1), "new-one");
});

test("toggling adds, then removes", () => {
  assert.deepEqual(toggled(["fuji"], "gala"), ["fuji", "gala"]);
  assert.deepEqual(toggled(["fuji", "gala"], "fuji"), ["gala"]);
});

test("changes are saved, announced and keep the same array until the next one", () => {
  const { state, storage } = fakeStorage();
  const favourites = createFavourites(storage);
  let changes = 0;
  const stop = favourites.subscribe(() => changes++);

  favourites.toggle("fuji");
  assert.equal(state.text, '["fuji"]');
  assert.equal(favourites.read(), favourites.read());
  favourites.toggle("fuji");
  assert.deepEqual(favourites.read(), []);
  assert.equal(changes, 2);

  stop();
  favourites.toggle("fuji");
  assert.equal(changes, 2);
});

test("a change from another tab is picked up", () => {
  const { state, storage } = fakeStorage('["fuji"]');
  const favourites = createFavourites(storage);
  assert.deepEqual(favourites.read(), ["fuji"]);
  state.text = '["gala"]';
  assert.deepEqual(favourites.read(), ["gala"]);
});

test("blocked storage still works until the page is left", () => {
  const { state, storage } = fakeStorage();
  state.blocked = true;
  const favourites = createFavourites(storage);
  assert.deepEqual(favourites.read(), []);
  favourites.toggle("fuji");
  favourites.toggle("gala");
  assert.deepEqual(favourites.read(), ["fuji", "gala"]);
  favourites.toggle("fuji");
  assert.deepEqual(favourites.read(), ["gala"]);
});

test("full storage keeps the new list, and saves again when it can", () => {
  const { state, storage } = fakeStorage('["fuji"]');
  const favourites = createFavourites(storage);
  state.full = true;
  favourites.toggle("gala");
  assert.deepEqual(favourites.read(), ["fuji", "gala"]);
  assert.equal(state.text, '["fuji"]');

  state.full = false;
  favourites.toggle("fuji");
  assert.equal(state.text, '["gala"]');
  assert.deepEqual(favourites.read(), ["gala"]);
});
