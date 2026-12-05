# Llums del claustre · Nadal 2026

Activitat del claustre del 16 de desembre de 2026 (grup d'en Pol).

## Pàgines

- `index.html` / `demo.html`: simulador (pantalla, 6 mòbils i comandament en una sola pàgina, sense connexió).
- `pantalla.html`: la pantalla gran. ESCORIAL fet amb els noms de tot el claustre. Demana el compte de Google d'en Pol.
- `comandament.html`: el comandament d'en Pol. Demana el seu compte de Google.
- `mobil.html?p=<id>`: el mòbil de cada mestre del públic (QR personal de la targeta). No demana res.
- `noms.html`: noms i targetes. En Pol hi enganxa la llista del claustre, la desa al seu Firebase i n'imprimeix les targetes amb el QR de cada mòbil (9 per full A4). Demana el seu compte de Google.
- `proves.html`: codis QR per provar-ho amb mòbils de debò (noms de prova).

Totes accepten `?sala=<nom>` per fer proves en una sala apart (per defecte, `claustre-nadal`).

## Com va una llum

1. La mestra toca un mestre amb el polze encès. En Pol toca aquell nom al comandament: el mòbil de la persona s'apaga (la llum es recull en un punt i desapareix) i la llum queda «a la mà».
2. La mestra camina fins a la pantalla i la toca. En Pol toca el botó gran «A la pantalla»: hi apareix la llum amb el nom.
3. «Desfés» va enrere un pas: de la pantalla torna a la mà, i de la mà torna al mòbil.

Al comandament hi surt el nom sencer. A la pantalla, el nom curt («Marta P.» si n'hi ha dues), que es pot canviar a `noms.html`.

Cada persona té un codi que no canvia encara que la llista es torni a desar: és el que porta el QR de la seva targeta. Si s'afegeix algú després d'imprimir, només cal imprimir la seva targeta.

La llum del mòbil es dibuixa amb WebGL (`js/llum.js`); si un mòbil no en té, n'hi ha una de recanvi feta amb CSS.

## Firebase

Projecte personal d'en Pol `claustre-nadal`, Realtime Database a `europe-west1` (Bèlgica).

- `js/fb.js`: configuració (no és secreta; la protecció són les regles).
- `database.rules.json`: regles. S'enganxen a la consola: Realtime Database → Rules.
  - L'estat (fase i llums) el llegeix tothom i només l'escriu el compte de les llums.
  - Els noms (`sales/<sala>/persones`, `{ <codi>: { id, nom, curt, o } }`) i la presència només els llegeix el compte de les llums. Els noms reals no són mai en aquest repositori.
  - El primer compte de Google que entra al comandament després de posar les regles queda com a compte de les llums (`admins/<uid>`). Per canviar-lo, cal esborrar `admins` a la consola.
- Els mòbils del públic fan servir una sessió anònima només per comptar quants n'hi ha de connectats.
- Després del claustre: esborrar `sales` i els usuaris anònims (Authentication → Users), o tot el projecte.

## Proves amb l'emulador

```sh
npx firebase-tools emulators:start --only auth,database --project claustre-nadal
python3 -m http.server 8765 --bind 127.0.0.1
# obrir http://127.0.0.1:8765/proves.html?emulador=1
```

`?emulador` només funciona a `localhost` o `127.0.0.1`.

## Tercers

A `vendor/`: qrcode-generator (Kazuhiko Arase, MIT), NoSleep.js (Rich Tibbett, MIT) i el SDK de Firebase 13.4.0 (Google, Apache 2.0) empaquetat amb esbuild (només app, database i auth).

Els noms de `js/persones-demo.js` són inventats.
