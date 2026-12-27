/* Datová vrstva prototypu. Bez závislostí na uživatelském rozhraní. */
(function (root) {
  'use strict';
  const KEY = 'stp.rodokmen.v2';
  const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const NOTE_TYPES = Object.freeze({ general:'Obecné', personality:'Povaha a osobnost', interests:'Zájmy a záliby', relationships:'Rodina a vztahy', memories:'Vzpomínky a příběhy' });
  const NAME_TYPES = Object.freeze({ birth:'Rodné jméno', married:'Po sňatku', former:'Dřívější jméno', alias:'Přezdívka nebo alias', other:'Jiná varianta' });
  const EVENT_TYPES = Object.freeze({
    birth:'Narození', death:'Úmrtí', baptism:'Křest', burial:'Pohřeb', marriage:'Sňatek', divorce:'Rozvod',
    adoption:'Osvojení', residence:'Bydliště', education:'Vzdělání', occupation:'Povolání', migration:'Stěhování',
    census:'Sčítání lidu', military:'Vojenská služba', other:'Jiná událost'
  });
  const PARENT_TYPES = Object.freeze({ biological:'Biologická', adoptive:'Adoptivní', step:'Nevlastní', foster:'Pěstounská', other:'Jiná' });
  const PARTNER_TYPES = Object.freeze({ married:'Manželství', registered:'Registrované partnerství', unmarried:'Nesezdané partnerství', divorced:'Rozvedení', other:'Jiná' });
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
  function dateKey(value){
    const text=String(value??'').trim();
    const czech=text.match(/(?:^|\s)(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})(?!\d)/);
    if(czech)return `${czech[3]}-${czech[2].padStart(2,'0')}-${czech[1].padStart(2,'0')}`;
    const iso=text.match(/\b(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?\b/);
    return iso?`${iso[1]}-${iso[2]||'00'}-${iso[3]||'00'}`:'';
  }
  function formatDate(value){
    if(!value)return '—';
    const exact=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return exact?`${Number(exact[3])}. ${Number(exact[2])}. ${exact[1]}`:value;
  }
  function exactDate(value){
    if(!/^(?:\d{4}(?:-\d{2}(?:-\d{2})?)?|\d{1,2}\.\s*\d{1,2}\.\s*\d{4})$/.test(value))return null;
    const [year,month,day]=dateKey(value).split('-').map(Number);
    const parts=value.includes('.')?3:value.split('-').length;
    const leap=year%4===0&&(year%100!==0||year%400===0);
    const days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31];
    if(!year||parts>1&&(month<1||month>12)||parts>2&&(day<1||day>days[month-1])){
      throw Error(`Neplatné datum „${value}“.`);
    }
    return {year,month,day,days};
  }
  const year = value => dateKey(value).slice(0,4);
  const lifespan = p => year(p.birth)||year(p.death)?`${year(p.birth)||'?'} – ${year(p.death)}`:'Životní data neznámá';
  function eventsOf(p){
    if(Array.isArray(p?.events))return p.events;
    const events=[];
    if(p?.birth||p?.place)events.push({type:'birth',date:p.birth||'',place:p.place||''});
    if(p?.death)events.push({type:'death',date:p.death});
    if(p?.job)events.push({type:'occupation',title:p.job});
    return events;
  }
  function withEvents(p,events){
    const birth=events.find(event=>event.type==='birth');
    const death=events.find(event=>event.type==='death');
    const job=events.find(event=>event.type==='occupation'&&(event.title||event.description));
    return {...p,events,birth:birth?.date||'',death:death?.date||'',place:birth?.place||'',job:job?.title||job?.description||''};
  }
  const relationsOf = (t,i) => t.relations.filter(r=>r.a===i||r.b===i);
  const related = (r,i) => r.a===i?r.b:r.a;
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
    return t;
  }
  function fresh(){const t=sample();return {version:2,active:t.id,trees:[t],preferences:preferences()};}
  function load(storage){try{const raw=storage.getItem(KEY);if(raw){const x=JSON.parse(raw);if(x.version===2&&Array.isArray(x.trees)&&x.trees.length&&x.trees.every(t=>Array.isArray(t.persons)&&Array.isArray(t.relations))){if(!x.trees.some(t=>t.id===x.active))x.active=x.trees[0].id;x.preferences=preferences(x.preferences);return x;}}}catch(e){console.warn('Načtení dat selhalo',e);}return fresh();}
  function save(db,storage){storage.setItem(KEY,JSON.stringify(db));}
  function validatePerson(p){
    if(!p.first.trim()&&!p.last.trim())throw Error('Zadejte alespoň jméno nebo příjmení.');
    for(const [type,label] of [['birth','narození'],['death','úmrtí']]){
      if(eventsOf(p).filter(event=>event.type===type).length>1)throw Error(`Osoba může mít jen jednu událost typu ${label}.`);
    }
    // Přibližná data a otevřené rozsahy nemají jednoznačné pořadí.
    const birth=exactDate(p.birth),death=exactDate(p.death);
    for(const event of eventsOf(p)){
      if(event.type!=='birth'&&event.type!=='death')exactDate(event.date);
    }
    if(birth&&death){
      const first=birth.year*10000+(birth.month||1)*100+(birth.day||1);
      const last=death.year*10000+(death.month||12)*100+(death.day||death.days[(death.month||12)-1]);
      if(last<first)throw Error('Datum úmrtí nesmí předcházet narození.');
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
    const {type,label='',note=''}=details;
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
  function descendants(t,start){const found=new Set([start]),q=[start];for(let i=0;i<q.length;i++){for(const r of t.relations){if(r.kind==='parent'&&r.a===q[i]&&!found.has(r.b)){found.add(r.b);q.push(r.b);}}}return found;}
  function ancestors(t,start){const found=new Set([start]),q=[start];for(let i=0;i<q.length;i++){for(const r of t.relations){if(r.kind==='parent'&&r.b===q[i]&&!found.has(r.a)){found.add(r.a);q.push(r.a);}}}return found;}
  function branch(t,start){const ids=new Set([...ancestors(t,start),...descendants(t,start)]);for(const r of t.relations){if(r.kind==='partner'&&(ids.has(r.a)||ids.has(r.b))){ids.add(r.a);ids.add(r.b);}}return {...t,persons:t.persons.filter(p=>ids.has(p.id)),relations:t.relations.filter(r=>ids.has(r.a)&&ids.has(r.b))};}
  const api={KEY,NOTE_TYPES,NAME_TYPES,EVENT_TYPES,PARENT_TYPES,PARTNER_TYPES,SORTS,PALETTES,notesOf,preferences,sortPersons,id,person,tree,fullname,get,year,formatDate,lifespan,eventsOf,withEvents,relationsOf,related,sample,fresh,load,save,validatePerson,generations,addRelation,replacePerson,removePerson,ancestors,descendants,branch};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Model=api;
})(globalThis);
