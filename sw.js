const CACHE="kp-pwa-v5";
const ASSETS=["./", "./index.html", "./app.js", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./findings/BF.png", "./findings/RO.png", "./findings/SCH.png", "./findings/UK.png", "./findings/DD-M1.png", "./findings/DD-M2.png", "./findings/DD-M3.png", "./findings/DD-M4.png", "./findings/DD-M4.1.png", "./findings/DD-M0.png", "./findings/DS.png", "./findings/DUN.png", "./findings/HK.png", "./findings/HS.png", "./findings/HSA.png", "./findings/KV.png", "./findings/SBD.png", "./findings/SBU.png", "./findings/SG.png", "./findings/WLD.png", "./findings/KF.png", "./findings/UE.png", "./findings/K.png", "./findings/V.png", "./findings/C.png", "./findings/X.png"];
self.addEventListener("install",e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(CACHE);
    await c.addAll(ASSETS);
    self.skipWaiting();
  })());
});
self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)));
    self.clients.claim();
  })());
});
self.addEventListener("fetch",e=>{
  e.respondWith((async()=>{
    const cached=await caches.match(e.request);
    if(cached) return cached;
    try{
      const res=await fetch(e.request);
      if(e.request.method==="GET" && new URL(e.request.url).origin===location.origin){
        const c=await caches.open(CACHE);
        c.put(e.request,res.clone());
      }
      return res;
    }catch{
      if(e.request.mode==="navigate") return caches.match("./index.html");
      throw;
    }
  })());
});
