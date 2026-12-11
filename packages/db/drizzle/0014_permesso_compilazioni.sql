INSERT INTO "permissions" ("key", "label") VALUES
  ('submissions.read', 'Leggere le compilazioni dei moduli')
ON CONFLICT ("key") DO NOTHING;--> statement-breakpoint
INSERT INTO "role_permissions" ("role_id", "permission_key")
SELECT r."id", 'submissions.read' FROM "roles" r
WHERE r."key" = 'amministrazione'
ON CONFLICT DO NOTHING;
