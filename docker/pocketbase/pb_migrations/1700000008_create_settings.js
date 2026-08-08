// Trendy — settings collection (PRD §3.2). Key/value JSON; keys documented in
// §3.2. Records seeded in 1700000011_seed_settings.js.

migrate(
  (app) => {
    const collection = new Collection({
      type: "base",
      name: "settings",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          autogeneratePattern: "",
          hidden: false,
          max: 200,
          min: 1,
          name: "key",
          pattern: "",
          presentable: false,
          primaryKey: false,
          required: true,
          system: false,
          type: "text",
        },
        {
          hidden: false,
          maxSize: 0,
          name: "value",
          presentable: false,
          required: false,
          system: false,
          type: "json",
        },
        {
          hidden: false,
          name: "created",
          onCreate: true,
          onUpdate: false,
          presentable: false,
          system: false,
          type: "autodate",
        },
        {
          hidden: false,
          name: "updated",
          onCreate: true,
          onUpdate: true,
          presentable: false,
          system: false,
          type: "autodate",
        },
      ],
      indexes: ["CREATE UNIQUE INDEX idx_settings_key ON settings (key)"],
    });

    return app.save(collection);
  },
  (app) => app.deleteCollection("settings"),
);
