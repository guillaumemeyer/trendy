// Trendy — event_types collection (PRD §3.2).
// Seed of event type categories; referenced by external_events.type.

migrate(
  (app) => {
    const collection = new Collection({
      type: "base",
      name: "event_types",
      listRule: "",
      viewRule: "",
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          autogeneratePattern: "",
          hidden: false,
          max: 200,
          min: 1,
          name: "name",
          pattern: "",
          presentable: false,
          primaryKey: false,
          required: true,
          system: false,
          type: "text",
        },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_event_types_name ON event_types (name)"],
    });

    return app.save(collection);
  },
  (app) => app.deleteCollection("event_types"),
);
