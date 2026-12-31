# NOTIF-1 task-comment source

NOTIF.md requires task comment notifications. Source inspection found an existing taskComment event type and translations but no comment storage or task UI. Tasks remain admin-managed. D86 keeps agents on the read-only My Day task view.

Migration00132 adds task_comments with workspace/task composite ownership, author/time provenance, a bounded plain-text body and admin-only session reads. Authenticated callers cannot insert, update or delete directly. add_task_comment authenticates the active workspace admin, locks the existing task, derives workspace and author and uses the supplied stable UUID for response-loss/concurrent retry protection. An altered retry is rejected. Original comments stay immutable through application roles. Existing task deletion cascades its comments. No historical creator or comment was invented.

The task edit sheet now loads bounded, cursor-paginated comments with author display names and timestamps, and offers a separate labeled form. User text is rendered through React text nodes. The form preserves its text and request identity after a failed or uncertain call. A new task records its authenticated creator; existing rows are not backfilled. AutoTextarea accepts optional native required/maxLength props; existing callers retain their behavior.

The comment trigger creates one typed generic event per distinct current task owner and recorded creator. It includes only kind and taskId. Comment text, author text, financial values and customer data are absent. Agent recipients keep My Day links; no new task-management permission is granted.

## Evidence

- Four actual local PostgreSQL tests passed: concurrent replay persists one comment and one event per recipient, changed retry rejection, immutable application grants, admin/agent/anonymous/service RPC boundaries, cross-workspace parent rejection, bounded/control-character validation with transaction rollback and no emitted event on failure.
- Six action tests passed: authorization before database access, strict input identity, invalid cursor rejection, parent visibility before comments, workspace scoping/projection/bounds, stable RPC identity and sanitized failure.
- Translation parity passed with2308 keys in both locales at that verification point.
- Latest integrated TypeScript passed after the cursor-retry correction and notification-resource guard. The focused notification/comment run passed42 tests across seven files without skips. The comment database suite passed another4/4 after teardown was tightened to remove its exact task before deleting identities and assert both synthetic users were absent.
- Actual browser acceptance is BLOCKED by native CUA binding failure: inventory returned the intended Chrome window, then getApp failed after782seconds with an expired continuation. No UI input, task or comment fixture was created during that browser attempt. Screenshots and save/refresh/locale/theme/mobile visual acceptance remain unverified.

Modern Web Guidance forms was read. The form uses a visible label, native required/maxLength constraints and announces results with role=status. Existing field components and CSS tokens are preserved. The full project gate is owned by the integration coordinator and remains required after integration.
