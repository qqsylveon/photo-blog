# OSS media integration

The user approved the existing administration upload flow on 2026-11-21 and requested a 40 MB per-photo limit. This records that approved approach and implementation decisions; it supersedes the earlier direct-upload/Caddy deployment proposal for media.

## Outcome and constraints

- Keep the website uploader, deduplication, EXIF whitelist, retry, sorting and publish controls.
- Accept JPEG, PNG and WebP up to **40 × 1024 × 1024 bytes**, inclusive. Retain the existing 50,000,000-pixel and static-image limits. Avatar uploads retain their separate 5 MB limit.
- Sharp runs on ECS, generates widths 640/1280/1920 without enlargement, WebP quality 83, and removes embedded metadata from derivatives. Preserve original bytes exactly.
- Private bucket: `qqsylveon-photo-blog-private`; display bucket: `qqsylveon-photo-blog`; Hangzhou; CDN `https://img.qqsylveon.love`; ECS role `PhotoBlogEcsRole`.
- Both buckets remain private. Only the display bucket is a CDN origin. Backend operations use Hangzhou's internal HTTPS endpoint on ECS and OSS V4 signing with automatically refreshed ECS-role credentials; no long-lived keys.
- Default remains local storage for development. OSS configuration is validated before accepting cloud writes. Existing local assets remain readable and retryable during migration.

## Approaches

1. **Approved:** upload through the existing Node backend and Sharp, then save to OSS. This preserves validation, deduplication and existing UI, at the cost of ECS upload/processing work.
2. Browser-to-OSS direct upload: deferred; would require a different completion-validation and processing flow.

## Storage and access

- Upload originals and all derivatives into the private bucket first, using image ID and content hash in the keys. Remove temporary local files only after all cloud objects are saved; failed uploads retain their local original for retry.
- Admin previews and notebook pictures use the existing authenticated `/media/:id/:variant` route. Notebook pictures stay in the private bucket even when public: permission can change at any time, and all notebook responses remain `private, no-store`. No original retrieval route is added.
- Publishing a gallery photograph copies only its three derivatives into a fresh publication namespace in the display bucket. Public gallery responses contain only CDN display URLs. Drafts never acquire a CDN URL.
- Store cloud metadata in existing JSON payloads; preserve admin-relative image URLs and public field whitelisting. Publishing batches prepare all objects before committing visibility and publication IDs in one SQLite transaction. Failures leave visibility unchanged and queue any abandoned public objects for deletion.
- Revoking a gallery photograph clears its CDN projection immediately and queues old publication objects for durable deletion. Drain the queue immediately and periodically; retries are idempotent. Republish uses a fresh namespace so old links are not revived.
- Previously public images can remain in browser/CDN caches until expiry after origin cleanup; configure the gallery path to 60 seconds and respect origin cache headers. Persistent deletion failure can leave old direct CDN links usable until recovery. This limitation must be documented rather than claiming immediate global cache revocation. Notebook private access does not depend on cache purges.
- Serialize media mutations within the single Node process. Deployment and migration use one app process; migration runs with the app stopped.

## Migration and operations

- Provide a dry-run-first migration tool over SQLite photo and notebook-asset records. Never fetch remote fixture URLs or upload unrelated local files.
- Before apply, create a consistent SQLite backup. Upload and verify originals/derivatives before updating each record; preserve IDs, content, views, categories, topics and publish times. Leave local media intact for rollback; repeat runs skip completed records.
- Report skipped/missing and failed records explicitly. Do not silently mark missing files migrated. External seed/fixture images remain unchanged.
- Reverse migration backs up current data, restores cloud originals/derivatives locally, verifies deletion of referenced public objects, then removes cloud metadata transactionally; preserve newer content and views rather than restoring a stale database. Keep both private cloud copies and consistent backups.
- Add a role-based OSS read/write/delete smoke test which uses only unique temporary keys and no user data.
- Document actual environment variables, Nginx body limit/timeouts, CDN cache requirements, role policy, migration, rollback, and acceptance on ECS. Do not change cloud resources or deploy remotely without an available authorized connection.

## Verification

Use fake object storage only at the network boundary. Test original-byte identity, WebP output, 30+ MB input, exact 40 MB boundary, oversize/invalid/animated/pixel-limit rejection, cloud failure/local retry, no draft/notebook CDN leakage, publication rollback, withdrawal cleanup persistence, local/cloud route permissions, and migration dry-run/resume/backup failure. Run the full existing suite, typecheck and production build, then a fresh review. Live ECS/OSS validation remains a separate acceptance step when the server connection is available.
