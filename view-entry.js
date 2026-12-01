// Runs independently of the module graph so an unavailable entry can show its own recovery UI.
(() => {
  const shell = window.desktop?.role === 'shell';
  if (shell) document.documentElement.dataset.entryShell = '';
  const fromServer = document.querySelector('[data-page-unavailable]');

  function announce(message) {
    if (window.parent === window) {
      window.desktop?.ready?.(true);
      return;
    }
    const reply = () => window.parent.postMessage({
      type: 'zhezhi-sim-status', status: 'error', entryUnavailable: true, message, error: message,
    }, location.origin);
    reply();
    // The host may install its listener after this frame reports its failure.
    window.addEventListener('message', event => {
      if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'zhezhi-sim-ping') reply();
    });
  }

  if (fromServer) {
    announce(fromServer.querySelector('p').textContent);
    return;
  }

  function renderFailure() {
    const frame = document.querySelector('#simulation');
    const placeholder = document.querySelector('[data-entry-loading]');
    if ((!placeholder && !frame) || frame?.dataset.status || document.querySelector('.view-entry-failure')) return;
    const title = frame ? '三维画布未能载入' : shell ? '窗口工具栏未能载入' : '工作区未能载入';
    const detail = frame ? '模拟引擎的界面资源未能载入，可以重新打开画布。' : '界面资源未能载入，请重新载入当前视图。';
    const panel = document.createElement('main');
    panel.className = 'view-entry view-entry-failure';
    panel.setAttribute('role', 'alert');
    const heading = document.createElement('h1');
    heading.textContent = title;
    const message = document.createElement('p');
    message.textContent = detail;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = frame ? '重新载入画布' : shell ? '重新载入工具栏' : '重新载入工作区';
    retry.addEventListener('click', () => location.reload());
    panel.append(heading, message, retry);
    if (placeholder) placeholder.replaceWith(panel);
    else {
      document.body.dataset.frameUnavailable = '';
      document.body.append(panel);
    }
    announce(detail);
    window.removeEventListener('error', showFailure, true);
  }
  function showFailure(event) {
    const moduleFailed = event.target instanceof HTMLScriptElement && event.target.type === 'module';
    const evaluationFailed = event instanceof ErrorEvent && event.filename.startsWith(location.origin + '/');
    if (!moduleFailed && !evaluationFailed) return;
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderFailure, {once: true});
    else renderFailure();
  }
  window.addEventListener('error', showFailure, true);
})();
