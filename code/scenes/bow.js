import Phaser from "../lib/phaser.js";
import { drawPixels, FACING } from "./combat.js";

// ---- Tuning -----------------------------------------------------------------
const FULL_DRAW = 550;            // ms to pull the string all the way back
const MIN_DRAW = 130;             // a quick tap still draws this long before it fires
const DAMAGE = { min: 15, max: 50 };
const SPEED = { min: 6, max: 11 };    // pixels per frame
const RANGE = { min: 180, max: 420 }; // pixels
const MOVE_WHILE_DRAWING = 0.45;
const AIM_ASSIST = 24;            // degrees either side in which a shot bends towards an enemy
const ALERT_TIME = 5000;          // ms an enemy keeps chasing after being shot from far away

const HIT_RADIUS = 14;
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
    // dotted aiming line and the streak behind a fast arrow
    drawPixels(scene, 'aim-line', 96, 2, x => (x % 8 < 3 ? [255, 255, 255, Math.round(230 * (1 - x / 96))] : null));
    drawPixels(scene, 'streak', 30, 3, (x, y) => [255, 255, 255, Math.round((y === 1 ? 170 : 70) * x / 30)]);
}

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
        }
    }

    get power() {
        return Phaser.Math.Clamp(this.drawTime / FULL_DRAW, 0, 1);
    }

    get moveScale() {
        return this.drawing ? MOVE_WHILE_DRAWING : 1;
    }

    // Faces the way the player faces, turned slightly towards an enemy that is close to that line.
    findAim() {
        const { scene } = this;
        const { x, y } = scene.player;
        const facing = Phaser.Math.DegToRad(FACING[scene.lastDirection].angle);
        const cone = Phaser.Math.DegToRad(AIM_ASSIST);
        let best = null, bestScore = Infinity;

        for (const enemy of scene.enemies) {
            if (enemy.isDead || enemy.asleep) continue;
            const distance = Math.hypot(enemy.x - x, enemy.y - y);
            if (distance > RANGE.max || distance < 1) continue;
            const angle = Math.atan2(enemy.y - y, enemy.x - x);
            const off = Math.abs(Phaser.Math.Angle.Wrap(angle - facing));
            // up close the angle changes quickly, so be more forgiving
            if (off > (distance < 60 ? cone * 1.8 : cone)) continue;
            const score = distance * (1 + off * 2);
            if (score < bestScore && this.canSee(x, y, enemy.x, enemy.y, distance)) {
                best = angle;
                bestScore = score;
            }
        }
        return best === null ? facing : best;
    }

    canSee(x1, y1, x2, y2, distance) {
        for (let d = 8; d < distance; d += 8) {
            const t = d / distance;
            if (this.isWall(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t)) return false;
        }
        return true;
    }

    showBow() {
        const { scene, bow, nocked, line } = this;
        const visible = this.drawing || this.recoil > 0;
        bow.setVisible(visible);
        nocked.setVisible(this.drawing);
        line.setVisible(this.drawing);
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
        }
    }

    shoot() {
        const { scene, power } = this;
        const { player } = scene;
        const angle = this.findAim();
        const lerp = range => range.min + (range.max - range.min) * power;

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
            speed: lerp(SPEED), left: lerp(RANGE), damage: Math.round(lerp(DAMAGE)),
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

                const enemy = this.scene.enemies.find(e => !e.isDead && !e.asleep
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
