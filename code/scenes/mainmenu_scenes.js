import Phaser from "../lib/phaser.js";
import { SCENE_KEYS } from "./scene-keys.js";
import { drawPixels } from "./combat.js";
import { addControls, addPanel, addText, CREAM, MUTED, TITLE_FONT } from "./panel.js";

const CREATORS = ['Krishaay', 'Yogita', 'Aartha', 'Samia'];

// ---- Look ---------------------------------------------------------------------
const LEFT = 84;                  // where the title and menu start
const MENU_TOP = 296, ROW = 58;
const OUTLINE = '#22132b';        // dark plum from the background picture
const WINDOWS = [[646, 197, 5, 12], [671, 202, 3, 26], [705, 190, 5, 16], [612, 259, 4, 18]]; // in the castle
const BIRDS_EVERY = 14000;        // ms between flocks

function createTextures(scene) {
    if (scene.textures.exists('menu-shade')) return;
    // darkens the left side, so the text is easy to read
    drawPixels(scene, 'menu-shade', 620, 1, x => [24, 12, 32, Math.round(205 * Math.pow(1 - x / 620, 1.3))]);
    drawPixels(scene, 'menu-leaf', 3, 3, (x, y) => (x + y === 0 || x + y === 4 ? null : [255, 255, 255, 255]));

    const colours = {
        o: [34, 19, 43, 255], g: [212, 175, 55, 255], y: [255, 226, 130, 255], r: [150, 52, 48, 255],
        w: [250, 250, 255, 255], s: [168, 180, 204, 255],
    };
    const sword = [
        '.....ooo..............',
        '.....ogo..............',
        'ooooooyoooooooooooooo.',
        'ogrrrryowwwwwwwwwwwwwo',
        'ogrrrrgosssssssssssso.',
        'oooooogoooooooooooooo.',
        '.....ogo..............',
        '.....ooo..............',
    ];
    drawPixels(scene, 'menu-sword', 22, 8, (x, y) => colours[sword[y][x]]);

    // two wing positions, side by side
    const bird = [
        'b.....b.........',
        'bb...bb.........',
        '.bb.bb...bbbbb..',
        '..bbb...bb.b.bb.',
        '...b....b.....b.',
    ];
    const birds = drawPixels(scene, 'menu-bird', 16, 5, (x, y) => (bird[y][x] === 'b' ? [58, 34, 66, 255] : null));
    birds.add(0, 0, 0, 0, 8, 5);
    birds.add(1, 0, 8, 0, 8, 5);
}

export class MainMenuScene extends Phaser.Scene {
    constructor() {
        super({
            key: SCENE_KEYS.MAINMENU_SCENE,
        });
    }

    create() {
        createTextures(this);
        this.panel = null;
        this.leaving = false;
        this.pressed = null;
        this.birds = [];
        this.nextBirds = 1500;

        this.createBackground();
        this.createTitle();
        this.createMenu();
        this.createKeys();
        this.cameras.main.fadeIn(600, 20, 10, 26);
    }

    createBackground() {
        const { width, height } = this.scale;
        this.add.image(0, 0, "menu_bg").setOrigin(0).setDisplaySize(width, height);

        // candle light in the castle windows
        WINDOWS.forEach(([x, y, w, h], i) => {
            const light = this.add.rectangle(x, y, w, h, 0xffc65c).setOrigin(0).setAlpha(0.45);
            this.tweens.add({
                targets: light, alpha: 0.9, duration: 900 + i * 370, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
            });
        });

        // sunlight glinting on the water
        let glints = 0;
        for (let tries = 0; tries < 400 && glints < 26; tries++) {
            const x = Phaser.Math.Between(400, 880), y = Phaser.Math.Between(436, 548);
            const colour = this.textures.getPixel(x, y, 'menu_bg');
            if (!colour || colour.red < 225 || colour.green < 195) continue; // only on the bright water
            glints++;
            const glint = this.add.rectangle(x, y, Phaser.Math.Between(3, 9) * 2, 2, 0xfffbe0).setAlpha(0);
            this.tweens.add({
                targets: glint, alpha: 0.9, duration: Phaser.Math.Between(500, 1100), yoyo: true, repeat: -1,
                delay: Phaser.Math.Between(0, 4000), repeatDelay: Phaser.Math.Between(800, 3500),
            });
        }

        this.birdLayer = this.add.container(0, 0);

        // leaves blowing in from the right
        this.add.particles(0, 0, 'menu-leaf', {
            x: { min: 200, max: width + 300 },
            y: -10,
            speedX: { min: -70, max: -25 },
            speedY: { min: 22, max: 50 },
            scale: { min: 1.4, max: 2.6 },
            rotate: { start: 0, end: 540 },
            tint: [0xb8322a, 0x8a2436, 0x5e2347, 0xd9512f],
            alpha: { start: 0.95, end: 0.5 },
            lifespan: 20000,
            frequency: 320,
            advance: 16000, // already falling when the menu opens
        });

        this.add.image(0, 0, 'menu-shade').setOrigin(0).setDisplaySize(620, height);
    }

    createTitle() {
        const small = addText(this, LEFT + 4, 84, 'The Rise of', 36, CREAM, TITLE_FONT, { stroke: OUTLINE, strokeThickness: 6 });
        const big = addText(this, LEFT - 4, 116, 'Gurt', 124, '#ffffff', TITLE_FONT, {
            fontStyle: 'bold', stroke: OUTLINE, strokeThickness: 12, padding: { right: 8, bottom: 6 },
        });
        big.setShadow(0, 6, '#120818', 0, true, true);
        const shine = big.context.createLinearGradient(0, big.height * 0.2, 0, big.height * 0.8);
        shine.addColorStop(0, '#fff3b8');
        shine.addColorStop(0.45, '#f0c24a');
        shine.addColorStop(0.55, '#c98a24');
        shine.addColorStop(1, '#8f4f1c');
        big.setFill(shine);

        // gold line with a diamond under the title
        const line = this.add.graphics();
        const y = 264, length = 300;
        line.fillStyle(0x22132b).fillRect(LEFT - 2, y - 2, length + 4, 6);
        line.fillStyle(0xd4af37).fillRect(LEFT, y, length, 2);
        line.fillStyle(0x22132b).fillPoints([[-11, 1], [0, -10], [11, 1], [0, 12]].map(([dx, dy]) => ({ x: LEFT + length / 2 + dx, y: y + dy })), true);
        line.fillStyle(0xf0c24a).fillPoints([[-7, 1], [0, -6], [7, 1], [0, 8]].map(([dx, dy]) => ({ x: LEFT + length / 2 + dx, y: y + dy })), true);

        for (const [piece, delay] of [[small, 200], [big, 350], [line, 550]]) {
            const home = piece.y;
            piece.setAlpha(0).y = home - 14;
            this.tweens.add({ targets: piece, alpha: 1, y: home, delay, duration: 600, ease: 'Cubic.easeOut' });
        }
    }

    createMenu() {
        const options = [
            ['Play', () => this.play()],
            ['Controls', () => this.openPanel('Controls', 420, 320, ({ left, top }) => addControls(this, left + 60, top + 94))],
            ['Credits', () => this.openPanel('Credits', 420, 320, ({ top }) => [
                addText(this, this.scale.width / 2, top + 92, 'Created by', 17, MUTED).setOrigin(0.5),
                ...CREATORS.map((name, i) =>
                    addText(this, this.scale.width / 2, top + 136 + i * 42, name, 26, CREAM, TITLE_FONT).setOrigin(0.5)),
            ])],
        ];
        if (this.sys.game.device.fullscreen.available) {
            options.push(['Fullscreen', () => this.scale.toggleFullscreen()]);
        }

        this.glow = this.add.image(0, 0, 'menu-shade').setOrigin(0, 0.5).setDisplaySize(330, 46).setTintFill(0xe0912f).setAlpha(0.55);
        this.sword = this.add.image(0, 0, 'menu-sword').setScale(2);
        this.tweens.add({ targets: this.sword, x: '+=5', duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

        this.items = options.map(([name, action], i) => {
            const y = MENU_TOP + ROW / 2 + i * ROW;
            const label = addText(this, LEFT, y, name, 34, CREAM, TITLE_FONT, { stroke: OUTLINE, strokeThickness: 6 }).setOrigin(0, 0.5);
            // the whole row can be clicked, not just the letters
            const area = this.add.rectangle(LEFT - 70, y, 400, ROW, 0, 0).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
            area.on('pointerover', () => this.select(i));
            // needs a press and a release here, so a tap that began on another screen does nothing
            area.on('pointerdown', () => { this.select(i); this.pressed = i; });
            area.on('pointerup', () => {
                if (this.pressed === i) this.choose(i);
                this.pressed = null;
            });

            label.setAlpha(0);
            this.tweens.add({ targets: label, alpha: 1, delay: 650 + i * 90, duration: 350 });
            return { label, action, y };
        });
        this.selected = -1;
        this.select(0);

        const fullscreen = this.items.find(({ label }) => label.text === 'Fullscreen');
        if (fullscreen) {
            const update = () => fullscreen.label.setText(this.scale.isFullscreen ? 'Leave Fullscreen' : 'Fullscreen');
            update();
            this.scale.on('enterfullscreen', update);
            this.scale.on('leavefullscreen', update);
            this.events.once('shutdown', () => {
                this.scale.off('enterfullscreen', update);
                this.scale.off('leavefullscreen', update);
            });
        }
    }

    createKeys() {
        const onKey = (names, action) => names.forEach(name => this.input.keyboard.on('keydown-' + name, event => {
            if (!event.repeat) action();
        }));
        const move = step => {
            if (!this.panel) this.select((this.selected + step + this.items.length) % this.items.length);
        };
        onKey(['UP', 'W'], () => move(-1));
        onKey(['DOWN', 'S'], () => move(1));
        onKey(['ENTER', 'SPACE'], () => this.panel ? this.closePanel() : this.choose(this.selected));
        onKey(['ESC'], () => this.closePanel());
    }

    select(index) {
        if (index === this.selected || this.leaving) return;
        this.selected = index;
        this.items.forEach(({ label }, i) => {
            label.setColor(i === index ? '#ffe08a' : CREAM);
            this.tweens.killTweensOf(label);
            this.tweens.add({ targets: label, x: LEFT + (i === index ? 12 : 0), alpha: 1, duration: 120, ease: 'Cubic.easeOut' });
        });
        const { y } = this.items[index];
        this.glow.setPosition(LEFT - 70, y);
        this.sword.setPosition(LEFT - 40, y + 2);
    }

    choose(index) {
        if (this.leaving || this.panel) return;
        this.items[index].action();
    }

    play() {
        this.leaving = true;
        this.cameras.main.fadeOut(350, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(SCENE_KEYS.MAIN_SCENE));
    }

    // addContent gets the panel's edges and returns what it put on the panel
    openPanel(title, width, height, addContent) {
        const panel = addPanel(this, width, height, title);
        panel.backdrop.setInteractive().on('pointerdown', () => this.closePanel());
        const closeX = panel.left + width - 30, closeY = panel.top + 29;
        const cross = addText(this, closeX, closeY, '✕', 26, CREAM).setOrigin(0.5);

        this.panel = this.add.container(0, 0, [...panel.pieces, ...addContent(panel), cross]).setAlpha(0);
        this.tweens.add({ targets: this.panel, alpha: 1, duration: 120 });
    }

    closePanel() {
        if (!this.panel) return;
        this.tweens.killTweensOf(this.panel);
        this.panel.destroy(); // also destroys everything inside it
        this.panel = null;
    }

    update(time, delta) {
        this.nextBirds -= delta;
        if (this.nextBirds <= 0) {
            this.nextBirds = BIRDS_EVERY;
            const y = Phaser.Math.Between(50, 150);
            for (let i = 0; i < 5; i++) {
                const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1); // loose V shape
                const image = this.add.image(this.scale.width + 30 + Math.abs(row) * 26, y + row * 15, 'menu-bird', 0).setScale(2);
                this.birdLayer.add(image);
                this.birds.push({ image, flap: Math.random() * 300, speed: 0.055 + Math.random() * 0.006 });
            }
        }
        this.birds = this.birds.filter(bird => {
            bird.flap += delta;
            bird.image.x -= bird.speed * delta;
            bird.image.setFrame(Math.floor(bird.flap / 180) % 2);
            if (bird.image.x > -30) return true;
            bird.image.destroy();
            return false;
        });
    }
}
