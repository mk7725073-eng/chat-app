---
name: db-migration
description: Create a Supabase schema change with RLS. Use for any table, column, policy or function change.
---

1. Create `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`.
2. Include constraints, indexes, `enable row level security` and policies.
3. Show the SQL to the user and get approval before applying it to the remote project.
4. After applying, verify with a read query that RLS is enabled.
