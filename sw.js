// ทำให้แอปเปิดได้ตอนไม่มีเน็ต: เก็บไฟล์ทั้งหมดไว้ในเครื่องตั้งแต่เปิดครั้งแรก
//
// *** แก้ไฟล์ใดในแอปแล้ว ต้องเปลี่ยนเลข VERSION ทุกครั้ง ***
// ไม่อย่างนั้นมือถือจะใช้ไฟล์เก่าต่อไป (เลขนี้ไม่เกี่ยวกับข้อมูลที่จดไว้ ข้อมูลไม่หาย)
const VERSION = '1';

const PREFIX = 'site-expenses-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'manifest.json',
  'lib/xlsx.mini.min.js',
  'lib/jspdf.umd.min.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' = โหลดจากโฮสต์จริง ไม่เอาไฟล์เก่าที่เบราว์เซอร์จำไว้
  const requests = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(requests))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  // ลบเฉพาะแคชรุ่นเก่าของแอปนี้ ไม่แตะแคชของเว็บอื่นที่อยู่โฮสต์เดียวกัน
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(
        names.filter((name) => name.startsWith(PREFIX) && name !== CACHE)
          .map((name) => caches.delete(name))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.open(CACHE)
      .then((cache) => cache.match(event.request, { ignoreSearch: true }))
      .then((saved) => saved || fetch(event.request))
  );
});
