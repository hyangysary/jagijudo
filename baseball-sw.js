/* 향기살이 자기주도학습관 숫자야구 — PWA 설치 조건 충족용 최소 서비스 워커
 *
 * 오프라인 캐시는 하지 않는다. 실시간 2인 대전은 네트워크가 있어야 하고,
 * 낡은 HTML·스크립트·API 응답이 남지 않도록 모든 요청을 그대로 네트워크로 보낸다.
 * (특히 /api/* 는 캐시하지 않는다.)
 */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', function () {
  // 단순 패스스루: respondWith 를 호출하지 않으므로 브라우저가 네트워크로 바로 요청한다.
  // 캐시(caches)도 쓰지 않는다.
});
