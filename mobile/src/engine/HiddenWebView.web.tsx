/**
 * Web stand-in for HiddenWebView.tsx: an invisible sandboxed <iframe> with the same message protocol.
 * Only for running the app in a desktop browser (agents' UI checks, store screenshots); phones use the real WebView.
 * The iframe is sandboxed WITHOUT allow-same-origin, so Chrome runs it in its own process: an endless loop in a
 * program then doesn't freeze the page, and Stop (which remounts it) works like on a phone.
 */
import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

import type { HiddenWebViewHandle, HiddenWebViewProps } from './HiddenWebView';

const BRIDGE =
  '<script>window.ReactNativeWebView={postMessage:function(s){parent.postMessage({__pseudoide:s},"*")}};' +
  'addEventListener("message",function(e){if(e.data&&typeof e.data.__inject==="string")(0,eval)(e.data.__inject)});</script>';

export const HiddenWebView = forwardRef<HiddenWebViewHandle, HiddenWebViewProps>(function HiddenWebView({ html, onMessage }, ref) {
  const frame = useRef<HTMLIFrameElement>(null);
  const handler = useRef(onMessage);
  useEffect(() => { handler.current = onMessage; }, [onMessage]);

  useImperativeHandle(ref, () => ({
    injectJavaScript: (js) => { frame.current?.contentWindow?.postMessage({ __inject: js }, '*'); },
  }), []);

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && e.data && typeof e.data.__pseudoide === 'string') handler.current(e.data.__pseudoide);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  return React.createElement('iframe', {
    ref: frame,
    srcDoc: html.replace('<head>', '<head>' + BRIDGE),
    title: 'engine',
    sandbox: 'allow-scripts',
    'aria-hidden': true,
    style: { width: 2, height: 2, border: 0, opacity: 0 },
  });
});
