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
Fremde Modelle oder Töne sind bisher nicht enthalten. Neue Assets bitte hier eintragen, bevorzugt CC0.
