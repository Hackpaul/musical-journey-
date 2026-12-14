try{
 await import('./app.mjs?v=2');
}catch(error){
 console.error('Piano startup failed',error);
 document.getElementById('title').textContent='Could not load the piano';
 document.getElementById('message').textContent='Check the launcher and retry. '+error.message;
 const retry=document.getElementById('start');
 retry.textContent='Retry';
 retry.onclick=()=>location.reload();
}
