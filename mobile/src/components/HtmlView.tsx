/**
 * A visible WebView for pages we draw with the website's own code (flowchart). Same message protocol as
 * src/engine/HiddenWebView.tsx: the page calls window.ReactNativeWebView.postMessage(string); we call
 * injectJavaScript(js). On web, HtmlView.web.tsx uses an <iframe>.
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export type HtmlViewHandle = { injectJavaScript: (js: string) => void };
export type HtmlViewProps = { html: string; onMessage?: (data: string) => void; backgroundColor: string };

// See the note in HiddenWebView.tsx about react-native-webview's prop types.
type NativeProps = {
  ref: React.Ref<WebView>;
  originWhitelist: string[];
  source: { html: string };
  onMessage: (e: WebViewMessageEvent) => void;
  javaScriptEnabled: boolean;
  style: object;
  setBuiltInZoomControls: boolean;
  setDisplayZoomControls: boolean;
};
const NativeWebView = WebView as unknown as React.ComponentType<NativeProps>;

export const HtmlView = forwardRef<HtmlViewHandle, HtmlViewProps>(function HtmlView({ html, onMessage, backgroundColor }, ref) {
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({ injectJavaScript: (js) => web.current?.injectJavaScript(js + ';true;') }), []);
  return (
    <NativeWebView
      ref={web}
      originWhitelist={['*']}
      source={{ html }}
      onMessage={(e) => onMessage?.(e.nativeEvent.data)}
      javaScriptEnabled
      style={{ flex: 1, backgroundColor }}
      setBuiltInZoomControls
      setDisplayZoomControls={false}
    />
  );
});
