export function startFeedCycle({app,load,commit,clock,onError,onStart,register,poll,heartbeat}) {
 const foreground=()=>app.currentState!=='background'&&app.currentState!=='inactive';
 let alive=true,job;
 function refresh(force=false) {
  if(!alive||!foreground())return;
  if(job)return job;
  onStart?.();clock?.(Date.now());
  const publish=value=>{if(alive)commit?.(value,Date.now())};
  job=Promise.resolve().then(()=>alive&&foreground()?load(force,publish):undefined).then(value=>{
   if(value!==undefined)publish(value);
  },error=>{if(alive)onError?.(error)}).finally(()=>{job=null});
  return job;
 }
 refresh();
 const pollTimer=poll&&setInterval(refresh,poll);
 const clockTimer=heartbeat&&setInterval(()=>{if(foreground())clock?.(Date.now())},heartbeat);
 const listener=poll&&app.addEventListener('change',state=>{if(state==='active')refresh()});
 const remove=register?.(refresh);
 return ()=>{
  alive=false;clearInterval(pollTimer);clearInterval(clockTimer);listener?.remove?.();remove?.();
 };
}