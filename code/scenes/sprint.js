import Phaser from "../lib/phaser.js";
import { drawPixels } from "./combat.js";
import { RIG_H, RIG_W } from "./player-rig.js";

// ---- Tuning -----------------------------------------------------------------
const TRAIL_EVERY = 70;       // ms between motion trail images (higher = fewer)
const TRAIL_ALPHA = 0.18;

// Which way each direction points.
const DIRECTIONS = {
    down: { x: 0, y: 1 }, up: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
    downright: { x: 0.7, y: 0.7 }, downleft: { x: -0.7, y: 0.7 },
    upright: { x: 0.7, y: -0.7 }, upleft: { x: -0.7, y: -0.7 },
};

export class SprintEffects {
    constructor(scene) {
        this.scene = scene;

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
        this.trail = Array.from({ length: 4 }, (_, i) => {
            const key = 'player-ghost-' + i;
            if (!scene.textures.exists(key)) scene.textures.createCanvas(key, RIG_W, RIG_H);
            return scene.add.image(0, 0, key).setVisible(false);
        });
        this.nextTrail = 0;
        this.trailTimer = 0;
        this.wasSprinting = false;
    }

    // direction: the way the player is moving, e.g. 'upleft'
    update(sprinting, direction, delta) {
        const { player, motion } = this.scene;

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
                this.trailTimer = 0;
            }

            if (motion.landed) this.puff(dir, 5);

            this.trailTimer += delta;
            if (this.trailTimer >= TRAIL_EVERY) {
                this.trailTimer = 0;
                const ghost = this.trail[this.nextTrail];
                const ctx = ghost.texture.getContext();
                ctx.clearRect(0, 0, RIG_W, RIG_H);
                ctx.drawImage(motion.texture.getSourceImage(), 0, 0);
                ghost.texture.refresh();
                ghost
                    .setOrigin(0.5, 0.8)
                    .setPosition(motion.x, motion.y)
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
