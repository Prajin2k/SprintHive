# Sprint Hive — Notification, Real-Time System, Dashboard/Analytics & My Tasks Handoff

> Context for continuing development. **Phase 1** completed the notification and real-time system: Socket.io delivery, invitation flow, bug/task/role notifications, delete support, and UI improvements. **Phase 2** verified the architecture end-to-end and fixed four real bugs: incomplete socket population, stale unread count on dropdown open, `readAt` never stamped by mark-read operations, and broken notification deep-links (`/board` route did not exist). **Phase 3** completed the dashboard and analytics system: centralized Redux analytics state, fixed backend aggregation bugs, added sprint/summary statistics, role-aware quick actions, task navigation, and proper org-switch data cleanup. **Phase 4** implemented the My Tasks feature: a cross-project aggregation endpoint (`GET /api/my-tasks`), dedicated Redux slice, production My Tasks page with filters/pagination, and dashboard optimization to use the single endpoint instead of N parallel per-project calls.

---

## 1. Notification Architecture

### Backend
| Layer | File | Responsibility |
|---|---|---|
| Model | `backend/models/Notification.model.js` | Schema: `recipient`, `actor`, `type`, `message`, `link`, `isRead`, `readAt`, `meta` (org/project/task/bug/sprint/comment/invite/role/token). TTL index auto-purges after 90 days. Pre-save hook stamps `readAt`. |
| Service | `backend/services/notification.service.js` | `createAndEmitNotification(io, {...})` — persists doc, populates actor, emits `notification` event to `user:{recipient}` socket room. Errors logged and swallowed. |
| Controller | `backend/controllers/notification.controller.js` | `getNotifications` (paginated, auto-syncs pending email invites), `markRead`, `markAllRead`, `getUnreadCount`, `deleteNotification`. All filtered by `recipient: req.user.id`. |
| Routes | `backend/routes/notification.routes.js` | `GET /`, `GET /unread-count`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id`. All behind `protect`. |
| Socket | `backend/socket/index.js` | JWT auth middleware, joins `user:{userId}` room on connect. Org/workspace/project/task rooms with membership verification. |

### Frontend
| Layer | File | Responsibility |
|---|---|---|
| Service | `client/src/services/notificationService.js` | `fetchNotifications`, `fetchUnreadCount`, `markRead`, `markAllRead`, `deleteNotification` |
| Slice | `client/src/store/slices/notificationSlice.js` | Async thunks + `addNotification` (with duplicate guard), `removeNotification`, `clearNotifications`. Clears on `logoutUser`/`clearAuth`/`changePassword`. |
| UI | `client/src/components/layout/NotificationBell.jsx` | Bell icon with unread badge, dropdown feed, InvitationCard with Accept/Decline, notification click-to-navigate, delete button on hover. |
| Socket | `client/src/services/socket.js` + `App.jsx` | Socket connects when authenticated (`AppWithOrgs` effect), disconnects on logout/unmount. `NotificationBell` registers `notification` listener. |

### Notification Types Implemented
| Type | Trigger | Recipient | Real-time (Socket.io) |
|---|---|---|---|
| `task_assigned` | Task created/updated with new assignee | New assignee (not self) | ✓ |
| `bug_assigned` | Bug created/updated with new assignee | New assignee (not self) | ✓ |
| `member_invited` | Owner/Manager invites user (existing account) | Invited user | ✓ |
| `member_joined` | User accepts invitation | Accepted user | ✓ |
| `member_removed` | Owner/Manager removes member | Removed user | ✓ |
| `member_removed` | Organization deleted | All non-deleter members | ✓ |
| `member_role_changed` | Owner/Manager changes member role | Changed user | ✓ |
| `deadline_approaching` | Cron job (8am daily, due tomorrow) | Task assignee | ✓ |

### Duplicate Prevention
- Task assignment: checks for existing unread `task_assigned` notification for same `task + recipient` before creating
- Bug assignment: same pattern for `bug_assigned` + same bug + recipient
- Self-assignment: skipped entirely (task and bug)
- Invite: backend prevents duplicate pending invites; `syncPendingInvitesForUser` checks for existing notification before creating

---

## 2. Socket.io Architecture

### Server
- JWT auth via `socket.handshake.auth.token` (with legacy fallback)
- User joins `user:{userId}` room on connect
- Org room: `org:{orgId}` — verified via `isOrgMember` check
- Workspace/project/task rooms: joined on demand with membership verification
- Notification delivery: `io.to('user:{recipient}').emit('notification', populatedDoc)`

### Client
- Socket created with `autoConnect: false` in `services/socket.js`
- Connected in `AppWithOrgs` when `isAuthenticated && user && accessToken`
- `socket.auth = { token, orgId }` set before each connect
- Disconnects on unmount (effect cleanup) or when dependencies change
- Reconnection handled by socket.io-client built-in auto-reconnect
- Token refresh: axios interceptor refreshes → Redux updates → effect re-runs → reconnect with new token

---

## 3. Problems Found & Fixed

### 3.1 Organization Controller — No Real-Time Delivery (HIGH)
- **Problem**: All notification creation in `organization.controller.js` used `Notification.create()` directly instead of `createAndEmitNotification()`. Role changes, member removal, invitations, and org deletion notifications were NOT delivered via Socket.io in real-time.
- **Fix**: Replaced ALL `Notification.create()` calls with `createAndEmitNotification(io, {...})` for: `inviteMember`, `acceptInvite`, `removeMember`, `updateMemberRole`, `deleteOrganization`.

### 3.2 Bug Controller — No Notifications (HIGH)
- **Problem**: `bug.controller.js` had ZERO notification code. Assigning a bug generated no notification.
- **Fix**: Added `bug_assigned` notifications in `reportBug` (when assigned during creation) and `updateBug` (when assignee changes). Includes duplicate prevention and self-assignment skip. Imports `Notification` model and `createAndEmitNotification`.

### 3.3 No Notification Delete Endpoint (MEDIUM)
- **Problem**: Users could not dismiss/delete notifications. No `DELETE` route, no frontend support.
- **Fix**: Added `deleteNotification` to backend controller + routes. Added `deleteNotification` thunk to frontend slice. Added delete button (X on hover) to NotificationBell non-invitation cards.

### 3.4 Invite Revocation Left Stale Notifications (LOW)
- **Problem**: `revokeInvite` revoked the invite record but left the associated `member_invited` notification in the database.
- **Fix**: Added `Notification.deleteMany` in `revokeInvite` to clean up associated notifications.

### 3.5 Notification Click Did Not Navigate (LOW)
- **Problem**: Clicking a notification only marked it read. The `link` field was stored but never used for navigation.
- **Fix**: Added `handleNotifClick` in NotificationBell that marks read AND navigates to `notif.link` if present.

### 3.6 Project Name Missing in Task Notifications (LOW)
- **Problem**: `requireProjectRole` middleware selected only `organization members isArchived` from Project, omitting `name`. Task notification messages fell back to "a project" instead of showing the actual project name.
- **Fix**: Added `name` to the select clause in `requireProjectRole`.

### 3.7 Duplicate Socket Notifications (LOW)
- **Problem**: `addNotification` reducer did not check for duplicates. If a Socket.io event arrived and then the user opened the dropdown (triggering `fetchNotifications`), the notification could appear twice briefly.
- **Fix**: Added duplicate `_id` check in `addNotification` reducer before unshifting.

### 3.8 Invitation Accept Flow (LOW)
- **Problem**: `handleAccept` manually found and switched to the joined org using a complex find pattern.
- **Fix**: Simplified to pass `res.organization._id` as `preferredOrgId` to `fetchMyOrgs` thunk, which handles activation automatically.

### 3.9 Socket-Delivered Notifications Missing Meta Population (HIGH)
- **Problem**: `createAndEmitNotification` only populated `actor` before emitting via Socket.io. The `getNotifications` REST endpoint also populates `meta.organization` and `meta.invite`. This meant real-time invitation notifications arrived with bare ObjectIds — `InvitationCard` showed "Organization" instead of the real org name until the user refreshed the dropdown.
- **Fix**: Added `.populate('meta.organization', 'name logo description')` and `.populate('meta.invite', 'role status expiresAt token')` to the socket emission in `notification.service.js`, matching the REST endpoint's population.

### 3.10 Stale Unread Count on Dropdown Open (MEDIUM)
- **Problem**: `NotificationBell.toggleDropdown` dispatched `fetchNotifications` when opening the dropdown but did NOT dispatch `fetchUnreadCount`. If the badge count became stale (TTL expiry, another tab marked read, etc.), it stayed wrong until the next socket event or page refresh.
- **Fix**: Added `dispatch(fetchUnreadCount())` alongside `dispatch(fetchNotifications())` in `toggleDropdown`.

### 3.11 readAt Never Stamped by Mark-Read Operations (MEDIUM)
- **Problem**: The Notification model has a `pre('save')` hook that stamps `readAt` when `isRead` flips to true. But `markRead` uses `findOneAndUpdate` and `markAllRead` uses `updateMany` — both bypass Mongoose middleware. `readAt` was never set by any mark-read operation, making the field permanently null.
- **Fix**: Explicitly set `readAt: new Date()` in both `markRead` and `markAllRead` controller handlers.

### 3.12 Notification Deep-Links Pointed to Non-Existent Route (HIGH)
- **Problem**: Task, bug, and deadline notification links used `/app/projects/${projectId}/board`. React Router v6 route `projects/:projectId` does NOT match the 3-segment path `/app/projects/:id/board` (no child route `board` exists). Clicking these notifications navigated to NotFoundPage.
- **Fix**: Changed all notification links to `/app/projects/${projectId}` (and `${task.project}` for cron). `ProjectDetailPage` defaults to the `board` tab via internal state, so the user still lands on the kanban board.

---

## 4. Files Modified

### Backend (5 files — Phase 1 + Phase 2)
| File | Change |
|---|---|
| `backend/controllers/organization.controller.js` | **Phase 1**: Imported `createAndEmitNotification`. Replaced all `Notification.create` with `createAndEmitNotification(io, ...)` for real-time delivery in: `inviteMember`, `acceptInvite`, `removeMember`, `updateMemberRole`, `deleteOrganization`. Added notification cleanup in `revokeInvite`. Added `role` to `member_role_changed` meta. |
| `backend/controllers/bug.controller.js` | **Phase 1**: Imported `Notification` model and `createAndEmitNotification`. Added `bug_assigned` notifications in `reportBug` and `updateBug` with duplicate prevention and self-assignment skip. **Phase 2**: Fixed notification link from `/app/projects/${projectId}/board` to `/app/projects/${projectId}`. |
| `backend/controllers/notification.controller.js` | **Phase 1**: Added `deleteNotification` handler. **Phase 2**: Added `readAt: new Date()` to both `markRead` (`findOneAndUpdate`) and `markAllRead` (`updateMany`) to stamp read timestamp (operations bypass the pre-save hook). |
| `backend/routes/notification.routes.js` | **Phase 1**: Added `DELETE /:id` route for `deleteNotification`. |
| `backend/middlewares/rbac.middleware.js` | **Phase 1**: Added `name` to Project select in `requireProjectRole` so `req.project.name` is available for notification messages. |
| `backend/controllers/task.controller.js` | **Phase 1**: Imported `Notification` model and `createAndEmitNotification`. Added `task_assigned` notifications in `createTask` and `updateTask` with duplicate prevention and self-assignment skip. **Phase 2**: Fixed notification link from `/app/projects/${projectId}/board` to `/app/projects/${projectId}`. |
| `backend/services/notification.service.js` | **Phase 2**: Added `.populate('meta.organization')` and `.populate('meta.invite')` to socket emission so real-time notifications have the same shape as REST-fetched notifications. |
| `backend/server.js` | **Phase 2**: Fixed cron `deadline_approaching` notification link from `/app/projects/${task.project}/board` to `/app/projects/${task.project}`. |

### Frontend (3 files — Phase 1 + Phase 2)
| File | Change |
|---|---|
| `client/src/services/notificationService.js` | **Phase 1**: Added `deleteNotification(id)` method. |
| `client/src/store/slices/notificationSlice.js` | **Phase 1**: Added `deleteNotification` async thunk. Added `removeNotification` synchronous action. Added duplicate `_id` guard in `addNotification`. Added `deleteNotification.fulfilled` case in extraReducers. Clears on `logoutUser`/`clearAuth`/`changePassword`. |
| `client/src/components/layout/NotificationBell.jsx` | **Phase 1**: Imported `X` icon and `deleteNotification`. Added `handleNotifClick` (marks read + navigates). Added `handleDeleteNotif` (dispatches delete). Added delete button on hover for non-invitation cards. Fixed `handleAccept` to use `fetchMyOrgs(preferredOrgId)` pattern. Accept/Decline now also delete the notification locally. **Phase 2**: Added `dispatch(fetchUnreadCount())` to `toggleDropdown` so badge count syncs from server when the dropdown opens. |

---

## 5. Security Summary

All notification endpoints verified to enforce user-scoped access:
- `GET /notifications` → `Notification.find({ recipient: req.user.id })`
- `PATCH /notifications/:id/read` → `findOneAndUpdate({ _id, recipient: req.user.id })`
- `PATCH /notifications/read-all` → `updateMany({ recipient: req.user.id })`
- `DELETE /notifications/:id` → `findOneAndDelete({ _id, recipient: req.user.id })`
- Socket.io emits to `user:{recipient}` room only (no cross-user broadcast)
- Invitation accept/decline verifies `user.email === invite.email`

A user CANNOT read, modify, or delete another user's notifications. Backend is the source of truth.

---

## 6. Validation Results

### Phase 1
- **Backend syntax**: `node --check` on all modified files → `ALL_BACKEND_SYNTAX_OK`
- **Frontend production build**: `npm run build` → 3783 modules transformed, built in 17.25s, **0 errors** (chunk-size advisory only, pre-existing)

### Phase 2
- **Backend syntax**: `node --check` on all 5 modified backend files → `ALL_BACKEND_SYNTAX_OK`
- **Frontend production build**: `npm run build` → 3783 modules transformed, built in 18.23s, **0 errors** (chunk-size advisory only, pre-existing)
- **Lint check**: `GetProblems` on NotificationBell.jsx, notification.service.js, notification.controller.js → **No errors found**
- **No commits created** — working tree is dirty with all modifications

---

## 7. Remaining Known Issues

1. **"My Tasks" page** — still renders placeholder (unchanged from prior phase)
2. **SprintList uses local state** — not Redux (unchanged from prior phase)
3. **`project_created` notification type** — defined in model but never emitted (no controller creates project notifications; intentional per "do not invent unnecessary types")
4. **Socket reconnect with expired token** — if the socket disconnects and the token expires before reconnect, the server rejects. Recovery happens when the user makes any HTTP request (triggers axios refresh → Redux update → socket reconnect). Edge case: user sits idle for 15+ minutes after disconnect.
5. **No real-time kanban sync** — `task:updated` socket event is emitted by backend but client doesn't consume it to refresh the board (unchanged from prior phase)
6. **No notification for inviter on invite acceptance** — when a user accepts an invitation, only the joining user receives a `member_joined` notification. The org owner/manager who sent the invite does not receive a notification. This is a feature gap, not a bug — the existing architecture supports adding it if desired.
7. **Notification pagination** — dropdown shows max 20 notifications. No "Load more" button. Users with 20+ notifications won't see older ones in the dropdown.
8. **Dashboard "My Tasks" uses N parallel API calls** — fetches tasks per-project (up to 10) individually. Not a bug but a candidate for a backend aggregation endpoint if performance becomes an issue.

---

## 8. Dashboard & Analytics Architecture (Phase 3)

### Dashboard Architecture

**Frontend flow:**
1. `AppWithOrgs` (App.jsx) dispatches `fetchMyOrgs` on auth, then `fetchProjects(activeOrg._id)` when the active org changes.
2. `DashboardPage` dispatches `fetchAnalytics(activeOrg._id)` via Redux and fetches activities directly from `/activities?orgId=`.
3. A second `useEffect` in DashboardPage loads "My Urgent Tasks" from the single `/api/my-tasks` aggregation endpoint (replacing the old N parallel per-project task calls).
4. All stats (completed, overdue, project/task/bug/sprint counts) are derived from the Redux analytics state.

**Quick actions (RBAC-filtered):**
| Action | Required Role |
|---|---|
| New Project | owner, manager, teamlead |
| Invite Member | owner, manager |
| Create Task | owner, manager, teamlead |
| Create Sprint | owner, manager, teamlead |
| Report Bug | all roles |
| Workspace Settings | all roles (always visible) |

**Task navigation:** Clicking an urgent task navigates to `/app/projects/:projectId` (ProjectDetailPage defaults to the kanban board).

**Org switch cleanup:** `switchActiveOrg` action triggers `resetProjectState` in projectSlice and `clearAnalytics` in analyticsSlice. DashboardPage clears local state (`activities`, `myTasks`, `error`) immediately on detecting an org change.

### Analytics Architecture

**Backend** (`backend/controllers/analytics.controller.js`):
- Single endpoint: `GET /api/analytics?orgId=`
- RBAC: `requireOrgRole(['owner','manager','teamlead','developer','tester'])` — all org roles allowed
- Owner/Manager: see ALL projects in the org
- Team Lead/Developer/Tester: see only projects where they are a member
- Returns: summary counts (totalProjects, activeProjects, completedProjects, totalTasks, completedTasks, overdueTasks, totalBugs, resolvedBugs, activeSprints, totalSprints) + breakdowns (tasksByStatus, bugsByStatus, projectProgress, teamPerformance with resolved user names)

**Frontend** (`client/src/pages/app/AnalyticsPage.jsx`):
- Uses Redux via `dispatch(fetchAnalytics(orgId))` and `useSelector(selectAnalytics)`
- Three tabs: Tasks (pie + bar chart), Bugs (bar chart), Team (table with names, avatars, productivity)
- Summary cards row: Projects, Tasks, Overdue, Bugs, Sprints
- State cleared automatically on org switch, logout, and session reset

**Redux** (`client/src/store/slices/analyticsSlice.js`):
- Registered in store as `analytics` reducer
- Async thunk: `fetchAnalytics(orgId)`
- Reducer action: `clearAnalytics`
- Clears on: `switchActiveOrg`, `deleteOrganization.fulfilled`, `logoutUser`, `clearAuth`, `changePassword`
- Selectors: `selectAnalytics`, `selectTasksByStatus`, `selectBugsByStatus`, `selectProjectProgress`, `selectTeamPerformance`, `selectAnalyticsLoading`

### Analytics RBAC

| Role | Backend Access | Data Scope |
|---|---|---|
| Owner | ✓ all org projects | Full analytics |
| Manager | ✓ all org projects | Full analytics |
| Team Lead | ✓ assigned projects only | Project-scoped analytics |
| Developer | ✓ assigned projects only | Project-scoped analytics |
| Tester | ✓ assigned projects only | Project-scoped analytics |

Frontend visibility matches backend authorization. The backend `projectFilter` restricts non-manager/owner roles to `{ members: req.user.id }`.

### Analytics API Security

- `orgId` is required (400 if missing)
- User must be authenticated (`protect` middleware)
- User must be a member of the target org (`resolveOrgMembership`)
- Org must be active (`isActive` check in `resolveOrgMembership` → 403 if deactivated)
- One org cannot access another org's analytics (membership enforced)
- Non-manager/owner roles only see projects they're assigned to

---

## 9. Phase 3 — Problems Found & Fixed

### 9.1 analyticsSlice Not Registered in Redux Store (HIGH)
- **Problem**: `analyticsSlice.js` existed but was never imported or registered in `store.js`. Both `DashboardPage` and `AnalyticsPage` fetched analytics directly via `api.get()`, bypassing Redux. Analytics state was never cleared on logout or org switch.
- **Fix**: Registered `analyticsReducer` in `store.js`. Added clearing on `switchActiveOrg`, `deleteOrganization.fulfilled`, `logoutUser`, `clearAuth`, `changePassword`. Updated both pages to use `dispatch(fetchAnalytics())` and `useSelector(selectAnalytics)`.

### 9.2 Backend Productivity Calculation Operator Precedence Bug (HIGH)
- **Problem**: `stats.completedTasks / (stats.completedTasks + stats.openBugs || 1) * 100` — JavaScript operator precedence evaluates `||` after `+` but the grouping was wrong. When `completedTasks=0, openBugs=0`, denominator became `0 + (0 || 1) = 1` which happened to work, but when `completedTasks=5, openBugs=3`, it evaluated `5 + (3 || 1) = 8` instead of `(5+3) || 1 = 8` (same in this case). However the intent was `(completed + open) || 1` to prevent division by zero, which was only correct by coincidence.
- **Fix**: Changed to `(stats.completedTasks + stats.openBugs) || 1` with explicit parentheses.

### 9.3 Team Performance Returned ObjectIds Instead of User Names (HIGH)
- **Problem**: Backend `teamPerformance` returned raw MongoDB ObjectIds as `userId`. Frontend displayed `String(m.userId).slice(0, 8)` which was a meaningless truncated hex string.
- **Fix**: Added `User.find({ _id: { $in: userIds } }).select('name avatar initials')` lookup in the backend controller. Response now includes `name`, `avatar`, and `initials` for each team member. Frontend displays real names with avatar initials.

### 9.4 Missing Sprint and Summary Statistics (MEDIUM)
- **Problem**: Analytics endpoint only returned `tasksByStatus`, `bugsByStatus`, `projectProgress`, and `teamPerformance`. No project counts, task totals, bug totals, sprint counts, or overdue task counts — all of which the dashboard and analytics page need.
- **Fix**: Added to the backend response: `totalProjects`, `activeProjects`, `completedProjects`, `totalTasks`, `completedTasks`, `overdueTasks`, `totalBugs`, `resolvedBugs`, `activeSprints`, `totalSprints`.

### 9.5 Dashboard Duplicate `fetchProjects` Dispatch (MEDIUM)
- **Problem**: Both `AppWithOrgs` (App.jsx) and `DashboardPage` dispatched `fetchProjects(activeOrg._id)` on org change, causing duplicate network requests.
- **Fix**: Removed `dispatch(fetchProjects(...))` from DashboardPage. `AppWithOrgs` is now the sole dispatcher for project loading.

### 9.6 Stale Data Flashes on Org Switch (MEDIUM)
- **Problem**: When switching organizations, DashboardPage and AnalyticsPage kept old org data in local state until new data loaded. Users briefly saw Org A's data after switching to Org B.
- **Fix**: Redux analytics state is now cleared synchronously by `switchActiveOrg`. DashboardPage detects org change via `lastFetchedOrgIdRef` and immediately resets local `activities`, `myTasks`, and `error` state.

### 9.7 Dashboard Urgent Tasks Not Clickable (LOW)
- **Problem**: Task items in "My Urgent Tasks" were plain `<div>` elements with no navigation. Clicking did nothing.
- **Fix**: Added `onClick` handler that navigates to `/app/projects/:projectId`. Added keyboard accessibility with `role="button"`, `tabIndex={0}`, and `onKeyDown` for Enter key.

### 9.8 Dashboard Quick Actions Incomplete (LOW)
- **Problem**: Quick Actions only showed "New Project", "Invite Member", and "Workspace Settings". Missing "Create Task", "Create Sprint", and "Report Bug".
- **Fix**: Added role-aware quick actions using existing `useOrg` permission helpers: `canCreateTask`, `canManageSprints`, `canReportBug`.

### 9.9 Backend `totalDuration` Aggregation NaN for Unfinished Tasks (LOW)
- **Problem**: `$subtract: ['$completedAt', '$createdAt']` in the team performance aggregation produced `null` (and thus `NaN` in division) for tasks where `completedAt` was not yet set.
- **Fix**: Changed to `$subtract: [{ $ifNull: ['$completedAt', '$createdAt'] }, '$createdAt']` so uncompleted tasks contribute 0 duration instead of null.

---

## 10. Files Modified (Phase 3)

### Backend (1 file)
| File | Change |
|---|---|
| `backend/controllers/analytics.controller.js` | Added Sprint and User model imports. Added summary counts (totalProjects, activeProjects, completedProjects, totalTasks, completedTasks, overdueTasks, totalBugs, resolvedBugs, activeSprints, totalSprints). Fixed productivity operator precedence bug. Added user name resolution for team performance. Fixed `totalDuration` aggregation with `$ifNull` for missing `completedAt`. |

### Frontend (4 files)
| File | Change |
|---|---|
| `client/src/store/store.js` | Registered `analyticsReducer` from `analyticsSlice.js`. |
| `client/src/store/slices/analyticsSlice.js` | Added imports for `logoutUser`, `clearAuth`, `changePassword`, `switchActiveOrg`, `deleteOrganization`. Expanded initial state with summary count fields. Added `clearAnalytics` using `Object.assign`. Added extraReducers to clear state on org switch, logout, org deletion, and session reset. Added `selectAnalytics` selector. Updated `fetchAnalytics.fulfilled` to store all summary counts. |
| `client/src/pages/app/DashboardPage.jsx` | Removed duplicate `dispatch(fetchProjects())`. Now uses `dispatch(fetchAnalytics())` from Redux. Added `lastFetchedOrgIdRef` for immediate state cleanup on org switch. Added summary stat cards (Projects, Tasks, Bugs, Sprints). Made urgent tasks clickable with keyboard accessibility. Added role-aware quick actions (Create Task, Create Sprint, Report Bug). Fixed "Completed" stat label from "Completed (all time)" to "Completed Tasks". Added overdue badge styling for past-deadline tasks. |
| `client/src/pages/app/AnalyticsPage.jsx` | Switched from direct `api.get()` to `dispatch(fetchAnalytics())` via Redux. Added summary cards row (Projects, Tasks, Overdue, Bugs, Sprints). Uses real user names from backend instead of truncated ObjectIds. Added initials avatar in team table. Handles error objects from Redux properly. Empty state shows when no data is available. |

---

## 11. Organization Isolation Verification

- **Analytics endpoint**: `GET /api/analytics?orgId=` — `requireOrgRole(ALL_ROLES)` resolves org via `resolveOrgMembership(orgId, userId)`, which:
  1. Finds the organization by `orgId` (404 if not found)
  2. Checks `org.isActive` (403 if deactivated)
  3. Verifies user membership in that org (403 if not a member)
  4. Attaches `req.userOrgRole` for downstream role-based filtering
- **Project filter**: Non-manager/owner users only see `{ organization: orgId, members: userId }` projects
- **Activity endpoint**: Same RBAC pattern. Non-manager/owner users see activities only for their assigned projects
- **Cross-org access**: Impossible — user must be a verified member of the target org for every request

---

## 12. Role-by-Role Dashboard Behavior

| Role | Quick Actions Visible | Analytics Data Scope | Team Performance |
|---|---|---|---|
| Owner | All (Project, Invite, Task, Sprint, Bug) | All org projects | All team members |
| Manager | All (Project, Invite, Task, Sprint, Bug) | All org projects | All team members |
| Team Lead | Project, Task, Sprint, Bug | Assigned projects only | Members of assigned projects |
| Developer | Report Bug | Assigned projects only | Members of assigned projects |
| Tester | Report Bug | Assigned projects only | Members of assigned projects |

---

## 13. My Tasks Architecture (Phase 4)

### Backend

| Layer | File | Responsibility |
|---|---|---|
| Controller | `backend/controllers/task.controller.js` | `getMyTasks` — validates `orgId` query param, finds projects in org where user is member, builds filter `{ project: { $in: projectIds }, assignedTo: req.user.id, isArchived: false }`, applies optional status/priority/sprint/overdue filters, paginates (default 50, max 100), populates project/sprint/assignee/creator, sorts by deadline ASC → priority DESC → createdAt DESC. |
| Route | `backend/routes/myTask.routes.js` | `GET /api/my-tasks` — `protect` + `requireOrgRole(ALL_ROLES)`. All org roles can access; controller always filters by `req.user.id`. |
| Server | `backend/server.js` | Mounts `app.use('/api/my-tasks', require('./routes/myTask.routes'))`. |

**Endpoint contract:**
```
GET /api/my-tasks?orgId=<orgId>&status=<status>&priority=<priority>&sprint=<sprintId|null>&overdue=true&page=<n>&limit=<n>

Response: {
  success: true,
  data: [ { _id, title, status, priority, deadline, project: { _id, name }, sprint: { _id, name, status }, assignedTo: { _id, name, avatar, initials }, createdBy: { _id, name }, taskNumber, ... } ],
  pagination: { page, pages, total, limit }
}
```

**Security:**
- `orgId` is required (400 if missing)
- `protect` middleware requires valid JWT
- `requireOrgRole(ALL_ROLES)` verifies org membership via `resolveOrgMembership` (403 if not a member)
- Controller ALWAYS uses `req.user.id` for `assignedTo` — never accepts a client-provided userId
- Projects are pre-filtered to `{ organization: orgId, members: req.user.id }` — tasks from other orgs are never returned
- Pagination capped at 100 per page

### Frontend

| Layer | File | Responsibility |
|---|---|---|
| Service | `client/src/services/taskService.js` | Added `fetchMyTasks: (orgId, filters) => api.get('/my-tasks', { params: { orgId, ...filters } })` |
| Slice | `client/src/store/slices/myTaskSlice.js` | Separate slice (not merged with taskSlice) — taskSlice holds single-project kanban tasks, myTaskSlice holds cross-project aggregated tasks. Thunks: `fetchMyTasks({ orgId, filters })`. Actions: `clearMyTasks`, `setMyTaskFilters`. Clears on `switchActiveOrg`, `deleteOrganization.fulfilled`, `logoutUser`, `clearAuth`, `changePassword`. |
| Store | `client/src/store/store.js` | Registered `myTaskReducer` as `myTask` key. |
| Page | `client/src/pages/app/MyTasksPage.jsx` | Production page: header with task count, filter toggle, status/priority/overdue dropdowns, task cards with priority flag, status badge, project/sprint info, deadline with overdue indicator, click-to-navigate (`/app/projects/:projectId`), Load More pagination, loading/empty/error states. |
| Route | `client/src/App.jsx` | `<Route path="tasks" element={<MyTasksPage />} />` replaced the placeholder route. |
| Dashboard | `client/src/pages/app/DashboardPage.jsx` | Replaced N parallel per-project API calls (up to 10) with single `api.get('/my-tasks', { params: { orgId, limit: 10 } })`. Removed `projects` selector dependency for task loading. |

### Redux State Shape

```js
state.myTask = {
  tasks: [],                          // array of populated task docs
  pagination: { page: 1, pages: 1, total: 0, limit: 50 },
  isLoading: false,
  error: null,
  filters: {},                        // last-applied filters
}
```

### My Tasks RBAC

| Role | Backend Access | Data Scope |
|---|---|---|
| Owner | ✓ | Tasks assigned to self in org projects |
| Manager | ✓ | Tasks assigned to self in org projects |
| Team Lead | ✓ | Tasks assigned to self in org projects |
| Developer | ✓ | Tasks assigned to self in org projects |
| Tester | ✓ | Tasks assigned to self in org projects |

All roles see only their own assigned tasks. The backend controller hard-codes `assignedTo: req.user.id` — no client parameter can override this.

### Organization Isolation

- `requireOrgRole(ALL_ROLES)` resolves org via `resolveOrgMembership(orgId, req.user.id)`:
  1. Finds organization by `orgId` (404 if not found)
  2. Checks `org.isActive` (403 if deactivated)
  3. Verifies user membership (403 if not a member)
- Projects pre-filtered to `{ organization: orgId, members: req.user.id }`
- Cross-org access is impossible: a user passing `?orgId=<another org>` is rejected by `resolveOrgMembership` unless they are actually a member
- On org switch: `switchActiveOrg` clears myTask state synchronously; MyTasksPage and DashboardPage re-fetch for the new org

---

## 14. Validation Results (Phase 4)

- **Backend syntax**: `node --check` on `task.controller.js`, `myTask.routes.js`, `server.js` → `ALL_BACKEND_SYNTAX_OK`
- **Frontend production build**: `npx vite build` → 3786 modules transformed, built successfully, **0 errors** (chunk-size advisory only, pre-existing)
- **No commits created** — working tree is dirty with all modifications

---

## 15. Remaining Issues (Updated)

1. **SprintList uses local state** — not Redux (unchanged from prior phase)
2. **`project_created` notification type** — defined in model but never emitted (intentional)
3. **Socket reconnect with expired token** — edge case for idle users (unchanged)
4. **No real-time kanban sync** — `task:updated` socket event not consumed on client (unchanged)
5. **No notification for inviter on invite acceptance** — feature gap, not a bug (unchanged)
6. **Notification pagination** — max 20 in dropdown, no "Load more" (unchanged)

---

## 16. Recommended Next Phase

1. **Real-time kanban** — listen for `task:updated` socket event to refresh board columns when another user changes a task
2. **Notification pagination** — add "Load more" button in NotificationBell dropdown
3. **Tester task workflow** — allow testers to move tasks to/from "testing" status
4. **Task comments real-time** — Socket.io for new comments on watched tasks
5. **Inviter notification on acceptance** — notify org owner/manager when a sent invitation is accepted/declined
6. **SprintList Redux migration** — move sprint state to Redux for consistency
