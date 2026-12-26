// ---- Tuning -----------------------------------------------------------------
const POTION_PRICE = 3;
const MAX_POTIONS = 5;
const BOW_PRICE = 50;
const ARROW_PRICE = 2;
const MAX_ARROWS = 20;
const POTION_FRAME = 146, BOW_FRAME = 99; // in items_ui.png

const POTION_LINES = {
    welcome: "Welcome, traveller! It's dangerous past the gates. Best be prepared.",
    bought: ["A fine choice!", "Drink it before you need it, not after.", "Pleasure doing business."],
    full: "Your bag is full, friend. Come back when you've used some.",
    poor: "Short on gold? The skeletons up the road carry plenty.",
};

const SMITH_LINES = {
    welcome: "Steel's all spoken for. But I've a fine bow, if you can keep your distance.",
    bow: "Hold it steady, draw it full, and let go. You'll want arrows, too.",
    arrows: ["Sharp enough to split a skull.", "Make each one count.", "Straight as they come."],
    full: "Your quiver's full. Go and empty it into something.",
    poor: "No coin, no iron. Come back when your purse is heavier.",
    owned: "You've already got my best bow. Look after it.",
    noBow: "Arrows are no use without a bow, friend.",
};

// ---- What each shop sells ------------------------------------------------------
// owned / give work on the scene. problem returns why it can't be bought, if anything.
const SHOPS = {
    potions: {
        title: 'Potion Shop',
        welcome: POTION_LINES.welcome,
        poor: POTION_LINES.poor,
        portrait: scene => scene.add.image(0, 0, 'shopkeeper', 1),
        theme: {
            edge: 0x1c100a, trim: 0xd4af37, body: 0x3d2616, plank: 0x452c1a, bar: 0x6b4226, card: 0x24150c,
            portrait: 0x6f7f63, speech: 0xf3e6cc, speechText: '#3a2415', title: '#d4af37', muted: '#c2a888',
        },
        items: [{
            name: 'Health Potion',
            price: POTION_PRICE,
            max: MAX_POTIONS,
            icon: ['items', POTION_FRAME],
            effect: scene => `Restores ${scene.potionHealAmount} health`,
            hint: touch => touch ? 'Tap 🧪 to drink' : 'Press Q to drink',
            owned: scene => scene.potionCount,
            give: (scene, count) => { scene.potionCount += count; scene.updatePotionUI(); },
            problem: scene => scene.potionCount >= MAX_POTIONS ? ['Bag is full', POTION_LINES.full] : null,
            thanks: POTION_LINES.bought,
        }],
    },
    smith: {
        title: 'Blacksmith',
        welcome: SMITH_LINES.welcome,
        poor: SMITH_LINES.poor,
        // the blacksmith is part of the map, so borrow his tile from the tileset
        portrait: scene => {
            const texture = scene.textures.get('hyptosis');
            if (!texture.has('smith')) texture.add('smith', 0, 544, 3488, 32, 32);
            return scene.add.image(0, 0, 'hyptosis', 'smith');
        },
        theme: {
            edge: 0x121417, trim: 0xa9b3bf, body: 0x33373d, plank: 0x3a3f46, bar: 0x555c66, card: 0x1c1f23,
            portrait: 0x6d747e, speech: 0xe4e8ec, speechText: '#24282d', title: '#e6edf5', muted: '#a4adb8',
        },
        items: [{
            name: 'Hunting Bow',
            price: BOW_PRICE,
            max: 1,
            icon: ['items', BOW_FRAME],
            effect: () => 'Strikes from afar',
            hint: touch => touch ? 'Hold 🏹, let go to shoot' : 'Hold F, let go to shoot',
            owned: scene => scene.bow.owned ? 1 : 0,
            ownedLabel: count => count ? 'Owned' : 'Not owned',
            give: scene => { scene.bow.owned = true; scene.updateArrowUI(); },
            problem: scene => scene.bow.owned ? ['Owned', SMITH_LINES.owned] : null,
            thanks: [SMITH_LINES.bow],
        }, {
            name: 'Arrow',
            price: ARROW_PRICE,
            max: MAX_ARROWS,
            fill: true, // can be bought in bulk
            icon: ['arrow'],
            effect: () => 'One shot each',
            hint: () => `Carry up to ${MAX_ARROWS}`,
            owned: scene => scene.bow.arrows,
            ownedLabel: count => `${count} / ${MAX_ARROWS}`,
            give: (scene, count) => { scene.bow.arrows += count; scene.updateArrowUI(); },
            problem: scene => !scene.bow.owned ? ['Needs a bow', SMITH_LINES.noBow]
                : scene.bow.arrows >= MAX_ARROWS ? ['Quiver full', SMITH_LINES.full] : null,
            thanks: SMITH_LINES.arrows,
        }],
    },
};

// ---- Look ---------------------------------------------------------------------
const WIDTH = 420, CARD_HEIGHT = 66, CARD_GAP = 6;
const DEPTH = 1000000000000010;
const GOLD = '#d4af37', CREAM = '#f3e6cc', RED = '#ff8a75';
const TITLE_FONT = 'Cinzel, serif';
const BODY_FONT = 'Georgia, serif';

export class ShopMenu {
    constructor(scene) {
        this.scene = scene;
        this.menu = null;

        const onKey = (name, action) => scene.input.keyboard.on('keydown-' + name, event => {
            if (!event.repeat) action();
        });
        onKey('E', () => {
            if (this.isOpen) this.close();
            else if (scene.nearShop) this.open(scene.nearShop);
        });
        onKey('ESC', () => this.close());
        onKey('SPACE', () => this.buy());
        onKey('ENTER', () => this.buy());
        onKey('F', () => this.buy(true));
        for (const name of ['UP', 'W']) onKey(name, () => this.select(this.selected - 1));
        for (const name of ['DOWN', 'S']) onKey(name, () => this.select(this.selected + 1));
    }

    get isOpen() {
        return this.menu !== null;
    }

    get item() {
        return this.shop.items[this.selected];
    }

    open(name) {
        const { scene } = this;
        if (this.isOpen || scene.player.dead) return;
        const camera = scene.cameras.main;
        const touch = scene.isMobile;
        const shop = this.shop = SHOPS[name];
        const { theme, items } = shop;
        const height = 178 + items.length * (CARD_HEIGHT + CARD_GAP);

        // everything below is placed relative to the middle of the screen
        const left = -WIDTH / 2, top = -height / 2, right = WIDTH / 2, bottom = height / 2;
        const content = [];
        const add = piece => { content.push(piece); return piece; };
        const text = (x, y, value, size, color, font = BODY_FONT, extra = {}) =>
            add(scene.add.text(x, y, value, { fontFamily: font, fontSize: size + 'px', color, ...extra })
                .setResolution(camera.zoom)); // stays sharp when the camera is zoomed in
        const tapArea = (x, y, w, h, action, cursor = true) =>
            add(scene.add.rectangle(x, y, w, h, 0, 0)).setInteractive({ useHandCursor: cursor }).on('pointerdown', action);

        // dark backdrop: tap outside the panel to close
        add(scene.add.rectangle(0, 0, camera.width, camera.height, 0x000000, 0.55)).setInteractive()
            .on('pointerdown', () => this.close());

        const panel = add(scene.add.graphics());
        panel.fillStyle(theme.edge).fillRect(left - 4, top - 4, WIDTH + 8, height + 8);
        panel.fillStyle(theme.trim).fillRect(left - 2, top - 2, WIDTH + 4, height + 4);
        panel.fillStyle(theme.body).fillRect(left, top, WIDTH, height);
        panel.fillStyle(theme.plank);
        for (let y = top + 40; y < bottom; y += 42) panel.fillRect(left, y, WIDTH, Math.min(20, bottom - y));
        panel.fillStyle(theme.bar).fillRect(left, top, WIDTH, 38);
        panel.fillStyle(theme.trim).fillRect(left, top + 38, WIDTH, 2);
        panel.fillStyle(theme.trim).fillRect(left + 14, top + 52, 64, 64);
        panel.fillStyle(theme.portrait).fillRect(left + 16, top + 54, 60, 60);
        panel.fillStyle(theme.speech).fillRect(left + 92, top + 52, WIDTH - 106, 64);
        panel.fillTriangle(left + 93, top + 76, left + 93, top + 92, left + 83, top + 84);
        // swallow taps on the panel so they don't reach the backdrop
        tapArea(0, 0, WIDTH, height, () => {}, false);

        text(0, top + 19, shop.title, 21, theme.title, TITLE_FONT, { stroke: '#14100c', strokeThickness: 3 }).setOrigin(0.5);
        add(shop.portrait(scene)).setPosition(left + 46, top + 84).setScale(1.75);
        this.speech = text(left + 104, top + 84, '', 14, theme.speechText, BODY_FONT, { wordWrap: { width: WIDTH - 130 } }).setOrigin(0, 0.5);

        this.cards = items.map((item, index) => {
            const y = top + 128 + index * (CARD_HEIGHT + CARD_GAP);
            const middle = y + CARD_HEIGHT / 2;
            const back = add(scene.add.rectangle(0, middle, WIDTH - 28, CARD_HEIGHT, theme.card));
            if (items.length > 1) {
                back.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.select(index));
            }
            add(scene.add.rectangle(left + 47, middle, 54, 54, theme.bar));
            const icon = add(scene.add.image(left + 47, middle, ...item.icon));
            if (item.icon[0] === 'arrow') icon.setAngle(-45).setScale(1.9);
            else icon.setScale(1.5);

            text(left + 86, y + 8, item.name, 17, CREAM, TITLE_FONT);
            text(left + 86, y + 32, item.effect(scene), 13, '#9fe08a');
            text(left + 86, y + 47, item.hint(touch), 11, theme.muted);

            // small stock: one picture per slot. Otherwise a number.
            const card = { back, icon, iconScale: icon.scale };
            if (item.ownedLabel) {
                card.count = text(right - 28, middle - 9, '', 15, CREAM, TITLE_FONT).setOrigin(1, 0.5);
                text(right - 42, middle + 11, String(item.price), 13, theme.muted).setOrigin(1, 0.5);
                add(scene.add.image(right - 33, middle + 11, 'coin').setScale(0.05));
            } else {
                text(right - 72, y + 16, 'In your bag', 12, theme.muted).setOrigin(0.5);
                card.slots = Array.from({ length: item.max }, (_, i) =>
                    add(scene.add.image(right - 72 + (i - (item.max - 1) / 2) * 24, y + 41, ...item.icon).setScale(0.75)));
            }
            return card;
        });

        add(scene.add.image(left + 28, bottom - 28, 'coin').setScale(0.09));
        this.gold = text(left + 42, bottom - 28, '', 17, CREAM).setOrigin(0, 0.5);

        this.buttons = [this.makeButton(add, text, bottom - 28, () => this.buy())];
        if (items.some(item => item.fill)) {
            this.buttons.push(this.makeButton(add, text, bottom - 28, () => this.buy(true)));
        }

        // a generous touch area around a small cross
        const closeArea = tapArea(right - 22, top + 19, 44, 38, () => this.close());
        const closeMark = text(right - 20, top + 19, '✕', 18, CREAM).setOrigin(0.5);
        closeArea.on('pointerover', () => closeMark.setColor(GOLD));
        closeArea.on('pointerout', () => closeMark.setColor(CREAM));

        if (!touch) {
            const hint = items.length > 1
                ? 'W / S: choose      Space: buy      F: fill up      E or Esc: close'
                : 'Space: buy      E or Esc: close';
            text(0, bottom + 16, hint, 12, CREAM).setOrigin(0.5);
        }

        this.menu = scene.add.container(camera.width / 2, camera.height / 2, content)
            .setDepth(DEPTH).setScrollFactor(0).setAlpha(0);
        // each piece needs this too, or its clickable area ends up somewhere else in the world
        this.menu.list.forEach(piece => piece.setScrollFactor(0));
        scene.tweens.add({ targets: this.menu, alpha: 1, duration: 120 });

        // start on the first thing that can still be bought
        const useful = items.findIndex(item => !item.problem(scene));
        this.selected = Math.max(0, useful);
        this.say(shop.welcome);
        this.refresh();
    }

    makeButton(add, text, y, action) {
        const { scene } = this;
        const button = {
            hovering: false,
            box: add(scene.add.rectangle(0, y, 180, 38, 0x4f7a3a)).setInteractive({ useHandCursor: true }),
            label: text(0, y, '', 16, CREAM, TITLE_FONT).setOrigin(0.5),
            coin: add(scene.add.image(0, y, 'coin').setScale(0.075)),
        };
        button.box.on('pointerdown', action);
        button.box.on('pointerover', () => { button.hovering = true; this.refresh(); });
        button.box.on('pointerout', () => { button.hovering = false; this.refresh(); });
        return button;
    }

    // x is the middle of the button
    drawButton(button, x, width, label, available) {
        button.x = x;
        this.scene.tweens.killTweensOf(button.box);
        button.box.setVisible(true).setPosition(x, button.box.y).setSize(width, 38)
            .setFillStyle(available ? (button.hovering ? 0x669a4c : 0x4f7a3a) : 0x4d4a48)
            .setStrokeStyle(2, available ? this.shop.theme.trim : 0x77736f);
        button.box.input.hitArea.setSize(width, 38);
        button.label.setVisible(true).setText(label).setColor(available ? CREAM : '#b3aaa0');
        button.label.x = available ? x - 11 : x;
        button.coin.setVisible(available).setX(button.label.x + button.label.width / 2 + 14);
    }

    close() {
        if (!this.isOpen) return;
        const { scene, menu } = this;
        scene.tweens.killTweensOf([menu, ...menu.list]);
        menu.destroy(); // also destroys everything inside it
        this.menu = null;
    }

    say(line) {
        this.speech.setText(line);
    }

    select(index) {
        if (!this.isOpen || !this.shop.items[index] || index === this.selected) return;
        this.selected = index;
        this.refresh();
    }

    // how many "fill up" would buy
    fillCount() {
        const { scene, item } = this;
        return Math.min(item.max - item.owned(scene), Math.floor(scene.money / item.price));
    }

    refresh() {
        const { scene, shop, item } = this;
        const problem = item.problem(scene);
        const poor = scene.money < item.price;

        this.gold.setText(`${scene.money} gold`).setColor(poor && !problem ? RED : CREAM);
        shop.items.forEach((entry, i) => {
            const card = this.cards[i];
            const owned = entry.owned(scene);
            if (shop.items.length > 1) card.back.setStrokeStyle(2, shop.theme.trim, i === this.selected ? 1 : 0);
            if (card.count) card.count.setText(entry.ownedLabel(owned));
            else card.slots.forEach((slot, n) => {
                if (n < owned) slot.clearTint().setAlpha(1);
                else slot.setTintFill(0x6b5a48).setAlpha(0.45);
            });
        });

        const [single, fill] = this.buttons;
        const label = problem ? problem[0] : poor ? `Need ${item.price} gold` : null;
        const count = item.fill && !label ? this.fillCount() : 0;
        const right = WIDTH / 2 - 14;
        if (fill && count > 1) {
            this.drawButton(single, right - 200, 112, `1 for ${item.price}`, true);
            this.drawButton(fill, right - 68, 136, `${count} for ${count * item.price}`, true);
        } else {
            this.drawButton(single, right - 90, 180, label || `Buy for ${item.price}`, !label);
            if (fill) [fill.box, fill.label, fill.coin].forEach(piece => piece.setVisible(false));
        }
    }

    // fill: buy as many as will fit or can be afforded
    buy(fill = false) {
        if (!this.isOpen || (fill && !this.item.fill)) return;
        const { scene, shop, item, selected } = this;
        const problem = item.problem(scene);

        if (problem || scene.money < item.price) {
            this.say(problem ? problem[1] : shop.poor);
            // shake the button to say no
            const button = this.buttons[0];
            scene.tweens.killTweensOf(button.box);
            button.box.x = button.x;
            scene.tweens.add({
                targets: button.box, x: button.x + 5, duration: 45, yoyo: true, repeat: 2,
                onComplete: () => { button.box.x = button.x; },
            });
            return;
        }

        const count = fill ? this.fillCount() : 1;
        scene.money -= item.price * count;
        item.give(scene, count);
        scene.updateMoneyText();
        this.say(item.thanks[(item.owned(scene) - 1) % item.thanks.length]);
        this.refresh();

        const card = this.cards[selected];
        const pops = [[card.icon, card.iconScale * 1.2, card.iconScale]];
        if (card.slots) pops.push([card.slots[item.owned(scene) - 1], 1.4, 0.75]);
        if (card.count) pops.push([card.count, 1.3, 1]);
        for (const [target, from, to] of pops) {
            scene.tweens.killTweensOf(target);
            target.setScale(from);
            scene.tweens.add({ targets: target, scale: to, duration: 220, ease: 'Back.easeOut' });
        }
    }
}
