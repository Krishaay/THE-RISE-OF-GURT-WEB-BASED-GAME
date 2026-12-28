import Phaser from "../lib/phaser.js";
import { SCENE_KEYS } from "./scene-keys.js";
import { drawPixels } from "./combat.js";
import { addText, CREAM, GOLD, MUTED, TITLE_FONT } from "./panel.js";

// ---- Timing (ms after the last hit) -------------------------------------------
const TITLE_AT = 700, STATS_AT = 1300, BUTTONS_AT = 1700;
const OUTLINE = '#160609';

function createShade(scene) {
    if (scene.textures.exists('death-shade')) return;
    // dark at the edges, lighter around the gravestone in the middle
    drawPixels(scene, 'death-shade', 128, 72, (x, y) => {
        const distance = Math.hypot((x - 63.5) / 64, (y - 35.5) / 36);
        const dark = Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp((distance - 0.12) / 0.75, 0, 1));
        return [14, 4, 8, Math.round(60 + 180 * dark)];
    }).setFilter(Phaser.Textures.FilterMode.LINEAR);
}

// Runs on top of the game, which stays visible behind it.
export class DeathScene extends Phaser.Scene {
    constructor() {
        super({ key: SCENE_KEYS.DEATH_SCENE });
    }

    create({ score, money }) {
        createShade(this);
        this.ready = false;   // the player may still be hammering keys from the fight
        this.leaving = false;
        this.pressed = null;
        const { width, height } = this.scale;
        const middle = width / 2;

        // also keeps taps away from the game underneath
        const shade = this.add.image(0, 0, 'death-shade').setOrigin(0).setDisplaySize(width, height).setInteractive();
        this.appear([shade], 0, 1100);

        this.createTitle(middle, 136);

        const stats = [
            addText(this, middle - 24, 404, `Score  ${score}`, 24, CREAM, TITLE_FONT, { stroke: OUTLINE, strokeThickness: 5 }).setOrigin(1, 0.5),
            this.add.rectangle(middle, 404, 2, 22, 0xd4af37, 0.7),
            addText(this, middle + 24, 404, `Gold  ${money}`, 24, GOLD, TITLE_FONT, { stroke: OUTLINE, strokeThickness: 5 }).setOrigin(0, 0.5),
        ];
        this.appear(stats, STATS_AT, 500);

        this.createButtons(middle, 480);
        this.time.delayedCall(BUTTONS_AT + 200, () => { this.ready = true; });
    }

    // Fades things in, from nothing to how they are now.
    appear(targets, delay, duration) {
        for (const target of targets) {
            const { alpha } = target;
            target.setAlpha(0);
            this.tweens.add({ targets: target, alpha, delay, duration, ease: 'Sine.easeOut' });
        }
    }

    createTitle(x, y) {
        const title = addText(this, x, y, 'You Died', 96, '#ffffff', TITLE_FONT, {
            fontStyle: 'bold', stroke: OUTLINE, strokeThickness: 10, padding: { x: 8, bottom: 8 },
        }).setOrigin(0.5);
        title.setShadow(0, 5, '#0a0204', 0, true, true);
        const blood = title.context.createLinearGradient(0, title.height * 0.2, 0, title.height * 0.8);
        blood.addColorStop(0, '#ff8d78');
        blood.addColorStop(0.45, '#d63a35');
        blood.addColorStop(1, '#7d1826');
        title.setFill(blood);

        title.setAlpha(0).setScale(1.12);
        this.tweens.add({ targets: title, alpha: 1, scale: 1, delay: TITLE_AT, duration: 900, ease: 'Cubic.easeOut' });
    }

    createButtons(middle, y) {
        const options = [['Try Again', SCENE_KEYS.MAIN_SCENE], ['Main Menu', SCENE_KEYS.MAINMENU_SCENE]];
        this.buttons = options.map(([name, target], i) => {
            const box = this.add.rectangle(middle + (i ? 126 : -126), y, 228, 56).setInteractive({ useHandCursor: true });
            const label = addText(this, box.x, y, name, 24, CREAM, TITLE_FONT).setOrigin(0.5);
            box.on('pointerover', () => this.select(i));
            // needs a press and a release here, so a tap left over from the fight does nothing
            box.on('pointerdown', () => { this.select(i); this.pressed = this.ready ? i : null; });
            box.on('pointerup', () => {
                if (this.pressed === i) this.leave(target);
                this.pressed = null;
            });
            return { box, label, target };
        });
        this.select(0);
        this.appear(this.buttons.flatMap(({ box, label }) => [box, label]), BUTTONS_AT, 400);

        const onKey = (names, action) => names.forEach(name => this.input.keyboard.on('keydown-' + name, event => {
            if (!event.repeat && this.ready) action();
        }));
        onKey(['LEFT', 'A', 'UP', 'W'], () => this.select(0));
        onKey(['RIGHT', 'D', 'DOWN', 'S'], () => this.select(1));
        onKey(['ENTER', 'SPACE'], () => this.leave(this.buttons[this.selected].target));
    }

    select(index) {
        if (this.leaving) return;
        this.selected = index;
        this.buttons.forEach(({ box, label }, i) => {
            const chosen = i === index;
            box.setFillStyle(chosen ? 0x8b5a2b : 0x3d2616).setStrokeStyle(3, chosen ? 0xd4af37 : 0x24150c);
            label.setColor(chosen ? CREAM : MUTED);
        });
    }

    leave(target) {
        if (this.leaving) return;
        this.leaving = true;
        this.cameras.main.fadeOut(350, 0, 0, 0);
        this.scene.get(SCENE_KEYS.MAIN_SCENE).cameras.main.fadeOut(350, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => {
            this.scene.stop(SCENE_KEYS.MAIN_SCENE);
            this.scene.start(target);
        });
    }
}
