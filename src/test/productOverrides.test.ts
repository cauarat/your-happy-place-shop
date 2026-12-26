import { describe, expect, it } from "vitest";
import { applyOverrides } from "@/lib/store";
import type { Product } from "@/data/products";

const p = (id: string, extra: Partial<Product> = {}) =>
  ({ id, name: `Piece ${id}`, designer: "Brand", category: "Shirt", price: 0, image: `${id}.jpg`, ...extra }) as Product;

describe("applyOverrides", () => {
  it("leaves the catalogue alone when the server has no edits", () => {
    const list = [p("1"), p("2")];
    expect(applyOverrides(list, [])).toBe(list);
  });

  it("applies an edited price over the shipped product", () => {
    const out = applyOverrides([p("1"), p("2")], [{ id: "2", data: p("2", { price: 450 }), deleted: false }]);
    expect(out.map((x) => [x.id, x.price])).toEqual([["1", 0], ["2", 450]]);
  });

  it("removes products the admin deleted", () => {
    const out = applyOverrides([p("1"), p("2")], [{ id: "1", data: null, deleted: true }]);
    expect(out.map((x) => x.id)).toEqual(["2"]);
  });

  it("adds products created in the admin on top", () => {
    const out = applyOverrides([p("1")], [{ id: "9", data: p("9", { price: 99 }), deleted: false }]);
    expect(out.map((x) => x.id)).toEqual(["9", "1"]);
  });

  it("never lets an override change which product it belongs to", () => {
    const out = applyOverrides([p("1")], [{ id: "1", data: p("other", { price: 5 }), deleted: false }]);
    expect(out[0].id).toBe("1");
    expect(out[0].price).toBe(5);
  });
});
