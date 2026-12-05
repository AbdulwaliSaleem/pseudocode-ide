/**
 * The hidden WebView that hosts the engine (phones). On web (`npx expo start --web`, used only for testing and
 * store screenshots) Metro picks HiddenWebView.web.tsx instead, which uses an <iframe>.
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export type HiddenWebViewHandle = { injectJavaScript: (js: string) => void };
export type HiddenWebViewProps = {
  html: string;
  onMessage: (data: string) => void;
  /** The WebView's process died (low memory); the provider starts a fresh one. */
  onCrash: () => void;
};

// react-native-webview 14's prop types collapse to `never` with React Native 0.88's types (iOS and Android
// prop types conflict). Runtime is fine. This narrow typed alias keeps type checking for the props we use.
// Remove it once a react-native-webview update fixes its types.
type NativeProps = {
  ref: React.Ref<WebView>;
  originWhitelist: string[];
  source: { html: string };
  onMessage: (e: WebViewMessageEvent) => void;
  javaScriptEnabled: boolean;
  onContentProcessDidTerminate: () => void;
  onRenderProcessGone: () => void;
};
const NativeWebView = WebView as unknown as React.ComponentType<NativeProps>;

export const HiddenWebView = forwardRef<HiddenWebViewHandle, HiddenWebViewProps>(function HiddenWebView({ html, onMessage, onCrash }, ref) {
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({ injectJavaScript: (js) => web.current?.injectJavaScript(js) }), []);
  return (
    <NativeWebView
      ref={web}
      originWhitelist={['*']}
      source={{ html }}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      javaScriptEnabled
      onContentProcessDidTerminate={onCrash}
      onRenderProcessGone={onCrash}
    />
  );
});
