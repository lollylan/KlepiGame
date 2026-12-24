# Roboter rettet das Quartal (Arbeitstitel)

Kleines 3D-Hüpfspiel im Browser. Das Praxisteam ist am Quartalsende völlig fertig und überlässt Klepi eine Aufgabenliste.
Stand: Etappe 4, dazu die Aufgabenliste, die Patiententoilette, der Systemcheck als Übungslevel, die Anmeldung, das Lager, das Arztzimmer und das Büro des Praxismanagers. Räume: Empfang und Trainingsprogramm (Systemcheck), Wartezimmer, Patiententoilette, Labor, Lager, Serverraum, Arztzimmer, Praxismanagement, Anmeldung. Dazu ein Level-Editor.
Reine statische Seite ohne Server, ohne Build-Schritt, ohne Tracking und Cookies. Der Spielstand bleibt im Browser.

## Lokal starten

Unter Windows: Doppelklick auf `start.bat`. Das Spiel öffnet sich im Browser, das schwarze Fenster dabei offen lassen. Python muss installiert sein. `start.bat editor` öffnet den Level-Editor.

Von Hand: Ein Doppelklick auf `index.html` reicht nicht, Browser blockieren das. Im Projektordner einen kleinen Webserver starten:

```powershell
python server.py
```

Dann <http://localhost:8000> öffnen. Beenden mit Strg+C.

Sieht nach einer Änderung etwas alt aus oder startet nicht: Strg+F5 lädt alle Dateien frisch.

## Steuerung

| | Tastatur | Gamepad |
|---|---|---|
| Laufen | WASD oder Pfeiltasten | linker Stick, Steuerkreuz |
| Springen (halten: höher) | Leertaste | unterste Taste (A, Kreuz) |
| Kamera drehen | Q und E, Maus ziehen | rechter Stick |
| Kamera zurücksetzen | C | rechten Stick drücken |
| Einstellfeld | T | |

## Systemcheck (Übungslevel)

Beim ersten Start läuft das so ab:

1. Empfang, echte Praxis: Das Team verabschiedet sich, Klepi ist noch ausgeschaltet.
2. Klepi fährt hoch: Die Kamera fliegt in sein Gesicht, seine Augen gehen an.
3. Trainingsprogramm in seinem Kopf, eine Gitterwelt mit Zeichenregen: laufen, umschauen, springen, klettern, Firewall per Knopf abschalten, tragen, abhaken.
4. Er wacht in der echten Praxis auf. Dort ist keine Zeit vergangen, jetzt geht es an die Liste.

Abschied und Hochfahren überspringt die Leertaste.
Erst dann ist die Aufgabenliste frei. „Systemcheck überspringen“ gibt sie sofort frei, wiederholen geht jederzeit über den ersten Eintrag der Liste.
Wer schon einen Raum geschafft hat, muss den Systemcheck nicht machen. „Spielstand löschen“ setzt auch ihn zurück.

- Texte, Lob, Abschied und die Zeilen beim Hochfahren: `content/texte.json` unter `systemcheck`.
- Trainingsprogramm: `levels/systemcheck.json`, eingetragen als `tutorial` in `levels/index.json`. Ohne diesen Eintrag startet das Spiel direkt mit der Liste.
- Empfang für Abschied und Aufwachen: `levels/empfang.json`, eingetragen als `intro`. Soll der Abschied später ein gerenderter Film werden, ersetzt er in `main.js` die Funktion `sayGoodbye`.
- Reihenfolge der Übungen: `steps` in der Level-Datei. `id` verweist auf den Text, `check` sagt, was verlangt wird: `walk`, `look`, `past` (dazu das Zeichen
  des Hindernisses, an dem er rechts vorbei sein muss), `open`, `deliver`, `finish`. Der Editor lässt `steps` unverändert; im Probespiel laufen die Übungen nicht mit.

## Spielgefühl einstellen

1. Im Spiel **T** drücken, Regler verschieben, weiterspielen. Die Werte bleiben in diesem Browser gespeichert.
2. **Datei speichern** lädt `spielgefuehl.json` herunter.
3. Damit die Werte für alle gelten: Datei nach `content/spielgefuehl.json` legen und alte ersetzen.
   Sobald sich diese Datei ändert, gilt sie wieder statt der im Browser gemerkten Werte.

## Veröffentlichen (GitHub Pages)

1. Alle Dateien ins Repository hochladen, auch `vendor/` und `.nojekyll`.
2. Auf GitHub: Settings, Pages, „Deploy from a branch“, Branch `main`, Ordner `/ (root)`.
3. Nach kurzer Zeit läuft das Spiel unter `https://<name>.github.io/<repository>/`. Alle Pfade sind relativ.

## Spielfigur austauschen

`assets/robot.glb` ist Klepi, vereinfacht aus `klepi.blend` (Skill `klepi-film`) von rund 130.000 auf 20.000 Dreiecke.
Für eine andere Figur aus Blender als glTF Binary (`.glb`) exportieren und `assets/robot.glb` überschreiben. Größe und Mittelpunkt passt
das Spiel selbst an. Schaut die Figur in die falsche Richtung, in `content/spiel.json` den Wert `drehungGrad` ändern
(z. B. 180), `hoehe` ist die Größe in Feldern. Animationen werden am Namen erkannt (`idle`, `walk` oder `run`, `jump`).
Ohne Animationen bewegt das Spiel die Figur selbst; Teile namens `kopf`, `fuehler_L` und `fuehler_R` wippen dabei mit. Draco- oder Meshopt-Kompression im Export bitte ausgeschaltet lassen.

## Texte ändern

- `content/texte.json`: alle Spieltexte. Wörter in geschweiften Klammern wie `{uhr}` stehen lassen. Die Geschichte steht unter `start`; Aufgabe, Hinweis, Startzeit und Abschluss je Raum unter `raeume`.
- `content/lernen.json`: Fachtexte. Einträge mit `[PLATZHALTER` erscheinen im Spiel rot gestrichelt als Entwurf.
- `content/spiel.json`: Uhrzeit am Ende, Tempo der Uhr, Figur.

## Röhrchen und Kappenfarben

Alles steht in `content/roehrchen.json`, je Sorte ein Eintrag. Eine Änderung gilt für Röhrchen, Ständer, Anzeige und Editor zugleich.

| Feld | |
|---|---|
| `name` | erscheint in den Meldungen und im Editor |
| `farbe` | Kappenfarbe als `#rrggbb` |
| `zeichen` | `kreis`, `dreieck`, `quadrat`, `raute` oder `sechseck`, damit es auch ohne Farbensehen geht |
| `wofuer` | kurzer Fachtext, erscheint beim Einsortieren. Solange er mit `[PLATZHALTER` beginnt, zeigt ihn das Spiel nicht. |

Eingetragen sind Rot für EDTA, Grün für Citrat und Braun für Serum. Nutzt eine Praxis andere Röhrchen, hier Farbe und Name ändern.
Neue Sorten bekommen ein eigenes Kürzel, z. B. `"d"`. Die Kürzel stehen in den Level-Dateien, vorhandene also nicht umbenennen.

## Kabel

`content/kabel.json` ist genauso aufgebaut wie die Datei für die Röhrchen und gilt für Kabel, Buchsen, Stromplatten, Anzeige und Editor.
Namen und Farben sind Vorschläge ohne fachliche Bedeutung. Die Texte unter `wofuer` sind noch Platzhalter.

## Formulare

`content/formulare.json` ist ebenso aufgebaut und gilt für Formulare, Ordner, Anzeige und Editor. Der Name steht auf dem Ordnerrücken.
`\u00ad` im Namen erlaubt dort eine Trennung (`"Über\u00adweisung"`). Farben sind Vorschläge, die Texte unter `wofuer` noch Platzhalter.

## Diagnosen und Arztbriefe

`content/diagnosen.json` gilt für Karteischränke, Arztbriefe und Editor. Im Arztzimmer hebt Klepi einen Brief auf, der Text erscheint unten links, und wer ihn gelesen hat, bringt ihn zum Schrank mit der passenden Diagnose. Nach einem falschen Schrank steht ein Tipp im Brief, der Versuch zählt auf dem Abschlusszettel als Fehldiagnose.

| Feld | |
|---|---|
| `name` | steht auf dem Schild, `\u00ad` erlaubt dort eine Trennung |
| `farbe`, `bild` | Farbe des Schranks; `kopf`, `herz`, `knochen`, `blume`, `fuss` oder `thermometer` |
| `briefe` | ein oder mehrere Briefe mit `von` und `text`, bei jedem Start wählt das Spiel einen aus. Höchstens etwa 200 Zeichen, die Diagnose nicht verraten. |
| `tipp` | erscheint nach einer falschen Zuordnung |
| `wofuer` | kurzer Fachtext beim Einsortieren, noch Platzhalter |

Die Briefe sind Entwürfe mit erfundenen Personen und fachlich noch zu prüfen.

## Dienstplan

`content/dienstplan.json` gilt für das Büro des Praxismanagers. Fünf Namensschilder liegen herum, jedes kommt an einen Wochentag der Wandtafel. Mit jedem gefundenen Schild erscheint links dessen Wunsch. Umhängen und Tauschen geht beliebig oft, jedes neue Gemecker zählt auf dem Abschlusszettel. Sind alle fünf zufrieden, steht der Plan.

- `sorten`: genau fünf Personen (`a` bis `e`) mit `name` und `farbe`. Alle sind erfunden.
- `wochen`: ein oder mehrere Rätsel, bei jedem Start wählt das Spiel eins aus. Je Person `wunsch` (der Text) und `regeln` (was das Spiel prüft). Beides muss zusammenpassen.

| Regel | |
|---|---|
| `"nur": ["mo", "mi"]`, `"nicht": ["fr"]` | Tage, an denen es geht oder nicht geht: `mo`, `di`, `mi`, `do`, `fr` |
| `"vor": "e"`, `"nach": "e"` | irgendwann früher oder später in der Woche als diese Person |
| `"direktVor": "e"`, `"direktNach": "e"` | genau am Tag davor oder danach |
| `"nichtNeben": "e"` | nicht am Tag direkt davor oder danach |

Gibt es mehrere Lösungen, gilt jede. Geht eine Woche gar nicht auf, sagt es das Spiel beim Start.

## Waren im Lager

`content/waren.json` ist ebenso aufgebaut und gilt für Kartons, Plätze am Boden, Anzeige und Editor. Namen und Farben sind Vorschläge, die Texte unter `wofuer` noch Platzhalter.

Im Lager wird geschoben statt getragen: Klepi läuft gegen einen Karton, der rückt feldweise weiter. Auf gewischtem Boden rutscht er, bis ihn etwas aufhält.
Am richtigen Platz rastet er ein. Kommt ein Karton nicht mehr an seinen Platz, sagt das Spiel es und zeigt auf den Rückholknopf. Gegner gibt es dort keine.

## Level-Editor

Webserver starten (siehe oben) und <http://localhost:8000/editor.html> öffnen.

1. Links einen Baustein wählen und in den Raum klicken. Die Ebene wechselt dabei von selbst: Boden liegt auf Ebene 1, Möbel und Wände auf 2.
   Für Zeitschriften auf einem Tisch rechts Ebene 3 wählen.
2. Rechts steht, was der Baustein kann: Blickrichtung, Höhe, Lüftungsdauer, welches Fenster ein Knopf öffnet. Gesetzte Bausteine mit **Auswählen** anklicken und ändern.
3. Rechts unten steht laufend, ob der Raum spielbar ist und was noch fehlt.
4. **Probespielen** startet das echte Spiel mit diesem Raum, Esc führt zurück.
5. **Speichern** legt die Datei ab, am besten in `levels/`. Chrome und Edge überschreiben die Datei danach direkt, Firefox und Safari laden sie herunter.

Der Arbeitsstand bleibt im Browser erhalten. Nach dem Neuladen fragt Speichern wieder nach dem Ort.

| Taste | |
|---|---|
| S, X, A | Setzen, Radieren, Auswählen |
| 1 bis 6 | Ebene |
| R | Baustein drehen |
| Umschalt und ziehen | ganze Fläche |
| rechte Maustaste, Entf | radieren, Ausgewähltes löschen |
| V, F | Ansicht wechseln, ganzen Raum zeigen |
| Q und E | schräge Ansicht drehen |
| Leertaste und ziehen, Mausrad | verschieben, zoomen |
| P | Probespielen |
| Strg+Z, Strg+Y, Strg+S | Rückgängig, Wiederholen, Speichern |

## Neues Level anlegen

1. Im Editor bauen und in `levels/` speichern, z. B. als `levels/labor.json`. Von Hand geht es auch: `levels/wartezimmer.json` kopieren und bearbeiten.
2. In `levels/index.json` eintragen. Die Reihenfolge dort ist die Reihenfolge auf der Aufgabenliste. Alle Räume sind frei wählbar.
3. In `content/texte.json` unter `raeume` und in `content/lernen.json` einen Eintrag mit dem Dateinamen ohne `.json` anlegen.

Zum Testen startet `index.html?raum=labor` direkt in einem Raum. `"theme": "labor"` im Level (im Editor: Wandfarbe) färbt die Wände. `"theme": "digital"` zeichnet den Raum als Gitterwelt: Alles Feste wird zu leuchtenden Kästen in den Farben der Farbregel, `gate` wird zur Firewall.

Ein Level besteht aus Ebenen, jede Ebene aus gleich langen Textzeilen. Oben in der Karte ist hinten im Raum.
Ebene 1 ist der Boden, Ebene 2 steht darauf, Ebene 3 darüber. Leerzeichen heißt leer.

Gegenüber dem ursprünglichen Entwurf ist das Format in drei Punkten erweitert:

- **Legende mit Eigenschaften:** statt `"S": "chair"` geht auch `"S": {"type": "chair", "facing": "east"}`. Nur so weiß ein Knopf, welches Fenster er öffnet.
- **Stapeln:** Steht direkt darunter etwas Niedriges, etwa ein Tisch, liegt der obere Baustein darauf und schwebt nicht.
- **Hohe Wände:** Ein Wandfeld reicht über mehrere Ebenen, man zeichnet es nur einmal.

| Baustein | Eigenschaften |
|---|---|
| `floor`, `virusFloor` | |
| `waterFloor` (Wasser) | Berührt Klepi es, gibt es einen Kurzschluss. Läuft im ganzen Raum ab, sobald alle Klos frei sind. |
| `wall` | `height` (sichtbare Höhe, normal 3), `decor`: `clock`, `poster` oder `door` (Praxistür), dazu `facing` |
| `window` | `id` (Pflicht); benachbarte Felder mit gleicher `id` ergeben ein Fenster; getrennte Fenster mit gleicher `id` gehen gemeinsam auf; `facing` wie beim Stuhl |
| `chair` | `facing`: `north`, `east`, `south`, `west`; `back: false` für einen Hocker |
| `table`, `toyBox` | Höhe 0.5 |
| `brick` (Riesenbaustein) | `height`, normal 0.6 |
| `magazines` | `height`, normal 0.35 |
| `aquarium`, `counter` (Tresen) | Höhe 1.25, dazu `facing` |
| `shelf` (Regal), `showcase` (Bausteinvitrine) | `height`, normal 1.25 und 2, dazu `facing` |
| `vending` (Snackautomat) | Höhe 2, dazu `facing` |
| `plant`, `waterDispenser`, `coatRack`, `floorLamp`, `brochures`, `divider` | nicht erklimmbar; Wasserspender, Prospektständer und Raumteiler mit `facing` |
| `transportBox`, `labBench` (Labortisch), `fridge` (Laborkühlschrank) | Höhe 0.5, 1.25 und 2, dazu `facing` |
| `microscope`, `wasteBin` (Abwurfeimer) | nicht erklimmbar, dazu `facing` |
| `tube` (Röhrchen), `rack` (Ständer) | `kind`: Kürzel aus `content/roehrchen.json`; abhaken geht erst, wenn alle Röhrchen stecken |
| `centrifuge` | `turn`: `left` (normal) oder `right`, `radius` (normal 2.5), `seconds` je Runde (11), `height` der Becher (0.75). Zum Umsteigen zwei gegenläufige mit gleicher Rundenzeit aufstellen, Naben 7 Felder auseinander. Im Schwenkbereich nichts Hohes aufstellen, die Becher gehen hindurch. |
| `button` | `id`, `duration` in Sekunden, `action`: `ventilate` (normal, dazu `target` mit dem Fenster) oder `slow` (bremst alle Zentrifugen im Raum) oder `open` (öffnet die Schleusentür in `target` für immer) oder `recall` (holt alle Kartons, die noch nicht am Platz sind, und den Rollhocker an den Anfang zurück). Klepi muss hinaufhüpfen. |
| `gate` (Schleusentür) | `id` (Pflicht), dazu `facing`. Zu hoch zum Drüberspringen, versinkt nach dem Knopfdruck im Boden. Felder mit gleicher `id` öffnen gemeinsam. |
| `powerCell` (Akku), `chargeDock` (Ladestation) | Klepi trägt einen Akku auf einmal zur Ladestation, die Station mit `facing` |
| `colleague` (Team beim Abschied) | nur Kulisse; `order` ist die Reihenfolge beim Sprechen. Geht zur Wand mit `decor: "door"` hinaus. |
| `paperBox` (Papierkarton), `switchCabinet` (Netzwerkschrank), `serverRack` (Serverschrank) | Höhe 0.5, 1.25 und 2, dazu `facing` |
| `battery` (Notstrom-Batterie), `serverTower` (hoher Server), `acUnit` (Klimagerät) | nicht erklimmbar, dazu `facing` |
| `cable` (Kabel), `socket` (Buchse) | `kind`: Kürzel aus `content/kabel.json`; abhaken geht erst, wenn alle Kabel stecken |
| `powerFloor` (Stromplatte) | `kind`: Stecken alle Kabel dieser Sorte, ist die Platte aus. `pulse`: Strom im Takt, so viele Sekunden an und aus; `phase: 0.5` läuft gegengleich. Ohne Angaben ist der Strom immer an. |
| `fax` (Faxgerät) | spuckt alle `seconds` (2.6) ein Blatt in Richtung `facing`; `aim: true` zielt auf Klepi, wenn er näher als `range` (6 Felder) ist. Ein Sprung aufs Dach gibt `duration` Sekunden (10) Papierstau. Ein Treffer lässt ein getragenes Kabel zurückschnurren. |
| `form` (Formular), `binder` (Ordner) | `kind`: Kürzel aus `content/formulare.json`. Klepi trägt bis zu drei Formulare gemischt und heftet im Vorbeigehen alle passenden ab. Ein Faxtreffer schickt das oberste zurück an seinen Platz. Der Ordner ist nicht erklimmbar, dazu `facing`. |
| `letter` (Arztbrief), `diagnosis` (Diagnosenschrank) | `kind`: Kürzel aus `content/diagnosen.json`. Klepi trägt immer einen Brief und liest ihn dabei. Der Schrank ist nicht erklimmbar, dazu `facing`; sein Schild ist zwei Felder breit. Schränke ohne Brief sind falsche Fährten. |
| `shiftCard` (Namensschild) | `kind`: Kürzel der Person aus `content/dienstplan.json`. Alle fünf müssen im Raum sein, jede einmal. Klepi trägt immer eins, ein Faxtreffer schickt es zurück an seinen Platz. |
| `shiftDay` (Dienstplan-Tafel) | `day`: `mo`, `di`, `mi`, `do` oder `fr`, jeder genau einmal, dazu `facing`. Nicht erklimmbar. Ein Feld der Tafel ist drei Felder breit, mit zwei Feldern Abstand ergibt sich eine durchgehende Tafel. |
| `safe` (Tresor), `coffeeMachine` (Kaffeemaschine) | Höhe 0.5; die Kaffeemaschine ist nicht erklimmbar und passt auf Tische, beide mit `facing` |
| `examCouch` (Untersuchungsliege) | Höhe 0.5, dazu `facing`; mehrere Felder hintereinander ergeben eine lange Liege, `head: true` ist das Kopfende |
| `skeleton` (Skelett) | nicht erklimmbar, dazu `facing` |
| `fileCabinet` (Karteischrank) | `height`, normal 1.25, dazu `facing` |
| `monitor` (Bildschirm) | nicht erklimmbar, dazu `facing`; passt auf Tisch und Tresen |
| `crate` (Karton), `stockSpot` (Platz am Boden) | `kind`: Kürzel aus `content/waren.json`. Klepi schiebt den Karton, tragen geht nicht. Höhe 0.6, er taugt auch als Stufe. Mindestens so viele Plätze wie Kartons je Sorte. In die vorderste Reihe nichts Wichtiges legen, die Wand verdeckt sie. |
| `rollStool` (Rollhocker) | Höhe 0.5, lässt sich überallhin schieben und dient als Stufe |
| `slickFloor` (gewischter Boden) | Kartons und Rollhocker rutschen darauf, Klepi nicht |
| `storeShelf` (Lagerregal) | `height`, normal 1.25, dazu `facing` |
| `palletRack` (Schwerlastregal), `wetSign` (Aufsteller Rutschgefahr) | nicht erklimmbar, dazu `facing`; halten rutschende Kartons auf |
| `looseMagazine` (lose Zeitschrift), `magazineShelf` (Lesezirkel-Regal) | Klepi sammelt beliebig viele Zeitschriften im Vorbeigehen ein und legt sie am Regal ab. Ohne Regal ist der Raum nicht spielbar. Das Regal ist nicht erklimmbar, dazu `facing`. |
| `plunger` (Pömpel), `cloggedToilet` (verstopftes Klo) | gleich viele von beiden; Klepi trägt immer einen Pömpel, jeder passt zu jedem Klo. Sind alle Klos frei, läuft das Wasser ab |
| `fish` (Fisch zum Mitreiten) | schwimmt `range` Felder (4) in Richtung `facing`, dann um die Ecken in `corners` und denselben Weg zurück. `"corners": "right 3, left 2"` heißt: rechts abbiegen, 3 Felder, links abbiegen, 2 Felder. Die ganze Strecke dauert `seconds` (4). Rücken auf Höhe 0.45. Im Weg nichts Hohes aufstellen, er schwimmt hindurch. Die kleinen Fische kommen von selbst dazu, wo genug Wasser frei ist. |
| `toilet` (Klo), `bucket` (Putzeimer) | Höhe 0.5, das Klo mit `facing` |
| `paperRolls` (Klopapier), `towelRack` (Handtuchhalter) | `height`, normal 0.6 und 1.25, dazu `facing` |
| `sink` (Waschbecken), `hygieneCabinet` (Hygieneschrank) | Höhe 1.25 und 2, dazu `facing` |
| `stallWall` (Kabinenwand) | nicht erklimmbar, dazu `facing` |
| `robotStart`, `goal` (Aufgabenliste) | je genau einmal; abhaken geht erst, wenn alles im Raum erledigt ist |

### Höhenstufen

Klepi springt 1 Feld hoch. Bis etwa 1,05 kommt er hinauf, 1,1 geht nicht mehr. Deshalb gibt es drei Stufen:

| Stufe | Höhe | erreichbar |
|---|---|---|
| 1 | bis 0,6 | vom Boden |
| 2 | 1,25 | von Stufe 1 |
| 3 | 2 | von Stufe 2 |

In der Ansicht von oben zeigen zwei oder drei Punkte Stufe 2 und 3, ein Kreuz heißt „nicht erklimmbar“. Fehlt eine Stufe davor, sagt es der Editor.
Er rechnet dabei nur mit Höhe und Abstand, das letzte Wort hat das Probespiel. Wer die Sprunghöhe im Einstellfeld ändert, verschiebt auch die Stufen.

Faustregeln: Hinauf auf die nächste Stufe höchstens 1 Feld Lücke lassen. Auf gleicher Höhe gehen 2 Felder mit voll gedrücktem Sprung. Fehler im Level zeigt das Spiel beim Start mit Ebene, Zeile und Spalte an.

## Aufbau

| Datei in `src/` | Aufgabe |
|---|---|
| `main.js` | verbindet alles |
| `boot.js` | fängt Startfehler ab, holt bei veralteten Dateien alles frisch |
| `loop.js` | Spielschleife |
| `simulation.js` | ein Raum ohne Grafik: Physik, Spieler, Gegner, Aufgaben |
| `physics.js`, `player.js` | Kollisionen; Laufen und Springen |
| `level-loader.js`, `block-types.js` | Level prüfen; Katalog der Bausteine |
| `enemies.js`, `tasks.js` | Virenboden, Wasser, Stromplatten und Faxgeräte; Knöpfe, alles zum Einsammeln und Abgeben, Aufgabenliste |
| `tutorial.js` | Übungen des Systemchecks |
| `roster.js` | Personen und Wünsche des Dienstplans, prüft den Plan |
| `crates.js` | Kartons und Rollhocker schieben, rutschen, zurückholen |
| `machines.js`, `tube-kinds.js`, `cable-kinds.js`, `form-kinds.js`, `diagnosis-kinds.js`, `crate-kinds.js` | Zentrifugen und Fische; Sorten der Röhrchen, Kabel, Formulare, Diagnosen und Waren |
| `input.js`, `camera.js` | Eingabe; Kamera |
| `ui.js`, `style.css` | Oberfläche |
| `digital-view.js` | Gitterwelt und Zeichenregen im Trainingsprogramm |
| `level-view.js`, `furniture.js`, `lab-view.js`, `server-view.js`, `bath-view.js`, `front-view.js`, `desk-view.js`, `office-view.js`, `roster-view.js`, `store-view.js`, `enemies-view.js`, `robot-view.js`, `robot-placeholder.js`, `shapes.js` | Darstellung |
| `storage.js` | Spielstand im Browser |
| `editor/main.js`, `editor/editor.css` | Level-Editor: Bedienung und Oberfläche |
| `editor/document.js` | Level bearbeiten und als Text schreiben |
| `editor/scene.js`, `editor/catalog.js`, `editor/files.js` | Zeichenfläche; Bausteinleiste; Laden und Speichern |

Einen neuen Baustein braucht es an zwei Stellen: Größe in `block-types.js`, Aussehen in `furniture.js`. Im Editor erscheint er dann von selbst, Name und Gruppe stehen in `editor/catalog.js`.
