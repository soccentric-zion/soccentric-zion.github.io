// Contact dialog for the SoCcentric Pages sites. The form itself is served from soccentric.com.
(function(){
  var SRC='https://soccentric.com/contact-embed.html',ORIGIN='https://soccentric.com',d,fr,last;
  var css='#sc-contact{margin:auto;width:min(94vw,30em);max-height:92vh;padding:0;border:1px solid rgba(245,230,201,.22);border-radius:18px;background:rgba(21,16,13,.62);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);box-shadow:0 2em 5em -1em rgba(0,0,0,.6);overflow:hidden}'
   +'#sc-contact::backdrop{background:rgba(10,7,5,.45);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}'
   +'#sc-contact iframe{display:block;width:100%;height:560px;max-height:92vh;border:0;background:transparent;color-scheme:dark}'
   +'.sc-toast{position:fixed;left:50%;bottom:2em;transform:translateX(-50%);z-index:2147483000;max-width:90vw;padding:.8em 1.4em;border-radius:999px;background:rgba(21,16,13,.78);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(245,230,201,.22);color:#fbf3e4;font:500 .85rem ui-monospace,Menlo,monospace}';
  function build(){
    var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    d=document.createElement('dialog');d.id='sc-contact';d.setAttribute('aria-label','Contact SoCcentric');
    fr=document.createElement('iframe');fr.title='Contact form';fr.setAttribute('allowtransparency','true');
    d.appendChild(fr);document.body.appendChild(d);
    d.addEventListener('click',function(e){if(e.target===d)d.close();});
  }
  function toast(t){
    var n=document.createElement('div');n.className='sc-toast';n.setAttribute('role','status');n.textContent=t;
    document.body.appendChild(n);setTimeout(function(){n.remove();},4500);
  }
  window.addEventListener('message',function(e){
    if(e.origin!==ORIGIN||!e.data||e.data.sc!=='contact'||!d)return;
    if(e.data.type==='height'&&e.data.h>0)fr.style.height=Math.ceil(e.data.h)+'px';
    else if(e.data.type==='close')d.close();
    else if(e.data.type==='sent'){d.close();toast('Message sent. Thanks, we will be in touch.');}
  });
  document.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('[data-contact]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;
    if(!window.HTMLDialogElement)return; // old browser: the link opens the form on soccentric.com
    e.preventDefault();last=a;
    if(!d)build();
    if(!fr.src)fr.src=SRC;
    if(!d.open)d.showModal();
  });
})();
