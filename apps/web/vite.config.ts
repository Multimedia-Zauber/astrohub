import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react(), {
    name: 'astrohub-offline',
    generateBundle(_, bundle) {
      const files = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', ...Object.keys(bundle).map(k=>'/'+k)];
      const version = Object.keys(bundle).join('|');
      this.emitFile({type:'asset',fileName:'sw.js',source:
        'const CACHE=' + JSON.stringify('astrohub-' + version) + ';const FILES=' + JSON.stringify(files) + ';\n' +
        "self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES))));\n" +
        "self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('astrohub-')&&k!==CACHE).map(k=>caches.delete(k))))));\n" +
        "self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/data/')||u.pathname.startsWith('/v1/')||u.pathname==='/health')return;if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match('/index.html')));return;}if(FILES.includes(u.pathname))e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));});"
      });
    }
  }],
  server: { host: '127.0.0.1', port: 5173, proxy: { '/data': 'http://127.0.0.1:8090' } },
});
