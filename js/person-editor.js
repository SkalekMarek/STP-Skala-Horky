/* Editor osoby a rozepsané změny před uložením. */
(function(root){
  'use strict';
  const M=root.Model,{esc,avatar}=root.TreeUI,files=root.PersonFiles;
  const familyRoles={parent:'Rodič',child:'Dítě',partner:'Partner/ka'};
  const roles={...familyRoles,association:'Jiný vztah'};
  const identityFields=['first','last','sex','title','suffix','nickname','callName'];
  const typesFor=role=>role==='partner'?M.PARTNER_TYPES:M.PARENT_TYPES;
  const options=(values,current)=>Object.entries(values).map(([v,n])=>
    `<option value="${esc(v)}"${v===current?' selected':''}>${esc(n)}</option>`).join('');
  const input=(key,label,value='',attrs='')=>
    `<label>${label}<input name="${key}" value="${esc(value)}" ${attrs}></label>`;
  const area=(key,label,value='',max=2000)=>
    `<label class="record-wide">${label}<textarea name="${key}" rows="3" maxlength="${max}">${esc(value)}</textarea></label>`;
  const choice=(key,label,values,current)=>
    `<label>${label}<select name="${key}">${options(values,current)}</select></label>`;

  function dateField(name,label,value){
    const id=`event-${name}-${M.id()}`;
    return `<div class="calendar-field">
      <label for="${id}">${label}</label>
      <div class="calendar-anchor">
        <input id="${id}" name="${name}" maxlength="80" autocomplete="off" placeholder="Např. 17. 1. 1962" value="${esc(value?M.formatDate(value):'')}">
        <button type="button" class="icon-btn calendar-toggle" data-calendar aria-label="Kalendář" title="Kalendář" aria-controls="eventCalendar" aria-haspopup="dialog" aria-expanded="false">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true">
            <rect x="3.5" y="5.5" width="17" height="15" rx="2.25"/>
            <path d="M7.5 3.5v4m9-4v4M3.5 10.5h17M8 14.5h1.5m5 0H16M8 17.5h1.5m5 0H16"/>
          </svg>
        </button>
      </div>
    </div>`;
  }

  function dateFields(value,attribute){
    const {date,precision,dateEnd}=M.splitDate(value);
    return `<div class="event-date-fields record-wide">
      ${dateField('date',attribute?'Datum nebo začátek období':'Datum',date)}
      ${choice('precision',attribute?'Přesnost období':'Přesnost',M.DATE_PRECISIONS,precision)}
      <div data-date-end${M.isDateRange(precision)?'':' hidden'}>${dateField('dateEnd','Konec období',dateEnd)}</div>
    </div>`;
  }

  function resizePortrait(file){
    if(!/^image\//.test(file.type))return Promise.reject(Error('Vyberte obrázek.'));
    if(file.size>20*1024*1024)return Promise.reject(Error('Portrét může mít nejvýše 20 MB.'));
    return new Promise((resolve,reject)=>{
      const url=URL.createObjectURL(file), image=new Image();
      image.onload=()=>{
        try{
          const ratio=Math.min(1,420/Math.max(image.width,image.height));
          const canvas=document.createElement('canvas');
          canvas.width=Math.max(1,Math.round(image.width*ratio));
          canvas.height=Math.max(1,Math.round(image.height*ratio));
          const context=canvas.getContext('2d');
          context.fillStyle='#fff';
          context.fillRect(0,0,canvas.width,canvas.height);
          context.drawImage(image,0,0,canvas.width,canvas.height);
          resolve(canvas.toDataURL('image/jpeg',.78));
        }catch(e){reject(Error('Portrét se nepodařilo zpracovat.'));}
        finally{URL.revokeObjectURL(url);}
      };
      image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('Obrázek nelze načíst.'));};
      image.src=url;
    });
  }

  function editor(form,{onSave,onBack}){
    const $=id=>document.getElementById(id);
    const identity=field=>form.elements.namedItem(`identity-${field}`);
    const lists=new Map([...form.querySelectorAll('[data-list]')].map(list=>[list.dataset.list,list]));
    const title=$('personEditorTitle'), saveButton=$('savePersonEditor');
    const calendar=root.EventCalendar.calendar(form);
    const placePicker=root.PlacePicker.picker(form);
    let session=null;

    function showError(text=''){
      const message=$('personEditorError');
      message.textContent=text;
      message.hidden=!text;
    }

    function fields(kind,data){
      switch(kind){
        case 'name': return choice('type','Typ jména',M.NAME_TYPES,data.type||'birth')+
          input('date','Období',data.date,'maxlength="80"')+
          input('first','Jméno',data.first,'maxlength="80"')+
          input('last','Příjmení',data.last,'maxlength="80"');
        case 'event':
        case 'personal-attribute': {
          const attribute=kind==='personal-attribute';
          const types=attribute?M.ATTRIBUTE_TYPES:M.EVENT_TYPES;
          return (data.type
            ?`<input type="hidden" name="type" value="${esc(data.type)}">`
            :choice('type',attribute?'Typ atributu':'Typ události',{'':'Vyberte…',...types}))+
            (attribute?input('title','Hodnota',data.title,'maxlength="120"'):'')+
            dateFields(data.date,attribute)+
            (attribute?'':input('title','Upřesnění',data.title,'maxlength="120"'))+
            root.PlacePicker.field(data.place)+
            `<details class="historical-country record-wide"${data.historicalCountry||data.historicalPlace?' open':''}>
              <summary>Dobové označení podle pramene</summary>
              ${input('historicalPlace','Dobový název místa nebo adresa',data.historicalPlace,'maxlength="160"')}
              ${input('historicalCountry','Dobová země podle pramene',data.historicalCountry,'maxlength="120"')}
            </details>`+
            area('description','Popis',data.description);
        }
        case 'relation': return choice('other','Osoba',{'':'Vyberte…',...session.people},data.other)+
          choice('role','Tato osoba je',{'':'Vyberte vztah…',...(data.required?familyRoles:roles)},data.role)+
          choice('type','Druh vazby',{'':'Neuvedeno',...typesFor(data.role)},data.type)+
          input('label','Název vztahu',data.label,'maxlength="80" placeholder="Např. kmotrovství"')+
          area('note','Poznámka k vazbě',data.note);
        case 'note': return choice('type','Typ poznámky',M.NOTE_TYPES,data.type||'general')+area('text','Poznámka',data.text,4000);
        case 'address': return input('date','Období',data.date,'maxlength="80"')+area('address','Adresa',data.address,500);
        case 'website': return input('label','Název odkazu',data.label,'maxlength="80"')+
          input('url','Webová adresa',data.url,'type="url" maxlength="500" placeholder="https://"');
        case 'attribute': return input('label','Název údaje',data.label,'maxlength="80"')+
          input('value','Hodnota',data.value,'maxlength="240"');
      }
    }

    function rowData(row){
      return Object.fromEntries([...row.querySelectorAll('input[name],select[name],textarea[name]')].map(control=>[control.name,control.value.trim()]));
    }

    function updateSummary(row){
      const data=rowData(row);
      let label, description;
      switch(row.dataset.row){
        case 'name':
          label=[data.first,data.last].filter(Boolean).join(' ')||'Nová varianta jména';
          description=[M.NAME_TYPES[data.type],data.date].filter(Boolean).join(' · ');
          break;
        case 'event':
          label=M.EVENT_TYPES[data.type]||'Nová událost';
          if(data.title)label=data.type==='other'?data.title:`${label} · ${data.title}`;
          description=[M.eventDateDisplay(data),data.place].filter(Boolean).join(' · ');
          break;
        case 'personal-attribute':
          label=M.ATTRIBUTE_TYPES[data.type]||'Nový atribut';
          description=[data.title,data.place,M.eventDateDisplay(data)].filter(Boolean).join(' · ');
          break;
        case 'relation':
          label=session.people[data.other]||'Nová vazba';
          const role=data.role==='child'?M.childLabel(M.get(session.tree,data.other)):roles[data.role];
          description=data.role==='association'?data.label||roles.association:
            [role,M.relationTypeLabel(data.role,data.type)].filter(Boolean).join(' · ');
          break;
        case 'note':
          label=M.NOTE_TYPES[data.type];
          description=data.text.split('\n')[0];
          break;
        case 'address': label=data.address.split('\n')[0]||'Nová adresa';description=data.date;break;
        case 'website': label=data.label||'Nový odkaz';description=data.url;break;
        case 'attribute': label=data.label||'Nový údaj';description=data.value;break;
      }
      row.querySelector('.record-title').textContent=label||'';
      row.querySelector('.record-summary').textContent=description||'';
    }

    function relationFields(row){
      const roleInput=row.querySelector('[name="role"]'), role=roleInput.value;
      const other=M.get(session.tree,row.querySelector('[name="other"]').value);
      roleInput.querySelector('[value="child"]').textContent=M.childLabel(other);
      const type=row.querySelector('[name="type"]'), label=row.querySelector('[name="label"]');
      type.closest('label').hidden=!role||role==='association';
      label.closest('label').hidden=role!=='association';
      const group=role==='child'?'parent':role;
      const previousGroup=row.dataset.relationGroup;
      const newParent=group==='parent'&&previousGroup!==group&&(previousGroup!==undefined||!row.dataset.relationId);
      const value=newParent?'biological':type.value;
      type.innerHTML=options({'':'Neuvedeno',...typesFor(role)},value);
      row.dataset.relationGroup=group;
    }

    function appendRow(kind,data={},expanded=false){
      const row=document.createElement('details');
      row.className='record-row';
      row.dataset.row=kind;
      row.open=expanded||!!data.required;
      if(data.id)row.dataset.relationId=data.id;
      if(data.required)row.dataset.required='true';
      row.innerHTML=`<summary><span class="record-title"></span><span class="record-summary"></span></summary>
        <div class="record-body"><div class="editor-fields">${fields(kind,data)}</div>
        ${data.required?'':'<button type="button" class="editor-action" data-remove-row>Odebrat položku</button>'}</div>`;
      if(kind==='relation'){
        relationFields(row);
        if(data.required)row.querySelector('[name="other"]').disabled=true;
      }
      lists.get(kind).append(row);
      const placeField=row.querySelector('[name="place"]');
      if(placeField)placePicker.bind(placeField,data.location);
      updateSummary(row);
      if(expanded)row.querySelector('input,select,textarea').focus();
    }

    function baseRelation(r,person){
      const role=r.kind==='parent'?(r.a===person.id?'child':'parent'):r.kind;
      return {...r,role,other:M.related(r,person.id)};
    }

    function renderPortrait(){
      const {photo}=session;
      $('personPortraitPreview').innerHTML=avatar({
        first:identity('first').value,last:identity('last').value,sex:identity('sex').value,photo
      },true);
      $('removePersonPortrait').hidden=!photo;
    }

    function renderAttachments(){
      const size=new Intl.NumberFormat('cs',{maximumFractionDigits:1});
      $('personAttachmentList').innerHTML=session.attachments.map(file=>{
        const amount=file.size>=1024*1024?`${size.format(file.size/(1024*1024))} MB`:`${size.format(file.size/1024)} kB`;
        return `<li><div class="attachment-name"><strong>${esc(file.name)}</strong><small>${amount}</small></div>
          <div class="attachment-actions"><button type="button" class="editor-action" data-download="${esc(file.id)}">Stáhnout</button>
          <button type="button" class="editor-action" data-remove-file="${esc(file.id)}" aria-label="Odebrat přílohu ${esc(file.name)}">Odebrat</button></div></li>`;
      }).join('');
    }

    function start(tree,person,parent,backLabel){
      const people=Object.fromEntries(tree.persons.filter(p=>p.id!==person.id)
        .sort((a,b)=>M.fullname(a).localeCompare(M.fullname(b),'cs')).map(p=>[p.id,M.fullname(p)]));
      session={tree,person,people,photo:person.photo||'',attachments:[...(person.attachments||[])],
        staged:new Map(),dirty:false,saving:false,portraitPending:false};
      placePicker.start(tree);
      form.reset();
      $('personEditorBackLabel').textContent=backLabel;
      title.textContent=person.first||person.last?M.fullname(person):'Nová osoba';
      for(const field of identityFields)identity(field).value=person[field]??(field==='sex'?'unknown':'');
      form.elements.tags.value=(person.tags||[]).join(', ');
      form.elements.private.checked=!!person.private;
      for(const list of lists.values())list.replaceChildren();
      const relations=M.relationsOf(tree,person.id).map(r=>baseRelation(r,person));
      if(parent)relations.push({other:parent.id,required:true});
      const attributes=M.attributesOf(person);
      const groups={name:person.names,event:M.eventsOf(person),relation:relations,note:M.notesOf(person),
        address:person.addresses,website:person.websites,
        attribute:attributes.filter(record=>!M.isDatedAttribute(record)),
        'personal-attribute':attributes.filter(M.isDatedAttribute)};
      for(const [kind,rows] of Object.entries(groups))for(const data of rows||[])appendRow(kind,data);
      $('personExtraDetails').open=false;
      renderPortrait();renderAttachments();showError();
      saveButton.disabled=false;
    }

    function readRows(kind){
      return [...lists.get(kind).children].map(rowData);
    }

    function readDatedRows(kind){
      return [...lists.get(kind).children].flatMap(row=>{
        const {precision,dateEnd,...record}=rowData(row);
        if(precision==='exact'&&!Object.values(record).some(Boolean))return [];
        if(!record.type)throw Error(kind==='event'?'Vyberte typ životní události.':'Vyberte typ atributu osoby.');
        if(record.type==='other'&&!record.title)throw Error('U jiné životní události vyplňte upřesnění.');
        if(kind==='personal-attribute'&&precision!=='exact'&&!record.date)throw Error('Doplňte datum nebo začátek období atributu.');
        const location=placePicker.selection(row.querySelector('[name="place"]'));
        if(location)record.location=location;
        return [{...record,date:M.eventDate({date:record.date,precision,dateEnd})}];
      });
    }

    function readRelations(){
      return [...lists.get('relation').children].flatMap(row=>{
        const {other,role,type,label,note}=rowData(row);
        if(!other&&!role&&!label&&!note&&!row.dataset.required)return [];
        if(!other||!role)throw Error('U rodinné nebo jiné vazby vyberte osobu i vztah.');
        const id=row.dataset.relationId, current=session.person.id;
        const old=session.tree.relations.find(r=>r.id===id);
        if(role==='parent'||role==='child'){
          const [a,b]=role==='parent'?[other,current]:[current,other];
          return [{id,kind:'parent',a,b,type,note}];
        }
        const preserve=old?.kind===role&&M.related(old,current)===other;
        const [a,b]=preserve?[old.a,old.b]:[current,other];
        return [{id,kind:role,a,b,type:role==='partner'?type:'',label:role==='association'?label:'',note}];
      });
    }

    function readPerson(){
      const person={...session.person};
      for(const field of identityFields)person[field]=identity(field).value.trim();
      person.tags=[...new Set(form.elements.tags.value.split(',').map(tag=>tag.trim()).filter(Boolean))];
      person.private=form.elements.private.checked;
      person.photo=session.photo;
      person.names=readRows('name').filter(name=>name.first||name.last||name.date);
      if(person.names.some(name=>!name.first&&!name.last))throw Error('U varianty jména vyplňte jméno nebo příjmení.');
      person.notes=readRows('note').filter(note=>note.text);
      person.note=person.notes.map(note=>note.text).join('\n\n');
      person.addresses=readRows('address').filter(item=>item.address||item.date);
      if(person.addresses.some(item=>!item.address))throw Error('Doplňte adresu k uvedenému období.');
      person.websites=readRows('website').filter(item=>item.url||item.label);
      if(person.websites.some(item=>!/^https?:\/\//i.test(item.url)))throw Error('Webový odkaz musí začínat http:// nebo https://.');
      const customAttributes=readRows('attribute').filter(item=>item.label||item.value);
      if(customAttributes.some(item=>!item.label||!item.value))throw Error('U vlastního údaje vyplňte název i hodnotu.');
      person.attachments=session.attachments;
      return M.withEvents(person,readDatedRows('event'),[...readDatedRows('personal-attribute'),...customAttributes]);
    }

    async function download(id){
      const info=session.attachments.find(file=>file.id===id);
      if(!info)return;
      try{
        const file=session.staged.get(id)||await files.get(id);
        if(!file)throw Error('Soubor se v tomto prohlížeči nepodařilo najít.');
        const url=URL.createObjectURL(file), link=document.createElement('a');
        link.href=url;link.download=info.name;
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(e){showError(e.message||'Přílohu se nepodařilo načíst.');}
    }

    form.addEventListener('click',event=>{
      if(!session)return;
      const button=event.target.closest('button');
      if(!button)return;
      const {addRow,download:fileId,removeFile}=button.dataset;
      if(button.hasAttribute('data-calendar')){
        calendar.open(button);
      }else if(addRow){
        session.dirty=true;appendRow(addRow,{},true);
      }else if(button.hasAttribute('data-remove-row')){
        const row=button.closest('[data-row]'), kind=row.dataset.row;
        row.remove();session.dirty=true;
        form.querySelector(`[data-add-row="${kind}"]`).focus();
      }else if(removeFile){
        session.attachments=session.attachments.filter(file=>file.id!==removeFile);
        session.staged.delete(removeFile);session.dirty=true;
        renderAttachments();$('personAttachments').focus();
      }else if(fileId){download(fileId);}
    });
    form.addEventListener('input',event=>{
      if(!session||event.target.type==='file'||event.target.closest('.event-calendar'))return;
      session.dirty=true;showError();
      const row=event.target.closest('[data-row]');
      if(row){
        if(row.dataset.row==='relation'&&['role','other'].includes(event.target.name))relationFields(row);
        updateSummary(row);
      }
      if(['identity-first','identity-last','identity-sex'].includes(event.target.name)){
        title.textContent=[identity('first').value.trim(),identity('last').value.trim()].filter(Boolean).join(' ')||'Nová osoba';
        renderPortrait();
      }
    });
    form.addEventListener('change',event=>{
      if(!session)return;
      const field=event.target, dateFields=field.closest('.event-date-fields');
      if(!dateFields||!['date','precision'].includes(field.name))return;
      const row=dateFields.closest('[data-row]');
      const precision=row.querySelector('[name="precision"]');
      if(field.name==='date'&&precision.value==='exact'){
        const parts=M.splitDate(field.value);
        if(parts.precision!=='exact'){
          field.value=M.formatDate(parts.date);
          precision.value=parts.precision;
          if(parts.dateEnd)row.querySelector('[name="dateEnd"]').value=M.formatDate(parts.dateEnd);
        }
      }
      row.querySelector('[data-date-end]').hidden=!M.isDateRange(precision.value);
      updateSummary(row);
    });
    form.addEventListener('invalid',event=>{
      const row=event.target.closest('details');
      if(row)row.open=true;
      if(event.target.closest('#personExtraDetails'))$('personExtraDetails').open=true;
    },true);
    $('leavePersonEditor').onclick=onBack;
    $('removePersonPortrait').onclick=()=>{
      session.portraitRequest=null;session.portraitPending=false;
      session.photo='';session.dirty=true;renderPortrait();saveButton.disabled=false;
      $('personPortrait').focus();
    };
    $('personPortrait').onchange=async event=>{
      const file=event.target.files[0];
      if(!file||!session)return;
      event.target.value='';
      const current=session, request={};
      current.portraitRequest=request;current.portraitPending=true;saveButton.disabled=true;
      try{
        const photo=await resizePortrait(file);
        if(session!==current||current.portraitRequest!==request)return;
        current.photo=photo;current.dirty=true;showError();renderPortrait();
      }catch(e){if(session===current&&current.portraitRequest===request)showError(e.message);}
      finally{
        if(session===current&&current.portraitRequest===request){
          current.portraitPending=false;saveButton.disabled=false;
        }
      }
    };
    $('personAttachments').onchange=event=>{
      if(!session)return;
      for(const file of event.target.files){
        const id=M.id();
        session.attachments.push({id,name:file.name,size:file.size,type:file.type});
        session.staged.set(id,file);session.dirty=true;
      }
      event.target.value='';
      showError();
      renderAttachments();
    };
    form.onsubmit=async event=>{
      event.preventDefault();
      if(!session||session.saving||session.portraitPending)return;
      calendar.close();
      placePicker.close();
      const current=session;
      showError();
      try{
        const person=readPerson(), relations=readRelations();
        current.saving=true;form.inert=true;saveButton.disabled=true;
        await onSave(person,relations,current.staged);
      }catch(e){
        showError(e.message||String(e));form.inert=false;$('personEditorError').focus();
      }finally{
        form.inert=false;
        if(session===current){current.saving=false;saveButton.disabled=false;}
      }
    };
    if(root.ResizeObserver){
      const header=form.querySelector('.editor-header');
      new ResizeObserver(()=>form.style.setProperty('--editor-top',`${header.offsetHeight}px`)).observe(header);
    }
    return {
      start,
      stop(){calendar.close();placePicker.close();session=null;showError();},
      get dirty(){return !!session?.dirty;},
      get saving(){return !!session?.saving;}
    };
  }

  root.PersonEditor={editor};
})(globalThis);
