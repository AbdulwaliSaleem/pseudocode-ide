/**
 * Builds the page shown in the flowchart WebView: the website's engine + js/flowchart.js draw the SVG, coloured
 * with the app's theme (same CSS rules as the website's SVG export in js/app.js `flowExport`).
 * Messages to the app: {type:'ok'} | {type:'error', message, line} | {type:'line', line} (a shape was tapped).
 */
import { ENGINE_SOURCE } from '@/engine/generated/engineSource';
import { FLOWCHART_SOURCE } from '@/engine/generated/flowchartSource';
import type { Palette } from '@/theme/colors';

/** Escapes "</script" so embedded text can never close the <script> tag early. */
const safe = (js: string) => js.replace(/<\/script/gi, '<\\/script');

export function flowchartHtml(code: string, c: Palette): string {
  const css = `
html,body{margin:0;background:${c.bg};-webkit-tap-highlight-color:transparent}
#wrap{padding:12px;display:inline-block;min-width:100%;box-sizing:border-box}
.fc-shape{fill:${c.panel2};stroke:${c.text2};stroke-width:1.6}.fc-shape-line{stroke:${c.text2};stroke-width:1.6}
.fc-term{fill:${c.accentBtn};stroke:none}.fc-dec{fill:${c.panel}}.fc-line{fill:none;stroke:${c.muted};stroke-width:1.6}
.fc-arrowhead{fill:${c.muted}}.fc-text{font:13px monospace;fill:${c.text}}.fc-node .fc-term~text{fill:${c.onAccent}}
.fc-label{font:600 11px sans-serif;fill:${c.muted}}.fc-title{font:700 14px sans-serif;fill:${c.text}}
.fc-node[data-line]{cursor:pointer}.fc-node.hit .fc-shape,.fc-node.hit .fc-dec{stroke:${c.accent};stroke-width:3}`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=0.2, maximum-scale=5, user-scalable=yes">
<style>${css}</style></head><body><div id="wrap"></div>
<script>${safe(ENGINE_SOURCE)}</script>
<script>${safe(FLOWCHART_SOURCE)}</script>
<script>
(function(){
  var post=function(o){window.ReactNativeWebView.postMessage(JSON.stringify(o))};
  var code=${safe(JSON.stringify(code))};
  var E=PseudoEngine(), ast, size;
  try{ ast=E.parse(code); E.compile(code,{strict:false}); }
  catch(err){ post({type:'error',message:err.message,line:err.line||0}); return; }
  var fc=Flowchart.build(ast); size=fc;
  var wrap=document.getElementById('wrap'); wrap.innerHTML=fc.svg;
  var svg=wrap.querySelector('svg'), zoom=1;
  window.setZoom=function(z){ zoom=Math.min(3,Math.max(0.2,z)); svg.setAttribute('width',Math.round(size.width*zoom)); svg.setAttribute('height',Math.round(size.height*zoom)); };
  window.zoomBy=function(f){ setZoom(zoom*f); };
  window.fit=function(){ setZoom(Math.min(1.2,Math.max(0.45,(innerWidth-24)/size.width))); };
  fit();
  wrap.addEventListener('click',function(e){
    var g=e.target.closest('[data-line]'); if(!g||!+g.dataset.line) return;
    g.classList.add('hit'); post({type:'line',line:+g.dataset.line});
  });
  // PNG for sharing: drawn at 2x on a canvas, sent back as a data URL.
  window.makePng=function(){
    var clone=svg.cloneNode(true); clone.setAttribute('width',size.width); clone.setAttribute('height',size.height);
    clone.insertAdjacentHTML('afterbegin','<style>'+document.querySelector('style').textContent+'</style><rect width="100%" height="100%" fill="${c.bg}"/>');
    var img=new Image(); img.onload=function(){ var cv=document.createElement('canvas'); cv.width=size.width*2; cv.height=size.height*2; var g=cv.getContext('2d'); g.scale(2,2); g.drawImage(img,0,0); post({type:'png',data:cv.toDataURL('image/png')}); };
    img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(clone));
  };
  post({type:'ok',width:size.width,height:size.height});
})();
</script></body></html>`;
}
