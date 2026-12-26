import Phaser from "../lib/phaser.js";
import { drawPixels } from "./combat.js";

// ---- Tuning -----------------------------------------------------------------
const RUN_FRAME_RATE = 20;     // 8 frames per cycle (two steps)
const LEAN = 2;                // pixels the head leans forward when running sideways
const BOUNCE = 2;              // pixels he rises on each stride
const TRAIL_EVERY = 70;       // ms between motion trail images (higher = fewer)
const TRAIL_ALPHA = 0.18;

// Where each direction starts in the walk sheet, and which way it faces.
const DIRECTIONS = {
    down:      { frame: 0,  x: 0,    y: 1 },
    left:      { frame: 3,  x: -1,   y: 0 },
    right:     { frame: 6,  x: 1,    y: 0 },
    up:        { frame: 9,  x: 0,    y: -1 },
    downright: { frame: 12, x: 0.7,  y: 0.7 },
    downleft:  { frame: 15, x: -0.7, y: 0.7 },
    upleft:    { frame: 18, x: -0.7, y: -0.7 },
    upright:   { frame: 21, x: 0.7,  y: -0.7 },
};

// One run cycle, made from the three walk frames: legs apart, together, apart the
// other way, together. The legs are always the original art, never redrawn.
// step: which walk frame. lift: 0 = on the ground, 1 = top of the bounce.
const CYCLE = [
    { step: 0, lift: 0.5 }, { step: 0, lift: 1 },
    { step: 1, lift: 0.5 }, { step: 1, lift: 0 },
    { step: 2, lift: 0.5 }, { step: 2, lift: 1 },
    { step: 1, lift: 0.5 }, { step: 1, lift: 0 },
];
const FOOTFALLS = [4, 8]; // animation frames where he lands, counted from 1

// The run frames are larger than the walk frames so nothing gets cut off. These
// margins keep the feet in the same place with the player's (0.5, 0.8) origin.
const SRC = 32;
const WIDTH = 48, HEIGHT = 42, PAD_X = 8, PAD_TOP = 8;
const HEAD_ROWS = 15, CHEST_ROWS = 22, HEM_ROW = 25, FEET_ROW = 28;

function createRunSheet(scene) {
    if (scene.textures.exists('player-run')) return;

    const image = scene.textures.get('player').getSourceImage();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(image, 0, 0);
    const src = ctx.getImageData(0, 0, image.width, image.height).data;

    const names = Object.keys(DIRECTIONS);
    const sheetW = WIDTH * CYCLE.length;
    const out = new Uint8ClampedArray(sheetW * HEIGHT * names.length * 4);

    names.forEach((name, row) => {
        const dir = DIRECTIONS[name];
        const diagonal = dir.x !== 0 && dir.y !== 0;
        const lean = Math.round(dir.x * LEAN);

        CYCLE.forEach((pose, col) => {
            const frame = dir.frame + pose.step;
            const srcX = (frame % 3) * SRC;
            const srcY = Math.floor(frame / 3) * SRC;
            const lift = Math.round(pose.lift * BOUNCE);

            for (let y = SRC - 1; y >= 0; y--) {
                // head and chest move as whole pieces so they keep their shape
                let dx = 0;
                if (y < HEAD_ROWS) dx = lean;
                else if (y < CHEST_ROWS && !diagonal) dx = Math.round(lean / 2);
                else if (y >= HEM_ROW && y < FEET_ROW && pose.lift === 1) dx = -Math.sign(dir.x); // coat streams back
                const duck = y < HEAD_ROWS && dir.y > 0 ? 1 : 0; // head forward when facing the camera

                for (let x = 0; x < SRC; x++) {
                    const s = ((srcY + y) * image.width + srcX + x) * 4;
                    if (src[s + 3] < 40) continue;
                    const tx = x + dx + PAD_X;
                    const ty = y + duck - lift + PAD_TOP;
                    if (tx < 0 || tx >= WIDTH || ty < 0) continue;
                    const d = ((row * HEIGHT + ty) * sheetW + col * WIDTH + tx) * 4;
                    out.set(src.subarray(s, s + 4), d);
                }
            }
        });
    });

    const texture = scene.textures.createCanvas('player-run', sheetW, HEIGHT * names.length);
    texture.getContext().putImageData(new ImageData(out, sheetW, HEIGHT * names.length), 0, 0);
    texture.refresh();

    names.forEach((name, row) => {
        const frames = CYCLE.map((_, col) => {
            const id = row * CYCLE.length + col;
            texture.add(id, 0, col * WIDTH, row * HEIGHT, WIDTH, HEIGHT);
            return { key: 'player-run', frame: id };
        });
        scene.anims.create({ key: 'run-' + name, frames, frameRate: RUN_FRAME_RATE, repeat: -1 });
    });
}

export class SprintEffects {
    constructor(scene) {
        this.scene = scene;
        createRunSheet(scene);

        if (!scene.textures.exists('dust')) {
            drawPixels(scene, 'dust', 7, 7, (x, y) => {
                const r = Math.hypot(x - 3, y - 3);
                return r < 2.3 ? [255, 255, 255, 255] : r < 3.5 ? [225, 215, 200, 200] : null;
            });
        }
        // depth 1: above the ground, below every character
        this.dust = scene.add.particles(0, 0, 'dust', {
            speed: { min: 12, max: 45 }, lifespan: { min: 220, max: 420 }, gravityY: -30,
            scale: { start: 0.9, end: 0.2 }, alpha: { start: 0.7, end: 0 },
            tint: [0xe8dcc4, 0xcdbfa5], emitting: false,
        }).setDepth(1);

        // a few reusable images for the motion trail
        this.trail = Array.from({ length: 4 }, () => scene.add.image(0, 0, 'player-run', 0).setVisible(false));
        this.nextTrail = 0;
        this.trailTimer = 0;
        this.wasSprinting = false;
        this.lastFrame = 0;
    }

    // direction: the way the player is moving, e.g. 'upleft'
    update(sprinting, direction, delta) {
        const { player } = this.scene;

        for (const ghost of this.trail) {
            if (!ghost.visible) continue;
            ghost.alpha -= TRAIL_ALPHA * delta / 220;
            if (ghost.alpha <= 0.02) ghost.setVisible(false);
            // always behind the player, even when running up the screen
            const depth = player.y - 1.5;
            if (ghost.depth !== depth) ghost.setDepth(depth);
        }

        if (sprinting) {
            const dir = DIRECTIONS[direction];
            if (!this.wasSprinting) {
                this.puff(dir, 8); // kick off
                this.lastFrame = 0;
                this.trailTimer = 0;
            }

            const frame = player.anims.currentFrame ? player.anims.currentFrame.index : 0;
            if (frame !== this.lastFrame && FOOTFALLS.includes(frame)) this.puff(dir, 5);
            this.lastFrame = frame;

            this.trailTimer += delta;
            if (this.trailTimer >= TRAIL_EVERY) {
                this.trailTimer = 0;
                this.trail[this.nextTrail]
                    .setTexture(player.texture.key, player.frame.name)
                    .setOrigin(player.originX, player.originY)
                    .setPosition(player.x, player.y)
                    .setDepth(player.y - 1.5)
                    .setTint(0xb48cff)
                    .setAlpha(TRAIL_ALPHA)
                    .setVisible(true);
                this.nextTrail = (this.nextTrail + 1) % this.trail.length;
            }
        } else if (this.wasSprinting && !direction && !player.dead) {
            this.puff(DIRECTIONS[this.scene.lastDirection], 6, true); // skid to a stop
        }
        this.wasSprinting = sprinting;
    }

    puff(dir, count, ahead = false) {
        const { player } = this.scene;
        const side = ahead ? 1 : -1;
        const angle = Phaser.Math.RadToDeg(Math.atan2(dir.y * side, dir.x * side));
        this.dust.setEmitterAngle({ min: angle - 45, max: angle + 45 });
        this.dust.emitParticleAt(player.x + dir.x * side * 5, player.y + 5, count);
    }
}
