# Llums del claustre · Nadal 2026

Activitat del claustre del 16 de desembre de 2026 (grup d'en Pol).

## Pàgines

- `index.html` / `demo.html`: simulador (pantalla, 6 mòbils i comandament en una sola pàgina, sense connexió).
- `pantalla.html`: la pantalla gran. ESCORIAL fet amb els noms de tot el claustre. Demana el compte de Google d'en Pol.
- `comandament.html`: el comandament d'en Pol. Demana el seu compte de Google.
- `mobil.html?p=<id>`: el mòbil de cada mestre del públic (QR personal de la targeta). No demana res.
- `noms.html`: noms i targetes. En Pol hi enganxa la llista del claustre, la desa al seu Firebase i n'imprimeix les targetes amb el QR de cada mòbil (9 per full A4). Demana el seu compte de Google.
- `proves.html`: codis QR per provar-ho amb mòbils de debò (noms de prova).
- `escriure.html`: les set preguntes de «Al desembre a l'escola…» per al grup d'en Pol. Sessió anònima, totes es poden saltar. Mentre estan obertes, la pantalla gran en mostra el QR.
- `text.html`: el panell del text d'en Pol (pestanya «Text» del comandament). Obre i tanca les preguntes, la IA escriu un tros per persona, en Pol tria (Entra / Treu / Un altre), ordena i edita, i compta la durada (màxim 5:00, a `js/util.js`; és un sostre: el grup decideix si retalla). Demana el seu compte de Google.

Totes accepten `?sala=<nom>` per fer proves en una sala apart (per defecte, `claustre-nadal`).

## Com va una llum

1. La mestra toca un mestre amb el polze encès. En Pol toca aquell nom al comandament: el mòbil de la persona s'apaga (la llum es recull en un punt i desapareix) i la llum queda «a la mà».
2. La mestra camina fins a la pantalla i la toca. En Pol toca el botó gran «A la pantalla»: hi apareix la llum amb el nom.
3. «Desfés» va enrere un pas: de la pantalla torna a la mà, i de la mà torna al mòbil.

Al comandament hi surt el nom sencer. A la pantalla, el nom curt («Marta P.» si n'hi ha dues), que es pot canviar a `noms.html`.

Cada persona té un codi que no canvia encara que la llista es torni a desar: és el que porta el QR de la seva targeta. Si s'afegeix algú després d'imprimir, només cal imprimir la seva targeta.

La llum del mòbil es dibuixa amb WebGL (`js/llum.js`); si un mòbil no en té, n'hi ha una de recanvi feta amb CSS.

## El text amb IA

- Preguntes a `js/preguntes.js`. De la 1 a la 5 i la 7 surt un tros per persona; la 6 («per què tornes a entrar a l'aula») de tothom va a un sol final.
- Qui respon no veu mai el seu tros.
- La IA és Claude (`claude-opus-5-5`, amb els models de recanvi del servidor activats), cridada des del navegador d'en Pol (`js/ia.js`). La clau de Claude només es guarda al `localStorage` de l'aparell on la posa: no és mai al repositori ni a Firebase. Sense clau, el panell es veu igual però no escriu.
- Les «bromes del claustre» (context per a la IA) es guarden a Firebase (`sales/<sala>/text/context`, només per al compte de les llums), mai aquí.
- El text va en vers lliure: que s'entengui a la primera va per davant de rimar, i la rima només surt de tant en tant, quan cau sola. L'últim vers és «entre tots, fem llum a l'escola». Cada tros veu els altres i no en repeteix el tema.
- Al final, «Fes el text sencer»: la IA l'escriu de nou, com una sola peça. Els trossos validats diuen què hi entra; la IA rep també les respostes originals dels mestres d'aquests trossos, totes les de «per què tornes el dilluns», les lliures, l'inici d'en Pol (el respecta gairebé tal qual) i l'esborrany del final. Segueix un arc: obertura, humor agrupat per temes, un gir cap al record i el final del dilluns, amb una tornada que torna transformada. Acaba parlant de la llum, mai amb «Bon Nadal» (ho diu el botó).
- El grup el representa disfressat de «les fades de l'Escorial». La veu les presenta al final de l'inici, just abans de la part divertida, a partir d'una frase d'en Pol (`PRESENTACIO` a `js/ia.js`): si lliga, tal qual; si no, adaptada, però amb les seves idees (no hi ha pressupost, preus amb lupa, comanda de material, tiquet a porteria).
- En Pol el llegeix sencer, l'edita a mà o demana canvis a la IA («Desfés» torna enrere un pas) i el dona per bo. Després ve la veu en off.
- «Mostra'l a la pantalla» (`text/projecta`, `js/text-pantalla.js`): el text sencer surt en gran a la pantalla, en una a quatre columnes amb la lletra més gran que hi cap, perquè el grup el llegeixi junt. S'actualitza amb cada canvi i s'amaga quan en Pol toca «Comença».
- Dades: `sales/<sala>/escriure/obert`, `sales/<sala>/respostes/<uid>` (`{ r: { q1…q7 }, fet, t }`) i `sales/<sala>/text/` (`fragments`, `inici`, `final`, `sencer`, `context`, `projecta`).

## La veu en off

- Quan el text sencer està validat, el panell (secció 5) en fa la veu amb ElevenLabs (`js/elevenlabs.js`): model `eleven_v3` (parla català), MP3 a 128 kbps, i la veu «Núria» si és a «My voices» del compte. La veu de la Voice Library només es pot fer servir per API amb un pla de pagament (Starter o superior).
- La clau d'ElevenLabs, com la de Claude, només es guarda al `localStorage` de l'aparell d'en Pol. Es fa amb permisos mínims (Text to Speech: Access, Voices: Read, la resta No access) i amb un límit de crèdits.
- Pla B: «Puja un àudio» (un MP3 fet a la web d'ElevenLabs, per exemple).
- L'MP3 es desa a Firebase per trossos en base64 (`text/veu`, `text/audio/<id>/<n>`, `js/veu.js`). La pantalla gran el baixa i el fa sonar amb Web Audio.
- Al comandament, si hi ha veu, el botó gran és «Comença» (amb dos tocs): la veu i els mòbils alhora. Hi ha «Pausa» / «Continua». «Torna a començar» atura la veu.
- ESCORIAL el dispara en Pol amb «Final: ESCORIAL» (dos tocs). No atura la veu.
- «Bon Nadal!»: després de fer la veu, el panell en fa un segon àudio curt amb la mateixa veu (`text/bon-nadal`; la frase es pot canviar a la secció 5). Quan ESCORIAL és a la pantalla, al lloc del botó del final surt «Bon Nadal», que el fa sonar a la pantalla (`text/bon-nadal-sona`). El comandament diu si ha sonat.
- Quan ha sonat (o si no hi ha «Bon Nadal!»), al mateix lloc surt «Apaga ESCORIAL» (dos tocs): la pantalla s'esvaeix en 4 s fins a negre (`text/apagat`, amb el `rev` de l'estat, perquè una ordre vella no apagui el final següent). «Torna a començar» ho deixa a punt per a un altre cop.
- L'ordre (`text/sona`) porta l'hora del servidor en què l'àudio és al segon 0. Si la pantalla es recarrega enmig, continua per on anava.
- «Prova el so» (al comandament, abans de començar) fa sonar quatre tocs a la pantalla, i el comandament diu si han sonat.
- Els navegadors no deixen sonar res fins que algú toca la pàgina. Si la pantalla té el so bloquejat, ho diu a baix («Toca la pantalla o prem una tecla…»), i el comandament també ho avisa.
- No cal tornar a enganxar les regles: tot va dins de `text/`.

## Firebase

Projecte personal d'en Pol `claustre-nadal`, Realtime Database a `europe-west1` (Bèlgica).

- `js/fb.js`: configuració (no és secreta; la protecció són les regles).
- `database.rules.json`: regles. S'enganxen a la consola: Realtime Database → Rules.
  - L'estat (fase i llums) el llegeix tothom i només l'escriu el compte de les llums.
  - Els noms (`sales/<sala>/persones`, `{ <codi>: { id, nom, curt, o } }`) i la presència només els llegeix el compte de les llums. Els noms reals no són mai en aquest repositori.
  - El primer compte de Google que entra al comandament després de posar les regles queda com a compte de les llums (`admins/<uid>`). Per canviar-lo, cal esborrar `admins` a la consola.
  - Les respostes: cada persona només pot llegir i escriure la seva, i només mentre les preguntes són obertes. El text i les respostes de tothom només els llegeix el compte de les llums.
  - Si `text.html` diu «Falten les regles noves a Firebase», cal tornar-les a enganxar (el botó «Copia les regles» ho fa).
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

A `vendor/`: qrcode-generator (Kazuhiko Arase, MIT), NoSleep.js (Rich Tibbett, MIT), el SDK de Firebase 13.4.0 (Google, Apache 2.0) empaquetat amb esbuild (només app, database i auth) i el SDK de Claude `@anthropic-ai/sdk` 1.17.0 (Anthropic, Apache 2.0, vegeu `vendor/LICENSE-anthropic.txt`) empaquetat amb esbuild.

Els noms de `js/persones-demo.js` són inventats.
