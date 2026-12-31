# Forms and validation

- Forms use react-hook-form with `zodResolver`.
- Each schema lives in the feature's `schemas/`; derive types with `z.infer`.
- Show errors under their field and disable submit while pending.
- Client validation is for usability. The database enforces the same limits with constraints and RLS.
- BoardUI fields are React Aria components: connect them with react-hook-form `Controller`, not `register`.
