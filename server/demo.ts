import type { NextFunction, Request, Response } from 'express';

// Aksi yang boleh dicoba. Semua perubahan lain ditolak di mode demo.
const ALLOWED = [
  /^\/auth\/(login|refresh|logout)$/,
  /^\/me\/privacy-consent$/,
  /^\/attendance\/check-(in|out)$/,
  /^\/leaves(\/[^/]+\/cancel)?$/,
  /^\/corrections$/,
  /^\/admin\/(leaves|corrections)\/[^/]+\/review$/,
  /^\/admin\/attendance\/[^/]+\/review-offsite$/,
];

export function demoGuard(req: Request, res: Response, next: NextFunction): void {
  const readOnly = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (process.env.DEMO_MODE !== 'true' || readOnly || ALLOWED.some((r) => r.test(req.path))) {
    next();
    return;
  }
  const message = 'Fitur ini dinonaktifkan di versi demo.';
  res.status(403).json({ error: message, message });
}
