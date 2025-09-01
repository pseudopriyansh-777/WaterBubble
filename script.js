// --- LIVE IMAGE ASSET LOADER ---
// This uses a service to pull live, royalty-free images. No downloads needed.
const assets = {
    shipwreck: new Image(),
    seaweedFg: new Image(),
    seaweedBg: new Image(),
    caustics: new Image(),
    background: new Image()
};

// Set crossOrigin to anonymous to allow loading from another domain
Object.values(assets).forEach(img => img.crossOrigin = "Anonymous");

const assetSources = {
    background: 'https://source.unsplash.com/random/1920x1080/?ocean,deep',
    shipwreck: 'https://i.imgur.com/gY8w5b8.png', // Using a reliable, specific link for this key asset
    seaweedFg: 'https://i.imgur.com/pGz5x22.png',
    seaweedBg: 'https://i.imgur.com/dIMy2jw.png',
    caustics: 'https://i.imgur.com/hO1vT8M.png'
};

let assetsLoaded = 0;
let totalAssets = Object.keys(assets).length;

function assetLoaded() {
    assetsLoaded++;
    if (assetsLoaded === totalAssets) {
        document.getElementById('loader').style.display = 'none';
        document.getElementById('startMenu').style.display = 'flex';
    }
}

Object.keys(assets).forEach(key => {
    assets[key].onload = assetLoaded;
    assets[key].src = assetSources[key];
});


// --- GAME SETUP ---
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let gameState = { score: 0, gameMode: 'peaceful', isRunning: false, huntTarget: '' };
let gameObjects = [], backgroundCreatures = [], particles = [], collectedStickers = [];
let gameInterval, animationFrameId;

const allStickers = ['Starfish ⭐', 'Seahorse 🐠', 'Crab 🦀', 'Jellyfish 🐙', 'Turtle 🐢'];
const neonColors = {
    cyan: 'rgba(0, 255, 255, 0.7)', pink: 'rgba(255, 0, 255, 0.7)',
    yellow: 'rgba(255, 255, 0, 0.7)', orange: 'rgba(255, 128, 0, 0.7)'
};
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const funnyFaces = ['😀', '😂', '😎', '🤩', '🥳', '🤓'];
const colorNames = Object.keys(neonColors);

// --- PARTICLE SYSTEM ---
class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y; this.color = color; this.size = Math.random() * 3 + 1;
        this.life = 1; this.vx = (Math.random() - 0.5) * 4; this.vy = (Math.random() - 0.5) * 4;
        this.gravity = 0.1;
    }
    update() { this.x += this.vx; this.y += this.vy; this.vy += this.gravity; this.life -= 0.02; return this.life <= 0; }
    draw() {
        ctx.save(); ctx.globalAlpha = this.life; ctx.fillStyle = this.color;
        ctx.shadowColor = this.color; ctx.shadowBlur = 5;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
}
function createPopEffect(x, y, color, count = 20) {
    for (let i = 0; i < count; i++) particles.push(new Particle(x, y, color));
}

// --- GAME OBJECTS (Bubbles) ---
class Bubble {
    constructor(x, y, radius, color, speed, content = null) {
        this.x = x; this.y = y; this.radius = radius; this.color = color;
        this.speed = speed; this.content = content;
        this.wiggle = Math.random() * Math.PI * 2;
        this.glowColor = color.replace('rgba', 'rgb').replace(/, ?0.7\)/, ')');
    }
    update() { this.y -= this.speed; this.x += Math.sin(this.wiggle + this.y / 30) * 0.5; this.draw(); return this.y + this.radius < 0; }
    draw() {
        ctx.save(); ctx.shadowColor = this.glowColor; ctx.shadowBlur = 20;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color; ctx.fill();
        const gradient = ctx.createRadialGradient(this.x - this.radius * 0.3, this.y - this.radius * 0.3, this.radius * 0.1, this.x, this.y, this.radius);
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)'); gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = gradient; ctx.fill(); ctx.restore();
        if (this.content) { ctx.fillStyle = 'white'; ctx.font = `bold ${this.radius * 0.8}px Poppins`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(this.content, this.x, this.y); }
    }
    onPop() { /*popSound.play();*/ gameState.score += 10; createPopEffect(this.x, this.y, this.glowColor); }
}
class GiantBubble extends Bubble { constructor(x, y, r, c, s) { super(x, y, r, c, s, '3'); this.hits = 3; } onPop() { this.hits--; this.radius *= 0.8; this.content = this.hits.toString(); createPopEffect(this.x, this.y, this.glowColor, 5); if (this.hits <= 0) { /*specialSound.play();*/ gameState.score += 30; createPopEffect(this.x, this.y, this.glowColor, 30); return true; } /*popSound.play();*/ return false; } }
class RainbowBubble extends Bubble { constructor(x, y, r, s) { super(x, y, r, 'white', s, '🌈'); } draw() { const gradient = ctx.createLinearGradient(this.x-this.radius, this.y, this.x+this.radius, this.y); gradient.addColorStop(0, '#FF00FF'); gradient.addColorStop(0.2, '#00FFFF'); gradient.addColorStop(0.4, '#00FF00'); gradient.addColorStop(0.6, '#FFFF00'); gradient.addColorStop(1, '#FF00FF'); this.color = gradient; this.glowColor = '#FF00FF'; super.draw(); } onPop() { /*specialSound.play();*/ gameObjects = gameObjects.filter(obj => { if (obj instanceof Bubble && obj !== this) { gameState.score += 10; createPopEffect(obj.x, obj.y, obj.glowColor); return false; } return true; }); gameState.score += 50; createPopEffect(this.x, this.y, '#FFFFFF', 50); } }
class StarBubble extends Bubble { constructor(x, y, r, s) { super(x, y, r, 'rgba(255, 255, 0, 0.7)', s, '⭐'); this.glowColor = '#FFFF00'; } onPop() { /*specialSound.play();*/ if (collectedStickers.length < allStickers.length) { collectedStickers.push(allStickers[collectedStickers.length]); } gameState.score += 25; createPopEffect(this.x, this.y, this.glowColor, 40); } }
class Fish { constructor() { this.size = Math.random() * 25 + 25; this.speed = Math.random() * 1.5 + 0.8; this.y = Math.random() * canvas.height; this.x = Math.random() < 0.5 ? -this.size * 2 : canvas.width + this.size * 2; this.direction = Math.random() < 0.5 ? 1 : -1; this.color = neonColors[colorNames[Math.floor(Math.random() * colorNames.length)]]; this.glowColor = this.color.replace('rgba', 'rgb').replace(/, ?0.7\)/, ')'); } update() { this.x += this.speed * this.direction; this.draw(); return (this.direction === 1 && this.x - this.size > canvas.width + this.size) || (this.direction === -1 && this.x + this.size < -this.size); } draw() { ctx.save(); ctx.translate(this.x, this.y); ctx.scale(this.direction, 1); ctx.shadowColor = this.glowColor; ctx.shadowBlur = 10; ctx.fillStyle = this.color; ctx.beginPath(); ctx.arc(0, 0, this.size, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(this.size, 0); ctx.lineTo(this.size + this.size * 0.8, -this.size * 0.6); ctx.lineTo(this.size + this.size * 0.8, this.size * 0.6); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.arc(this.size * 0.4, -this.size * 0.2, this.size * 0.15, 0, Math.PI * 2); ctx.fillStyle = 'white'; ctx.fill(); ctx.restore(); } }

// --- GAME LOGIC & SPAWNING ---
let creatureSpawnTimer = 0;
function spawnController() { if (!gameState.isRunning) return; spawnBubble(); creatureSpawnTimer++; if (creatureSpawnTimer > 10) { creatureSpawnTimer = 0; spawnCreature(); } }
function spawnCreature() { if (Math.random() < 0.6) backgroundCreatures.push(new Fish()); }
function spawnBubble() { const r = Math.random(), x = Math.random()*(canvas.width*.9)+(canvas.width*.05), y = canvas.height + 60, rad = Math.random() * 20 + 35, spd = Math.random() * 1.5 + 0.5, cN = colorNames[Math.floor(Math.random()*colorNames.length)], col = neonColors[cN]; if (r < 0.80) { let con=null; if(gameState.gameMode==='abcHunt') con=alphabet[Math.floor(Math.random()*alphabet.length)]; else if(Math.random()<.3) con=funnyFaces[Math.floor(Math.random()*funnyFaces.length)]; gameObjects.push(new Bubble(x, y, rad, col, spd, con)); } else if (r < 0.88) { gameObjects.push(new GiantBubble(x, y, rad * 1.5, col, spd * 0.8)); } else if (r < 0.94) { gameObjects.push(new RainbowBubble(x, y, rad, spd)); } else { gameObjects.push(new StarBubble(x, y, rad, spd * 1.2)); } }

// --- EVENT HANDLING ---
function handleInteraction(event) {
    event.preventDefault();
    const clientX = event.type === 'touchstart' ? event.touches[0].clientX : event.clientX; const clientY = event.type === 'touchstart' ? event.touches[0].clientY : event.clientY;
    for (let i = gameObjects.length - 1; i >= 0; i--) { const obj = gameObjects[i]; if(!obj.radius) continue; const distance = Math.sqrt((clientX - obj.x) ** 2 + (clientY - obj.y) ** 2); if (distance < obj.radius) { if (obj.onPop) { let isPopped = true; if (gameState.gameMode === 'colorHunt') { if (!(obj instanceof Bubble && obj.color === neonColors[gameState.huntTarget])) continue; } if (gameState.gameMode === 'abcHunt' && obj.content !== gameState.huntTarget) continue; if (obj.onPop() === false) isPopped = false; if (isPopped) gameObjects.splice(i, 1); } break; } }
}

// --- VISUAL EFFECTS & DRAWING ---
let parallaxOffset = 0;
function drawBackgroundAndScenery() {
    // Draw background image to fill screen
    const imgRatio = assets.background.width / assets.background.height;
    const canvasRatio = canvas.width / canvas.height;
    let drawWidth, drawHeight, drawX, drawY;
    if (imgRatio > canvasRatio) {
        drawHeight = canvas.height; drawWidth = drawHeight * imgRatio;
        drawX = -(drawWidth - canvas.width) / 2; drawY = 0;
    } else {
        drawWidth = canvas.width; drawHeight = drawWidth / imgRatio;
        drawX = 0; drawY = -(drawHeight - canvas.height) / 2;
    }
    ctx.drawImage(assets.background, drawX, drawY, drawWidth, drawHeight);

    parallaxOffset -= 0.1;
    
    const bgScale = canvas.height / 1080 * 1.2;
    ctx.globalAlpha = 0.5;
    ctx.drawImage(assets.seaweedBg, parallaxOffset * 0.5 % (assets.seaweedBg.width * bgScale), canvas.height - assets.seaweedBg.height * bgScale, assets.seaweedBg.width * bgScale, assets.seaweedBg.height * bgScale);
    ctx.drawImage(assets.seaweedBg, parallaxOffset * 0.5 % (assets.seaweedBg.width * bgScale) + assets.seaweedBg.width * bgScale, canvas.height - assets.seaweedBg.height * bg.height, assets.seaweedBg.width * bgScale, assets.seaweedBg.height * bgScale);
    ctx.globalAlpha = 1;
    
    const shipScale = canvas.width / 1920 * 1.5;
    ctx.drawImage(assets.shipwreck, canvas.width / 2 - (assets.shipwreck.width * shipScale / 2), canvas.height - assets.shipwreck.height * shipScale, assets.shipwreck.width * shipScale, assets.shipwreck.height * shipScale);
}

function drawForegroundAndEffects() {
    // God Rays
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rayGradient = ctx.createLinearGradient(canvas.width/2, 0, canvas.width/2, canvas.height * 0.8);
    rayGradient.addColorStop(0, 'rgba(0, 255, 255, 0.15)'); rayGradient.addColorStop(1, 'rgba(0, 255, 255, 0)');
    ctx.fillStyle = rayGradient;
    for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        const angle = Date.now() * 0.00005 + i * 2;
        const x = canvas.width / 2 + Math.sin(angle) * (canvas.width * 0.4);
        ctx.moveTo(x - 150, -50); ctx.lineTo(x - 300, canvas.height);
        ctx.lineTo(x + 300, canvas.height); ctx.lineTo(x + 150, -50);
        ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // Caustics
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.15;
    const size = Math.max(canvas.width, canvas.height) * 1.5;
    ctx.translate(canvas.width/2, canvas.height/2); ctx.rotate(Date.now() * 0.0001);
    ctx.drawImage(assets.caustics, -size/2 + Math.sin(Date.now()*0.0002)*50, -size/2 + Math.cos(Date.now()*0.0002)*50, size, size);
    ctx.restore();
    
    const fgScale = canvas.height / 1080 * 1.5;
    ctx.drawImage(assets.foreground, parallaxOffset * 1.5 % (assets.foreground.width * fgScale), canvas.height - assets.foreground.height * fgScale, assets.foreground.width * fgScale, assets.foreground.height * fgScale);
    ctx.drawImage(assets.foreground, parallaxOffset * 1.5 % (assets.foreground.width * fgScale) + assets.foreground.width * fgScale, canvas.height - assets.foreground.height * fgScale, assets.foreground.width * fgScale, assets.foreground.height * fgScale);
}
function drawUI() { ctx.save(); ctx.shadowColor = '#00FFFF'; ctx.shadowBlur = 10; ctx.fillStyle = 'rgba(10, 25, 40, 0.8)'; ctx.roundRect(10, 10, 220, 50, 15); ctx.fill(); ctx.fillStyle = '#00FFFF'; ctx.font = 'bold 30px Poppins'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(`Score: ${gameState.score}`, 25, 35); ctx.restore(); if (collectedStickers.length > 0) { ctx.save(); ctx.shadowColor = '#FF00FF'; ctx.shadowBlur = 10; ctx.fillStyle = 'rgba(10, 25, 40, 0.8)'; ctx.roundRect(canvas.width - 210, 10, 200, 50, 15); ctx.fill(); ctx.fillStyle = '#FF00FF'; ctx.font = '20px Poppins'; ctx.textAlign = 'right'; ctx.fillText(collectedStickers.join(' '), canvas.width-20, 35); ctx.restore(); } if (gameState.gameMode !== 'peaceful' && gameState.huntTarget) { ctx.save(); ctx.shadowColor = '#00FF00'; ctx.shadowBlur = 10; ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'; ctx.textAlign = 'center'; ctx.font = 'bold 40px Poppins'; const prompt = `Pop the ${gameState.huntTarget}!`; ctx.fillText(prompt, canvas.width / 2, 50); ctx.restore(); } }
if (!CanvasRenderingContext2D.prototype.roundRect) { CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { this.beginPath(); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this; } }

// --- MAIN GAME LOOP ---
function animate() {
    if (!gameState.isRunning) return;
    animationFrameId = requestAnimationFrame(animate);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackgroundAndScenery();
    backgroundCreatures.forEach((c, index) => { if (c.update()) backgroundCreatures.splice(index, 1); });
    gameObjects.forEach((obj, index) => { if (obj.update()) gameObjects.splice(index, 1); });
    particles.forEach((p, index) => { if (p.update()) particles.splice(index, 1); else p.draw(); });
    drawForegroundAndEffects();
    drawUI();
}

// --- GAME MANAGEMENT ---
function startGame(mode) {
    document.getElementById('startMenu').style.display = 'none';
    canvas.style.display = 'block';
    if (gameInterval) clearInterval(gameInterval);
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    gameState.score = 0; gameState.gameMode = mode; gameState.isRunning = true;
    gameObjects = []; backgroundCreatures = []; particles = []; collectedStickers = [];
    if (mode === 'colorHunt') gameState.huntTarget = colorNames[Math.floor(Math.random() * colorNames.length)];
    else if (mode === 'abcHunt') gameState.huntTarget = alphabet[Math.floor(Math.random() * alphabet.length)];
    gameInterval = setInterval(spawnController, 1000);
    animate();
}

// --- EVENT LISTENERS ---
canvas.addEventListener('mousedown', handleInteraction);
canvas.addEventListener('touchstart', handleInteraction);
window.addEventListener('resize', () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; });