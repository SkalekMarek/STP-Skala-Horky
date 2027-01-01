/* Stav aplikace, formuláře, navigace a napojení na datovou vrstvu. */
(function(){
  'use strict';
  const M=Model,{TreeView,esc,avatar}=TreeUI,$=id=>document.getElementById(id);
  // Přístup k úložišti může být v některých prohlížečích zakázaný.
  let storedVersion;
  const storage={
    getItem:k=>window.localStorage.getItem(k),
    setItem:(k,v)=>{window.localStorage.setItem(k,v);storedVersion=v;}
  };
  let db=M.load(storage),selected=null,page='strom',toastTimer,editorOrigin=null;
  const current=()=>db.trees.find(t=>t.id===db.active)||db.trees[0];
  const treePanel=$('treePanel'), workspace=$('page-strom'), treeSheet=$('treeSheet'), inspectorPanel=$('inspector');
  const compactLayout=window.matchMedia('(max-width:640px), (pointer:coarse) and (max-width:1000px) and (max-height:540px)');
  const view=new TreeView($('viewport'),$('world'),id=>select(id));
  function placeInspector(){
    let destination=workspace;
    if(compactLayout.matches)destination=treeSheet;
    else if(document.body.classList.contains('expanded'))destination=treePanel;
    if(inspectorPanel.parentElement!==destination)destination.append(inspectorPanel);
  }
  function syncTreeLayout(){
    const sidebar=$('peopleSidebar'), status=$('saveStatus');
    view.controlsOverlay=!compactLayout.matches;
    if(compactLayout.matches){
      treeSheet.append(sidebar);
      document.querySelector('.heading').append(status);
    }else{
      treeSheet.close();
      treePanel.before(sidebar);
      document.querySelector('.topbar').append(status);
    }
    placeInspector();
    if(page==='strom')requestAnimationFrame(()=>view.fit());
  }
  function showTreeSheet(panel){
    if(!compactLayout.matches)return;
    treeSheet.dataset.panel=panel;
    treeSheet.setAttribute('aria-labelledby',panel==='people'?'treePeopleTitle':'inspectorTitle');
    if(!treeSheet.open)treeSheet.showModal();
    const close=panel==='people'?$('closeTreePeople'):$('inspector').querySelector('[data-action="deselect"]');
    close.focus({preventScroll:true});
  }
  $('treePeople').onclick=()=>showTreeSheet('people');
  $('closeTreePeople').onclick=()=>treeSheet.close();
  treeSheet.addEventListener('click',event=>{if(event.target===treeSheet)treeSheet.close();});
  treeSheet.addEventListener('close',()=>closeSort());
  compactLayout.addEventListener('change',syncTreeLayout);
  if(window.visualViewport){
    const viewport=window.visualViewport;
    const positionDialogs=()=>{
      const style=document.documentElement.style;
      const keyboardInset=viewport.scale===1?Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop):0;
      style.setProperty('--keyboard-inset',`${keyboardInset}px`);
      style.setProperty('--visible-height',viewport.scale===1?`${viewport.height}px`:'100dvh');
    };
    viewport.addEventListener('resize',positionDialogs);
    viewport.addEventListener('scroll',positionDialogs);
    positionDialogs();
  }
  const fmtDate=M.formatDate;
  const normal=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function birthplace(person){
    const place=Places.location(M.eventsOf(person).find(event=>event.type==='birth')?.location);
    return place?Places.displayName(place):person.place||'';
  }
  const matching=(t,q)=>{
    const query=normal(q.trim());
    return M.sortPersons(t.persons.filter(p=>{
      const names=(p.names||[]).map(name=>[name.first,name.last].filter(Boolean).join(' '));
      const attributes=M.attributesOf(p).flatMap(record=>[record.title,record.place,record.value]);
      return normal([M.fullname(p),p.nickname,p.callName,p.place,birthplace(p),p.job,...names,...attributes].join(' ')).includes(query);
    }),db.preferences.sort);
  };
  function save(next=db,failureMessage){
    const status=$('saveStatus');
    try{
      M.save(next,storage);status.classList.remove('error');status.lastElementChild.textContent='Uloženo v zařízení';return true;
    }catch(e){
      status.classList.add('error');status.lastElementChild.textContent='Data nejsou uložena';
      if(failureMessage!==null)notify(failureMessage||'Uložení selhalo. Změny zatím zůstaly pouze v otevřené aplikaci.');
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
    const picker=$('treeSelect'), canSwitch=db.trees.length>1;
    picker.hidden=!canSwitch;
    picker.previousElementSibling.hidden=!canSwitch;
    picker.innerHTML=db.trees.map(a=>`<option value="${esc(a.id)}" ${a.id===db.active?'selected':''}>${esc(a.name)}</option>`).join('');
  }
  function sideList(){const t=current(),rows=matching(t,$('sidebarSearch').value);$('sideList').innerHTML=rows.length?rows.map(p=>`<button class="person-row ${esc(p.sex)}${selected===p.id?' selected':''}" data-person="${esc(p.id)}">${avatar(p)}<span class="person-info"><strong>${esc(M.fullname(p))}</strong><small>${esc(M.lifespan(p))}</small></span></button>`).join(''):'<p class="empty-list">Žádné odpovídající osoby.</p>';}
  function table(){
    const t=current(),rows=matching(t,$('tableSearch').value);
    $('personTable').innerHTML=rows.map(p=>`<tr role="row">
      <td role="cell" class="person-name-cell"><button class="table-name" data-person="${esc(p.id)}">${avatar(p)}<span>${esc(M.fullname(p))}</span></button></td>
      <td role="cell" class="person-fact" ${p.birth?'':'data-empty'}><span class="mobile-cell-label" aria-hidden="true">Narození</span>${esc(fmtDate(p.birth))}</td>
      <td role="cell" class="person-fact" ${p.death?'':'data-empty'}><span class="mobile-cell-label" aria-hidden="true">Úmrtí</span>${esc(fmtDate(p.death))}</td>
      <td role="cell" class="person-fact person-place" ${p.place?'':'data-empty'}><span class="mobile-cell-label" aria-hidden="true">Místo narození</span>${esc(birthplace(p)||'—')}</td>
      <td role="cell" class="person-edit-cell"><button class="btn secondary slim" data-edit="${esc(p.id)}">Upravit</button></td>
    </tr>`).join('');
    $('tableEmpty').textContent=t.persons.length?'Žádná odpovídající osoba.':'Zatím nebyla přidána žádná osoba.';
    $('tableEmpty').hidden=!!rows.length;
  }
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
  function detailSection(title,items){
    if(!items.length)return '';
    return `<div class="detail-section"><h3>${title}</h3><dl class="detail-grid">
      ${items.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}
    </dl></div>`;
  }
  function inspector(){
    const t=current(),p=M.get(t,selected),panel=$('inspector');
    panel.hidden=!p;
    if(!p){
      if(treeSheet.dataset.panel==='person')treeSheet.close();
      panel.replaceChildren();
      return;
    }
    const birth=p.birth?.trim(), death=p.death?.trim();
    const years=[M.year(birth),M.year(death)].filter(Boolean).join(' – ');
    const info=[
      ['Datum narození',birth?fmtDate(birth):''],
      ['Datum úmrtí',death?fmtDate(death):''],
      ['Místo narození',birthplace(p).trim()]
    ].filter(([,value])=>value);
    const attributes=M.attributesOf(p).map(record=>{
      if(!M.isDatedAttribute(record))return [record.label,record.value];
      const place=Places.location(record.location);
      const date=record.date?fmtDate(record.date):'';
      return [M.ATTRIBUTE_TYPES[record.type],[record.title||record.description,place?Places.displayName(place):record.place,date]
        .filter(Boolean).join(' · ')];
    }).filter(([label,value])=>label&&value);
    const notes=M.notesOf(p);
    const relations=M.relationsOf(t,p.id);
    // Stejný detail osoby funguje v normálním i rozšířeném stromu.
    const relationGroups=[
      ['Rodiče',r=>r.kind==='parent'&&r.b===p.id],
      ['Partneři',r=>r.kind==='partner'],
      ['Děti',r=>r.kind==='parent'&&r.a===p.id],
      ['Ostatní vztahy',r=>r.kind==='association']
    ].map(([label,belongs])=>{
      const rows=relations.filter(belongs).map(r=>({r,other:M.get(t,M.related(r,p.id))}))
        .filter(({other})=>other)
        .sort((a,b)=>M.fullname(a.other).localeCompare(M.fullname(b.other),'cs'))
        .map(({r,other})=>{
          const name=esc(M.fullname(other));
          const subtype=M.relationTypeLabel(r.kind,r.type);
          const description=r.kind==='association'?r.label:
            r.kind==='parent'&&r.a===p.id?[M.childLabel(other),subtype].filter(Boolean).join(' · '):subtype;
          return `<div class="relation-row">
            <button type="button" class="link-person" data-person="${esc(other.id)}" title="${name}">${avatar(other)}
              <span class="relation-text"><span class="relation-name">${name}</span>${description?`<small class="relation-kind">${esc(description)}</small>`:''}</span>
            </button>
            <button type="button" class="unlink" data-unlink="${esc(r.id)}" aria-label="Odstranit vazbu s osobou ${name}" title="Odstranit vazbu">×</button>
          </div>`;
        }).join('');
      return rows?`<div class="relation-group"><h4>${label}</h4>${rows}</div>`:'';
    }).join('');
    panel.innerHTML=`
      <div class="inspector-header">
        <h2 id="inspectorTitle">Detail osoby</h2>
        <button class="icon-btn" data-action="deselect" aria-label="Zavřít detail" title="Zavřít detail">×</button>
      </div>
      <div class="inspector-content">
        <div class="profile">
          ${avatar(p,true)}<h3>${esc(M.fullname(p))}</h3>
          ${years?`<p>${esc(years)}</p>`:''}
          <button class="btn secondary slim" data-edit="${esc(p.id)}">Upravit osobu</button>
        </div>
        ${detailSection('ZÁKLADNÍ ÚDAJE',info)}
        ${detailSection('ATRIBUTY OSOBY',attributes)}
        <div class="detail-section">
          <h3>RODINA A VZTAHY</h3>${relationGroups}
          <div class="detail-actions">
            <button class="btn secondary slim" data-action="link">＋ Přidat vazbu</button>
            <button class="btn secondary slim" data-action="relative">＋ Přidat příbuzného</button>
          </div>
        </div>
        ${notes.length?`<div class="detail-section"><h3>POZNÁMKY</h3>
          ${notes.map(note=>`<div class="typed-note"><span class="note-type">${esc(M.NOTE_TYPES[note.type])}</span><p>${esc(note.text)}</p></div>`).join('')}
        </div>`:''}
        <div class="detail-actions"><button class="btn danger slim" data-action="delete">Odstranit osobu</button></div>
      </div>`;
  }
  function draw(fit=false){view.render(current(),selected,fit);}
  function refresh(fit=false){
    updateHeader();sideList();table();inspector();draw(fit);
    if(page==='nastaveni'){const t=current();$('settingsName').value=t.name;$('settingsNote').value=t.description;}
    if(page==='mapa')eventMap.show(current());
  }
  function select(id,{go=false,fromList=false}={}){
    if(!M.get(current(),id))return;
    selected=id;
    if(go){history.pushState(null,'','#strom');setPage('strom');}
    sideList();inspector();view.highlight(id);
    $('inspector').scrollTop=0;
    showTreeSheet('person');
    requestAnimationFrame(()=>{
      if(selected!==id||page!=='strom')return;
      view.apply();view.center(id,fromList);
    });
  }
  function setPage(p){
    page=['strom','osoby','mapa','nastaveni','upravit'].includes(p)?p:'strom';
    if(page!=='strom')treeSheet.close();
    document.body.classList.toggle('tree-page',page==='strom');
    document.body.classList.toggle('person-editing',page==='upravit');
    closeSort();
    for(const el of document.querySelectorAll('.page'))el.hidden=el.id!=='page-'+page;
    for(const el of document.querySelectorAll('nav a')){
      el.classList.toggle('active',el.dataset.page===page);
      if(el.dataset.page===page)el.setAttribute('aria-current','page');
      else el.removeAttribute('aria-current');
    }
    if(page!=='strom'&&document.body.classList.contains('expanded'))exitTreeFullscreen();
    if(page==='nastaveni'){const t=current();$('settingsName').value=t.name;$('settingsNote').value=t.description;}
    if(page==='osoby')table();
    if(page==='mapa')eventMap.show(current());
    if(page==='strom')requestAnimationFrame(()=>view.fit());
  }
  const editorForm=$('personEditorForm');
  const editor=PersonEditor.editor(editorForm,{onSave:commitPerson,onBack:backFromEditor});
  const eventMap=EventMap.create($('page-mapa'),{
    openPerson:id=>select(id,{go:true,fromList:true}),
    editPerson:id=>personForm(id)
  });

  function personForm(id=null,relativeTo=null){
    const tree=current(), old=id?M.get(tree,id):null;
    if(id&&!old)return;
    const parent=relativeTo?M.get(tree,relativeTo):null;
    const backLabel={strom:'Rodokmen',osoby:'Evidence osob',mapa:'Mapa',nastaveni:'Nastavení'}[page];
    editorOrigin={page,id,sheet:treeSheet.open,focus:document.activeElement,scroll:window.scrollY,storage:storedVersion};
    setPage('upravit');
    editor.start(tree,old||M.person(),parent,backLabel);
    history.pushState(null,'','#upravit');
    window.scrollTo(0,0);
    $('personEditorTitle').focus({preventScroll:true});
  }

  function mayLeaveEditor(){return !editor.saving&&(!editor.dirty||window.confirm('Zahodit neuložené změny osoby?'));}
  function restoreEditorFocus(destination,origin,id){
    window.scrollTo(0,destination===origin.page?origin.scroll:0);
    if(destination==='osoby'&&id){
      const edit=[...$('personTable').querySelectorAll('[data-edit]')].find(button=>button.dataset.edit===id);
      (edit||$('tableSearch')).focus({preventScroll:true});
    }else if(destination===origin.page&&origin.focus?.isConnected){
      origin.focus.focus({preventScroll:true});
    }
  }
  function finishEditor(destination,id){
    const origin=editorOrigin;
    editor.stop();editorOrigin=null;
    history.replaceState(null,'',`#${destination}`);
    setPage(destination);
    refresh(true);
    restoreEditorFocus(destination,origin,id);
    if(destination==='strom'&&origin.sheet&&selected)showTreeSheet('person');
  }
  function backFromEditor(){
    if(editorOrigin&&mayLeaveEditor())finishEditor(editorOrigin.page,editorOrigin.id);
  }
  function routePage(){
    const destination=location.hash.slice(1);
    if(destination==='upravit'){
      if(editorOrigin)return;
      history.replaceState(null,'','#osoby');setPage('osoby');return;
    }
    if(editorOrigin){
      if(!mayLeaveEditor()){history.pushState(null,'','#upravit');return;}
      editor.stop();editorOrigin=null;
    }
    const previous=page;
    setPage(destination);
    if(page!==previous)window.scrollTo(0,0);
  }

  const fullscreenElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
  let nativeTreeFullscreen=false;
  function setTreeExpanded(expanded){
    document.body.classList.toggle('expanded',expanded);
    // Nativní fullscreen zobrazuje jen podstrom zvoleného elementu.
    // Přesouváme existující panel, aby se zachovaly jeho události a obsah.
    placeInspector();
    const button=$('expand');
    button.textContent=expanded?'×':'⛶';
    button.title=expanded?'Ukončit celou obrazovku':'Zobrazit na celou obrazovku';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(expanded));
    requestAnimationFrame(()=>view.fit());
  }
  function enterTreeFullscreen(){
    setTreeExpanded(true);
    if(compactLayout.matches)return;
    const request=treePanel.requestFullscreen||treePanel.webkitRequestFullscreen;
    if(request){
      // Pokud prohlížeč vlastní režim nepovolí, strom už vyplňuje celý jeho výřez.
      try{Promise.resolve(request.call(treePanel)).catch(()=>{});}catch{}
    }
  }
  function exitTreeFullscreen(){
    setTreeExpanded(false);
    if(fullscreenElement()===treePanel){
      const exit=document.exitFullscreen||document.webkitExitFullscreen;
      if(exit)Promise.resolve(exit.call(document)).catch(()=>{});
    }
  }
  function onFullscreenChange(){
    const fullscreen=fullscreenElement()===treePanel;
    if(fullscreen&&page!=='strom'){exitTreeFullscreen();return;}
    if(fullscreen!==nativeTreeFullscreen)setTreeExpanded(fullscreen);
    nativeTreeFullscreen=fullscreen;
  }
  document.addEventListener('fullscreenchange',onFullscreenChange);
  document.addEventListener('webkitfullscreenchange',onFullscreenChange);

  window.addEventListener('beforeunload',event=>{
    if(!editor.dirty&&!editor.saving)return;
    event.preventDefault();event.returnValue='';
  });

  async function discardFiles(ids){
    try{await PersonFiles.remove(ids);}
    catch(error){console.warn('Uložené přílohy se nepodařilo odebrat.',error);}
  }

  async function commitPerson(person,relations,staged){
    const tree=current(), old=M.get(tree,person.id);
    const updated=M.replacePerson(tree,person,relations);
    const next={...db,trees:db.trees.map(t=>t.id===tree.id?updated:t)};
    const assertStorageVersion=()=>{
      if(editorOrigin.storage!==undefined&&storage.getItem(M.KEY)!==editorOrigin.storage){
        throw Error('Rodokmen se mezitím změnil v jiném okně. Před další úpravou obnovte stránku.');
      }
    };
    assertStorageVersion();
    try{await PersonFiles.put(staged);}
    catch(e){throw Error('Přílohy se nepodařilo uložit. Zkontrolujte dostupné úložiště prohlížeče.',{cause:e});}
    try{
      assertStorageVersion();
      if(!save(next,null))throw Error('Změny se nepodařilo uložit. Zůstaly otevřené v editoru.');
    }catch(error){
      await discardFiles([...staged.keys()]);
      throw error;
    }
    const kept=new Set(person.attachments.map(file=>file.id));
    discardFiles((old?.attachments||[]).filter(file=>!kept.has(file.id)).map(file=>file.id));
    db=next;selected=person.id;
    finishEditor(old?editorOrigin.page:'strom',old?person.id:null);
    notify(old?'Změny osoby uloženy.':'Osoba přidána do rodokmenu.');
  }
  const modal=$('modal');function open(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;if(!modal.open)modal.showModal();}function close(){modal.close();}
  const actions=(label='Uložit')=>`<div class="error-msg" id="formError" role="alert"></div><div class="modal-actions"><button type="button" class="btn secondary" data-cancel>Zrušit</button><button class="btn primary" type="submit">${label}</button></div>`;
  function error(e){$('formError').textContent=e.message||String(e);}
  function options(t,except){return t.persons.filter(p=>p.id!==except).sort((a,b)=>M.fullname(a).localeCompare(M.fullname(b),'cs')).map(p=>`<option value="${esc(p.id)}">${esc(M.fullname(p))}</option>`).join('');}
  function kindOptions(){return '<option value="parent">Rodič</option><option value="child">Dítě</option><option value="partner">Partner/ka</option>';}
  // Příbuzný je zadán vůči vybrané osobě: rodič => nový a, vybraný b; dítě naopak.
  function link(t,base,other,kind){return kind==='parent'?M.addRelation(t,'parent',other,base):kind==='child'?M.addRelation(t,'parent',base,other):M.addRelation(t,'partner',base,other);}
  function relationForm(){const t=current(),p=M.get(t,selected);if(!p)return;if(t.persons.length<2){notify('Nejdříve přidejte další osobu.');return;}open('Přidat rodinnou vazbu',`<form id="relationForm"><p style="margin-top:9px;color:var(--muted)">Vztah k osobě <strong>${esc(M.fullname(p))}</strong></p><label for="other">Vyberte osobu</label><select id="other" required><option value="">— Vyberte —</option>${options(t,p.id)}</select><label for="kind">Vybraná osoba je</label><select id="kind">${kindOptions()}</select>${actions('Přidat vazbu')}</form>`);
    $('other').onchange=()=>{
      $('kind').querySelector('[value="child"]').textContent=M.childLabel(M.get(t,$('other').value));
    };
    $('relationForm').onsubmit=e=>{e.preventDefault();try{link(t,p.id,$('other').value,$('kind').value);const ok=save();close();refresh(true);if(ok)notify('Rodinná vazba přidána.');}catch(e){error(e);}};}
  function confirmAction(title,text,label,fn){open(title,`<p>${esc(text)}</p><div class="modal-actions"><button type="button" class="btn secondary" data-cancel>Zrušit</button><button id="confirmAction" class="btn danger">${esc(label)}</button></div>`);$('confirmAction').onclick=()=>{close();fn();};}
  function removePerson(){
    const tree=current(),p=M.get(tree,selected);
    if(!p)return;
    confirmAction('Odstranit osobu',`Opravdu odstranit osobu ${M.fullname(p)}? Zmizí také její vazby a přílohy.`,'Odstranit',()=>{
      const updated={...tree};
      M.removePerson(updated,p.id);
      const next={...db,trees:db.trees.map(t=>t.id===tree.id?updated:t)};
      if(!save(next,'Osobu se nepodařilo odstranit.'))return;
      db=next;selected=null;
      discardFiles((p.attachments||[]).map(file=>file.id));
      refresh(true);notify('Osoba odstraněna.');
    });
  }
  function unlink(id){const t=current();confirmAction('Odstranit vazbu','Tím se odstraní pouze spojení mezi osobami. Obě osoby zůstanou v evidenci.','Odstranit vazbu',()=>{t.relations=t.relations.filter(r=>r.id!==id);const ok=save();refresh(true);if(ok)notify('Vazba odstraněna.');});}
  function newTree(){open('Nový rodokmen',`<form id="newTreeForm"><label for="newName">Název rodokmenu</label><input id="newName" required maxlength="100" placeholder="Např. Rodina Svobodových" autofocus><label for="newDescription">Popis (volitelný)</label><textarea id="newDescription" rows="3" maxlength="500"></textarea>${actions('Vytvořit rodokmen')}</form>`);$('newTreeForm').onsubmit=e=>{e.preventDefault();const n=$('newName').value.trim();if(!n){error(Error('Zadejte název rodokmenu.'));return;}const t=M.tree(n,$('newDescription').value.trim());db.trees.push(t);db.active=t.id;selected=null;$('sidebarSearch').value=$('tableSearch').value='';save();close();location.hash='strom';setPage('strom');refresh(true);};}
  function removeTree(){
    const tree=current();
    confirmAction('Odstranit dokument',`Opravdu odstranit dokument „${tree.name}“ včetně všech osob, vazeb a příloh? Tuto akci nelze vrátit.`,'Odstranit dokument',()=>{
      const trees=db.trees.filter(t=>t.id!==tree.id);
      if(!trees.length)trees.push(M.tree());
      const next={...db,trees,active:trees[0].id};
      if(!save(next,'Dokument se nepodařilo odstranit.'))return;
      db=next;selected=null;
      discardFiles(tree.persons.flatMap(person=>(person.attachments||[]).map(file=>file.id)));
      $('sidebarSearch').value=$('tableSearch').value='';
      refresh(true);notify('Dokument odstraněn.');
    });
  }
  $('deleteTree').onclick=removeTree;
  $('treeSelect').onchange=e=>{db.active=e.target.value;selected=null;$('sidebarSearch').value=$('tableSearch').value='';save();refresh(true);};
  $('settingsForm').onsubmit=e=>{e.preventDefault();const name=$('settingsName').value.trim();if(!name){notify('Název nesmí být prázdný.');return;}const t=current();t.name=name;t.description=$('settingsNote').value.trim();const ok=save();refresh(false);if(ok)notify('Nastavení uloženo.');};
  $('newTree').onclick=newTree;$('addPerson').onclick=$('emptyAdd').onclick=()=>personForm();$('sidebarSearch').oninput=sideList;$('tableSearch').oninput=table;
  $('sideList').onclick=e=>{const b=e.target.closest('[data-person]');if(b)select(b.dataset.person,{fromList:true});};$('personTable').onclick=e=>{const b=e.target.closest('[data-edit],[data-person]');if(b){if(b.dataset.edit)personForm(b.dataset.edit);else select(b.dataset.person,{go:true});}};
  $('inspector').onclick=e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.person)select(b.dataset.person);
    else if(b.dataset.edit)personForm(b.dataset.edit);
    else if(b.dataset.unlink)unlink(b.dataset.unlink);
    else if(b.dataset.action==='link')relationForm();
    else if(b.dataset.action==='relative')personForm(null,selected);
    else if(b.dataset.action==='delete')removePerson();
    else if(b.dataset.action==='deselect'){
      selected=null;sideList();inspector();view.highlight(null);
      if(!compactLayout.matches){view.fit();$('viewport').focus({preventScroll:true});}
    }
  };
  $('zoomIn').onclick=()=>view.zoom(1.2);
  $('zoomOut').onclick=()=>view.zoom(1/1.2);
  $('fit').onclick=()=>view.fit();
  $('expand').onclick=()=>{
    if(document.body.classList.contains('expanded'))exitTreeFullscreen();
    else enterTreeFullscreen();
  };
  $('closeModal').onclick=close;modal.addEventListener('click',e=>{if(e.target.closest('[data-cancel]'))close();});
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const active=document.activeElement?.closest?.('.sort-control');
    if(closeSort()){
      e.preventDefault();active?.querySelector('.sort-toggle')?.focus();return;
    }
    if(!treeSheet.open&&!modal.open&&document.body.classList.contains('expanded'))exitTreeFullscreen();
  });
  window.addEventListener('hashchange',routePage);
  const treeResize=new ResizeObserver(()=>{if(page==='strom')view.resize();});
  treeResize.observe($('viewport'));
  syncTreeLayout();initAppearance();initSorting();routePage();refresh(true);save();
})();
