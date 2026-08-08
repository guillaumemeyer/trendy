// Trendy — seed the back-office dashboard user (PRD §1.5, §3.2).
// PocketBase built-in `users` collection extended with role = super_user
// (1700000009_extend_users.js). Idempotent on email; credentials come from
// env (PB_DASHBOARD_EMAIL/PB_DASHBOARD_PASSWORD, falling back to the
// PB_ADMIN_* bootstrap).

migrate((app) => {
  const email = (
    process.env.PB_DASHBOARD_EMAIL ||
    process.env.PB_ADMIN_EMAIL ||
    "admin@trendy.example.com"
  ).toLowerCase();
  const password =
    process.env.PB_DASHBOARD_PASSWORD ||
    process.env.PB_ADMIN_PASSWORD ||
    "change-me-admin-password";

  const collection = app.findCollectionByNameOrId("users");

  let existing = null;
  try {
    existing = app.findFirstRecordByFilter("users", "email = {:email}", { email });
  } catch (_) {
    /* not found — create */
  }
  if (existing) return;

  const record = new Record(collection, {
    email,
    password,
    passwordConfirm: password,
    verified: true,
    role: "super_user",
  });
  app.save(record);
});
