/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-25ee6505'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "thunder.mp3",
    "revision": "67dc9b2ae9d304542720a2afe6b33444"
  }, {
    "url": "rain.mp3",
    "revision": "c64852b8311545e7a2b790c5e19663dc"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "408ae16f3540fa2c1053057119fd3355"
  }, {
    "url": "pwa-512x512.png",
    "revision": "ec236090df1f104ace42ef260c9756d5"
  }, {
    "url": "pwa-192x192.png",
    "revision": "eb6d1223d10b44eed0b4bc4d07d553c6"
  }, {
    "url": "og-banner.png",
    "revision": "af14e78c774d75e837a836386aa8c2fa"
  }, {
    "url": "index.html",
    "revision": "91cf683bbcf500b5083df459c19e98ec"
  }, {
    "url": "icons.svg",
    "revision": "3b4fcfcf393eca4d264dca4a4663bc37"
  }, {
    "url": "favicon.svg",
    "revision": "7e840862161341271697daa99a40d76b"
  }, {
    "url": "brand-art.jpg",
    "revision": "2021481a070c10e51df9997af3cc12a9"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "742d10903a4bafa84beaee7f3fe2e7bb"
  }, {
    "url": "assets/zh-CN-CDfXRmje.js",
    "revision": null
  }, {
    "url": "assets/ZenCinemaModal-CasSfpqu.js",
    "revision": null
  }, {
    "url": "assets/zap-Cf5irLe7.js",
    "revision": null
  }, {
    "url": "assets/workbox-window.prod.es5-Bd17z0YL.js",
    "revision": null
  }, {
    "url": "assets/users-CJ4oOl9g.js",
    "revision": null
  }, {
    "url": "assets/ur-CiV61Z2M.js",
    "revision": null
  }, {
    "url": "assets/triangle-alert-C92-mMEO.js",
    "revision": null
  }, {
    "url": "assets/trash-Dm9yjkLZ.js",
    "revision": null
  }, {
    "url": "assets/ThanosAshBurn-DUDZUnFd.js",
    "revision": null
  }, {
    "url": "assets/SoundscapeMixerModal-CtwO9pdx.js",
    "revision": null
  }, {
    "url": "assets/SoulAchievementsSection-CMOXvJ7m.js",
    "revision": null
  }, {
    "url": "assets/shield-check-E7eWdvYU.js",
    "revision": null
  }, {
    "url": "assets/ShareModal-CRyzgOr2.js",
    "revision": null
  }, {
    "url": "assets/ru-CQiHwBmE.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-hePW80VL.js",
    "revision": null
  }, {
    "url": "assets/ReportModal-CHlr3AiE.js",
    "revision": null
  }, {
    "url": "assets/PublicProfileModal-BDs3v9_p.js",
    "revision": null
  }, {
    "url": "assets/pt-BR-Cqx_GdlH.js",
    "revision": null
  }, {
    "url": "assets/play-DfnIb9gD.js",
    "revision": null
  }, {
    "url": "assets/MyEchoModal-DysQnlfE.js",
    "revision": null
  }, {
    "url": "assets/moon-AYhuVCkp.js",
    "revision": null
  }, {
    "url": "assets/message-square-B0PhWqpF.js",
    "revision": null
  }, {
    "url": "assets/lock-YlH-3HJ9.js",
    "revision": null
  }, {
    "url": "assets/ko-Ct1TputI.js",
    "revision": null
  }, {
    "url": "assets/jsx-dev-runtime-krYuaM5H.js",
    "revision": null
  }, {
    "url": "assets/ja-TpDSKb8e.js",
    "revision": null
  }, {
    "url": "assets/it-BPtIc4Ua.js",
    "revision": null
  }, {
    "url": "assets/InstallAppModal-CdZ4m0Sn.js",
    "revision": null
  }, {
    "url": "assets/index-DrW-5OXh.css",
    "revision": null
  }, {
    "url": "assets/index-DPZR6Rob.js",
    "revision": null
  }, {
    "url": "assets/image-NMN2sR4Q.js",
    "revision": null
  }, {
    "url": "assets/id-DTXO1GFK.js",
    "revision": null
  }, {
    "url": "assets/hi-D-a0hzCz.js",
    "revision": null
  }, {
    "url": "assets/fr-Cn6iHBqH.js",
    "revision": null
  }, {
    "url": "assets/eye-C_UIYzCk.js",
    "revision": null
  }, {
    "url": "assets/es-C0kbbJ7i.js",
    "revision": null
  }, {
    "url": "assets/EchoComposer-DJkrucA6.js",
    "revision": null
  }, {
    "url": "assets/download-CVnl_n-S.js",
    "revision": null
  }, {
    "url": "assets/de-BjmJ9ma9.js",
    "revision": null
  }, {
    "url": "assets/corner-down-right-DYQuzBM-.js",
    "revision": null
  }, {
    "url": "assets/confetti.module-75bydEUS.js",
    "revision": null
  }, {
    "url": "assets/CommentsDrawer-CnBN2Psg.js",
    "revision": null
  }, {
    "url": "assets/circle-check-DLvmcMJ4.js",
    "revision": null
  }, {
    "url": "assets/circle-alert-Do6eb5Rf.js",
    "revision": null
  }, {
    "url": "assets/chevron-right-CkY4y4YY.js",
    "revision": null
  }, {
    "url": "assets/CatharsisRitualModal-DPrL9P6G.js",
    "revision": null
  }, {
    "url": "assets/bn-CdSA5c0w.js",
    "revision": null
  }, {
    "url": "assets/BeerEasterEggModal-D5e_IwWa.js",
    "revision": null
  }, {
    "url": "assets/arrow-left-DV36ctPu.js",
    "revision": null
  }, {
    "url": "assets/ar-BQHzaGeH.js",
    "revision": null
  }, {
    "url": "assets/AdminDashboardModal-Dx9t7HRT.js",
    "revision": null
  }, {
    "url": "assets/AboutModal-CWePiQ4Y.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "742d10903a4bafa84beaee7f3fe2e7bb"
  }, {
    "url": "brand-art.jpg",
    "revision": "2021481a070c10e51df9997af3cc12a9"
  }, {
    "url": "favicon.svg",
    "revision": "7e840862161341271697daa99a40d76b"
  }, {
    "url": "icons.svg",
    "revision": "3b4fcfcf393eca4d264dca4a4663bc37"
  }, {
    "url": "og-banner.png",
    "revision": "af14e78c774d75e837a836386aa8c2fa"
  }, {
    "url": "pwa-192x192.png",
    "revision": "eb6d1223d10b44eed0b4bc4d07d553c6"
  }, {
    "url": "pwa-512x512.png",
    "revision": "ec236090df1f104ace42ef260c9756d5"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "408ae16f3540fa2c1053057119fd3355"
  }, {
    "url": "rain.mp3",
    "revision": "c64852b8311545e7a2b790c5e19663dc"
  }, {
    "url": "thunder.mp3",
    "revision": "67dc9b2ae9d304542720a2afe6b33444"
  }, {
    "url": "manifest.webmanifest",
    "revision": "f49d02185ef4363e650763cd22140568"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/echoes/index.html"), {
    denylist: [/^\/api/]
  }));
  workbox.registerRoute(({
    url
  }) => /^\/api\/(admin|presence|my-echo|profiles|soul-connections|moments)/.test(url.pathname), new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(({
    url
  }) => url.pathname.startsWith("/api/"), new workbox.NetworkFirst({
    "cacheName": "api-runtime-cache",
    "networkTimeoutSeconds": 4,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 300
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(({
    url
  }) => url.origin.includes("onrender.com") && /^\/api\/(admin|presence|my-echo|profiles|soul-connections|moments)/.test(url.pathname), new workbox.NetworkOnly(), 'GET');
  workbox.registerRoute(({
    url
  }) => url.origin.includes("onrender.com") && url.pathname.startsWith("/api/"), new workbox.NetworkFirst({
    "cacheName": "render-runtime-cache",
    "networkTimeoutSeconds": 4,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 50,
      maxAgeSeconds: 300
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 20,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
