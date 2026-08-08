// Trendy — extend the built-in `users` auth collection with `role`
// (PRD §3.2 `dashboard_user`). Super-user gate enforced in apps/pb_hooks.

migrate(
  (app) => {
    const collection = app.findCollectionByNameOrId("users");
    collection.fields.add(
      new SelectField({
        hidden: false,
        maxSelect: 1,
        name: "role",
        presentable: false,
        required: false,
        system: false,
        values: ["super_user"],
      }),
    );
    return app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId("users");
    collection.fields.remove("role");
    return app.save(collection);
  },
);
