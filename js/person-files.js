/* Přílohy se ukládají do prohlížeče v původní velikosti. */
(function(root){
  'use strict';
  const storeName='attachments';
  const fileKey=id=>`stp.rodokmen.attachment:${id}`;
  const unavailable=error=>['SecurityError','NotSupportedError','InvalidStateError','UnknownError'].includes(error?.name);

  function open(){
    return new Promise((resolve,reject)=>{
      if(!root.indexedDB){reject(new DOMException('IndexedDB není dostupná.','NotSupportedError'));return;}
      const request=root.indexedDB.open('stp.rodokmen.files',1);
      request.onupgradeneeded=()=>request.result.createObjectStore(storeName);
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
  }

  async function run(mode,operation){
    const db=await open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(storeName,mode);
        const result=operation(tx.objectStore(storeName));
        tx.oncomplete=()=>resolve(result?.result);
        tx.onabort=()=>reject(tx.error||Error('Operaci s přílohou se nepodařilo dokončit.'));
      });
    }finally{db.close();}
  }

  function readDataUrl(file){
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function put(files){
    if(!files.size)return;
    try{
      await run('readwrite',store=>{for(const [id,file] of files)store.put(file,id);});
      return;
    }catch(error){if(!unavailable(error))throw error;}

    // Některé prohlížeče dovolí u file:// ukládání textu, ale ne IndexedDB.
    const written=[];
    try{
      for(const [id,file] of files){
        const key=fileKey(id);
        root.localStorage.setItem(key,await readDataUrl(file));
        written.push(key);
      }
    }catch(error){
      for(const key of written)root.localStorage.removeItem(key);
      throw error;
    }
  }
  async function remove(ids){
    if(!ids.length)return;
    try{await run('readwrite',store=>{for(const id of ids)store.delete(id);});}
    catch(error){if(!unavailable(error))throw error;}
    for(const id of ids)root.localStorage.removeItem(fileKey(id));
  }
  async function get(id){
    try{
      const file=await run('readonly',store=>store.get(id));
      if(file)return file;
    }catch(error){if(!unavailable(error))throw error;}
    const url=root.localStorage.getItem(fileKey(id));
    if(!url)return undefined;
    const separator=url.indexOf(',');
    const bytes=Uint8Array.from(atob(url.slice(separator+1)),char=>char.charCodeAt(0));
    const type=url.slice(5,separator).split(';')[0];
    return new Blob([bytes],{type});
  }
  root.PersonFiles={put,remove,get};
})(globalThis);
