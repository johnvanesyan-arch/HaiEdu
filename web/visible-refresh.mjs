// One read at a time, only while visible. A slow read never queues interval
// work behind itself. Events coalesce; consumers own editors and account fences.
export function watchVisibleRefresh({read,isCurrent=()=>true,canRefresh=()=>true,interval=30000,initial=true,document:doc=globalThis.document,window:win=globalThis.window}){
 let alive=true,timer=null,busy=false,failures=0,lastStarted=0,suspended=false;
 const visible=()=>alive&&!suspended&&isCurrent()&&doc.visibilityState!=='hidden';
 const clear=()=>{clearTimeout(timer);timer=null;};
 function schedule(delay=interval){clear();if(visible())timer=setTimeout(()=>void run(),delay);}
 async function run({force=false}={}){
  if(!visible()||busy)return;
  if(!canRefresh()){schedule();return;}
  if(!force&&Date.now()-lastStarted<1000){schedule();return;}
  clear();busy=true;lastStarted=Date.now();
  try{await read();failures=0;}catch{failures=Math.min(failures+1,4);}
  finally{busy=false;if(visible())schedule(Math.min(interval*2**failures,300000));}
 }
 const focus=()=>{if(visible())void run();};
 const visibility=()=>{if(visible())void run();else clear();};
 const pagehide=()=>{suspended=true;clear();};
 const pageshow=()=>{suspended=false;focus();};
 win.addEventListener('focus',focus);win.addEventListener('pageshow',pageshow);win.addEventListener('pagehide',pagehide);doc.addEventListener('visibilitychange',visibility);
 if(initial)void run({force:true});else schedule();
 return {refresh:()=>run({force:true}),dispose(){if(!alive)return;alive=false;clear();win.removeEventListener('focus',focus);win.removeEventListener('pageshow',pageshow);win.removeEventListener('pagehide',pagehide);doc.removeEventListener('visibilitychange',visibility);}};
}
