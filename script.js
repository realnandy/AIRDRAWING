class SpiderSenseApp {
    constructor() {
        this.video = document.getElementById('webcam');
        this.handCanvas = document.getElementById('hand-canvas');
        this.drawCanvas = document.getElementById('draw-canvas');
        this.webEffectCanvas = document.getElementById('web-effect-canvas');
        this.handCtx = this.handCanvas.getContext('2d');
        this.drawCtx = this.drawCanvas.getContext('2d');
        this.webEffectCtx = this.webEffectCanvas.getContext('2d');
        
        this.currentMode = 'handwriting';
        this.handDetected = false;
        this.isDrawing = false;
        this.lastGesture = 'none';
        this.lastGestureTime = 0;
        this.lastShootTime = 0;
        this.palmOpenStart = null;
        
        this.drawPoints = [];
        this.smoothedPoints = [];
        
        this.settings = {
            brushColor: '#e81f2e',
            brushSize: 5,
            smoothing: 5,
            webColor: '#ffffff',
            webThickness: 3,
            cooldown: 1000,
            soundEnabled: true,
            particlesEnabled: true
        };
        
        this.audioContext = null;
        this.webLines = [];
        this.particles = [];
        this.fps = 0;
        this.frameCount = 0;
        this.lastFpsUpdate = performance.now();
        
        this.init();
    }
    
    async init() {
        this.setupCanvas();
        this.setupMediaPipe();
        this.setupEventListeners();
        this.setupThreeJS();
        
        await new Promise(resolve => setTimeout(resolve, 2500));
        document.getElementById('loading-screen').classList.add('hidden');
        
        this.animate();
    }
    
    setupCanvas() {
        const resize = () => {
            const container = this.video.parentElement;
            this.video.width = container.clientWidth;
            this.video.height = container.clientHeight;
            
            [this.handCanvas, this.drawCanvas, this.webEffectCanvas].forEach(canvas => {
                canvas.width = container.clientWidth;
                canvas.height = container.clientHeight;
            });
        };
        
        resize();
        window.addEventListener('resize', resize);
    }
    
    async setupMediaPipe() {
        this.hands = new Hands({
            locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${file}`
        });
        
        this.hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.7,
            minTrackingConfidence: 0.5
        });
        
        this.hands.onResults((results) => this.onResults(results));
        
        this.camera = new Camera(this.video, {
            onFrame: async () => {
                await this.hands.send({ image: this.video });
            },
            width: 1280,
            height: 720
        });
        
        await this.camera.start();
    }
    
    onResults(results) {
        this.handCtx.clearRect(0, 0, this.handCanvas.width, this.handCanvas.height);
        
        if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
            this.handDetected = true;
            document.getElementById('hand-status').textContent = 'Detected';
            document.getElementById('hand-status').classList.add('detected');
            
            for (const landmarks of results.multiHandLandmarks) {
                this.drawHandLandmarks(landmarks);
                this.processGestures(landmarks);
            }
        } else {
            this.handDetected = false;
            this.isDrawing = false;
            document.getElementById('hand-status').textContent = 'Searching...';
            document.getElementById('hand-status').classList.remove('detected');
            document.getElementById('gesture-status').textContent = 'None';
        }
    }
    
    drawHandLandmarks(landmarks) {
        const w = this.handCanvas.width;
        const h = this.handCanvas.height;
        
        this.handCtx.strokeStyle = '#00d4ff';
        this.handCtx.lineWidth = 2;
        this.handCtx.fillStyle = '#00ff88';
        
        const connections = [
            [0, 1], [1, 2], [2, 3], [3, 4],
            [0, 5], [5, 6], [6, 7], [7, 8],
            [5, 9], [9, 10], [10, 11], [11, 12],
            [9, 13], [13, 14], [14, 15], [15, 16],
            [13, 17], [17, 18], [18, 19], [19, 20],
            [0, 17]
        ];
        
        this.handCtx.beginPath();
        for (const [i, j] of connections) {
            const start = landmarks[i];
            const end = landmarks[j];
            this.handCtx.moveTo(w - start.x * w, start.y * h);
            this.handCtx.lineTo(w - end.x * w, end.y * h);
        }
        this.handCtx.stroke();
        
        for (const landmark of landmarks) {
            this.handCtx.beginPath();
            this.handCtx.arc(w - landmark.x * w, landmark.y * h, 4, 0, 2 * Math.PI);
            this.handCtx.fill();
        }
        
        const fingertipIndices = [4, 8, 12, 16, 20];
        this.handCtx.fillStyle = '#e81f2e';
        for (const idx of fingertipIndices) {
            const lm = landmarks[idx];
            this.handCtx.beginPath();
            this.handCtx.arc(w - lm.x * w, lm.y * h, 6, 0, 2 * Math.PI);
            this.handCtx.fill();
        }
    }
    
    processGestures(landmarks) {
        const fingerStates = this.getFingerStates(landmarks);
        
        const indexExtended = fingerStates[1];
        const middleExtended = fingerStates[2];
        const ringExtended = fingerStates[3];
        const pinkyExtended = fingerStates[4];
        const thumbExtended = fingerStates[0];
        
        const indexTip = landmarks[8];
        const pinkyTip = landmarks[20];
        const indexX = this.video.width - indexTip.x * this.video.width;
        const indexY = indexTip.y * this.video.height;
        
        if (this.currentMode === 'handwriting') {
            if (indexExtended && !middleExtended && !ringExtended && !pinkyExtended) {
                this.startDrawing(indexX, indexY);
                this.updateGestureUI('writing');
            } else if (!indexExtended || middleExtended || ringExtended || pinkyExtended) {
                this.stopDrawing();
            }
            
            if (this.isPalmOpen(fingerStates)) {
                if (!this.palmOpenStart) {
                    this.palmOpenStart = Date.now();
                } else if (Date.now() - this.palmOpenStart > 2000) {
                    this.clearCanvas();
                    this.palmOpenStart = null;
                }
                this.updateGestureUI('clear');
            } else {
                this.palmOpenStart = null;
            }
        }
        
        if (this.currentMode === 'spiderman') {
            const isSpiderGesture = indexExtended && pinkyExtended && 
                                    !middleExtended && !ringExtended;
            
            if (isSpiderGesture) {
                const now = Date.now();
                if (now - this.lastShootTime > this.settings.cooldown) {
                    this.shootWeb(indexX, indexY);
                    this.lastShootTime = now;
                }
                this.updateGestureUI('spider');
            }
            
            if (indexExtended && !pinkyExtended) {
                this.updateGestureUI('aiming');
            }
        }
    }
    
    getFingerStates(landmarks) {
        const thumbTip = landmarks[4];
        const thumbIp = landmarks[3];
        const thumbExtended = thumbTip.x < thumbIp.x - 0.02;
        
        const fingerTips = [8, 12, 16, 20];
        const fingerPips = [6, 10, 14, 18];
        const fingerStates = [thumbExtended];
        
        for (let i = 0; i < 4; i++) {
            const tip = landmarks[fingerTips[i]];
            const pip = landmarks[fingerPips[i]];
            const extended = tip.y < pip.y - 0.02;
            fingerStates.push(extended);
        }
        
        return fingerStates;
    }
    
    isPalmOpen(fingerStates) {
        return fingerStates.every(state => state === true || state === fingerStates[0]);
    }
    
    startDrawing(x, y) {
        this.isDrawing = true;
        this.drawPoints.push({ x, y, timestamp: Date.now() });
    }
    
    stopDrawing() {
        this.isDrawing = false;
    }
    
    clearCanvas() {
        this.drawCtx.clearRect(0, 0, this.drawCanvas.width, this.drawCanvas.height);
        this.drawPoints = [];
        this.smoothedPoints = [];
        this.showToast('Canvas cleared!');
    }
    
    shootWeb(x, y) {
        const centerX = this.drawCanvas.width / 2;
        const centerY = this.drawCanvas.height / 2;
        
        this.webLines.push({
            startX: centerX,
            startY: centerY,
            endX: x,
            endY: y,
            progress: 0,
            speed: 0.15
        });
        
        if (this.settings.particlesEnabled) {
            for (let i = 0; i < 20; i++) {
                this.particles.push({
                    x: x,
                    y: y,
                    vx: (Math.random() - 0.5) * 15,
                    vy: (Math.random() - 0.5) * 15,
                    life: 1,
                    size: Math.random() * 5 + 2
                });
            }
        }
        
        if (this.settings.soundEnabled) {
            this.playWebSound();
        }
        
        this.triggerWebEffect(x, y);
        this.showToast('WEB SHOOT!');
    }
    
    playWebSound() {
        if (!this.audioContext) {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.setValueAtTime(800, this.audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(200, this.audioContext.currentTime + 0.3);
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + 0.3);
        
        oscillator.start();
        oscillator.stop(this.audioContext.currentTime + 0.3);
    }
    
    triggerWebEffect(x, y) {
        const effect = document.getElementById('web-shoot-effect');
        effect.style.left = `${x}px`;
        effect.style.top = `${y}px`;
        effect.classList.add('active');
        
        setTimeout(() => {
            effect.classList.remove('active');
        }, 500);
    }
    
    updateGestureUI(gesture) {
        const writingGesture = document.getElementById('writing-gesture');
        const spiderGesture = document.getElementById('spider-gesture');
        const clearGesture = document.getElementById('clear-gesture');
        
        [writingGesture, spiderGesture, clearGesture].forEach(el => el.classList.remove('active'));
        
        if (gesture === 'writing') {
            writingGesture.classList.add('active');
            document.getElementById('gesture-status').textContent = 'Drawing';
        } else if (gesture === 'spider') {
            spiderGesture.classList.add('active');
            document.getElementById('gesture-status').textContent = 'Spider Sign!';
        } else if (gesture === 'clear') {
            clearGesture.classList.add('active');
            document.getElementById('gesture-status').textContent = 'Clear';
        } else if (gesture === 'aiming') {
            document.getElementById('gesture-status').textContent = 'Aiming...';
        }
    }
    
    setupThreeJS() {
        const container = document.getElementById('three-container');
        
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
        this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        
        this.renderer.setSize(container.clientWidth, container.clientHeight);
        container.appendChild(this.renderer.domElement);
        
        this.camera.position.z = 50;
        
        this.webLines3D = [];
        
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
        this.scene.add(ambientLight);
    }
    
    updateWebEffects() {
        this.webEffectCtx.clearRect(0, 0, this.webEffectCanvas.width, this.webEffectCanvas.height);
        
        this.webLines = this.webLines.filter(line => {
            line.progress += line.speed;
            
            if (line.progress < 1) {
                const currentX = line.startX + (line.endX - line.startX) * line.progress;
                const currentY = line.startY + (line.endY - line.startY) * line.progress;
                
                const gradient = this.webEffectCtx.createLinearGradient(line.startX, line.startY, line.endX, line.endY);
                gradient.addColorStop(0, 'rgba(255, 255, 255, 0.8)');
                gradient.addColorStop(1, 'rgba(232, 31, 46, 0.8)');
                
                this.webEffectCtx.strokeStyle = gradient;
                this.webEffectCtx.lineWidth = this.settings.webThickness;
                this.webEffectCtx.lineCap = 'round';
                this.webEffectCtx.shadowColor = '#e81f2e';
                this.webEffectCtx.shadowBlur = 20;
                
                this.webEffectCtx.beginPath();
                this.webEffectCtx.moveTo(line.startX, line.startY);
                this.webEffectCtx.lineTo(currentX, currentY);
                this.webEffectCtx.stroke();
                
                return true;
            } else {
                this.webEffectCtx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
                this.webEffectCtx.lineWidth = this.settings.webThickness / 2;
                this.webEffectCtx.beginPath();
                this.webEffectCtx.moveTo(line.startX, line.startY);
                this.webEffectCtx.lineTo(line.endX, line.endY);
                this.webEffectCtx.stroke();
                
                return line.progress < 2;
            }
        });
        
        this.particles = this.particles.filter(p => {
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.5;
            p.life -= 0.02;
            
            if (p.life > 0) {
                this.webEffectCtx.beginPath();
                this.webEffectCtx.arc(p.x, p.y, p.size * p.life, 0, 2 * Math.PI);
                this.webEffectCtx.fillStyle = `rgba(232, 31, 46, ${p.life})`;
                this.webEffectCtx.fill();
                
                return true;
            }
            return false;
        });
    }
    
    renderDrawing() {
        if (this.drawPoints.length < 2) return;
        
        const smoothingFactor = this.settings.smoothing / 10;
        
        if (this.isDrawing) {
            const lastPoint = this.drawPoints[this.drawPoints.length - 1];
            this.smoothedPoints.push({
                x: lastPoint.x,
                y: lastPoint.y
            });
        }
        
        if (this.smoothedPoints.length > 2) {
            const smoothed = this.smoothPoints(this.smoothedPoints, smoothingFactor);
            
            this.drawCtx.strokeStyle = this.settings.brushColor;
            this.drawCtx.lineWidth = this.settings.brushSize;
            this.drawCtx.lineCap = 'round';
            this.drawCtx.lineJoin = 'round';
            this.drawCtx.shadowColor = this.settings.brushColor;
            this.drawCtx.shadowBlur = 10;
            
            this.drawCtx.beginPath();
            this.drawCtx.moveTo(smoothed[0].x, smoothed[0].y);
            
            for (let i = 1; i < smoothed.length - 1; i++) {
                const xc = (smoothed[i].x + smoothed[i + 1].x) / 2;
                const yc = (smoothed[i].y + smoothed[i + 1].y) / 2;
                this.drawCtx.quadraticCurveTo(smoothed[i].x, smoothed[i].y, xc, yc);
            }
            
            this.drawCtx.stroke();
        }
        
        if (this.smoothedPoints.length > 50) {
            const toRemove = this.smoothedPoints.length - 50;
            this.smoothedPoints.splice(0, toRemove);
        }
    }
    
    smoothPoints(points, factor) {
        if (points.length < 3) return points;
        
        const smoothed = [points[0]];
        
        for (let i = 1; i < points.length - 1; i++) {
            const prev = points[i - 1];
            const curr = points[i];
            const next = points[i + 1];
            
            smoothed.push({
                x: curr.x * factor + (prev.x + next.x) / 2 * (1 - factor),
                y: curr.y * factor + (prev.y + next.y) / 2 * (1 - factor)
            });
        }
        
        smoothed.push(points[points.length - 1]);
        return smoothed;
    }
    
    setupEventListeners() {
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                this.currentMode = btn.dataset.mode;
                
                const writingSettings = document.getElementById('writing-settings');
                const spiderSettings = document.getElementById('spider-settings');
                
                if (this.currentMode === 'handwriting') {
                    writingSettings.classList.remove('hidden');
                    spiderSettings.classList.add('hidden');
                } else {
                    writingSettings.classList.add('hidden');
                    spiderSettings.classList.remove('hidden');
                }
            });
        });
        
        document.getElementById('brush-color').addEventListener('input', (e) => {
            this.settings.brushColor = e.target.value;
        });
        
        document.querySelectorAll('.color-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                this.settings.brushColor = btn.dataset.color;
                document.getElementById('brush-color').value = btn.dataset.color;
                
                document.querySelectorAll('.color-preset').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });
        
        document.getElementById('brush-size').addEventListener('input', (e) => {
            this.settings.brushSize = parseInt(e.target.value);
            document.getElementById('brush-size-value').textContent = `${e.target.value}px`;
        });
        
        document.getElementById('smoothing').addEventListener('input', (e) => {
            this.settings.smoothing = parseInt(e.target.value);
            document.getElementById('smoothing-value').textContent = e.target.value;
        });
        
        document.getElementById('clear-canvas').addEventListener('click', () => this.clearCanvas());
        
        document.getElementById('save-drawing').addEventListener('click', () => {
            const link = document.createElement('a');
            link.download = `spider-sense-drawing-${Date.now()}.png`;
            link.href = this.drawCanvas.toDataURL();
            link.click();
            this.showToast('Drawing saved!');
        });
        
        document.getElementById('web-color').addEventListener('input', (e) => {
            this.settings.webColor = e.target.value;
        });
        
        document.getElementById('web-thickness').addEventListener('input', (e) => {
            this.settings.webThickness = parseInt(e.target.value);
        });
        
        document.getElementById('web-cooldown').addEventListener('input', (e) => {
            this.settings.cooldown = parseInt(e.target.value);
            document.getElementById('cooldown-value').textContent = `${e.target.value}ms`;
        });
        
        document.getElementById('sound-toggle').addEventListener('change', (e) => {
            this.settings.soundEnabled = e.target.checked;
        });
        
        document.getElementById('particles-toggle').addEventListener('change', (e) => {
            this.settings.particlesEnabled = e.target.checked;
        });
        
        document.getElementById('reset-particles').addEventListener('click', () => {
            this.webLines = [];
            this.particles = [];
            this.webEffectCtx.clearRect(0, 0, this.webEffectCanvas.width, this.webEffectCanvas.height);
            this.showToast('Effects reset!');
        });
    }
    
    showToast(message) {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div');
        toast.className = 'toast';
        toast.textContent = message;
        container.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 2000);
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        this.renderDrawing();
        this.updateWebEffects();
        
        this.frameCount++;
        const now = performance.now();
        if (now - this.lastFpsUpdate >= 1000) {
            this.fps = this.frameCount;
            this.frameCount = 0;
            this.lastFpsUpdate = now;
            document.getElementById('fps-display').textContent = this.fps;
        }
        
        if (this.renderer && this.webLines3D.length > 0) {
            this.renderer.render(this.scene, this.camera);
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new SpiderSenseApp();
});
