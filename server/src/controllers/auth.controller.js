import { issueCsrfToken } from "../middleware/csrf.js";
import * as authService from "../services/auth.service.js";
import { contextFrom } from "../services/context.js";

export async function login(req, res) {
  const result = await authService.login(req.validated.body, res, contextFrom(req));
  res.json(result);
}

export async function refresh(req, res) {
  const result = await authService.refresh(req.cookies?.[authService.REFRESH_COOKIE], res, contextFrom(req));
  res.json(result);
}

export async function logout(req, res) {
  await authService.logout(req.cookies?.[authService.REFRESH_COOKIE], res, contextFrom(req));
  res.json({ ok: true });
}

export async function me(req, res) {
  issueCsrfToken(res);
  res.json({ user: authService.publicUser(req.user) });
}

export async function changePassword(req, res) {
  const session = await authService.changeOwnPassword(req.user.id, req.validated.body, res, contextFrom(req));
  res.json({ ok: true, ...session });
}
