# To Do List – samostatná webová aplikace (PWA)

Přehledné seznamy úkolů, které si přidáš na plochu iPhonu jako normální
aplikaci. Nemá žádný server, účet ani analytiku – **všechna data
(seznamy, úkoly, nastavení) zůstávají pouze v tomto telefonu**,
v úložišti prohlížeče (localStorage). Po prvním načtení funguje i offline.

## Co umí

- Seznamy na horní liště – přidávání, přejmenování, mazání a barva seznamu
  z přednastavené palety i z kompletního barevného kolečka s posuvníkem jasu.
- Úkoly v každém seznamu: přidání, úprava (název, poznámka, přesun do
  jiného seznamu, smazání), odškrtnutí dvojitým klepnutím – hotový úkol
  se přesune dolů do sekce **Hotovo**, dalším dvojitým klepnutím se vrátí.
- Priorita (hvězdička ⭐) – prioritní úkoly jsou automaticky nahoře
  ve zvýrazněné skupině **Prioritní**.
- Přetahování úkolů za tečkovaný úchyt na libovolnou pozici
  (v rámci prioritních / ostatních úkolů), pořadí se ukládá.
- Datum a čas u úkolu, zobrazené jako štítek (např. „Zítra 9:00“,
  po termínu červeně).
- Kalendář přímo v aplikaci – měsíční přehled úkolů s termínem napříč
  seznamy, úkoly vybraného dne i nejbližší termíny.
- Přenesení úkolů do kalendáře mimo aplikaci: tlačítkem vybereš všechny,
  nebo jen některé úkoly s termínem, potvrdíš a stáhne se soubor
  `moje-ukoly.ics`, který otevřeš ve svém kalendáři v telefonu.
  Jde zvolit délku události a připomenutí 15 minut předem.
- Štítek **„Zbývá X úkolů“** nahoře je klikací a ukáže všechny zbývající
  úkoly pohromadě, seskupené podle seznamů.
- Nastavení vzhledu: **Světlý, Tmavý, Hřejivý, Studený** + zbarvení
  aplikace z palety / barevného kolečka. Volba se ukládá.
- Hromadné smazání hotových úkolů v seznamu.
- Záloha dat: export a import JSON v Nastavení.

## Nasazení na statický hosting (HTTPS)

Aplikace je jen pár statických souborů, stačí je nahrát na libovolný
statický hosting s HTTPS (HTTPS je nutné pro instalaci na plochu
a offline režim). Nic se nemusí sestavovat (žádný build).

Soubory k nahrání (celý obsah této složky):

```
index.html
styles.css
app.js
sw.js
manifest.webmanifest
icons/
```

### Cloudflare Pages

1. Na [dash.cloudflare.com](https://dash.cloudflare.com) zvol
   **Workers & Pages → Create → Pages → Upload assets**.
2. Pojmenuj projekt (např. `to-do-list`) a nahraj všechny soubory výše.
3. Po nasazení dostaneš adresu ve tvaru `https://to-do-list.pages.dev`.

### Netlify

1. Na [app.netlify.com](https://app.netlify.com) zvol
   **Add new site → Deploy manually**.
2. Přetáhni do okna celou složku s aplikací.
3. Dostaneš adresu ve tvaru `https://nazev.netlify.app`
   (v nastavení ji můžeš přejmenovat).

### GitHub Pages

1. Vytvoř repozitář a nahraj do něj soubory aplikace.
2. V repozitáři otevři **Settings → Pages**, jako zdroj zvol
   větev `main` a kořenovou složku `/ (root)`.
3. Aplikace poběží na `https://uzivatel.github.io/repozitar/`.

> Tip: adresu si nech pro sebe. I když ji někdo jiný otevře, uvidí jen
> prázdnou aplikaci – tvoje úkoly jsou uložené jen v tvém telefonu,
> na hostingu žádná data nejsou.

## Přidání na plochu iPhonu

1. Otevři adresu aplikace v **Safari** (musí to být Safari, ne jiný
   prohlížeč).
2. Klepni na tlačítko **Sdílet** (čtverec se šipkou nahoru).
3. Zvol **Přidat na plochu** a potvrď **Přidat**.
4. Na ploše se objeví ikona **To Do List** – aplikace se pak otevírá
   přes celou obrazovku jako normální aplikace a funguje i bez internetu.

## ⚠️ Důležité: kde jsou data a jak o ně nepřijít

- Data existují **pouze v úložišti Safari / této aplikace v telefonu**.
  Nikam se neposílají a nikdo jiný k nim nemá přístup.
- **Smazání aplikace z plochy nebo vymazání dat Safari může úkoly
  nenávratně smazat.** Totéž platí při výměně telefonu.
- Proto si občas v aplikaci otevři **Nastavení ⚙️ → Stáhnout zálohu
  (JSON)** a soubor si ulož třeba do iCloudu nebo si ho pošli e-mailem.
  Na novém telefonu pak aplikaci znovu přidej na plochu a v Nastavení
  zvol **Obnovit ze zálohy (JSON)**.

## Aktualizace aplikace

Když soubory na hostingu nahradíš novější verzí, aplikace se při
dalším otevření s internetem sama zaktualizuje (service worker si
stáhne nové soubory). Data úkolů tím nejsou dotčená.
