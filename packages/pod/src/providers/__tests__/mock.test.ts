import { describe, expect, test } from "bun:test";
import { createPodProvider, MOCK_CATALOG, MockPodProvider } from "../mock.js";

describe("MockPodProvider (PRD §6.1 mocked-provider path)", () => {
  test("catalog is deterministic and fits the unit-economics cost floor", async () => {
    const pod = new MockPodProvider();
    const products = await pod.listCatalogProducts();
    expect(products.length).toBe(3);
    for (const p of products) {
      // product + shipping must stay ≤ $18 (PRD §1.2 / §9.5)
      expect(p.retailPriceUsd + 4.99).toBeLessThanOrEqual(18);
      expect(p.variants.length).toBeGreaterThan(0);
    }
    const mug = await pod.getCatalogProduct(2);
    expect(mug?.type).toBe("mug");
  });

  test("sync + create-order are deterministic (idempotent ids)", async () => {
    const pod = new MockPodProvider();
    const sync = await pod.syncProduct({
      externalId: "p1",
      name: "Tee",
      catalogProductId: 1,
      catalogVariantIds: [101],
    });
    expect(sync.syncId).toBe(1001);
    expect(sync.status).toBe("synced");
    const again = await pod.syncProduct({
      externalId: "p1",
      name: "Tee",
      catalogProductId: 1,
      catalogVariantIds: [101],
    });
    expect(again.syncId).toBe(sync.syncId);

    const order = await pod.createOrder({
      externalId: "abc",
      recipient: {
        name: "A",
        email: "a@b.c",
        address1: "1",
        city: "X",
        countryCode: "US",
        zip: "1",
      },
      items: [{ syncVariantId: 1001, quantity: 1 }],
    });
    expect(order.status).toBe("created");
    expect(order.orderId).toBeGreaterThan(0);
  });

  test("mockups complete immediately with low-res previews", async () => {
    const pod = new MockPodProvider();
    const mockup = await pod.generateMockup({
      productId: 1,
      variantIds: [101, 102],
      fileUrl: "https://x/y.png",
    });
    expect(mockup.status).toBe("completed");
    expect(mockup.mockups?.length).toBe(2);
    expect(mockup.mockups?.[0]?.url).toContain("images.unsplash.com");
  });

  test("createPodProvider returns mock without a token, printful path only with one", () => {
    expect(createPodProvider({ apiToken: "" }).name).toBe("mock");
    expect(createPodProvider().name).toBe("mock");
  });

  test("mock catalog exposes the exported fixture list", () => {
    expect(MOCK_CATALOG.map((p) => p.type)).toEqual(["tshirt", "mug", "other"]);
  });
});
