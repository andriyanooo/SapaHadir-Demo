import path from 'path';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import { createServer as createViteServer } from 'vite';
import { demoGuard } from './server/demo';
import { createApiRouter } from './server/apiRouter';
import { cleanupExpiredPhotos, loadStore, resetDemoStore, saveStore } from './server/store';

dotenv.config();

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  // Production must supply a strong signing secret; refuse to run otherwise
  // (falling back to a value derived from the folder path is guessable).
  if (isProd && !process.env.SESSION_SECRET) {
    throw new Error(
      'Variabel lingkungan SESSION_SECRET wajib diisi saat mode production. ' +
        'Tetapkan nilai rahasia acak yang kuat sebelum menjalankan server.'
    );
  }

  // Ensure store initializes cleanly on boot
  if (process.env.DEMO_MODE === 'true') {
    resetDemoStore();
    setInterval(resetDemoStore, 6 * 60 * 60 * 1000).unref();
  } else {
    loadStore();
  }

  app.set('trust proxy', 1);
  app.use(
    helmet({
      // 'strict-origin-when-cross-origin' lets tile servers (OpenStreetMap)
      // receive a minimal Referer so they do not block tile requests.
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: false, // Allows Vite dev modules, Leaflet tiles & inline font styles cleanly
      crossOriginEmbedderPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '8mb' }));

  app.use('/api', demoGuard, createApiRouter());

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SapaHadir berjalan pada http://localhost:${port}`);
  });

  // Pemeliharaan terjadwal harian: backup otomatis store.json, Alpa tak usah
  // di-ulang (loadStore sudah menjalankan sweep sekali), dan pembersihan foto
  // yang kedaluwarsa. Menjalankan setiap 6 jam cukup; operasi idempoten.
  const RUN_MAINT_INTERVAL_MS = 6 * 60 * 60 * 1000;
  const runMaintenance = () => {
    try {
      const store = loadStore();
      // Pembersihan foto kedaluwarsa yang terjadwal otomatis.
      const removed = cleanupExpiredPhotos(store);
      if (removed > 0) {
        saveStore(store);
        console.log(`[SapaHadir] Pembersihan fotо terjadwal: ${removed} foto dihapus.`);
      }
    } catch (err) {
      console.error('Gagal menjalankan pemeliharaan terjadwal:', err);
    }
  };
  // Jalankan sekali sesaat setelah boot (memastikan backup harian & pembersihan).
  setTimeout(runMaintenance, 3000);
  const maintenanceTimer = setInterval(runMaintenance, RUN_MAINT_INTERVAL_MS);
  maintenanceTimer.unref?.();
}

startServer().catch((err) => {
  console.error('Gagal menjalankan server SapaHadir:', err);
  process.exit(1);
});
