# Database

- Every schema change is a SQL file in `supabase/migrations/`.
- Enable RLS on every table and write its policies in the same migration.
- Only the publishable key may reach the browser. Never expose a secret or service_role key.
- The `supabase-at-chat` MCP server is read-only.
