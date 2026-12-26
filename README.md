# BioVoyager 3D

Interactive 3D human anatomy study game built with **Three.js**, **TypeScript**, and **Vite**. Pilot a microscopic medical spaceship through the mouth to explore 9 interconnected internal organs, study vital facts and anatomy parts, take quizzes, and cure 27 damaged/infected tissues.

## Features

- **Seamless Entry & 9 Organs**: Oral Cavity, Pharynx & Esophagus, Lungs & Alveoli, Heart, Brain, Stomach, Liver & Gallbladder, Kidneys, and Intestines & Villi
- **Interactive Healing Gameplay**: Scan and cure damaged tissues using 3 specialized tools (`[1]` Nano-Laser, `[2]` Bio-Antibiotic Serum, `[3]` Tissue Repair Pulse)
- **X-Ray Body Map & Autopilot**: Click any organ on the body map or press `F` to autopilot straight to the nearest damaged tissue
- **Study Info Drawer & Quizzes**: Press `I` for organ overviews, vital facts, anatomical glossary, and interactive multiple-choice quizzes
- **Procedural Bio-Audio**: Soft heartbeat, thruster hum, tool-specific beam audio, and cure chimes (`M` to mute)
- **WebGL Fallback**: Gracefully falls back to interactive Study Mode if WebGL is unavailable

## Controls

| Key | Action |
| --- | --- |
| `WASD` / `Arrow Keys` | Fly forward/back, strafe, or turn |
| `Q` / `E` | Move down / up |
| `Shift` | Turbo boost |
| `Drag Mouse` | Look & steer |
| `Space` / Hold Click | Fire healing beam |
| `1` / `2` / `3` (or Scroll) | Switch medical tool |
| `F` | Autopilot to nearest damaged tissue |
| `V` | Toggle Chase / Cockpit camera |
| `I` | Toggle Study Info & Quiz drawer |
| `M` | Toggle audio |

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (default `http://127.0.0.1:5173/`) in a WebGL-enabled browser.

To create a production build:

```bash
npm run build
npm run preview
```
