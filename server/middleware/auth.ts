import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { AdminPermissionKey, AdminPermissions, AdminRole } from '../../src/types/smm.ts';
import {
  createDefaultAdminPermissions,
  createFullOwnerPermissions,
  hasAdminPermission,
  isSessionExpired,
  sanitizePermissionsForAdmin,
} from '../../src/utils/rbac.ts';
import {
  adminAuth,
  adminDb,
  ensureUserAndAdminBootstrap,
  firebaseConfig,
  isFirestoreDatabaseNotFoundError,
  isIamPermissionError,
  isOwnerEmailMatch,
} from '../firebaseAdmin.ts';
import { isQuotaExceededError } from '../../src/utils/catalogCache.ts';

const STANDING_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const STANDING_STALE_MAX_MS = 60 * 60 * 1000; // 60 minutes stale fallback on quota errors

interface CachedUserStanding {
  suspended: boolean;
  updatedAt: number;
}

interface CachedAdminStanding {
  isAdmin: boolean;
  role: AdminRole;
  permissions: AdminPermissions;
  suspended: boolean;
  emailLower: string;
  updatedAt: number;
}

const userStandingCache = new Map<string, CachedUserStanding>();
const adminStandingCache = new Map<string, CachedAdminStanding>();
const bootstrappedOwnerUids = new Set<string>();

export function invalidateUserStandingCache(uid?: string): void {
  if (!uid) {
    userStandingCache.clear();
    return;
  }
  userStandingCache.delete(uid);
}

export function invalidateAdminStandingCache(uidOrEmail?: string): void {
  if (!uidOrEmail) {
    adminStandingCache.clear();
    return;
  }
  const norm = uidOrEmail.trim().toLowerCase();
  adminStandingCache.delete(uidOrEmail);
  for (const [key, entry] of adminStandingCache.entries()) {
    if (key === uidOrEmail || key.startsWith(`${uidOrEmail}:`) || entry.emailLower === norm) {
      adminStandingCache.delete(key);
    }
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: DecodedIdToken;
  authToken?: string;
  isAdmin?: boolean;
  adminRole?: AdminRole;
  adminPermissions?: AdminPermissions;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

interface FirestoreRestDoc {
  fields?: Record<string, {
    stringValue?: string;
    booleanValue?: boolean;
    mapValue?: { fields?: Record<string, { booleanValue?: boolean }> };
  }>;
}

export async function fetchFirestoreDocViaCallerToken(
  collectionPath: string,
  docId: string,
  bearerToken: string
): Promise<{ ok: true; exists: boolean; doc?: FirestoreRestDoc } | { ok: false; status: number }> {
  const dbId = firebaseConfig.firestoreDatabaseId?.trim() || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/${collectionPath}/${encodeURIComponent(docId)}`;

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${bearerToken}`,
      Accept: 'application/json',
    },
  });

  if (res.status === 404) {
    return { ok: true, exists: false };
  }
  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const doc = (await res.json()) as FirestoreRestDoc;
  return { ok: true, exists: true, doc };
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Missing Authorization Bearer token.' });
    return;
  }
  try {
    // Do NOT pass checkRevoked=true — revocation check requires Firebase Auth Viewer IAM
    // which is unavailable on Starter Tier runtimes.
    const decoded = await adminAuth.verifyIdToken(token);
    req.authUser = decoded;
    req.authToken = token;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase ID token. Please sign in again.' });
  }
}

export async function requireActiveUser(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, async () => {
    const decoded = req.authUser!;
    if (isOwnerEmailMatch(decoded)) {
      next();
      return;
    }

    const now = Date.now();
    const cached = userStandingCache.get(decoded.uid);
    if (cached && now - cached.updatedAt < STANDING_CACHE_TTL_MS) {
      if (cached.suspended) {
        res.status(403).json({ error: 'Account is suspended. Contact support.' });
        return;
      }
      next();
      return;
    }

    try {
      const userSnap = await adminDb.collection('users').doc(decoded.uid).get();
      const suspended = Boolean(userSnap.exists && userSnap.data()?.status === 'Suspended');
      userStandingCache.set(decoded.uid, { suspended, updatedAt: now });
      if (suspended) {
        res.status(403).json({ error: 'Account is suspended. Contact support.' });
        return;
      }
      next();
    } catch (err) {
      if (isQuotaExceededError(err) && cached && now - cached.updatedAt < STANDING_STALE_MAX_MS) {
        if (cached.suspended) {
          res.status(403).json({ error: 'Account is suspended. Contact support.' });
          return;
        }
        next();
        return;
      }
      if (isIamPermissionError(err) && req.authToken) {
        try {
          const restUser = await fetchFirestoreDocViaCallerToken('users', decoded.uid, req.authToken);
          const suspended = Boolean(
            restUser.ok && restUser.exists && restUser.doc?.fields?.status?.stringValue === 'Suspended'
          );
          if (restUser.ok) {
            userStandingCache.set(decoded.uid, { suspended, updatedAt: now });
          }
          if (suspended) {
            res.status(403).json({ error: 'Account is suspended. Contact support.' });
            return;
          }
          next();
          return;
        } catch {
          // Fall through to 503 if REST verification itself fails
        }
      }
      if (isQuotaExceededError(err)) {
        res.status(429).json({
          error: 'QUOTA_EXCEEDED',
          message: 'Firestore read quota exceeded. Please try again shortly.',
        });
        return;
      }
      if (isFirestoreDatabaseNotFoundError(err)) {
        res.status(503).json({
          error: 'FIRESTORE_NOT_CREATED',
          message: `Firestore database has not been created yet in Firebase project "${firebaseConfig.projectId}". Create it in Firebase Console -> Build -> Firestore Database.`,
        });
        return;
      }
      if (isIamPermissionError(err)) {
        res.status(503).json({
          error: 'SERVER_IAM_REQUIRED',
          message:
            'Server-side Firestore access failed with PERMISSION_DENIED. Upgrade the Firebase project or grant IAM roles to the runtime service account.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to verify user account standing.' });
    }
  });
}

export async function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuth(req, res, async () => {
    const decoded = req.authUser!;
    if (decoded.email_verified !== true) {
      res.status(403).json({ error: 'Verified email is required for administrator access.' });
      return;
    }

    const normEmail = (decoded.email || '').trim().toLowerCase();
    const sessionDuration = '7d' as const;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const authTime = decoded.auth_time || decoded.iat || 0;
    if (isSessionExpired(authTime, nowSeconds, sessionDuration)) {
      res.status(401).json({
        error: 'ADMIN_SESSION_EXPIRED',
        message: 'Admin session expired after 7 days. Please sign in again.',
      });
      return;
    }

    // Fast path: verified owner email requires ZERO Firestore reads on repeat actions (Test / Refresh / etc.)
    if (isOwnerEmailMatch(decoded)) {
      if (!bootstrappedOwnerUids.has(decoded.uid)) {
        bootstrappedOwnerUids.add(decoded.uid);
        void ensureUserAndAdminBootstrap(decoded).catch(() => {
          bootstrappedOwnerUids.delete(decoded.uid);
        });
      }
      req.isAdmin = true;
      req.adminRole = 'owner';
      req.adminPermissions = createFullOwnerPermissions();
      next();
      return;
    }

    // Cached standing for non-owner admins (10m TTL, invalidated on any team change)
    const nowMs = Date.now();
    const cacheKey = `${decoded.uid}:${normEmail}`;
    const cached = adminStandingCache.get(cacheKey);
    if (cached && nowMs - cached.updatedAt < STANDING_CACHE_TTL_MS) {
      if (!cached.isAdmin) {
        res.status(403).json({ error: 'Administrator privileges required.' });
        return;
      }
      if (cached.suspended) {
        res.status(403).json({ error: 'Your administrator access has been suspended by the Owner.' });
        return;
      }
      req.isAdmin = true;
      req.adminRole = cached.role;
      req.adminPermissions = cached.permissions;
      next();
      return;
    }

    try {
      const [emailAdminSnap, uidAdminSnap] = await Promise.all([
        normEmail ? adminDb.collection('admins').doc(normEmail).get() : Promise.resolve(null),
        adminDb.collection('admins').doc(decoded.uid).get(),
      ]);
      const adminSnap = emailAdminSnap && emailAdminSnap.exists ? emailAdminSnap : uidAdminSnap;

      if (!adminSnap.exists) {
        const boot = await ensureUserAndAdminBootstrap(decoded);
        if (!boot.isAdmin) {
          adminStandingCache.set(cacheKey, {
            isAdmin: false,
            role: 'user',
            permissions: sanitizePermissionsForAdmin(null),
            suspended: false,
            emailLower: normEmail,
            updatedAt: nowMs,
          });
          res.status(403).json({ error: 'Administrator privileges required.' });
          return;
        }
        adminStandingCache.set(cacheKey, {
          isAdmin: true,
          role: boot.role,
          permissions: boot.permissions,
          suspended: false,
          emailLower: normEmail,
          updatedAt: nowMs,
        });
        req.isAdmin = true;
        req.adminRole = boot.role;
        req.adminPermissions = boot.permissions;
        next();
        return;
      }

      const adminData = adminSnap.data()!;
      if (adminData.status === 'Suspended') {
        adminStandingCache.set(cacheKey, {
          isAdmin: true,
          role: 'admin',
          permissions: sanitizePermissionsForAdmin(null),
          suspended: true,
          emailLower: normEmail,
          updatedAt: nowMs,
        });
        res.status(403).json({ error: 'Your administrator access has been suspended by the Owner.' });
        return;
      }

      const resolvedPerms =
        adminData.permissions && typeof adminData.permissions === 'object'
          ? sanitizePermissionsForAdmin(adminData.permissions)
          : createDefaultAdminPermissions();

      adminStandingCache.set(cacheKey, {
        isAdmin: true,
        role: 'admin',
        permissions: resolvedPerms,
        suspended: false,
        emailLower: normEmail,
        updatedAt: nowMs,
      });

      req.isAdmin = true;
      req.adminRole = 'admin';
      req.adminPermissions = resolvedPerms;
      next();
    } catch (err) {
      if (isQuotaExceededError(err) && cached && nowMs - cached.updatedAt < STANDING_STALE_MAX_MS) {
        if (!cached.isAdmin) {
          res.status(403).json({ error: 'Administrator privileges required.' });
          return;
        }
        if (cached.suspended) {
          res.status(403).json({ error: 'Your administrator access has been suspended by the Owner.' });
          return;
        }
        req.isAdmin = true;
        req.adminRole = cached.role;
        req.adminPermissions = cached.permissions;
        next();
        return;
      }

      // Starter Tier / missing server IAM fallback: verify caller's own
      // admins/{email} document via Firestore REST using the caller's own Firebase ID token.
      if (isIamPermissionError(err) && req.authToken) {
        try {
          let adminRest = normEmail
            ? await fetchFirestoreDocViaCallerToken('admins', normEmail, req.authToken)
            : ({ ok: true, exists: false } as const);
          if (!adminRest.ok || !adminRest.exists || !adminRest.doc?.fields) {
            const uidRest = await fetchFirestoreDocViaCallerToken('admins', decoded.uid, req.authToken).catch(
              () => ({ ok: false as const, status: 500 })
            );
            if (uidRest.ok && uidRest.exists && uidRest.doc?.fields) {
              adminRest = uidRest;
            }
          }
          if (!adminRest.ok || !adminRest.exists || !adminRest.doc?.fields) {
            res.status(403).json({
              error: 'Administrator privileges required.',
              message: !adminRest.ok
                ? `Could not verify administrator record (Firestore status ${adminRest.status}).`
                : 'No active administrator record found for this account.',
            });
            return;
          }

          const fields = adminRest.doc.fields;
          if (fields.status?.stringValue === 'Suspended') {
            adminStandingCache.set(cacheKey, {
              isAdmin: true,
              role: 'admin',
              permissions: sanitizePermissionsForAdmin(null),
              suspended: true,
              emailLower: normEmail,
              updatedAt: nowMs,
            });
            res.status(403).json({ error: 'Your administrator access has been suspended by the Owner.' });
            return;
          }

          const rawPermFields = fields.permissions?.mapValue?.fields;
          let resolvedPerms: AdminPermissions;
          if (rawPermFields) {
            const parsedPerms: Record<string, boolean> = {};
            for (const [k, v] of Object.entries(rawPermFields)) {
              parsedPerms[k] = Boolean(v?.booleanValue);
            }
            resolvedPerms = sanitizePermissionsForAdmin(parsedPerms);
          } else {
            resolvedPerms = createDefaultAdminPermissions();
          }

          adminStandingCache.set(cacheKey, {
            isAdmin: true,
            role: 'admin',
            permissions: resolvedPerms,
            suspended: false,
            emailLower: normEmail,
            updatedAt: nowMs,
          });

          req.isAdmin = true;
          req.adminRole = 'admin';
          req.adminPermissions = resolvedPerms;
          next();
          return;
        } catch {
          // Fall through to 503 if REST verification cannot be reached
        }
      }

      if (isFirestoreDatabaseNotFoundError(err)) {
        res.status(503).json({
          error: 'FIRESTORE_NOT_CREATED',
          message: `Firestore database has not been created yet in Firebase project "${firebaseConfig.projectId}". Create it in Firebase Console -> Build -> Firestore Database.`,
        });
        return;
      }
      if (isIamPermissionError(err)) {
        res.status(503).json({
          error: 'SERVER_IAM_REQUIRED',
          message:
            'Server-side Firestore access failed with PERMISSION_DENIED. Grant IAM roles to the runtime service account.',
        });
        return;
      }
      res.status(500).json({ error: 'Failed to verify administrator standing.' });
    }
  });
}

export async function requireOwner(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAdmin(req, res, async () => {
    if (req.adminRole !== 'owner') {
      res.status(403).json({ error: 'Only the Owner can perform this action.' });
      return;
    }
    next();
  });
}

export function requirePermission(permission: AdminPermissionKey) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    await requireAdmin(req, res, async () => {
      if (!hasAdminPermission(req.adminRole, req.adminPermissions, permission)) {
        res.status(403).json({
          error: 'INSUFFICIENT_PERMISSION',
          message: `Missing required permission: ${permission}.`,
        });
        return;
      }
      next();
    });
  };
}
