
(()=>{
"use strict";
const S=window.Studio,{$,e,fmt,attr,btn,panel,empty,section,tabs,say,save,render,download}=S;
let active="html",previewed=false;
const editor=(k,v)=>'<textarea class="editor" spellcheck="false" id="edit-'+k+'" data-editor="'+k+'" aria-label="'+e(k+" editor")+'">'+e(v)+'</textarea>';
const open=k=>'<label class="btn">Open file<input hidden type="file" data-open="'+k+'"></label>';
function build(preview=false){
 const d=S.data,css=d.css.replace(/<\/style/gi,"<\\/style"),js=d.js.replace(/<\/script/gi,"<\\/script");
 const csp=preview?'<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'; object-src \'none\'">':"";
 const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+csp+'<style>'+css+'</style>';
 let html=d.html;
 if(/<html[\s>]/i.test(html)){
 if(/<head[\s>]/i.test(html))html=html.replace(/<head[^>]*>/i,m=>m+head);
 else html=html.replace(/<html[^>]*>/i,m=>m+"<head>"+head+"</head>");
 return /<\/body>/i.test(html)?html.replace(/<\/body>/i,()=>'<script>'+js+'</script></body>'):html+'<script>'+js+'</script>';
 }
 if(preview)html=html.replace(/<!doctype[^>]*>/gi,"");
 return '<!doctype html><html lang="en"><head>'+head+'</head><body>'+html+'<script>'+js+'</script></body></html>'
}
function show(){
 let d=S.data,h=tabs([["code","Web editor"],["json","JSON tools"],["diff","Compare files"],["text","Text / file tools"]]);
 if(S.tab==="json")return h+panel("JSON editor",'<div class="toolbar">'+open("json")+btn("Validate","json-validate","","primary")+btn("Format","json-format")+btn("Minify","json-minify")+btn("Download JSON","download",attr("data-key","json"))+'</div>'+editor("json",d.json)+'<div class="small section" id="json-message" aria-live="polite"></div>');
 if(S.tab==="diff")return h+panel("Compare two text files",'<p class="muted">Compare line positions or use the aligned diff for smaller files. No source code is sent to a server.</p><div class="two"><div><div class="toolbar"><strong>Original</strong>'+open("left")+'</div>'+editor("left",d.left)+'</div><div><div class="toolbar"><strong>Revised</strong>'+open("right")+'</div>'+editor("right",d.right)+'</div></div><div class="actions">'+btn("Compare","diff","","primary")+'</div><div class="diff section" id="diff-result"></div>');
 if(S.tab==="text")return h+panel("Text and file workspace",'<div class="toolbar">'+open("text")+btn("Copy text","copy",attr("data-key","text"))+btn("Download text","download",attr("data-key","text"))+'</div>'+editor("text",d.text)+'<div class="fields section"><label class="field"><span>Find exact text</span><input id="find" placeholder="Find"></label><label class="field"><span>Replace with</span><input id="replacement"></label><label class="field"><span>Output filename</span><input id="filename" value="document.txt"></label></div><div class="actions">'+btn("Count matches","count")+btn("Replace all","replace","","primary")+btn("Download as named file","named")+'</div><div id="char-stats" class="small section">'+fmt(d.text.length,0)+' characters</div>');
 return h+'<div class="notice">Run trusted code only. Preview uses a sandboxed iframe with external resource loads restricted by content security policy. It cannot access the parent studio directly, but a sandbox is not a guarantee against every malicious script. Exported HTML executes normally when opened.</div><div class="two"><section class="panel"><div class="row between"><h2>Source editor</h2><span id="char-stats" class="small">'+fmt(d[active].length,0)+' characters</span></div><div class="tabs">'+["html","css","js"].map(k=>'<button class="'+(active===k?"active":"")+'" data-act="source-tab" data-key="'+k+'">'+k.toUpperCase()+'</button>').join("")+'</div><div class="toolbar">'+open(active)+btn("Copy","copy",attr("data-key",active))+btn("Download source","download",attr("data-key",active))+'</div>'+editor(active,d[active])+'</section><section class="panel"><h2>Website preview</h2><div class="toolbar">'+btn("Run preview","preview","","primary")+btn("Download complete HTML","complete")+'</div><iframe title="Isolated preview" id="preview" class="preview" sandbox="allow-scripts" referrerpolicy="no-referrer"></iframe><p class="small section">Click Run preview after editing. Changes are not executed on each keystroke.</p></section></div>'
}
function compare(){
 const a=S.data.left.split(/\r?\n/),b=S.data.right.split(/\r?\n/),out=$("#diff-result");
 let rows=[],adds=0,removes=0;
 // LCS alignment for small inputs; bounded positional comparison for larger ones.
 if(a.length*b.length<=1000000){
 const w=b.length+1,dp=new Uint32Array((a.length+1)*w);
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--)dp[i*w+j]=a[i]===b[j]?1+dp[(i+1)*w+j+1]:Math.max(dp[(i+1)*w+j],dp[i*w+j+1]);
 let i=0,j=0;while(i<a.length||j<b.length){if(i<a.length&&j<b.length&&a[i]===b[j]){rows.push(["","  "+a[i]]);i++;j++}else if(j<b.length&&(i===a.length||dp[i*w+j+1]>dp[(i+1)*w+j])){rows.push(["added","+ "+b[j++]]);adds++}else{rows.push(["removed","- "+a[i++]]);removes++}}
 }else{
 let count=Math.min(5000,Math.max(a.length,b.length));for(let i=0;i<count;i++){if(a[i]===b[i])rows.push(["","  "+a[i]]);else{if(i<a.length){rows.push(["removed","- "+a[i]]);removes++}if(i<b.length){rows.push(["added","+ "+b[i]]);adds++}}}
 }
 const large=a.length*b.length>1000000;
 out.innerHTML='<p class="small">'+adds+' additions · '+removes+' removals'+(large?" · positional comparison, first 5,000 line positions":" · aligned line comparison")+'</p>'+rows.slice(0,10000).map(([k,t])=>'<div class="'+k+'">'+e(t)+'</div>').join("")
}
const defaults={html:'<main>\n  <h1>Your next project</h1>\n  <p>Edit the HTML, CSS and JavaScript tabs, then run the preview.</p>\n  <button id="demo">Change the heading</button>\n</main>',css:'body { font-family: system-ui, sans-serif; background: #f4f6fa; color: #162030; padding: 32px; }\nmain { max-width: 720px; margin: auto; padding: 32px; background: white; border-radius: 16px; }\nbutton { padding: 10px 16px; background: #3158a0; color: white; border: 0; border-radius: 8px; cursor: pointer; }',js:"document.querySelector('#demo')?.addEventListener('click', () => {\n  document.querySelector('h1').textContent = 'It works!';\n});",json:'{\n  "example": true,\n  "items": []\n}',text:"",left:"",right:""};
S.init({defaults,defaultTab:"code",render:show,
after(){if(S.tab==="code"&&$("#preview")&&!previewed){$("#preview").srcdoc='<html><body style="font:16px system-ui;color:#455268;padding:24px"><h3>Preview ready</h3><p>Click Run preview to render your code here.</p></body></html>'}},
async action(a,b){
 let d=S.data,k=b.dataset.key;
 if(a==="source-tab"&&["html","css","js"].includes(k)){active=k;previewed=false;render();return}
 if(a==="preview"){let p=$("#preview");if(p){p.srcdoc=build(true);previewed=true;say("Preview updated.")}return}
 if(a==="complete"){download("website.html",build(false),"text/html");return}
 if(a==="download"&&typeof d[k]==="string"){let ext=["html","css","js","json"].includes(k)?k:"txt";download("studio-"+k+"."+ext,d[k],ext==="json"?"application/json":"text/plain");return}
 if(a==="copy"&&typeof d[k]==="string"){try{await navigator.clipboard.writeText(d[k]);say("Copied to clipboard.")}catch(err){let t=$("#edit-"+k);if(t){t.focus();t.select()}say("Clipboard unavailable. Press Ctrl+C to copy selected text.")}return}
 if(a.startsWith("json-")){let out=$("#json-message");try{let x=JSON.parse(d.json);if(a==="json-format")d.json=JSON.stringify(x,null,2);if(a==="json-minify")d.json=JSON.stringify(x);$("#edit-json").value=d.json;save();out.className="feedback good section";out.textContent="Valid JSON · "+fmt(d.json.length,0)+" characters"}catch(err){out.className="feedback bad section";out.textContent="Invalid JSON: "+err.message}return}
 if(a==="diff"){compare();return}
 if(a==="count"||a==="replace"){let q=$("#find").value;if(!q){say("Enter text to find.");return}let count=d.text.split(q).length-1;if(a==="replace"){d.text=d.text.split(q).join($("#replacement").value);$("#edit-text").value=d.text;save()}$("#char-stats").textContent=(a==="replace"?"Replaced ":"Found ")+count+" matches · "+fmt(d.text.length,0)+" characters";return}
 if(a==="named"){let name=$("#filename").value.trim().replace(/[\\/:*?"<>|]/g,"_")||"document.txt";download(name,d.text);return}
},
input(t){let k=t.dataset.editor;if(typeof S.data[k]==="string"){S.data[k]=t.value;save();let s=$("#char-stats");if(s)s.textContent=fmt(t.value.length,0)+" characters"}},
async change(t){let k=t.dataset.open,f=t.files?.[0];if(k&&f&&typeof S.data[k]==="string"){try{if(f.size>5000000)throw Error("File exceeds 5 MB.");S.data[k]=await f.text();save();previewed=false;render();say("Opened "+f.name)}catch(err){say(err.message)}}}
});
})();
