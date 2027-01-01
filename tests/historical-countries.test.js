const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
global.Model=require('../js/model');
require('../js/czech-country-names');
require('../js/places');
require('../js/historical-countries');

const H=HistoricalCountries;
const prague={name:'Praha',lat:50.07892,lng:14.43097,country:'CZ'};

function preload(place){
  const x=Math.floor((place.lng+180)/15),y=Math.floor((place.lat+90)/15);
  require(`../data/historical/${x}-${y}.js`);
  return place;
}

test('Souřadnice stejné adresy dostanou různá označení podle data',async()=>{
  preload(prague);
  assert.equal((await H.resolve(prague,'1850')).name,'Rakouské císařství');
  assert.equal((await H.resolve(prague,'1890')).name,'Rakousko-Uhersko');
  assert.equal((await H.resolve(prague,'28. 10. 1918')).name,'Československo');
  assert.equal((await H.resolve(prague,'1941')).name,'Protektorát Čechy a Morava');
  assert.equal((await H.resolve(prague,'1993')).name,'Česká republika');
});

test('Historické hranice fungují také mimo Evropu',async()=>{
  const colombo=preload({lat:6.927,lng:79.86,country:'LK'});
  const kinshasa=preload({lat:-4.441,lng:15.266,country:'CD'});
  const newYork=preload({lat:40.748442,lng:-73.985659,country:'US'});
  assert.equal((await H.resolve(colombo,'1960')).name,'Cejlon');
  assert.equal((await H.resolve(colombo,'1980')).name,'Srí Lanka');
  assert.equal((await H.resolve(kinshasa,'1988')).name,'Zair');
  assert.equal((await H.resolve(kinshasa,'2000')).name,'Konžská demokratická republika');
  assert.deepEqual(await H.resolve(newYork,'1920'),{name:'Spojené státy',kind:'approximate'});
});

test('Nejisté období se projeví jako více možností a lze zadat údaj z pramene',async()=>{
  preload(prague);
  assert.deepEqual(await H.resolve(prague,'1918'),{
    kind:'ambiguous',candidates:['Rakousko-Uhersko','Československo']
  });
  assert.equal((await H.resolve(prague,'před 1900')).kind,'uncertain');
  assert.equal((await H.resolve(prague,'1750')).kind,'uncovered');
  assert.deepEqual(await H.resolve(prague,'1750','Království české'),{name:'Království české',kind:'recorded'});
});

test('Geokódovaná adresa si uchová ulici, dům, město a stát',()=>{
  const result=Places.photonPlace({
    properties:{osm_type:'N',osm_id:1,type:'house',street:'Baker Street',housenumber:'221B',
      city:'London',state:'England',countrycode:'GB',postcode:'NW1 6XE'},
    geometry:{type:'Point',coordinates:[-0.15847,51.52376]}
  });
  assert.equal(result.name,'221B Baker Street, London');
  assert.equal(result.houseNumber,'221B');
  assert.equal(result.street,'Baker Street');
  assert.equal(Places.countryName('CZ'),'Česká republika');
  assert.equal(Places.countryName('GB'),'Spojené království');
  assert.equal(Places.description({country:'CZ',region:'Czech Republic'}),'Česká republika');
  assert.equal(Places.displayName(result),'221B Baker Street, Londýn');
  assert.equal(Places.description(result),'NW1 6XE · Anglie · Spojené království');
  assert.equal(Places.confident(result,'221B Baker St, London'),true);
  assert.equal(Places.confident(result,'221B Baker St, Londýn'),true);
  assert.equal(Places.confident(result,'999 Baker St, London'),false);
});

test('Každé území z místopisných dat má český popisek',()=>{
  const dir=path.join(__dirname,'../data/historical');
  const missing=new Set();
  for(const name of fs.readdirSync(dir).filter(name=>name.endsWith('.js'))){
    const tile=fs.readFileSync(path.join(dir,name),'utf8');
    const records=JSON.parse(tile.slice(tile.indexOf('[\n'),tile.lastIndexOf(']);')+1));
    for(const [territory] of records){
      if(!Object.hasOwn(CzechHistoricalNames,territory))missing.add(territory);
    }
  }
  assert.deepEqual([...missing],[]);
});
