import Phaser from "../lib/phaser.js";
import { drawPixels, FACING } from "./combat.js";

// ---- Tuning -----------------------------------------------------------------
const FULL_DRAW = 550;            // ms to pull the string all the way back
const MIN_DRAW = 130;             // a quick tap still draws this long before it fires
const DAMAGE = { min: 15, max: 50 };
const SPEED = { min: 6, max: 11 };    // pixels per frame
const RANGE = { min: 180, max: 420 }; // pixels
const MOVE_WHILE_DRAWING = 0.45;
const AIM_ASSIST = 60;            // degrees either side in which a shot goes to an enemy
const CLOSE = 90, CLOSE_ASSIST = 110; // the same for enemies nearer than this, or already aimed at
const KEEP_TARGET = 0.6;          // lower = sticks harder to the enemy he is already aiming at
const ALERT_TIME = 5000;          // ms an enemy keeps chasing after being shot from far away

const HIT_RADIUS = 18;
const FX_DEPTH = 99999998;
const BOW_W = 28, BOW_H = 32, BOW_FRAMES = 4;
const GRIP_X = 22, STRING_X = 14;
const PULL = [0, 3, 6, 9];        // how far back the string is in each frame

function createTextures(scene) {
    if (scene.textures.exists('bow')) return;

    const outline = [38, 24, 28, 255], wood = [158, 98, 48, 255], light = [206, 142, 78, 255];
    const grip = [92, 40, 44, 255], string = [236, 232, 214, 255];
    const bow = drawPixels(scene, 'bow', BOW_W * BOW_FRAMES, BOW_H, (px, y) => {
        const frame = Math.floor(px / BOW_W);
        const x = px - frame * BOW_W;
        const dy = Math.abs(y - 15.5);
        if (dy > 14.5) return null;
        const limb = Math.round(GRIP_X - Math.pow(dy / 14, 2) * (GRIP_X - STRING_X - 1)); // curve of the wood
        if (x === limb) return dy < 3 ? grip : wood;
        if (x === limb + 1) return dy < 3 ? grip : light;
        if (x === limb - 1 || x === limb + 2) return outline;
        const cord = Math.round(STRING_X - PULL[frame] * (1 - dy / 14));
        return x === cord && dy < 14 ? string : null;
    });
    for (let i = 0; i < BOW_FRAMES; i++) bow.add(i, 0, i * BOW_W, 0, BOW_W, BOW_H);

    const colours = {
        o: outline, s: [186, 128, 72, 255], t: [226, 234, 244, 255], g: [140, 154, 176, 255],
        w: [245, 245, 245, 255], r: [214, 72, 64, 255],
    };
    const art = [
        'wrw.............og..',
        '.wrw............ttg.',
        'sssssssssssssssstttt',
        '.wrw............ttg.',
        'wrw.............og..',
    ];
    drawPixels(scene, 'arrow', 20, 5, (x, y) => colours[art[y][x]]);
    // corners drawn on the ground around the enemy he is aiming at
    drawPixels(scene, 'aim-mark', 30, 16, (x, y) => {
        const edgeX = Math.min(x, 29 - x), edgeY = Math.min(y, 15 - y);
        if (edgeX > 6 || edgeY > 4) return null;
        if (edgeX === 0 || edgeY === 0 || (edgeX === 2 && edgeY >= 2) || (edgeY === 2 && edgeX >= 2)) return outline;
        return edgeX === 1 || edgeY === 1 ? [255, 255, 255, 255] : null;
    });
    // dotted aiming line and the streak behind a fast arrow
    drawPixels(scene, 'aim-line', 96, 2, x => (x % 8 < 3 ? [255, 255, 255, Math.round(230 * (1 - x / 96))] : null));
    drawPixels(scene, 'streak', 30, 3, (x, y) => [255, 255, 255, Math.round((y === 1 ? 170 : 70) * x / 30)]);
}

const lerp = (range, amount) => range.min + (range.max - range.min) * amount;

export class PlayerBow {
    // isWall(x, y): true if an arrow can't fly through that point
    constructor(scene, isWall) {
        this.scene = scene;
        this.isWall = isWall;
        createTextures(scene);

        this.owned = false;
        this.arrows = 0;
        this.key = scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);

        this.bow = scene.add.image(0, 0, 'bow', 0).setOrigin(GRIP_X / BOW_W, 0.5).setVisible(false);
        this.nocked = scene.add.image(0, 0, 'arrow').setOrigin(0, 0.5).setVisible(false);
        this.line = scene.add.image(0, 0, 'aim-line').setOrigin(0, 0.5).setDepth(FX_DEPTH).setVisible(false);

        this.mark = scene.add.image(0, 0, 'aim-mark').setVisible(false);

        this.target = null; // the enemy he is aiming at
        this.drawing = false;
        this.drawTime = 0;
        this.wasHeld = false;
        this.recoil = 0;
        this.angle = 0;
        this.flying = [];
    }

    update(delta) {
        const { scene } = this;
        const pressed = Phaser.Input.Keyboard.JustDown(this.key);
        const held = this.key.isDown || !!scene.mobileControls.bow;
        const started = pressed || (held && !this.wasHeld);
        this.wasHeld = held;

        this.trackEnemies(delta);

        const blocked = scene.player.dead || scene.shop.isOpen || scene.combat.attacking;
        if (blocked) {
            this.drawing = false;
            this.recoil = 0;
        } else if (this.drawing) {
            this.drawTime += delta;
            if (!held && this.drawTime >= MIN_DRAW) this.shoot();
        } else if (started) {
            this.startDrawing();
        }

        this.recoil = Math.max(0, this.recoil - delta);
        this.showBow();
        this.moveArrows(delta);
    }

    startDrawing() {
        const { scene } = this;
        const { x, y } = scene.player;
        if (!this.owned) {
            scene.showDamageText(x, y - 14, 'No bow', '#dfe6ee');
        } else if (this.arrows <= 0) {
            scene.showDamageText(x, y - 14, 'Out of arrows', '#ff8a75');
        } else {
            this.drawing = true;
            this.drawTime = 0;
            this.target = null;
        }
    }

    get power() {
        return Phaser.Math.Clamp(this.drawTime / FULL_DRAW, 0, 1);
    }

    get moveScale() {
        return this.drawing ? MOVE_WHILE_DRAWING : 1;
    }

    // Remembers how fast each enemy really moves, in pixels per ms, smoothed over their zigzags.
    trackEnemies(delta) {
        if (delta <= 0) return;
        const blend = 1 - Math.exp(-delta / 90);
        for (const enemy of this.scene.enemies) {
            const last = enemy.track;
            const track = enemy.track = { x: enemy.x, y: enemy.y, vx: 0, vy: 0 };
            if (!last || enemy.isDead || enemy.buried) continue;
            const vx = (enemy.x - last.x) / delta, vy = (enemy.y - last.y) / delta;
            if (Math.hypot(vx, vy) > 0.6) continue; // moved to a new place, not walking
            track.vx = last.vx + (vx - last.vx) * blend;
            track.vy = last.vy + (vy - last.vy) * blend;
        }
    }

    // Picks the best enemy roughly in front of the player, and keeps to it while the bow is drawn.
    findTarget() {
        const { scene } = this;
        const { x, y } = scene.player;
        const facing = Phaser.Math.DegToRad(FACING[scene.lastDirection].angle);
        let best = null, bestScore = Infinity;

        for (const enemy of scene.enemies) {
            if (enemy.isDead || enemy.asleep || enemy.buried) continue;
            const distance = Math.hypot(enemy.x - x, enemy.y - y);
            if (distance > RANGE.max || distance < 1) continue;
            const off = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(enemy.y - y, enemy.x - x) - facing));
            // an enemy he is already aiming at may walk further round before he loses it
            const wide = distance < CLOSE || enemy === this.target;
            if (off > Phaser.Math.DegToRad(wide ? CLOSE_ASSIST : AIM_ASSIST)) continue;
            const score = distance * (1 + off * 2) * (enemy === this.target ? KEEP_TARGET : 1);
            if (score < bestScore && this.canSee(x, y, enemy.x, enemy.y, distance)) {
                best = enemy;
                bestScore = score;
            }
        }
        return best;
    }

    // The angle to shoot at. Aims ahead of a walking enemy, to where it will be when the arrow arrives.
    findAim() {
        const { scene } = this;
        const { x, y } = scene.player;
        this.target = this.findTarget();
        if (!this.target) return Phaser.Math.DegToRad(FACING[scene.lastDirection].angle);

        const { track } = this.target;
        const speed = lerp(SPEED, this.power) / 16.67;
        let aimX = track.x, aimY = track.y;
        for (let i = 0; i < 3; i++) {
            const time = Math.hypot(aimX - x, aimY - y) / speed;
            aimX = track.x + track.vx * time;
            aimY = track.y + track.vy * time;
        }
        return Math.atan2(aimY - y, aimX - x);
    }

    canSee(x1, y1, x2, y2, distance) {
        for (let d = 8; d < distance; d += 8) {
            const t = d / distance;
            if (this.isWall(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
        }
        return true;
    }

    showBow() {
        const { scene, bow, nocked, line, mark } = this;
        const visible = this.drawing || this.recoil > 0;
        bow.setVisible(visible);
        nocked.setVisible(this.drawing);
        line.setVisible(this.drawing);
        if (!this.drawing) mark.setVisible(false);
        if (!visible) return;

        const { player } = scene;
        if (this.drawing) this.angle = this.findAim();
        const { angle, power } = this;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        const frame = this.drawing ? Math.min(BOW_FRAMES - 1, Math.floor(power * BOW_FRAMES)) : 0;
        // the hands shake a little at full draw, and the bow kicks forward after a shot
        const shake = power === 1 && this.drawing ? Math.sin(scene.time.now / 25) * 0.4 : 0;
        const reach = 11 + this.recoil / 40;

        const x = player.x + cos * reach - sin * shake;
        const y = player.y - 8 + sin * reach * 0.8 + cos * shake;
        const depth = player.y + (sin < -0.2 ? -0.5 : 0.5);
        bow.setFrame(frame).setPosition(x, y).setRotation(angle);
        if (bow.depth !== depth) bow.setDepth(depth);

        if (this.drawing) {
            const back = GRIP_X - STRING_X + PULL[frame];
            nocked.setPosition(x - cos * back, y - sin * back).setRotation(angle);
            if (nocked.depth !== depth + 0.1) nocked.setDepth(depth + 0.1);
            line.setPosition(x + cos * 16, y + sin * 16).setRotation(angle)
                .setScale(0.4 + power * 0.8, 1).setAlpha(0.35 + power * 0.45)
                .setTint(power === 1 ? 0xffd86a : 0xffffff);

            const { target } = this;
            mark.setVisible(!!target);
            if (target) {
                // faint while the bow isn't drawn far enough to reach
                const distance = Math.hypot(target.x - player.x, target.y - player.y);
                mark.setPosition(Math.floor(target.x), Math.floor(target.y) + 5).setDepth(target.y - 0.5)
                    .setAlpha(distance < lerp(RANGE, power) + HIT_RADIUS ? 1 : 0.35)
                    .setTint(power === 1 ? 0xffd86a : 0xffffff);
            }
        }
    }

    shoot() {
        const { scene, power } = this;
        const { player } = scene;
        const angle = this.findAim();

        this.angle = angle;
        this.drawing = false;
        this.recoil = 140;
        this.arrows--;
        scene.updateArrowUI();
        if (power === 1) scene.cameras.main.shake(60, 0.0015);

        const image = scene.add.image(0, 0, 'arrow').setOrigin(0.8, 0.5).setRotation(angle);
        const streak = scene.add.image(0, 0, 'streak').setOrigin(1, 0.5).setRotation(angle)
            .setAlpha(0.3 + power * 0.7).setTint(power === 1 ? 0xffe08a : 0xffffff);
        const arrow = {
            image, streak, angle, power,
            x: player.x, y: player.y, // position on the ground; it is drawn at chest height
            speed: lerp(SPEED, power), left: lerp(RANGE, power), damage: Math.round(lerp(DAMAGE, power)),
        };
        this.placeArrow(arrow);
        this.flying.push(arrow);
    }

    placeArrow(arrow) {
        const { image, streak, x, y, angle } = arrow;
        image.setPosition(x + Math.cos(angle) * 8, y - 9 + Math.sin(angle) * 8).setDepth(y + 1);
        streak.setPosition(image.x - Math.cos(angle) * 14, image.y - Math.sin(angle) * 14).setDepth(y + 0.9);
    }

    moveArrows(delta) {
        if (this.flying.length === 0) return;
        this.flying = this.flying.filter(arrow => {
            let distance = Math.min(arrow.speed * delta / 16.67, arrow.left);
            arrow.left -= distance;

            // small steps, so a fast arrow can't jump over a wall or an enemy
            while (distance > 0) {
                const step = Math.min(6, distance);
                distance -= step;
                arrow.x += Math.cos(arrow.angle) * step;
                arrow.y += Math.sin(arrow.angle) * step;

                const enemy = this.scene.enemies.find(e => !e.isDead && !e.asleep && !e.buried
                    && Math.hypot(e.x - arrow.x, e.y - arrow.y) < HIT_RADIUS);
                if (enemy) {
                    this.hit(enemy, arrow);
                    return false;
                }
                if (this.isWall(arrow.x, arrow.y)) {
                    this.stick(arrow, 1200);
                    return false;
                }
            }
            if (arrow.left <= 0) {
                arrow.y += 6; // drops to the ground
                this.stick(arrow, 700);
                return false;
            }
            this.placeArrow(arrow);
            return true;
        });
    }

    hit(enemy, arrow) {
        const { power } = arrow;
        arrow.image.destroy();
        arrow.streak.destroy();
        enemy.alertUntil = this.scene.time.now + ALERT_TIME;
        this.scene.combat.strike(enemy, arrow.angle, {
            damage: arrow.damage,
            heavy: power === 1,
            knock: 1.5 + power * 3.5,
            knockTime: 120 + power * 60,
            hitStop: 40,
        });
        if (power === 1) this.scene.cameras.main.shake(80, 0.002);
    }

    // The arrow stays where it landed for a moment, then fades.
    stick(arrow, time) {
        const { scene } = this;
        this.placeArrow(arrow);
        arrow.streak.destroy();
        scene.tweens.add({
            targets: arrow.image, alpha: 0, delay: time, duration: 300,
            onComplete: () => arrow.image.destroy(),
        });
    }
}
