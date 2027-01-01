# Rodokmeny – funkční prototyp (výstup 2)

**STP: Aplikace pro tvorbu rodokmenů** · 27. 12. 2026

## Spuštění
1. Rozbalte celý ZIP do jedné složky. Strukturu podsložek zachovejte.
2. Otevřete `index.html` v aktuální verzi Chrome, Edge nebo Firefoxu. Instalace ani připojení k internetu nejsou potřeba.
3. Aplikace se spustí s ukázkovou rodinou Novákových (fiktivní údaje). Přepněte na vlastní rodokmen pomocí tlačítka **+** u výběru rodokmenu.

Pokud prohlížeč neumožňuje místní ukládání u souborů otevřených přímo z disku, lze ve složce projektu spustit lokální server (např. `python -m http.server 8000`) a otevřít `http://localhost:8000`. Ukládání je vázáno na prohlížeč, jeho profil a adresu aplikace (u souboru může záviset na jeho umístění). Při vymazání dat prohlížeče se záznamy mohou ztratit. ZIP s kódem neobsahuje záznamy, které vytvoříte ve svém prohlížeči.

## Funkce této verze
- Interaktivní strom (čtyři ukázkové generace, rodičovské a partnerské vazby, oddělené větve).
- Založení, pojmenování, výběr a odstranění rodokmenu.
- Evidence osob: vytvoření, úprava, odstranění a vyhledávání podle jména, místa nebo povolání. Oba seznamy lze řadit podle příjmení nebo data narození vzestupně a sestupně.
- Samostatný editor osoby s totožností a variantami jména, životními událostmi, atributy osoby, rodinnými i dalšími vztahy, typovanými poznámkami a přílohami. Narození, přestěhování nebo ukončení studia patří mezi události. Povolání, bydliště, vzdělání, vojenská služba a další popisné údaje mají vlastní část s volitelným obdobím. Stejné rozlišení platí i pro dříve uložené záznamy.
- Našeptávání obcí, ulic a adres u událostí i atributů s místem. Česká a slovenská sídla fungují bez připojení. Online vyhledávání přes Photon a Open-Meteo doplňuje shody z celého světa. Službě se odesílá zadaný název či adresa. Výběr uloží dnešní adresu a souřadnice.
- Editor a mapa určují dobovou zemi podle souřadnic a data záznamu. Historické hranice pokrývají svět v letech 1886–2019 a Evropu v letech 1816–2023. Zjednodušené hranice a neúplné datum mohou vést k nejistému výsledku. U záznamu s místem lze zadat dobovou adresu a zemi podle pramene.
- Mapa rodokmenu seskupuje záznamy do špendlíků podle místa a rozlišuje životní události od atributů osoby. Měřítko lze měnit kolečkem myši, gestem dvěma prsty nebo tlačítky. U starších údajů mapa dohledá jednoznačná místní jména, ostatní zobrazí v seznamu míst k upřesnění. Pro mapový podklad je potřeba připojení a otevření aplikace přes web nebo lokální HTTP server.
- Portréty se lokálně zmenšují na max. 420 px. Přílohy se ukládají v původní velikosti do úložiště prohlížeče. Pokud prohlížeč nepovolí IndexedDB, přílohy se ukládají do dostupné kapacity `localStorage`.
- Světlý nebo tmavý režim se čtyřmi barevnými paletami; zvolené předvolby se ukládají do prohlížeče.
- Přidávání nových příbuzných i vazeb mezi existujícími osobami; odstranění jednotlivých vazeb.
- Základní kontrola vlastních, duplicitních a cyklických vztahů, počtu rodičů a pořadí dat narození/úmrtí.
- Výběr osoby, zobrazení jejího detailu, přiblížení/oddálení, pohyb po plátně a zobrazení stromu na celou obrazovku.
- Místní ukládání dat pomocí `localStorage` a načtení po návratu.

## Struktura
- `index.html`: struktura obrazovek včetně editoru osoby.
- `css/themes.css`: barevné proměnné a světlé/tmavé varianty čtyř palet. Původní hnědá, béžová a krémová paleta zůstává výchozí.
- `css/style.css`: vzhled a rozložení prvků, pracovní plocha na desktopu a základní adaptace na menší obrazovky.
- `js/model.js`: datový model, příbuzenské vazby, kontroly a ukládání. Osoba má stabilní ID, vztahy odkazují na ID osob. Rodičovská vazba je orientovaná, partnerská je neorientovaná.
- `js/tree.js`: výpočet generačních úrovní, vykreslení karet a spojnic, pohyb a zoom.
- `js/app.js`: ovládání formulářů, navigace, seznamy a propojení UI s datovou vrstvou.
- `js/person-editor.js` a `css/person-editor.css`: formulář pro úpravu osoby a jeho rozložení.
- `js/person-files.js`: místní ukládání a načítání souborů připojených k osobě.
- `js/places.js`, `js/place-picker.js` a `js/event-map.js`: katalog míst, našeptávač v editoru a mapa aktivního rodokmenu.
- `tests/model.test.js`: základní automatické kontroly modelu a rozložení. Spusťte `node tests/model.test.js` (vyžaduje Node.js pouze pro testy).
- `tests/tree-interaction.test.js`: jednotkové kontroly rozlišení kliknutí a tažení. Spusťte `node tests/tree-interaction.test.js`.
- `tests/tree-layout.test.js`: kontrola středů vazeb, oddělení rodin a okrajů stromu. Spusťte `node tests/tree-layout.test.js`.

## Úpravy podle zpětné vazby
- Rodičovské skupiny mají samostatné spojnice a trasy. Křížení různých rodin má mezeru; párová rodičovská linka vychází přesně ze středu tří proužků a leží pod nimi.
- Oddálení končí při zobrazení celého stromu.
- Výběr osob používá příslušnou modrou, růžovou nebo neutrální barvu.
- Na desktopu pracuje hlavní obrazovka s dostupnou výškou okna. Samostatně mohou scrollovat vnitřní seznam a detail.
- Starší volný text poznámky se v nové verzi zobrazuje v typu Obecné; původní uložené rodokmeny nejsou nahrazeny.

## Hranice prototypu
Tato verze neobsahuje import ani export GEDCOM (výstup 3 – 14. 2. 2027), cloudové přihlášení ani synchronizaci. Generační model očekává, že rodič je o úroveň výše a partneři ve stejné úrovni. Osoba může mít nejvýše dva biologické nebo blíže neurčené rodiče a další vazby, například adoptivní. Jiné vztahy, třeba kmotrovství, jsou v evidenci osoby a neovlivňují rozložení stromu.

## Podklady mapy

- Místopis obsahuje výběr sídel z českého a slovenského exportu GeoNames z 1. 1. 2027. Název Prahy a názvy krajů jsou lokalizované. [GeoNames](https://www.geonames.org/export/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Vyhledávání mimo místní katalog používá geokódování Photon nad daty OpenStreetMap a vyhledávání sídel Open-Meteo. [Photon](https://github.com/komoot/photon) · [Open-Meteo](https://open-meteo.com/en/docs/geocoding-api)
- Mapové dlaždice poskytuje OpenStreetMap a vykresluje je Leaflet 1.9.4. [OpenStreetMap](https://www.openstreetmap.org/copyright) · [Licence Leafletu](vendor/leaflet/LICENSE)
- Výpočet dobové země používá CShapes 2.0 a CShapes-Europe. Mapový podklad a souřadnice adres jsou současné. [CShapes](https://icr.ethz.ch/data/cshapes/) · [Licence dat a zpracování](data/historical/LICENSE.md)
- Dobové názvy vycházejí z označení v CShapes a časově rozlišených názvů doložených dalšími zdroji. [Chronologie názvů zemí GOV.UK](https://www.gov.uk/government/publications/country-names/timeline-of-country-name-changes-in-hmg-use-1919-to-present) · [České a slovenské historické dokumenty](https://www.nm.cz/en/media/press-releases/the-munich-agreement-the-hachahitler-protocol-and-other-unique-documents-in-the-czech-slovak-slovak-czech-exhibition)

## Kontrola pro členy týmu před odevzdáním
- Otevřít aplikaci, přidat prázdný rodokmen a alespoň dvě osoby, propojit je.
- V Evidenci osob otevřít editor tlačítkem Upravit. Doplnit životní událost, poznámku a přílohu a po uložení ověřit jejich načtení.
- Obnovit stránku, zkontrolovat přetrvání změn a přepnutí rodokmenu.
- Vyzkoušet zrušení dialogu, odstranění vazby, zakázanou duplicitní vazbu, zoom a režim celé obrazovky.
- Táhnout za prázdnou plochu i za jméno osoby: text se nesmí označovat a po dokončení tahu se nemá změnit vybraná osoba. Jednoduché kliknutí na osobu stále vybírá její detail.
- Ověřit vzhled alespoň na jednom běžném školním notebooku, včetně velikosti okna a zoomu prohlížeče.
- Přepnout světlý/tmavý motiv, vyzkoušet všechny palety a ověřit, že po obnovení zůstane motiv i řazení zachované.
- Přidat osobě dvě poznámky různého typu, uložit je, znovu otevřít a zkontrolovat. Zaznamenat zjištěné nedostatky pro testování 3. 1. 2027.

## Transparentnost využití AI
Na vytvoření zdrojového kódu tohoto prototypu byla použita generativní AI (ChatGPT), a to pro strukturu rozhraní, stylování, datový model, formuláře, vykreslení stromu a základní automatické kontroly. Výchozím podkladem byl předchozí návrh HTML a schválená specifikace projektu. Studenti mají samostatně ověřit funkčnost, seznámit se s kódem a doplnit vlastní dokumentace výstupu podle skutečné práce a pravidel STP. Neuvádějte odhadnuté hodiny jako skutečně odpracovaný čas.
