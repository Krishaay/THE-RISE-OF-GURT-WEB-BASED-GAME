// Draws the player from moving parts instead of fixed frames: the head comes from the
// original art, and the coat, arms and legs are posed fresh every time. No Phaser in here,
// it only fills in pixels.
export const RIG_W = 48, RIG_H = 42;
const CENTRE = 24.5;      // where he stands, from the left
const GROUND = 40;        // the row just under his feet
const CHEST = 24.6;       // the row of his chest, where the sword swings from
const HEAD_ROWS = 13;     // rows of the original frame that are head
const SRC = 32;

const PURPLE = [111, 59, 129], DARK = [89, 43, 106], LIGHT = [131, 74, 150];
const CREAM = [255, 243, 226], CREAM_DARK = [212, 200, 184], SOLE = [156, 147, 135];
const SKIN = [250, 215, 178], GOLD = [255, 213, 0], LID = [122, 62, 40];

// Order of the views on the original sheet, by angle: right, downright, down, ... (clockwise)
const VIEW_FRAMES = [7, 13, 1, 16, 4, 19, 10, 22];
const ARM_SWING = 0.35;   // how far his arms swing: 0 = still, 1 = a lot
const FLAT = 0.55;        // how much the ground is squashed by the camera angle

// Half the width of the coat on each row, seen from the front and from the side.
const FRONT = [4.5, 5.5, 6, 6, 6, 6, 5.5, 5.5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5];
const SIDE = [3.5, 4.5, 5, 5, 5, 5, 4.8, 4.8, 5, 5.2, 5.6, 6, 6.2, 6.5, 6.8];
const COAT_ROWS = FRONT.length;

const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;

// Cuts the eight heads out of the original sheet. data: its pixels, sheetWidth pixels wide.
export function cutHeads(data, sheetWidth) {
    return VIEW_FRAMES.map(frame => {
        const left = (frame % 3) * SRC, top = Math.floor(frame / 3) * SRC;
        const pixels = [];
        for (let y = 0; y < HEAD_ROWS; y++) {
            for (let x = 0; x < SRC; x++) {
                const at = ((top + y) * sheetWidth + left + x) * 4;
                if (data[at + 3] < 128) continue;
                const colour = [data[at], data[at + 1], data[at + 2]];
                pixels.push({ x: x - 16, y, colour, eye: y >= 6 && (colour[0] < 160 || colour[2] > colour[1] + 25) });
            }
        }
        const lowestEye = Math.max(-1, ...pixels.filter(p => p.eye).map(p => p.y));
        for (const p of pixels) p.lid = p.eye && p.y === lowestEye;
        return pixels;
    });
}

// Where a foot is in its step. phase 0 = it touches the ground in front of him.
function step(phase, stride, lift, grounded) {
    phase -= Math.floor(phase);
    if (phase < grounded) return { forward: lerp(stride, -stride, phase / grounded), up: 0 };
    const t = (phase - grounded) / (1 - grounded);
    const ease = t * t * (3 - 2 * t);
    return { forward: lerp(-stride, stride, ease), up: lift * Math.sin(Math.PI * Math.pow(t, 0.75)) };
}

// pose:
//   angle            the way he faces, in radians (0 = right, clockwise)
//   phase            0 to 1, how far through a full step cycle (two steps)
//   gait             0 = standing still, 1 = full stride
//   run              0 = walking, 1 = running
//   leanX, leanY     pixels the head leans, on the screen
//   blink            true while his eyes are closed
// and for sword attacks:
//   legAngle         the way his feet point
//   headAngle        the way he looks
//   stance           pixels his feet are planted apart; its sign says which foot is in front
//   planted          0 = feet follow the step cycle, 1 = feet hold the stance
//   hold             0 = right hand hangs at his side, 1 = right hand is on the sword
//   handX, handY     where the sword's grip is, from the middle of his chest
//   behind           true when the sword is on the far side of him
export function drawPlayer(out, heads, pose) {
    out.fill(0);
    const { angle, phase, gait, run } = pose;
    // head, coat and arms all move by the same whole pixels, or they would wobble against each other
    const leanX = Math.round(pose.leanX), leanY = Math.round(pose.leanY);
    const { legAngle, headAngle, stance, planted, hold } = pose;
    const fx = Math.cos(angle), fy = Math.sin(angle); // forwards
    const sx = -fy, sy = fx;                          // his right-hand side
    const sideways = Math.abs(fx);
    const lx = Math.cos(legAngle), ly = Math.sin(legAngle);

    const put = (x, y, colour) => {
        x = Math.floor(x); y = Math.floor(y);
        if (x < 0 || y < 0 || x >= RIG_W || y >= RIG_H) return;
        const at = (y * RIG_W + x) * 4;
        out[at] = colour[0]; out[at + 1] = colour[1]; out[at + 2] = colour[2]; out[at + 3] = 255;
    };
    const filled = (x, y) => x >= 0 && y >= 0 && x < RIG_W && y < RIG_H && out[(y * RIG_W + x) * 4 + 3] > 0;
    // a thick line; onlyOver: colour just the pixels that are already drawn
    const limb = (a, b, radius, colour, onlyOver = false) => {
        const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy || 1;
        for (let y = Math.floor(Math.min(a.y, b.y) - radius); y <= Math.max(a.y, b.y) + radius; y++) {
            for (let x = Math.floor(Math.min(a.x, b.x) - radius); x <= Math.max(a.x, b.x) + radius; x++) {
                const t = Math.max(0, Math.min(1, ((x + 0.5 - a.x) * dx + (y + 0.5 - a.y) * dy) / length));
                if (Math.hypot(x + 0.5 - a.x - dx * t, y + 0.5 - a.y - dy * t) > radius) continue;
                if (!onlyOver || filled(x, y)) put(x, y, colour);
            }
        }
    };

    // ---- Legs
    // Short and sturdy, like the original art: the coat hides everything above the shins.
    const stride = lerp(3, 5.5, run) * gait;
    const lift = lerp(1.6, 3.4, run) * gait;
    const legs = [1, -1].map(side => {
        const foot = step(phase + (side > 0 ? 0 : 0.5), stride, lift, lerp(0.6, 0.45, run));
        const forward = lerp(foot.forward, stance * side, planted);
        const up = foot.up * (1 - planted);
        const apart = lerp(3, 2.6, run * gait) * side;
        const end = {
            x: CENTRE - ly * apart + lx * forward,
            // coming towards the camera or going away, a step shows mostly as the foot lifting
            y: GROUND - 2 - up + Math.min(0, (lx * apart * 0.5 + ly * forward) * 0.3),
        };
        const hip = { x: CENTRE - ly * apart * 0.9 + lx * forward * 0.25, y: GROUND - 7 };
        const bend = up * 0.5;
        const knee = { x: (hip.x + end.x) / 2 + lx * bend, y: (hip.y + end.y) / 2 };
        return { hip, knee, end, near: lx * side };
    }).sort((a, b) => a.near - b.near);
    legs.forEach(({ hip, knee, end }, i) => {
        const colour = i === 0 && Math.abs(lx) > 0.5 ? CREAM_DARK : CREAM;
        const toe = { x: end.x + lx * 1.6, y: end.y + 0.4 };
        limb(hip, knee, 1.9, colour);
        limb(knee, end, 1.9, colour);
        limb(end, toe, 1.6, colour);
        const y = Math.floor(end.y + 1.5);
        for (let x = Math.floor(Math.min(end.x, toe.x) - 2); x <= Math.max(end.x, toe.x) + 2; x++) {
            if (filled(x, y)) put(x, y, SOLE);
        }
    });

    // ---- Arms swing against the legs; running folds the elbows
    const top = GROUND - 19; // first row of the coat; his body stays level while his legs move
    const neckX = CENTRE + leanX, hipX = CENTRE;
    const arms = [1, -1].map(side => {
        const swing = Math.sin((phase + (side > 0 ? 0.75 : 0.25)) * TAU) * gait * ARM_SWING;
        const width = lerp(5.6, 5.2, sideways);
        const shoulder = {
            x: neckX + sx * width * side,
            y: top + 4 + sy * side * 1.2,
        };
        const elbow = {
            x: shoulder.x + sx * side * 0.9 + fx * (swing * lerp(1.5, 2.6, run) - run * gait * 1.4),
            y: shoulder.y + 3.4 + fy * swing * FLAT * 1.6,
        };
        const reach = swing * lerp(1.8, 2.2, run) + run * gait * 2.4;
        const hand = {
            x: elbow.x + fx * reach + sx * side * lerp(0.3, -0.8, run * gait),
            y: elbow.y + lerp(3.6, 0.6 - Math.max(0, swing) * 3.6, run * gait) + fy * reach * FLAT * 0.6,
        };
        let near = sy * side * 5 + fy * swing * 2;
        if (side > 0 && hold > 0) {
            // reach for the sword, with the elbow a little below the straight line
            const grip = { x: CENTRE - 0.5 + pose.handX, y: CHEST + pose.handY };
            hand.x = lerp(hand.x, grip.x, hold);
            hand.y = lerp(hand.y, grip.y, hold);
            elbow.x = lerp(elbow.x, (shoulder.x + grip.x) / 2, hold);
            elbow.y = lerp(elbow.y, (shoulder.y + grip.y) / 2 + 1.2, hold);
            if (hold > 0.3) near = pose.behind ? -5 : 9;
        } else if (hold > 0) {
            // the other arm swings out the opposite way for balance
            hand.x = lerp(hand.x, shoulder.x - pose.handX * 0.65, hold);
            hand.y = lerp(hand.y, shoulder.y + 3 - pose.handY * 0.45, hold);
            elbow.x = lerp(elbow.x, (shoulder.x + hand.x) / 2, hold);
            elbow.y = lerp(elbow.y, (shoulder.y + hand.y) / 2 + 1, hold);
            if (hold > 0.3) near = pose.behind ? 5 : -5;
        }
        return { shoulder, elbow, hand, near };
    });
    const drawArm = ({ shoulder, elbow, hand }, far) => {
        if (!far) {
            limb(shoulder, elbow, 2.5, DARK, true);
            limb(elbow, hand, 2.5, DARK, true);
        }
        limb(shoulder, elbow, 1.6, far ? DARK : PURPLE);
        limb(elbow, hand, 1.5, far ? DARK : PURPLE);
        limb(hand, hand, 1.05, SKIN);
    };
    arms.filter(arm => arm.near < -1).forEach(arm => drawArm(arm, true));

    // ---- Coat, row by row
    const rows = Math.round(COAT_ROWS - run * gait);
    for (let row = 0; row < rows; row++) {
        const t = row / (rows - 1);
        const shape = Math.min(COAT_ROWS - 1, t * (COAT_ROWS - 1));
        const i = Math.floor(shape), next = Math.min(i + 1, COAT_ROWS - 1);
        const half = lerp(lerp(FRONT[i], FRONT[next], shape - i), lerp(SIDE[i], SIDE[next], shape - i), sideways * sideways);
        const centre = lerp(neckX, hipX, Math.min(1, t * 1.3));
        const y = top + row;
        const from = Math.round(centre - half), to = Math.round(centre + half);
        for (let x = from; x < to; x++) {
            const across = (x + 0.5 - centre) / half;
            let colour = PURPLE;
            const fold = Math.abs(across - 0.45) < 0.09 || Math.abs(across + 0.4) < 0.09;
            if (row === 0 || (t > 0.5 && fold)) colour = DARK;
            else if (across * (fx > 0.3 ? -1 : 1) > 0.8 && sideways > 0.3) colour = DARK;
            else if (row === 1 && Math.abs(across) < 0.75) colour = LIGHT;
            put(x, y, colour);
        }
        // buttons down the front, belt clasp on the back
        if (fy > -0.15 && (row === 3 || row === 6 || row === 9)) {
            const x = centre + fx * (half - 0.8), wide = fy > 0.9 ? 1.5 : fy > 0.3 ? 1.3 : 0.5;
            for (let bx = x - wide; bx < x + wide; bx++) put(bx, y, GOLD);
        }
        if (fy < 0.15 && (row === 8 || row === 9)) {
            const x = centre - fx * (half - 1.2), wide = fy < -0.9 ? 2 : fy < -0.3 ? 1.8 : 1;
            for (let bx = x - wide; bx < x + wide; bx++) put(bx, y, GOLD);
        }
    }

    arms.filter(arm => arm.near >= -1).sort((a, b) => a.near - b.near).forEach(arm => drawArm(arm, false));

    // ---- Head: follows the lean
    const view = ((Math.round(headAngle / (Math.PI / 4)) % 8) + 8) % 8;
    const headX = Math.floor(CENTRE) + leanX;
    const headY = top - HEAD_ROWS + leanY;
    for (const p of heads[view]) {
        const colour = pose.blink && p.eye ? (p.lid ? LID : SKIN) : p.colour;
        put(headX + p.x, headY + p.y, colour);
    }
}
