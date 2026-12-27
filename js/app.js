/* Stav aplikace, formuláře, navigace a napojení na datovou vrstvu. */
(function(){
  'use strict';
  const M=Model,{TreeView,esc,avatar}=TreeUI,$=id=>document.getElementById(id);
  // Přístup k úložišti může být v některých prohlížečích zakázaný.
  const storage={getItem:k=>window.localStorage.getItem(k),setItem:(k,v)=>window.localStorage.setItem(k,v)};
  let db=M.load(storage),selected=null,viewMode='all',page='strom',toastTimer;
  const current=()=>db.trees.find(t=>t.id===db.active)||db.trees[0];
  const view=new TreeView($('viewport'),$('world'),id=>select(id));
  const fmtDate=s=>{if(!s)return '—';const [y,m,d]=s.split('-');return `${+d}. ${+m}. ${y}`;};
  const normal=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const matching=(t,q)=>{const a=normal(q.trim());return M.sortPersons(t.persons.filter(p=>normal([M.fullname(p),p.place,p.job].join(' ')).includes(a)),db.preferences.sort);};
  const relationLabel=(r,i)=>r.kind==='partner'?'Partner/ka':r.a===i?'Dítě':'Rodič';
  function save(next=db){
    const status=$('saveStatus');
    try{
      M.save(next,storage);status.classList.remove('error');status.lastElementChild.textContent='Uloženo v zařízení';return true;
    }catch(e){
      status.classList.add('error');status.lastElementChild.textContent='Data nejsou uložena';
      notify(next===db?'Uložení selhalo. Změny zatím zůstaly pouze v otevřené aplikaci.':'Dokument se nepodařilo odstranit.');
      return false;
    }
  }
  function notify(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4200);}
  function updateHeader(){
    const t=current(),description=$('treeDescription');
    $('treeTitle').textContent=t.name;
    const sampleDescriptions=['Ukázkový rodokmen se smyšlenými údaji.','Ukázkový dokument se smyšlenými údaji.'];
    const note=t.description?.trim();
    description.hidden=!note||sampleDescriptions.includes(note);
    description.textContent=description.hidden?'':t.description;
    $('treeSelect').innerHTML=db.trees.map(a=>`<option value="${esc(a.id)}" ${a.id===db.active?'selected':''}>${esc(a.name)}</option>`).join('');
  }
  function sideList(){const t=current(),rows=matching(t,$('sidebarSearch').value);$('sideList').innerHTML=rows.length?rows.map(p=>`<button class="person-row ${esc(p.sex)}${selected===p.id?' selected':''}" data-person="${esc(p.id)}">${avatar(p)}<span class="person-info"><strong>${esc(M.fullname(p))}</strong><small>${esc(M.lifespan(p))}</small></span></button>`).join(''):'<p class="empty-list">Žádné odpovídající osoby.</p>';}
  function table(){const t=current(),rows=matching(t,$('tableSearch').value);$('personTable').innerHTML=rows.map(p=>`<tr><td><button class="table-name" data-person="${esc(p.id)}">${avatar(p)}${esc(M.fullname(p))}</button></td><td>${esc(fmtDate(p.birth))}</td><td>${esc(fmtDate(p.death))}</td><td>${esc(p.place||'—')}</td><td>${esc(p.job||'—')}</td><td><button class="btn secondary slim" data-edit="${esc(p.id)}">Upravit</button></td></tr>`).join('');$('tableEmpty').textContent=t.persons.length?'Žádná odpovídající osoba.':'Zatím nebyla přidána žádná osoba.';$('tableEmpty').hidden=!!rows.length;}
  // Volby vzhledu a řazení jsou společné pro všechny místní rodokmeny.
  function updateAppearance(){
    const {theme,palette}=db.preferences;document.documentElement.dataset.theme=theme;document.documentElement.dataset.palette=palette;
    document.querySelectorAll('.mode-option').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===theme)));
    $('paletteSelect').value=palette;
  }
  function initAppearance(){
    const paletteSelect=$('paletteSelect');
    paletteSelect.innerHTML=Object.entries(M.PALETTES).map(([value,name])=>`<option value="${value}">${esc(name)}</option>`).join('');
    paletteSelect.onchange=()=>{db.preferences.palette=paletteSelect.value;updateAppearance();save();};
    document.querySelectorAll('.mode-option').forEach(b=>b.addEventListener('click',()=>{db.preferences.theme=b.dataset.theme;updateAppearance();save();}));
    updateAppearance();
  }
  function closeSort(except=null){let wasOpen=false;document.querySelectorAll('.sort-control').forEach(c=>{if(c===except)return;const m=c.querySelector('.sort-menu'),b=c.querySelector('.sort-toggle');if(!m.hidden)wasOpen=true;m.hidden=true;b.setAttribute('aria-expanded','false');});return wasOpen;}
  function updateSortMenus(){document.querySelectorAll('.sort-control').forEach(c=>{const m=c.querySelector('.sort-menu'),b=c.querySelector('.sort-toggle');b.title=`Seřadit osoby: ${M.SORTS[db.preferences.sort]}`;m.innerHTML=Object.entries(M.SORTS).map(([v,n])=>`<button type="button" class="sort-option" data-sort="${v}" aria-pressed="${v===db.preferences.sort}"><span>${esc(n)}</span><span class="tick" aria-hidden="true">${v===db.preferences.sort?'✓':''}</span></button>`).join('');});}
  function initSorting(){
    updateSortMenus();document.querySelectorAll('.sort-control').forEach(c=>{const m=c.querySelector('.sort-menu'),b=c.querySelector('.sort-toggle');b.onclick=()=>{const open=m.hidden;closeSort(c);m.hidden=!open;b.setAttribute('aria-expanded',String(open));};m.onclick=e=>{const opt=e.target.closest('[data-sort]');if(!opt)return;db.preferences.sort=opt.dataset.sort;updateSortMenus();closeSort();b.focus();sideList();table();save();};});
    document.addEventListener('click',e=>{if(!e.target.closest('.sort-control'))closeSort();});
  }
  function noteEditorRow(note={type:'general',text:''}){return `<div class="note-editor-row" data-note-row><div class="note-editor-head"><select aria-label="Typ poznámky" class="note-kind">${Object.entries(M.NOTE_TYPES).map(([v,n])=>`<option value="${v}" ${note.type===v?'selected':''}>${esc(n)}</option>`).join('')}</select><button type="button" class="icon-btn" data-remove-note title="Odstranit poznámku" aria-label="Odstranit poznámku">×</button></div><textarea class="note-text" aria-label="Text poznámky" rows="3" maxlength="2000" placeholder="Napište poznámku…">${esc(note.text)}</textarea></div>`;}
  function inspector(){
    const t=current(),p=M.get(t,selected),panel=$('inspector');
    panel.hidden=!p;
    if(!p){panel.replaceChildren();return;}
    const rs=M.relationsOf(t,p.id).sort((a,b)=>relationLabel(a,p.id).localeCompare(relationLabel(b,p.id),'cs'));
    const info=[['Datum narození',fmtDate(p.birth)],['Datum úmrtí',p.death?fmtDate(p.death):'Neuvedeno'],['Místo narození',p.place||'Neuvedeno'],['Povolání',p.job||'Neuvedeno']];
    panel.innerHTML=`<div class="inspector-header"><h2>Detail osoby</h2><button class="icon-btn" data-action="deselect" aria-label="Zavřít detail" title="Zavřít detail">×</button></div><div class="inspector-content"><div class="profile">${avatar(p,true)}<h3>${esc(M.fullname(p))}</h3><p>${esc(M.lifespan(p))}</p><button class="btn secondary slim" data-edit="${esc(p.id)}">Upravit osobu</button></div><div class="detail-section"><h3>ZÁKLADNÍ ÚDAJE</h3><dl class="detail-grid">${info.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></div><div class="detail-section"><h3>RODINNÉ VAZBY (${rs.length})</h3>${rs.length?rs.map(r=>{const other=M.get(t,M.related(r,p.id));return other?`<div class="relation-row"><button class="link-person" data-person="${esc(other.id)}" title="${esc(M.fullname(other))}">${esc(M.fullname(other))}</button><span>${relationLabel(r,p.id)}</span><button class="unlink" data-unlink="${esc(r.id)}" aria-label="Odstranit vazbu s osobou ${esc(M.fullname(other))}" title="Odstranit vazbu">×</button></div>`:'';}).join(''):'<p>Žádné rodinné vazby.</p>'}<div class="detail-actions"><button class="btn secondary slim" data-action="link">＋ Přidat vazbu</button><button class="btn secondary slim" data-action="relative">＋ Přidat příbuzného</button></div></div><div class="detail-section"><h3>POZNÁMKY</h3>${M.notesOf(p).length?M.notesOf(p).map(n=>`<div class="typed-note"><span class="note-type">${esc(M.NOTE_TYPES[n.type])}</span><p>${esc(n.text)}</p></div>`).join(''):'<p>Bez poznámek.</p>'}</div><div class="detail-actions"><button class="btn danger slim" data-action="delete">Odstranit osobu</button></div></div>`;
  }
  function draw(fit=false){const t=current();const shown=viewMode==='branch'&&selected?M.branch(t,selected):t;view.render(shown,selected,fit);$('viewMode').value=viewMode;}
  function refresh(fit=false){updateHeader();sideList();table();inspector();draw(fit);if(page==='nastaveni'){const t=current();$('settingsName').value=t.name;$('settingsNote').value=t.description;}}
  function select(id,go=false){if(!M.get(current(),id))return;selected=id;if(go){location.hash='strom';setPage('strom');}sideList();inspector();if(viewMode==='branch')draw(true);else{view.highlight(id);requestAnimationFrame(()=>{view.apply();view.center(id);});}}
  function setPage(p){page=['strom','osoby','nastaveni'].includes(p)?p:'strom';document.body.classList.toggle('tree-page',page==='strom');closeSort();for(const el of document.querySelectorAll('.page'))el.hidden=el.id!=='page-'+page;for(const el of document.querySelectorAll('nav a')){el.classList.toggle('active',el.dataset.page===page);if(el.dataset.page===page)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');}if(page!=='strom')document.body.classList.remove('expanded');if(page==='nastaveni'){const t=current();$('settingsName').value=t.name;$('settingsNote').value=t.description;}if(page==='osoby')table();if(page==='strom')requestAnimationFrame(()=>view.fit());}
  const modal=$('modal');function open(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!modal.open)modal.showModal();}function close(){modal.close();}
  const actions=(label='Uložit')=>`<div class="error-msg" id="formError" role="alert"></div><div class="modal-actions"><button type="button" class="btn secondary" data-cancel>Zrušit</button><button class="btn primary" type="submit">${label}</button></div>`;
  function error(e){$('formError').textContent=e.message||String(e);}
  function options(t,except){return t.persons.filter(p=>p.id!==except).sort((a,b)=>M.fullname(a).localeCompare(M.fullname(b),'cs')).map(p=>`<option value="${esc(p.id)}">${esc(M.fullname(p))}</option>`).join('');}
  function kindOptions(){return '<option value="parent">Rodič</option><option value="child">Dítě</option><option value="partner">Partner/ka</option>';}
  // Příbuzný je zadán vůči vybrané osobě: rodič => nový a, vybraný b; dítě naopak.
  function link(t,base,other,kind){return kind==='parent'?M.addRelation(t,'parent',other,base):kind==='child'?M.addRelation(t,'parent',base,other):M.addRelation(t,'partner',base,other);}
  function picture(file){return new Promise((resolve,reject)=>{if(!file){resolve('');return;}if(!/^image\//.test(file.type)){reject(Error('Vyberte obrázek.'));return;}if(file.size>20*1024*1024){reject(Error('Obrázek je příliš velký (max. 20 MB).'));return;}const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{const ratio=Math.min(1,420/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.78));}catch(e){reject(Error('Obrázek se nepodařilo zpracovat.'));}finally{URL.revokeObjectURL(url);}};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Obrázek nelze načíst.'));};img.src=url;});}
  function personForm(id=null,relativeTo=null){const t=current(),old=id?M.get(t,id):null,p=old||M.person(),base=relativeTo?M.get(t,relativeTo):null;let photo=p.photo;
    open(old?'Upravit osobu':base?`Přidat příbuzného`:'Přidat osobu',`<form id="personForm"><div class="form-grid"><div><label for="first">Jméno</label><input id="first" name="first" maxlength="80" value="${esc(p.first)}" autofocus></div><div><label for="last">Příjmení</label><input id="last" name="last" maxlength="80" value="${esc(p.last)}"></div><div class="full"><label for="sex">Pohlaví</label><select id="sex" name="sex">${[['unknown','Neuvedeno'],['male','Muž'],['female','Žena']].map(([v,n])=>`<option value="${v}" ${p.sex===v?'selected':''}>${n}</option>`).join('')}</select></div><div><label for="birth">Datum narození</label><input id="birth" name="birth" type="date" value="${esc(p.birth)}" min="0001-01-01" max="9999-12-31"></div><div><label for="death">Datum úmrtí</label><input id="death" name="death" type="date" value="${esc(p.death)}" min="0001-01-01" max="9999-12-31"></div><div><label for="place">Místo narození</label><input id="place" name="place" maxlength="120" value="${esc(p.place)}"></div><div><label for="job">Povolání</label><input id="job" name="job" maxlength="120" value="${esc(p.job)}"></div><div class="full"><label>Poznámky</label><div class="notes-editor" id="notesEditor">${(M.notesOf(p).length?M.notesOf(p):[{type:'general',text:''}]).map(noteEditorRow).join('')}</div><button type="button" id="addNote" class="btn secondary slim note-add">＋ Přidat další poznámku</button></div><div class="full"><label for="photo">Fotografie (volitelná)</label><div class="photo-row"><span id="photoPreview">${avatar(p)}</span><input id="photo" type="file" accept="image/*"><button type="button" id="removePhoto" class="btn secondary slim" ${photo?'':'disabled'}>Odebrat</button></div></div>${base?`<div class="full"><label for="kind">Vztah k osobě ${esc(M.fullname(base))}</label><select id="kind">${kindOptions()}</select></div>`:''}</div>${actions(old?'Uložit změny':'Přidat osobu')}</form>`);
    $('addNote').onclick=()=>{$('notesEditor').insertAdjacentHTML('beforeend',noteEditorRow());$('notesEditor').lastElementChild.querySelector('.note-kind').focus();};$('notesEditor').onclick=e=>{const b=e.target.closest('[data-remove-note]');if(b)b.closest('[data-note-row]').remove();};
    let pending=false;$('photo').addEventListener('change',async e=>{if(!e.target.files[0])return;pending=true;try{photo=await picture(e.target.files[0]);$('photoPreview').innerHTML=avatar({...p,photo});$('removePhoto').disabled=false;$('formError').textContent='';}catch(e){error(e);}finally{pending=false;}});$('removePhoto').onclick=()=>{photo='';$('photo').value='';$('photoPreview').innerHTML=avatar({...p,photo:''});$('removePhoto').disabled=true;};
    $('personForm').onsubmit=e=>{e.preventDefault();if(pending){error(Error('Počkejte na zpracování fotografie.'));return;}try{const fd=new FormData(e.target),next={...p,photo};for(const k of ['first','last','sex','birth','death','place','job'])next[k]=String(fd.get(k)||'').trim();next.notes=[...$('notesEditor').querySelectorAll('[data-note-row]')].map(row=>({type:row.querySelector('.note-kind').value,text:row.querySelector('.note-text').value.trim()})).filter(n=>n.text);next.note=next.notes.map(n=>n.text).join('\n\n');M.validatePerson(next);if(old){Object.assign(old,next);}else{t.persons.push(next);try{if(base)link(t,base.id,next.id,$('kind').value);}catch(err){t.persons.pop();throw err;}}selected=next.id;viewMode='all';const ok=save();close();location.hash='strom';setPage('strom');refresh(true);if(ok)notify(old?'Změny osoby uloženy.':'Osoba přidána do rodokmenu.');}catch(e){error(e);}};
  }
  function relationForm(){const t=current(),p=M.get(t,selected);if(!p)return;if(t.persons.length<2){notify('Nejdříve přidejte další osobu.');return;}open('Přidat rodinnou vazbu',`<form id="relationForm"><p style="margin-top:9px;color:var(--muted)">Vztah k osobě <strong>${esc(M.fullname(p))}</strong></p><label for="other">Vyberte osobu</label><select id="other" required><option value="">— Vyberte —</option>${options(t,p.id)}</select><label for="kind">Vybraná osoba je</label><select id="kind">${kindOptions()}</select>${actions('Přidat vazbu')}</form>`);$('relationForm').onsubmit=e=>{e.preventDefault();try{link(t,p.id,$('other').value,$('kind').value);const ok=save();close();refresh(true);if(ok)notify('Rodinná vazba přidána.');}catch(e){error(e);}};}
  function confirmAction(title,text,label,fn){open(title,`<p>${esc(text)}</p><div class="modal-actions"><button type="button" class="btn secondary" data-cancel>Zrušit</button><button id="confirmAction" class="btn danger">${esc(label)}</button></div>`);$('confirmAction').onclick=()=>{close();fn();};}
  function removePerson(){const t=current(),p=M.get(t,selected);if(!p)return;confirmAction('Odstranit osobu',`Opravdu odstranit osobu ${M.fullname(p)}? Zmizí také všechny její rodinné vazby.`,'Odstranit',()=>{M.removePerson(t,p.id);selected=null;viewMode='all';const ok=save();refresh(true);if(ok)notify('Osoba odstraněna.');});}
  function unlink(id){const t=current();confirmAction('Odstranit vazbu','Tím se odstraní pouze spojení mezi osobami. Obě osoby zůstanou v evidenci.','Odstranit vazbu',()=>{t.relations=t.relations.filter(r=>r.id!==id);const ok=save();refresh(true);if(ok)notify('Vazba odstraněna.');});}
  function newTree(){open('Nový rodokmen',`<form id="newTreeForm"><label for="newName">Název rodokmenu</label><input id="newName" required maxlength="100" placeholder="Např. Rodina Svobodových" autofocus><label for="newDescription">Popis (volitelný)</label><textarea id="newDescription" rows="3" maxlength="500"></textarea>${actions('Vytvořit rodokmen')}</form>`);$('newTreeForm').onsubmit=e=>{e.preventDefault();const n=$('newName').value.trim();if(!n){error(Error('Zadejte název rodokmenu.'));return;}const t=M.tree(n,$('newDescription').value.trim());db.trees.push(t);db.active=t.id;selected=null;viewMode='all';$('sidebarSearch').value=$('tableSearch').value='';save();close();location.hash='strom';setPage('strom');refresh(true);};}
  function removeTree(){
    const tree=current();
    confirmAction('Odstranit dokument',`Opravdu odstranit dokument „${tree.name}“ včetně všech osob a vazeb? Tuto akci nelze vrátit.`,'Odstranit dokument',()=>{
      const trees=db.trees.filter(t=>t.id!==tree.id);
      if(!trees.length)trees.push(M.tree());
      const next={...db,trees,active:trees[0].id};
      if(!save(next))return;
      db=next;selected=null;viewMode='all';
      $('sidebarSearch').value=$('tableSearch').value='';
      refresh(true);notify('Dokument odstraněn.');
    });
  }
  $('deleteTree').onclick=removeTree;
  $('treeSelect').onchange=e=>{db.active=e.target.value;selected=null;viewMode='all';$('sidebarSearch').value=$('tableSearch').value='';save();refresh(true);};
  $('settingsForm').onsubmit=e=>{e.preventDefault();const name=$('settingsName').value.trim();if(!name){notify('Název nesmí být prázdný.');return;}const t=current();t.name=name;t.description=$('settingsNote').value.trim();const ok=save();refresh(false);if(ok)notify('Nastavení uloženo.');};
  $('newTree').onclick=newTree;$('addPerson').onclick=$('emptyAdd').onclick=()=>personForm();$('sidebarSearch').oninput=sideList;$('tableSearch').oninput=table;
  $('sideList').onclick=e=>{const b=e.target.closest('[data-person]');if(b)select(b.dataset.person);};$('personTable').onclick=e=>{const b=e.target.closest('[data-edit],[data-person]');if(b){if(b.dataset.edit)personForm(b.dataset.edit);else select(b.dataset.person,true);}};
  $('inspector').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.person)select(b.dataset.person);else if(b.dataset.edit)personForm(b.dataset.edit);else if(b.dataset.unlink)unlink(b.dataset.unlink);else if(b.dataset.action==='link')relationForm();else if(b.dataset.action==='relative')personForm(null,selected);else if(b.dataset.action==='delete')removePerson();else if(b.dataset.action==='deselect'){selected=null;viewMode='all';sideList();inspector();draw(true);$('viewport').focus({preventScroll:true});}};
  $('viewMode').onchange=e=>{viewMode=e.target.value;if(viewMode==='branch'&&!selected){viewMode='all';notify('Nejprve vyberte osobu.');}draw(true);};$('zoomIn').onclick=()=>view.zoom(1.2);$('zoomOut').onclick=()=>view.zoom(1/1.2);$('fit').onclick=()=>view.fit();$('expand').onclick=()=>{document.body.classList.toggle('expanded');const expanded=document.body.classList.contains('expanded');$('expand').title=expanded?'Ukončit rozšířené zobrazení':'Rozšířit zobrazení';$('expand').setAttribute('aria-label',$('expand').title);requestAnimationFrame(()=>view.fit());};
  $('closeModal').onclick=close;modal.addEventListener('click',e=>{if(e.target.closest('[data-cancel]'))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'){const active=document.activeElement?.closest?.('.sort-control');if(closeSort()){active?.querySelector('.sort-toggle')?.focus();return;}if(!modal.open&&document.body.classList.contains('expanded'))$('expand').click();}});window.addEventListener('hashchange',()=>setPage(location.hash.slice(1)));let resizeTimer;window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(page==='strom')view.fit();},150);});
  initAppearance();initSorting();setPage(location.hash.slice(1));refresh(true);save();
})();
