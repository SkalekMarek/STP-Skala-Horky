const assert=require('node:assert/strict');
const {test}=require('node:test');
global.Model=require('../js/model');
require('../data/places-cz-sk');
require('../js/places');

test('Místopis nabídne Nymburk i při zápisu NIM',async()=>{
  await Places.load();
  const [place]=Places.suggest('NIM');
  assert.equal(place.name,'Nymburk');
  assert.equal(place.lat,50.18605);
  assert.equal(place.lng,15.04167);
  assert.equal(Places.exact('podebrady').name,'Poděbrady');
  assert.deepEqual(Places.suggest('Neexistující zkušební osada 93682'),[]);
  assert.equal(Places.confident({name:'Oslo'},'Osl'),true);
  assert.equal(Places.confident({name:'Odlišný název'},'Osl'),false);
});

test('Mapa seskupuje typy událostí a neodhaduje víceznačná místa',async()=>{
  await Places.load();
  const tree=Model.sample();
  const place=Places.exact('Nymburk');
  const person=Model.withEvents(Model.person({first:'Marie',last:'Testovací'}),[
    {type:'death',place:place.name,date:'2026',location:place},
    {type:'other',title:'Výročí',place:'Neznámý dvůr'}
  ]);
  tree.persons.push(person);
  const {groups,unresolved}=Places.mapRecords(tree);
  const nymburk=groups.find(group=>group.place.name==='Nymburk');
  assert.equal(nymburk.records.length,5);
  assert(nymburk.records.some(({record})=>record.type==='birth'));
  assert(nymburk.records.some(({record})=>record.type==='death'));
  assert(unresolved.some(({record})=>record.place==='Neznámý dvůr'));
  assert.equal(Places.exact('Praha'),null);
  assert.equal(Places.exact('Prague').country,'CZ');
});

test('Uložené zahraniční místo se znovu nabízí a přežije načtení dat',async()=>{
  await Places.load();
  const oslo={id:'geonames:3143244',name:'Oslo',lat:59.91273,lng:10.74609,region:'Oslo',country:'NO'};
  const tree=Model.tree();
  tree.persons.push(Model.withEvents(Model.person({first:'Eva'}),[
    {type:'migration',place:oslo.name}
  ],[
    {type:'residence',place:oslo.name,location:oslo},
    {type:'education',place:oslo.name}
  ]));
  const db={version:2,active:tree.id,trees:[tree]};
  let json;
  const storage={getItem:()=>json,setItem:(key,value)=>{json=value;}};
  Model.save(db,storage);
  const restored=Model.load(storage).trees[0];
  assert.deepEqual(Places.suggest('Oslo',Places.registered(restored))[0],oslo);
  const {records}=Places.mapRecords(restored).groups[0];
  assert.equal(records.length,3);
  assert.equal(records.filter(({record})=>Model.isDatedAttribute(record)).length,2);
});

test('Ukázková Praha se zobrazí na mapě i u dříve uložených dat',async()=>{
  await Places.load();
  const db=Model.fresh();
  const pragueMap=tree=>Places.mapRecords(tree).groups.find(group=>group.place.id==='geonames:3067696');
  assert.equal(pragueMap(db.trees[0]).records.length,4);

  const demo=db.trees[0];
  for(const person of demo.persons)delete person.events;
  const adam=Model.get(demo,'p12');
  const slovakPrague=Places.suggest('Praha').find(place=>place.country==='SK'&&place.name==='Praha');
  adam.events=[{type:'birth',place:'Praha',date:adam.birth,location:slovakPrague}];
  const other=Model.person({first:'Nová osoba',birth:'1920',place:'Praha'});
  demo.persons.push(other);

  const [restored]=Model.load({getItem:()=>JSON.stringify(db)}).trees;
  assert.equal(pragueMap(restored).records.length,3);
  assert.equal(Model.eventsOf(Model.get(restored,'p12'))[0].location.country,'SK');
  assert.equal(Places.mapRecords(restored).unresolved[0].person.id,other.id);
});
