# NEUVO HQ — Firebase Setup, Deployment & Zero-Cost Guide

## 1. Zero-Cost Architecture (₹0 Spark Plan)

NEUVO HQ runs entirely on Firebase's free **Spark Plan** without requiring a billing account, Blaze upgrade, Cloud Functions, Cloud Run, or LiveKit:

- **Firebase Authentication**: Google Sign-In + Email/Password + Password Reset + Email Verification.
- **Cloud Firestore**: Persistent single-organisation database for Neuvo Haus with hardened `firestore.rules` (already deployed to project `rosy-rigging-56t0w`).
- **Firebase Realtime Database**: Live presence + `.info/connected` + `onDisconnect` offline handling (`database.rules.json`), with automatic fallback to Firestore `presenceFallback` until RTDB is enabled.

### Honest Spark-Plan Limitations
1. **No Blocking Auth Functions**: On the Spark plan (without Blaze Cloud Functions), Firebase Auth allows creating an unverified auth account before invite validation. Security is strictly enforced at the database layer: `firestore.rules` hard-blocks any uninvited user from creating a `users/{uid}` document or reading **any** Neuvo Haus collection, and the client immediately signs them out.
2. **No Paid Voice/Video or Push Servers**: Live voice/video calls (LiveKit/WebRTC TURN) and FCM server-pushed background notifications are intentionally excluded in this ₹0 phase. In-app real-time notifications work over Firestore listeners.

---

## 2. Firebase Console Actions Required (One-Time Setup)

1. **Enable Email/Password Authentication** (Google Sign-In is already enabled):
   - Open Firebase Console -> Project `rosy-rigging-56t0w` -> **Authentication** -> **Sign-in method**.
   - Click **Email/Password** -> Enable **Email/Password** -> **Save**.
2. **Enable Firebase Realtime Database (Recommended for `onDisconnect` Presence)**:
   - Open Firebase Console -> **Build** -> **Realtime Database** -> **Create Database** (Spark free tier).
   - Paste the contents of `database.rules.json` into the **Rules** tab and click **Publish**.
   - Copy your database URL (e.g. `https://rosy-rigging-56t0w-default-rtdb.firebaseio.com`) into `VITE_FIREBASE_DATABASE_URL` in your environment.
3. **Deploy Composite Firestore Indexes**:
   - Using Firebase CLI (`firebase deploy --only firestore:indexes`), deploy `firestore.indexes.json` (or click the auto-generated index link in the browser console on first complex query).

---

## 3. Initial Owner Setup Procedure

1. Open NEUVO HQ -> click **Sign in** (`/login`).
2. Sign in with Google (or register with Email/Password and verify your inbox) using the bootstrapped Owner email **`dniloy585@gmail.com`**.
3. On first verified login, `resolveAndActivateUser()` atomically provisions your `owner` profile in `users/{uid}` and `directory/{uid}`.
4. Open **Administration** -> click **Bootstrap Neuvo Haus Workspace** once to seed the 4 departments (`Management`, `Creative`, `Development`, `Operations`), 2 floors, and studio rooms.
5. Open **Administration -> Invites & Team** to add authorised Neuvo Haus employee emails to `employeeInvites` with their assigned role (`administrator`, `manager`, or `employee`) and department.

---

## 4. Security Verification Checklist

Review `security_spec.md` and `firestore.rules.test.ts` before sharing the workspace broadly:
- Verify uninvited users receive `PERMISSION_DENIED` on all collections.
- Verify employees cannot read other employees' emails in `users/{otherUid}`.
- Verify employees cannot escalate their own `role` or modify `departmentId`.
- Verify non-participants receive `PERMISSION_DENIED` on `conversations/{id}/messages`.
- Verify `auditLogs` reject all `update` and `delete` operations and restrict reads to `owner`.
