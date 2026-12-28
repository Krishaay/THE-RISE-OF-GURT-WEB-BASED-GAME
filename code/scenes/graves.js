import Phaser from "../lib/phaser.js";
import { drawPixels } from "./combat.js";

// ---- Tuning -------------------------------------------------------------------
export const RISE_RANGE = 190;  // a buried skeleton climbs out when the player is this close
const RISE_TIME = 1000;         // ms
const FRONT_FRAME = 18;         // skeleton facing the camera
const SIZE = 32;                // skeleton frame size
const ORIGIN_Y = 0.8;           // same as the enemies in main_scenes.js
const FEET = 6;                 // from an enemy's position down to its feet
const STONE_FALL = 260;         // ms the gravestone takes to drop
const FX_DEPTH = 99999999;

function createTextures(scene) {
    if (scene.textures.exists('gravestone')) return;

    const letters = ['##..#.##.', '#.#.#.#.#', '##..#.##.', '#.#.#.#..', '#.#.#.#..'];
    const crack = ['16,3', '15,4', '15,5', '16,6', '15,7', '6,20', '7,21', '7,22'];
    const moss = ['4,20', '5,21', '4,21', '4,22', '5,22', '6,23', '5,23', '4,23', '17,22', '18,22', '18,21', '17,23', '16,23'];
    const inStone = (x, y) => x >= 3 && x <= 20 && y >= 1 && y <= 25 && (y >= 10 || Math.hypot(x - 11.5, y - 10) <= 9);
    drawPixels(scene, 'gravestone', 24, 30, (x, y) => {
        // heap of earth in front of the stone
        const heap = Math.hypot((x - 11.5) / 12, (y - 27) / 3.4);
        if (heap <= 1) {
            if (y <= 24 || heap > 0.85) return [62, 40, 28, 255];
            return (x * 7 + y * 5) % 11 < 2 ? [142, 102, 68, 255] : [104, 70, 46, 255];
        }
        if (!inStone(x, y)) return null;
        const edge = !inStone(x - 1, y) || !inStone(x + 1, y) || !inStone(x, y - 1);
        if (edge) return [38, 36, 48, 255];
        const at = `${x},${y}`;
        if (moss.includes(at)) return [92, 122, 70, 255];
        if (crack.includes(at)) return [74, 74, 90, 255];
        if (y >= 10 && y < 15 && x >= 7 && x < 16 && letters[y - 10][x - 7] === '#') return [58, 58, 74, 255];
        if (!inStone(x - 2, y) || !inStone(x, y - 2)) return [200, 202, 212, 255];
        if (!inStone(x + 3, y)) return [112, 114, 130, 255];
        return [156, 158, 172, 255];
    });

    // broken ground where a skeleton climbs out
    drawPixels(scene, 'grave-hole', 28, 12, (x, y) => {
        const d = Math.hypot((x - 13.5) / 14, (y - 5.5) / 6) + ((x * 5 + y * 3) % 7) * 0.025;
        if (d > 1.02) return null;
        if (d < 0.62) return [30, 19, 16, 255];
        return (x + y * 2) % 5 < 2 ? [128, 92, 62, 255] : [92, 62, 42, 255];
    });
}

// Skeletons climbing out of the ground, and the player's gravestone.
export class Graves {
    constructor(scene) {
        this.scene = scene;
        createTextures(scene);
        this.dirt = scene.add.particles(0, 0, 'chip', {
            angle: { min: 215, max: 325 }, speed: { min: 40, max: 130 }, gravityY: 380,
            lifespan: { min: 280, max: 560 }, scale: { min: 0.5, max: 1.1 }, rotate: { min: 0, max: 360 },
            tint: [0x5c3e2a, 0x805c3e, 0x46301f], emitting: false,
        }).setDepth(FX_DEPTH);
    }

    // Hides an enemy underground. It can't be hit or bumped into while enemy.buried is true.
    bury(enemy) {
        if (enemy.rise) enemy.rise.stop();
        enemy.rise = null;
        enemy.buried = true;
        enemy.attacking = false;
        enemy.nextPoint = null;
        enemy.setSensor(true);
        this.scene.stopEnemy(enemy);
        enemy.setVisible(false);
        enemy.shadow.setVisible(false);
    }

    rise(enemy) {
        if (enemy.rise) return;
        const { scene } = this;
        const ground = enemy.y + FEET;

        const hole = scene.add.image(enemy.x, ground - 1, 'grave-hole').setDepth(enemy.y - 1).setScale(0.2);
        scene.tweens.add({ targets: hole, scale: 1, duration: 250, ease: 'Back.easeOut' });
        scene.tweens.add({
            targets: hole, alpha: 0, delay: RISE_TIME + 1800, duration: 900, onComplete: () => hole.destroy(),
        });

        enemy.anims.stop();
        enemy.setTexture('enemy1-walk', FRONT_FRAME).clearTint();
        enemy.setDepth(enemy.y);
        this.show(enemy, 0, 0);
        this.dirt.emitParticleAt(enemy.x, ground, 10);

        let nextDirt = 120;
        enemy.rise = scene.tweens.addCounter({
            from: 0, to: 1, duration: RISE_TIME,
            onUpdate: tween => {
                const t = tween.getValue();
                // the skull breaks through, he strains for a moment, then heaves himself out
                const ease = Phaser.Math.Easing.Cubic.Out;
                const out = t < 0.35 ? 0.42 * ease(t / 0.35)
                    : t < 0.55 ? 0.42
                    : 0.42 + 0.58 * ease((t - 0.55) / 0.45);
                const shake = t < 0.85 ? Math.round(Math.sin(t * 70)) : 0;
                this.show(enemy, out, shake);
                if (t * RISE_TIME >= nextDirt && t < 0.9) {
                    nextDirt += 70;
                    this.dirt.emitParticleAt(enemy.x + Phaser.Math.Between(-8, 8), ground, 2);
                }
            },
            onComplete: () => {
                enemy.rise = null;
                enemy.buried = false;
                enemy.setCrop();
                enemy.setOrigin(0.5, ORIGIN_Y);
                enemy.setSensor(false);
                enemy.shadow.setPosition(enemy.x, ground).setDepth(enemy.y - 1).setVisible(true);
                enemy.anims.play('enemy1-idle');
            },
        });
    }

    // Draws only the part of an enemy that is above the ground. out: 0 to 1.
    show(enemy, out, shake) {
        const rows = Math.round(SIZE * out);
        enemy.setDisplayOrigin(SIZE * 0.5 + shake, SIZE * ORIGIN_Y - (SIZE - rows));
        enemy.setCrop(0, 0, SIZE, rows).setVisible(rows > 0);
    }

    // The player fades away and a gravestone drops onto the spot.
    markPlayer(player) {
        const { scene } = this;
        const ground = player.y + 9;
        scene.tweens.add({ targets: player, alpha: 0, delay: 90, duration: 260 });

        const stone = scene.add.image(player.x, ground - 150, 'gravestone')
            .setOrigin(0.5, 1).setDepth(player.y + 1).setAlpha(0);
        scene.tweens.add({ targets: stone, alpha: 1, delay: 380, duration: 80 });
        scene.tweens.add({
            targets: stone, y: ground, delay: 380, duration: STONE_FALL, ease: 'Quad.easeIn',
            onComplete: () => {
                scene.cameras.main.shake(180, 0.008);
                this.dirt.emitParticleAt(player.x - 7, ground - 2, 12);
                this.dirt.emitParticleAt(player.x + 7, ground - 2, 12);
                // squash on landing
                scene.tweens.add({ targets: stone, scaleX: 1.15, scaleY: 0.85, duration: 60, yoyo: true });
            },
        });
    }
}
