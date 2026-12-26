import Phaser from "../lib/phaser.js";
import { SCENE_KEYS } from "./scene-keys.js";
import { addPanel, addControls, addText, BODY_FONT, CREAM, GOLD, TITLE_FONT } from "./panel.js";

const WIDTH = 640, HEIGHT = 380;

// Runs on top of the game while the game scene itself is paused.
export class PauseScene extends Phaser.Scene {
    constructor() {
        super({ key: SCENE_KEYS.PAUSE_SCENE });
    }

    create() {
        this.leaving = false;
        const { left, top, box: panel } = addPanel(this, WIDTH, HEIGHT, 'Paused');
        const text = (...args) => addText(this, ...args);

        panel.fillStyle(0x24150c).fillRect(left + 290, top + 82, WIDTH - 312, HEIGHT - 104);
        text(left + 310, top + 94, 'Controls', 20, GOLD, TITLE_FONT);
        addControls(this, left + 310, top + 142);

        const options = [['Resume', () => this.resumeGame()]];
        if (this.sys.game.device.fullscreen.available) options.push(['Fullscreen', () => this.scale.toggleFullscreen()]);
        options.push(['Main Menu', () => this.quit()]);
        this.buttons = options.map(([label, action], i) => {
            const box = this.add.rectangle(left + 146, top + 112 + i * 74, 240, 58, 0x6b4226)
                .setInteractive({ useHandCursor: true });
            box.on('pointerover', () => this.select(i));
            box.on('pointerup', action);
            return { box, action, label: text(box.x, box.y, label, 24, CREAM, TITLE_FONT, { align: 'center' }).setOrigin(0.5) };
        });
        this.warning = text(left + 146, top + HEIGHT - 48, '', 15, '#ff8a75', BODY_FONT, { align: 'center' }).setOrigin(0.5);
        this.select(0);

        const onKey = (names, action) => names.forEach(name => this.input.keyboard.on('keydown-' + name, event => {
            if (!event.repeat) action();
        }));
        const count = this.buttons.length;
        onKey(['UP', 'W'], () => this.select((this.selected + count - 1) % count));
        onKey(['DOWN', 'S'], () => this.select((this.selected + 1) % count));
        onKey(['ENTER', 'SPACE'], () => this.buttons[this.selected].action());
        onKey(['ESC', 'P'], () => this.resumeGame());
    }

    select(index) {
        if (index !== this.selected) this.askedToQuit = false;
        this.selected = index;
        this.refresh();
    }

    refresh() {
        this.buttons.forEach(({ box }, i) => {
            const chosen = i === this.selected;
            box.setFillStyle(chosen ? 0x8b5a2b : 0x5a3820).setStrokeStyle(3, chosen ? 0xd4af37 : 0x24150c);
        });
        this.buttons[this.buttons.length - 1].label.setText(this.askedToQuit ? 'Yes, quit' : 'Main Menu');
        this.warning.setText(this.askedToQuit ? 'Your gold and items will be lost.' : '');
    }

    resumeGame() {
        if (this.leaving) return;
        this.leaving = true;
        this.scene.resume(SCENE_KEYS.MAIN_SCENE);
        this.scene.stop();
    }

    // Leaving loses all progress, so it takes a second press.
    quit() {
        if (this.leaving) return;
        if (!this.askedToQuit) {
            this.askedToQuit = true;
            this.refresh();
            return;
        }
        this.leaving = true;
        this.scene.stop(SCENE_KEYS.MAIN_SCENE);
        this.scene.start(SCENE_KEYS.MAINMENU_SCENE);
    }
}
