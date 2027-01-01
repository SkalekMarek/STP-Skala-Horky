/* Datová vrstva prototypu. Bez závislostí na uživatelském rozhraní. */
(function (root) {
  'use strict';
  const KEY = 'stp.rodokmen.v2';
  const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const NOTE_TYPES = Object.freeze({ general:'Obecné', personality:'Povaha a osobnost', interests:'Zájmy a záliby', relationships:'Rodina a vztahy', memories:'Vzpomínky a příběhy' });
  const NAME_TYPES = Object.freeze({ birth:'Rodné jméno', married:'Po sňatku', former:'Dřívější jméno', alias:'Přezdívka nebo alias', other:'Jiná varianta' });
  const EVENT_TYPES = Object.freeze({
    birth:'Narození', death:'Úmrtí', baptism:'Křest', burial:'Pohřeb', marriage:'Sňatek', divorce:'Rozvod',
    adoption:'Osvojení', migration:'Přestěhování', graduation:'Ukončení studia', retirement:'Odchod do důchodu',
    militaryEnlistment:'Nástup do vojenské služby', militaryDischarge:'Ukončení vojenské služby',
    naturalization:'Nabytí občanství', census:'Sčítání lidu', other:'Jiná událost'
  });
  const ATTRIBUTE_TYPES = Object.freeze({
    occupation:'Povolání', residence:'Bydliště', education:'Vzdělání', military:'Vojenská služba',
    citizenship:'Občanství', religion:'Náboženské vyznání', language:'Jazyk'
  });
  const isDatedAttribute=record=>Object.hasOwn(ATTRIBUTE_TYPES,record?.type);
  const DATE_PRECISIONS = Object.freeze({
    exact:'Přesně',about:'Okolo',before:'Před',until:'Do',after:'Po',since:'Od',between:'Mezi',span:'Od–do'
  });
  const DATE_PREFIXES = Object.freeze({about:'kolem',before:'před',until:'do',after:'po',since:'od'});
  const PARENT_TYPES = Object.freeze({ biological:'Biologická', adoptive:'Adoptivní', step:'Nevlastní', foster:'Pěstounská', other:'Jiná' });
  const PARTNER_TYPES = Object.freeze({ married:'Manželství', registered:'Registrované partnerství', unmarried:'Nesezdané partnerství', divorced:'Rozvedení', other:'Jiná' });
  const childLabel=person=>person?.sex==='male'?'Syn':person?.sex==='female'?'Dcera':'Dítě';
  const relationTypeLabel=(kind,type)=>kind==='partner'?PARTNER_TYPES[type]:type==='biological'?'':PARENT_TYPES[type];
  const SORTS = Object.freeze({ nameAsc:'Příjmení A–Z', nameDesc:'Příjmení Z–A', birthAsc:'Nejstarší narození', birthDesc:'Nejmladší narození' });
  const PALETTES = Object.freeze({ classic:'Klasická hnědá', forest:'Lesní zelená', navy:'Námořnická modrá', plum:'Vínová' });
  const notesOf = p => {const a=Array.isArray(p?.notes)?p.notes:(p?.note?[{type:'general',text:p.note}]:[]);return a.filter(n=>n&&typeof n.text==='string'&&n.text.trim()).map(n=>({type:Object.hasOwn(NOTE_TYPES,n.type)?n.type:'general',text:n.text}));};
  const person = (data = {}) => ({ id: id(), first: '', last: '', sex: 'unknown', birth: '', death: '', place: '', job: '', note: '', photo: '', ...data, notes:notesOf(data) });
  const preferences = p => ({ theme:p?.theme==='dark'?'dark':'light', palette:Object.hasOwn(PALETTES,p?.palette)?p.palette:'classic', sort:Object.hasOwn(SORTS,p?.sort)?p.sort:'nameAsc' });
  function sortPersons(list, mode='nameAsc'){
    const name=(a,b)=>(a.last||'').localeCompare(b.last||'','cs')||(a.first||'').localeCompare(b.first||'','cs');
    return [...list].sort((a,b)=>{
      if(mode==='nameDesc')return -name(a,b);
      if(mode!=='birthAsc'&&mode!=='birthDesc')return name(a,b);
      const first=dateKey(a.birth), second=dateKey(b.birth);
      if(!first&&!second)return name(a,b);
      if(!first)return 1;
      if(!second)return -1;
      const difference=first.localeCompare(second);
      return (mode==='birthDesc'?-difference:difference)||name(a,b);
    });
  }
  const tree = (name = 'Můj rodokmen', description = '') => ({id:id(),name,description,persons:[],relations:[]});
  const fullname = p => [p?.first,p?.last].filter(Boolean).join(' ') || 'Neznámá osoba';
  const get = (t,i) => t.persons.find(p=>p.id===i);
  const isDateRange=precision=>precision==='between'||precision==='span';
  function splitDate(value){
    const text=String(value??'').trim();
    const blank={date:text,precision:'exact',dateEnd:''};
    const between=text.match(/^mezi\s+(.+?)\s+a\s+(.+)$/i);
    if(between)return {date:between[1],precision:'between',dateEnd:between[2]};
    const span=text.match(/^od\s+(.+?)\s+do\s+(.+)$/i)
      ||text.match(/^(\d{4}(?:-\d{2}(?:-\d{2})?)?)\s*[–—]\s*(\d{4}(?:-\d{2}(?:-\d{2})?)?)$/);
    if(span)return {date:span[1],precision:'span',dateEnd:span[2]};
    const match=text.match(/^(kolem|okolo|asi|přibližně|před|do|po|od)\s+(.+)$/i);
    if(!match)return blank;
    const prefix=match[1].toLocaleLowerCase('cs');
    const qualifier=Object.entries(DATE_PREFIXES).find(([,word])=>word===prefix)?.[0]||'about';
    return {date:match[2],precision:qualifier,dateEnd:''};
  }
  function calendarParts(value){
    const text=String(value??'').trim();
    const iso=text.match(/^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/);
    if(iso)return {year:Number(iso[1]),month:iso[2]===undefined?null:Number(iso[2]),day:iso[3]===undefined?null:Number(iso[3])};
    const czech=text.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/);
    if(czech)return {year:Number(czech[3]),month:Number(czech[2]),day:Number(czech[1])};
    const month=text.match(/^(\d{1,2})\.\s*(\d{4})$/);
    return month?{year:Number(month[2]),month:Number(month[1]),day:null}:null;
  }
  const two=value=>String(value).padStart(2,'0');
  const four=value=>String(value).padStart(4,'0');
  function isoDate({year,month,day}){
    return [four(year),...(month===null?[]:[two(month)]),...(day===null?[]:[two(day)])].join('-');
  }
  function dateKey(value){
    const {date}=splitDate(value);
    const parts=calendarParts(date);
    if(parts)return `${four(parts.year)}-${two(parts.month??0)}-${two(parts.day??0)}`;
    const year=date.match(/\b\d{4}\b/)?.[0];
    return year?`${year}-00-00`:'';
  }
  function plainDate(value){
    const parts=calendarParts(value);
    if(!parts)return value;
    const month=parts.month===null?'':`${parts.month}. `;
    const day=parts.day===null?'':`${parts.day}. `;
    return `${day}${month}${four(parts.year)}`;
  }
  function composeDate({date,precision,dateEnd},format){
    if(!date&&!dateEnd)return '';
    const start=date?format(date):'…';
    const end=dateEnd?format(dateEnd):'…';
    if(precision==='between')return `mezi ${start} a ${end}`;
    if(precision==='span')return `od ${start} do ${end}`;
    return DATE_PREFIXES[precision]?`${DATE_PREFIXES[precision]} ${start}`:start;
  }
  const formatDate=value=>composeDate(splitDate(value),plainDate)||'—';
  function exactDate(value){
    const parts=calendarParts(value);
    if(!parts)return null;
    const {year,month,day}=parts;
    const leap=year%4===0&&(year%100!==0||year%400===0);
    const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
    if(!year||month!==null&&(month<1||month>12)||day!==null&&(day<1||day>days[month-1])){
      throw Error(`Neplatné datum „${value}“.`);
    }
    return {year,month,day,days};
  }
  const earliest=d=>d.year*10000+(d.month??1)*100+(d.day??1);
  const latest=d=>d.year*10000+(d.month??12)*100+(d.day??d.days[(d.month??12)-1]);
  function eventDateBounds(value){
    const {date,precision,dateEnd}=splitDate(value);
    try{
      const start=exactDate(date);
      if(!start)return null;
      if(precision==='exact')return [earliest(start),latest(start)];
      if(precision==='about')return [(start.year-1)*10000+101,(start.year+1)*10000+1231];
      if(!isDateRange(precision))return null;
      const end=exactDate(dateEnd);
      return end&&earliest(start)<=latest(end)?[earliest(start),latest(end)]:null;
    }catch{return null;}
  }
  function eventDate(record){
    let {date,precision,dateEnd}=record;
    if(precision==='exact')({date,precision,dateEnd}=splitDate(date));
    if(isDateRange(precision)&&(!date||!dateEnd))throw Error('U rozsahu vyplňte obě data.');
    if(precision!=='exact'&&!date)throw Error('Doplňte datum události.');
    const start=exactDate(date),end=isDateRange(precision)?exactDate(dateEnd):null;
    if(start&&end&&earliest(start)>latest(end))throw Error('Konec období nesmí předcházet jeho začátku.');
    return composeDate({date,precision,dateEnd},value=>{
      const parts=calendarParts(value);
      return parts?isoDate(parts):value;
    });
  }
  function eventDateDisplay(record){
    return composeDate(record.precision==='exact'?splitDate(record.date):record,plainDate);
  }
  const year = value => dateKey(value).slice(0,4);
  const lifespan = p => year(p.birth)||year(p.death)?`${year(p.birth)||'?'} – ${year(p.death)}`:'Životní data neznámá';
  function eventsOf(p){
    if(Array.isArray(p?.events))return p.events.filter(event=>!isDatedAttribute(event));
    const events=[];
    if(p?.birth||p?.place)events.push({type:'birth',date:p.birth||'',place:p.place||''});
    if(p?.death)events.push({type:'death',date:p.death});
    return events;
  }
  function attributesOf(p){
    const stored=Array.isArray(p?.attributes)?p.attributes.filter(Boolean):[];
    const legacy=Array.isArray(p?.events)?p.events.filter(isDatedAttribute):[];
    const attributes=[...stored,...legacy];
    if(p?.job&&!attributes.some(record=>record.type==='occupation'))attributes.push({type:'occupation',title:p.job});
    return attributes;
  }
  const datedRecordsOf=p=>[...eventsOf(p),...attributesOf(p).filter(isDatedAttribute)];
  function withEvents(p,events,attributes){
    const lifeEvents=events.filter(event=>!isDatedAttribute(event));
    const legacy=events.filter(isDatedAttribute);
    const stored=attributes??attributesOf(p).filter(record=>!legacy.some(attribute=>attribute.type===record.type));
    const personAttributes=[...legacy,...stored.filter(record=>!legacy.includes(record))];
    const birth=lifeEvents.find(event=>event.type==='birth');
    const death=lifeEvents.find(event=>event.type==='death');
    const job=personAttributes.find(record=>record.type==='occupation'&&(record.title||record.description));
    return {...p,events:lifeEvents,attributes:personAttributes,birth:birth?.date||'',death:death?.date||'',
      place:birth?.place||'',job:job?.title||job?.description||''};
  }
  const relationsOf = (t,i) => t.relations.filter(r=>r.a===i||r.b===i);
  const related = (r,i) => r.a===i?r.b:r.a;
  const samplePragueBirths={p8:'1987-07-12',p9:'1990-04-04',p11:'2015-03-08',p12:'2018-12-11'};
  const samplePrague={id:'geonames:3067696',name:'Praha',lat:50.08804,lng:14.42076,region:'Hlavní město Praha',country:'CZ'};

  function locateSampleBirths(tree){
    for(const person of tree.persons){
      const date=samplePragueBirths[person.id];
      if(!date||person.birth!==date||person.place!=='Praha')continue;
      const events=Array.isArray(person.events)?person.events:eventsOf(person);
      const birth=events.find(event=>event.type==='birth'&&event.date===date&&event.place==='Praha');
      if(birth&&!birth.location)person.events=events.map(event=>event===birth?{...event,location:{...samplePrague}}:event);
    }
    return tree;
  }

  function sample() {
    const t=tree('Rodina Novákových');
    const make=(key,first,last,sex,birth,death,place,job,note='')=>person({id:key,first,last,sex,birth,death,place,job,note});
    t.persons=[
      make('p1','Antonín','Novák','male','1931-02-14','2007-09-10','Nymburk','Truhlář'),
      make('p2','Marie','Nováková','female','1934-06-08','2016-04-22','Poděbrady','Švadlena'),
      make('p3','Josef','Dvořák','male','1933-11-02','2012-01-15','Kolín','Železničář'),
      make('p4','Anna','Dvořáková','female','1938-03-19','2021-08-03','Kolín','Učitelka'),
      make('p5','Petr','Novák','male','1959-05-21','','Nymburk','Elektrotechnik'),
      make('p6','Eva','Nováková','female','1962-01-17','','Kolín','Knihovnice','Rozená Dvořáková. Ráda zaznamenává rodinné příběhy a uchovává staré fotografie.'),
      make('p7','Jana','Nováková','female','1964-09-24','','Nymburk','Zdravotní sestra'),
      make('p8','Martin','Novák','male','1987-07-12','','Praha','Projektant'),
      make('p9','Klára','Nováková','female','1990-04-04','','Praha','Grafička'),
      make('p10','Lucie','Nováková','female','1993-10-13','','Nymburk','Překladatelka'),
      make('p11','Tereza','Nováková','female','2015-03-08','','Praha',''),
      make('p12','Adam','Novák','male','2018-12-11','','Praha','')
    ];
    const add=(kind,a,b)=>t.relations.push({id:id(),kind,a,b});
    [['p1','p2'],['p3','p4'],['p5','p6'],['p8','p9']].forEach(([a,b])=>add('partner',a,b));
    [['p1','p5'],['p2','p5'],['p1','p7'],['p2','p7'],['p3','p6'],['p4','p6'],['p5','p8'],['p6','p8'],['p5','p10'],['p6','p10'],['p8','p11'],['p9','p11'],['p8','p12'],['p9','p12']].forEach(([a,b])=>add('parent',a,b));
    return locateSampleBirths(t);
  }
  function fresh(){const t=sample();return {version:2,active:t.id,trees:[t],preferences:preferences()};}
  function load(storage){
    try{
      const raw=storage.getItem(KEY);
      if(raw){
        const x=JSON.parse(raw);
        if(x.version===2&&Array.isArray(x.trees)&&x.trees.length&&x.trees.every(t=>Array.isArray(t.persons)&&Array.isArray(t.relations))){
          if(!x.trees.some(t=>t.id===x.active))x.active=x.trees[0].id;
          x.preferences=preferences(x.preferences);
          x.trees.forEach(locateSampleBirths);
          return x;
        }
      }
    }catch(error){console.warn('Načtení dat selhalo',error);}
    return fresh();
  }
  function save(db,storage){storage.setItem(KEY,JSON.stringify(db));}
  function validatePerson(p){
    if(!p.first.trim()&&!p.last.trim())throw Error('Zadejte alespoň jméno nebo příjmení.');
    for(const [type,label] of [['birth','narození'],['death','úmrtí']]){
      if(eventsOf(p).filter(event=>event.type===type).length>1)throw Error(`Osoba může mít jen jednu událost typu ${label}.`);
    }
    // Přibližná data a otevřené rozsahy nemají jednoznačné pořadí.
    const birth=exactDate(p.birth),death=exactDate(p.death);
    for(const record of datedRecordsOf(p)){
      if(record.date)eventDate(splitDate(record.date));
    }
    if(birth&&death){
      if(latest(death)<earliest(birth))throw Error('Datum úmrtí nesmí předcházet narození.');
    }
  }
  // Každá partnerská dvojice je ve stejné generační úrovni. Rodič musí být o úroveň výše.
  // BFS odhaluje i cykly a generačně nekonzistentní smyčky. Skutečné netypické rodinné vazby jsou mimo rozsah prototypu.
  function generations(t){
    const adj=new Map(t.persons.map(p=>[p.id,[]]));
    for(const r of t.relations){if(r.kind==='association'||!adj.has(r.a)||!adj.has(r.b))continue;const d=r.kind==='parent'?1:0;adj.get(r.a).push([r.b,d]);adj.get(r.b).push([r.a,-d]);}
    const seen=new Map(),components=[];
    for(const p of t.persons){if(seen.has(p.id))continue;const q=[p.id];seen.set(p.id,0);for(let i=0;i<q.length;i++){const a=q[i];for(const [b,d] of adj.get(a)){const n=seen.get(a)+d;if(seen.has(b)){if(seen.get(b)!==n)throw Error('Vazba by vytvořila generační rozpor nebo cyklus.');}else{seen.set(b,n);q.push(b);}}}const min=Math.min(...q.map(a=>seen.get(a)));const rows=[];for(const a of q){const g=seen.get(a)-min;(rows[g]??=[]).push(a);}components.push(rows);}
    return components;
  }
  function addRelation(t,kind,a,b,details={}){
    if(!['parent','partner','association'].includes(kind))throw Error('Neplatný druh vztahu.');
    if(a===b||!get(t,a)||!get(t,b))throw Error('Vyberte dvě různé osoby.');
    const {type=kind==='parent'&&!details.id?'biological':undefined,label='',note=''}=details;
    if(kind==='association'&&!label.trim())throw Error('U jiné vazby vyplňte její název.');
    const same=t.relations.some(r=>{
      if(r.kind!==kind)return false;
      const samePair=r.a===a&&r.b===b||kind!=='parent'&&r.a===b&&r.b===a;
      return samePair&&(kind!=='association'||r.label?.toLocaleLowerCase('cs')===label.trim().toLocaleLowerCase('cs'));
    });
    if(same)throw Error('Tento vztah již existuje.');
    const primary=value=>!value||value==='biological';
    if(kind==='parent'&&primary(type)&&t.relations.filter(r=>r.kind==='parent'&&r.b===b&&primary(r.type)).length>=2){
      throw Error('Osoba může mít nejvýše dva biologické nebo blíže neurčené rodiče.');
    }
    const rel={id:details.id||id(),kind,a,b};
    if(type)rel.type=type;
    if(label.trim())rel.label=label.trim();
    if(note.trim())rel.note=note.trim();
    if(kind!=='association')generations({...t,relations:[...t.relations,rel]});
    t.relations.push(rel);
    return rel;
  }
  function replacePerson(t,p,relations){
    validatePerson(p);
    const exists=!!get(t,p.id);
    const next={...t,persons:exists?t.persons.map(person=>person.id===p.id?p:person):[...t.persons,p],
      relations:t.relations.filter(r=>r.a!==p.id&&r.b!==p.id)};
    for(const relation of relations){
      const {kind,a,b}=relation;
      if(a!==p.id&&b!==p.id)throw Error('Vazba musí patřit upravované osobě.');
      addRelation(next,kind,a,b,relation);
    }
    return next;
  }
  function removePerson(t,i){t.persons=t.persons.filter(p=>p.id!==i);t.relations=t.relations.filter(r=>r.a!==i&&r.b!==i);}
  const api={KEY,NOTE_TYPES,NAME_TYPES,EVENT_TYPES,ATTRIBUTE_TYPES,DATE_PRECISIONS,PARENT_TYPES,PARTNER_TYPES,SORTS,PALETTES,childLabel,relationTypeLabel,notesOf,preferences,sortPersons,id,person,tree,fullname,get,year,formatDate,splitDate,calendarParts,isoDate,isDateRange,eventDate,eventDateBounds,eventDateDisplay,lifespan,eventsOf,attributesOf,isDatedAttribute,datedRecordsOf,withEvents,relationsOf,related,sample,fresh,load,save,validatePerson,generations,addRelation,replacePerson,removePerson};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Model=api;
})(globalThis);
