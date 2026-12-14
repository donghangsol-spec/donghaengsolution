// =====================================================================
// 업무일지(복지사랑·요양사랑) 연결
// 업무일지는 이제 이 사이트 안(/worklog)에 있어서 로그인이 자동으로 함께 쓰인다
// (같은 주소라 같은 로그인 정보를 공유). 예전 Netlify 주소로 된 링크가 남아 있으면
// 이 사이트의 /worklog로 바꿔서 연다. 로그인 정보는 어디에도 넘기지 않는다.
// =====================================================================
(function () {
  var OLD = "https://sparkling-taffy-5c0f66.netlify.app";
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href^="' + OLD + '"]') : null;
    if (!a) return;
    e.preventDefault();
    var path = a.getAttribute("href").slice(OLD.length).replace(/^\/+/, "");
    var url = "/worklog/" + path;
    if (a.target === "_blank") window.open(url, "_blank", "noopener");
    else window.location.href = url;
  }, true);
})();
