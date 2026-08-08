/**
 * minisearch (npm, in-process) per-store indices (PRD §6.5).
 *
 * Indices: products, collections, blog. Built from PocketBase data at build
 * time; refreshed on publish. No search service/container.
 */

import MiniSearch, { type Options, type SearchResult } from "minisearch";

export interface SearchableDoc {
  id: string;
  /** Searchable text — title + keywords + content excerpt. */
  text: string;
  /** Type facet: product | collection | blog. */
  type: string;
  /** Route to the doc, e.g. /my-store/products/slug. */
  url: string;
  title: string;
}

export interface SearchIndexBuild {
  /** JSON-serializable index for storage in `stores.search.minisearch_index`. */
  serialized: string;
  count: number;
}

export type SearchHit = SearchResult & { type?: string; url?: string; title?: string };

const DEFAULT_OPTIONS: Options<SearchableDoc> = {
  fields: ["text", "title"],
  storeFields: ["type", "url", "title"],
  searchOptions: { prefix: true, fuzzy: 0.2 },
};

export class StoreSearchIndex {
  private readonly engine: MiniSearch<SearchableDoc>;

  constructor(docs: SearchableDoc[] = [], options: Partial<Options<SearchableDoc>> = {}) {
    this.engine = new MiniSearch<SearchableDoc>({ ...DEFAULT_OPTIONS, ...options });
    if (docs.length > 0) {
      this.engine.addAll(docs);
    }
  }

  /** Build from raw PocketBase documents (products, collections, blog posts). */
  static fromDocs(docs: SearchableDoc[]): StoreSearchIndex {
    return new StoreSearchIndex(docs);
  }

  /** Serialize the index for persistence in `stores.search.minisearch_index`. */
  build(): SearchIndexBuild {
    return { serialized: JSON.stringify(this.engine), count: this.engine.documentCount };
  }

  /** Restore from a previously serialized index. */
  static restore(serialized: string): StoreSearchIndex {
    const engine = MiniSearch.loadJSON(serialized, {
      fields: ["text", "title"],
      storeFields: ["type", "url", "title"],
    });
    const index = new StoreSearchIndex();
    // Copy the loaded engine over the default one.
    (index as unknown as { engine: MiniSearch<SearchableDoc> }).engine = engine;
    return index;
  }

  search(query: string, limit = 12): SearchHit[] {
    if (!query.trim()) return [];
    return this.engine.search(query).slice(0, limit) as SearchHit[];
  }

  get documentCount(): number {
    return this.engine.documentCount;
  }
}

/** Map a store's products/blog posts into searchable docs. */
export function buildStoreDocs(input: {
  storeSlug: string;
  products: Array<{ id: string; name: string; pdp?: { description?: string } }>;
  blogPosts: Array<{ id: string; title: string; content?: string }>;
  collections?: Array<{ id: string; name: string }>;
}): SearchableDoc[] {
  const docs: SearchableDoc[] = [];
  for (const p of input.products) {
    docs.push({
      id: `product-${p.id}`,
      text: `${p.name} ${p.pdp?.description ?? ""}`,
      type: "product",
      url: `/${input.storeSlug}/products/${p.id}`,
      title: p.name,
    });
  }
  for (const b of input.blogPosts) {
    docs.push({
      id: `blog-${b.id}`,
      text: `${b.title} ${b.content ?? ""}`,
      type: "blog",
      url: `/${input.storeSlug}/blog/${b.id}`,
      title: b.title,
    });
  }
  for (const c of input.collections ?? []) {
    docs.push({
      id: `collection-${c.id}`,
      text: c.name,
      type: "collection",
      url: `/${input.storeSlug}/collections/${c.id}`,
      title: c.name,
    });
  }
  return docs;
}
