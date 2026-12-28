import Phaser from "../lib/phaser.js";
import { FACING } from "./combat.js";
import { cutHeads, drawPlayer, RIG_H, RIG_W } from "./player-rig.js";

// ---- Tuning -------------------------------------------------------------------
export const WALK_SPEED = 110, RUN_SPEED = 150; // pixels per second
const SPEED_UP = 55, SLOW_DOWN = 50;  // ms: how gently he starts and stops (lower = snappier)
const WALK_STEPS = 1.7, RUN_STEPS = 2.2; // full step cycles per second
const TURN = 45;                      // ms: how quickly his body swings round
const WALK_LEAN = 0, RUN_LEAN = 1;  // pixels

// A value that is pulled towards its target. Low damping lets it swing past.
class Spring {
    constructor(stiffness, damping) {
        Object.assign(this, { stiffness, damping, value: 0, speed: 0 });
    }

    update(target, seconds) {
        this.speed += ((target - this.value) * this.stiffness - this.speed * this.damping) * seconds;
        this.value += this.speed * seconds;
        return this.value;
    }
}

const FEET = RIG_H * 0.8;              // his position on the picture, from the top
const towards = (from, to, delta, time) => from + (to - from) * (1 - Math.exp(-delta / time));

// Moves the player smoothly and draws him walking, running and standing.
// He is drawn again every frame, so any movement blends into any other.
export class PlayerMotion {
    constructor(scene) {
        this.scene = scene;
        const { textures } = scene;
        this.texture = textures.exists('player-live') ? textures.get('player-live')
            : textures.createCanvas('player-live', RIG_W, RIG_H);
        this.pixels = new ImageData(RIG_W, RIG_H);

        const image = textures.get('player').getSourceImage();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        this.heads = cutHeads(ctx.getImageData(0, 0, image.width, image.height).data, image.width);

        this.vx = this.vy = 0;     // pixels per second
        this.x = this.y = 0;       // where he is drawn
        this.angle = Math.PI / 2;  // the way his body faces right now
        this.phase = 0;
        this.gait = this.run = 0;
        this.leanX = new Spring(300, 33);
        this.leanY = new Spring(300, 33);
        this.blinkIn = 2000;
        this.landed = false;       // true on the frame a foot comes down

        this.attack = null;        // the pose combat.js asks for while the sword is out
        this.stance = this.planted = this.hold = 0;
        this.grip = { x: 0, y: 0, behind: false };
    }

    // Eases the speed towards what the player asks for, in pixels per second.
    steer(x, y, delta) {
        const time = x || y ? SPEED_UP : SLOW_DOWN;
        this.vx = towards(this.vx, x, delta, time);
        this.vy = towards(this.vy, y, delta, time);
        if (!x && !y && Math.hypot(this.vx, this.vy) < 5) this.vx = this.vy = 0;
    }

    // Call after steer. During an attack combat.js calls strike to draw him instead.
    update(running, delta) {
        const { scene, attack } = this;
        const { bow } = scene;
        const facing = bow.drawing || bow.recoil > 0 ? bow.angle // he turns to where he is shooting
            : Phaser.Math.DegToRad(FACING[scene.lastDirection].angle);
        if (!attack) this.angle += Phaser.Math.Angle.Wrap(facing - this.angle) * (1 - Math.exp(-delta / TURN));

        // these ease in and out, so swings run into each other and back into walking
        const { stance, hold } = attack || { stance: 0, hold: 0 };
        this.stance = towards(this.stance, stance, delta, 28);
        this.planted = towards(this.planted, attack ? 1 : 0, delta, attack ? 22 : 60);
        this.hold = towards(this.hold, hold, delta, hold ? 14 : 55);

        const speed = Math.hypot(this.vx, this.vy);
        this.gait = towards(this.gait, Math.min(1, speed / WALK_SPEED), delta, 45);
        this.run = towards(this.run, running ? 1 : 0, delta, 90);

        const before = Math.floor(this.phase * 2);
        const steps = Phaser.Math.Linear(WALK_STEPS, RUN_STEPS, this.run) * Math.min(1, 0.35 + 0.65 * this.gait);
        if (speed > 0) this.phase += steps * delta / 1000;
        this.landed = Math.floor(this.phase * 2) !== before;
        this.phase %= 1;

        // short steps keep the springs steady when the game runs slowly
        const lean = Phaser.Math.Linear(WALK_LEAN, RUN_LEAN, this.run) / RUN_SPEED;
        let left = Math.min(delta, 100) / 1000;
        while (left > 0) {
            const seconds = Math.min(left, 0.008);
            left -= seconds;
            this.leanX.update(attack ? attack.leanX : this.vx * lean, seconds);
            this.leanY.update(attack ? attack.leanY : 0, seconds);
        }

        this.blinkIn -= delta;
        if (this.blinkIn < -120) this.blinkIn = Phaser.Math.Between(1800, 4800);
        if (!attack && !scene.player.dead) this.draw();
    }

    // Draws him attacking.
    //   body, head     the way his chest and his eyes point
    //   aim            the way he strikes
    //   gripX, gripY   the sword's grip, from the middle of his chest. behind: it is on his far side
    //   the rest       what stance, hold and lean ease towards
    strike(attack) {
        this.attack = attack;
        this.angle = Phaser.Math.Angle.Wrap(attack.body);
        this.grip = { x: attack.gripX, y: attack.gripY, behind: attack.behind };
        this.draw();
    }

    endStrike() {
        this.attack = null;
    }

    draw() {
        const { attack } = this;
        const { player } = this.scene;
        const limit = (spring, most) => Phaser.Math.Clamp(spring.value, -most, most);
        drawPlayer(this.pixels.data, this.heads, {
            angle: this.angle,
            phase: this.phase,
            gait: this.gait,
            run: this.run,
            leanX: limit(this.leanX, 4.5),
            leanY: limit(this.leanY, 2.5),
            blink: this.blinkIn < 0 && !attack,
            legAngle: attack ? attack.aim : this.angle,
            headAngle: attack ? attack.head : this.angle,
            stance: this.stance,
            planted: this.planted,
            hold: this.hold,
            handX: this.grip.x,
            handY: this.grip.y,
            behind: this.grip.behind,
        });
        this.texture.getContext().putImageData(this.pixels, 0, 0);
        this.texture.refresh();
        if (player.texture.key !== 'player-live') player.setTexture('player-live');
        this.steady();
    }

    // The camera rounds down to whole pixels, so draw him rounded down too. Otherwise he shakes
    // against the screen. Only the picture shifts; his real position stays exact.
    steady() {
        const { player } = this.scene;
        this.x = Math.floor(player.x);
        this.y = Math.floor(player.y);
        player.setDisplayOrigin(RIG_W / 2 + player.x - this.x, FEET + player.y - this.y);
    }
}
