/* Rozpoznávání míst a jejich přiřazení k životním událostem. */
(function(root){
  'use strict';
  const M=root.Model;
  const normalize=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').trim().replace(/\s+/g,' ').toLowerCase();
  const phonetic=name=>name.replace(/y/g,'i');
  const countryNames=new Intl.DisplayNames('cs',{type:'region',fallback:'none'});
  const englishCountryNames=new Intl.DisplayNames('en',{type:'region',fallback:'none'});
  const byName=new Intl.Collator('cs');
  const placeKey=place=>place.id??`${place.lat},${place.lng}`;
  const names=new Map(), onlineCache=new Map();
  let loading, index=[];
  const cityNames={
    AT:{vienna:'Vídeň',wien:'Vídeň',salzburg:'Salcburk',graz:'Štýrský Hradec',linz:'Linec'},
    BE:{brussels:'Brusel',bruxelles:'Brusel',brussel:'Brusel',antwerp:'Antverpy',antwerpen:'Antverpy',bruges:'Bruggy'},
    CH:{geneva:'Ženeva',geneve:'Ženeva',zurich:'Curych',basel:'Basilej'},
    CZ:{prague:'Praha',pilsen:'Plzeň',karlsbad:'Karlovy Vary',budweis:'České Budějovice'},
    DE:{munich:'Mnichov',munchen:'Mnichov',cologne:'Kolín nad Rýnem',koln:'Kolín nad Rýnem',
      nuremberg:'Norimberk',nurnberg:'Norimberk',dresden:'Drážďany',regensburg:'Řezno',leipzig:'Lipsko',bremen:'Brémy'},
    EG:{cairo:'Káhira',alexandria:'Alexandrie'},
    FR:{paris:'Paříž',strasbourg:'Štrasburk'},
    GB:{london:'Londýn'},
    GR:{athens:'Athény',athina:'Athény',thessaloniki:'Soluň'},
    HU:{budapest:'Budapešť'},
    IN:{delhi:'Dillí',mumbai:'Bombaj',bombay:'Bombaj'},
    IT:{rome:'Řím',roma:'Řím',venice:'Benátky',venezia:'Benátky',florence:'Florencie',firenze:'Florencie',
      milan:'Milán',milano:'Milán',naples:'Neapol',napoli:'Neapol',turin:'Turín',torino:'Turín',genova:'Janov',genoa:'Janov'},
    JP:{tokyo:'Tokio',東京都:'Tokio',京都市:'Kjóto',kyoto:'Kjóto'},
    NL:{'the hague':'Haag','den haag':'Haag',"'s-gravenhage":'Haag'},
    PL:{warsaw:'Varšava',warszawa:'Varšava',krakow:'Krakov',wroclaw:'Vratislav',gdansk:'Gdaňsk'},
    PT:{lisbon:'Lisabon',lisboa:'Lisabon'},
    RO:{bucharest:'Bukurešť',bucuresti:'Bukurešť'},
    RU:{moscow:'Moskva',москва:'Moskva','saint petersburg':'Petrohrad','санкт-петербург':'Petrohrad'},
    UA:{kyiv:'Kyjev',kiev:'Kyjev',київ:'Kyjev',lviv:'Lvov',львів:'Lvov'}
  };
  const regionNames={
    AT:{'lower austria':'Dolní Rakousy',niederosterreich:'Dolní Rakousy','upper austria':'Horní Rakousy',
      oberosterreich:'Horní Rakousy',styria:'Štýrsko',steiermark:'Štýrsko',carinthia:'Korutany',karnten:'Korutany',tirol:'Tyrolsko'},
    CZ:{prague:'Hlavní město Praha','central bohemia':'Středočeský kraj','south bohemian region':'Jihočeský kraj',
      'south moravian region':'Jihomoravský kraj','south moravian':'Jihomoravský kraj','moravian-silesian region':'Moravskoslezský kraj'},
    DE:{bavaria:'Bavorsko',bayern:'Bavorsko',saxony:'Sasko',sachsen:'Sasko',
      'lower saxony':'Dolní Sasko',niedersachsen:'Dolní Sasko','north rhine-westphalia':'Severní Porýní-Vestfálsko',
      'nordrhein-westfalen':'Severní Porýní-Vestfálsko',hessen:'Hesensko',hesse:'Hesensko',thuringia:'Durynsko',thuringen:'Durynsko'},
    GB:{england:'Anglie',scotland:'Skotsko',wales:'Wales','northern ireland':'Severní Irsko','greater london':'Velký Londýn'},
    US:{california:'Kalifornie',hawaii:'Havaj',alaska:'Aljaška','north carolina':'Severní Karolína',
      'south carolina':'Jižní Karolína','north dakota':'Severní Dakota','south dakota':'Jižní Dakota'}
  };
  function localName(dictionary,name,country){
    const names=dictionary[country],key=normalize(name);
    return names&&Object.hasOwn(names,key)?names[key]:name;
  }

  function location(value){
    const {id,name,region,country,lat,lng,street,houseNumber,city,postcode,alias}=value??{};
    if(typeof name!=='string'||!name.trim()||!Number.isFinite(lat)||Math.abs(lat)>90||
       !Number.isFinite(lng)||Math.abs(lng)>180)return null;
    return {
      id:typeof id==='string'?id:null,name:name.trim(),lat,lng,
      region:typeof region==='string'?region:'',
      country:typeof country==='string'&&/^[A-Z]{2}$/.test(country)?country:'',
      ...(street?{street,houseNumber:houseNumber||'',city:city||'',postcode:postcode||''}:{}),
      ...(alias?{alias}:{}),
    };
  }

  function countryName(code){
    return code==='CZ'?'Česká republika':code?countryNames.of(code)||'':'';
  }

  function isCountryName(text,code){
    if(!text||!code)return false;
    const names=[countryName(code),englishCountryNames.of(code)];
    if(code==='CZ')names.push('Česko','Czech Republic');
    return names.some(name=>normalize(name)===normalize(text));
  }

  function displayName(place){
    if(!place.street){
      return isCountryName(place.name,place.country)?countryName(place.country):localName(cityNames,place.name,place.country);
    }
    const city=localName(cityNames,place.city,place.country);
    return formattedAddress(place.street,place.houseNumber,city,place.country);
  }

  function labels(place){
    return [place.name,displayName(place)];
  }

  function description(place){
    const region=isCountryName(place.region,place.country)?'':localName(regionNames,place.region,place.country);
    return [place.postcode,region,countryName(place.country)].filter(Boolean).join(' · ');
  }

  function samePlace(a,b){
    if(a.id&&a.id===b.id)return true;
    if(a.country!==b.country||normalize(displayName(a))!==normalize(displayName(b)))return false;
    const limit=a.street||b.street?0.0008:0.018;
    return Math.hypot(a.lat-b.lat,a.lng-b.lng)<limit;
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
      for(const record of M.datedRecordsOf(person)){
        const place=location(record.location);
        if(place)places.set(placeKey(place),place);
      }
    }
    return [...places.values()];
  }

  function exact(value,saved=[]){
    const key=normalize(value);
    if(!key)return null;
    const matches=[...(names.get(key)||[])];
    for(const place of saved){
      if(!labels(place).some(label=>normalize(label)===key))continue;
      const position=matches.findIndex(other=>samePlace(place,other));
      if(position<0)matches.push(place);
      else matches[position]=place;
    }
    return matches.length===1?matches[0]:null;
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
      add(place,key,normalize(displayName(place)),phonetic(key),0,0);
    }
    for(const {place,key,alias,phoneticKey,population} of index)add(place,key,alias,phoneticKey,1,population);
    return [...matches.values()]
      .sort((a,b)=>a.rank-b.rank||a.priority-b.priority||b.population-a.population||byName.compare(a.place.name,b.place.name))
      .slice(0,7).map(({place})=>place);
  }

  const leadingNumber=new Set(['AU','CA','GB','IE','NZ','US','ZA']);
  function formattedAddress(street,houseNumber,city,country){
    const line=leadingNumber.has(country)?[houseNumber,street]:[street,houseNumber];
    return [line.filter(Boolean).join(' '),city].filter(Boolean).join(', ');
  }

  function photonPlace({properties,geometry}){
    if(!properties||geometry?.type!=='Point')return null;
    const {osm_type,osm_id,name,type,housenumber,postcode,state,county}=properties;
    const [lng,lat]=geometry.coordinates;
    const country=properties.countrycode||'';
    const city=properties.city||properties.locality||'';
    const street=properties.street||(type==='street'?name:'');
    const title=type==='country'?countryName(country)||name:street?formattedAddress(street,housenumber,city,country):name||city;
    return location({
      id:`osm:${osm_type}:${osm_id}`,name:title,alias:name,
      region:[county,state].find(area=>area&&area!==city&&area!==title),
      country,lat,lng,street,city,houseNumber:housenumber,postcode
    });
  }

  async function searchOnline(value,signal,{address=false}={}){
    const usePhoton=address||value.length>=5||/\d/.test(value);
    const key=`${address?'address':'suggest'}:${normalize(value)}`;
    if(onlineCache.has(key))return onlineCache.get(key);
    let places=[];
    if(usePhoton){
      const url=new URL('https://photon.komoot.io/api/');
      url.search=new URLSearchParams({q:value,limit:'7',lang:'default'});
      try{
        const response=await fetch(url,{signal});
        if(!response.ok)throw Error('Vyhledávání adres je momentálně nedostupné.');
        const {features=[]}=await response.json();
        places=features.map(photonPlace).filter(Boolean);
      }catch(error){
        if(address||/\d/.test(value)||signal?.aborted)throw error;
      }
    }
    if(!usePhoton||(!address&&!/\d/.test(value)&&!places.some(place=>confident(place,value)))){
      const url=new URL('https://geocoding-api.open-meteo.com/v1/search');
      url.search=new URLSearchParams({name:value,count:'7',language:'cs'});
      const response=await fetch(url,{signal});
      if(!response.ok)throw Error('Vyhledávání míst je momentálně nedostupné.');
      const {results=[]}=await response.json();
      places.push(...results.map(item=>location({
        id:`geonames:${item.id}`,name:item.name,region:item.admin2||item.admin1,country:item.country_code,
        lat:item.latitude,lng:item.longitude
      })).filter(Boolean));
    }
    places=places.filter((place,index)=>places.findIndex(other=>samePlace(place,other))===index);
    if(onlineCache.size>=64)onlineCache.delete(onlineCache.keys().next().value);
    onlineCache.set(key,places);
    return places;
  }

  const words=value=>normalize(value).match(/[\p{L}\p{N}]+/gu)||[];
  const expandedAddress={av:['avenida','avenue'],ave:['avenue'],bd:['boulevard'],rd:['road'],
    st:['street','saint'],str:['strasse','street'],nam:['namesti'],ul:['ulica','ulice']};
  function confident(place,value){
    if(place.street||/\d/.test(value)){
      const query=words(value), house=words(place.houseNumber);
      const parts=words([...labels(place),place.alias,place.region,description(place),
        place.country&&englishCountryNames.of(place.country)].filter(Boolean).join(' '));
      const numbers=words(place.postcode);
      return !!query.length&&query.every((word,i)=>{
        if(/^\d/.test(word))return house.includes(word)||numbers.includes(word)||words(place.street).includes(word);
        return parts.includes(word)||(Object.hasOwn(expandedAddress,word)&&expandedAddress[word].some(expansion=>parts.includes(expansion)))||
          (i===query.length-1&&word.length>=2&&parts.some(part=>part.startsWith(word)));
      });
    }
    const query=normalize(value.split(',')[0]);
    return [...labels(place),place.alias].some(label=>{
      const name=normalize(label);
      return name===query||(query.length>=3&&name.startsWith(query));
    });
  }

  function mapRecords(tree){
    const saved=registered(tree), groups=new Map(), unresolved=[];
    const resolvedNames=new Map();
    for(const person of tree.persons){
      for(const record of M.datedRecordsOf(person)){
        if(!record.place?.trim())continue;
        const key=normalize(record.place);
        const assigned=location(record.location);
        if(!assigned&&!resolvedNames.has(key))resolvedNames.set(key,exact(record.place,saved));
        const place=assigned||resolvedNames.get(key);
        const item={person,record};
        if(!place){unresolved.push(item);continue;}
        const id=placeKey(place);
        if(!groups.has(id))groups.set(id,{id,place,records:[]});
        groups.get(id).records.push(item);
      }
    }
    const byPerson=(a,b)=>byName.compare(M.fullname(a.person),M.fullname(b.person));
    for(const group of groups.values())group.records.sort(byPerson);
    return {
      groups:[...groups.values()].sort((a,b)=>byName.compare(displayName(a.place),displayName(b.place))||
        byName.compare(description(a.place),description(b.place))),
      unresolved:unresolved.sort((a,b)=>byName.compare(a.record.place,b.record.place)||byPerson(a,b))
    };
  }

  root.Places={load,normalize,location,countryName,displayName,labels,description,samePlace,registered,exact,suggest,searchOnline,confident,mapRecords,photonPlace};
})(globalThis);
