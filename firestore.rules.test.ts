/**
 * Phase 0 Adversarial Security Test Matrix for CTS Project Dashboard Firestore Rules
 *
 * Covers the 12 "Dirty Dozen" adversarial payloads plus positive functional paths.
 * Run against the Firebase Firestore Emulator with @firebase/rules-unit-testing
 * when executing automated local emulator test suites.
 */

export interface SecurityTestCase {
  id: string;
  title: string;
  collection: 'users' | 'admins' | 'projects' | 'financePos' | 'historyLogs' | 'catalogs';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actor: 'unauthenticated' | 'unverified_user' | 'member_owner' | 'member_other' | 'bootstrapped_admin';
  expected: 'ALLOW' | 'DENY';
  payloadSummary: string;
}

export const FIRESTORE_SECURITY_TEST_MATRIX: SecurityTestCase[] = [
  // Negative / Dirty Dozen Adversarial Payloads (ALL MUST DENY)
  {
    id: 'DD-01',
    title: 'Unauthenticated read on /projects',
    collection: 'projects',
    operation: 'list',
    actor: 'unauthenticated',
    expected: 'DENY',
    payloadSummary: 'request.auth == null attempting to list projects'
  },
  {
    id: 'DD-02',
    title: 'Unverified email creating /historyLogs',
    collection: 'historyLogs',
    operation: 'create',
    actor: 'unverified_user',
    expected: 'DENY',
    payloadSummary: 'email_verified == false token attempting to append audit log'
  },
  {
    id: 'DD-03',
    title: 'Self-admin privilege escalation in /users/{uid}',
    collection: 'users',
    operation: 'create',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Non-admin creating own profile with role: "admin"'
  },
  {
    id: 'DD-04',
    title: 'Non-admin writing to /admins/{uid}',
    collection: 'admins',
    operation: 'create',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Non-admin attempting to register self in /admins'
  },
  {
    id: 'DD-05',
    title: 'Cross-tenant read of another user project',
    collection: 'projects',
    operation: 'get',
    actor: 'member_other',
    expected: 'DENY',
    payloadSummary: 'User B reading User A project document'
  },
  {
    id: 'DD-06',
    title: 'Non-admin blanket listing /users PII collection',
    collection: 'users',
    operation: 'list',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Standard member attempting to list all user profiles'
  },
  {
    id: 'DD-07',
    title: 'Ownership spoofing on project creation',
    collection: 'projects',
    operation: 'create',
    actor: 'member_other',
    expected: 'DENY',
    payloadSummary: 'User B creating project with ownerId set to User A UID'
  },
  {
    id: 'DD-08',
    title: 'Immutable ownerId / createdAt tampering on update',
    collection: 'projects',
    operation: 'update',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Owner mutating ownerId or createdAt field during update'
  },
  {
    id: 'DD-09',
    title: 'History log mutation or deletion by non-admin',
    collection: 'historyLogs',
    operation: 'update',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Owner attempting to modify an immutable audit log record'
  },
  {
    id: 'DD-10',
    title: 'Shadow field injection on project update',
    collection: 'projects',
    operation: 'update',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'Injecting undeclared field "bypassApproval: true"'
  },
  {
    id: 'DD-11',
    title: 'Value poisoning out-of-range overallProgress',
    collection: 'projects',
    operation: 'create',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'overallProgress: 150 or status: "InvalidStatus"'
  },
  {
    id: 'DD-12',
    title: 'Oversized description or invalid document ID',
    collection: 'projects',
    operation: 'create',
    actor: 'member_owner',
    expected: 'DENY',
    payloadSummary: 'description length > 2000 chars or recentUpdates.size() > 100'
  },

  // Positive Functional Paths (ALL MUST ALLOW)
  {
    id: 'POS-01',
    title: 'Verified user creating own member profile',
    collection: 'users',
    operation: 'create',
    actor: 'member_owner',
    expected: 'ALLOW',
    payloadSummary: 'Valid UserProfile with role: "member" and request.time timestamps'
  },
  {
    id: 'POS-02',
    title: 'Verified owner creating and updating own project',
    collection: 'projects',
    operation: 'create',
    actor: 'member_owner',
    expected: 'ALLOW',
    payloadSummary: 'Valid ProjectRecord with ownerId == auth.uid and bounded fields'
  },
  {
    id: 'POS-03',
    title: 'Verified owner appending immutable history log',
    collection: 'historyLogs',
    operation: 'create',
    actor: 'member_owner',
    expected: 'ALLOW',
    payloadSummary: 'Valid HistoryLogRecord with allowed actionType and request.time'
  },
  {
    id: 'POS-04',
    title: 'Bootstrapped admin listing all projects and history logs',
    collection: 'historyLogs',
    operation: 'list',
    actor: 'bootstrapped_admin',
    expected: 'ALLOW',
    payloadSummary: 'jonskichanel@gmail.com (email_verified == true) listing all workspace logs'
  }
];
