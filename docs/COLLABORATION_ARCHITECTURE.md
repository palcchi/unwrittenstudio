# Cloud collaboration plan

## Current product contract

The deployed application is **local-first** and does **not** claim live multi-user collaboration. The editor's Share dialog supports downloading JSON, copying a snapshot payload and native file sharing where available. Imported copies are independent projects. A GitHub Pages URL is the application URL, **not** a private project sharing link.

## Minimum production architecture (not yet provisioned)

A cloud service such as Supabase can provide:
1. **Authentication** through verified user identities, not anonymous unrestricted write access.
2. **Document storage** for Design layers, Motion compositions, revisions and attachments.
3. **Memberships** with owner, editor and viewer roles enforced server-side by row-level security.
4. **Invitations** created by a trusted backend: verified email address, expiring token hash, one-time acceptance.
5. **Realtime updates** using versioned patches and presence. Saving a whole document without conflict checking is unsafe when multiple people edit.
6. **Conflict resolution** (ideally CRDT or OT) and offline queue before enabling true simultaneous editing; Realtime notifications alone do not make concurrent writes safe.
7. **Project-level assets** in private object storage with signed access rules and quotas; never expose all users' embedded PNGs in a public bucket.
8. **Revision history** and recoverable snapshots, explicit delete permissions, audit logging and rate limits.

A first-pass SQL schema and policies are available in `backend/supabase/001_schema.sql`. It is not deployed and no Supabase credentials are included.

## Recommended release gates

- Provision an owned Supabase project; configure app public URL and OAuth redirect allowlist.
- Apply migration in the project's SQL console, then test RLS with two separate user identities.
- Add sign-in/out, project upload/download and membership admin UI.
- Require viewer cannot write, editor cannot invite/delete unless separately granted.
- Implement version-aware writes and conflict resolution before a simultaneous-edit feature is advertised.
- Test cross-browser presence, reconnect, inaccessible project responses and private asset access.
- Migrate existing local work only on explicit user opt-in, with backup and reconciliation.

**Do not attach a public anonymous database key to bypass authorization.** Public API keys are normal for Supabase clients only if authenticated row-level policies secure every user data table.
