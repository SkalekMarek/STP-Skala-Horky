/* Mapa míst životních událostí a atributů aktivního rodokmenu. */
(function(root){
  'use strict';
  const M=root.Model, P=root.Places, H=root.HistoricalCountries, {esc}=root.TreeUI;
  const defaultCenter=[49.82,15.47];

  function recordTitle(record){
    const type=M.EVENT_TYPES[record.type]||M.ATTRIBUTE_TYPES[record.type];
    return record.type==='other'?record.title:[type,record.title].filter(Boolean).join(' · ');
  }

  function recordList(items,unresolved){
    return `<ul class="map-events">${items.map(({person,record,period})=>{
      const date=record.date?M.formatDate(record.date):'';
      const action=unresolved?'data-map-edit':'data-map-person';
      const historicalName=period?.kind==='approximate'?`${period.name} (přibližně)`:period?.name||record.historicalCountry;
      const facts=[recordTitle(record),date].filter(Boolean).join(' · ');
      const historicalPlace=[record.historicalPlace,historicalName].filter(Boolean).join(' · ');
      return `<li>
        <button type="button" class="map-event" ${action}="${esc(person.id)}">
          <strong>${esc(M.fullname(person))}</strong>
          ${facts?`<span>${esc(facts)}</span>`:''}
          ${historicalPlace?`<span class="map-period">${esc(historicalPlace)}</span>`:''}
        </button>
      </li>`;
    }).join('')}</ul>`;
  }

  function recordsMarkup(items,unresolved=false){
    const attributes=items.filter(({record})=>M.isDatedAttribute(record));
    if(!attributes.length)return recordList(items,unresolved);
    const events=items.filter(({record})=>!M.isDatedAttribute(record));
    return `${events.length?`<h5 class="map-record-heading">Životní události</h5>${recordList(events,unresolved)}`:''}
      <h5 class="map-record-heading">Atributy osoby</h5>${recordList(attributes,unresolved)}`;
  }

  function unresolvedGroups(records){
    const groups=new Map();
    for(const item of records){
      const key=P.normalize(item.record.place);
      if(!groups.has(key))groups.set(key,{name:item.record.place.trim(),records:[]});
      groups.get(key).records.push(item);
    }
    return [...groups.values()];
  }

  function create(section,{openPerson,editPerson}){
    const find=selector=>section.querySelector(selector);
    const canvas=find('#eventMap'), frame=find('.map-frame'), list=find('#mapPlaces');
    const empty=find('#mapEmpty'), unmapped=find('#mapUnlocated'), status=find('#mapStatus'), fit=find('#mapFit');
    const markers=new Map();
    let map, layer, version=0;

    function startMap(groups){
      if(map||!root.L)return;
      const L=root.L;
      map=L.map(canvas,{scrollWheelZoom:true,attributionControl:false,zoomControl:false,fadeAnimation:false});
      fitView(groups.map(({place})=>[place.lat,place.lng]));
      L.control.zoom({zoomInTitle:'Přiblížit mapu',zoomOutTitle:'Oddálit mapu'}).addTo(map);
      L.control.attribution({prefix:false}).addTo(map);
      layer=L.layerGroup().addTo(map);
      new ResizeObserver(()=>{
        if(!section.hidden)map.invalidateSize({pan:false});
      }).observe(canvas);
      if(window.location.protocol==='file:'){
        status.textContent='Pro zobrazení mapového podkladu otevřete aplikaci přes web.';
        status.hidden=false;
        return;
      }
      const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
        maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',
        attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      }).addTo(map);
      tiles.on('tileerror',()=>{
        status.textContent='Mapový podklad se nepodařilo načíst. Špendlíky zůstávají dostupné.';
        status.hidden=false;
      });
      tiles.on('tileload',()=>{status.hidden=true;});
    }

    function popupMarkup(group){
      const {place,records}=group;
      const details=[place.street?'Dnešní adresa':'',P.description(place)].filter(Boolean).join(' · ');
      return `<div class="map-popup">
        <h3>${esc(P.displayName(place))}</h3>
        ${details?`<p>${esc(details)}</p>`:''}
        ${recordsMarkup(records)}
      </div>`;
    }

    function addMarker(group){
      const {place,records,id}=group;
      const L=root.L;
      const name=P.displayName(place);
      const icon=L.divIcon({
        className:'map-pin',html:`<span aria-hidden="true">${records.length}</span>`,
        iconSize:[44,44],iconAnchor:[22,39],popupAnchor:[0,-25]
      });
      const marker=L.marker([place.lat,place.lng],{icon,title:name}).addTo(layer);
      marker.getElement().setAttribute('aria-label',name);
      marker.bindPopup(popupMarkup(group),{
        maxWidth:Math.min(276,canvas.clientWidth-108),maxHeight:Math.min(256,canvas.clientHeight-56),
        autoPanPaddingTopLeft:[60,12],autoPanPaddingBottomRight:[10,14]
      });
      const popup=marker.getPopup();
      marker.on('popupopen',()=>{
        selectPlace(id);
        marker.getElement()?.classList.add('map-pin-active');
        popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label','Zavřít podrobnosti místa');
      });
      marker.on('popupclose',()=>{
        selectPlace(null);
        marker.getElement()?.classList.remove('map-pin-active');
      });
      markers.set(id,marker);
    }

    function selectPlace(id){
      for(const button of list.querySelectorAll('[data-map-place]')){
        if(button.dataset.mapPlace===id)button.setAttribute('aria-current','true');
        else button.removeAttribute('aria-current');
      }
    }

    function fitView(points){
      if(!points.length){map.setView(defaultCenter,7,{animate:false});return;}
      map.fitBounds(points,{padding:[34,36],maxZoom:12,animate:false});
    }

    function fitPlaces(){
      if(!map)return;
      map.closePopup();
      map.invalidateSize({pan:false});
      fitView([...markers.values()].map(marker=>marker.getLatLng()));
    }

    function renderList(groups,unresolved){
      list.innerHTML=groups.map(({id,place,records})=>`<li>
        <button type="button" class="map-place" data-map-place="${esc(id)}" aria-controls="eventMap">
          <span><strong>${esc(P.displayName(place))}</strong><small>${esc(P.description(place))}</small></span>
          <span class="map-count" aria-label="Počet záznamů: ${records.length}">${records.length}</span>
        </button>
      </li>`).join('');
      empty.hidden=!!groups.length;
      empty.textContent=unresolved.length?'Zatím žádné místo se souřadnicemi.':'Přidejte místo k události nebo atributu osoby a objeví se na mapě.';
      const missing=unresolvedGroups(unresolved);
      unmapped.hidden=!missing.length;
      if(missing.length){
        unmapped.querySelector('summary').textContent=`Místa k upřesnění (${missing.length})`;
        unmapped.querySelector('.map-unlocated-events').innerHTML=`
          <p>Vyberte přesné místo v editoru osoby.</p>
          ${missing.map(group=>`<section><h4>${esc(group.name)}</h4>${recordsMarkup(group.records,true)}</section>`).join('')}`;
      }
    }

    async function show(tree){
      const sequence=++version;
      layer?.clearLayers();
      markers.clear();
      list.replaceChildren();
      empty.textContent='Načítám místa…';
      empty.hidden=false;
      unmapped.hidden=true;
      fit.disabled=true;
      await P.load();
      if(sequence!==version||section.hidden)return;
      const {groups,unresolved}=P.mapRecords(tree);
      startMap(groups);
      await Promise.all(groups.flatMap(group=>group.records.map(async item=>{
        item.period=await H.resolve(group.place,item.record.date,item.record.historicalCountry);
      })));
      if(sequence!==version||section.hidden)return;
      renderList(groups,unresolved);
      fit.disabled=!groups.length||!map;
      if(!map){
        status.textContent='Mapa není dostupná. Záznamy najdete v seznamu míst.';
        status.hidden=false;
        for(const group of groups){
          const item=list.querySelector(`[data-map-place="${CSS.escape(group.id)}"]`).parentElement;
          item.insertAdjacentHTML('beforeend',recordsMarkup(group.records));
        }
        return;
      }
      for(const group of groups)addMarker(group);
      fitPlaces();
    }

    fit.onclick=fitPlaces;
    section.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button)return;
      if(button.dataset.mapPerson){openPerson(button.dataset.mapPerson);return;}
      if(button.dataset.mapEdit){editPerson(button.dataset.mapEdit);return;}
      const marker=markers.get(button.dataset.mapPlace);
      if(!marker)return;
      frame.scrollIntoView({block:'nearest'});
      map.setView(marker.getLatLng(),Math.max(map.getZoom(),11),{animate:false});
      marker.openPopup();
      marker.getElement().focus({preventScroll:true});
    });
    return {show};
  }

  root.EventMap={create};
})(globalThis);
