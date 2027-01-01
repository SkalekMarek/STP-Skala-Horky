/* Časoprostorové přiřazení dnešní polohy k dobovému území. */
(function(root){
  'use strict';
  const M=root.Model;
  const tiles=new Map(), pending=new Map();
  const day=value=>Date.UTC(Math.floor(value/10000),Math.floor(value/100)%100-1,value%100)/86400000;
  const firstDay=18160101, lastSnapshot=20231231, scale=1000;
  const translations={
    'Czechoslovakia':'Československo',
    'Austria-Hungary':'Rakousko-Uhersko',
    'Ottoman Empire':'Osmanská říše',
    'German Democratic Republic':'Německá demokratická republika',
    'Germany (Prussia)':'Německá říše',
    'United States of America':'United States'
  };
  // CShapes sdružuje některé historické názvy pod jediným identifikátorem.
  const namesByDate={
    'Austria-Hungary':[[0,'Rakouské císařství'],[18670608,'Rakousko-Uhersko']],
    'Turkey (Ottoman Empire)':[[0,'Osmanská říše'],[19221101,'Turecko']],
    'Russia':[[0,'Ruské impérium']],
    'Russia (Soviet Union)':[[0,'Ruské impérium'],[19170315,'Rusko'],[19221230,'Sovětský svaz'],[19911226,'Rusko']],
    'German Federal Republic':[[0,'Spolková republika Německo'],[19901003,'Germany']],
    'Yugoslavia':[[0,'Království Srbů, Chorvatů a Slovinců'],[19291003,'Jugoslávie'],[20030204,'Srbsko a Černá Hora']],
    'Germany':[[0,'Německý spolek'],[18660823,'Německo'],[18670701,'Severoněmecký spolek'],[18710118,'Německá říše']],
    'Iran (Persia)':[[0,'Persie'],[19350321,'Iran']],
    'Thailand':[[0,'Siam'],[19390624,'Thailand'],[19450907,'Siam'],[19490511,'Thailand']],
    'Myanmar (Burma)':[[0,'Barma'],[19890618,'Myanmar']],
    'Sri Lanka (Ceylon)':[[0,'Cejlon'],[19720522,'Sri Lanka']],
    'India':[[0,'Britská Indie'],[19470815,'India']],
    'Indonesia':[[0,'Nizozemská východní Indie'],[19450817,'Indonesia']],
    'Burkina Faso (Upper Volta)':[[0,'Horní Volta'],[19840804,'Burkina Faso']],
    'Congo, Democratic Republic of (Zaire)':[[0,'Svobodný stát Kongo'],[19081115,'Belgické Kongo'],
      [19600630,'Kongo'],[19640801,'Konžská demokratická republika'],[19711027,'Zair'],[19970517,'Konžská demokratická republika']],
    'Zimbabwe (Rhodesia)':[[0,'Jižní Rhodesie'],[19651111,'Rhodesie'],[19790601,'Zimbabwe Rhodesie'],[19800418,'Zimbabwe']],
    'Cambodia (Kampuchea)':[[0,'Kambodža'],[19760105,'Demokratická Kampučia'],[19790110,'Kampučská lidová republika'],
      [19890501,'Kambodža']]
  };

  function tileKey(place){
    return `${Math.min(23,Math.floor((place.lng+180)/15))}-${Math.min(11,Math.floor((place.lat+90)/15))}`;
  }
  function register(key,records){tiles.set(key,records);}

  function loadTile(key){
    if(tiles.has(key))return Promise.resolve(tiles.get(key));
    if(!pending.has(key))pending.set(key,new Promise(resolve=>{
      const script=document.createElement('script');
      script.src=`data/historical/${key}.js`;
      const finish=()=>{script.remove();resolve(tiles.get(key)||[]);};
      script.onload=finish;
      script.onerror=finish;
      document.head.append(script);
    }));
    return pending.get(key);
  }

  function inRing(x,y,ring){
    let inside=false;
    for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){
      const ax=ring[j],ay=ring[j+1],bx=ring[i],by=ring[i+1];
      if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
    }
    return inside;
  }

  function contains(x,y,polygons){
    return polygons.some(([[west,south,east,north],outer,...holes])=>
      x>=west&&x<=east&&y>=south&&y<=north&&inRing(x,y,outer)&&!holes.some(hole=>inRing(x,y,hole)));
  }

  function nearby(x,y,polygons){
    const eastWest=Math.max(.08,Math.cos(y/scale*Math.PI/180));
    const radius=22; // Přibližně 2,4 km pro malé ostrovy a zjednodušené pobřeží.
    return polygons.some(([[west,south,east,north],outer])=>{
      if(x<west-radius/eastWest||x>east+radius/eastWest||y<south-radius||y>north+radius)return false;
      for(let i=0,j=outer.length-2;i<outer.length;j=i,i+=2){
        const ax=(outer[j]-x)*eastWest,ay=outer[j+1]-y;
        const dx=(outer[i]-outer[j])*eastWest,dy=outer[i+1]-outer[j+1];
        const length=dx*dx+dy*dy;
        const fraction=length?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/length)):0;
        if(Math.hypot(ax+fraction*dx,ay+fraction*dy)<=radius)return true;
      }
      return false;
    });
  }

  function datedNames(source,country){
    if(source==='Czechoslovakia'&&country==='CZ')return [
      [0,'Československo'],[19390316,'Protektorát Čechy a Morava'],[19450509,'Československo']
    ];
    if(source==='Czechoslovakia'&&country==='SK')return [
      [0,'Československo'],[19390314,'Slovenský stát'],[19450509,'Československo']
    ];
    return namesByDate[source]||[[0,translations[source]||source]];
  }

  function intervals(place,records,first,last,match){
    const samePoint=records.filter(([, ,polygons])=>match(place.lng*scale,place.lat*scale,polygons));
    const intervals=[];
    const currentCzechArea=place.country==='CZ'&&samePoint.some(([name,periods])=>
      name==='Czechoslovakia'&&periods.some(([from])=>from===19181111));
    for(const [source,periods] of samePoint){
      const labels=datedNames(source,place.country);
      for(let [from,to] of periods){
        // CShapes zahajuje záznam 11. listopadu; v českých zemích vznikl stát 28. října.
        if(currentCzechArea&&source==='Czechoslovakia'&&from===19181111)from=19181028;
        if(currentCzechArea&&source==='Austria-Hungary')to=Math.min(to,19181027);
        if(to<first||from>last)continue;
        for(let i=0;i<labels.length;i++){
          const [since,name]=labels[i];
          const next=labels[i+1]?.[0];
          const start=day(Math.max(first,from,since));
          const end=Math.min(day(Math.min(last,to)),next?day(next)-1:Infinity);
          if(start<=end)intervals.push({start,end,name});
        }
      }
    }
    return intervals;
  }

  function lookup(place,bounds,records){
    const [first,last]=bounds;
    const exact=intervals(place,records,first,last,contains);
    const matches=exact.length?exact:intervals(place,records,first,last,nearby);
    const candidates=[...new Set(matches.map(item=>item.name))];
    if(candidates.length>1)return {kind:'ambiguous',candidates};
    if(!candidates.length)return {kind:'uncovered'};
    let covered=day(first)-1;
    for(const {start,end} of matches.sort((a,b)=>a.start-b.start)){
      if(start>covered+1)break;
      covered=Math.max(covered,end);
    }
    return covered>=day(last)?{name:candidates[0],kind:exact.length?'historical':'approximate'}:{kind:'uncovered'};
  }

  async function resolve(place,date,recorded){
    if(recorded?.trim())return {name:recorded.trim(),kind:'recorded'};
    const bounds=M.eventDateBounds(date);
    if(!place||!date)return {kind:'undated'};
    if(!bounds)return {kind:'uncertain'};
    if(bounds[0]>lastSnapshot)return {kind:'current'};
    if(bounds[0]<firstDay||bounds[1]>lastSnapshot)return {kind:'uncovered'};
    const result=lookup(place,bounds,await loadTile(tileKey(place)));
    return result.kind==='uncovered'&&bounds[0]>=20200101?{kind:'current'}:result;
  }

  function explanation(result){
    if(result.kind==='ambiguous')return `Možná dobová označení: ${result.candidates.join(' / ')}`;
    if(result.kind==='uncertain')return 'K určení dobové země je potřeba přesnější datum.';
    if(result.kind==='uncovered')return 'Dobová země není v dostupných podkladech určena.';
    return '';
  }

  root.HistoricalCountries={register,resolve,lookup,explanation};
})(globalThis);
