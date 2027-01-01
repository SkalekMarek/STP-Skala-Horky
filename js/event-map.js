/* Mapa životních událostí aktivního rodokmenu. */
(function(root){
  'use strict';
  const M=root.Model, P=root.Places, H=root.HistoricalCountries, {esc}=root.TreeUI;
  const defaultCenter=[49.82,15.47];

  function eventTitle(event){
    return event.type==='other'?event.title:[M.EVENT_TYPES[event.type],event.title].filter(Boolean).join(' · ');
  }

  function eventsMarkup(items,unresolved=false){
    return `<ul class="map-events">${items.map(({person,event,period})=>{
      const date=event.date?M.formatDate(event.date):'';
      const action=unresolved?'data-map-edit':'data-map-person';
      const historicalName=period?.kind==='approximate'?`${period.name} (přibližně)`:period?.name||event.historicalCountry;
      return `<li>
        ${unresolved?`<strong>${esc(event.place)}</strong>`:''}
        <span>${esc([eventTitle(event),date].filter(Boolean).join(' · '))}</span>
        ${event.historicalPlace?`<span>${esc(event.historicalPlace)}</span>`:''}
        ${historicalName?`<span class="map-period">${esc(historicalName)}</span>`:''}
        <button type="button" class="map-person" ${action}="${esc(person.id)}">${esc(M.fullname(person))}</button>
      </li>`;
    }).join('')}</ul>`;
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
      map=L.map(canvas,{scrollWheelZoom:false,attributionControl:false,zoomControl:false,fadeAnimation:false});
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
      const {place,events}=group;
      return `<div class="map-popup">
        <h3>${esc(P.displayName(place))}</h3>
        <p>${esc([place.street?'Dnešní adresa':'Dnešní poloha',P.description(place)].filter(Boolean).join(' · '))}</p>
        ${eventsMarkup(events)}
      </div>`;
    }

    function addMarker(group){
      const {place,events,id}=group;
      const L=root.L;
      const name=P.displayName(place);
      const icon=L.divIcon({
        className:'map-pin',html:`<span aria-hidden="true">${events.length}</span>`,
        iconSize:[44,44],iconAnchor:[22,39],popupAnchor:[0,-35]
      });
      const marker=L.marker([place.lat,place.lng],{icon,title:name}).addTo(layer);
      marker.getElement().setAttribute('aria-label',name);
      marker.bindPopup(popupMarkup(group),{
        maxWidth:Math.min(276,canvas.clientWidth-108),maxHeight:Math.min(210,canvas.clientHeight-104),
        autoPanPaddingTopLeft:[60,12],autoPanPaddingBottomRight:[10,14]
      });
      const popup=marker.getPopup();
      marker.on('popupopen',()=>{
        selectPlace(id);
        popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label','Zavřít události');
      });
      marker.on('popupclose',()=>selectPlace(null));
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
      list.innerHTML=groups.map(({id,place,events})=>`<li>
        <button type="button" class="map-place" data-map-place="${esc(id)}" aria-controls="eventMap">
          <span><strong>${esc(P.displayName(place))}</strong><small>${esc(P.description(place))}</small></span>
          <span class="map-count" aria-label="Počet událostí: ${events.length}">${events.length}</span>
        </button>
      </li>`).join('');
      empty.hidden=!!groups.length;
      empty.textContent=unresolved.length?'Zatím žádné místo se souřadnicemi.':'Přidejte místo k životní události a objeví se na mapě.';
      unmapped.hidden=!unresolved.length;
      if(unresolved.length){
        unmapped.querySelector('summary').textContent=`Místa bez souřadnic (${unresolved.length})`;
        unmapped.querySelector('.map-unlocated-events').innerHTML=eventsMarkup(unresolved,true);
      }
    }

    async function show(tree){
      const sequence=++version;
      layer?.clearLayers();
      markers.clear();
      list.replaceChildren();
      empty.textContent='Načítám místa událostí…';
      empty.hidden=false;
      unmapped.hidden=true;
      fit.disabled=true;
      await P.load();
      if(sequence!==version||section.hidden)return;
      const {groups,unresolved}=P.mapEvents(tree);
      startMap(groups);
      await Promise.all(groups.flatMap(group=>group.events.map(async item=>{
        item.period=await H.resolve(group.place,item.event.date,item.event.historicalCountry);
      })));
      if(sequence!==version||section.hidden)return;
      renderList(groups,unresolved);
      fit.disabled=!groups.length||!map;
      if(!map){
        status.textContent='Mapa není dostupná. Události najdete v seznamu míst.';
        status.hidden=false;
        for(const group of groups){
          const item=list.querySelector(`[data-map-place="${CSS.escape(group.id)}"]`).parentElement;
          item.insertAdjacentHTML('beforeend',eventsMarkup(group.events));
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
