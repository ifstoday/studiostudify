/* Studio Studify service worker.
   Ganti nomor versi V setiap kali kamu mengubah file yang di-cache supaya pengguna dapat versi terbaru. */
const V='studify-v4';
const CORE=['./','index.html','manifest.json','icon-192.png','icon-512.png'];
const AUDIO=['audio/rain_sound.mp3','audio/library_sound.mp3','audio/cafe_sound.mp3'];

self.addEventListener('install',e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(V);
    await c.addAll(CORE);
    await Promise.allSettled(AUDIO.map(u=>c.add(u))); // kalau file audio belum ada, tidak menggagalkan install
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==V)await caches.delete(k);
    await self.clients.claim();
  })());
});

async function ranged(req){
  const hit=await (await caches.open(V)).match(req.url);
  if(!hit)return fetch(req);
  const buf=await hit.arrayBuffer(),len=buf.byteLength,m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||'');
  let s=0,end=len-1;
  if(m){
    if(m[1]){s=+m[1];if(m[2])end=+m[2]}
    else if(m[2]){s=Math.max(0,len-+m[2])}
  }
  end=Math.min(end,len-1);
  return new Response(buf.slice(s,end+1),{status:206,statusText:'Partial Content',headers:{
    'Content-Type':hit.headers.get('Content-Type')||'audio/mpeg',
    'Content-Range':'bytes '+s+'-'+end+'/'+len,
    'Content-Length':String(end-s+1)
  }});
}

self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET')return;
  const u=new URL(r.url);

  // Halaman utama: coba internet dulu (supaya update cepat), kalau offline pakai cache
  if(r.mode==='navigate'){
    e.respondWith(fetch(r).then(res=>{
      if(res.ok){const cp=res.clone();caches.open(V).then(c=>c.put('index.html',cp))}
      return res;
    }).catch(()=>caches.match('index.html')));
    return;
  }

  // Hanya file sendiri + Google Fonts. Spotify/YouTube dibiarkan lewat internet.
  const font=/(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname);
  if(u.origin!==location.origin&&!font)return;

  if(r.headers.has('range')){e.respondWith(ranged(r));return}

  e.respondWith(caches.match(r).then(hit=>{
    const net=fetch(r).then(res=>{
      if(res.ok||res.type==='opaque'){const cp=res.clone();caches.open(V).then(c=>c.put(r,cp))}
      return res;
    }).catch(()=>hit||Response.error());
    if(hit){e.waitUntil(net.catch(()=>{}));return hit}
    return net;
  }));
});

self.addEventListener('notificationclick',e=>{
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l[0]?l[0].focus():self.clients.openWindow('./')));
});
