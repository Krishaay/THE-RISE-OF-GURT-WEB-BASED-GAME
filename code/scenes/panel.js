// The wood and gold panel used by the main menu and the pause menu.
export const GOLD = '#d4af37', CREAM = '#f3e6cc', MUTED = '#c2a888';
export const TITLE_FONT = 'Cinzel, serif';
export const BODY_FONT = 'Georgia, serif';

const KEYBOARD = [
    ['WASD / Arrows', 'Move'], ['Shift', 'Sprint'], ['Space', 'Attack'], ['F', 'Bow: hold, let go'],
    ['Q', 'Drink potion'], ['E', 'Talk to shopkeepers'], ['Esc / P', 'Pause'],
];
const TOUCH = [
    ['Left side', 'Drag to move'], ['⚡', 'Sprint'], ['⚔', 'Attack'], ['🏹', 'Bow: hold, let go'],
    ['🧪', 'Drink potion'], ['💬', 'Talk to shopkeepers'],
];

export function addText(scene, x, y, value, size, color, font = BODY_FONT, extra = {}) {
    return scene.add.text(x, y, value, { fontFamily: font, fontSize: size + 'px', color, ...extra });
}

// Draws a panel in the middle of the screen over a dark backdrop. Returns its edges and pieces.
export function addPanel(scene, width, height, title) {
    const screen = scene.scale;
    const left = (screen.width - width) / 2, top = (screen.height - height) / 2;

    const backdrop = scene.add.rectangle(screen.width / 2, screen.height / 2, screen.width, screen.height, 0x000000, 0.6);
    const box = scene.add.graphics();
    box.fillStyle(0x1c100a).fillRect(left - 6, top - 6, width + 12, height + 12);
    box.fillStyle(0xd4af37).fillRect(left - 3, top - 3, width + 6, height + 6);
    box.fillStyle(0x3d2616).fillRect(left, top, width, height);
    box.fillStyle(0x452c1a);
    for (let y = top + 60; y < top + height; y += 64) box.fillRect(left, y, width, Math.min(32, top + height - y));
    box.fillStyle(0x6b4226).fillRect(left, top, width, 58);
    box.fillStyle(0xd4af37).fillRect(left, top + 58, width, 3);
    const heading = addText(scene, screen.width / 2, top + 30, title, 32, GOLD, TITLE_FONT, { stroke: '#1c100a', strokeThickness: 4 })
        .setOrigin(0.5);

    return { left, top, box, backdrop, pieces: [backdrop, box, heading] };
}

// The list of keys, or of on-screen buttons on a phone.
export function addControls(scene, x, y) {
    const list = scene.sys.game.device.input.touch ? TOUCH : KEYBOARD;
    return list.flatMap(([key, action], i) => [
        addText(scene, x, y + i * 32, key, 16, CREAM).setOrigin(0, 0.5),
        addText(scene, x + 136, y + i * 32, action, 16, MUTED).setOrigin(0, 0.5),
    ]);
}
