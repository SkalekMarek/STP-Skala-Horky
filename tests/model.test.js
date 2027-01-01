/* Spuštění: node tests/model.test.js */
const assert=require('node:assert/strict');
const M=require('../js/model');
const t=M.sample();
assert.equal(t.persons.length,12);
assert.equal(t.relations.length,18);
assert.deepEqual(M.generations(t).map(c=>c.map(r=>r.length)),[[4,3,3,2]]);
assert.throws(()=>M.addRelation(t,'parent','p1','p1'),/různé/);
assert.throws(()=>M.addRelation(t,'parent','p2','p5'),/existuje/);
assert.throws(()=>M.addRelation(t,'parent','p12','p1'),/rozpor|cyklus/);
assert.throws(()=>M.addRelation(t,'parent','p3','p5'),/nejvýše/);
assert.throws(()=>M.validatePerson(M.person({first:'X',birth:'2000-01-01',death:'1999-12-31'})),/úmrtí/);
assert.throws(()=>M.validatePerson(M.person()),/jméno/);
const x=M.person({first:'Dana',last:'Testovací',sex:'female'});t.persons.push(x);
const child=M.addRelation(t,'parent','p11',x.id);
assert.equal(child.type,'biological');
assert.equal(M.relationTypeLabel(child.kind,child.type),'');
assert.equal(M.childLabel(x),'Dcera');
assert.equal(M.childLabel(M.get(t,'p11')),'Dcera');
assert.equal(M.childLabel(M.get(t,'p12')),'Syn');
assert.equal(M.childLabel(), 'Dítě');
M.removePerson(t,x.id);assert(!M.get(t,x.id));assert(!t.relations.some(r=>r.a===x.id||r.b===x.id));
const db={version:2,active:t.id,trees:[t],preferences:M.preferences()}, storage={v:null,setItem(k,v){this.v=v},getItem(){return this.v}};M.save(db,storage);assert.deepEqual(M.load(storage),db);
console.log('Datový model: všechny základní kontroly prošly.');
// Ověření čistého výpočtu rozmístění, bez prohlížeče.
global.Model=M;require('../js/tree');const l=global.TreeUI.layout(t);assert.equal(l.pos.size,t.persons.length);assert(l.width>0&&l.height>0);
for(const r of t.relations){const a=l.pos.get(r.a),b=l.pos.get(r.b);if(r.kind==='parent')assert(b.y>a.y);else assert.equal(b.y,a.y);}
for(const a of l.pos.values())for(const b of l.pos.values())if(a!==b)assert(!(Math.abs(a.x-b.x)<174&&Math.abs(a.y-b.y)<68));
console.log('Rozložení stromu: základní geometrické kontroly prošly.');
// Řazení, přechod ze starších dat a uživatelské předvolby.
assert.equal(M.sortPersons(t.persons,'birthAsc')[0].id,'p1');
assert.equal(M.sortPersons(t.persons,'birthDesc')[0].id,'p12');
const undated=M.person({first:'Bez',last:'Data'});
for(const mode of ['birthAsc','birthDesc'])assert.equal(M.sortPersons([...t.persons,undated],mode).at(-1).id,undated.id);
assert.equal(M.sortPersons(t.persons,'nameAsc')[0].last,'Dvořák');
assert.equal(M.sortPersons(t.persons,'nameDesc')[0].last,'Nováková');
const oldPerson={id:'legacy',note:'Původní poznámka'};
assert.deepEqual(M.notesOf(oldPerson),[{type:'general',text:'Původní poznámka'}]);
const notes=[{type:'interests',text:'Čtení'},{type:'memories',text:'Rodinná oslava'}];
assert.deepEqual(M.notesOf(M.person({notes})),notes);
const oldDb={version:2,active:t.id,trees:[t]};storage.v=JSON.stringify(oldDb);assert.deepEqual(M.load(storage).preferences,M.preferences());
const preferred={...oldDb,preferences:{theme:'dark',palette:'navy',sort:'birthDesc'}};M.save(preferred,storage);assert.deepEqual(M.load(storage).preferences,preferred.preferences);
console.log('Řazení, poznámky a předvolby: kontroly prošly.');

// Rozšířený editor používá i starší údaje a mění osobu a vazby v jednom kroku.
const family=M.sample();
const eva=M.get(family,'p6');
assert.deepEqual(M.eventsOf(eva),[
  {type:'birth',date:'1962-01-17',place:'Kolín'}
]);
assert.deepEqual(M.attributesOf(eva),[{type:'occupation',title:'Knihovnice'}]);
const edited=M.withEvents({...eva,names:[{type:'birth',last:'Dvořáková'}],
  attachments:[{id:'priloha',name:'Fotografie.jpg',size:30}]},[
  {type:'birth',date:'kolem 1962',place:'Kolín'},
  {type:'death',date:'2020'}
],[{type:'occupation',title:'Knihovnice',date:'1980–2000'}]);
const evaRelations=M.relationsOf(family,eva.id);
const patch=[
  ...evaRelations,
  {kind:'association',a:'p1',b:eva.id,label:'Kmotrovství'},
  {kind:'parent',a:'p1',b:eva.id,type:'adoptive'}
];
const updated=M.replacePerson(family,edited,patch);
assert.equal(M.get(updated,eva.id).birth,'kolem 1962');
assert.equal(M.get(updated,eva.id).job,'Knihovnice');
assert.deepEqual(M.get(updated,eva.id).attachments,edited.attachments);
assert.equal(M.lifespan(edited),'1962 – 2020');
assert.equal(M.get(family,eva.id).birth,'1962-01-17');
assert.deepEqual(M.generations(updated),M.generations(family));
assert(M.relationsOf(updated,eva.id).some(r=>r.label==='Kmotrovství'));
assert.throws(()=>M.replacePerson(family,edited,[...patch,{kind:'parent',a:'p12',b:eva.id}]),/nejvýše/);
assert.deepEqual(M.relationsOf(family,eva.id),evaRelations);
assert.throws(()=>M.validatePerson(M.withEvents(eva,[{type:'birth',date:'1900-02-29'}])),/Neplatné datum/);
assert.doesNotThrow(()=>M.validatePerson(M.withEvents(eva,[{type:'birth',date:'2000-02-29'},{type:'death',date:'2000-02'}])));
assert.throws(()=>M.validatePerson(M.withEvents(eva,[{type:'birth',date:'2000'},{type:'birth',date:'2001'}])),/jen jednu/);
assert.deepEqual(M.eventsOf(M.withEvents(eva,[])),[]);
console.log('Editor osoby: starší údaje, data událostí a rozšířené vztahy prošly kontrolou.');

const location={name:'Nymburk',lat:50.18605,lng:15.04167,country:'CZ'};
const olderAttributes=[
  {type:'occupation',title:'Truhlář',date:'od 1951 do 1968',place:'Nymburk',location,
    description:'Podle živnostenského listu',historicalPlace:'Nymburk',historicalCountry:'Československo'},
  {type:'residence',place:'Nymburk',date:'od 1951',location},
  {type:'education',title:'Učňovská škola',date:'1947'},
  {type:'military',title:'Vojenská služba',date:'1950'}
];
const olderEvents=[{type:'birth',date:'1932'},{type:'migration',date:'1951',place:'Nymburk'}];
const olderPerson=M.person({first:'Jiří',birth:'1932',job:'Truhlář',events:[...olderAttributes,...olderEvents],
  attributes:[{label:'Řemeslnický cech',value:'Truhláři'}]});
const olderTree={...M.tree(),persons:[olderPerson]};
const loaded=M.load({getItem:()=>JSON.stringify({version:2,active:olderTree.id,trees:[olderTree]})}).trees[0].persons[0];
assert.deepEqual(M.eventsOf(loaded),olderEvents);
assert.deepEqual(M.attributesOf(loaded),[...olderPerson.attributes,...olderAttributes]);
const separated=M.withEvents(loaded,M.eventsOf(loaded));
assert.deepEqual(separated.events,olderEvents);
assert.deepEqual(separated.attributes,M.attributesOf(loaded));
assert.deepEqual(M.withEvents(separated,separated.events).attributes,separated.attributes);
assert.equal(M.withEvents(separated,separated.events,[]).job,'');
assert.throws(()=>M.validatePerson(M.withEvents(separated,separated.events,[{type:'residence',date:'1900-02-29'}])),/Neplatné datum/);

// Zapsaná i vybraná data se zobrazují stejně. Starší textový zápis se dál načítá.
assert.deepEqual(M.splitDate('okolo 1850'),{date:'1850',precision:'about',dateEnd:''});
assert.deepEqual(M.splitDate('1901–1905'),{date:'1901',precision:'span',dateEnd:'1905'});
assert.deepEqual(M.splitDate('jaro 1910'),{date:'jaro 1910',precision:'exact',dateEnd:''});
assert.equal(M.eventDate({date:'17. 1. 1962',precision:'exact',dateEnd:''}),'1962-01-17');
assert.equal(M.eventDate({date:'1. 1962',precision:'exact',dateEnd:''}),'1962-01');
assert.equal(M.eventDate({date:'1850',precision:'until',dateEnd:''}),'do 1850');
const span=M.eventDate({date:'1. 7. 1850',precision:'between',dateEnd:'1852'});
assert.equal(span,'mezi 1850-07-01 a 1852');
assert.equal(M.formatDate(span),'mezi 1. 7. 1850 a 1852');
assert.equal(M.formatDate('kolem 1962-01-17'),'kolem 17. 1. 1962');
assert.throws(()=>M.eventDate({date:'1850',precision:'span',dateEnd:''}),/obě data/);
assert.throws(()=>M.eventDate({date:'1852',precision:'span',dateEnd:'1850'}),/předcházet/);
assert.throws(()=>M.eventDate({date:'29. 2. 1900',precision:'about',dateEnd:''}),/Neplatné datum/);
assert.doesNotThrow(()=>M.eventDate({date:'29. 2. 2000',precision:'about',dateEnd:''}));
console.log('Data událostí: přesnost, rozsahy a starší textová data prošly kontrolou.');
