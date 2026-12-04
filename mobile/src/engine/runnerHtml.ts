import { ENGINE_SOURCE } from './generated/engineSource';
import { RUNNER_SCRIPT } from './runnerScript';

/** Escapes "</script" so engine text can never close the <script> tag early. */
const safe = (js: string) => js.replace(/<\/script/gi, '<\\/script');

/** The page loaded into the hidden WebView: the website's engine + the bridge script. */
export function buildRunnerHtml(): string {
  return (
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '</head><body><script>' +
    safe(ENGINE_SOURCE) +
    '</script><script>' +
    safe(RUNNER_SCRIPT) +
    '</script></body></html>'
  );
}
