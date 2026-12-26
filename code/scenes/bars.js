import { drawPixels } from "./combat.js";

// ---- Look ---------------------------------------------------------------------
// Positions are on the screen. x, y is the top left corner of the bar's inside.
const HEALTH = { x: 214, y: 111, width: 176, height: 14, notches: 4 };
const STAMINA = { x: 214, y: 134, width: 140, height: 8, notches: 4 };
const LOW_HEALTH = 0.3;    // the heart beats below this
const LOW_STAMINA = 0.25;
const DEPTH = 10000000010;

// [light, main, dark] shades of each fill
const GREEN = [0x9be36b, 0x55b33f, 0x2f7a35];
const AMBER = [0xffdf7a, 0xe8a530, 0xa8661c];
const RED = [0xff8d78, 0xd63a35, 0x8c1f2c];
const BLUE = [0x9deaf5, 0x3fb2d6, 0x24709c];

function createIcons(scene) {
    if (scene.textures.exists('hud-heart')) return;
    const colours = {
        o: [36, 18, 22, 255], r: [214, 52, 58, 255], d: [146, 28, 46, 255], w: [255, 176, 168, 255],
        y: [255, 214, 84, 255], a: [224, 142, 38, 255],
    };
    const make = (key, art) => drawPixels(scene, key, art[0].length, art.length, (x, y) => colours[art[y][x]]);
    make('hud-heart', [
        '..ooo...ooo..',
        '.orrro.orrro.',
        'orwwrrorrrrdo',
        'orwrrrrrrrrdo',
        'orrrrrrrrrrdo',
        'orrrrrrrrrrdo',
        '.orrrrrrrrdo.',
        '..orrrrrrdo..',
        '...orrrrdo...',
        '....orrdo....',
        '.....odo.....',
        '......o......',
    ]);
    make('hud-bolt', [
        '....oooo.',
        '...oyyao.',
        '..oyyao..',
        '.oyyaooo.',
        'oyyyyyyao',
        'oooyyyao.',
        '..oyyao..',
        '.oyyao...',
        '.oyao....',
        'oyao.....',
        'ooo......',
    ]);
}

// Health and stamina bars in the corner of the screen.
export class PlayerBars {
    constructor(scene) {
        this.scene = scene;
        createIcons(scene);

        const pin = piece => piece.setScrollFactor(0);
        this.graphics = pin(scene.add.graphics()).setDepth(DEPTH);
        this.heart = pin(scene.add.image(201, 118, 'hud-heart')).setScale(1.5).setDepth(DEPTH + 10);
        this.bolt = pin(scene.add.image(201, 139, 'hud-bolt')).setScale(1.2).setDepth(DEPTH + 10);
        this.number = pin(scene.add.text(HEALTH.x + HEALTH.width / 2, HEALTH.y + HEALTH.height / 2, '', {
            fontFamily: 'Arial', fontStyle: 'bold', fontSize: '11px', color: '#ffffff', stroke: '#1c100a', strokeThickness: 3,
        })).setOrigin(0.5).setResolution(scene.cameras.main.zoom).setDepth(DEPTH + 10);

        this.health = this.shownHealth = this.lostHealth = 1;
        this.stamina = this.shownStamina = 1;
        this.holdLoss = 0;  // ms before the lost part starts to shrink
        this.hitFlash = 0;  // ms left of each flash
        this.noFlash = 0;
        this.beat = 0;
        this.drawn = '';
    }

    setHealth(value, max) {
        const ratio = Math.min(1, Math.max(0, value / max));
        if (ratio < this.health) {
            this.holdLoss = 350;
            this.hitFlash = 140;
        }
        this.health = ratio;
        this.number.setText(`${Math.ceil(value)} / ${max}`);
    }

    setStamina(value, max) {
        this.stamina = Math.min(1, Math.max(0, value / max));
    }

    // Blinks the stamina bar when there isn't enough for a swing.
    noStamina() {
        this.noFlash = 300;
    }

    update(delta) {
        const approach = (from, to, time) => Math.abs(to - from) < 0.002 ? to : from + (to - from) * (1 - Math.exp(-delta / time));
        // damage shows at once and leaves a pale part behind; healing fills up smoothly
        this.shownHealth = this.health < this.shownHealth ? this.health : approach(this.shownHealth, this.health, 120);
        this.holdLoss = Math.max(0, this.holdLoss - delta);
        if (this.lostHealth <= this.shownHealth) this.lostHealth = this.shownHealth;
        else if (this.holdLoss === 0) this.lostHealth = approach(this.lostHealth, this.shownHealth, 130);
        this.shownStamina = approach(this.shownStamina, this.stamina, 60);
        this.hitFlash = Math.max(0, this.hitFlash - delta);
        this.noFlash = Math.max(0, this.noFlash - delta);

        const low = this.health > 0 && this.health <= LOW_HEALTH;
        this.beat = low ? (this.beat + delta) % 700 : 0;
        const pulse = low ? Math.max(0, Math.sin(this.beat / 700 * Math.PI * 2)) : 0;
        this.heart.setScale(1.5 + pulse * 0.3 + this.hitFlash / 140 * 0.3);

        this.draw(low && pulse > 0.5);
    }

    draw(pulsing) {
        const pixels = (bar, ratio) => ratio > 0 ? Math.max(1, Math.round(bar.width * ratio)) : 0;
        const health = pixels(HEALTH, this.shownHealth);
        const lost = pixels(HEALTH, this.lostHealth);
        const stamina = pixels(STAMINA, this.shownStamina);
        const flash = this.hitFlash > 0;
        const refused = this.noFlash > 0 && Math.floor(this.noFlash / 75) % 2 === 1;

        // only redraw when something on the bars really changed
        const state = [health, lost, stamina, flash, refused, pulsing].join();
        if (state === this.drawn) return;
        this.drawn = state;

        this.graphics.clear();
        const healthColour = this.health > 0.5 ? GREEN : this.health > LOW_HEALTH ? AMBER : RED;
        this.drawBar(HEALTH, health, healthColour, lost, flash || pulsing ? 0xffe9d6 : 0xd4af37);
        this.drawBar(STAMINA, stamina, this.stamina > LOW_STAMINA ? BLUE : AMBER, 0, refused ? 0xff6a55 : 0xd4af37);
    }

    drawBar({ x, y, width, height, notches }, filled, [light, main, dark], lost, trim) {
        const g = this.graphics;
        // frame with cut corners: dark edge, metal trim, dark inside
        const frame = (colour, grow) => g.fillStyle(colour)
            .fillRect(x - grow, y - grow + 1, width + grow * 2, height + grow * 2 - 2)
            .fillRect(x - grow + 1, y - grow, width + grow * 2 - 2, height + grow * 2);
        frame(0x1c100a, 3);
        frame(trim, 2);
        frame(0x1c100a, 1);
        g.fillStyle(0x33221a).fillRect(x, y, width, height);
        g.fillStyle(0x24160f).fillRect(x, y, width, 2);

        if (lost > filled) g.fillStyle(0xffe2b8).fillRect(x + filled, y, lost - filled, height);
        if (filled > 0) {
            const shade = Math.max(2, Math.round(height * 0.3));
            g.fillStyle(main).fillRect(x, y, filled, height);
            g.fillStyle(light).fillRect(x, y + 1, filled, Math.max(1, shade - 1));
            g.fillStyle(dark).fillRect(x, y + height - shade, filled, shade);
            if (filled < width) g.fillStyle(0xffffff, 0.75).fillRect(x + filled - 1, y, 1, height);
        }
        g.fillStyle(0x1c100a, 0.45);
        for (let i = 1; i < notches; i++) g.fillRect(x + Math.round(width * i / notches), y, 1, height);
    }
}
