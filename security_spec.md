# NEXORA AI Security Specification & Dirty Dozen Audit

## 1. Data Invariants
1. **User Identity Invariant**: A user document at `/users/{userId}` can only be read or written by the authenticated user whose `request.auth.uid == userId`, or an authorized administrator defined in `/admins/{adminUid}`.
2. **Role Escalation Invariant**: A newly registered user cannot set their own role to `'admin'`. Normal users can only register with `role: 'student'`. Modifications to `role` are forbidden unless performed by an authorized admin.
3. **Admin Isolation Invariant**: The `/admins/{adminId}` collection is read-only to verified users and can only be mutated by existing verified administrators.
4. **Subcollection Master Gate Invariant**: Any subcollection document under `/users/{userId}/...` strictly requires `request.auth.uid == userId`.
5. **PII Isolation Invariant**: User profiles containing sensitive information (emails, login activity) are restricted from public blanket listings.
6. **Direct Chat Participant Isolation Invariant**: `/chats/{chatId}`, `/chats/{chatId}/messages/{messageId}`, and `/chats/{chatId}/chunks/{chunkId}` can strictly be read or written only by the two participants listed in `/chats/{chatId}.participants`, and only the message author can delete their own messages.
7. **Image Studio Creations Isolation Invariant**: `/users/{userId}/imageCreations/{creationId}` and Storage `/user_creations/{userId}/...` can only be read or mutated by the authenticated owner (`request.auth.uid == userId`) or an administrator, with bounded field lengths and strict schema keys.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Payload 1: Identity Impersonation on Profile Creation**
   - Attacker attempts to create a document at `/users/victim_user_123` with `request.auth.uid = attacker_456`.
   - Expectation: PERMISSION_DENIED.
2. **Payload 2: Self-Admin Privilege Escalation**
   - New user signs up and submits `{ role: 'admin' }` to `/users/{my_uid}`.
   - Expectation: PERMISSION_DENIED.
3. **Payload 3: Arbitrary Admin Injection**
   - Non-admin user tries to create `/admins/{my_uid}` with `{ role: 'admin', email: 'hacker@dark.net' }`.
   - Expectation: PERMISSION_DENIED.
4. **Payload 4: Path Poisoning Attack**
   - Attacker sends an excessively long document ID (>128 chars) or malicious regex characters like `users/..%2F..%2Fetc`.
   - Expectation: PERMISSION_DENIED.
5. **Payload 5: Blanket Read Attempt on Users Collection**
   - Attacker executes `getDocs(collection(db, 'users'))` without scoping to their own UID.
   - Expectation: PERMISSION_DENIED.
6. **Payload 6: Shadow Field Injection**
   - Attacker sends a valid user payload plus a shadow property `__isSuperAdmin: true`.
   - Expectation: PERMISSION_DENIED via `keys().hasOnly()`.
7. **Payload 7: Cross-User Subcollection Tampering**
   - User `attacker_123` tries to write to `/users/student_456/quizAttempts/attempt_1`.
   - Expectation: PERMISSION_DENIED.
8. **Payload 8: Immutable Field Modification**
   - User tries to change their original `uid` or `createdAt` field on profile update.
   - Expectation: PERMISSION_DENIED.
9. **Payload 9: Unauthenticated Write Attempt**
   - Anonymous or null-auth request attempts to create or update `/users/{userId}`.
   - Expectation: PERMISSION_DENIED.
10. **Payload 10: Email Spoofing Attack**
    - Request claims to be `vermasantosh15885@gmail.com` without `email_verified == true`.
    - Expectation: PERMISSION_DENIED.
11. **Payload 11: Denial of Wallet (Resource Exhaustion)**
    - Attacker submits a payload where `name` is a 10MB string.
    - Expectation: PERMISSION_DENIED by `name.size() <= 100`.
12. **Payload 12: Quiz Score Manipulation across Users**
    - Attacker creates a quiz attempt with invalid score types (e.g., negative or arbitrary object).
    - Expectation: PERMISSION_DENIED.
