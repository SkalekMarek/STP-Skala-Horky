/* Rozpoznávání míst a jejich přiřazení k životním událostem. */
(function(root){
  'use strict';
  const M=root.Model;
  const normalize=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
  const phonetic=name=>name.replace(/y/g,'i');
  const countryNames=new Intl.DisplayNames('cs',{type:'region'});
  const byName=new Intl.Collator('cs');
  const placeKey=place=>place.id??`${place.lat},${place.lng}`;
  const names=new Map(), onlineCache=new Map();
  let loading, index=[];

  function location(value){
    const {id,name,region,country,lat,lng}=value??{};
    if(typeof name!=='string'||!name.trim()||!Number.isFinite(lat)||Math.abs(lat)>90||
       !Number.isFinite(lng)||Math.abs(lng)>180)return null;
    return {
      id:typeof id==='string'?id:null,name:name.trim(),lat,lng,
      region:typeof region==='string'?region:'',
      country:typeof country==='string'&&/^[A-Z]{2}$/.test(country)?country:''
    };
  }

  function description(place){
    return [place.region,place.country&&countryNames.of(place.country)].filter(Boolean).join(' · ');
  }

  function load(){
    if(!loading)loading=new Promise(resolve=>{
      const prepare=()=>{
        if(root.PlaceCatalogue){
          const {regions,entries}=root.PlaceCatalogue;
          index=entries.map(([id,name,lat,lng,region,population,alias])=>{
            const key=normalize(name);
            const place={id:`geonames:${id}`,name,lat,lng,region:regions[region]||'',country:region.slice(0,2)};
            const alternate=normalize(alias);
            for(const label of alternate&&alternate!==key?[key,alternate]:[key]){
              if(!names.has(label))names.set(label,[]);
              names.get(label).push(place);
            }
            return {key,phoneticKey:phonetic(key),alias:alternate,population,place};
          });
        }
        resolve();
      };
      if(root.PlaceCatalogue){prepare();return;}
      const script=document.createElement('script');
      script.src='data/places-cz-sk.js';
      script.onload=prepare;
      script.onerror=prepare;
      document.head.append(script);
    });
    return loading;
  }

  function registered(tree){
    const places=new Map();
    for(const person of tree.persons){
      for(const event of M.eventsOf(person)){
        const place=location(event.location);
        if(place)places.set(placeKey(place),place);
      }
    }
    return [...places.values()];
  }

  function exact(value,saved=[]){
    const key=normalize(value);
    if(!key)return null;
    const matches=new Map((names.get(key)||[]).map(place=>[placeKey(place),place]));
    for(const place of saved){
      if(normalize(place.name)===key)matches.set(placeKey(place),place);
    }
    return matches.size===1?matches.values().next().value:null;
  }

  function suggest(value,saved=[]){
    const query=normalize(value);
    if(query.length<2)return [];
    const similar=phonetic(query);
    const matches=new Map();
    function add(place,key,alias,phoneticKey,priority,population){
      let rank;
      if(key===query||alias===query)rank=0;
      else if(query.length>=3&&(key.startsWith(query)||alias.startsWith(query)||phoneticKey.startsWith(similar)))rank=1;
      else if(query.length>=3&&key.split(' ').some(word=>word.startsWith(query)))rank=2;
      else return;
      const id=placeKey(place);
      if(!matches.has(id))matches.set(id,{place,rank,priority,population});
    }
    for(const place of saved){
      const key=normalize(place.name);
      add(place,key,'',phonetic(key),0,0);
    }
    for(const {place,key,alias,phoneticKey,population} of index)add(place,key,alias,phoneticKey,1,population);
    return [...matches.values()]
      .sort((a,b)=>a.rank-b.rank||a.priority-b.priority||b.population-a.population||byName.compare(a.place.name,b.place.name))
      .slice(0,7).map(({place})=>place);
  }

  async function searchOnline(value,signal){
    const key=normalize(value);
    if(onlineCache.has(key))return onlineCache.get(key);
    const url=new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.search=new URLSearchParams({name:value,count:'7',language:'cs'});
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error('Vyhledávání míst je momentálně nedostupné.');
    const {results=[]}=await response.json();
    const places=results.map(item=>location({
      id:`geonames:${item.id}`,name:item.name,region:item.admin2||item.admin1,country:item.country_code,
      lat:item.latitude,lng:item.longitude
    })).filter(Boolean);
    if(onlineCache.size>=64)onlineCache.delete(onlineCache.keys().next().value);
    onlineCache.set(key,places);
    return places;
  }

  function confident(place,value){
    const name=normalize(place.name), query=normalize(value.split(',')[0]);
    return name===query||(query.length>=3&&name.startsWith(query));
  }

  function mapEvents(tree){
    const saved=registered(tree), groups=new Map(), unresolved=[];
    const resolvedNames=new Map();
    for(const person of tree.persons){
      for(const event of M.eventsOf(person)){
        if(!event.place?.trim())continue;
        const key=normalize(event.place);
        const assigned=location(event.location);
        if(!assigned&&!resolvedNames.has(key))resolvedNames.set(key,exact(event.place,saved));
        const place=assigned||resolvedNames.get(key);
        const item={person,event};
        if(!place){unresolved.push(item);continue;}
        const id=placeKey(place);
        if(!groups.has(id))groups.set(id,{id,place,events:[]});
        groups.get(id).events.push(item);
      }
    }
    const byPerson=(a,b)=>byName.compare(M.fullname(a.person),M.fullname(b.person));
    for(const group of groups.values())group.events.sort(byPerson);
    return {
      groups:[...groups.values()].sort((a,b)=>byName.compare(a.place.name,b.place.name)||
        byName.compare(description(a.place),description(b.place))),
      unresolved:unresolved.sort((a,b)=>byName.compare(a.event.place,b.event.place)||byPerson(a,b))
    };
  }

  root.Places={load,normalize,location,description,registered,exact,suggest,searchOnline,confident,mapEvents};
})(globalThis);
