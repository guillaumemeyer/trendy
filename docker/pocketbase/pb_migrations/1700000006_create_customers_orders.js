// Trendy — customers + orders collections (PRD §3.2).
// customers.email unique; orders.stripe_checkout_session_id unique.
// Orders writable only via service token (webhook) — pb_hooks enforces.

migrate(
  (app) => {
    const stores = app.findCollectionByNameOrId("stores");

    const customers = new Collection({
      type: "base",
      name: "customers",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          autogeneratePattern: "",
          hidden: false,
          max: 300,
          min: 0,
          name: "name",
          pattern: "",
          presentable: false,
          primaryKey: false,
          required: false,
          system: false,
          type: "text",
        },
        {
          autogeneratePattern: "",
          hidden: false,
          max: 300,
          min: 1,
          name: "email",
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
          name: "addresses",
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
      indexes: ["CREATE UNIQUE INDEX idx_customers_email ON customers (email)"],
    });

    const orders = new Collection({
      type: "base",
      name: "orders",
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        {
          cascadeDelete: false,
          collectionId: stores.id,
          hidden: false,
          maxSelect: 1,
          minSelect: 0,
          name: "store",
          presentable: false,
          required: true,
          system: false,
          type: "relation",
        },
        {
          autogeneratePattern: "",
          hidden: false,
          max: 500,
          min: 1,
          name: "stripe_checkout_session_id",
          pattern: "",
          presentable: false,
          primaryKey: false,
          required: true,
          system: false,
          type: "text",
        },
        {
          cascadeDelete: false,
          collectionId: customers.id,
          hidden: false,
          maxSelect: 1,
          minSelect: 0,
          name: "customer",
          presentable: false,
          required: true,
          system: false,
          type: "relation",
        },
        {
          hidden: false,
          maxSize: 0,
          name: "items",
          presentable: false,
          required: false,
          system: false,
          type: "json",
        },
        {
          hidden: false,
          maxSize: 0,
          name: "amounts",
          presentable: false,
          required: false,
          system: false,
          type: "json",
        },
        {
          hidden: false,
          maxSelect: 1,
          name: "status",
          presentable: false,
          required: true,
          system: false,
          type: "select",
          values: ["created", "submitted", "fulfilled", "failed", "refunded"],
        },
        {
          hidden: false,
          maxSize: 0,
          name: "printful",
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
      indexes: [
        "CREATE UNIQUE INDEX idx_orders_stripe_session ON orders (stripe_checkout_session_id)",
      ],
    });

    // customers must exist before orders can reference it (sync saves).
    app.save(customers);
    app.save(orders);
  },
  (app) => {
    app.deleteCollection("orders");
    app.deleteCollection("customers");
  },
);
