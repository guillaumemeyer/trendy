// Trendy — seed event_types (PRD §3.2). Idempotent: skips existing names.

migrate((app) => {
  const names = ["holiday", "cultural", "sports", "TV/film", "tech", "seasonal", "food", "music"];
  const collection = app.findCollectionByNameOrId("event_types");

  for (const name of names) {
    let existing = null;
    try {
      existing = app.findFirstRecordByFilter("event_types", "name = {:name}", { name });
    } catch (_) {
      /* not found — create */
    }
    if (!existing) {
      const record = new Record(collection, { name });
      app.save(record);
    }
  }
});
