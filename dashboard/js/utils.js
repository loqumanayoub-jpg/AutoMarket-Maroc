(function (global) {
  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function safeUrl(value, allowImageData = false) {
    if (typeof value !== 'string') return '';

    const url = value.trim();
    if (!url || /[\u0000-\u001f\u007f\\]/.test(url)) return '';

    if (allowImageData && /^data:image\/(?:png|jpeg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,[a-z0-9+/]+={0,2}$/i.test(url)) {
      return url;
    }

    if (url.startsWith('//')) return '';
    const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(url);
    if (hasScheme && !/^https:/i.test(url)) return '';

    try {
      const parsed = new URL(url, document.baseURI);
      if (parsed.username || parsed.password) return '';
      if (!hasScheme) {
        if (parsed.origin !== window.location.origin) return '';
        return `${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      if (parsed.protocol !== 'https:') return '';
      return parsed.href;
    } catch (error) {
      return '';
    }
  }

  function getDashboardErrorMessage(error, fallback = 'تعذر إكمال الطلب. حاول مرة أخرى.') {
    const status = Number(error?.status || error?.statusCode);
    const message = String(error?.message || error || '').toLowerCase();

    if (status === 401 || /jwt expired|invalid jwt|session.*expired/.test(message)) {
      return 'انتهت صلاحية الجلسة. سجّل الدخول مجددًا ثم حاول مرة أخرى.';
    }
    if (status === 403 || /permission denied|row-level security|not authorized|unauthorized/.test(message)) {
      return 'ليست لديك صلاحية لتنفيذ هذا الإجراء.';
    }
    if (/failed to fetch|network|fetch failed|connection|timed? out|load failed/.test(message)) {
      return 'تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مرة أخرى.';
    }
    return fallback;
  }

  global.escapeHtml = escapeHtml;
  global.safeUrl = safeUrl;
  global.getDashboardErrorMessage = getDashboardErrorMessage;
})(window);
