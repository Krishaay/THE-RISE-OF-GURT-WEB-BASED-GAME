import Phaser from "../lib/phaser.js";

// ---- Tuning -----------------------------------------------------------------
// Times are in ms. arc is in degrees either side of where the player is facing.
// lunge / knock are speeds in pixels per frame.
const SWINGS = [
    { windup: 50,  swing: 110, recover: 120, dir: 1,  arc: 105, lunge: 1.6, damage: 25, knock: 3, knockTime: 130, hitStop: 50,  shake: 0.002, scale: 1,   slash: 'slash' },
    { windup: 40,  swing: 110, recover: 120, dir: -1, arc: 105, lunge: 1.6, damage: 25, knock: 3, knockTime: 130, hitStop: 50,  shake: 0.002, scale: 1,   slash: 'slash' },
    { windup: 120, swing: 130, recover: 220, dir: 1,  arc: 135, lunge: 3,   damage: 50, knock: 7, knockTime: 220, hitStop: 110, shake: 0.007, scale: 1.2, slash: 'slash-heavy' },
];
// Secret attack, on sprint + attack: spins all the way round and hits everything nearby.
// Kept out of the controls list and the README on purpose, so players find it themselves.
const SPIN = {
    spin: true, turns: 2, stamina: 40, walk: 0.8,
    windup: 130, swing: 420, recover: 260, dir: 1, arc: 180, lunge: 0, damage: 60, knock: 9, knockTime: 260, hitStop: 80, shake: 0.007, scale: 1.35, slash: 'slash-spin',
};
const SPIN_PULL_BACK = 0.7;   // radians
const REACH = 44;             // how far a swing hits, in pixels
const STAMINA_COST = 10;
const COMBO_WINDOW = 400;     // time after a swing in which the next one continues the combo
const MOVE_WHILE_SWINGING = 0.35;

export const FACING = {
    right:     { angle: 0 },
    downright: { angle: 45 },
    down:      { angle: 90 },
    downleft:  { angle: 135 },
    left:      { angle: 180 },
    upleft:    { angle: -135 },
    up:        { angle: -90 },
    upright:   { angle: -45 },
};

const SLASH_SIZE = 96;
const SLASH_FRAMES = 8;
const FX_DEPTH = 99999999;
const rad = Phaser.Math.DegToRad;

// ---- Textures (drawn once in code, so there is nothing extra to download) ------
export function drawPixels(scene, key, width, height, colourAt) {
    const texture = scene.textures.createCanvas(key, width, height);
    const ctx = texture.getContext();
    const image = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const c = colourAt(x, y);
            if (c) image.data.set(c, (y * width + x) * 4);
        }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
    return texture;
}

function createSword(scene) {
    const colours = {
        o: [38, 24, 48, 255], w: [245, 250, 255, 255], s: [176, 196, 222, 255],
        d: [112, 128, 164, 255], g: [240, 178, 60, 255], G: [176, 108, 36, 255],
        r: [142, 38, 52, 255], y: [255, 220, 110, 255],
    };
    const art = [
        '......ooo...................',
        '......ogo...................',
        '.oooooogoooooooooooooooooo..',
        'oyrrrroggwwwwwwwwwwwwwwwwwo.',
        'oyrrrrogGsssssssssssssssssso',
        'oyrrrroGGddddddddddddddddoo.',
        '.oooooogoooooooooooooooooo..',
        '......oGo...................',
        '......ooo...................',
    ];
    drawPixels(scene, 'blade', art[0].length, art.length, (x, y) => colours[art[y][x]]);
}

// A crescent that grows behind the blade, then thins out. Points right, sweeps clockwise.
function createSlash(scene, key, arc, colours) {
    const half = SLASH_SIZE / 2;
    const texture = drawPixels(scene, key, SLASH_SIZE * SLASH_FRAMES, SLASH_SIZE, (px, y) => {
        const frame = Math.floor(px / SLASH_SIZE);
        const dx = px - frame * SLASH_SIZE - half + 0.5;
        const dy = y - half + 0.5;
        const r = Math.hypot(dx, dy);
        const outer = 42;
        if (r > outer || r < 20) return null;

        const growing = Math.min(1, (frame + 1) / 5);
        const fading = Math.max(0, (frame - 4) / 4);
        const head = -arc + 2 * arc * growing;
        const tail = Math.max(-arc, head - 170) + fading * arc * 1.3;
        const angle = Phaser.Math.RadToDeg(Math.atan2(dy, dx));
        const t = (angle - tail) / (head - tail);
        if (t <= 0 || t >= 1) return null;

        const thick = 20 * Math.pow(t, 0.9) * Math.min(1, (1 - t) * 7) * (1 - fading * 0.7);
        const depth = outer - r;
        if (depth > thick) return null;
        // break up the thin tail for a hand-drawn look
        if (t < 0.35 && (Math.floor(dx) + Math.floor(dy)) % 2 === 0) return null;

        const band = depth / thick;
        return band < 0.2 ? colours[1] : band < 0.6 ? colours[0] : band < 0.82 ? colours[1] : colours[2];
    });
    for (let i = 0; i < SLASH_FRAMES; i++) texture.add(i, 0, i * SLASH_SIZE, 0, SLASH_SIZE, SLASH_SIZE);
}

function createTextures(scene) {
    if (scene.textures.exists('blade')) return;
    createSword(scene);
    createSlash(scene, 'slash', 105, [[255, 255, 255, 255], [178, 226, 255, 235], [96, 158, 236, 150]]);
    createSlash(scene, 'slash-heavy', 135, [[255, 255, 240, 255], [255, 214, 92, 240], [255, 122, 40, 170]]);
    createSlash(scene, 'slash-spin', 135, [[255, 255, 255, 255], [214, 160, 255, 240], [140, 74, 226, 170]]);
    drawPixels(scene, 'spin-ring', 96, 96, (x, y) => {
        const r = Math.hypot(x - 47.5, y - 47.5);
        return r > 47 || r < 42 ? null : r > 44 ? [255, 255, 255, 255] : [190, 120, 255, 200];
    });
    // four-pointed impact star
    drawPixels(scene, 'impact', 33, 33, (x, y) => {
        const ax = Math.abs(x - 16), ay = Math.abs(y - 16);
        const v = Math.sqrt(ax) + Math.sqrt(ay);
        return v < 3 ? [255, 255, 255, 255] : v < 4 ? [255, 226, 130, 255] : null;
    });
    drawPixels(scene, 'chip', 3, 3, () => [255, 255, 255, 255]);
}

// ---- Player attack ------------------------------------------------------------
export class PlayerCombat {
    constructor(scene) {
        this.scene = scene;
        createTextures(scene);

        this.blade = scene.add.image(0, 0, 'blade').setOrigin(0.1, 0.5).setVisible(false);
        this.slash = scene.add.image(0, 0, 'slash', 0).setVisible(false);
        this.slash2 = scene.add.image(0, 0, 'slash-spin', 0).setVisible(false); // other half of the spin's ring
        this.sparks = scene.add.particles(0, 0, 'chip', {
            speed: { min: 90, max: 240 }, lifespan: { min: 120, max: 260 },
            scale: { start: 1, end: 0.2 }, tint: [0xffffff, 0xffe28a, 0xffa53c], emitting: false,
        }).setDepth(FX_DEPTH);
        this.bones = scene.add.particles(0, 0, 'chip', {
            speed: { min: 40, max: 150 }, lifespan: { min: 300, max: 600 }, gravityY: 260,
            rotate: { min: 0, max: 360 }, scale: { start: 1.3, end: 0.5 },
            tint: [0xf4ecd0, 0xd2c6a0, 0x6d6a78], emitting: false,
        }).setDepth(FX_DEPTH);

        this.swing = null;
        this.combo = 0;
        this.lastSwingEnd = -Infinity;
        this.queued = null; // 'swing' or 'spin'
        this.hitStop = 0;
    }

    get attacking() {
        return this.swing !== null;
    }

    // Called on key press / button tap. A tap during a swing queues the next one.
    attack(spin = false) {
        if (this.scene.player.dead) return;
        if (this.swing) this.queued = spin ? 'spin' : 'swing';
        else this.startSwing(spin);
    }

    startSwing(spin = false) {
        const { scene } = this;
        this.queued = null;
        // too tired to spin: a normal swing instead
        if (spin && scene.playerStamina >= SPIN.stamina) {
            scene.playerStamina -= SPIN.stamina;
            this.combo = 0;
            this.beginMove(SPIN);
            return true;
        }
        if (scene.playerStamina < STAMINA_COST) {
            this.combo = 0;
            scene.bars.noStamina();
            return false;
        }
        scene.playerStamina -= STAMINA_COST;

        if (scene.time.now - this.lastSwingEnd > COMBO_WINDOW) this.combo = 0;
        const move = SWINGS[this.combo];
        this.combo = (this.combo + 1) % SWINGS.length;
        this.beginMove(move);
        return true;
    }

    beginMove(move) {
        const { scene } = this;
        scene.updateStaminaBar();
        const facing = FACING[scene.lastDirection];
        this.swing = { move, facing, aim: rad(facing.angle), time: 0, hit: new Set() };
        this.slash.setTexture(move.slash, 0);
    }

    endSwing() {
        this.swing = null;
        this.queued = null;
        this.lastSwingEnd = this.scene.time.now;
        this.blade.setVisible(false);
        this.slash.setVisible(false);
        this.slash2.setVisible(false);
        this.scene.motion.endStrike();
    }

    // Changes the player's walking velocity while a swing is going on.
    adjustVelocity(vx, vy, delta) {
        if (!this.swing) return { x: vx, y: vy };
        if (this.hitStop > 0) return { x: 0, y: 0 };

        const { move, aim, time, hit } = this.swing;
        const walk = move.walk || MOVE_WHILE_SWINGING;
        const lunging = time >= move.windup && time < move.windup + move.swing && hit.size === 0;
        const push = lunging ? move.lunge * Math.min(delta / 16.67, 1.5) : 0;
        return {
            x: vx * walk + Math.cos(aim) * push,
            y: vy * walk + Math.sin(aim) * push,
        };
    }

    update(delta) {
        if (!this.swing) return;
        const { scene, swing } = this;
        if (scene.player.dead) {
            this.endSwing();
            return;
        }

        // freeze for a moment when a hit lands: this is what gives the blow weight
        if (this.hitStop > 0) this.hitStop -= delta;
        else swing.time += delta;

        const { move } = swing;
        const swingEnd = move.windup + move.swing;

        if (swing.time >= move.windup && swing.time < swingEnd + 30) this.hitEnemies();
        if (move.spin && !swing.burst && swing.time >= move.windup) {
            swing.burst = true;
            this.spinBurst();
        }

        if (this.queued && swing.time >= swingEnd + move.recover * 0.4) {
            const spin = this.queued === 'spin';
            this.endSwing();
            if (!this.startSwing(spin)) return;
        } else if (swing.time >= swingEnd + move.recover) {
            this.endSwing();
            return;
        }
        this.draw();
    }

    // sweep: how far through the arc the blade is (0 to 1). angle: relative to the aim.
    bladePose() {
        const { move, time } = this.swing;
        const arc = rad(move.arc) * move.dir;
        const swingTime = time - move.windup;
        const sweep = Phaser.Math.Easing.Quadratic.Out(Phaser.Math.Clamp(swingTime / move.swing, 0, 1));

        let angle;
        if (move.spin) {
            const pull = -SPIN_PULL_BACK * Phaser.Math.Easing.Quadratic.Out(Math.min(1, time / move.windup));
            angle = pull + (SPIN_PULL_BACK + move.turns * Math.PI * 2) * sweep;
        } else if (swingTime < 0) {
            // pull back
            angle = -arc * (0.75 + 0.4 * Phaser.Math.Easing.Quadratic.Out(time / move.windup));
        } else if (swingTime < move.swing) {
            // whip through
            angle = -arc * 1.15 + arc * 2.15 * sweep;
        } else {
            // settle
            angle = arc * (1 + 0.08 * Math.min(1, (swingTime - move.swing) / move.recover));
        }
        return { sweep, angle };
    }

    draw() {
        const { player } = this.scene;
        const { move, facing, aim, time } = this.swing;
        const swingTime = time - move.windup;
        const { sweep, angle } = this.bladePose();
        const rotation = aim + angle;

        const cx = Math.floor(player.x); // whole pixels, like motion.js
        const cy = Math.floor(player.y) - 9;
        const recovering = Math.max(0, (swingTime - move.swing) / move.recover);

        this.blade
            .setVisible(true)
            .setPosition(cx + Math.cos(rotation) * 9, cy + Math.sin(rotation) * 7)
            .setRotation(rotation)
            .setFlipY(move.dir < 0)
            .setScale(move.scale)
            .setAlpha(recovering > 0.6 ? 1 - (recovering - 0.6) * 2 : 1);

        // behind the player when the blade points away from the camera
        const bladeDepth = player.y + (Math.sin(rotation) < -0.2 ? -0.5 : 0.5);
        if (this.blade.depth !== bladeDepth) this.blade.setDepth(bladeDepth);

        // the trail follows the blade while it moves, then fades out
        const slashFrame = swingTime < 0 ? -1
            : swingTime < move.swing ? Math.min(4, Math.floor(sweep * 5))
            : 5 + Math.floor((swingTime - move.swing) / 28);
        const showSlash = slashFrame >= 0 && slashFrame < SLASH_FRAMES;
        this.slash.setVisible(showSlash);
        if (showSlash) {
            this.slash
                .setFrame(slashFrame)
                .setPosition(cx, cy)
                .setRotation(move.spin ? rotation - rad(135) : aim) // the spin's trail follows the blade
                .setFlipY(move.dir < 0)
                .setScale(move.scale);
            const slashDepth = player.y + (facing.angle < 0 ? -0.6 : 0.6);
            if (this.slash.depth !== slashDepth) this.slash.setDepth(slashDepth);
        }
        this.slash2.setVisible(showSlash && !!move.spin);
        if (this.slash2.visible) {
            this.slash2.setFrame(slashFrame).setPosition(cx, cy).setScale(move.scale).setAlpha(0.6)
                .setRotation(this.slash.rotation + Math.PI);
            const depth = player.y - 0.6;
            if (this.slash2.depth !== depth) this.slash2.setDepth(depth);
        }

        this.poseBody(angle, rotation);
    }

    // Winds his body up, throws it into the swing and lets it settle.
    poseBody(angle, rotation) {
        const { move, aim, time } = this.swing;
        const swingTime = time - move.windup;
        const heavy = move.damage > 25;
        const cos = Math.cos(aim), sin = Math.sin(aim);
        const pose = {
            aim, body: aim + angle * 0.32, head: aim + angle * 0.12,
            gripX: Math.cos(rotation) * 9, gripY: Math.sin(rotation) * 7, behind: Math.sin(rotation) < -0.2,
            hold: 1, stance: 0, leanX: 0, leanY: 0,
        };
        const recovering = swingTime >= move.swing;
        if (move.spin) {
            const spinning = swingTime >= 0 && !recovering;
            Object.assign(pose, {
                body: rotation, head: rotation, aim: rotation, // he whirls round as one piece
                stance: spinning ? 3 : 4,
            });
        } else if (swingTime < 0) {
            Object.assign(pose, { leanX: -cos * 2, leanY: -sin, stance: move.dir * 2 });
        } else {
            const reach = recovering ? 0.4 : 1;
            const push = (heavy ? 4.5 : 3.2) * reach;
            Object.assign(pose, {
                leanX: cos * push, leanY: 0.5 + sin * push * 0.4,
                stance: move.dir * (heavy ? 6.5 : 5) * (recovering ? 0.75 : 1),
            });
        }
        this.scene.motion.strike(pose);
    }

    // A ring of force and dust as the spin starts.
    spinBurst() {
        const { scene } = this;
        const { x, y } = scene.player;
        const ring = scene.add.image(x, y - 4, 'spin-ring').setDepth(y - 1.2).setScale(0.3).setAlpha(0.9);
        scene.tweens.add({
            targets: ring, scale: 1.7, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy(),
        });
        const { dust } = scene.sprintEffects;
        dust.setEmitterAngle({ min: 0, max: 360 });
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            dust.emitParticleAt(x + Math.cos(a) * 16, y + 4 + Math.sin(a) * 10, 2);
        }
        scene.cameras.main.shake(140, 0.003);
    }

    hitEnemies() {
        const { scene, swing } = this;
        const { player } = scene;
        const { move, aim } = swing;
        const reach = REACH * move.scale;
        const blade = this.bladePose().angle * move.dir;

        for (const enemy of scene.enemies) {
            if (enemy.isDead || enemy.asleep || enemy.buried || swing.hit.has(enemy)) continue;
            const dx = enemy.x - player.x;
            const dy = enemy.y - player.y;
            const distance = Math.hypot(dx, dy);
            if (distance > reach) continue;

            const angle = Math.atan2(dy, dx);
            const off = Phaser.Math.Angle.Wrap(angle - aim) * move.dir;
            if (move.spin) {
                // the blade reaches every side during the first turn
                if (distance > 14 && Phaser.Math.Angle.Normalize(Math.atan2(dy, dx) - aim) > blade) continue;
            } else if (distance > 14) {
                if (Math.abs(off) > rad(move.arc)) continue;
                if (off > blade) continue; // the blade hasn't got there yet
            }

            swing.hit.add(enemy);
            this.hitEnemy(enemy, distance > 4 ? angle : aim, move);
        }
    }

    hitEnemy(enemy, angle, move) {
        const { scene } = this;
        const heavy = move.damage > 25;

        // one freeze and one shake per swing, however many enemies were hit
        if (this.swing.hit.size === 1) {
            this.hitStop = move.hitStop;
            scene.cameras.main.shake(heavy ? 160 : 80, move.shake);
        }
        this.strike(enemy, angle, { ...move, heavy });
    }

    // Damage, sparks and knockback. Used by the sword and by arrows.
    strike(enemy, angle, { damage, heavy, knock, knockTime, hitStop }) {
        const { scene } = this;
        const now = scene.time.now;
        const x = enemy.x;
        const y = enemy.y - 10;
        const degrees = Phaser.Math.RadToDeg(angle);
        this.sparks.setEmitterAngle({ min: degrees - 40, max: degrees + 40 });
        this.sparks.emitParticleAt(x, y, heavy ? 14 : 7);

        const star = scene.add.image(x, y, 'impact')
            .setDepth(FX_DEPTH).setRotation(angle + 0.4).setScale(heavy ? 1 : 0.6);
        scene.tweens.add({
            targets: star, scale: heavy ? 2 : 1.2, alpha: 0, duration: heavy ? 200 : 130,
            ease: 'Quad.easeOut', onComplete: () => star.destroy(),
        });

        enemy.freezeUntil = now + hitStop;
        enemy.knockStart = enemy.freezeUntil;
        enemy.knockUntil = enemy.freezeUntil + knockTime;
        enemy.knockX = Math.cos(angle) * knock;
        enemy.knockY = Math.sin(angle) * knock;
        enemy.nextPoint = null;

        scene.damageEnemy(enemy, damage, heavy);
        if (enemy.isDead) this.enemyDeath(enemy, angle);
    }

    // Moves an enemy that has just been hit. Returns true while it is reeling.
    updateReeling(enemy, now, delta) {
        if (!enemy.knockUntil) return false;

        if (now >= enemy.knockUntil) {
            enemy.knockUntil = 0;
            enemy.anims.resume();
            return false;
        }
        if (enemy.isStatic()) enemy.setStatic(false);
        enemy.anims.pause();
        if (now < enemy.freezeUntil) {
            enemy.setVelocity(0);
        } else {
            const left = (enemy.knockUntil - now) / (enemy.knockUntil - enemy.knockStart);
            const push = left * Math.min(delta / 16.67, 1.5);
            enemy.setVelocity(enemy.knockX * push, enemy.knockY * push);
        }
        return true;
    }

    // The enemy itself is hidden by the scene; a stand-in topples over and breaks up.
    enemyDeath(enemy, angle) {
        const { scene } = this;
        enemy.knockUntil = 0;
        enemy.anims.resume();

        const body = scene.add.image(enemy.x, enemy.y, enemy.texture.key, enemy.frame.name)
            .setOrigin(enemy.originX, enemy.originY).setDepth(enemy.depth).setTintFill(0xffffff);
        const side = Math.cos(angle) < 0 ? -1 : 1;

        scene.time.delayedCall(90, () => {
            body.clearTint();
            this.bones.emitParticleAt(body.x, body.y - 10, 16);
        });
        scene.tweens.add({
            targets: body, delay: 90, duration: 320, ease: 'Quad.easeOut',
            x: body.x + Math.cos(angle) * 26, y: body.y + Math.sin(angle) * 26,
            angle: side * 90, alpha: 0, onComplete: () => body.destroy(),
        });
    }
}
