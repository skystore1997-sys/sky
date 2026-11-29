# Kas Casper Firestore Security Specification

## 1. Data Invariants
1. **Admin Authority Isolation**: Only users in `/admins/{uid}` or the bootstrapped admin email (`skystore1997@gmail.com` with `email_verified == true`) hold admin privileges.
2. **No Self-Assigned Privilege Escalation**: Regular users creating `/users/{uid}` cannot set `role: 'admin'` or `activeRole: 'admin'`, and cannot create `/admins/{uid}` without a valid active `/inviteCodes/{code}` document.
3. **Room Code Verification**: Regular users can only set `joinedAdminCode` / `activeRole: 'anggota'` if `/roomCodes/{code}` exists and has `isActive == true`. Listing `/roomCodes` or `/inviteCodes` is strictly forbidden.
4. **PII Protection**: `/users/{uid}` and `/members/{memberId}` contain email and phone PII; only the owning user or an Admin may read them.
5. **Payment Workflow Integrity**: Members can only create `/payments/{paymentId}` with `uid == request.auth.uid`, `status == 'pending'`, and `adminNote == null`. Only Admins can transition `status` from `'pending'` to `'approved'` or `'rejected'`, and approved payments cannot be modified again by non-admins.
6. **Temporal Integrity & Input Bounds**: All `createdAt` and `updatedAt` timestamps must match `request.time`, all document IDs must pass `isValidId()`, and all strings/numbers have strict bounds.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` on `/treasury/config`
2. Unauthenticated `list` on `/transactions`
3. Authenticated non-admin creating `/admins/{attackerUid}` without valid `inviteCode`
4. Authenticated non-admin listing `/roomCodes` to enumerate `KodeAdmin`
5. Authenticated non-admin listing `/inviteCodes` to enumerate admin invite codes
6. Authenticated non-admin creating `/users/{uid}` with `role: 'admin'`
7. Authenticated non-admin updating `/users/{uid}` with `activeRole: 'admin'` or invalid `joinedAdminCode: 'FAKE-000'`
8. Authenticated non-admin reading another user's `/users/{victimUid}` or `/members/{victimMemberId}` PII
9. Authenticated non-admin creating `/payments/{id}` with `status: 'approved'` (skipping verification)
10. Authenticated non-admin updating `/payments/{id}` to `status: 'approved'` or injecting shadow field `isVerified: true`
11. Authenticated non-admin creating or deleting `/transactions/{id}` or `/paymentMethods/{id}`
12. Authenticated user injecting oversized >1KB string into document ID path variable `{txId}`
