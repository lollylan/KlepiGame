# Quellen und Lizenzen

| Was | Version | Lizenz | Quelle | Ort |
|---|---|---|---|---|
| Three.js mit GLTFLoader, RoundedBoxGeometry, BufferGeometryUtils, SkeletonUtils | 0.188.0 | MIT | https://threejs.org | `vendor/three/` |
| Rapier (`@dimforge/rapier3d-compat`) | 0.21.0 | Apache-2.0 | https://rapier.rs | `vendor/rapier/` |
| Schrift Baloo 2 | Fontsource | OFL-1.1 | https://fontsource.org/fonts/baloo-2 | `assets/fonts/` |
| Schrift Patrick Hand | Fontsource | OFL-1.1 | https://fontsource.org/fonts/patrick-hand | `assets/fonts/` |

Änderung an fremden Dateien: Aus `vendor/rapier/rapier.mjs` wurde nur die letzte Kommentarzeile (Verweis auf eine
nicht mitgelieferte Source-Map) entfernt, sonst meldet die Browserkonsole eine fehlende Datei.

Die Spielfigur Klepi (`assets/robot.glb`) stammt aus dem selbst gebauten Blender-Modell `klepi.blend` von Florian Rasche.
Möbel, Viren, Raum, Symbole und der Ersatz-Roboter sind für dieses Projekt im Code gebaut.

Auf dem eigenen Rechner erzeugt, ohne fremde Aufnahmen und ohne Online-Dienst:

- Filme (`assets/filme/`): MiniMax H3 (Bewegtbild, MiniMax H3 Community License) aus Startbildern von Qwen-Image 2.1, beides über ComfyUI auf dem eigenen Rechner; Klepi nach Bildern seines Blender-Modells.
- Musik (`assets/musik/`): Modell [ACE Music](https://acemusic.ai) V1 Flash (ACE Music v1 Flash Community License) über ComfyUI, danach zu Schleifen geschnitten.
- Klepis Stimme (Filme und `assets/ton/ruf_*`): Qwen3-TTS (Apache-2.0) mit Klepis fester, künstlich erzeugter Stimme.
- Geräusche (`assets/ton/`): mit einem eigenen Python-Skript berechnet.

Fremde Modelle oder Tonaufnahmen sind bisher nicht enthalten. Neue Assets bitte hier eintragen, bevorzugt CC0.
