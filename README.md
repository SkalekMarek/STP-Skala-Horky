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
- Údaje osoby: jméno, příjmení, pohlaví, narození, úmrtí, místo narození, povolání, typované poznámky, fotografie (lokálně zmenšená na max. 420 px).
- Světlý nebo tmavý režim se čtyřmi barevnými paletami; zvolené předvolby se ukládají do prohlížeče.
- Přidávání nových příbuzných i vazeb mezi existujícími osobami; odstranění jednotlivých vazeb.
- Základní kontrola vlastních, duplicitních a cyklických vztahů, počtu rodičů a pořadí dat narození/úmrtí.
- Výběr osoby, zobrazení jejího detailu, přiblížení/oddálení, pohyb po plátně a zaměření na větev předků a potomků s partnery.
- Místní ukládání dat pomocí `localStorage` a načtení po návratu.

## Struktura
- `index.html`: struktura obrazovek (rodokmen / osoby / nastavení).
- `css/themes.css`: barevné proměnné a světlé/tmavé varianty čtyř palet. Původní hnědá, béžová a krémová paleta zůstává výchozí.
- `css/style.css`: vzhled a rozložení prvků, pracovní plocha na desktopu a základní adaptace na menší obrazovky.
- `js/model.js`: datový model, příbuzenské vazby, kontroly a ukládání. Osoba má stabilní ID, vztahy odkazují na ID osob. Rodičovská vazba je orientovaná, partnerská je neorientovaná.
- `js/tree.js`: výpočet generačních úrovní, vykreslení karet a spojnic, pohyb a zoom.
- `js/app.js`: ovládání formulářů, navigace, seznamy a propojení UI s datovou vrstvou.
- `tests/model.test.js`: základní automatické kontroly modelu a rozložení. Spusťte `node tests/model.test.js` (vyžaduje Node.js pouze pro testy).
- `tests/tree-interaction.test.js`: jednotkové kontroly rozlišení kliknutí a tažení. Spusťte `node tests/tree-interaction.test.js`.
- `tests/tree-layout.test.js`: kontrola středů vazeb, oddělení rodin a místa pro generace. Spusťte `node tests/tree-layout.test.js`.

## Úpravy podle zpětné vazby
- Rodičovské skupiny mají samostatné spojnice a trasy. Křížení různých rodin má mezeru; párová rodičovská linka vychází přesně ze středu tří proužků a leží pod nimi.
- Popisky generací mají vyhrazený levý prostor nezávislý na počtu osob v řadě.
- Výběr osob používá příslušnou zelenou, růžovou nebo hnědou barvu.
- Na desktopu pracuje hlavní obrazovka s dostupnou výškou okna. Samostatně mohou scrollovat vnitřní seznam a detail.
- Starší volný text poznámky se v nové verzi zobrazuje v typu Obecné; původní uložené rodokmeny nejsou nahrazeny.

## Hranice prototypu
Tato verze není finální produkt. Záměrně neobsahuje import ani export GEDCOM (výstup 3 – 14. 2. 2027), cloudové přihlášení/synchronizaci ani výkonnostní ladění velkých rodokmenů (výstup 4 – 4. 4. 2027). Vertikální generační model požaduje, aby rodič byl o úroveň výše a partneři ve stejné úrovni; neobvyklé rodinné konfigurace budou vyžadovat obecnější vizualizaci. Prototyp pracuje maximálně se dvěma rodiči na osobu a nepodporuje rozlišení biologických/adoptivních vztahů ani úplné historické atributy GEDCOM. Malé displeje mají základní rozložení, nikoli odladěné finální mobilní rozhraní.

## Kontrola pro členy týmu před odevzdáním
- Otevřít aplikaci, přidat prázdný rodokmen a alespoň dvě osoby, propojit je.
- Upravit jméno, doplnit fotografii a poznámku, ověřit, že se zobrazí detail.
- Obnovit stránku, zkontrolovat přetrvání změn a přepnutí rodokmenu.
- Vyzkoušet zrušení dialogu, odstranění vazby, zakázanou duplicitní vazbu, zoom a výběr větve.
- Táhnout za prázdnou plochu i za jméno osoby: text se nesmí označovat a po dokončení tahu se nemá změnit vybraná osoba. Jednoduché kliknutí na osobu stále vybírá její detail.
- Ověřit vzhled alespoň na jednom běžném školním notebooku, včetně velikosti okna a zoomu prohlížeče.
- Přepnout světlý/tmavý motiv, vyzkoušet všechny palety a ověřit, že po obnovení zůstane motiv i řazení zachované.
- Přidat osobě dvě poznámky různého typu, uložit je, znovu otevřít a zkontrolovat. Zaznamenat zjištěné nedostatky pro testování 3. 1. 2027.

## Transparentnost využití AI
Na vytvoření zdrojového kódu tohoto prototypu byla použita generativní AI (ChatGPT), a to pro strukturu rozhraní, stylování, datový model, formuláře, vykreslení stromu a základní automatické kontroly. Výchozím podkladem byl předchozí návrh HTML a schválená specifikace projektu. Studenti mají samostatně ověřit funkčnost, seznámit se s kódem a doplnit vlastní dokumentace výstupu podle skutečné práce a pravidel STP. Neuvádějte odhadnuté hodiny jako skutečně odpracovaný čas.
