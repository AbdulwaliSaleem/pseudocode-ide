/** Web stand-in for HtmlView.tsx (testing in a desktop browser only): a visible sandboxed <iframe>. */
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import type { HtmlViewHandle, HtmlViewProps } from './HtmlView';

const BRIDGE =
  '<script>window.ReactNativeWebView={postMessage:function(s){parent.postMessage({__pseudoide:s},"*")}};' +
  'addEventListener("message",function(e){if(e.data&&typeof e.data.__inject==="string")(0,eval)(e.data.__inject)});</script>';

export const HtmlView = forwardRef<HtmlViewHandle, HtmlViewProps>(function HtmlView({ html, onMessage, backgroundColor }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onMessage);
  useEffect(() => { handler.current = onMessage; }, [onMessage]);
  useImperativeHandle(ref, () => ({ injectJavaScript: (js) => { frame.current?.contentWindow?.postMessage({ __inject: js }, '*'); } }), []);
  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data && typeof e.data.__pseudoide === 'string') handler.current?.(e.data.__pseudoide);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);
  return React.createElement('iframe', {
    ref: frame,
    srcDoc: html.replace('<head>', '<head>' + BRIDGE),
    title: 'view',
    sandbox: 'allow-scripts',
    style: { flex: 1, width: '100%', height: '100%', border: 0, backgroundColor },
  });
});
