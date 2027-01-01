/* Našeptávání míst v editoru. */
(function(root){
  'use strict';
  const M=root.Model, P=root.Places, H=root.HistoricalCountries, {esc}=root.TreeUI;

  function field(value=''){
    const id=`event-place-${M.id()}`;
    return `<div class="place-field record-wide">
      <label for="${id}">Místo</label>
      <input id="${id}" name="place" value="${esc(value)}" maxlength="160" autocomplete="off"
        placeholder="Obec, ulice nebo adresa" role="combobox" aria-autocomplete="list"
        aria-expanded="false" aria-describedby="${id}-status ${id}-history">
      <span class="place-status" id="${id}-status" hidden></span>
      <span class="place-history" id="${id}-history" hidden></span>
    </div>`;
  }

  function picker(form){
    const locations=new WeakMap(), historyUpdates=new WeakMap();
    let input=null, saved=[], results=[], active=-1, request=null, searchTimer, outsidePress=false;
    const popup=document.createElement('div');
    popup.className='place-suggestions';
    popup.innerHTML=`
      <ul role="listbox" aria-label="Nabídka míst" id="placeOptions"></ul>
      <p class="place-message" role="status" hidden></p>
      <button type="button" class="place-online">Hledat ulici nebo adresu online</button>`;
    const list=popup.querySelector('ul'), message=popup.querySelector('p'), online=popup.querySelector('button');

    const matchesField=(field,place)=>P.labels(place).some(label=>P.normalize(label)===P.normalize(field.value));

    function selection(field){
      const previous=locations.get(field);
      return previous&&matchesField(field,previous)?previous:P.exact(field.value,saved);
    }

    function showStatus(field){
      const hint=field.parentElement.querySelector('.place-status');
      const history=field.parentElement.querySelector('.place-history');
      const place=selection(field);
      hint.hidden=!place;
      hint.textContent=place?`${place.street?'Dnešní adresa':'Dnešní poloha'} · ${P.description(place)||P.displayName(place)}`:'';
      history.hidden=true;
      const row=field.closest('[data-row="event"]');
      const recorded=row.querySelector('[name="historicalCountry"]').value;
      const token={};
      historyUpdates.set(field,token);
      if(!place&&!recorded.trim())return;
      let date='';
      try{
        date=M.eventDate({
          date:row.querySelector('[name="date"]').value,
          precision:row.querySelector('[name="precision"]').value,
          dateEnd:row.querySelector('[name="dateEnd"]').value
        });
      }catch{/* Datum může být při psaní neúplné. */}
      H.resolve(place,date,recorded).then(result=>{
        if(historyUpdates.get(field)!==token||!field.isConnected)return;
        const name=result.kind==='approximate'?`${result.name} (přibližně)`:result.name;
        const detail=name?`Dobová země · ${name}`:H.explanation(result);
        history.hidden=!detail;
        history.textContent=detail;
      });
    }

    function bind(field,place){
      const value=P.location(place);
      if(value){
        locations.set(field,value);
        if(matchesField(field,value))field.value=P.displayName(value);
      }
      showStatus(field);
    }

    function hide(){
      if(!input)return;
      input.setAttribute('aria-expanded','false');
      input.removeAttribute('aria-activedescendant');
      input.removeAttribute('aria-controls');
      results=[];active=-1;
      popup.remove();
    }

    function close(){
      clearTimeout(searchTimer);
      request?.abort();
      request=null;
      hide();
      input=null;
    }

    function position(){
      if(!input||!popup.isConnected)return;
      const viewport=window.visualViewport;
      if(getComputedStyle(popup).position!=='absolute'){
        list.style.maxHeight=`${Math.max(44,Math.min(200,(viewport?.height||window.innerHeight)-142))}px`;
        return;
      }
      const field=input.parentElement.getBoundingClientRect();
      const top=Math.max(viewport?.offsetTop||0,form.querySelector('.editor-header').getBoundingClientRect().bottom);
      const bottom=(viewport?.offsetTop||0)+(viewport?.height||window.innerHeight);
      const above=field.top-top-8,below=bottom-field.bottom-8;
      const openAbove=below<160&&above>below;
      popup.classList.toggle('place-suggestions-above',openAbove);
      list.style.maxHeight=`${Math.max(44,Math.min(240,(openAbove?above:below)-54))}px`;
    }

    function render(places,note=''){
      if(!popup.isConnected)input.parentElement.append(popup);
      input.setAttribute('aria-controls',list.id);
      input.setAttribute('aria-expanded','true');
      results=places;active=-1;
      input.removeAttribute('aria-activedescendant');
      list.innerHTML=places.map(optionMarkup).join('');
      list.hidden=!places.length;
      message.hidden=!note;
      message.textContent=note;
      online.hidden=input.value.trim().length<3;
      position();
    }

    function optionMarkup(place,index){
      return `<li id="place-option-${index}" role="option" aria-selected="false" data-place="${index}">
        <strong>${esc(P.displayName(place))}</strong><small>${esc(P.description(place))}</small></li>`;
    }

    function extend(places){
      if(!results.length){if(places.length)render(places);return;}
      const additional=places.filter(place=>!results.some(previous=>P.samePlace(place,previous)));
      list.insertAdjacentHTML('beforeend',additional.map((place,index)=>optionMarkup(place,results.length+index)).join(''));
      results=[...results,...additional];
    }

    async function lookup(value,automatic){
      clearTimeout(searchTimer);
      request?.abort();
      const controller=new AbortController();
      request=controller;
      if(!automatic)render([],'Hledám místo…');
      try{
        const found=await P.searchOnline(value,controller.signal,{address:!automatic});
        if(request!==controller)return;
        const places=automatic?found.filter(place=>P.confident(place,value)):found;
        if(automatic)extend(places);
        else if(places.length)render(places);
        else render([],'Adresu se nepodařilo najít. Můžete ji uložit jako text.');
      }catch{
        if(request!==controller)return;
        if(!automatic)render([],'Vyhledávání míst je momentálně nedostupné.');
      }
    }

    function open(field){
      close();
      const value=field.value.trim();
      if(value.length<2)return;
      input=field;
      P.load().then(()=>{
        if(input!==field||field.value.trim()!==value)return;
        const places=P.suggest(value,saved);
        if(places.length)render(places);
        if(value.length>=3)searchTimer=setTimeout(()=>lookup(value,true),720);
        showStatus(field);
      });
    }

    function choose(place){
      const field=input;
      field.value=P.displayName(place);
      locations.set(field,place);
      close();
      field.focus({preventScroll:true});
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }

    form.addEventListener('input',event=>{
      const field=event.target;
      if(!field.matches('.place-field input')){
        if(['date','dateEnd','precision','historicalCountry'].includes(field.name)){
          const placeField=field.closest('[data-row="event"]')?.querySelector('[name="place"]');
          if(placeField)showStatus(placeField);
        }
        return;
      }
      showStatus(field);
      const matched=locations.get(field);
      if(matched&&matchesField(field,matched)){close();return;}
      locations.delete(field);
      open(field);
    });
    form.addEventListener('focusin',event=>{
      const field=event.target;
      if(field.matches('.place-field input')&&field!==input)open(field);
    });
    form.addEventListener('keydown',event=>{
      if(!event.target.matches('.place-field input'))return;
      if(event.key==='Escape'&&input===event.target){event.preventDefault();close();return;}
      if(event.key==='Enter'&&active>=0&&input===event.target){
        event.preventDefault();choose(results[active]);return;
      }
      if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
      if(!input)open(event.target);
      if(input!==event.target||!results.length)return;
      event.preventDefault();
      list.children[active]?.setAttribute('aria-selected','false');
      const next=active<0&&event.key==='ArrowUp'?results.length-1:active+(event.key==='ArrowDown'?1:-1);
      active=(next+results.length)%results.length;
      const option=list.children[active];
      option.setAttribute('aria-selected','true');
      input.setAttribute('aria-activedescendant',option.id);
      option.scrollIntoView({block:'nearest'});
    });
    list.addEventListener('mousedown',event=>event.preventDefault());
    list.addEventListener('click',event=>{
      const option=event.target.closest('[data-place]');
      if(option)choose(results[option.dataset.place]);
    });
    online.addEventListener('click',()=>{if(input)lookup(input.value.trim(),false);});
    const outside=target=>input&&!input.parentElement.contains(target);
    document.addEventListener('pointerdown',event=>{outsidePress=outside(event.target);});
    document.addEventListener('focusin',event=>{if(!outsidePress&&outside(event.target))close();});
    document.addEventListener('click',event=>{
      if(outside(event.target))close();
      outsidePress=false;
    });
    document.addEventListener('pointercancel',()=>{
      if(outsidePress)close();
      outsidePress=false;
    });
    form.addEventListener('toggle',event=>{
      if(input&&event.target.matches('details')&&!event.target.open&&event.target.contains(input))close();
    },true);
    window.addEventListener('scroll',position,{passive:true});
    window.visualViewport?.addEventListener('resize',position);
    window.visualViewport?.addEventListener('scroll',position);

    function start(tree){
      close();
      saved=P.registered(tree);
      P.load().then(()=>{
        for(const field of form.querySelectorAll('.place-field input'))showStatus(field);
      });
    }
    return {start,bind,selection,close};
  }

  root.PlacePicker={field,picker};
})(globalThis);
