import React from 'react';
import { createRoot } from 'react-dom/client';
import DocumentWindowShell from './components/DocumentWindowShell';
import {installDialogKeyGuard} from './components/AppDialog';
import FieldValidationNotice from './ui/FieldValidationNotice';
import './styles.css';
import './ui/dialog.css';
import './ui/workbenchFeedback.css';
import './components/applicationChrome.css';
import './components/tabletLayout.css';
import './ui/gestures.css';
import './ui/appearance.css';
import './ui/workbenchPanels.css';
import {installAppearance} from './ui/appearance';
import {installTooltips} from './ui/tooltips';
import {DecisionHost} from './ui/decisions';
import {installGestureTracking} from './ui/gestures';
import {api,connect,storageSessionToken} from './app/api';
import {APPEARANCE_KEY} from './app/appearance';
import {initializeStoragePreferences} from './app/storageSettings';
import {WEB_APP} from './app/webRuntime';

const Composer=React.lazy(()=>import('./components/tutorialAuthor/Composer'));
import {isAuthor,native} from './tutorial/author/channel';
const App = React.lazy(() => import('./App'));
const RemoteCP = React.lazy(() => import('./components/TutorialRemoteWindow'));
const CPPreview = React.lazy(() => import('./components/DiagramCPPreviewWindow'));
const query = new URLSearchParams(location.search);
const workspace = query.get('workspace');
const documentView = window.desktop?.role === 'document' || !!window.desktop?.documentId ||
  !!workspace && /^[a-f0-9-]{36}$/i.test(workspace);
const shellView = !WEB_APP && !documentView && window.desktop?.role === 'shell' && !!window.desktop.documents;
const preview = query.get('cpPreview');
const previewToken = preview && /^[a-f0-9-]{36}$/i.test(preview) ? preview : null;
const root = createRoot(document.getElementById('root')!);
const stopGestureTracking = installGestureTracking(document);
const stopDialogKeyGuard=installDialogKeyGuard(document);
if(import.meta.hot)import.meta.hot.dispose(stopDialogKeyGuard);
const stopTooltips=installTooltips(document);
if(import.meta.hot)import.meta.hot.dispose(stopTooltips);
if (import.meta.hot) import.meta.hot.dispose(stopGestureTracking);

function Failure({title, message}: {title: string; message: string}) {
  React.useLayoutEffect(() => { window.desktop?.ready?.(true); }, []);
  const technical = !/[\u3400-\u9fff]/u.test(message) || /failed to fetch dynamically imported module|loading chunk .+ failed/i.test(message);
  const recovery = shellView ? '请重载当前窗口的工具栏。' : '请重新打开当前视图。如果问题持续出现，可以展开错误详情。';
  return <main className="view-entry view-entry-failure" role="alert">
    <h1>{title}</h1>
    <p title={shellView ? message : undefined}>{technical ? recovery : message}</p>
    <button type="button" onClick={() => location.reload()}>{shellView ? '重载工具栏' : '重新打开'}</button>
    {isAuthor()&&<button type="button" onClick={()=>void native('close')}>关闭编排器</button>}
    {previewToken && window.cpWindowAction &&
      <button type="button" onClick={() => window.cpWindowAction?.('close')}>关闭预览</button>}
    {technical && !shellView && <details className="view-entry-details">
      <summary>错误详情</summary><p>{message}</p>
    </details>}
  </main>;
}

function failureMessage(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return message.trim() || '界面未能完成载入，可以重新打开后再试。';
}

class ErrorBoundary extends React.Component<{children: React.ReactNode}, {message: string | null}> {
  state = {message: null as string | null};
  static getDerivedStateFromError(error: unknown) { return {message: failureMessage(error)}; }
  render() {
    if (this.state.message === null) return this.props.children;
    const title = shellView ? '窗口工具栏暂时无法显示' : previewToken ? 'CP 预览暂时无法显示' : '工作区暂时无法显示';
    return <Failure title={title} message={this.state.message}/>;
  }
}

function WorkbenchRoot() {
  React.useLayoutEffect(() => {
    // Managed document readiness includes installing its command listener.
    if (!(documentView && window.desktop?.documents)) window.desktop?.ready?.();
  }, []);
  return shellView ? <DocumentWindowShell/> : <App/>;
}

function showWorkspace(content: React.ReactNode) {
  // Detached authors and CP previews intentionally lack the document bridge.
  // Read the shared appearance only, without bootstrapping a writable library.
  const auxiliary=!WEB_APP&&(isAuthor()||!!previewToken);
  const disposeAppearance=installAppearance(auxiliary?async()=>{
    if(!storageSessionToken())await connect();
    const {value}=await api<{value:string|null}>('storage/preferences?key='+encodeURIComponent(APPEARANCE_KEY));
    return value??null;
  }:undefined);
  if(import.meta.hot)import.meta.hot.dispose(disposeAppearance);
  root.render(<ErrorBoundary>
    <FieldValidationNotice/>
    <DecisionHost/>
    <React.Suspense fallback={<main className="view-entry" role="status">{previewToken ? '正在打开 CP 预览…' : '正在打开作品工作区…'}</main>}>
      {content}
    </React.Suspense>
  </ErrorBoundary>);
}

async function openWorkbench() {
  try {
    await connect();
    await initializeStoragePreferences();
  } catch (error) {
    if (WEB_APP || window.desktop?.preferences?.cacheOnly) throw error;
    // Older or offline services keep the existing local storage and recovery flow.
  }
  showWorkspace(<WorkbenchRoot/>);
}

if(query.has('author')||isAuthor()){
  void (async()=>{if(!isAuthor())throw Error('此地址未获得桌面作者窗口授权');await native('status');await connect();await native('ready');showWorkspace(<Composer/>);})().catch(error=>root.render(<Failure title="无法打开教学编排器" message={failureMessage(error)}/>));
} else if (previewToken) {
  showWorkspace(query.get('tutorial')==='1'?<RemoteCP token={previewToken}/>:<CPPreview token={previewToken}/>);
} else {
  void openWorkbench().catch(error => root.render(
    <Failure title={shellView ? '窗口工具栏未能载入' : '暂时无法打开本地工作台'} message={failureMessage(error)}/>
  ));
}
