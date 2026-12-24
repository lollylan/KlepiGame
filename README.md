# Roboter rettet das Quartal (Arbeitstitel)

Kleines 3D-Hüpfspiel im Browser. Stand: Etappe 1, das Wartezimmer.
Reine statische Seite ohne Server, ohne Build-Schritt, ohne Tracking und Cookies. Der Spielstand bleibt im Browser.

## Lokal starten

Ein Doppelklick auf `index.html` reicht nicht, Browser blockieren das. Im Projektordner einen kleinen Webserver starten:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Dann <http://localhost:8000> öffnen. Beenden mit Strg+C.

## Steuerung

| | Tastatur | Gamepad |
|---|---|---|
| Laufen | WASD oder Pfeiltasten | linker Stick, Steuerkreuz |
| Springen (halten: höher) | Leertaste | unterste Taste (A, Kreuz) |
| Kamera drehen | Q und E, Maus ziehen | rechter Stick |
| Kamera zurücksetzen | C | rechten Stick drücken |
| Einstellfeld | T | |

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

- `content/texte.json`: alle Spieltexte. Wörter in geschweiften Klammern wie `{uhr}` stehen lassen.
- `content/lernen.json`: Fachtexte. Einträge mit `[PLATZHALTER` erscheinen im Spiel rot gestrichelt als Entwurf.
- `content/spiel.json`: Uhrzeit, Tempo der Uhr, Anzahl der Teile, Figur.

## Neues Level anlegen

1. `levels/wartezimmer.json` kopieren, z. B. als `levels/labor.json`, und bearbeiten.
2. In `levels/index.json` eintragen. Etappe 1 startet immer den **ersten** Eintrag; der Wechsel zwischen Räumen kommt mit dem zweiten Raum.

Ein Level besteht aus Ebenen, jede Ebene aus gleich langen Textzeilen. Oben in der Karte ist hinten im Raum.
Ebene 1 ist der Boden, Ebene 2 steht darauf, Ebene 3 darüber. Leerzeichen heißt leer.

Gegenüber dem ursprünglichen Entwurf ist das Format in drei Punkten erweitert:

- **Legende mit Eigenschaften:** statt `"S": "chair"` geht auch `"S": {"type": "chair", "facing": "east"}`. Nur so weiß ein Knopf, welches Fenster er öffnet.
- **Stapeln:** Steht direkt darunter etwas Niedriges, etwa ein Tisch, liegt der obere Baustein darauf und schwebt nicht.
- **Hohe Wände:** Ein Wandfeld reicht über mehrere Ebenen, man zeichnet es nur einmal.

| Baustein | Eigenschaften |
|---|---|
| `floor`, `virusFloor` | |
| `wall` | `height` (sichtbare Höhe, normal 3), `decor`: `clock` oder `poster` |
| `window` | `id` (Pflicht); benachbarte Felder mit gleicher `id` ergeben ein Fenster |
| `chair` | `facing`: `north`, `east`, `south`, `west`; `back: false` für einen Hocker |
| `table`, `plant` | |
| `magazines` | `height`, normal 0.35 |
| `button` | `id`, `target` (Fenster), `duration` in Sekunden |
| `robotStart`, `goal` | je genau einmal |

Faustregeln: Lücken von 1 Feld sind leicht, 2 Felder brauchen einen voll gedrückten Sprung. Fehler im Level zeigt das Spiel beim Start mit Ebene, Zeile und Spalte an.

## Aufbau

| Datei in `src/` | Aufgabe |
|---|---|
| `main.js` | verbindet alles |
| `loop.js` | Spielschleife |
| `simulation.js` | ein Raum ohne Grafik: Physik, Spieler, Gegner, Aufgaben |
| `physics.js`, `player.js` | Kollisionen; Laufen und Springen |
| `level-loader.js`, `block-types.js` | Level prüfen; Katalog der Bausteine |
| `enemies.js`, `tasks.js` | Gegner; Knöpfe und Ziel |
| `input.js`, `camera.js` | Eingabe; Kamera |
| `ui.js`, `style.css` | Oberfläche |
| `level-view.js`, `enemies-view.js`, `robot-view.js`, `robot-placeholder.js`, `shapes.js` | Darstellung |
| `storage.js` | Spielstand im Browser |

Einen neuen Baustein braucht es an zwei Stellen: Größe in `block-types.js`, Aussehen in `level-view.js`.
