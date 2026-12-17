import { Router } from "express";
import { config } from "../config.mjs";
import { getPool } from "../db.mjs";
import {
  asyncHandler,
  clearSessionCookie,
  createSession,
  getCurrentUserFromRequest,
  hashPassword,
  isLegacyPasswordHash,
  mapUser,
  normalizeText,
  normalizeUsername,
  requireAuth,
  sendError,
  setSessionCookie,
  USER_SQL,
  verifyPassword,
} from "../helpers.mjs";

export const authRouter = Router();

// Límite de intentos fallidos por IP + usuario (en memoria): tras
// MAX_FAILED_ATTEMPTS fallos, se bloquea hasta que pase LOCK_WINDOW_MS.
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_WINDOW_MS = 15 * 60 * 1000;
const failedAttempts = new Map();

const attemptKey = (req, username) => `${req.ip}|${username.toLowerCase()}`;

const getLockRemainingMs = (key) => {
  const entry = failedAttempts.get(key);
  if (!entry) return 0;
  const elapsed = Date.now() - entry.firstFailureAt;
  if (elapsed > LOCK_WINDOW_MS) {
    failedAttempts.delete(key);
    return 0;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS ? LOCK_WINDOW_MS - elapsed : 0;
};

const registerFailure = (key) => {
  const entry = failedAttempts.get(key);
  if (!entry || Date.now() - entry.firstFailureAt > LOCK_WINDOW_MS) {
    failedAttempts.set(key, { count: 1, firstFailureAt: Date.now() });
  } else {
    entry.count += 1;
  }
};

setInterval(() => {
  for (const key of failedAttempts.keys()) getLockRemainingMs(key);
}, LOCK_WINDOW_MS).unref();

authRouter.post(
  "/login",
  asyncHandler(async (req, res) => {
    const username = normalizeUsername(req.body?.username);
    const password = normalizeText(req.body?.password);

    if (!username || !password) {
      return sendError(res, 400, "Usuario y contraseña son obligatorios");
    }

    const key = attemptKey(req, username);
    const lockMs = getLockRemainingMs(key);
    if (lockMs > 0) {
      const minutes = Math.ceil(lockMs / 60000);
      return sendError(
        res,
        429,
        `Demasiados intentos fallidos. Intenta de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
      );
    }

    const [rows] = await getPool().query(
      `${USER_SQL} WHERE LOWER(u.nombre_usuario) = LOWER(?) LIMIT 1`,
      [username],
    );

    const userRow = rows[0];
    if (!userRow || !userRow.activo || !verifyPassword(password, userRow.hash_contrasena)) {
      registerFailure(key);
      return sendError(res, 401, "Credenciales inválidas");
    }

    failedAttempts.delete(key);

    // Migra el hash antiguo (SHA-256 sin sal) al formato con sal.
    if (isLegacyPasswordHash(userRow.hash_contrasena)) {
      await getPool().query(
        "UPDATE usuarios SET hash_contrasena = ? WHERE id = ?",
        [hashPassword(password), userRow.id],
      );
    }

    const { sessionId, expiraEn } = await createSession(userRow.id);
    setSessionCookie(res, sessionId, expiraEn);
    res.json({ user: mapUser(userRow) });
  }),
);

authRouter.get(
  "/me",
  asyncHandler(async (req, res) => {
    const user = await getCurrentUserFromRequest(req);
    if (!user) {
      clearSessionCookie(res);
      return res.json({ user: null });
    }

    res.json({ user });
  }),
);

authRouter.post(
  "/logout",
  requireAuth,
  asyncHandler(async (req, res) => {
    const sessionId = req.cookies?.[config.sessionCookieName];
    if (sessionId) {
      await getPool().query("DELETE FROM sesiones WHERE id = ?", [sessionId]);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  }),
);
