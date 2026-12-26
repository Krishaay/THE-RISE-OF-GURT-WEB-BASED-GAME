// One shared "distance to player" map that every enemy reads from.
// It is rebuilt only when the player steps onto a new tile, so the cost of
// pathfinding stays the same no matter how many enemies there are.
export class FlowField {
    // grid[y][x]: 0 = walkable, 1 = blocked
    // radius: how far from the player (in tiles) paths are worked out
    constructor(grid, radius = 40) {
        this.rows = grid.length;
        this.cols = grid[0].length;
        this.radius = radius;

        this.blocked = new Uint8Array(this.rows * this.cols);
        for (let y = 0; y < this.rows; y++) {
            for (let x = 0; x < this.cols; x++) {
                this.blocked[y * this.cols + x] = grid[y][x] ? 1 : 0;
            }
        }

        this.dist = new Int32Array(this.rows * this.cols).fill(-1);
        const side = radius * 2 + 1;
        this.queue = new Int32Array(side * side);
        this.count = 0;
        this.targetX = -1;
        this.targetY = -1;
    }

    setTarget(tx, ty) {
        if (tx === this.targetX && ty === this.targetY) return;
        if (tx < 0 || ty < 0 || tx >= this.cols || ty >= this.rows) return;
        this.targetX = tx;
        this.targetY = ty;

        const { dist, queue, blocked, cols } = this;

        // clear only the tiles touched last time
        for (let i = 0; i < this.count; i++) dist[queue[i]] = -1;

        const minX = Math.max(0, tx - this.radius);
        const maxX = Math.min(cols - 1, tx + this.radius);
        const minY = Math.max(0, ty - this.radius);
        const maxY = Math.min(this.rows - 1, ty + this.radius);

        let tail = 0;
        const start = ty * cols + tx;
        dist[start] = 0;
        queue[tail++] = start;

        for (let head = 0; head < tail; head++) {
            const cell = queue[head];
            const x = cell % cols;
            const y = (cell - x) / cols;
            const next = dist[cell] + 1;

            if (x < maxX && dist[cell + 1] < 0 && !blocked[cell + 1]) { dist[cell + 1] = next; queue[tail++] = cell + 1; }
            if (x > minX && dist[cell - 1] < 0 && !blocked[cell - 1]) { dist[cell - 1] = next; queue[tail++] = cell - 1; }
            if (y < maxY && dist[cell + cols] < 0 && !blocked[cell + cols]) { dist[cell + cols] = next; queue[tail++] = cell + cols; }
            if (y > minY && dist[cell - cols] < 0 && !blocked[cell - cols]) { dist[cell - cols] = next; queue[tail++] = cell - cols; }
        }
        this.count = tail;
    }

    // Next tile to walk to from (x, y), or null if already there / no way through.
    nextStep(x, y) {
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return null;

        const { dist, cols } = this;
        const cell = y * cols + x;
        let best = dist[cell] < 0 ? Infinity : dist[cell];
        let bx = -1, by = -1;

        if (x + 1 < cols && dist[cell + 1] >= 0 && dist[cell + 1] < best) { best = dist[cell + 1]; bx = x + 1; by = y; }
        if (x > 0 && dist[cell - 1] >= 0 && dist[cell - 1] < best) { best = dist[cell - 1]; bx = x - 1; by = y; }
        if (y + 1 < this.rows && dist[cell + cols] >= 0 && dist[cell + cols] < best) { best = dist[cell + cols]; bx = x; by = y + 1; }
        if (y > 0 && dist[cell - cols] >= 0 && dist[cell - cols] < best) { best = dist[cell - cols]; bx = x; by = y - 1; }

        return bx < 0 ? null : { x: bx, y: by };
    }
}
