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
  const {groups,unresolved}=Places.mapEvents(tree);
  const nymburk=groups.find(group=>group.place.name==='Nymburk');
  assert.equal(nymburk.events.length,5);
  assert(nymburk.events.some(({event})=>event.type==='birth'));
  assert(nymburk.events.some(({event})=>event.type==='death'));
  assert(unresolved.some(({event})=>event.place==='Neznámý dvůr'));
  assert.equal(Places.exact('Praha'),null);
  assert.equal(Places.exact('Prague').country,'CZ');
});

test('Uložené zahraniční místo se znovu nabízí a přežije načtení dat',async()=>{
  await Places.load();
  const oslo={id:'geonames:3143244',name:'Oslo',lat:59.91273,lng:10.74609,region:'Oslo',country:'NO'};
  const tree=Model.tree();
  tree.persons.push(Model.withEvents(Model.person({first:'Eva'}),[
    {type:'residence',place:oslo.name,location:oslo},
    {type:'education',place:oslo.name}
  ]));
  const db={version:2,active:tree.id,trees:[tree]};
  let json;
  const storage={getItem:()=>json,setItem:(key,value)=>{json=value;}};
  Model.save(db,storage);
  const restored=Model.load(storage).trees[0];
  assert.deepEqual(Places.suggest('Oslo',Places.registered(restored))[0],oslo);
  assert.equal(Places.mapEvents(restored).groups[0].events.length,2);
});
