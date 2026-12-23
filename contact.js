// Contact dialog for the SOCCENTRIC Pages sites. The form itself is served from soccentric.com.
(function(){
  var SRC='https://soccentric.com/contact-embed.html',ORIGIN='https://soccentric.com',d,fr,wait,msg,alt,live,last,ready=false,timer;
  var css='#sc-contact{margin:auto;width:min(94vw,30em);max-height:92vh;max-height:92dvh;padding:0;border:1px solid #383e4b;border-radius:4px;background:#121418;color:#f2f1ec;box-shadow:0 12px 32px rgba(0,0,0,.35);overflow:hidden}'
   +'#sc-contact[open]{display:grid}#sc-contact>*{grid-area:1/1}'
   +'#sc-contact::backdrop{background:rgba(5,6,8,.76)}'
   // 633px is the height of the empty form, so the dialog does not resize when it arrives
   +'#sc-contact iframe{display:block;width:100%;height:633px;max-height:calc(92vh - 2px);max-height:calc(92dvh - 2px);border:0;background:transparent;color-scheme:dark}'
   +'#sc-contact:not(.ready) iframe{visibility:hidden}#sc-contact.ready .sc-wait{display:none}'
   +'.sc-wait{z-index:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:0;overflow:auto;padding:24px;text-align:center;font-size:1rem;line-height:1.5}'
   +'.sc-wait p{margin:0}.sc-wait a{color:#f07756}'
   +'.sc-wait button{min-height:44px;padding:0 20px;border:1px solid #828997;border-radius:3px;background:none;color:inherit;font:inherit;cursor:pointer}'
   +'.sc-wait :focus-visible{outline:2px solid #e85a34;outline-offset:3px}'
   +'.sc-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;width:max-content;max-width:90vw;padding:10px 16px;border-radius:3px;background:#121418;border:1px solid #383e4b;color:#f2f1ec;font:500 .8125rem/1.4 ui-monospace,Menlo,monospace}';
  function build(){
    var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    // The live region must exist before its text changes, or screen readers stay silent.
    live=document.createElement('div');live.setAttribute('role','status');document.body.appendChild(live);
    d=document.createElement('dialog');d.id='sc-contact';d.setAttribute('aria-label','Contact SOCCENTRIC');
    d.innerHTML='<div class="sc-wait"><p role="status"></p><p hidden><a>Open it on soccentric.com</a> or email <a href="mailto:info@soccentric.com">info@soccentric.com</a>.</p><button type="button">Close</button></div>';
    wait=d.firstChild;msg=wait.children[0];alt=wait.children[1];
    wait.children[2].addEventListener('click',function(){d.close();});
    fr=document.createElement('iframe');fr.title='Contact form';fr.setAttribute('allowtransparency','true');
    // The form reports its height as it loads. A finished load without that report is an error page.
    fr.addEventListener('load',function(){if(!ready)arm(1500);});
    d.appendChild(fr);
    d.addEventListener('click',function(e){if(e.target===d)d.close();});
    d.addEventListener('close',function(){clearTimeout(timer);if(last)last.focus({preventScroll:true});});
  }
  function arm(ms){clearTimeout(timer);timer=setTimeout(function(){msg.textContent='The form is not loading.';alt.hidden=false;},ms);}
  function load(){
    msg.textContent='Loading the form…';alt.hidden=true;alt.firstChild.href=last.href||'https://soccentric.com/?contact=1';
    fr.src=SRC;if(!d.isConnected)document.body.appendChild(d);arm(8000);
  }
  function show(){
    if(ready)return;
    var f=wait.contains(document.activeElement);
    ready=true;clearTimeout(timer);d.classList.add('ready');if(f)fr.focus();
  }
  function toast(t){
    var n=document.createElement('div');n.className='sc-toast';n.textContent=t;
    setTimeout(function(){live.replaceChildren(n);},100);setTimeout(function(){n.remove();},5000);
  }
  window.addEventListener('message',function(e){
    if(e.origin!==ORIGIN||!e.data||e.data.sc!=='contact'||!d)return;
    if(e.data.type==='height'&&e.data.h>0){fr.style.height=Math.ceil(e.data.h)+'px';show();}
    else if(e.data.type==='close')d.close();
    else if(e.data.type==='sent'){d.close();toast('Message sent. Thanks, we will be in touch.');}
  });
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('[data-contact]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;
    if(!window.HTMLDialogElement)return; // old browser: the link opens the form on soccentric.com
    e.preventDefault();last=a;
    if(!d)build();
    if(!ready)load();
    if(!d.open)d.showModal();
  });
})();
