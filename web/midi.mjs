// Linux exposes a virtual loopback even when no instrument is plugged in.
export function isThrough(port){
 return /\bmidi[ -]*through\b/i.test(port.name||'');
}

export function selectInput(ports,preferred){
 const saved=ports.find(p=>p.id===preferred);
 if(saved)return saved;
 return ports.find(p=>!isThrough(p));
}
