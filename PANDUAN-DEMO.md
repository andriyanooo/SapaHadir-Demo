# SapaHadir versi demo

Pasang di server terpisah dari aplikasi asli, dengan HTTPS.

Build: `npm install --include=dev && npm run build`
Jalankan: `npm start`

Variabel (isi sebelum build):

    NODE_ENV=production
    DEMO_MODE=true
    VITE_DEMO_MODE=true
    SESSION_SECRET=(teks acak panjang)
    COOKIE_SECURE=true
    DATA_DIR=./data-demo

Data direset saat server dinyalakan dan tiap 6 jam.
