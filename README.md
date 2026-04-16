# Spider-Man Gesture Control System

Interactive hand gesture tracking application with Air Writing and Spider-Man Web Shooting modes.

## Features

### Air Handwriting Mode
- Draw in the air with your index finger
- Smooth bezier curve rendering
- Customizable brush color and size
- Clear canvas gesture (hold open palm for 2 seconds)
- Save drawings as PNG

### Spider-Man Web Shooting Mode
- Spider gesture detection (index + pinky up, middle + ring down)
- Web line shooting animation from center to fingertip
- Particle explosion effects on impact
- Sound effects (toggleable)
- Cooldown system to prevent spamming

## Tech Stack
- **MediaPipe Hands** - Hand landmark detection
- **Three.js** - 3D visual effects
- **WebRTC** - Webcam integration
- **Canvas API** - Drawing and effects

## How to Run

### Option 1: Direct Browser (Recommended)
1. Install a local server extension like "Live Server" for VS Code
2. Open the project folder in VS Code
3. Right-click `index.html` and select "Open with Live Server"

### Option 2: Python Simple Server
```bash
cd path/to/project
python -m http.server 8000
```
Then open `http://localhost:8000` in Chrome

### Option 3: Node.js Server
```bash
npx serve .
```

## Browser Requirements
- Chrome 80+ (recommended)
- Firefox 75+
- Edge 80+
- Webcam access required
- HTTPS recommended (some browsers require it for camera access)

## Gesture Guide

| Gesture | Mode | Action |
|---------|------|--------|
| Index finger up | Writing | Start drawing |
| Index + Pinky up | Spider | Shoot web |
| Open palm (2s) | Writing | Clear canvas |

## Controls

- **Mode Toggle**: Switch between Writing and Spider Mode
- **Brush Settings**: Color, size, smoothing (Writing mode)
- **Web Settings**: Color, thickness, cooldown, sound (Spider mode)
- **Save Drawing**: Export as PNG (Writing mode)

## Troubleshooting

**Camera not working?**
- Allow camera permissions in browser
- Make sure no other app is using the camera
- Try refreshing the page

**Hand not detected?**
- Ensure good lighting
- Keep hand visible in camera frame
- Move hand closer/further from camera

**Lag or low FPS?**
- Close other browser tabs
- Reduce brush size
- Disable particle effects in Spider mode
